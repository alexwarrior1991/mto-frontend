import {formatQuantity} from '../../ui/format.js'

/**
 * Las cuentas del dibujo de un perfil en su ficha (el port de ProfileDrawing del backoffice): la sección de la
 * catenaria por el poste, a escala y en milímetros, como la sección tipo del OCS. Aquí solo se calcula dónde va
 * cada cosa; ProfileDrawing.jsx lo pinta.
 *
 * Lo que se dibuja sale de los datos del perfil y de sus ménsulas, en las unidades del maestro (README_API.md
 * §4 bis de mto-configuration):
 * - la vía: sus dos carriles (ancho de 1.435), las traviesas, el balasto y su eje;
 * - el poste, con la cara a poleGaugeLocation mm del eje, la base railPoleDistance mm por debajo de la cabeza del
 *   carril (un mástil, con su macizo) o, con el desnivel negativo, por encima (un soporte de túnel o de muro), y
 *   la ménsula articulada a heightCantileverSupport mm de la base;
 * - cada ménsula (hasta tres): el tubo de ménsula inclinado desde el poste hasta el sustentador, el tirante, el
 *   tubo de atirantado y el brazo hasta el hilo de contacto, a cwHeight m del carril, con el sustentador
 *   catenaryHeight m más arriba y el descentramiento (stagger, en cm) respecto al eje: negativo hacia el poste
 *   (atirantada: el brazo sale del lado del poste) y positivo hacia el otro (empujada: el tubo pasa el hilo y el
 *   brazo vuelve hacia el poste);
 * - las cotas: a la izquierda del poste, el desnivel carril-base y la altura del soporte; a la derecha, en una
 *   columna por ménsula, la altura del hilo y la del sistema; debajo, en una fila cada una, la distancia del eje
 *   al poste y el descentramiento de cada ménsula.
 *
 * No todo perfil es un poste (supportStructure): el tipo de soporte del perfil (o, si no lo dice, el tipo de poste,
 * donde el maestro apunta a veces el soporte) decide qué sujeta la catenaria, y eso es lo que se dibuja:
 * - MAST, un poste con su macizo: lo de siempre;
 * - PORTAL, un pendolón colgado del dintel de un pórtico o de una viga (S1, S2, S3, C-272…): el dintel arriba y el
 *   tubo que baja de él hasta su base, railPoleDistance mm por encima del carril, con la ménsula articulada en él;
 * - TUNNEL, un pendolón colgado de la bóveda de un túnel (S1T, S2T, S3T): lo mismo, bajo la bóveda;
 * - WALL, un soporte atornillado a un muro o al hastial (S-1T-W, S-1T-H, S-1T-R…): el muro con su placa;
 * - RIGID, catenaria rígida (OCR SUPPORT): ni poste ni ménsula. De la bóveda cuelgan dos varillas con su
 *   travesaño, y de él, por su aislador, el carril conductor con el hilo de contacto en su boca. No hay sustentador
 *   ni altura de sistema: sus cotas son la altura del hilo y su descentramiento.
 *
 * Ningún texto pisa a otro: las cotas verticales van cada una en su columna y las horizontales cada una en su
 * fila, y los números de las ménsulas se apartan entre sí. Lo que el perfil no trae se dibuja con un valor típico,
 * a trazos y sin cota; lo que se sale de lo razonable se dibuja en el tope y su cota dice el valor de verdad. El
 * maestro no dice a qué lado de la vía está el poste: se dibuja a la izquierda.
 */

/** La letra de las cotas, en px, y lo que ocupa un carácter (la letra es monoespaciada). */
export const FONT = 11
export const CHAR_EM = 0.6
/** Lo que se separan las filas de las cotas de abajo. */
export const LANE = 20
/** El margen del dibujo. */
export const PAD = 12
/** Lo que ocupa, como mucho, la geometría (sin las cotas), en px. */
export const TARGET_HEIGHT = 430
export const TARGET_WIDTH = 420
/** El radio de los números de las ménsulas, y lo que se separan. */
export const BADGE_R = 8

/** El color de cada ménsula, la primera la del hilo del esquema. */
export const ARM_COLORS = Object.freeze(['#1565c0', '#2e7d32', '#ef6c00'])

