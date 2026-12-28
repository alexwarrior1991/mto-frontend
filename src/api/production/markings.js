import {decimalOrNull, textOrNull, withoutNulls} from '../bodies.js'
import {apiFetch} from '../http.js'
import {toPage, toPageParams} from '../paging.js'
import {productionPath} from './values.js'

/**
 * El avance puesto a mano, sin parte diario: lo que ya estaba hecho en una línea antes de esta aplicación. Escribirlo
 * pide production-supervise y production-write. Marcar solo rellena lo que falta y desmarcar solo quita lo puesto a
 * mano: lo de un parte, aunque sea un borrador, se cambia en su parte. Pedir lo mismo dos veces no hace nada la segunda.
 */

/** Los elementos y los cantones que caben en una petición. */
export const MAX_MARKED_ELEMENTS = 2000
export const MAX_MARKED_WIRE_RUNS = 500

/** De cada actividad con algo que hacer en esas vías (todas las del paquete, sin ninguna): lo hecho, lo de un borrador, lo puesto a mano y lo que falta. */
export function markingStatus(executionPackageId, trackIds = [], {signal} = {}) {
    return apiFetch(productionPath('progress', 'markings', 'status'), {query: {executionPackageId, trackId: trackIds}, signal})
}

export function markProgress(body) {
    return apiFetch(productionPath('progress', 'markings'), {method: 'POST', json: body})
}

export function clearProgress(body) {
    return apiFetch(productionPath('progress', 'markings', 'clear'), {method: 'POST', json: body})
}

/** Lo marcado, lo más reciente primero: el orden es del servicio y no se elige. */
export async function listMarkings({executionPackageId = null, page = 1, size = 20} = {}, {signal} = {}) {
    const body = await apiFetch(productionPath('progress', 'markings'), {query: {executionPackageId, ...toPageParams({page, size})}, signal})
    return toPage(body)
}

/** 409 PRG-001 si ya estaba deshecha. */
export function undoMarking(id) {
    return apiFetch(productionPath('progress', 'markings', id, 'undo'), {method: 'POST'})
}

const list = (values) => (values && values.length > 0 ? values : null)

/**
 * Lo que se marca o se desmarca. Lo vacío no viaja: sin vías es todo el paquete, y sin elementos, cantones ni tramo,
 * todo lo que le falte a cada actividad.
 */
export function markingRequest({
    executionPackageId, trackIds = [], activityCodes, elementIds = [], wireRunIds = [], fromKp = null, toKp = null, notes = '',
}) {
    return withoutNulls({
        executionPackageId: Number(executionPackageId),
        trackIds: list(trackIds.map(Number)),
        activityCodes,
        elementIds: list(elementIds),
        wireRunIds: list(wireRunIds),
        fromKp: decimalOrNull(fromKp),
        toKp: decimalOrNull(toKp),
        notes: textOrNull(notes),
    })
}
