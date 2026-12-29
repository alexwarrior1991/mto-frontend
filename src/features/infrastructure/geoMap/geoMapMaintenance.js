/**
 * El mantenimiento sobre el mapa cartográfico: de lo que responde mto-maintenance (GET /reports/map) y de los postes con
 * coordenadas de mto-configuration (GET /tracks/map), a las opciones de buildGeoMapModel. Cada poste y su vano van del color
 * de su estado; los seccionadores y los aisladores, en su sitio, y encima, los defectos.
 *
 * Como el resto del núcleo, no importa nada y se copia tal cual a mto-backoffice: los colores, los nombres y los textos le
 * llegan por parámetro. Dónde va cada cosa lo dice el servicio (`position`, sobre los postes de su vía en su orden): aquí solo
 * se pasa a coordenadas, entre los dos postes que la tienen en medio. Lo que no tiene sitio, o cae donde ningún poste está
 * situado, no se pinta.
 */

/** Lo que dice. Quien lo porta con otros textos los pasa en `texts`. */
export const GEO_MAINTENANCE_TEXTS = Object.freeze({
    state: 'Revisión',
    lastChecked: 'Última revisión',
    due: 'Próxima',
    never: 'Nunca',
    openDefects: 'Defectos abiertos',
    resolvedDefects: 'Defectos resueltos',
    none: 'Ninguno',
    open: 'Abierto',
    resolved: 'Resuelto',
    openDefect: 'Defecto abierto',
    resolvedDefect: 'Defecto resuelto',
    equipment: 'Seccionador o aislador',
    noState: 'Sin datos de mantenimiento',
    days: (days) => `${days} ${days === 1 ? 'día' : 'días'}`,
})

/** Cómo llama buildGeoMapModel a cada estado de una revisión. */
const STATE_KEYS = Object.freeze({CHECKED: 'DONE', IN_PROGRESS: 'IN_PROGRESS', PENDING: 'PENDING'})

/** Los defectos del popup que llevan su enlace: los demás se cuentan, y están en la ficha del activo. */
const MAX_LINKS = 3

/**
 * @param {object} map lo que responde GET /reports/map de mto-maintenance
 * @param {object} response lo que responde GET /tracks/map de mto-configuration
 * @param {object} options
 * @param {Record<'CHECKED'|'IN_PROGRESS'|'PENDING', {label: string, color: string}>} options.states
 * @param {Record<string, {label: string, color: string, ink: string}>} options.severities de la más grave a la más leve
 * @param {Record<string, string>} options.kinds el nombre de cada tipo de activo
 * @param {(defectId: string) => string} options.defectHref la ficha de un defecto
 * @param {object} [options.texts] textos que sustituyen a los de GEO_MAINTENANCE_TEXTS
 * @returns {object} las opciones de buildGeoMapModel: colorBy, progress, states, noState, poleRows, marks y legend
 */
export function maintenanceGeoOptions(map, response, {states, severities, kinds, defectHref, texts: own = {}}) {
    const texts = {...GEO_MAINTENANCE_TEXTS, ...own}
    const context = {states, severities, order: Object.keys(severities), kinds, defectHref, texts}
    const tracks = (map?.tracks ?? []).filter((track) => track.trackId !== null && track.trackId !== undefined)
    const located = new Map((response?.tracks ?? []).map((track) => [track.id, coordinatesOf(track)]))
    const poles = new Map(tracks.flatMap((track) => track.poles.map((pole) => [String(pole.sourceEntityId), {pole, track}])))
    return {
        colorBy: 'progress',
        progress: progressOf(response, tracks),
        states: Object.fromEntries(Object.entries(STATE_KEYS).map(([state, key]) => [key, states[state]])),
        noState: {label: texts.noState, color: '#ced4da', border: '#868e96'},
        texts: {progress: texts.state, noProgress: texts.noState},
        poleRows: (pole) => {
            const found = poles.get(String(pole.id))
            return found ? assetRows(found.pole, defectsOf(found.track, found.pole.id), context) : []
        },
        marks: tracks.flatMap((track) => marksOf(track, located.get(track.trackId) ?? new Map(), context)),
        legend: legendOf(context),
    }
}

/**
 * El avance de cada vía con la forma de un mapa de producción: sus postes por su perfil y, de cada vano, el estado del poste
 * del que sale, como en la cinta de la vía. Una vía sin nada que revisar se queda sin datos.
 */
function progressOf(response, tracks) {
    const byId = new Map(tracks.map((track) => [track.trackId, track]))
    return Object.fromEntries((response?.tracks ?? []).map(({id}) => {
        const track = byId.get(id)
        if (!track) {
            return [id, {status: 'error'}]
        }
        const poles = track.poles.map((pole) => ({profileId: pole.sourceEntityId, code: pole.name, kp: pole.kp, state: STATE_KEYS[pole.state], faded: !pole.matches}))
        return [id, {status: 'ready', map: {ratio: track.ratio, poles, spans: poles.map(({state, faded}, index) => ({index, state, faded}))}}]
    }))
}

/** Las coordenadas de los postes situados de una vía, por el id de su perfil. */
function coordinatesOf(track) {
    return new Map((track.poles ?? []).filter((pole) => pole.latitude !== null && pole.latitude !== undefined && pole.longitude !== null && pole.longitude !== undefined)
        .map((pole) => [String(pole.id), {lat: Number(pole.latitude), lng: Number(pole.longitude)}]))
}