/** La mitad del ancho de vía, en mm (1.435 entre caras activas). */
export const RAIL_HALF = 717.5
const POLE_WIDTH = 300
/** El tubo de un pendolón, más fino que un poste, en mm. */
const DROP_TUBE_WIDTH = 160
/** El canto del dintel de un pórtico y el grosor de la bóveda de un túnel, como se dibujan, en mm. */
export const BEAM_DEPTH = 450
export const VAULT_DEPTH = 420
/** Lo que baja la bóveda de su clave a los bordes del dibujo, en mm. */
const VAULT_SAG = 700
/** El soporte de catenaria rígida, en mm: el carril conductor, su aislador, el travesaño y sus varillas. */
export const RIGID = Object.freeze({railHeight: 130, railWidth: 70, insulator: 320, barHalf: 550, barDepth: 70, rodOffset: 420, rod: 600})

/** Qué sujeta la catenaria en un perfil. */
export const STRUCTURE = Object.freeze({MAST: 'MAST', PORTAL: 'PORTAL', TUNNEL: 'TUNNEL', WALL: 'WALL', RIGID: 'RIGID'})
/** El macizo de un mástil: su media anchura y su canto, en mm. */
export const FOUNDATION_HALF = 450
export const FOUNDATION_DEPTH = 900

/**
 * Los valores típicos con los que se dibuja lo que falta (la sección tipo del OCS) y los topes de lo que se dibuja,
 * todo en mm salvo el ángulo, en grados.
 */
export const TYPICAL = Object.freeze({
    gauge: 2500, railToBase: 550, supportHeight: 6000, tunnelSupportHeight: 200,
    cwHeight: 5500, systemHeight: 1400, stagger: 0, armLength: 1150, armAngle: 8,
})
/** Lo típico de lo que no es un poste: la base, por encima del carril, y el soporte, corto. */
const TYPICAL_HANGING = Object.freeze({...TYPICAL, gauge: 1800, railToBase: -5200, supportHeight: 200})
const TYPICAL_WALL = Object.freeze({...TYPICAL, gauge: 2500, railToBase: -4500, supportHeight: 900})
const TYPICAL_OF = Object.freeze({MAST: TYPICAL, PORTAL: TYPICAL_HANGING, TUNNEL: TYPICAL_HANGING, WALL: TYPICAL_WALL, RIGID: TYPICAL})

const LIMITS = Object.freeze({
    gauge: [800, 7000], railToBase: [-8000, 3000], supportHeight: [100, 12000],
    cwHeight: [3000, 8000], systemHeight: [200, 3000], stagger: [-800, 800], armLength: [300, 2500], armAngle: [0, 45],
})

const LEGEND_END = ' Lo que el perfil no trae se dibuja a trazos con un valor típico, sin cota.'
const LEGEND_ARMS = ' y cada ménsula en su color, con el sustentador arriba y el hilo de contacto abajo. Las cotas en negro son las '
    + 'del soporte (distancia del eje, desnivel del carril a su base y altura de la ménsula) y las de color, las de cada '
    + 'ménsula (altura del hilo, altura del sistema y descentramiento).'
const LEGENDS = Object.freeze({
    MAST: 'Sección por el poste, a escala: la vía con sus dos carriles y su eje, el poste a la izquierda (el maestro no dice '
        + 'a qué lado está)' + LEGEND_ARMS + LEGEND_END,
    PORTAL: 'Sección por el pórtico, a escala: la vía con sus dos carriles y su eje, el dintel arriba y el pendolón que cuelga '
        + 'de él, a la izquierda del eje (el maestro no dice a qué lado está)' + LEGEND_ARMS + LEGEND_END,
    TUNNEL: 'Sección por el túnel, a escala: la vía con sus dos carriles y su eje, la bóveda y el pendolón que cuelga de ella, '
        + 'a la izquierda del eje (el maestro no dice a qué lado está)' + LEGEND_ARMS + LEGEND_END,
    WALL: 'Sección por el soporte, a escala: la vía con sus dos carriles y su eje, el muro con el soporte atornillado, a la '
        + 'izquierda (el maestro no dice a qué lado está)' + LEGEND_ARMS + LEGEND_END,
    RIGID: 'Sección por el soporte de catenaria rígida, a escala: la vía con sus dos carriles y su eje, la bóveda y, colgado de '
        + 'ella, el travesaño con su aislador y el carril conductor, con el hilo de contacto en su boca. No lleva poste, ménsula '
        + 'ni sustentador: las cotas son la altura del hilo y su descentramiento.' + LEGEND_END,
})

