/**
 * Las cuentas puras del mapa cartográfico de la catenaria (infraestructura/mapa): de lo que responde
 * mto-configuration (GET /tracks/map) y, si se colorea por avance, de los mapas de producción de cada vía
 * (GET /tracks/{id}/map de mto-production), a un modelo de dibujo plano, que se puede pasar a JSON tal cual y
 * que geoMapLeaflet.js pinta sin saber nada del dominio.
 *
 * Este fichero no importa nada: ni React, ni Mantine, ni Leaflet, ni el resto de la aplicación. Cómo se dice
 * un KP, un porcentaje o un estado de obra le llega por parámetro. Con geoMapLeaflet.js y geoMap.css se copia
 * tal cual a otro proyecto (mto-backoffice lo lleva igual).
 *
 * Aquí no se decide nada del dominio: qué postes tienen coordenadas, en qué orden van y dónde se corta la
 * línea (joinsPrevious) lo dice mto-configuration, y cómo está cada poste y cada vano, mto-production.
 */

/** Los diez colores de «Por vía», por el orden de la vía en la respuesta y en ciclo. */
export const TRACK_PALETTE = Object.freeze([
    '#1b7f5c', '#1c7ed6', '#e8590c', '#9c36b5', '#e03131', '#0c8599', '#f08c00', '#5f3dc4', '#2b8a3e', '#c2255c',
])

/** El verde oscuro de la marca: los accesos a vía. */
export const ACCESS_POINT_COLOR = '#0a5531'

/** El relleno de un poste desactivado en el maestro. */
export const DISABLED_OPACITY = 0.35

/** Lo que no casa con lo que se busca, si quien colorea lo dice (`faded` en un poste o en un vano). */
export const FADED_OPACITY = 0.2

export const COLOR_BY_TRACK = 'track'
export const COLOR_BY_PROGRESS = 'progress'

/** Cómo va la petición del mapa de producción de una vía. */
export const PROGRESS_LOADING = 'loading'
export const PROGRESS_READY = 'ready'
export const PROGRESS_ERROR = 'error'

/** Lo que dice el mapa. Quien lo porta con otros textos (sin tildes, otro idioma) los pasa en `texts`. */
export const GEO_MAP_TEXTS = Object.freeze({
    catenary: 'Catenaria (un color por vía)',
    pole: 'Poste',
    accessPoint: 'Acceso a vía',
    noProgress: 'Sin datos de obra',
    noCoordinates: 'Sin coordenadas',
    loading: 'Cargando…',
    code: 'Código',
    kp: 'KP',
    track: 'Vía',
    executionPackage: 'Paquete',
    poleType: 'Tipo de poste',
    latitude: 'Latitud',
    longitude: 'Longitud',
    progress: 'Estado de obra',
    disabled: 'Desactivado en el maestro',
    none: '—',
    polesOf: (located, profiles) => `${groupThousands(located)} de ${groupThousands(profiles)} ${profiles === 1 ? 'poste' : 'postes'}`,
    summary: (tracks, located, profiles) => `${groupThousands(tracks)} ${tracks === 1 ? 'vía' : 'vías'} · `
        + `${groupThousands(located)} de ${groupThousands(profiles)} ${profiles === 1 ? 'poste situado' : 'postes situados'}`,
})

const NO_STATE = Object.freeze({label: 'Sin datos de obra', color: '#ced4da', border: '#adb5bd'})

/** «2.400»: los miles con punto, también en un número de cuatro cifras. */
export function groupThousands(value) {
    const number = Number(value)
    if (!Number.isFinite(number)) {
        return String(value ?? '')
    }
    return String(Math.trunc(number)).replace(/\B(?=(\d{3})+(?!\d))/g, '.')
}

/** El color de una vía por su puesto en la respuesta. */
export function trackColor(index) {
    return TRACK_PALETTE[((index % TRACK_PALETTE.length) + TRACK_PALETTE.length) % TRACK_PALETTE.length]
}

