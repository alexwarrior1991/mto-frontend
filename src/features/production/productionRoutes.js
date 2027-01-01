import {pathWith} from '../../ui/urlParams.js'
import {PRODUCTION_REPORTS_PATH} from '../links.js'

/**
 * Las rutas de producción, las mismas que en el backoffice (ProductionRoutes): mto-notification enlaza
 * a ellas en sus avisos. La de un parte vive en ../links.js, porque almacén la enlaza desde el origen de una
 * reserva o de un movimiento, y se reexporta aquí.
 */
export const PROGRESS_PATH = '/produccion'
export const WIRE_RUNS_PATH = '/produccion/cantones'
export const TARGETS_PATH = '/produccion/planificacion'

/** La lista de partes con sus filtros puestos: el paquete, el estado y los días (YYYY-MM-DD). */
export function reportsPath({executionPackageId = null, status = null, from = null, to = null} = {}) {
    return pathWith(PRODUCTION_REPORTS_PATH, {executionPackageId, status, from, to})
}

/** Los rendimientos de un paquete entre dos días, ya consultados. */
export function performancePath({executionPackageId = null, from = null, to = null} = {}) {
    return pathWith('/produccion/rendimientos', {executionPackageId, from, to})
}

export {
    MARK_PROGRESS_PATH, markProgressPath, PRODUCTION_MAP_PATH, PRODUCTION_REPORTS_PATH as REPORTS_PATH, productionReportPath as reportPath,
    trackMapPath, trackProgressPath,
} from '../links.js'
