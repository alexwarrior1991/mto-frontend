import {DEFECT_SEVERITY} from '../../../api/maintenance/enums.js'
import {normalizeSchematic} from '../../infrastructure/schematicLayout.js'
import {severityColor, severityInk, stateColor} from './overviewColors.js'

/**
 * Las cuentas del mapa de una vía: de lo que da mto-maintenance (los postes en su orden, y cada cosa con su posición sobre el
 * eje de los postes: el poste i está en la posición i) a la cinta de toda la vía y al trozo que se dibuja con detalle. Dónde
 * está cada cosa lo dice el servicio; aquí solo se reparte y se recorta.
 */

/** Los postes que se dibujan de una vez: a tamaño real, poco más de una pantalla. */
export const STRETCH_POLES = 12

/** Lo que deja el rótulo de un aislador para su punto de estado y su marca de defecto, en px, repartido a los dos lados. */
export const INSULATOR_ROOM = 44

// ------------------------------------------------------------------------------------------------ la cinta

/** Los postes seguidos que se pintan igual, para que una vía de 600 no sean 600 rectángulos. */
export function ribbonRuns(poles) {
    const runs = []
    poles.forEach((pole, index) => {
        const last = runs.at(-1)
        if (last && last.state === pole.state && last.matches === pole.matches) {
            last.count += 1
        } else {
            runs.push({from: index, count: 1, state: pole.state, matches: pole.matches})
        }
    })
    return runs
}

/** Dónde cae una posición de la cinta, en %: el poste i ocupa de i a i + 1, y lo suyo va en su centro. */
export function ribbonPercent(position, poles) {
    return poles === 0 ? 0 : (Math.max(0, Math.min(poles, Number(position) + 0.5)) / poles) * 100
}

/** El poste que hay bajo un punto de la cinta, dado como fracción de su ancho. */
export function poleAt(fraction, poles) {
    return Math.max(0, Math.min(poles - 1, Math.floor(fraction * poles)))
}

// ------------------------------------------------------------------------------------------------ los defectos

/**
 * Las marcas: una por sitio con defectos, del color del más grave de los abiertos o, si no queda ninguno, del más grave de
 * los resueltos. Los que no están en la vía dibujada (sin posición) no llevan marca: salen en su lista.
 */
export function pinsOf(track, defects = track.defects) {
    const places = new Map()
    for (const defect of defects) {
        if (defect.position !== null && defect.position !== undefined) {
            const key = `${defect.assetId}@${Number(defect.position)}`
            places.set(key, [...(places.get(key) ?? []), defect])
        }
    }
    return [...places.entries()].map(([key, members]) => {
        const worst = [...members].sort(bySeriousness)[0]
        return {
            key, assetId: worst.assetId, position: Number(worst.position), defects: [...members].sort(bySeriousness), severity: worst.severity,
            open: worst.open, matches: members.some((defect) => defect.matches), color: severityColor(worst.severity), ink: severityInk(worst.severity),
            text: members.length > 1 ? String(members.length) : worst.open ? '!' : '✓',
            label: `${worst.assetName}: ${[...members].sort(bySeriousness).map(defectLabel).join('; ')}`,
        }
    }).sort((one, other) => one.position - other.position)
}

/** «DEF-000012, alta, abierto». */
function defectLabel(defect) {
    return [defect.code, DEFECT_SEVERITY.label(defect.severity).toLowerCase(), defect.open ? 'abierto' : 'resuelto'].join(', ')
}

