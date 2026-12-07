import {ELEMENT_TYPE, MAP_STATE, WIRE_SYSTEM, WORK_STAGE} from '../../api/production/enums.js'
import {formatKp} from '../../api/production/values.js'
import {formatQuantity} from '../../ui/format.js'
import {countText, join, quantityText, ratioText} from './productionTexts.js'

/**
 * Las cuentas puras del dibujo del mapa de producción de una vía. Lo que hay, dónde cae cada cosa sobre el
 * eje de los postes, en qué carril va cada cantón y cómo está cada parte lo dice mto-production
 * (GET /tracks/{id}/map): aquí solo se pasa de una posición del eje a píxeles y se dice cada cosa.
 */

/** Los píxeles entre dos postes, que van a distancia uniforme. */
export const STEP = 92
export const MARGIN = 76
export const LANE_HEIGHT = 22
export const LANE_GAP = 8
export const BANDS_TOP = 26
/** Del eje de un poste a su mástil: los hilos pasan por el eje y el mástil queda a un lado, con su ménsula. */
export const MAST_OFFSET = 14

/** Lo que se separan, a lo largo de la vía, las ménsulas de un mismo poste. */
export const CANTILEVER_STEP = 11

/**
 * Las ménsulas que se pintan en un poste, una a una y en el orden del servicio: una doble son dos y una triple,
 * tres, cada una con su estado. De un servicio anterior, que solo da la suma, una sola con el estado de todas.
 */
export function cantileversOf(pole) {
    const own = pole.cantileverParts ?? []
    if (own.length > 0) {
        return own.map((cantilever) => ({id: cantilever.id, code: cantilever.code, enabled: cantilever.enabled !== false, part: cantilever.part ?? null}))
    }
    return pole.parts?.CANTILEVER ? [{id: 'all', code: null, enabled: true, part: pole.parts.CANTILEVER}] : []
}

/** El relleno y el trazo de cada estado; NONE es un vano que no cubre ningún cantón. */
export const STATE_COLORS = Object.freeze({
    DONE: {fill: '#51cf66', stroke: '#2b8a3e'},
    IN_PROGRESS: {fill: '#fcc419', stroke: '#e67700'},
    PENDING: {fill: '#e9ecef', stroke: '#adb5bd'},
    NONE: {fill: 'none', stroke: '#ced4da'},
})

/** Los colores de un estado del servicio; uno desconocido o ausente se pinta como «sin nada». */
export function colorsOf(state) {
    return STATE_COLORS[MAP_STATE.parse(state)] ?? STATE_COLORS.NONE
}

/** Cuántos carriles ocupan los cantones: el mayor que dio el servicio, más uno. */
export function laneCount(map) {
    return (map?.wireRuns ?? []).reduce((count, run) => Math.max(count, (Number(run.lane) || 0) + 1), 0)
}

/** Lo que separa como poco dos postes con su código debajo: más juntos, el segundo no lo lleva. */
export const LABEL_GAP = 58
/** El dibujo a escala de KP más ancho que se pinta: más allá, la escala se encoge. */
export const MAX_SCALED_WIDTH = 40000

function numberOf(value) {
    if (value === null || value === undefined || value === '') {
        return null
    }
    const number = Number(value)
    return Number.isFinite(number) ? number : null
}

/**
 * El marco común de varias vías que se dibujan alineadas por su KP: dónde empieza y acaba la kilometración
 * de todas (sus postes y sus cantones) y cuántos píxeles es un metro. La escala sale del vano más habitual, que
 * queda a la distancia de siempre entre dos postes, y se encoge si el dibujo saldría demasiado ancho. Nulo si
 * ninguna tiene un KP con el que medir.
 */
