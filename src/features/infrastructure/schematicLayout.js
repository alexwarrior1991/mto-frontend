import {disconnectorsOf} from '../../api/configuration/masters.js'
import {formatKp} from '../../api/production/values.js'

/**
 * Las cuentas del esquema de una vía (el port de SchematicDrawing del backoffice, sin el SVG en
 * texto): dónde va cada poste, hacia qué lado salen las ménsulas, dónde cae cada aislador, dónde va
 * cada rótulo y qué dice cada elemento al pasar por encima.
 *
 * Es esquemático a propósito, no el plano: los postes van en el orden en que los manda el servicio,
 * que es el orden físico de la vía, a la misma distancia (STEP) salvo donde sus rótulos piden más
 * sitio. Como en el layout, ningún texto pisa a otro:
 * - encima de cada poste, su bloque en filas alineadas: código, KP (km+m), tipo de poste, estado y
 *   seccionamientos, cada dato en su fila;
 * - el hueco entre dos postes crece hasta que caben sus bloques, los rótulos de las ménsulas y de los
 *   seccionadores que se miran y, debajo de la vía, los de los aisladores de ese vano;
 * - los rótulos de los aisladores van en una fila bajo la vía, en el orden de sus marcas, cada uno lo
 *   más cerca de la suya sin pisar al de al lado, con una línea que lo une a su marca.
 * La letra es monoespaciada (JetBrains Mono), así que el ancho de un texto se sabe por sus caracteres.
 * Aquí no se ordena, suma ni interpreta nada del servicio: si el dibujo necesita otro dato, se añade a
 * la proyección en mto-configuration.
 */

/** La distancia mínima entre dos postes, en px: la de siempre, si sus rótulos caben. */
export const STEP = 140
/** El margen mínimo a cada lado del primer y del último poste. */
export const MARGIN = 90
export const MIN_WIDTH = 480
/** El blanco mínimo entre dos textos. */
export const GAP = 12
/** El ancho de un carácter de la letra del dibujo, en ems: la de JetBrains Mono, monoespaciada. */
export const CHAR_EM = 0.6
export const ARM_LENGTH = 38
/** La mitad del macizo de un poste, a ras de vía. */
export const BASE_HALF = 10

/** La altura del nombre de la vía, arriba a la izquierda. */
export const TITLE_Y = 16
/** La primera línea del bloque de cada poste, y lo que baja cada una. */
export const BLOCK_Y = 38
export const BLOCK_LINE = 13
/** La altura del extremo superior de cada poste: por debajo de su bloque. */
export const POLE_TOP = 104
/** Lo que mide un poste, de su cabeza a la vía, si no lleva más de tres seccionadores. */
export const MAST = 150
/** La altura de la línea de la vía en un dibujo sin más de tres seccionadores en un poste. */
export const LINE_Y = POLE_TOP + MAST
/** Lo que queda el primer seccionador de un poste sobre la vía; los demás del mismo poste van encima, uno por paso. */
export const DISCONNECTOR_RISE = 60
export const DISCONNECTOR_Y = LINE_Y - DISCONNECTOR_RISE
export const DISCONNECTOR_STEP = 32
/** El vano, en azul, sobre la vía y a mitad de camino entre dos postes. */
export const SPAN_RISE = 14
/** Dónde empieza la fila de los rótulos de los aisladores, bajo la vía, y lo que baja cada línea suya. */
export const LABEL_DROP = 40
export const LABEL_LINE = 13

/** Las filas del bloque de cada poste, en su orden: cada dato en la suya, alineada con la de los demás postes. */
export const POLE_ROWS = Object.freeze([
    {key: 'code', font: 12, text: (profile) => profile.code},
    {key: 'kp', font: 11, text: (profile) => kpLabel(profile.kp)},
    {key: 'poleType', font: 10, text: (profile) => profile.poleType},
    {key: 'status', font: 10, text: (profile) => profile.profileStatus},
    {key: 'sectionings', font: 10, text: (profile) => profile.sectionings.join(', ')},
])

export const LEGEND = 'Un poste por perfil, en el orden físico de la vía y a la misma distancia salvo donde sus rótulos piden más '
    + 'sitio, con su código, su KP (km+m), su tipo, su estado y sus seccionamientos encima, y entre dos postes, en azul, el vano '
    + 'hasta el siguiente. Los brazos azules son las ménsulas (con su tipo), el rombo un seccionador (los de un mismo poste, uno '
    + 'encima de otro) y la doble barra roja sobre la vía un aislador de sección, con su rótulo debajo. El detalle de cada '
    + 'elemento sale al pasar por encima.'