/**
 * El modelo de dibujo del mapa.
 *
 * @param {object|null} response lo que responde GET /tracks/map
 * @param {object} [options]
 * @param {'track'|'progress'} [options.colorBy] un color por vía, o el estado de obra
 * @param {Record<string, {status: 'loading'|'ready'|'error', map?: object}>} [options.progress] por id de vía, su
 *        mapa de producción (solo por avance); la que falta se da por «cargando»
 * @param {Record<string, {label: string, color: string}>} [options.states] por estado de mto-production (DONE,
 *        IN_PROGRESS, PENDING), su nombre y su color: los del mapa de producción de la aplicación
 * @param {{label: string, color: string, border?: string}} [options.noState] lo que no casa o no tiene estado
 * @param {(kp: string) => string} [options.formatKp] el KP en km+m
 * @param {(ratio: number) => string} [options.formatRatio] una fracción como porcentaje
 * @param {(kind: string) => string} [options.accessPointKindLabel] el tipo de un acceso
 * @param {(trackId: number, executionPackageId: number|null) => string|null} [options.productionMapHref] el
 *        enlace al mapa de producción de una vía; nulo si no se ofrece
 * @param {(pole: object, track: object) => Array<[string, string]>} [options.poleRows] lo que se añade al popup de
 *        un poste, detrás de lo suyo
 * @param {GeoMapMark[]} [options.marks] marcas sobre el mapa (un defecto, un equipo), ya con su sitio
 * @param {GeoMapLegendEntry[]} [options.legend] lo que dicen esas marcas, detrás de la leyenda
 * @param {object} [options.texts] textos que sustituyen a los de GEO_MAP_TEXTS
 * @returns {GeoMapModel} ver el final del fichero
 */
export function buildGeoMapModel(response, options = {}) {
    const {
        colorBy = COLOR_BY_TRACK,
        progress = {},
        states = {},
        noState = NO_STATE,
        formatKp = (kp) => String(kp ?? ''),
        formatRatio = (ratio) => `${Math.round(Number(ratio) * 100)} %`,
        accessPointKindLabel = (kind) => String(kind ?? ''),
        productionMapHref = () => null,
        poleRows = () => [],
        marks = [],
        legend = [],
    } = options
    const texts = {...GEO_MAP_TEXTS, ...(options.texts ?? {})}
    const byProgress = colorBy === COLOR_BY_PROGRESS
    const none = {label: noState.label ?? texts.noProgress, color: noState.color ?? NO_STATE.color, border: noState.border ?? NO_STATE.border}
    const context = {byProgress, progress, states, none, formatKp, formatRatio, productionMapHref, poleRows, texts}

    const tracks = (Array.isArray(response?.tracks) ? response.tracks : []).map((track, index) => trackModel(track, index, context))
    // En la lista, las que no tienen ningún poste situado van al final, en su orden.
    const listed = [...tracks.filter((track) => track.hasCoordinates), ...tracks.filter((track) => !track.hasCoordinates)]
    const accessPoints = (Array.isArray(response?.accessPoints) ? response.accessPoints : [])
        .filter((point) => isCoordinate(point?.latitude) && isCoordinate(point?.longitude))
        .map((point) => ({
            id: point.id,
            trackId: point.trackId ?? null,
            lat: Number(point.latitude),
            lng: Number(point.longitude),
            enabled: point.enabled !== false,
            color: ACCESS_POINT_COLOR,
            tooltip: [point.name ?? `#${point.id}`, accessPointKindLabel(point.kind)].filter(Boolean).join(' · '),
        }))

    const located = tracks.reduce((count, track) => count + track.poles.length, 0)
    const profiles = numberOr(response?.profiles, tracks.reduce((count, track) => count + track.profiles, 0))
    return {
        colorBy: byProgress ? COLOR_BY_PROGRESS : COLOR_BY_TRACK,
        empty: located === 0,
        summary: texts.summary(tracks.length, numberOr(response?.located, located), profiles),
        tracks: listed,
        accessPoints,
        marks,
        legend: [...legendOf(byProgress, states, none, texts), ...legend],
        bounds: boundsOf(tracks.flatMap((track) => track.poles)),
    }
}