/** Los equipos de una vía y, encima, una marca por sitio con defectos. */
function marksOf(track, coordinates, context) {
    const placeOf = (position) => between(track, coordinates, position)
    return [
        ...track.equipment.map((item) => equipmentMark(item, track, placeOf(item.position), context)),
        ...pinPlaces(track.defects).map((members) => pinMark(members, track, placeOf(members[0].position), context)),
    ].filter((mark) => mark !== null)
}

/** Las coordenadas de una posición: las de su poste o, entre dos, la parte que toque; con uno solo situado, las de ese. */
function between(track, coordinates, position) {
    if (position === null || position === undefined || track.poles.length === 0) {
        return null
    }
    const at = Math.max(0, Math.min(track.poles.length - 1, Number(position)))
    const from = coordinates.get(String(track.poles[Math.floor(at)].sourceEntityId))
    const to = coordinates.get(String(track.poles[Math.ceil(at)].sourceEntityId))
    if (!from || !to) {
        return from ?? to ?? null
    }
    const part = at - Math.floor(at)
    return {lat: from.lat + (to.lat - from.lat) * part, lng: from.lng + (to.lng - from.lng) * part}
}

function equipmentMark(item, track, place, context) {
    if (!place) {
        return null
    }
    const {states, kinds, texts} = context
    const kind = kinds[item.type] ?? item.type
    const state = states[item.state]
    return {
        // Un seccionador va en su poste: se aparta para que se vean los dos.
        id: item.id, ...place, shape: 'square', color: state?.color ?? '#868e96', faded: !item.matches, offset: item.type === 'DISCONNECTOR' ? [11, 0] : [0, 0],
        tooltip: [`${kind} ${item.name}`, state?.label ?? texts.noState].join(' · '),
        popup: {title: `${kind} ${item.name}`, rows: [[texts.state, state?.label ?? texts.noState], ...assetRows(item, defectsOf(track, item.id), context)],
            links: linksOf(defectsOf(track, item.id), context)},
    }
}

/** Los defectos de una vía por su activo y su sitio: un tramo puede tenerlos en varios. */
function pinPlaces(defects) {
    const places = new Map()
    for (const defect of defects.filter(({position}) => position !== null && position !== undefined)) {
        const key = `${defect.assetId}@${Number(defect.position)}`
        places.set(key, [...(places.get(key) ?? []), defect])
    }
    return [...places.values()]
}

function pinMark(members, track, place, context) {
    if (!place) {
        return null
    }
    const {severities, kinds} = context
    const defects = sorted(members, context)
    const [worst] = defects
    const severity = severities[worst.severity]
    return {
        id: `defect-${worst.id}`, ...place, shape: 'pin', color: severity?.color ?? '#868e96', ink: severity?.ink, hollow: !worst.open,
        faded: !defects.some((defect) => defect.matches), offset: [0, -13], text: defects.length > 1 ? String(defects.length) : worst.open ? '!' : '✓',
        tooltip: `${worst.assetName}: ${defects.map((defect) => [defect.code, ...describe(defect, context)].join(' · ')).join(' / ')}`,
        popup: {
            title: `${kinds[worst.assetType] ?? worst.assetType} ${worst.assetName}`,
            rows: defects.map((defect) => [defect.code, describe(defect, context).join(' · ')]),
            links: linksOf(defects, context),
        },
    }
}

/** «Alta · Abierto · 12 días». */
function describe(defect, {severities, texts}) {
    return [severities[defect.severity]?.label ?? defect.severity, defect.open ? texts.open : texts.resolved, texts.days(defect.days)]
}

function linksOf(defects, {defectHref}) {
    return defects.slice(0, MAX_LINKS).map((defect) => ({label: defect.code, href: defectHref(defect.id)}))
}

/** Cuándo se revisó algo, cuándo toca otra vez y cuántos defectos tiene. */
function assetRows(asset, defects, {texts}) {
    const open = defects.filter((defect) => defect.open).length
    return [
        [texts.lastChecked, dayText(asset.lastCheckedOn) ?? texts.never],
        ...(asset.dueOn ? [[texts.due, dayText(asset.dueOn)]] : []),
        [texts.openDefects, open === 0 ? texts.none : String(open)],
        ...(defects.length > open ? [[texts.resolvedDefects, String(defects.length - open)]] : []),
    ]
}

function defectsOf(track, assetId) {
    return track.defects.filter((defect) => defect.assetId === assetId)
}

/** Los abiertos primero; de ellos, los más graves, y de los iguales, los más viejos. */
function sorted(defects, {order}) {
    const rank = (severity) => (order.includes(severity) ? order.indexOf(severity) : order.length)
    return [...defects].sort((one, other) => Number(other.open) - Number(one.open) || rank(one.severity) - rank(other.severity) || other.days - one.days)
}

function legendOf({severities, order, texts}) {
    return [
        {kind: 'square', colors: ['#868e96'], label: texts.equipment},
        ...order.map((severity) => ({kind: 'pin', colors: [severities[severity].color], label: `${texts.openDefect}: ${severities[severity].label.toLowerCase()}`})),
        {kind: 'pin', colors: ['#5f6f67'], hollow: true, label: texts.resolvedDefect},
    ]
}

/** Un LocalDate, 2026-03-01, como 01/03/2026: sin pasar por ninguna zona. */
function dayText(day) {
    const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day ?? '')
    return parts ? `${parts[3]}/${parts[2]}/${parts[1]}` : null
}