const NUMBER = /^-?\d+(\.\d+)?$/

/** La proyección con sus listas siempre presentes: lo que el servicio no manda es una lista vacía. */
export function normalizeSchematic(schematic) {
    return {
        ...schematic,
        stations: schematic?.stations ?? [],
        profiles: (schematic?.profiles ?? []).map((profile) => ({
            ...profile,
            sectionings: profile.sectionings ?? [],
            cantilevers: profile.cantilevers ?? [],
            disconnectors: disconnectorsOf(profile),
        })),
        sectionInsulators: (schematic?.sectionInsulators ?? []).map((mark) => ({...mark, switches: mark.switches ?? []})),
    }
}

/** Lo que ocupa un texto de esa letra, en px: la letra es monoespaciada. */
export function textWidth(text, font) {
    return [...String(text ?? '')].length * font * CHAR_EM
}

/** El KP de un poste como en el layout, «153+948.6»; sin KP, «?». */
export function kpLabel(kp) {
    return kp === null || kp === undefined || String(kp).trim() === '' ? '?' : formatKp(String(kp).trim())
}

/** El vano hasta el poste siguiente, «(52.5)», o null si no se sabe. */
export function spanLabel(profile) {
    const value = number(profile.span)
    return value === null ? null : `(${value})`
}

/** Lo que cuelga el hilo de contacto bajo el sustentador, y la flecha del sustentador en mitad del vano. */
export const WIRE_DROP = 14
export const WIRE_SAG = 5

/**
 * Por dónde pasa la catenaria en un poste que está en x: por el extremo de su primera ménsula, del lado al que
 * sale; un poste sin ménsulas, por su cabeza. Es solo dibujo: la catenaria une los postes en el orden en que llegan.
 */
export function wirePoint(profile, x) {
    return (profile.cantilevers ?? []).length > 0
        ? {x: x + armDirection(profile) * ARM_LENGTH, y: POLE_TOP + 18}
        : {x, y: POLE_TOP + 18}
}

/** -1 si el poste está a la izquierda de la vía (railPoleDistance negativo); 1 si no. */
export function armDirection(profile) {
    const distance = number(profile.railPoleDistance)
    return distance !== null && distance < 0 ? -1 : 1
}

/** La altura del seccionador que ocupa esa posición en su poste: el primero abajo, los demás encima. */
export function disconnectorY(index, lineY = LINE_Y) {
    return lineY - DISCONNECTOR_RISE - index * DISCONNECTOR_STEP
}

/** La altura de la vía: la de siempre, o más baja si un poste lleva tantos seccionadores o ménsulas que no caben. */
export function lineYOf(profiles) {
    const disconnectors = Math.max(1, ...profiles.map((profile) => profile.disconnectors.length))
    const arms = Math.max(1, ...profiles.map((profile) => profile.cantilevers.length))
    return POLE_TOP + Math.max(MAST, DISCONNECTOR_RISE + 13 + DISCONNECTOR_STEP * (disconnectors - 1), 54 + 16 * (arms - 1))
}

/**
 * Lo que un poste saca a cada lado, por debajo de su bloque: las ménsulas con sus tipos hacia el lado de
 * railPoleDistance, y los seccionadores con sus rótulos hacia el otro. De cada lado, hasta dónde llega desde el
 * eje del poste y entre qué alturas; null si ese lado no lleva nada.
 */
export function sidesOf(profile, lineY = LINE_Y) {
    const arms = profile.cantilevers.length === 0 ? null : {
        reach: ARM_LENGTH + 3 + Math.max(0, ...profile.cantilevers.map((arm) => (arm.type ? textWidth(arm.type, 10) + 4 : 0))),
        top: POLE_TOP + 6,
        bottom: POLE_TOP + 8 + 16 * (profile.cantilevers.length - 1) + 16,
    }
    const disconnectors = profile.disconnectors.length === 0 ? null : {
        reach: 28 + Math.max(0, ...profile.disconnectors.flatMap((disconnector) => [
            textWidth(disconnector.name, 10), textWidth(disconnectorDetail(disconnector), 10)])),
        top: disconnectorY(profile.disconnectors.length - 1, lineY) - 10,
        bottom: disconnectorY(0, lineY) + 19,
    }
    return armDirection(profile) < 0 ? {left: arms, right: disconnectors} : {left: disconnectors, right: arms}
}