export function frameOf(maps) {
    const kps = []
    const lengths = []
    for (const map of maps) {
        for (const pole of map?.poles ?? []) {
            kps.push(numberOf(pole.kp))
        }
        for (const run of map?.wireRuns ?? []) {
            kps.push(numberOf(run.startKp), numberOf(run.endKp))
        }
        for (const span of map?.spans ?? []) {
            lengths.push(numberOf(span.lengthM))
        }
    }
    const known = kps.filter((kp) => kp !== null)
    if (known.length === 0) {
        return null
    }
    const originKp = Math.min(...known)
    const endKp = Math.max(...known)
    const sorted = lengths.filter((length) => length !== null && length > 0).sort((one, other) => one - other)
    const typical = sorted.length > 0 ? sorted[Math.floor(sorted.length / 2)] : 50
    const scale = Math.min(STEP / typical, endKp > originKp ? MAX_SCALED_WIDTH / (endKp - originKp) : STEP / typical)
    return {originKp, endKp, scale}
}

/**
 * El eje de un dibujo: dónde va cada poste y cada cosa. Sin marco, los postes a distancia uniforme y todo en
 * la posición que dio el servicio. Con marco (varias vías alineadas, o una vía sin postes, que solo tiene los KP
 * de sus cantones), cada cosa en su KP, a la escala común: un poste sin KP, a medio paso del anterior.
 */
export function axisOf(map, frame = null) {
    const poles = map?.poles ?? []
    const own = frame ?? (poles.length === 0 ? frameOf([map]) : null)
    if (!own) {
        return {
            byKp: false,
            width: MARGIN * 2 + Math.max(poles.length - 1, 0) * STEP,
            poleXs: poles.map((pole, index) => xOf(index)),
            bandX: (run) => (run?.startPosition === null || run?.startPosition === undefined || run?.endPosition === null
                || run?.endPosition === undefined ? null : [xOf(run.startPosition), xOf(run.endPosition)]),
            freeX: (device) => (device.position === null || device.position === undefined ? null : xOf(device.position)),
            segmentX: (segment) => (segment?.startPosition === null || segment?.startPosition === undefined
                || segment?.endPosition === null || segment?.endPosition === undefined ? null : [xOf(segment.startPosition), xOf(segment.endPosition)]),
        }
    }
    const kpX = (kp) => MARGIN + (kp - own.originKp) * own.scale
    const poleXs = []
    poles.forEach((pole, index) => {
        const kp = numberOf(pole.kp)
        poleXs.push(kp !== null ? kpX(kp) : index === 0 ? MARGIN : poleXs[index - 1] + STEP / 2)
    })
    return {
        byKp: true,
        width: MARGIN * 2 + Math.max(own.endKp - own.originKp, 0) * own.scale,
        poleXs,
        bandX: (run) => {
            const from = numberOf(run?.startKp)
            const to = numberOf(run?.endKp)
            return from === null || to === null ? null : [kpX(from), kpX(to)]
        },
        freeX: (device) => {
            const kp = numberOf(device.kp)
            return kp === null ? null : kpX(kp)
        },
        segmentX: (segment) => {
            const from = numberOf(segment?.fromKp)
            const to = numberOf(segment?.toKp)
            return from === null || to === null ? null : [kpX(from), kpX(to)]
        },
    }
}

/** Las medidas del dibujo: su ancho por su eje y sus alturas por el número de carriles. */
export function geometryOf(map, frame = null) {
    const axis = axisOf(map, frame)
    const poleTop = BANDS_TOP + Math.max(laneCount(map), 1) * (LANE_HEIGHT + LANE_GAP) + 46
    const groundY = poleTop + 96
    return {
        axis,
        width: axis.width,
        height: groundY + 72,
        poleTop,
        messengerY: poleTop + 10,
        contactY: poleTop + 38,
        groundY,
    }
}

/** De una posición del eje de los postes (la del servicio) a su x, a distancia uniforme. */
export function xOf(position) {
    return MARGIN + Number(position) * STEP
}

export function laneY(lane) {
    return BANDS_TOP + (Number(lane) || 0) * (LANE_HEIGHT + LANE_GAP)
}

/** De dónde a dónde va la banda de un cantón sobre un eje; nulo si no se puede situar. */
export function bandOf(run, axis = axisOf(null)) {
    const ends = axis.bandX(run)
    if (!ends) {
        return null
    }
    const from = Math.min(...ends)
    return {x: from, width: Math.max(Math.max(...ends) - from, 6), y: laneY(run.lane)}
}