/** Lo que dice la ficha debajo del dibujo, según qué sujete la catenaria. */
export function drawingLegend(profile) {
    return LEGENDS[supportStructure(profile)]
}

/** La leyenda de un poste, la de siempre. */
export const DRAWING_LEGEND = LEGENDS.MAST

function codeOf(reference) {
    return String(reference?.code ?? '').trim().toUpperCase().replace(/\s+/g, ' ')
}

/** Qué estructura nombra un código del catálogo de soportes (o de postes, donde a veces se apunta el soporte). */
function structureOfCode(code) {
    if (code === 'OCR SUPPORT') {
        return STRUCTURE.RIGID
    }
    // Soporte en túnel para una, dos o tres ménsulas: cuelga de la bóveda.
    if (/^S-?[123]T$/.test(code)) {
        return STRUCTURE.TUNNEL
    }
    // Soporte en muro (tipos W, H, R y L), también con su suplemento («SUPL-5 + S-1T-W»).
    if (/(^|\s)S-?[123]T-?[WHRL]$/.test(code)) {
        return STRUCTURE.WALL
    }
    // Soporte en el dintel de un pórtico o de un semipórtico, silleta en una viga de estación, o en la marquesina.
    if (/^S[123](\/B7|\(DIAG\)|-CLAMP|-R)?$/.test(code) || /^C-27[2-5]B?$/.test(code) || /^S-?[123]T-?B\d$/.test(code)
        || code === 'SF-2PR' || code === 'BEAM SUPPORT' || code === 'CANOPY') {
        return STRUCTURE.PORTAL
    }
    return null
}

/**
 * Qué sujeta la catenaria en un perfil: lo dice su tipo de soporte y, si no, su tipo de poste. Sin ninguno que lo
 * diga, catenaria rígida si todas sus ménsulas lo son (tipo OCR), un soporte de muro si la base está por encima del
 * carril, y un poste en otro caso.
 */
export function supportStructure(profile) {
    const named = structureOfCode(codeOf(profile?.supportType)) ?? structureOfCode(codeOf(profile?.poleType))
    if (named) {
        return named
    }
    const cantilevers = cantileversOf(profile)
    if (cantilevers.length > 0 && cantilevers.every((cantilever) => codeOf(cantilever?.cantileverType) === 'OCR')) {
        return STRUCTURE.RIGID
    }
    const railToBase = toNumber(profile?.railPoleDistance)
    return railToBase !== null && railToBase < 0 ? STRUCTURE.WALL : STRUCTURE.MAST
}

/** Un número de lo que manda el servicio (texto o número), o null. */
export function toNumber(value) {
    if (value === null || value === undefined || String(value).trim() === '') {
        return null
    }
    const number = Number(value)
    return Number.isFinite(number) ? number : null
}

/**
 * Una medida para dibujar: su valor en mm (o null si no viene), lo que se dibuja (el valor dentro de sus topes, o
 * el típico si no viene) y si se supone.
 */
function measure(raw, factor, key, typical = TYPICAL) {
    const number = toNumber(raw)
    const value = number === null ? null : number * factor
    const [min, max] = LIMITS[key]
    const drawn = value === null ? typical[key] : Math.max(min, Math.min(max, value))
    return {value, drawn, assumed: value === null, outOfScale: value !== null && drawn !== value}
}

/** El texto de una cota: el valor del servicio tal cual llegó, sin ceros de más, y su unidad. */
export function measureText(raw, unit) {
    const text = formatQuantity(raw)
    return text === '' ? '' : `${text} ${unit}`
}

export function textWidth(text, font = FONT) {
    return [...String(text ?? '')].length * font * CHAR_EM
}

/** Las ménsulas de un perfil, como llegan (una ficha de un servicio anterior puede no traerlas). */
function cantileversOf(profile) {
    return Array.isArray(profile?.cantilevers) ? profile.cantilevers.slice(0, 3) : []
}

/**
 * La geometría de una ménsula en mm: x hacia la derecha desde el eje de la vía y y hacia arriba desde la cabeza
 * del carril. El poste tiene la cara en x = -gauge y la articulación del tubo en y = hingeY.
 */
