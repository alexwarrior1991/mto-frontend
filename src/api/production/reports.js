import {decimalOrNull, textOrNull, withoutNulls} from '../bodies.js'
import {toLocalDateParam} from '../dates.js'
import {apiFetch} from '../http.js'
import {buildMergePatch, MERGE_PATCH} from '../mergePatch.js'
import {sortWithTieBreak, toPage, toPageParams} from '../paging.js'
import {productionPath} from './values.js'

/**
 * Los partes diarios de mto-production: lo que hizo un equipo de construcción en una fecha y un turno.
 *
 * - Nace en borrador con la dotación del equipo; solo un borrador se edita.
 * - Un parte por equipo, fecha y turno (409 RPT-001); un elemento se hace una vez por actividad y los
 *   metros de un cantón no pasan de su longitud (409 PRG-001).
 * - Quien figura en un equipo de construcción solo escribe los partes de sus equipos (403 SCP-403).
 * - Aprobar y rechazar piden production-supervise además de production-write.
 * - Sus vehículos (vehicles) son de la flota que mto-production guarda de mto-resources; se cambian enteros.
 * - El material gastado sale de mto-stock al enviar el parte; lo que falle queda en su línea y se reintenta.
 */

export const NEWEST_FIRST = Object.freeze(['reportDate,desc'])

/**
 * Una página de partes con sus filtros; lo vacío no viaja. La página empieza en 1.
 *
 * @param {object} [filters]
 * @param {string} [filters.search] el código del parte
 * @param {string|null} [filters.from] YYYY-MM-DD; los dos extremos, incluidos
 */
export async function searchReports({search = '', teamId = null, executionPackageId = null, status = null, shift = null, from = null,
    to = null, page = 1, size = 20, sort = null} = {}, {signal} = {}) {
    const body = await apiFetch(productionPath('daily-reports'), {
        query: {
            search: textOrNull(search), teamId, executionPackageId, status, shift,
            from: toLocalDateParam(from), to: toLocalDateParam(to),
            ...toPageParams({page, size}), sort: sortWithTieBreak(sort, NEWEST_FIRST, 'id,desc'),
        },
        signal,
    })
    return toPage(body)
}

export function getReport(id, {signal} = {}) {
    return apiFetch(productionPath('daily-reports', id), {signal})
}

/** 201; 409 RPT-001 si el equipo ya tiene uno de esa fecha y ese turno. */
export function createReport(body) {
    return apiFetch(productionPath('daily-reports'), {method: 'POST', json: body})
}

export function patchReport(id, patch) {
    return apiFetch(productionPath('daily-reports', id), {method: 'PATCH', json: patch, contentType: MERGE_PATCH})
}

/** Borra un borrador, con sus personas y sus líneas: 204. */
export function deleteReport(id) {
    return apiFetch(productionPath('daily-reports', id), {method: 'DELETE', responseType: 'none'})
}

/** Quién trabajó: la lista entera, que sustituye a la anterior. Devuelve el parte. */
export function replacePeople(id, people) {
    return apiFetch(productionPath('daily-reports', id, 'people'), {method: 'PUT', json: {people}})
}

/** Los vehículos que caben en un parte, como mucho. */
export const MAX_REPORT_VEHICLES = 20

/**
 * Los vehículos con los que se trabajó: la lista entera de ids, que sustituye a la anterior y puede ir
 * vacía (20 como mucho). Solo en un borrador (409 RPT-001); uno repetido, desconocido o retirado es un
 * 400. Devuelve el parte.
 */
export function replaceVehicles(id, vehicleIds) {
    return apiFetch(productionPath('daily-reports', id, 'vehicles'), {method: 'PUT', json: {vehicleIds: [...new Set(vehicleIds ?? [])]}})
}

/** Los vehículos de un parte ([{vehicleId, code, name}]); sin la clave (un servicio anterior), ninguno. */
export function reportVehiclesOf(report) {
    return Array.isArray(report?.vehicles) ? report.vehicles : []
}

/** Un vehículo de un parte o de la flota: «V-01 · Dresina», o «#V-01» si no se sabe su nombre. */
export function reportVehicleLabel(vehicle) {
    const name = typeof vehicle?.name === 'string' ? vehicle.name.trim() : ''
    return name ? `${vehicle.code} · ${name}` : `#${vehicle?.code ?? ''}`
}