/**
 * Lo tendido de un cantón dentro de su banda, por donde va: un trozo por cada `segment` del servicio, recortado a
 * la banda. De un servicio anterior, que no los da, nulo: la banda se rellena entonces desde su inicio por su
 * avance, como antes.
 */
export function segmentsOf(run, band, axis = axisOf(null)) {
    if (!band || !Array.isArray(run?.segments)) {
        return null
    }
    const pieces = []
    for (const segment of run.segments) {
        const ends = axis.segmentX(segment)
        if (!ends) {
            continue
        }
        const from = Math.max(Math.min(...ends), band.x)
        const to = Math.min(Math.max(...ends), band.x + band.width)
        if (to > from) {
            pieces.push({x: from, width: to - from, state: segment.state, assumed: segment.assumed === true})
        }
    }
    return pieces
}

/** «KP 2.050,000 a 2.100,000: tendido», y si se supone porque nadie dijo dónde. */
export function segmentText(segment) {
    return join(`KP ${formatKp(segment.fromKp)} a ${formatKp(segment.toKp)}: ${MAP_STATE.label(segment.state).toLowerCase()}`,
        segment.assumed ? 'sin tramo dicho, se supone desde el inicio' : null)
}

/** Dónde va un equipo: en su poste, o donde cae suelto sobre el eje; nulo si no se puede situar. */
export function deviceX(device, poles, axis) {
    if (device.poleId) {
        const index = poles.findIndex((pole) => pole.id === device.poleId)
        if (index >= 0) {
            return axis.poleXs[index]
        }
    }
    return axis.freeX(device)
}

/**
 * Qué postes llevan su código y su KP debajo: todos si caben, y si dos quedan demasiado juntos (a escala de KP),
 * el segundo no, para que no se pisen. Su título lo dice igual.
 */
export function labelledPoles(poleXs) {
    let last = -Infinity
    return poleXs.map((x) => {
        if (x - last >= LABEL_GAP) {
            last = x
            return true
        }
        return false
    })
}

/** El sustentador entre dos postes: una curva con su flecha en mitad del vano. */
export function messengerPath(fromX, toX, y) {
    return `M${fromX} ${y} Q${(fromX + toX) / 2} ${y + SAG * 2} ${toX} ${y}`
}

const SAG = 6

/** Las péndolas de un vano: a un cuarto, a la mitad y a tres cuartos, del sustentador al hilo de contacto. */
export function dropperXs(fromX, toX) {
    return [0.25, 0.5, 0.75].map((fraction) => ({
        x: fromX + (toX - fromX) * fraction,
        // La altura del sustentador en ese punto de su curva.
        drop: SAG * 4 * fraction * (1 - fraction),
    }))
}

/**
 * El hueco de cada equipo sobre su punto, para que dos seccionadores del mismo poste no se pinten uno encima
 * de otro: el primero abajo, y los demás encima, en el orden del servicio.
 */
export function deviceSlots(devices) {
    const taken = new Map()
    return (devices ?? []).map((device) => {
        const key = `${device.type}:${device.position}`
        const slot = taken.get(key) ?? 0
        taken.set(key, slot + 1)
        return slot
    })
}

// ------------------------------------------------------------------------------------------ lo que dice

/** «Cimentación: 3 de 3» o «Poste: 1 de 3 (1 en borrador). Falta: Vestido de poste, Puesta a tierra». */
export function partText(label, part) {
    if (!part) {
        return ''
    }
    const draft = Number(part.draft) > 0 ? ` (${part.draft} en borrador)` : ''
    const pending = (part.pending ?? []).length > 0 ? `. Falta: ${part.pending.join(', ')}` : ''
    return `${label}: ${part.done} de ${part.total}${draft}${pending}`
}

const POLE_STAGES = ['FOUNDATION', 'POLE', 'CANTILEVER']