function armGeometry(cantilever, index, gauge, hingeY) {
    const cw = measure(cantilever.cwHeight, 1000, 'cwHeight')
    const system = measure(cantilever.catenaryHeight, 1000, 'systemHeight')
    const stagger = measure(cantilever.stagger, 10, 'stagger')
    const steadyArm = cantilever.steadyArm ?? null
    const length = steadyArm ? measure(steadyArm.length, 1, 'armLength') : null
    const angle = measure(toNumber(cantilever.armAngle) === null ? null : Math.abs(toNumber(cantilever.armAngle)), 1, 'armAngle')

    const s = stagger.drawn
    const contact = {x: s, y: cw.drawn}
    const messenger = {x: s, y: cw.drawn + system.drawn}
    // Atirantada (hacia el poste) el brazo sale del lado del poste; empujada, del otro.
    const outward = s > 0 ? 1 : -1
    const radians = (angle.drawn * Math.PI) / 180
    const root = length
        ? {x: s + outward * length.drawn * Math.cos(radians), y: cw.drawn + length.drawn * Math.sin(radians)}
        : {x: s, y: cw.drawn + 150}
    const hinge = {x: -gauge, y: hingeY}
    // El tubo de ménsula, del poste al apoyo del sustentador y un poco más allá.
    const support = {x: messenger.x, y: messenger.y - 60}
    const dx = support.x - hinge.x
    const dy = support.y - hinge.y
    const norm = Math.hypot(dx, dy) || 1
    const bracketEnd = {x: support.x + (dx / norm) * 250, y: support.y + (dy / norm) * 250}
    // El tirante, de la articulación de arriba al tubo, cerca de su punta.
    const upperHinge = {x: -gauge, y: Math.max(hingeY + 600, messenger.y + 500)}
    const stayEnd = {x: hinge.x + dx * 0.82, y: hinge.y + dy * 0.82}
    // El tubo de atirantado, del poste a la raíz del brazo y un poco más allá.
    const tubeEnd = {x: root.x + 120, y: root.y}
    const registration = {from: {x: -gauge, y: root.y}, to: tubeEnd}
    // La péndola del tubo de atirantado, colgada del tubo de ménsula donde este pasa por encima.
    const dropperX = Math.min(tubeEnd.x - 200, bracketEnd.x - 100)
    const t = (dropperX - hinge.x) / ((bracketEnd.x - hinge.x) || 1)
    const bracketYAtDropper = hinge.y + t * (bracketEnd.y - hinge.y)
    const dropper = dropperX > -gauge + 200 && bracketYAtDropper > root.y + 80
        ? {x: dropperX, from: bracketYAtDropper, to: root.y}
        : null

    return {
        index, cantilever, color: ARM_COLORS[index % ARM_COLORS.length],
        cw, system, stagger, length, angle,
        contact, messenger, root, hinge, upperHinge, bracketEnd, stayEnd, registration, dropper,
        withSteadyArm: Boolean(steadyArm),
    }
}

/**
 * El soporte de catenaria rígida de una «ménsula»: el hilo de contacto en la boca del carril conductor, el aislador
 * encima, el travesaño y las dos varillas que lo cuelgan de la bóveda (hasta dónde suben lo dice el dibujo entero).
 */
function rigidGeometry(cantilever, index) {
    const cw = measure(cantilever.cwHeight, 1000, 'cwHeight')
    const stagger = measure(cantilever.stagger, 10, 'stagger')
    const s = stagger.drawn
    const contact = {x: s, y: cw.drawn}
    const railTop = contact.y + RIGID.railHeight
    const barY = railTop + RIGID.insulator
    return {
        index, cantilever, color: ARM_COLORS[index % ARM_COLORS.length], rigid: true,
        cw, stagger, contact, railTop,
        bar: {x1: s - RIGID.barHalf, x2: s + RIGID.barHalf, y: barY},
        rods: [s - RIGID.rodOffset, s + RIGID.rodOffset],
    }
}

/**
 * Las cuentas del dibujo: el tamaño, la escala, cada pieza en px y cada cota con su texto y su caja.
 *
 * @param {object} profile el perfil con la forma de su detalle (ProfileDTO)
 */
