import {downloadFile} from '../download.js'
import {apiFetch} from '../http.js'
import {productionPath} from './values.js'

/**
 * El panel de la obra: cómo va, de toda ella, de un paquete o de una vía, en JSON, que es lo que se pinta, o como fichero con
 * format=xlsx|pdf. Los días son LocalDate, los dos incluidos; sin decirlos, el servicio pone los de la obra entera.
 *
 * @param {{executionPackageId?: number, trackId?: number, from?: string, to?: string}} query
 */
export function getProductionDashboard(query, {signal} = {}) {
    return apiFetch(DASHBOARD, {query: dashboardQuery(query), signal})
}

export function downloadProductionDashboard(query, format) {
    return downloadFile(DASHBOARD, {query: {...dashboardQuery(query), format}, fallbackName: `panel-produccion.${format}`})
}

const DASHBOARD = productionPath('progress', 'dashboard')

function dashboardQuery({executionPackageId = null, trackId = null, from = null, to = null} = {}) {
    return {executionPackageId, trackId, from, to}
}