/** Registra una actividad sobre varios elementos, o unos metros sobre un cantón: 201 con las líneas creadas. */
export function addEntries(id, body) {
    return apiFetch(productionPath('daily-reports', id, 'entries'), {method: 'POST', json: body})
}

export function removeEntry(id, entryId) {
    return apiFetch(productionPath('daily-reports', id, 'entries', entryId), {method: 'DELETE', responseType: 'none'})
}

/** Apunta en un borrador el material gastado: 201 con la línea. Nada sale del almacén hasta enviar el parte. */
export function addMaterial(id, body) {
    return apiFetch(productionPath('daily-reports', id, 'materials'), {method: 'POST', json: body})
}

/** Quita una línea de material de un borrador; 409 RPT-001 si su material ya salió del almacén. */
export function removeMaterial(id, lineId) {
    return apiFetch(productionPath('daily-reports', id, 'materials', lineId), {method: 'DELETE', responseType: 'none'})
}

/** Vuelve a pedir al almacén la salida de una línea. Siempre 200: la línea dice cómo fue. */
export function syncMaterial(id, lineId) {
    return apiFetch(productionPath('daily-reports', id, 'materials', lineId, 'sync'), {method: 'POST'})
}

export function submitReport(id) {
    return apiFetch(productionPath('daily-reports', id, 'submit'), {method: 'POST'})
}

export function approveReport(id) {
    return apiFetch(productionPath('daily-reports', id, 'approve'), {method: 'POST'})
}

export function rejectReport(id, reason) {
    return apiFetch(productionPath('daily-reports', id, 'reject'), {method: 'POST', json: {reason: textOrNull(reason)}})
}

export function reportRevisionsPath(id) {
    return productionPath('daily-reports', id, 'revisions')
}

/** El alta, desde lo escrito en su editor; lo vacío no viaja. */
export function newReportRequest(values) {
    return withoutNulls({
        reportDate: toLocalDateParam(values.reportDate) ?? null,
        shift: values.shift ?? null,
        teamId: values.teamId ?? null,
        executionPackageId: values.executionPackageId === null || values.executionPackageId === undefined || values.executionPackageId === ''
            ? null : Number(values.executionPackageId),
        notes: textOrNull(values.notes),
        incidents: textOrNull(values.incidents),
    })
}

const REPORT_FIELDS = Object.freeze(['reportDate', 'shift', 'notes', 'incidents'])

/** La modificación de un borrador: lo cambiado, lo vaciado a null y la versión. Su equipo y su paquete no cambian. null si nada. */
export function reportPatch(original, values) {
    return buildMergePatch(original, {
        reportDate: toLocalDateParam(values.reportDate) ?? null,
        shift: values.shift ?? null,
        notes: textOrNull(values.notes),
        incidents: textOrNull(values.incidents),
    }, {fields: REPORT_FIELDS, version: original.version})
}

/** Una actividad sobre unos elementos: una unidad cada uno, sin cantidad. */
export function elementEntriesRequest(activityCode, elementIds, notes) {
    return withoutNulls({activityCode, elementIds, notes: textOrNull(notes)})
}

/**
 * Unos metros de una actividad sobre un cantón, y entre qué KP se tendieron si se dice (los dos o ninguno): con el
 * tramo y sin metros, los metros los pone el servicio, que son su distancia. Lo que no es un decimal es un error,
 * no un null.
 */
export function wireRunEntryRequest(activityCode, wireRunId, quantity, notes, fromKp = null, toKp = null) {
    return withoutNulls({
        activityCode, wireRunId, quantity: decimalOrNull(quantity), notes: textOrNull(notes),
        fromKp: decimalOrNull(fromKp), toKp: decimalOrNull(toKp),
    })
}

/** El material gastado, con los ids de mto-stock. La cantidad no pasa por coma flotante: lo que no es un decimal es un error. */
export function materialRequest(values) {
    return withoutNulls({
        materialId: values.materialId?.id ?? null,
        warehouseId: values.warehouseId?.id ?? null,
        quantity: decimalOrNull(values.quantity),
        notes: textOrNull(values.notes),
    })
}

/** La lista de quién trabajó, tal como viaja: cada persona con sus horas como número. */
export function peopleRequest(rows) {
    return rows.map((row) => ({personId: row.personId, hours: Number(row.hours)}))
}