/**
 * El hueco que necesitan dos postes seguidos para que nada de uno pise nada del otro: el paso de siempre, o lo
 * que piden sus bloques fila a fila, lo que se miran sus lados (si están a la misma altura, los dos juntos; si
 * no, cada uno sin llegar al otro poste), el vano escrito entre ellos y los rótulos de los aisladores del vano,
 * uno al lado de otro (labels, su ancho sumado).
 */
export function gapBetween(left, right, lineY = LINE_Y, labels = 0) {
    let need = STEP
    for (const row of POLE_ROWS) {
        const a = textWidth(row.text(left), row.font)
        const b = textWidth(row.text(right), row.font)
        if (a > 0 && b > 0) {
            need = Math.max(need, (a + b) / 2 + GAP)
        }
    }
    const facing = sidesOf(left, lineY).right
    const facingBack = sidesOf(right, lineY).left
    const reach = facing?.reach ?? BASE_HALF
    const reachBack = facingBack?.reach ?? BASE_HALF
    if (facing && facingBack && facing.top < facingBack.bottom && facingBack.top < facing.bottom) {
        need = Math.max(need, reach + reachBack + GAP)
    } else {
        need = Math.max(need, reach + BASE_HALF + GAP, reachBack + BASE_HALF + GAP)
    }
    const span = spanLabel(left)
    if (span) {
        need = Math.max(need, textWidth(span, 10) + 2 * BASE_HALF + 2 * GAP)
    }
    return Math.max(need, labels)
}

/**
 * En qué vano cae un aislador de ese KP: {index, fraction} entre el poste index y el siguiente, a la distancia
 * proporcional; {before} antes del primero; {after} después del último o sin KP. Se compara tramo a tramo y vale
 * el primero que lo contiene, así que una vía con dos tramos y la kilometración reiniciada también lo coloca.
 */
export function insulatorSlot(profiles, kp) {
    const value = number(kp)
    if (profiles.length === 0 || value === null) {
        return {after: true}
    }
    for (let i = 0; i + 1 < profiles.length; i++) {
        const from = number(profiles[i].kp)
        const to = number(profiles[i + 1].kp)
        if (from === null || to === null) {
            continue
        }
        if (value >= Math.min(from, to) && value <= Math.max(from, to)) {
            return {index: i, fraction: from === to ? 0.5 : (value - from) / (to - from)}
        }
    }
    const first = number(profiles[0].kp)
    return first !== null && value < first ? {before: true} : {after: true}
}

/** Dónde va un aislador de ese KP, con los postes en xs: en su vano, o medio paso fuera del primero o del último. */
export function insulatorX(profiles, kp, xs) {
    const slot = insulatorSlot(profiles, kp)
    if (slot.before) {
        return Math.max(MARGIN / 3, xs[0] - STEP / 2)
    }
    if (slot.after) {
        return (xs.length > 0 ? xs[xs.length - 1] : MARGIN) + STEP / 2
    }
    return xs[slot.index] + slot.fraction * (xs[slot.index + 1] - xs[slot.index])
}

/** Las líneas del rótulo de un aislador: su nombre, cómo está instalado, la otra vía y su estación, y sus agujas. */
export function insulatorLines(mark, trackName) {
    const other = otherTrack(mark, trackName)
    return [
        {text: mark.name || 'Aislador', name: true},
        {text: installation(mark.installationType)},
        {text: join(' · ', other ? `↔ ${other}` : null, mark.station)},
        {text: mark.switches.map(switchLabel).join(', ')},
    ].filter((line) => line.text)
}

/**
 * Los rótulos en una fila, en el orden de sus marcas, cada uno lo más cerca de la suya sin pisar al de al lado
 * (items: {x, width}, con el blanco ya sumado al ancho), dentro de [from, to]. Los que se pisarían se juntan en un
 * grupo, uno detrás de otro y centrado en sus marcas, y el grupo se junta con el anterior si lo pisa. Devuelve el
 * centro de cada rótulo, en el orden de items.
 */
