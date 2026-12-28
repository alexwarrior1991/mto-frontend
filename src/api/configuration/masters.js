import {apiFetch} from '../http.js'
import {downloadFile} from '../download.js'
import {sortParam, toPage, toPageParams} from '../paging.js'
import {prefixOf} from '../services.js'

/**
 * Los maestros de infraestructura de mto-configuration: paquetes de ejecución, estaciones, vías,
 * perfiles, seccionadores, aisladores de sección y puntos de acceso a la vía. Es el port de
 * MasterClient, MasterFilters, TrackClient.schematic y BusinessEntityClient del backoffice. Los siete
 * comparten la familia de endpoints de CRUDController, así que van parametrizados por recurso.
 *
 * Permisos que aplica el servicio: leer pide config-read; crear y modificar, config-write; borrar,
 * config-delete; el historial de una fila, config-audit y config-read juntos.
 *
 * Cómo viaja un maestro (README_API.md §3 y §4 de mto-configuration):
 * - La lista se pide página a página a POST /{recurso}/filter. Sin orden elegido, sort no viaja y
 *   ordena el servicio.
 * - Una modificación es la fila leída entera con lo cambiado encima. Lo que la pantalla no enseña y
 *   el versionNumber (el bloqueo optimista) vuelven tal cual; si otra persona guardó antes, 409
 *   CON-001.
 * - Una colección de hijos que se manda es el estado final: el hijo que falta se borra. Por eso la
 *   que el editor no toca viaja a null («de esta no digo nada»), y la que toca va entera.
 * - Una referencia a catálogo se resuelve por su código. En un perfil, null es «no la toques» y {}
 *   (sin código) la quita.
 * - Borrar es lógico: la fila desaparece de las listas. Se lleva lo que no existe sin ella (las
 *   ménsulas de un perfil con sus brazos, las agujas de un aislador), y si de ella cuelga algo vivo el
 *   servicio no borra nada: 409 BUS-002, con qué cuelga y cuánto en detail y en dependents[{type,
 *   count}]. Una vía se puede borrar entera, con todo lo suyo (deleteWholeTrack).
 * - Las cifras de un aislador y de un punto de acceso (su KP, sus pesos, sus coordenadas) viajan como
 *   números JSON; las de un perfil y el KP propio de un seccionador, como texto (README_API.md §4
 *   quinquies: el texto lo obligaba la caché de esos maestros). Las coordenadas de un perfil (latitude y
 *   longitude, las dos o ninguna) son la excepción: números JSON, como las de un punto de acceso.
 */

/** Las colecciones de hijos de cada maestro (README_API.md §4: «Dónde aplica»). */
export const MASTER_CHILDREN = Object.freeze({
    'execution-packages': Object.freeze(['tracks', 'stations']),
    stations: Object.freeze(['tracks', 'disconnectors', 'sectionInsulators']),
    tracks: Object.freeze(['profiles']),
    profiles: Object.freeze(['cantilevers']),
    disconnectors: Object.freeze([]),
    'section-insulators': Object.freeze(['switches']),
    'track-access-points': Object.freeze([]),
})

/** Quitar una referencia opcional a catálogo de un perfil: sin código, porque null no la toca. */
export const CLEARED_LOV_REF = Object.freeze({})

function base(resource) {
    return `${prefixOf('mto-configuration')}/${resource}`
}

/**
 * Una página de la lista, con el cuerpo del /filter limpio. La página empieza en 1, como en la
 * tabla.
 *
 * @param {object} [options]
 * @param {number} [options.page]
 * @param {number} [options.size]
 * @param {{field: string, direction: 'asc'|'desc'}|null} [options.sort]
 * @param {object} [options.filter] searchText y los filtros propios de cada maestro
 */
export async function filterMasters(resource, {page = 1, size = 50, sort = null, filter = {}} = {}, {signal} = {}) {
    const body = await apiFetch(`${base(resource)}/filter`, {
        method: 'POST',
        query: {...toPageParams({page, size}), sort: sortParam(sort)},
        json: masterFilter(filter),
        signal,
    })
    return toPage(body)
}

export function getMaster(resource, id, {signal} = {}) {
    return apiFetch(`${base(resource)}/${id}`, {signal})
}

export function createMaster(resource, dto) {
    return apiFetch(base(resource), {method: 'POST', json: dto})
}

export function updateMaster(resource, dto) {
    return apiFetch(`${base(resource)}/${dto.id}`, {method: 'PUT', json: dto})
}

export function deleteMaster(resource, id) {
    return apiFetch(`${base(resource)}/${id}`, {method: 'DELETE', responseType: 'none'})
}

/**
 * Borra una vía entera (DELETE /tracks/{id}?cascade=true, con config-delete como el borrado normal):
 * la vía con sus perfiles (y sus ménsulas y brazos), sus seccionadores, sus aisladores (y sus agujas)
 * y sus puntos de acceso, en una sola transacción. No toca nada de otra vía: si algo de otra vía la
 * usa, 409 BUS-002 y no se borra nada. Con miles de perfiles tarda varios segundos.
 */
export function deleteWholeTrack(id) {
    return apiFetch(`${base('tracks')}/${id}`, {method: 'DELETE', query: {cascade: true}, responseType: 'none'})
}

