import {disconnectorsOf} from '../../api/configuration/masters.js'
import {formatKp} from '../../api/production/values.js'

/**
 * Las cuentas del esquema de una vía en planta (el port de SchematicDrawing del backoffice, sin el SVG en
 * texto): la catenaria vista desde arriba, como en el layout del OCS, pero sin su detalle.
 *
 * La vía va en horizontal, con sus dos carriles, y los postes en el orden en que los manda el servicio, que es
 * el físico, a la misma distancia (STEP) salvo donde sus rótulos piden más sitio. Los postes van debajo de la vía
 * (el maestro no dice a qué lado está cada uno: sideOf), con sus ménsulas hasta el hilo de contacto, que hace zigzag
 * según el descentramiento de cada una (en cm; hacia el poste, el negativo). Hacia fuera, sus seccionadores
 * y su bloque: código, KP (km+m), tipo, ménsulas, seccionamientos, estado y seccionadores, cada dato en su fila,
 * con el código junto a la vía como en el layout y las filas alineadas de poste a poste. Ningún texto pisa a otro:
 * - dos postes del mismo lado se separan hasta que caben sus bloques, fila a fila;
 * - el vano va entre dos postes, en una fila junto a la vía, del lado de los postes;
 * - los aisladores son una doble barra sobre la vía, en su KP entre sus vecinos, y su rótulo va al otro lado, en
 *   una fila, dentro de su vano y lo más cerca de su marca sin pisar al de al lado, con una línea de llamada;
 * - cada estación, en su tramo de KP, es una banda sobre la vía, con su nombre arriba en una fila propia.
 * La letra es monoespaciada (JetBrains Mono), así que el ancho de un texto se sabe por sus caracteres. Aquí no se
 * ordena, suma ni interpreta nada del servicio: si el dibujo necesita otro dato, se añade a la proyección en
 * mto-configuration.
 */

/** La distancia mínima entre dos postes, en px: la de siempre, si sus rótulos caben. */
export const STEP = 120
/** El margen mínimo a cada lado del primer y del último poste. */
export const MARGIN = 60
export const MIN_WIDTH = 480
/** El blanco mínimo entre dos textos. */
export const GAP = 10
/** El ancho de un carácter de la letra del dibujo, en ems: la de JetBrains Mono, monoespaciada. */
export const CHAR_EM = 0.6
/** Lo que ocupa cada fila de texto, de arriba abajo. */
export const LINE = 13
/** La altura del nombre de la vía, arriba a la izquierda, y dónde empieza el dibujo debajo. */
export const TITLE_Y = 16
export const TOP = 26
/** Lo que ocupa cada fila de estaciones: su nombre y su llave. */
export const LANE = 28
/** Lo que ocupa la vía a cada lado de su eje: los carriles, el zigzag del hilo y la doble barra de un aislador. */
export const CORE = 16
/** La mitad del ancho de vía, entre carril y carril. */
export const RAIL = 3
/**
 * Cuántos cm de descentramiento son un px, y lo más que se aparta el hilo del eje: los ±35 cm de siempre son unos
 * 12 px, y el zigzag se ve.
 */
export const STAGGER_CM_PER_PX = 3
export const STAGGER_MAX = 12
/** Lo que se separan dos ménsulas de un mismo poste, que van en paralelo. */
export const ARM_SPACING = 5
/** La mitad del cuadrado de un poste (su macizo). */
export const POLE_HALF = 7
/** Lo que ocupa cada seccionador de un poste, hacia fuera, y la mitad de su ancho. */
export const DISCONNECTOR_STEP = 16
export const DISCONNECTOR_HALF = 12
/** La mitad de la doble barra de un aislador, de un lado a otro de la vía. */
export const INSULATOR_HALF = 13
/** Lo que deja el rótulo de un aislador a las ménsulas de su vano. */
export const LABEL_MARGIN = 10
/** La mitad de la banda de una estación de la que solo se sabe un KP. */
export const ZONE_HALF = 24
/**
 * La rama de un aislador que no es en vía (una conexión de vías): sale de la vía en la aguja de esta vía y sube en
 * diagonal hacia la otra, hacia el lado de los rótulos, hasta BRANCH_RISE del eje; si sus agujas no dicen dónde, tiene
 * BRANCH_RUN de ancho. El aislador son dos trazos que la cortan, de BRANCH_MARK a cada lado y a BRANCH_GAP uno de otro.
 */
