/**
 * Las fichas que un módulo enlaza desde otro, fuera de los dos: recursos enlaza el turno que dejó una
 * ubicación, y mantenimiento las usa como suyas (maintenanceRoutes.js las reexporta); infraestructura enlaza
 * el avance de una vía, que es de producción (productionRoutes.js lo reexporta); y almacén enlaza la orden
 * de mantenimiento o el parte de producción del que viene una reserva o un movimiento (cada módulo reexporta
 * la suya). Las rutas son las del backoffice. Un id va codificado en la ruta.
 */

/** La ficha de una orden de mantenimiento. */
export function orderPath(id) {
    return `/mantenimiento/ordenes/${encodeURIComponent(id)}`
}

export const PRODUCTION_REPORTS_PATH = '/produccion/partes'

/** La ficha de un parte de producción. */
export function productionReportPath(id) {
    return `${PRODUCTION_REPORTS_PATH}/${encodeURIComponent(id)}`
}

export const SHIFTS_PATH = '/mantenimiento/turnos'

export function shiftPath(id) {
    return `${SHIFTS_PATH}/${encodeURIComponent(id)}`
}

export function trackProgressPath(trackId) {
    return `/produccion/vias/${encodeURIComponent(trackId)}`
}

export const MARK_PROGRESS_PATH = '/produccion/marcar'

/** Marcar a mano el avance de una vía: el paquete, la vía y el apartado viajan en la query. */
export function markProgressPath(executionPackageId = null, trackId = null, view = null) {
    const query = new URLSearchParams()
    for (const [key, value] of Object.entries({executionPackageId, trackId, view})) {
        if (value !== null && value !== undefined && value !== '') {
            query.set(key, String(value))
        }
    }
    const search = query.toString()
    return search ? `${MARK_PROGRESS_PATH}?${search}` : MARK_PROGRESS_PATH
}

export const PRODUCTION_MAP_PATH = '/produccion/mapa'

/** El mapa de producción de una vía: la vía viaja en la query, como el paquete por el que se mira. */
export function trackMapPath(trackId, executionPackageId = null) {
    const query = new URLSearchParams()
    if (executionPackageId !== null && executionPackageId !== undefined && executionPackageId !== '') {
        query.set('executionPackageId', String(executionPackageId))
    }
    if (trackId !== null && trackId !== undefined && trackId !== '') {
        query.set('trackId', String(trackId))
    }
    const search = query.toString()
    return search ? `${PRODUCTION_MAP_PATH}?${search}` : PRODUCTION_MAP_PATH
}
