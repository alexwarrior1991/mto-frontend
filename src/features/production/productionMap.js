import {ELEMENT_TYPE, MAP_STATE, WORK_STAGE} from '../../api/production/enums.js'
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

/** Las medidas del dibujo: su ancho por el número de postes y sus alturas por el número de carriles. */
export function geometryOf(map) {
    const poles = (map?.poles ?? []).length
    const poleTop = BANDS_TOP + Math.max(laneCount(map), 1) * (LANE_HEIGHT + LANE_GAP) + 46
    const groundY = poleTop + 96
    return {
        width: MARGIN * 2 + Math.max(poles - 1, 0) * STEP,
        height: groundY + 72,
        poleTop,
        messengerY: poleTop + 10,
        contactY: poleTop + 38,
        groundY,
    }
}

/** De una posición del eje de los postes (la del servicio) a su x. */
export function xOf(position) {
    return MARGIN + Number(position) * STEP
}

export function laneY(lane) {
    return BANDS_TOP + (Number(lane) || 0) * (LANE_HEIGHT + LANE_GAP)
}

/** De dónde a dónde va la banda de un cantón; nulo si el servicio no pudo situarlo (una vía sin postes con kp). */
export function bandOf(run) {
    if (run?.startPosition === null || run?.startPosition === undefined || run?.endPosition === null || run?.endPosition === undefined) {
        return null
    }
    const from = Math.min(xOf(run.startPosition), xOf(run.endPosition))
    const to = Math.max(xOf(run.startPosition), xOf(run.endPosition))
    return {x: from, width: Math.max(to - from, 6), y: laneY(run.lane)}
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
    return join(`Vano ${fromPole?.code ?? ''} – ${toPole?.code ?? ''}`,
        span.lengthM === null || span.lengthM === undefined ? null : quantityText(span.lengthM, 'METRE'), tendido)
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
    const head = join(`Cantón ${run.code}`, `KP ${formatKp(run.startKp)} a ${formatKp(run.endKp)}`, quantityText(run.lengthM, 'METRE'),
        run.state ? `${MAP_STATE.label(run.state)} (${ratioText(run.ratio)})` : null, run.enabled === false ? 'desactivado' : null)
    return [head, ...(run.activities ?? []).map((activity) => wireActivityText(activity, run.lengthM))].join('\n')
}

/** Lo que le falta a un cantón: las actividades de tendido que no están hechas del todo, en su orden. */
export function pendingOfRun(run) {
    return (run.activities ?? []).filter((activity) => MAP_STATE.parse(activity.state) !== 'DONE').map((activity) => activity.name)
}