export const BRANCH_RISE = 40
export const BRANCH_RUN = 44
export const BRANCH_MARK = 6
export const BRANCH_GAP = 5
/**
 * Las tres medidas, en m, con las que se sabe si un KP es de la vía dibujada (las de TrackSchematicService de
 * mto-configuration): un tramo de más de JUMP_SPAN entre dos postes seguidos es un cambio de kilometración y no contiene
 * nada; lo que no cae en un vano es de la vía a NEAR_END como mucho de su primer o su último poste; y un aislador está a
 * SWITCH_REACH como mucho de su aguja en la vía: más lejos, su KP es de otra kilometración.
 */
export const JUMP_SPAN = 1000
export const NEAR_END = 500
export const SWITCH_REACH = 300

/** Las filas del bloque de cada poste, de la vía hacia fuera: cada dato en la suya, alineada con la de los demás postes. */
export const POLE_ROWS = Object.freeze([
    {key: 'code', font: 12, text: (profile) => profile.code},
    {key: 'kp', font: 11, text: (profile) => kpLabel(profile.kp)},
    {key: 'poleType', font: 10, text: (profile) => profile.poleType},
    {key: 'arms', font: 10, text: (profile) => armsLabel(profile)},
    {key: 'heights', font: 10, text: (profile) => heightsLabel(profile)},
    {key: 'staggers', font: 10, text: (profile) => staggersLabel(profile)},
    {key: 'sectionings', font: 10, text: (profile) => profile.sectionings.join(', ')},
    {key: 'status', font: 10, text: (profile) => profile.profileStatus},
])
/** La fila de cada seccionador, detrás de las del bloque. */
export const DISCONNECTOR_FONT = 10
export const SPAN_FONT = 10
export const LABEL_FONT = 10
export const STATION_FONT = 11
/** Las escalas del dibujo en su ventana, de menos a más; la de partida es el tamaño real (1). */
export const ZOOMS = Object.freeze([0.5, 0.75, 1, 1.25, 1.5, 2])

export const LEGEND = 'En planta, como el layout: la vía en horizontal con sus dos carriles y el hilo de contacto en azul, en zigzag '
    + 'según el descentramiento de cada ménsula (hacia el poste el negativo). Cada poste es un cuadrado debajo de la vía (el maestro no '
    + 'dice a qué lado está), con sus ménsulas hasta el hilo y, hacia fuera, sus seccionadores (el interruptor naranja) y su bloque: '
    + 'código, KP (km+m), tipo, ménsulas, la altura del hilo y el descentramiento de cada una, seccionamientos, estado y '
    + 'seccionadores. Entre dos postes, en azul, el vano. Un aislador de sección en vía es una doble barra roja sobre la vía; uno de '
    + 'conexión de vías, la rama que sale de la vía en su aguja hacia la otra, con el aislador en rojo cortándola; los dos con su '
    + 'rótulo arriba; el que no es de esta vía por su KP ni por sus agujas va, más tenue, detrás del último poste. La banda rosa '
    + 'es el tramo de una estación, con su nombre arriba. El detalle de cada elemento sale al pasar por encima.'

const NUMBER = /^-?\d+(\.\d+)?$/