/**
 * La ruta del historial de una fila, para listRevisions (README_API.md §6): sus revisiones paginadas,
 * la más reciente primero. El servicio pide config-audit y config-read juntos, y responde 404 NOT-001
 * si la fila no tiene ninguna (su id no ha existido nunca, o se sembró en una migración). La entidad
 * de una revisión llega con versionNumber a null y, en paquetes, estaciones y vías, sin sus hijos: no
 * es un cuerpo para un PUT.
 */
export function masterRevisionsPath(resource, id) {
    return `${base(resource)}/${id}/revisions`
}

/**
 * El esquema de una vía en una llamada: lo justo para dibujarla, ya ordenado y cacheado en el
 * servicio. Las medidas y los KP llegan como texto.
 */
export function trackSchematic(trackId, {signal} = {}) {
    return apiFetch(`${base('tracks')}/${trackId}/schematic`, {signal})
}

/**
 * El mapa cartográfico de la catenaria en una llamada (GET /tracks/map, con config-read y cacheado como el
 * esquema): las vías del filtro con algún perfil, y de cada una sus postes con coordenadas en el orden físico,
 * con su puesto entre todos los de la vía (index) y si la línea los une con el anterior (joinsPrevious, que lo
 * decide el servicio); y los puntos de acceso a vía que tienen coordenadas. Sin paquete ni vías, toda la obra.
 * Las vías viajan como trackId repetido. Las coordenadas llegan como números y el KP, como texto.
 *
 * @param {object} [selection]
 * @param {number|null} [selection.executionPackageId]
 * @param {number[]} [selection.trackIds]
 */
export function tracksMap({executionPackageId = null, trackIds = []} = {}, {signal} = {}) {
    return apiFetch(`${base('tracks')}/map`, {query: {executionPackageId, trackId: trackIds}, signal})
}

/**
 * Ese mapa como fichero KML, para Google Earth: la misma selección, descargada con el token. El nombre lo pone el
 * servicio (catenaria-<paquete>.kml). Una selección sin postes situados da un documento sin vías: la pantalla no
 * lo ofrece entonces.
 */
export function downloadTracksMapKml({executionPackageId = null, trackIds = []} = {}, {signal} = {}) {
    return downloadFile(`${base('tracks')}/map/kml`, {
        query: {executionPackageId, trackId: trackIds}, fallbackName: 'catenaria.kml', signal,
    })
}

/**
 * La ficha de un perfil: {profile, position, count, previous, next}. El perfil viene con la forma de su detalle;
 * position (desde 1) y count son su puesto en el orden físico de su vía, y previous y next, el perfil de antes y
 * el de después ({id, profileId, kp}), o null en los extremos. Un perfil sin vía es el 1 de 1.
 */
export function profileSheet(id, {signal} = {}) {
    return apiFetch(`${base('profiles')}/${id}/sheet`, {signal})
}

/** Las empresas a las que apunta el companyId de un paquete. Son de solo lectura en el servicio. */
export function listBusinessEntities({signal} = {}) {
    return apiFetch(`${prefixOf('mto-configuration')}/business-entities`, {signal})
}

/**
 * El cuerpo de un /filter. Lo nulo o en blanco no viaja, porque un filtro ausente no filtra. Los
 * textos van recortados, y false sí viaja (es «solo los inactivos»).
 */
export function masterFilter(filter) {
    const body = {}
    for (const [key, value] of Object.entries(filter ?? {})) {
        if (value === null || value === undefined) {
            continue
        }
        if (typeof value === 'string') {
            const text = value.trim()
            if (text) {
                body[key] = text
            }
            continue
        }
        body[key] = value
    }
    return body
}

/**
 * El cuerpo de un alta (read = {}) o de una modificación: la fila leída entera, con lo cambiado
 * encima y cada colección de hijos a null salvo las que el editor tocó, que van enteras.
 *
 * @param {string} resource
 * @param {object} read la fila leída, o {} en un alta
 * @param {object} changes los campos que escribe el editor
 * @param {object} [children] las colecciones que se tocaron, enteras: {cantilevers: [...]}
 */
export function masterBody(resource, read, changes, children = {}) {
    const body = {...read, ...changes}
    for (const field of MASTER_CHILDREN[resource] ?? []) {
        body[field] = Object.hasOwn(children, field) ? children[field] : null
    }
    return body
}

/**
 * Los seccionadores que cuelgan de un perfil, o de un poste del esquema de una vía: un poste admite
 * varios, en el orden del servicio (por nombre). Un servicio anterior solo manda `disconnector`, que
 * se lee como una lista de uno. Los dos son de solo salida: el servicio los ignora al escribir, y
 * masterBody los devuelve como se leyeron.
 */
export function disconnectorsOf(profile) {
    if (Array.isArray(profile?.disconnectors)) {
        return profile.disconnectors
    }
    return profile?.disconnector ? [profile.disconnector] : []
}

/** Una entrada de catálogo como referencia dentro de un maestro: el servicio la resuelve por código. */
export function lovRef(entry) {
    if (!entry) {
        return null
    }
    return {id: entry.id ?? null, code: entry.code ?? null}
}