/** Lo que dice un poste al pasar por encima: su código, su kp, cómo está y cada una de sus partes. */
export function poleTitle(pole) {
    const head = join(pole.code, pole.kp === null || pole.kp === undefined ? null : `KP ${formatKp(pole.kp)}`,
        pole.state ? MAP_STATE.label(pole.state) : 'Nada que hacer',
        pole.rigid ? 'soporte de catenaria rígida' : null,
        pole.anchorage ? 'anclaje de catenaria' : null, pole.portal ? 'pórtico' : null,
        Number(pole.cantilevers) > 0 ? countText(pole.cantilevers, 'ménsula', 'ménsulas') : null,
        pole.enabled === false ? 'retirado en el origen' : null)
    const parts = POLE_STAGES.map((stage) => partText(WORK_STAGE.label(stage), pole.parts?.[stage])).filter(Boolean)
    // Con más de una ménsula, cada una dice lo suyo debajo de la suma.
    const own = (pole.cantileverParts ?? []).length > 1
        ? pole.cantileverParts.map((cantilever) => partText(`Ménsula ${cantilever.code ?? ''}`.trim(), cantilever.part)).filter(Boolean)
        : []
    return [head, ...parts, ...own].join('\n')
}

export function spanTitle(span, fromPole, toPole) {
    const tendido = span.state
        ? `Tendido: ${MAP_STATE.label(span.state)} (${(span.wireRuns ?? []).join(', ')})`
        : 'Sin cantón dado de alta'
    // La catenaria flexible es la de siempre y no se dice; la rígida y la tranviaria, sí.
    const system = span.system && span.system !== 'FLEXIBLE' ? WIRE_SYSTEM.label(span.system) : null
    return join(`Vano ${fromPole?.code ?? ''} – ${toPole?.code ?? ''}`,
        span.lengthM === null || span.lengthM === undefined ? null : quantityText(span.lengthM, 'METRE'), system, tendido)
}

export function deviceTitle(device) {
    const head = join(ELEMENT_TYPE.label(device.type), device.code,
        device.kp === null || device.kp === undefined ? null : `KP ${formatKp(device.kp)}`,
        device.part?.state ? MAP_STATE.label(device.part.state) : 'Nada que hacer',
        device.enabled === false ? 'retirado en el origen' : null)
    const part = partText('Actividades', device.part)
    return part ? `${head}\n${part}` : head
}

/** «Tendido de sustentador: 640,5 de 1.200,5 m (53 %)», y lo que está en un borrador. */
export function wireActivityText(activity, lengthM) {
    const draft = Number(activity.draft) > 0 ? ` · ${quantityText(activity.draft, 'METRE')} en borrador` : ''
    return `${activity.name}: ${formatQuantity(activity.done)} de ${quantityText(lengthM, 'METRE')} (${ratioText(activity.ratio)})${draft}`
}

export function wireRunTitle(run) {
    const head = join(`Cantón ${run.code}`, run.system && run.system !== 'FLEXIBLE' ? WIRE_SYSTEM.label(run.system) : null,
        `KP ${formatKp(run.startKp)} a ${formatKp(run.endKp)}`, quantityText(run.lengthM, 'METRE'),
        run.state ? `${MAP_STATE.label(run.state)} (${ratioText(run.ratio)})` : null, run.enabled === false ? 'desactivado' : null)
    return [head, ...(run.activities ?? []).map((activity) => wireActivityText(activity, run.lengthM)),
        ...(run.segments ?? []).map(segmentText)].join('\n')
}

/** Lo que le falta a un cantón: las actividades de tendido que no están hechas del todo, en su orden. */
export function pendingOfRun(run) {
    return (run.activities ?? []).filter((activity) => MAP_STATE.parse(activity.state) !== 'DONE').map((activity) => activity.name)
}

/**
 * Cómo se dibuja la catenaria de un vano: la flexible, con su sustentador y sus péndolas; la tranviaria, solo el
 * hilo de contacto; la rígida, la barra de carril conductor. Lo que esta aplicación no conoce, como la flexible.
 */
export function spanShape(span) {
    return span?.system === 'RIGID' ? 'RIGID' : span?.system === 'TRAMWAY' ? 'TRAMWAY' : 'FLEXIBLE'
}