/** La proyección con sus listas siempre presentes: lo que el servicio no manda es una lista vacía. */
export function normalizeSchematic(schematic) {
    return {
        ...schematic,
        stations: schematic?.stations ?? [],
        stationZones: schematic?.stationZones ?? [],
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

/** Los tipos de las ménsulas de un poste, «PT1, PT2»; null si ninguna dice el suyo. */
export function armsLabel(profile) {
    const types = profile.cantilevers.map((arm) => arm.type).filter((type) => type && String(type).trim() !== '')
    return types.length === 0 ? null : types.join(', ')
}

/** La altura del hilo de cada ménsula de un poste, en m: «Alt. 5.3 m», «Alt. 5.3 / 5.25 m»; null si ninguna la dice. */
export function heightsLabel(profile) {
    return armsMeasure(profile, 'cwHeight', 'Alt.', 'm', (value) => String(value))
}

/**
 * El descentramiento de cada ménsula de un poste, en cm y con su signo (negativo hacia el poste): «Desc. +20 cm»,
 * «Desc. +20 / -20 cm»; null si ninguna lo dice.
 */
export function staggersLabel(profile) {
    return armsMeasure(profile, 'stagger', 'Desc.', 'cm', (value) => (value > 0 ? `+${value}` : String(value)))
}

function armsMeasure(profile, field, prefix, unit, format) {
    const values = profile.cantilevers.map((arm) => number(arm[field]))
    if (values.every((value) => value === null)) {
        return null
    }
    return `${prefix} ${values.map((value) => (value === null ? '?' : format(value))).join(' / ')} ${unit}`
}

/** La fila de un seccionador en el bloque: su nombre y, si no es la del poste, la vía que maniobra. */
export function disconnectorLabel(disconnector) {
    return join(' · ', disconnector.name || 'Seccionador', disconnector.track ? `maniobra ${disconnector.track}` : null)
}

/**
 * El lado de la vía de un poste: abajo, todos. El maestro no dice a qué lado está cada uno: railPoleDistance es el
 * desnivel de la cabeza del carril a la base del soporte, negativo en un túnel (README_API.md §4 bis de
 * mto-configuration), y repartir por su signo ponía arriba los soportes de túnel. El reparto sabe poner postes a los
 * dos lados; arriba quedan los rótulos de los aisladores.
 */
export function sideOf() {
    return 'bottom'
}

/**
 * Lo que se aparta el hilo del eje en una ménsula, en px, hacia el poste: el descentramiento va en cm, negativo
 * hacia el poste (una ménsula atirantada) y positivo hacia el otro lado (una empujada).
 */
export function staggerOffset(arm) {
    const stagger = number(arm?.stagger)
    return stagger === null ? 0 : Math.max(-STAGGER_MAX, Math.min(STAGGER_MAX, -stagger / STAGGER_CM_PER_PX))
}

/** Dónde va la ménsula k de n de un poste, respecto a su eje: en paralelo, centradas. */
export function armOffset(k, n) {
    return (k - (n - 1) / 2) * ARM_SPACING
}

/**
 * En qué vano cae un KP: {index, fraction} entre el poste index y el siguiente, a la distancia proporcional; {before}
 * antes del primero o {after} después del último, a NEAR_END como mucho; {outside} si no es de esta vía; y {after} sin
 * KP o sin postes. De los vanos que lo contienen vale el más corto (y de dos iguales, el primero), y uno de más de
 * JUMP_SPAN no es un vano: en una vía con la kilometración reiniciada, el salto de un tramo a otro (del 17+967 al
 * -0+077.96 en la TRACK 1 del EP11A) lo contendría casi todo.
 */
export function insulatorSlot(profiles, kp) {
    const value = number(kp)
    if (profiles.length === 0 || value === null) {
        return {after: true}
    }
    let best = null
    const kps = []
    for (let i = 0; i < profiles.length; i++) {
        const from = number(profiles[i].kp)
        if (from !== null) {
            kps.push(from)
        }
        const to = i + 1 < profiles.length ? number(profiles[i + 1].kp) : null
        if (from === null || to === null) {
            continue
        }
        const length = Math.abs(to - from)
        if (length <= JUMP_SPAN && value >= Math.min(from, to) && value <= Math.max(from, to)
            && (best === null || length < best.length)) {
            best = {index: i, fraction: from === to ? 0.5 : (value - from) / (to - from), length}
        }
    }
    if (best !== null) {
        return {index: best.index, fraction: best.fraction}
    }
    if (kps.length === 0) {
        return {after: true}
    }
    const toFirst = Math.abs(value - kps[0])
    const toLast = Math.abs(value - kps[kps.length - 1])
    if (toFirst <= toLast && toFirst <= NEAR_END) {
        return {before: true}
    }
    return toLast <= NEAR_END ? {after: true} : {outside: true}
}

/**
 * Dónde está un aislador en la vía dibujada: en su KP si es de esta vía y, en una vía en la que tiene agujas, está cerca de
 * una; si no, el de conexión de vías, en su aguja de esta vía; y si tampoco, fuera de la vía ({outside}). En una vía de
 * estación con su kilometración propia, el KP de un aislador y el de su aguja en ella pueden ser los de la vía
 * principal: no dicen dónde está y no se dibuja donde caerían.
 */
export function insulatorPlace(mark, trackName, profiles) {
    const own = (mark.switches ?? []).filter((aguja) => aguja.track === trackName && number(aguja.kp) !== null
        && !insulatorSlot(profiles, aguja.kp).outside)
    const slot = insulatorSlot(profiles, mark.kp)
    const value = number(mark.kp)
    if (!slot.outside && value !== null
        && (own.length === 0 || own.some((aguja) => Math.abs(number(aguja.kp) - value) <= SWITCH_REACH))) {
        return {kp: mark.kp, slot, own: own[0] ?? null, onTrack: true}
    }
    if (isBranch(mark) && own.length > 0) {
        return {kp: own[0].kp, slot: insulatorSlot(profiles, own[0].kp), own: own[0], onTrack: false}
    }
    return {kp: mark.kp, slot: {outside: true}, own: null, onTrack: false}
}

/** Dónde va lo de ese KP, con los postes en xs: en su vano, o medio paso fuera del primero o del último. */
export function insulatorX(profiles, kp, xs) {
    const slot = insulatorSlot(profiles, kp)
    if (slot.before) {
        return Math.max(12, xs[0] - STEP / 2)
    }
    if (slot.after || slot.outside) {
        return (xs.length > 0 ? xs[xs.length - 1] : MARGIN) + STEP / 2
    }
    return xs[slot.index] + slot.fraction * (xs[slot.index + 1] - xs[slot.index])
}

/** Si un aislador se dibuja como rama: el que no es en vía. Uno que no dice cómo está instalado sigue sobre la vía. */
export function isBranch(mark) {
    return Boolean(mark.installationType) && mark.installationType !== 'IN_TRACK'
}

/**
 * La rama de un aislador de conexión de vías, en x: sale de la vía en x1 (su aguja en esta vía) y acaba en x2 (su
 * aguja en la otra, si su KP es de esta vía y está cerca), y el aislador va en la fracción t de ella, la de su KP entre
 * las dos ({@link insulatorPlace}). Sin una de las dos agujas, la rama es simétrica respecto al aislador; sin ninguna, o
 * tan corta que no se vería, de BRANCH_RUN centrada en él; y el que no está en esta vía por su KP, en su aguja, sube desde
 * ella. Con x se da dónde va el aislador (uno que se reparte antes del primer poste, después del último o fuera de la
 * vía), y la rama, de BRANCH_RUN, se centra en él.
 */
export function insulatorBranch(mark, trackName, profiles, xs, x = null) {
    if (x !== null) {
        return {x1: x - BRANCH_RUN / 2, x2: x + BRANCH_RUN / 2, t: 0.5}
    }
    const at = (kp) => insulatorX(profiles, kp, xs)
    const place = insulatorPlace(mark, trackName, profiles)
    const here = place.onTrack ? at(mark.kp) : null
    const near = number(place.own?.kp ?? mark.kp)
    const other = (mark.switches ?? []).find((aguja) => aguja !== place.own && aguja.track !== trackName
        && number(aguja.kp) !== null && !insulatorSlot(profiles, aguja.kp).outside
        && Math.abs(number(aguja.kp) - near) <= SWITCH_REACH)
    let x1 = place.own ? at(place.own.kp) : null
    let x2 = other ? at(other.kp) : null
    if (here === null) {
        // En su aguja de esta vía: la rama sube desde ella.
        return {x1, x2: x2 !== null && Math.abs(x2 - x1) >= BRANCH_RUN / 2 ? x2 : x1 + BRANCH_RUN, t: 0.5}
    }
    if (x1 !== null && x2 === null) {
        x2 = 2 * here - x1
    } else if (x1 === null && x2 !== null) {
        x1 = 2 * here - x2
    }
    if (x1 === null || Math.abs(x2 - x1) < BRANCH_RUN / 2) {
        x1 = here - BRANCH_RUN / 2
        x2 = here + BRANCH_RUN / 2
    }
    return {x1, x2, t: Math.max(0.15, Math.min(0.85, (here - x1) / (x2 - x1)))}
}

/**
 * Las líneas del rótulo de un aislador: su nombre, cómo está instalado, la otra vía y su estación, y sus agujas; y el
 * que no es de esta vía por su KP ni por sus agujas, que lo dice con su KP.
 */
export function insulatorLines(mark, trackName, outside = false) {
    const other = otherTrack(mark, trackName)
    return [
        {text: mark.name || 'Aislador', name: true},
        {text: installation(mark.installationType)},
        {text: join(' · ', other ? `↔ ${other}` : null, mark.station)},
        {text: mark.switches.map(switchLabel).join(', ')},
        {text: outside ? `Fuera de esta vía · KP ${mark.kp ?? '?'}` : null, outside: true},
    ].filter((line) => line.text)
}

/** El nombre de una estación sobre su banda: «NET · Netanya». */
export function stationLabel(zone) {
    return join(' · ', zone.name, zone.fullName)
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
 * Lo que un poste ocupa en cada fila de su lado, con su ancho: su cuadrado (y sus ménsulas), cada seccionador y cada
 * fila de su bloque. La clave es la fila, igual para todos los postes del lado, que es lo que las alinea.
 */
function cellsOf(profile, rows) {
    const cells = [{key: 'pole', width: Math.max(2 * POLE_HALF, -2 * armOffset(0, profile.cantilevers.length) + 6)}]
    profile.disconnectors.forEach((_, k) => cells.push({key: `switch-${k}`, width: 2 * DISCONNECTOR_HALF}))
    for (const row of rows) {
        const text = row.text(profile)
        if (text) {
            cells.push({key: row.key, width: textWidth(text, row.font), text, font: row.font})
        }
    }
    profile.disconnectors.forEach((disconnector, k) => {
        cells.push({key: `disconnector-${k}`, width: textWidth(disconnectorLabel(disconnector), DISCONNECTOR_FONT),
            text: disconnectorLabel(disconnector), font: DISCONNECTOR_FONT, disconnector: true})
    })
    return cells
}

/**
 * El reparto entero del dibujo: la x de cada poste (xs) y su lado, la altura de la vía, el ancho y el alto, y de cada
 * cosa dónde va: los postes con sus ménsulas, sus seccionadores y las filas de su bloque, el hilo, los vanos, los
 * aisladores con su rótulo y su línea de llamada, y las estaciones con su banda y su nombre.
 *
 * @param {object} schematic la proyección normalizada
 * @param {{sideOf?: Function}} [options] de qué lado va cada poste: sideOf, abajo todos, mientras el maestro no lo diga
 */
export function schematicLayout(schematic, {sideOf: sideOfPole = sideOf, labelRoom = 0} = {}) {
    const {profiles, sectionInsulators: insulators, trackName} = schematic
    const sides = profiles.map(sideOfPole)
    const count = {top: sides.filter((side) => side === 'top').length, bottom: sides.filter((side) => side === 'bottom').length}
    // Los rótulos de los aisladores, del lado con menos postes; los vanos, del otro.
    const labelSide = insulators.length === 0 ? null : count.top <= count.bottom ? 'top' : 'bottom'
    const spanSide = labelSide ? opposite(labelSide) : count.top > count.bottom ? 'top' : 'bottom'
    const hasSpans = profiles.slice(0, -1).some((profile) => spanLabel(profile))
    const places = insulators.map((mark) => insulatorPlace(mark, trackName, profiles))
    const lines = insulators.map((mark, k) => insulatorLines(mark, trackName, Boolean(places[k].slot.outside)))
    const labelLines = Math.max(0, ...lines.map((rows) => rows.length))
    const labelWidths = lines.map((rows) => Math.max(...rows.map((line) => textWidth(line.text, LABEL_FONT))) + GAP + labelRoom)

    // Lo que hay a cada lado de la vía, de dentro hacia fuera, como distancias a su eje.
    const geometry = {}
    for (const side of ['top', 'bottom']) {
        const here = profiles.filter((_, i) => sides[i] === side)
        let distance = CORE
        const span = hasSpans && spanSide === side ? distance + 2 : null
        if (span !== null) {
            distance += 2 + LINE
        }
        // Las ramas de los aisladores de conexión suben hasta BRANCH_RISE: sus rótulos, por encima.
        if (labelSide === side && insulators.some(isBranch)) {
            distance = Math.max(distance, BRANCH_RISE + BRANCH_MARK)
        }
        const label = labelSide === side ? distance + 8 : null
        if (label !== null) {
            distance += 8 + labelLines * LINE + 4
        }
        const pole = distance + 4 + POLE_HALF
        const switches = Math.max(0, ...here.map((profile) => profile.disconnectors.length))
        const rows = POLE_ROWS.filter((row) => here.some((profile) => row.text(profile)))
        const block = pole + POLE_HALF + 4 + (switches > 0 ? switches * DISCONNECTOR_STEP + 2 : 0)
        const slots = [...rows.map((row) => row.key), ...Array.from({length: switches}, (_, k) => `disconnector-${k}`)]
        geometry[side] = {
            span, label, pole, rows, switches, block, slots,
            extent: here.length > 0 ? block + slots.length * LINE + 4 : distance + 4,
        }
    }

    // Las estaciones que se pueden situar: su nombre va arriba, en filas que se reparten después.
    const zones = (schematic.stationZones ?? []).filter((zone) => number(zone.fromKp) !== null && number(zone.toKp) !== null)

    // Dónde va cada poste: el paso de siempre, o lo que piden su vano, los rótulos de los aisladores de su vano y,
    // fila a fila, lo que ya hay en su lado.
    const slots = places.map((place) => place.slot)
    const inSpan = new Array(Math.max(0, profiles.length - 1)).fill(0)
    let before = 0
    let after = 0
    slots.forEach((slot, k) => {
        if (slot.before) {
            before += labelWidths[k]
        } else if (slot.after || slot.outside) {
            after += labelWidths[k]
        } else {
            inSpan[slot.index] += labelWidths[k]
        }
    })
    const cells = profiles.map((profile, i) => cellsOf(profile, geometry[sides[i]].rows))
    const reach = {top: {}, bottom: {}}
    const xs = []
    profiles.forEach((profile, i) => {
        let x
        if (i === 0) {
            x = Math.max(MARGIN, before > 0 ? 4 + before + LABEL_MARGIN : 0)
            for (const cell of cells[i]) {
                x = Math.max(x, cell.width / 2 + GAP)
            }
        } else {
            const previous = xs[i - 1]
            const span = spanLabel(profiles[i - 1])
            x = previous + STEP
            if (span) {
                x = Math.max(x, previous + textWidth(span, SPAN_FONT) + 2 * GAP + 10)
            }
            if (inSpan[i - 1] > 0) {
                x = Math.max(x, previous + inSpan[i - 1] + 2 * LABEL_MARGIN)
            }
        }
        const row = reach[sides[i]]
        for (const cell of cells[i]) {
            if (row[cell.key] !== undefined) {
                x = Math.max(x, row[cell.key] + GAP + cell.width / 2)
            }
        }
        for (const cell of cells[i]) {
            row[cell.key] = x + cell.width / 2
        }
        xs.push(x)
    })
    const lastX = xs.length > 0 ? xs[xs.length - 1] : 0
    let width = Math.max(MIN_WIDTH, lastX + MARGIN, after > 0 ? lastX + LABEL_MARGIN + after + 4 : 0,
        ...Object.values(reach).flatMap((row) => Object.values(row).map((right) => right + GAP)),
        ...zones.map((zone) => textWidth(stationLabel(zone), STATION_FONT) + 8))
    width = Math.ceil(width)

    // Las estaciones: su banda de un KP a otro y su nombre arriba, en la primera fila en la que no pisa a nadie.
    const stations = []
    const lanes = []
    zones.map((zone) => {
        let x1 = Math.min(width - 8, Math.max(8, insulatorX(profiles, zone.fromKp, xs)))
        let x2 = Math.min(width - 8, Math.max(8, insulatorX(profiles, zone.toKp, xs)))
        if (x2 < x1) {
            [x1, x2] = [x2, x1]
        }
        if (x2 - x1 < 2 * ZONE_HALF) {
            const middle = (x1 + x2) / 2
            x1 = Math.max(4, middle - ZONE_HALF)
            x2 = Math.min(width - 4, middle + ZONE_HALF)
        }
        const text = stationLabel(zone)
        const half = textWidth(text, STATION_FONT) / 2
        const labelX = Math.min(width - 4 - half, Math.max(4 + half, (x1 + x2) / 2))
        return {zone, x1, x2, text, labelX, left: Math.min(x1, labelX - half), right: Math.max(x2, labelX + half)}
    }).sort((a, b) => a.left - b.left).forEach((station) => {
        let lane = lanes.findIndex((end) => end + GAP <= station.left)
        if (lane < 0) {
            lane = lanes.length
            lanes.push(0)
        }
        lanes[lane] = station.right
        stations.push({...station, lane})
    })

    const trackY = TOP + lanes.length * LANE + geometry.top.extent
    const height = Math.ceil(trackY + geometry.bottom.extent + 6)
    const at = (side, distance) => (side === 'top' ? trackY - distance : trackY + distance)
    // La línea base de un texto en la fila que empieza a esa distancia del eje.
    const baseline = (side, distance) => (side === 'top' ? trackY - distance - 3 : trackY + distance + 10)

    const poles = profiles.map((profile, i) => {
        const side = sides[i]
        const where = geometry[side]
        const x = xs[i]
        const n = profile.cantilevers.length
        return {
            profile, x, side,
            poleY: at(side, where.pole),
            // La ménsula sale del cuadrado hacia la vía y acaba en el hilo.
            arms: profile.cantilevers.map((arm, k) => ({arm, x: x + armOffset(k, n), fromY: at(side, where.pole - POLE_HALF),
                wireY: at(side, staggerOffset(arm))})),
            disconnectors: profile.disconnectors.map((disconnector, k) => ({disconnector,
                y: at(side, where.pole + POLE_HALF + 4 + k * DISCONNECTOR_STEP + DISCONNECTOR_STEP / 2)})),
            rows: cells[i].filter((cell) => cell.text).map((cell) => ({
                key: cell.disconnector ? 'disconnector' : cell.key, text: cell.text, font: cell.font,
                y: baseline(side, where.block + where.slots.indexOf(cell.key) * LINE),
            })),
        }
    })

    // El hilo de contacto: por la primera ménsula de cada poste que la tiene; las demás, de poste a poste si los
    // dos las llevan, como en un solape.
    const wires = []
    const main = poles.filter((pole) => pole.arms.length > 0).map((pole) => [pole.arms[0].x, pole.arms[0].wireY])
    if (main.length > 1) {
        wires.push({points: main, main: true})
    }
    for (let i = 0; i + 1 < poles.length; i++) {
        for (let k = 1; k < Math.min(poles[i].arms.length, poles[i + 1].arms.length); k++) {
            wires.push({points: [[poles[i].arms[k].x, poles[i].arms[k].wireY], [poles[i + 1].arms[k].x, poles[i + 1].arms[k].wireY]],
                main: false})
        }
    }

    const spans = profiles.slice(0, -1).map((profile, i) => {
        const text = spanLabel(profile)
        return text && {text, x: (xs[i] + xs[i + 1]) / 2, y: baseline(spanSide, geometry[spanSide].span)}
    }).filter(Boolean)

    // Los aisladores: su marca en su KP y su rótulo en su vano, del lado de los rótulos. El de conexión de vías, en su
    // rama; dos en el mismo sitio (los de una diagonal doble se cruzan en medio) se separan a lo largo de la suya. Lo que
    // va antes del primer poste, después del último o fuera de la vía (detrás de lo de después) se reparte en su sitio,
    // cada uno bajo su rótulo: en el mismo x se taparían.
    const clamp = (x) => Math.min(width - 4, Math.max(4, x))
    const region = (key) => {
        if (key === 'before') {
            return {from: 4, to: xs.length > 0 ? xs[0] - LABEL_MARGIN : width - 4}
        }
        return key === 'after' ? {from: lastX + LABEL_MARGIN, to: width - 4}
            : {from: xs[key] + LABEL_MARGIN, to: xs[key + 1] - LABEL_MARGIN}
    }
    const groups = new Map()
    slots.forEach((slot, k) => {
        const key = slot.before ? 'before' : slot.after || slot.outside ? 'after' : slot.index
        groups.set(key, [...(groups.get(key) ?? []), k])
    })
    const ends = [number(profiles[0]?.kp), number(profiles.at(-1)?.kp)]
    const away = (k, end) => (ends[end] === null || number(places[k].kp) === null ? 0
        : Math.abs(number(places[k].kp) - ends[end]))
    const spread = new Array(insulators.length).fill(null)
    for (const key of ['before', 'after']) {
        const members = groups.get(key) ?? []
        const {from, to} = region(key)
        // Medio paso fuera del primer poste o del último, como insulatorX.
        const anchor = key === 'before' ? Math.max(12, (xs[0] ?? MARGIN) - STEP / 2) : (xs.at(-1) ?? MARGIN) + STEP / 2
        const ideal = (k) => (key === 'before' ? anchor - away(k, 0) * 1e-6
            : anchor + (slots[k].outside ? 1 + k * 1e-6 : away(k, 1) * 1e-6))
        const placed = spreadLabels(members.map((k) => ({x: ideal(k), width: labelWidths[k]})), from, to)
        members.forEach((k, j) => {
            spread[k] = placed[j]
        })
    }
    const branches = []
    const points = []
    const marks = insulators.map((mark, k) => {
        if (!isBranch(mark)) {
            branches[k] = null
            return spread[k] ?? insulatorX(profiles, places[k].kp, xs)
        }
        const {x1: from, x2: to, t} = insulatorBranch(mark, trackName, profiles, xs, spread[k])
        const x1 = clamp(from)
        const x2 = clamp(to)
        const pointAt = (f) => ({x: x1 + f * (x2 - x1), distance: f * BRANCH_RISE})
        const candidates = [t, t + 0.22, t - 0.22, t + 0.44, t - 0.44].map((f) => Math.max(0.15, Math.min(0.85, f)))
        const free = candidates.find((f) => points.every((point) => Math.abs(point.x - pointAt(f).x) >= 2 * BRANCH_MARK
            || Math.abs(point.distance - pointAt(f).distance) >= 2 * BRANCH_MARK)) ?? t
        const point = pointAt(free)
        points.push(point)
        branches[k] = {x1, x2, point}
        return point.x
    })
    const centers = new Array(insulators.length)
    for (const [key, members] of groups) {
        if (key === 'before' || key === 'after') {
            members.forEach((k) => {
                centers[k] = spread[k]
            })
            continue
        }
        const {from, to} = region(key)
        const placed = spreadLabels(members.map((k) => ({x: marks[k], width: labelWidths[k]})), from, to)
        members.forEach((k, j) => {
            centers[k] = placed[j]
        })
    }
    const labelStart = labelSide ? geometry[labelSide].label : 0
    const placedInsulators = insulators.map((mark, k) => {
        const branch = branches[k]
        const from = branch ? branch.point.distance + BRANCH_MARK + 1 : INSULATOR_HALF + 1
        return {
            mark, x: marks[k], labelX: centers[k], outside: Boolean(slots[k].outside),
            branch: branch && branchGeometry(branch, trackY, at(labelSide, BRANCH_RISE), at(labelSide, branch.point.distance)),
            leader: {x1: marks[k], y1: at(labelSide, from), x2: centers[k], y2: at(labelSide, labelStart - 1)},
            lines: lines[k].map((line, j) => ({...line, y: baseline(labelSide, labelStart + j * LINE)})),
        }
    })

    return {
        xs, sides, trackY, width, height, labelSide, spanSide, poles, wires, spans,
        insulators: placedInsulators,
        stations: stations.map((station) => ({...station, labelY: TOP + station.lane * LANE + 10,
            bracketY: TOP + station.lane * LANE + 17})),
        band: {y1: trackY - CORE + 2, y2: trackY + CORE - 2},
    }
}

/**
 * La rama ya situada, para pintarla: la línea de la vía (x1, y1) a la otra (x2, y2), y los dos trazos del aislador
 * que la cortan en su punto, perpendiculares a ella y a BRANCH_GAP uno de otro.
 */
function branchGeometry(branch, trackY, endY, pointY) {
    const dx = branch.x2 - branch.x1
    const dy = endY - trackY
    const length = Math.hypot(dx, dy)
    const [ux, uy] = [dx / length, dy / length]
    const [nx, ny] = [-uy, ux]
    const strokes = [-BRANCH_GAP / 2, BRANCH_GAP / 2].map((offset) => {
        const cx = branch.point.x + offset * ux
        const cy = pointY + offset * uy
        return {x1: cx - BRANCH_MARK * nx, y1: cy - BRANCH_MARK * ny, x2: cx + BRANCH_MARK * nx, y2: cy + BRANCH_MARK * ny}
    })
    return {x1: branch.x1, y1: trackY, x2: branch.x2, y2: endY, strokes}
}

/** «Esquema · VIA 1 (EP4)». */
export function schematicTitle(schematic) {
    const name = schematic.trackName ?? `#${schematic.trackId}`
    return `Esquema · ${name}${schematic.executionPackageName ? ` (${schematic.executionPackageName})` : ''}`
}

/**
 * Los recuentos y las estaciones: «2 perfiles · 1 ménsula · 1 seccionador · 1 aislador · Estaciones: …». Las
 * estaciones son las que el servicio sitúa (con su nombre completo), o las de la vía si no sitúa ninguna. Se cuentan
 * los seccionadores, no los postes que llevan alguno: un poste puede llevar varios.
 */
export function schematicSummary(schematic) {
    const profiles = schematic.profiles
    const cantilevers = profiles.reduce((total, profile) => total + profile.cantilevers.length, 0)
    const disconnectors = profiles.reduce((total, profile) => total + profile.disconnectors.length, 0)
    const names = schematic.stationZones.length > 0
        ? schematic.stationZones.map((zone) => (zone.fullName ? `${zone.name} (${zone.fullName})` : zone.name))
        : schematic.stations
    const stations = names.length === 0 ? 'sin estaciones' : `Estaciones: ${names.join(', ')}`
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
    addIf(parts, 'desnivel carril-base ', profile.railPoleDistance, ' mm')
    if (profile.sectionings.length > 0) {
        parts.push(`seccionamiento ${profile.sectionings.join(', ')}`)
    }
    return parts.join(' · ')
}

export function armTitle(arm) {
    const parts = [arm.type ? `Ménsula ${arm.type}` : 'Ménsula']
    addIf(parts, 'descentramiento ', arm.stagger, ' cm')
    addIf(parts, 'altura hilo ', arm.cwHeight, ' m')
    addIf(parts, 'altura del sistema ', arm.catenaryHeight, ' m')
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

/** «Estación NET · Netanya · KP 65.411 a 65.590». */
export function stationTitle(zone) {
    return `Estación ${stationLabel(zone)} · KP ${zone.fromKp} a ${zone.toKp}`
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

function opposite(side) {
    return side === 'top' ? 'bottom' : 'top'
}

function addIf(parts, prefix, value, unit = '') {
    if (value !== null && value !== undefined && String(value).trim() !== '') {
        parts.push(`${prefix}${value}${unit}`)
    }
}

function count(n, singular, plural) {
    return `${n} ${n === 1 ? singular : plural}`
}