function trackModel(track, index, context) {
    const {byProgress, texts} = context
    const color = trackColor(index)
    const located = (Array.isArray(track?.poles) ? track.poles : [])
        .filter((pole) => isCoordinate(pole?.latitude) && isCoordinate(pole?.longitude))
    const state = byProgress && located.length > 0 ? progressOf(context.progress, track.id) : null
    const production = state?.status === PROGRESS_READY ? productionIndex(state.map) : null
    const name = String(track?.name ?? `#${track?.id}`)
    const packageName = track?.executionPackageName ?? null
    const href = context.productionMapHref(track.id, track.executionPackageId ?? null) ?? null

    const poles = located.map((pole) => {
        const poleState = byProgress ? stateOfPole(production, pole, context) : null
        const kp = context.formatKp(pole.kp)
        const lat = Number(pole.latitude)
        const lng = Number(pole.longitude)
        const code = String(pole.code ?? `#${pole.id}`)
        const enabled = pole.enabled !== false
        const rows = [
            [texts.code, code],
            [texts.kp, kp || texts.none],
            [texts.track, name],
            [texts.executionPackage, packageName ?? texts.none],
            [texts.poleType, pole.poleType ?? texts.none],
            [texts.latitude, lat.toFixed(6)],
            [texts.longitude, lng.toFixed(6)],
        ]
        if (byProgress) {
            rows.push([texts.progress, state?.status === PROGRESS_LOADING ? texts.loading : poleState.label])
        }
        rows.push(...context.poleRows(pole, track))
        return {
            id: pole.id,
            trackId: track.id,
            executionPackageId: track.executionPackageId ?? null,
            code,
            lat,
            lng,
            color: byProgress ? poleState.color : color,
            border: byProgress && poleState.border ? poleState.border : '#ffffff',
            opacity: poleState?.faded ? FADED_OPACITY : enabled ? 1 : DISABLED_OPACITY,
            enabled,
            tooltip: [code, kp, name].filter(Boolean).join(' · '),
            popup: {title: code, note: enabled ? null : texts.disabled, rows, productionMapHref: href},
        }
    })

    return {
        id: track.id,
        name,
        executionPackageId: track?.executionPackageId ?? null,
        executionPackageName: packageName,
        enabled: track?.enabled !== false,
        color: byProgress ? progressSwatch(state, context) : color,
        profiles: numberOr(track?.profiles, located.length),
        located: located.length,
        hasCoordinates: located.length > 0,
        countText: located.length > 0 ? texts.polesOf(located.length, numberOr(track?.profiles, located.length)) : texts.noCoordinates,
        progressText: progressText(state, context),
        progressStatus: state?.status ?? null,
        productionMapHref: located.length > 0 ? href : null,
        segments: segmentsOf(located, (from, to) => (byProgress ? stateOfSpan(production, from, to, context) : {color, dashed: false})),
        poles,
        bounds: boundsOf(poles),
    }
}

/**
 * Los tramos de catenaria de una vía: listas de puntos seguidos con el mismo trazo. La línea une cada poste con
 * el anterior solo si el servicio lo dice (joinsPrevious): donde no, se corta.
 */
function segmentsOf(poles, styleOf) {
    const segments = []
    let current = null
    for (let index = 1; index < poles.length; index += 1) {
        const from = poles[index - 1]
        const to = poles[index]
        if (to.joinsPrevious !== true) {
            current = null
            continue
        }
        const style = styleOf(from, to)
        const point = [Number(to.latitude), Number(to.longitude)]
        const opacity = style.faded ? FADED_OPACITY : 1
        if (current && current.color === style.color && current.dashed === style.dashed && current.opacity === opacity) {
            current.points.push(point)
            continue
        }
        current = {color: style.color, dashed: style.dashed, opacity, points: [[Number(from.latitude), Number(from.longitude)], point]}
        segments.push(current)
    }
    return segments
}

function progressOf(progress, trackId) {
    const own = progress?.[trackId] ?? progress?.[String(trackId)]
    if (!own || !own.status) {
        return {status: PROGRESS_LOADING}
    }
    return own.status === PROGRESS_READY && !own.map ? {status: PROGRESS_ERROR} : own
}

