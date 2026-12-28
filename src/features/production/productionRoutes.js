/**
 * Las rutas de producción, las mismas que en el backoffice (ProductionRoutes): mto-notification enlaza
 * a ellas en sus avisos. La de un parte vive en ../links.js, porque almacén la enlaza desde el origen de una
 * reserva o de un movimiento, y se reexporta aquí.
 */
export const PROGRESS_PATH = '/produccion'
export const WIRE_RUNS_PATH = '/produccion/cantones'

export {
    MARK_PROGRESS_PATH, markProgressPath, PRODUCTION_MAP_PATH, PRODUCTION_REPORTS_PATH as REPORTS_PATH, productionReportPath as reportPath,
    trackMapPath, trackProgressPath,
} from '../links.js'
