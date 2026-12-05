import {toLocalDateParam} from '../dates.js'
import {apiFetch} from '../http.js'
import {productionPath} from './values.js'

/**
 * El avance de la obra, que mto-production calcula cada vez que se pide: aquí no se suma ni se pondera
 * nada. Las fracciones (ratio, plannedRatio) llegan de 0 a 1 y solo se pintan como porcentaje.
 */

/** Por actividad, con lo previsto a hoy; de un paquete, o de toda la obra sin él. */
export function progressSummary(executionPackageId = null, {signal} = {}) {
    return apiFetch(productionPath('progress'), {query: {executionPackageId}, signal})
}

/** Por vía: la lista entera; con una estación, solo las vías que pasan por ella. */
export async function progressByTrack(executionPackageId = null, {signal, stationId = null} = {}) {
    const body = await apiFetch(productionPath('progress', 'tracks'), {query: {executionPackageId, stationId}, signal})
    return Array.isArray(body) ? body : []
}

/** La tira de una vía: sus elementos en el orden físico con el estado de cada actividad, y sus cantones. */
export function trackProgress(trackId, {signal} = {}) {
    return apiFetch(productionPath('tracks', trackId, 'progress'), {signal})
}

/**
 * El mapa de producción de una vía, ya calculado: sus postes por fases, sus vanos, sus equipos y sus cantones,
 * con las posiciones sobre el eje de los postes. Aquí solo se dibuja.
 */
export function trackMap(trackId, {signal} = {}) {
    return apiFetch(productionPath('tracks', trackId, 'map'), {signal})
}

/** Lo que rindió cada equipo en cada actividad entre dos fechas, incluidas. */
export async function teamPerformance({executionPackageId = null, from = null, to = null} = {}, {signal} = {}) {
    const body = await apiFetch(productionPath('progress', 'teams'), {
        query: {executionPackageId, from: toLocalDateParam(from), to: toLocalDateParam(to)},
        signal,
    })
    return Array.isArray(body) ? body : []
}