export function spreadLabels(items, from, to) {
    const order = items.map((item, index) => ({...item, index})).sort((a, b) => a.x - b.x || a.index - b.index)
    const place = (group) => {
        let offset = 0
        let ideal = 0
        for (const item of group.items) {
            ideal += item.x - (offset + item.width / 2)
            offset += item.width
        }
        ideal /= group.items.length
        return Math.min(Math.max(ideal, from), Math.max(from, to - group.width))
    }
    const groups = []
    for (const item of order) {
        let group = {items: [item], width: item.width}
        group.start = place(group)
        while (groups.length > 0 && groups[groups.length - 1].start + groups[groups.length - 1].width > group.start) {
            const previous = groups.pop()
            group = {items: [...previous.items, ...group.items], width: previous.width + group.width}
            group.start = place(group)
        }
        groups.push(group)
    }
    const centers = new Array(items.length)
    for (const group of groups) {
        let offset = group.start
        for (const item of group.items) {
            centers[item.index] = offset + item.width / 2
            offset += item.width
        }
    }
    return centers
}

/**
 * El reparto entero del dibujo: la x de cada poste (xs), la altura de la vía, el ancho y el alto, y de cada aislador
 * su marca, su rótulo (sus líneas y su centro) y su vano.
 */
export function schematicLayout(schematic) {
    const {profiles, sectionInsulators: insulators, trackName} = schematic
    const lineY = lineYOf(profiles)
    const lines = insulators.map((mark) => insulatorLines(mark, trackName))
    const labelWidths = lines.map((rows) => Math.max(...rows.map((line) => textWidth(line.text, 10))) + GAP)
    const slots = insulators.map((mark) => insulatorSlot(profiles, mark.kp))
    const inSpan = new Array(Math.max(0, profiles.length - 1)).fill(0)
    let before = 0
    let after = 0
    slots.forEach((slot, k) => {
        if (slot.before) {
            before += labelWidths[k]
        } else if (slot.after) {
            after += labelWidths[k]
        } else {
            inSpan[slot.index] += labelWidths[k]
        }
    })

    const end = (profile, side, extra) => Math.max(MARGIN, (sidesOf(profile, lineY)[side]?.reach ?? BASE_HALF) + GAP,
        ...POLE_ROWS.map((row) => textWidth(row.text(profile), row.font) / 2 + GAP), STEP / 2 + extra / 2 + GAP)
    const xs = []
    profiles.forEach((profile, i) => {
        xs.push(i === 0 ? end(profile, 'left', before) : xs[i - 1] + gapBetween(profiles[i - 1], profile, lineY, inSpan[i - 1]))
    })
    const last = profiles.length > 0 ? xs[xs.length - 1] + end(profiles[profiles.length - 1], 'right', after) : 2 * MARGIN
    const width = Math.ceil(Math.max(MIN_WIDTH, last))

    const marks = insulators.map((mark) => insulatorX(profiles, mark.kp, xs))
    const centers = spreadLabels(marks.map((x, k) => ({x, width: labelWidths[k]})), 0, width)
    const labelTop = lineY + LABEL_DROP
    const deepest = Math.max(0, ...lines.map((rows) => rows.length))
    const height = Math.ceil(insulators.length > 0 ? labelTop + 10 + LABEL_LINE * (deepest - 1) + 14 : lineY + 30)
    return {
        xs, lineY, width, height, labelTop,
        insulators: insulators.map((mark, k) => ({mark, x: marks[k], labelX: centers[k], lines: lines[k]})),
    }
}

/** «Esquema · VIA 1 (EP4)». */
export function schematicTitle(schematic) {
    const name = schematic.trackName ?? `#${schematic.trackId}`
    return `Esquema · ${name}${schematic.executionPackageName ? ` (${schematic.executionPackageName})` : ''}`
}

/**
 * Los recuentos y las estaciones: «2 perfiles · 1 ménsula · 1 seccionador · 1 aislador · Estaciones: …».
 * Se cuentan los seccionadores, no los postes que llevan alguno: un poste puede llevar varios.
 */
export function schematicSummary(schematic) {
    const profiles = schematic.profiles
    const cantilevers = profiles.reduce((total, profile) => total + profile.cantilevers.length, 0)
    const disconnectors = profiles.reduce((total, profile) => total + profile.disconnectors.length, 0)
    const stations = schematic.stations.length === 0 ? 'sin estaciones' : `Estaciones: ${schematic.stations.join(', ')}`
    return [
        count(profiles.length, 'perfil', 'perfiles'),
        count(cantilevers, 'ménsula', 'ménsulas'),
        count(disconnectors, 'seccionador', 'seccionadores'),
        count(schematic.sectionInsulators.length, 'aislador', 'aisladores'),
        stations,
    ].join(' · ') + (schematic.enabled === false ? ' · vía inactiva' : '')
}