/**
 * Los postes de producción por su código (el mismo puede estar dos veces en una vía), y por el id de su perfil si lo dicen,
 * y sus vanos por su puesto.
 */
function productionIndex(map) {
    const poles = Array.isArray(map?.poles) ? map.poles : []
    const byCode = new Map()
    const byProfile = new Map()
    poles.forEach((pole, index) => {
        const code = String(pole?.code ?? '')
        byCode.set(code, [...(byCode.get(code) ?? []), index])
        if (pole?.profileId !== null && pole?.profileId !== undefined) {
            byProfile.set(String(pole.profileId), index)
        }
    })
    const spans = Array.isArray(map?.spans) ? map.spans : []
    const spanAt = (index) => spans.find((span) => span?.index === index) ?? (spans[index]?.index === undefined ? spans[index] : null) ?? null
    const indexesOf = (pole) => (byProfile.size > 0
        ? [byProfile.get(String(pole.id))].filter((index) => index !== undefined)
        : byCode.get(String(pole.code ?? '')) ?? [])
    return {poles, indexesOf, spanAt, ratio: map?.ratio ?? null}
}

/** El poste de producción de ese perfil o con su mismo código; si hay varios, el de su mismo KP. */
function productionPole(production, pole) {
    const indexes = production?.indexesOf(pole) ?? []
    if (indexes.length === 0) {
        return null
    }
    const sameKp = indexes.find((index) => sameNumber(production.poles[index]?.kp, pole.kp))
    return production.poles[sameKp ?? indexes[0]]
}

function stateOfPole(production, pole, {states, none}) {
    if (!production) {
        return {...none, border: null}
    }
    const found = productionPole(production, pole)
    const known = states[found?.state]
    // Lo que no casa va hueco, con el borde gris: un relleno gris claro se confundiría con «Pendiente».
    return known
        ? {label: known.label, color: known.color, border: null, faded: found.faded === true}
        : {label: none.label, color: '#ffffff', border: none.border, faded: found?.faded === true}
}

/** El vano de producción entre esos dos mismos postes, seguidos: su estado; lo demás, gris a trazos. */
function stateOfSpan(production, from, to, {states, none}) {
    if (!production) {
        return {color: none.color, dashed: false}
    }
    const next = production.indexesOf(to)
    for (const index of production.indexesOf(from)) {
        const span = next.includes(index + 1) ? production.spanAt(index) : null
        const known = states[span?.state]
        if (known) {
            return {color: known.color, dashed: false, faded: span.faded === true}
        }
    }
    return {color: none.border, dashed: true}
}

function progressText(state, {formatRatio, none, texts}) {
    if (!state) {
        return null
    }
    if (state.status === PROGRESS_LOADING) {
        return texts.loading
    }
    const ratio = state.status === PROGRESS_READY ? state.map?.ratio : null
    return ratio === null || ratio === undefined ? none.label : formatRatio(ratio)
}

/** La muestra de una vía por avance: gris mientras no hay datos, y después el color del estado de la vía entera. */
function progressSwatch(state, {states, none}) {
    if (state?.status !== PROGRESS_READY) {
        return none.color
    }
    const ratio = Number(state.map?.ratio)
    const key = !Number.isFinite(ratio) ? null : ratio >= 1 ? 'DONE' : ratio > 0 ? 'IN_PROGRESS' : 'PENDING'
    return states[key]?.color ?? none.color
}

function legendOf(byProgress, states, none, texts) {
    if (!byProgress) {
        return [
            {kind: 'line', colors: TRACK_PALETTE.slice(0, 3), dashed: false, label: texts.catenary},
            {kind: 'pole', colors: [TRACK_PALETTE[0]], border: '#ffffff', label: texts.pole},
            {kind: 'access', colors: [ACCESS_POINT_COLOR], label: texts.accessPoint},
        ]
    }
    return [
        ...Object.values(states).map((state) => ({kind: 'line', colors: [state.color], dashed: false, label: state.label})),
        {kind: 'line', colors: [none.border], dashed: true, label: none.label},
        {kind: 'access', colors: [ACCESS_POINT_COLOR], label: texts.accessPoint},
    ]
}