export function profileDrawing(profile) {
    const structure = supportStructure(profile)
    const rigid = structure === STRUCTURE.RIGID
    const hanging = structure === STRUCTURE.PORTAL || structure === STRUCTURE.TUNNEL
    const typical = TYPICAL_OF[structure]
    const gauge = measure(profile?.poleGaugeLocation, 1, 'gauge', typical)
    const railToBase = measure(profile?.railPoleDistance, 1, 'railToBase', typical)
    // Lo que no es un poste tiene la base por encima del carril: un dato que diga lo contrario se dibuja con lo típico.
    if (structure !== STRUCTURE.MAST && railToBase.drawn >= 0) {
        railToBase.drawn = typical.railToBase
    }
    const tunnel = railToBase.drawn < 0
    const supportHeight = measure(profile?.heightCantileverSupport, 1, 'supportHeight', typical)
    if (supportHeight.assumed && tunnel) {
        supportHeight.drawn = typical === TYPICAL ? TYPICAL.tunnelSupportHeight : typical.supportHeight
    }
    const G = gauge.drawn
    const baseY = -railToBase.drawn
    const hingeY = baseY + supportHeight.drawn
    const arms = cantileversOf(profile).map((cantilever, index) => (rigid
        ? rigidGeometry(cantilever, index) : armGeometry(cantilever, index, G, hingeY)))

    const supportWidth = hanging ? DROP_TUBE_WIDTH : POLE_WIDTH
    const highest = rigid
        ? Math.max(TYPICAL.cwHeight + RIGID.railHeight + RIGID.insulator, ...arms.map((arm) => arm.bar.y))
        : Math.max(hingeY, ...arms.map((arm) => arm.upperHinge.y), TYPICAL.cwHeight + TYPICAL.systemHeight)
    // De dónde cuelga: el dintel o la clave de la bóveda, por encima de todo lo demás.
    const structureY = highest + (rigid ? RIGID.rod : hanging ? 500 : 400)
    const overhead = structure === STRUCTURE.PORTAL ? BEAM_DEPTH : (structure === STRUCTURE.TUNNEL || rigid) ? VAULT_DEPTH : 0
    const topY = structureY
    const groundY = -800
    const foundationBottom = structure === STRUCTURE.MAST && !tunnel ? Math.min(groundY, baseY - FOUNDATION_DEPTH) : groundY
    const xs = [2600, RAIL_HALF + 600, ...(rigid
        ? [-2600, ...arms.flatMap((arm) => [arm.bar.x1 - 300, arm.bar.x2 + 300])]
        : [-G - supportWidth - (structure === STRUCTURE.MAST && !tunnel ? FOUNDATION_HALF : 200),
            ...arms.flatMap((arm) => [arm.registration.to.x, arm.bracketEnd.x, arm.messenger.x + 200])])]
    const geoLeft = Math.min(...xs) - 200
    const geoRight = Math.max(...xs) + 200
    const geoBottom = foundationBottom - 150
    const geoTop = topY + overhead + 150
    const k = Math.min(TARGET_HEIGHT / (geoTop - geoBottom), TARGET_WIDTH / (geoRight - geoLeft))
    // La bóveda: su intradós, con la clave sobre el centro del dibujo y los bordes algo más bajos.
    const vaultY = (x) => structureY - VAULT_SAG * (2 * ((x - geoLeft) / (geoRight - geoLeft)) - 1) ** 2
    if (rigid) {
        arms.forEach((arm) => {
            arm.rods = arm.rods.map((x) => ({x, from: arm.bar.y, to: vaultY(x)}))
        })
    }
    // El tubo de un pendolón, de su base al dintel o a la bóveda.
    const tube = hanging
        ? {x1: -G - DROP_TUBE_WIDTH, x2: -G, from: baseY, to: structure === STRUCTURE.TUNNEL ? vaultY(-G - DROP_TUBE_WIDTH / 2) : structureY}
        : null

    // Las columnas de las cotas verticales: dos a la izquierda (las del poste) y una por ménsula a la derecha.
    const leftDims = []
    // La catenaria rígida no tiene poste: ni su distancia, ni su base, ni la altura de su ménsula.
    if (!rigid && !railToBase.assumed && railToBase.value !== 0) {
        leftDims.push({key: 'railToBase', from: 0, to: baseY, text: measureText(profile.railPoleDistance, 'mm'),
            title: 'Desnivel de la cabeza del carril a la base del soporte', fromX: -RAIL_HALF, toX: -G - supportWidth})
    }
    if (!rigid && !supportHeight.assumed) {
        leftDims.push({key: 'supportHeight', from: baseY, to: hingeY, text: measureText(profile.heightCantileverSupport, 'mm'),
            title: 'Altura del soporte de la ménsula, desde su base', fromX: -G - supportWidth, toX: -G - supportWidth})
    }
    const columnWidth = (texts) => Math.ceil(Math.max(0, ...texts.map((text) => textWidth(text))) + 14)
    const leftWidths = leftDims.map((dim) => columnWidth([dim.text]))
    const rightDims = arms.map((arm) => [
        arm.cw.assumed ? null : {key: `cwHeight-${arm.index}`, from: 0, to: arm.contact.y, text: measureText(arm.cantilever.cwHeight, 'm'),
            title: arm.rigid ? `Altura del hilo de contacto ${arm.index + 1}` : `Altura del hilo de contacto de la ménsula ${arm.index + 1}`,
            fromX: RAIL_HALF, toX: arm.contact.x},
        arm.rigid || arm.system.assumed ? null : {key: `systemHeight-${arm.index}`, from: arm.contact.y, to: arm.messenger.y,
            text: measureText(arm.cantilever.catenaryHeight, 'm'), title: `Altura del sistema de la ménsula ${arm.index + 1}`,
            fromX: arm.contact.x, toX: arm.messenger.x},
    ].filter(Boolean))
    const rightWidths = rightDims.map((dims) => (dims.length === 0 ? 0 : columnWidth(dims.map((dim) => dim.text))))

    const leftSpace = leftWidths.reduce((sum, width) => sum + width, 0)
    const originX = PAD + leftSpace
    const X = (x) => originX + (x - geoLeft) * k
    const Y = (y) => PAD + (geoTop - y) * k
    const geoWidth = (geoRight - geoLeft) * k

    // Las cotas de abajo, cada una en su fila: la distancia del eje al poste y el descentramiento de cada ménsula.
    const bottomDims = []
    if (!rigid && !gauge.assumed) {
        bottomDims.push({key: 'gauge', from: -G, to: 0, text: measureText(profile.poleGaugeLocation, 'mm'), color: null,
            title: 'Distancia del eje de la vía a la cara del poste'})
    }
    arms.forEach((arm) => {
        if (!arm.stagger.assumed) {
            bottomDims.push({key: `stagger-${arm.index}`, from: 0, to: arm.contact.x, text: measureText(arm.cantilever.stagger, 'cm'),
                color: arm.color, title: arm.rigid
                    ? `Descentramiento del hilo ${arm.index + 1} respecto al eje de la vía`
                    : `Descentramiento de la ménsula ${arm.index + 1} (negativo, hacia el poste)`})
        }
    })

    const texts = []
    const dimensions = []
    // Columnas de la izquierda, de la más cercana al poste hacia fuera.
    let leftEdge = X(-G - supportWidth) - 6
    leftDims.forEach((dim, i) => {
        const lineX = leftEdge - 6
        const y1 = Y(dim.from)
        const y2 = Y(dim.to)
        const textY = (y1 + y2) / 2 + FONT / 3
        const text = {x: lineX - 4, y: textY, text: dim.text, anchor: 'end', color: null}
        dimensions.push({...dim, orientation: 'vertical', x: lineX, y1, y2, label: text, color: null,
            extensions: [{x1: X(dim.fromX), y1, x2: lineX, y2: y1}, {x1: X(dim.toX), y1: y2, x2: lineX, y2}]})
        texts.push(text)
        leftEdge -= leftWidths[i]
    })
    let rightEdge = originX + geoWidth
    rightDims.forEach((dims, i) => {
        if (dims.length === 0) {
            return
        }
        const lineX = rightEdge + 6
        dims.forEach((dim) => {
            const y1 = Y(dim.from)
            const y2 = Y(dim.to)
            const text = {x: lineX + 4, y: (y1 + y2) / 2 + FONT / 3, text: dim.text, anchor: 'start', color: arms[i].color}
            dimensions.push({...dim, orientation: 'vertical', x: lineX, y1, y2, label: text, color: arms[i].color,
                extensions: [{x1: X(dim.fromX), y1, x2: lineX, y2: y1}, {x1: X(dim.toX), y1: y2, x2: lineX, y2}]})
            texts.push(text)
        })
        rightEdge += rightWidths[i]
    })
    const lanesTop = Y(geoBottom) + 8
    bottomDims.forEach((dim, i) => {
        const y = lanesTop + i * LANE + LANE / 2
        const x1 = X(dim.from)
        const x2 = X(dim.to)
        const width = textWidth(dim.text)
        const left = Math.min(x1, x2)
        const right = Math.max(x1, x2)
        // Dentro de la cota si cabe; si no, por fuera, del lado de su punta.
        const inside = right - left >= width + 8
        const text = inside
            ? {x: (left + right) / 2, y: y - 4, text: dim.text, anchor: 'middle', color: dim.color}
            : (dim.to >= dim.from
                ? {x: right + 5, y: y + FONT / 3, text: dim.text, anchor: 'start', color: dim.color}
                : {x: left - 5, y: y + FONT / 3, text: dim.text, anchor: 'end', color: dim.color})
        // Las líneas de referencia bajan desde el pie de lo dibujado hasta la fila de la cota.
        const top = Y(geoBottom + 150)
        dimensions.push({...dim, orientation: 'horizontal', y, x1, x2, label: text,
            extensions: [{x1, y1: top, x2: x1, y2: y}, {x1: x2, y1: top, x2, y2: y}]})
        texts.push(text)
    })

    // Los números de las ménsulas, bajo el hilo de cada una, apartados para que no se toquen.
    const badges = arms.length < 2 ? [] : spreadBadges(arms.map((arm) => ({index: arm.index, x: X(arm.contact.x), y: Y(arm.contact.y) + 18,
        color: arm.color})))

    // El lienzo abarca la geometría, las columnas y todos los textos, con su margen.
    const boxes = texts.map(box)
    const minLeft = Math.min(PAD, ...boxes.map((b) => b.left))
    const shift = PAD - minLeft
    const right = Math.max(rightEdge, originX + geoWidth, ...boxes.map((b) => b.right), ...badges.map((b) => b.x + BADGE_R))
    const width = Math.ceil(right + shift + PAD)
    const height = Math.ceil(lanesTop + bottomDims.length * LANE + PAD)

    return {
        width, height, k,
        X: (x) => X(x) + shift, Y,
        structure, tunnel, gauge, railToBase, supportHeight, baseY, hingeY, topY, groundY, foundationBottom,
        // De dónde cuelga lo que no es un poste: el dintel (PORTAL) o la bóveda (TUNNEL, RIGID), y el tubo del pendolón.
        structureY, geoLeft, geoRight, vaultY, tube,
        arms,
        dimensions: dimensions.map((dim) => shifted(dim, shift)),
        texts: texts.map((text) => ({...text, x: text.x + shift})),
        badges: badges.map((badge) => ({...badge, x: badge.x + shift})),
    }
}

function shifted(dim, dx) {
    const label = {...dim.label, x: dim.label.x + dx}
    const extensions = dim.extensions.map((line) => ({...line, x1: line.x1 + dx, x2: line.x2 + dx}))
    return dim.orientation === 'vertical'
        ? {...dim, x: dim.x + dx, label, extensions}
        : {...dim, x1: dim.x1 + dx, x2: dim.x2 + dx, label, extensions}
}

/** La caja de un texto en px. */
export function box(text) {
    const width = textWidth(text.text)
    const left = text.anchor === 'end' ? text.x - width : text.anchor === 'middle' ? text.x - width / 2 : text.x
    return {left, right: left + width, top: text.y - FONT, bottom: text.y + 3}
}

/** Los números de las ménsulas, de izquierda a derecha, separados al menos su diámetro y un poco. */
export function spreadBadges(badges) {
    const sorted = [...badges].sort((a, b) => a.x - b.x || a.index - b.index)
    const minGap = BADGE_R * 2 + 4
    for (let i = 1; i < sorted.length; i++) {
        sorted[i] = {...sorted[i], x: Math.max(sorted[i].x, sorted[i - 1].x + minGap)}
    }
    return sorted.sort((a, b) => a.index - b.index)
}