export function poleTitle(profile) {
    const parts = [profile.code ? `Perfil ${profile.code}` : 'Perfil', `KP ${profile.kp ?? '?'}`]
    if (profile.orderInTrack !== null && profile.orderInTrack !== undefined) {
        parts.push(`orden ${profile.orderInTrack}`)
    }
    addIf(parts, 'vano ', profile.span)
    addIf(parts, 'poste ', profile.poleType)
    addIf(parts, 'apoyo ', profile.supportType)
    addIf(parts, 'estado ', profile.profileStatus)
    addIf(parts, 'distancia carril-poste ', profile.railPoleDistance)
    if (profile.sectionings.length > 0) {
        parts.push(`seccionamiento ${profile.sectionings.join(', ')}`)
    }
    return parts.join(' · ')
}

export function armTitle(arm) {
    const parts = [arm.type ? `Ménsula ${arm.type}` : 'Ménsula']
    addIf(parts, 'descentramiento ', arm.stagger)
    addIf(parts, 'altura hilo ', arm.cwHeight)
    addIf(parts, 'altura catenaria ', arm.catenaryHeight)
    const hasLength = arm.steadyArmLength !== null && arm.steadyArmLength !== undefined
    if (arm.steadyArmType || hasLength) {
        parts.push(join(' ', 'brazo', arm.steadyArmType, hasLength ? `${arm.steadyArmLength} mm` : null))
    }
    return parts.join(' · ')
}

export function disconnectorTitle(disconnector) {
    const parts = [disconnector.name ? `Seccionador ${disconnector.name}` : 'Seccionador']
    if (disconnector.onLoad !== null && disconnector.onLoad !== undefined) {
        parts.push(disconnector.onLoad === true ? 'en carga' : 'sin carga')
    }
    addIf(parts, 'función ', disconnector.function)
    addIf(parts, 'estación ', disconnector.station)
    // La vía que maniobra, solo cuando no es la del poste: un haz de vías.
    addIf(parts, 'maniobra la vía ', disconnector.track)
    addIf(parts, 'en paralelo con ', disconnector.connectedTrack)
    return parts.join(' · ')
}

/** Lo que va bajo el nombre del seccionador: su estación y la vía que maniobra si no es la del poste. */
export function disconnectorDetail(disconnector) {
    return join(' · ', disconnector.station, disconnector.track ? `maniobra ${disconnector.track}` : null)
}

export function insulatorTitle(mark) {
    const parts = [mark.name ? `Aislador de sección ${mark.name}` : 'Aislador de sección', `KP ${mark.kp ?? '?'}`]
    addIf(parts, '', installation(mark.installationType))
    if (mark.track || mark.connectedTrack) {
        parts.push(join(' ↔ ', mark.track, mark.connectedTrack))
    }
    addIf(parts, 'estación ', mark.station)
    if (mark.enabled === false) {
        parts.push('inactivo')
    }
    if (mark.switches.length > 0) {
        parts.push(`agujas ${mark.switches.map((aguja) => switchLabel(aguja) + (aguja.kp ? ` KP ${aguja.kp}` : '')).join(', ')}`)
    }
    return parts.join(' · ')
}

export function installation(installationType) {
    if (!installationType) {
        return null
    }
    if (installationType === 'TRACK_CONNECTION') {
        return 'conexión de vías'
    }
    return installationType === 'IN_TRACK' ? 'en vía' : installationType
}

/** La otra vía del aislador: la que no es la dibujada. */
export function otherTrack(mark, trackName) {
    if (mark.connectedTrack && mark.connectedTrack !== trackName) {
        return mark.connectedTrack
    }
    if (mark.track && mark.track !== trackName) {
        return mark.track
    }
    return null
}

/** «W31 1:9». */
export function switchLabel(aguja) {
    const code = aguja.code ?? 'aguja'
    return aguja.turnoutDenominator === null || aguja.turnoutDenominator === undefined
        ? code
        : `${code} 1:${aguja.turnoutDenominator}`
}

export function join(separator, ...values) {
    return values.filter((value) => value !== null && value !== undefined && String(value).trim() !== '').join(separator)
}

/** Las medidas llegan como texto; lo que no es un número no se usa para colocar nada. */
export function number(value) {
    const text = String(value ?? '').trim()
    return NUMBER.test(text) ? Number(text) : null
}

function addIf(parts, prefix, value) {
    if (value !== null && value !== undefined && String(value).trim() !== '') {
        parts.push(`${prefix}${value}`)
    }
}

function count(n, singular, plural) {
    return `${n} ${n === 1 ? singular : plural}`
}
