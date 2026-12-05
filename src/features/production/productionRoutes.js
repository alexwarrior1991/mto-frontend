/**
 * Las rutas de producción, las mismas que en el backoffice (ProductionRoutes): mto-notification enlaza
 * a ellas en sus avisos.
 */
export const PROGRESS_PATH = '/produccion'
export const REPORTS_PATH = '/produccion/partes'
export const WIRE_RUNS_PATH = '/produccion/cantones'

export {trackProgressPath} from '../links.js'

export function reportPath(id) {
    return `${REPORTS_PATH}/${encodeURIComponent(id)}`
}
