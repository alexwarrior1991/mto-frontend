import {downloadFile} from '../download.js'
import {apiFetch} from '../http.js'
import {maintenancePath} from './values.js'

/**
 * El panel y el mapa de mantenimiento: el port de OverviewClient del backoffice. Los dos salen de la misma lectura de
 * mto-maintenance (qué se revisó en un periodo y qué defectos hubo en él), en JSON, que es lo que se pinta, o como
 * fichero con format=xlsx|pdf. Los días son LocalDate, los dos incluidos; sin decirlos, el servicio pone este año.
 */

/** @param {{executionPackageId?: number, trackId?: number, from?: string, to?: string}} query */
export function getDashboard(query, {signal} = {}) {
    return apiFetch(maintenancePath('reports', 'dashboard'), {query: dashboardQuery(query), signal})
}

export function downloadDashboard(query, format) {
    return downloadFile(maintenancePath('reports', 'dashboard'), {query: {...dashboardQuery(query), format}, fallbackName: `panel-mantenimiento.${format}`})
}

/**
 * Las vías con sus postes en su orden físico, sus seccionadores, sus aisladores y sus defectos. Los filtros no quitan
 * nada: cada cosa dice si casa (`matches`).
 *
 * @param {object} filter el paquete, las vías, el periodo y lo que se busca; las listas viajan repitiendo su parámetro
 */
export function getMaintenanceMap(filter, {signal} = {}) {
    return apiFetch(maintenancePath('reports', 'map'), {query: mapQuery(filter), signal})
}

export function downloadMaintenanceMap(filter, format) {
    return downloadFile(maintenancePath('reports', 'map'), {query: {...mapQuery(filter), format}, fallbackName: `mapa-mantenimiento.${format}`})
}

function dashboardQuery({executionPackageId = null, trackId = null, from = null, to = null} = {}) {
    return {executionPackageId, trackId, from, to}
}

function mapQuery({executionPackageId = null, trackIds = [], from = null, to = null, stationId = null, assetTypes = [], states = [], severities = [],
    defects = null, fromKp = null, toKp = null} = {}) {
    return {executionPackageId, trackId: trackIds, from, to, stationId, assetType: assetTypes, state: states, severity: severities, defects, fromKp, toKp}
}
