import {decimalOrNull, textOrNull} from '../bodies.js'
import {toLocalDateParam} from '../dates.js'
import {apiFetch} from '../http.js'
import {buildMergePatch, MERGE_PATCH} from '../mergePatch.js'
import {toPage, toPageParams} from '../paging.js'
import {productionPath} from './values.js'

/**
 * El catálogo de actividades, los objetivos, y lo que mto-production solo lee de otros servicios: los
 * equipos de construcción (de mto-resources) y los elementos (de mto-configuration).
 *
 * - Una actividad se nombra por su código, que no cambia; solo cambian su nombre, su orden, su peso y si
 *   está activa (production-supervise y production-write).
 * - Un objetivo es de un paquete y una actividad: PUT lo crea o lo sustituye.
 */

/** El catálogo entero, en su orden. */
export async function listActivities({signal} = {}) {
    const body = await apiFetch(productionPath('activities'), {signal})
    return Array.isArray(body) ? body : []
}

export function patchActivity(code, patch) {
    return apiFetch(productionPath('activities', code), {method: 'PATCH', json: patch, contentType: MERGE_PATCH})
}

export function activityRevisionsPath(code) {
    return productionPath('activities', code, 'revisions')
}

const ACTIVITY_FIELDS = Object.freeze(['name', 'sortOrder', 'weight', 'active'])

/** Lo cambiado y la versión; null si nada. */
export function activityPatch(original, values) {
    return buildMergePatch(original, {
        name: textOrNull(values.name),
        sortOrder: values.sortOrder === '' || values.sortOrder === null || values.sortOrder === undefined ? null : Number(values.sortOrder),
        weight: decimalOrNull(values.weight),
        active: values.active ?? null,
    }, {fields: ACTIVITY_FIELDS, numberFields: ['sortOrder', 'weight'], version: original.version})
}

/** Los objetivos, todos o los de un paquete: la lista entera. */
export async function listTargets(executionPackageId = null, {signal} = {}) {
    const body = await apiFetch(productionPath('targets'), {query: {executionPackageId}, signal})
    return Array.isArray(body) ? body : []
}

/** Crea o sustituye el de esa actividad en ese paquete; con la versión leída si ya existía. */
export function putTarget(executionPackageId, activityCode, {plannedStart, plannedEnd, version = null}) {
    const body = {plannedStart: toLocalDateParam(plannedStart), plannedEnd: toLocalDateParam(plannedEnd)}
    return apiFetch(productionPath('targets', executionPackageId, activityCode), {
        method: 'PUT',
        json: version === null || version === undefined ? body : {...body, version},
    })
}

export function removeTarget(executionPackageId, activityCode) {
    return apiFetch(productionPath('targets', executionPackageId, activityCode), {method: 'DELETE', responseType: 'none'})
}

/** Los equipos de construcción: la lista entera, por código. */
export async function listTeams({active = null, executionPackageId = null} = {}, {signal} = {}) {
    const body = await apiFetch(productionPath('teams'), {query: {active, executionPackageId}, signal})
    return Array.isArray(body) ? body : []
}

/**
 * La flota que mto-production guarda de mto-resources ([{id, code, name, typeCode, typeName, mobility,
 * active, available, operationalStatus}]), entera y por código. Un servicio anterior no tiene la ruta: 404.
 */
export async function listFleet({active = null} = {}, {signal} = {}) {
    const body = await apiFetch(productionPath('vehicles'), {query: {active}, signal})
    return Array.isArray(body) ? body : []
}

/** Una página de elementos, por defecto en el orden físico de su vía; la página empieza en 1. */
export async function searchElements({search = '', type = null, trackId = null, executionPackageId = null, enabled = null, page = 1,
    size = 200} = {}, {signal} = {}) {
    const body = await apiFetch(productionPath('elements'), {
        query: {
            search: textOrNull(search), type, trackId, executionPackageId, enabled, ...toPageParams({page, size}),
            sort: ['trackId,asc', 'orderInTrack,asc', 'kp,asc', 'id,asc'],
        },
        signal,
    })
    return toPage(body)
}