/** Los límites de unos puntos, [[sur, oeste], [norte, este]]; nulo sin ninguno. */
export function boundsOf(points) {
    if (!points || points.length === 0) {
        return null
    }
    let south = Infinity
    let west = Infinity
    let north = -Infinity
    let east = -Infinity
    for (const point of points) {
        south = Math.min(south, point.lat)
        north = Math.max(north, point.lat)
        west = Math.min(west, point.lng)
        east = Math.max(east, point.lng)
    }
    return [[south, west], [north, east]]
}

function isCoordinate(value) {
    return value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value))
}

function numberOr(value, fallback) {
    return isCoordinate(value) ? Number(value) : fallback
}

function sameNumber(one, other) {
    return isCoordinate(one) && isCoordinate(other) && Number(one) === Number(other)
}

/**
 * @typedef {object} GeoMapModel
 * @property {'track'|'progress'} colorBy
 * @property {boolean} empty ningún poste de la selección tiene coordenadas: no hay nada que dibujar
 * @property {string} summary «12 vías · 873 de 2.400 postes situados»
 * @property {GeoMapTrack[]} tracks las vías, las que no tienen postes situados al final
 * @property {Array<{id, trackId, lat: number, lng: number, enabled: boolean, color: string, tooltip: string}>} accessPoints
 * @property {GeoMapMark[]} marks
 * @property {GeoMapLegendEntry[]} legend
 * @property {[[number, number], [number, number]]|null} bounds [[sur, oeste], [norte, este]] de todos los postes
 *
 * @typedef {{kind: 'line'|'pole'|'access'|'pin'|'square', colors: string[], dashed?: boolean, hollow?: boolean, border?: string, label: string}} GeoMapLegendEntry
 *
 * @typedef {object} GeoMapMark una marca sobre el mapa: un botón que abre su popup
 * @property {string} id
 * @property {number} lat
 * @property {number} lng
 * @property {'pin'|'square'} shape un aviso, siempre a la vista, o un equipo, que se ve con los postes
 * @property {string} color
 * @property {string} [ink] el de su texto
 * @property {string} [text] lo que lleva escrito de cerca
 * @property {boolean} [hollow] solo el borde
 * @property {boolean} [faded] lo que no casa con lo que se busca
 * @property {[number, number]} [offset] lo que se aparta de su punto, en px
 * @property {string} tooltip
 * @property {{title: string, note?: string|null, rows: Array<[string, string]>, links?: Array<{label: string, href: string}>}} popup
 *
 * @typedef {object} GeoMapTrack
 * @property {number} id
 * @property {string} name
 * @property {number|null} executionPackageId
 * @property {string|null} executionPackageName
 * @property {boolean} enabled
 * @property {string} color su muestra en la lista
 * @property {number} profiles
 * @property {number} located
 * @property {boolean} hasCoordinates
 * @property {string} countText «118 de 120 postes» o «Sin coordenadas»
 * @property {string|null} progressText por avance: su porcentaje, «Cargando…» o «Sin datos de obra»
 * @property {'loading'|'ready'|'error'|null} progressStatus
 * @property {string|null} productionMapHref
 * @property {Array<{color: string, dashed: boolean, opacity: number, points: Array<[number, number]>}>} segments
 * @property {GeoMapPole[]} poles
 * @property {[[number, number], [number, number]]|null} bounds
 *
 * @typedef {object} GeoMapPole
 * @property {number} id el id del perfil
 * @property {number} trackId
 * @property {number|null} executionPackageId
 * @property {string} code su etiqueta desde el zoom 18
 * @property {number} lat
 * @property {number} lng
 * @property {string} color el relleno
 * @property {string} border el borde
 * @property {number} opacity la del relleno
 * @property {boolean} enabled
 * @property {string} tooltip «P-01 · 17+525 · TRACK 1»
 * @property {{title: string, note: string|null, rows: Array<[string, string]>, productionMapHref: string|null}} popup
 */