const SEVERITY_ORDER = Object.freeze(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'])

/** Los abiertos primero; de ellos, los más graves, y de los iguales, los más viejos. */
export function bySeriousness(one, other) {
    return Number(other.open) - Number(one.open) || rank(one.severity) - rank(other.severity) || other.days - one.days
}

const rank = (severity) => (SEVERITY_ORDER.includes(severity) ? SEVERITY_ORDER.indexOf(severity) : SEVERITY_ORDER.length)

// ------------------------------------------------------------------------------------------------ el trozo

/** El trozo de `size` postes alrededor de uno, sin salirse de la vía: {from, to}, con `to` ya fuera. */
export function stretchAround(position, poles, size = STRETCH_POLES) {
    const from = Math.max(0, Math.min(poles - size, Math.round(position) - Math.floor(size / 2)))
    return {from, to: Math.min(poles, from + size)}
}

/** Lo primero que merece mirarse de una vía: su defecto abierto más grave de los que casan o, si no, lo primero que casa. */
export function firstPlaceOf(track) {
    const pin = pinsOf(track).filter((candidate) => candidate.matches).sort((one, other) => bySeriousness(one.defects[0], other.defects[0]))[0]
    return pin ? pin.position : Math.max(0, track.poles.findIndex((pole) => pole.matches))
}

/** Si una posición cae en un trozo, con medio vano de más a cada lado: lo de antes del primer poste es de él. */
const isInside = (position, {from, to}) => position !== null && position !== undefined && Number(position) > from - 1 && Number(position) < to

/**
 * El esquema de un trozo de vía, para SchematicSvg: el de mto-configuration, con sus ménsulas, su hilo y sus aisladores,
 * recortado a los postes que tocan; y mientras no llega, o si no se puede leer, uno sencillo con lo que sabe mantenimiento.
 */
export function stretchSchematic(track, schematic, stretch) {
    const poles = track.poles.slice(stretch.from, stretch.to)
    const equipment = track.equipment.filter((item) => isInside(item.position, stretch))
    const stationZones = track.stations.filter((station) => Number(station.from) < stretch.to && Number(station.to) > stretch.from - 1)
        .map((station) => ({name: station.name ?? `#${station.stationId}`, fullName: station.fullName,
            fromKp: kpAt(track, station.from, stretch, 'from'), toKp: kpAt(track, station.to, stretch, 'to')}))
    const base = schematic ? normalizeSchematic(schematic) : null
    const profiles = new Map((base?.profiles ?? []).map((profile) => [String(profile.id), profile]))
    const insulators = new Map((base?.sectionInsulators ?? []).map((mark) => [String(mark.id), mark]))
    return normalizeSchematic({
        trackId: track.trackId, trackName: track.trackName ?? base?.trackName,
        profiles: poles.map((pole) => profiles.get(String(pole.sourceEntityId)) ?? simpleProfile(pole, equipment)),
        sectionInsulators: equipment.filter((item) => item.type === 'SECTION_INSULATOR')
            .map((item) => insulators.get(String(item.sourceEntityId)) ?? simpleInsulator(item)),
        stationZones, stations: [],
    })
}

/** El kp de una posición del eje, recortada al trozo: el del poste, o el que cae entre dos. */
function kpAt(track, position, {from, to}, end) {
    const value = Math.max(from, Math.min(to - 1, Number(position)))
    const before = track.poles[Math.floor(value)]
    const after = track.poles[Math.ceil(value)]
    if (before.kp === null || after.kp === null) {
        return (end === 'from' ? after : before).kp
    }
    return Number(before.kp) + (Number(after.kp) - Number(before.kp)) * (value - Math.floor(value))
}

function simpleProfile(pole, equipment) {
    return {
        id: pole.sourceEntityId, code: pole.name, kp: pole.kp, sectionings: pole.sectioning ? [pole.sectioning] : [],
        cantilevers: Array.from({length: pole.cantilevers ?? 1}, (_, index) => ({id: `${pole.id}-${index}`})),
        disconnectors: equipment.filter((item) => item.type === 'DISCONNECTOR' && item.poleId === pole.id)
            .map((item) => ({id: item.sourceEntityId, name: item.name})),
    }
}

function simpleInsulator(item) {
    return {id: item.sourceEntityId, name: item.name, kp: item.kp, installationType: item.installationType, switches: []}
}

/**
 * Lo que el dibujo añade al esquema: de qué color va cada cosa, si se atenúa, y sus defectos. Una marca va en su poste, en su
 * seccionador o en su aislador; la de lo que no se dibuja (un tramo, un seccionador sin poste), sobre la vía, en su sitio.
 */
export function stretchOverlay(track, stretch, {pins = pinsOf(track), selected = null} = {}) {
    const byId = new Map()
    const add = (kind, asset) => byId.set(`${kind}:${asset.sourceEntityId}`, {kind, asset})
    track.poles.slice(stretch.from, stretch.to).forEach((pole) => add('pole', pole))
    track.equipment.filter((item) => isInside(item.position, stretch))
        .forEach((item) => add(item.type === 'DISCONNECTOR' ? 'disconnector' : 'insulator', item))
    const pinOf = new Map(pins.map((pin) => [pin.assetId, pin]))
    const drawn = new Set([...byId.values()]
        .filter(({kind, asset}) => kind !== 'disconnector' || (asset.poleId !== null && asset.poleId !== undefined)).map(({asset}) => asset.id))
    return {
        lookOf: (kind, id) => {
            const found = byId.get(`${kind}:${id}`)
            return found ? {assetId: found.asset.id, color: stateColor(found.asset.state), faded: !found.asset.matches,
                selected: found.asset.id === selected, pin: pinOf.get(found.asset.id) ?? null} : null
        },
        loosePins: pins.filter((pin) => !drawn.has(pin.assetId) && isInside(pin.position, stretch))
            .map((pin) => ({...pin, index: pin.position - stretch.from})),
    }
}

/** El activo de una vía por su id, con lo que hace falta para contarlo: su clase, su posición y sus defectos. */
export function assetOf(track, assetId) {
    const index = track.poles.findIndex((pole) => pole.id === assetId)
    const defects = track.defects.filter((defect) => defect.assetId === assetId).sort(bySeriousness)
    if (index >= 0) {
        return {...track.poles[index], type: 'PROFILE', position: index, defects}
    }
    const equipment = track.equipment.find((item) => item.id === assetId)
    if (equipment) {
        return {...equipment, defects}
    }
    // Un tramo de vía no se dibuja, pero puede tener defectos.
    const [defect] = defects
    return defect ? {id: assetId, name: defect.assetName, type: defect.assetType, kp: defect.kp, position: defect.position, defects} : null
}

/** Lo que es de una vía pero no se sabe dónde va en ella: sin su sitio no se dibuja, y se dice aparte. */
export function unplacedOf(track) {
    return track.equipment.filter((item) => item.position === null || item.position === undefined)
}
