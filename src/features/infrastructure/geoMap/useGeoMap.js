import {useQueries, useQuery} from '@tanstack/react-query'
import {useCallback} from 'react'
import {tracksMap} from '../../../api/configuration/masters.js'
import {trackMap} from '../../../api/production/progress.js'
import {productionKey} from '../../production/useProduction.js'
import {PROGRESS_ERROR, PROGRESS_LOADING, PROGRESS_READY} from './geoMapModel.js'

/** Cuántos mapas de producción se piden a la vez como mucho. */
export const MAX_PROGRESS_REQUESTS = 4

export function geoMapKey(selection) {
    return selection ? ['configuration', 'tracks', 'map', selection] : ['configuration', 'tracks', 'map']
}

/**
 * Un turno para como mucho `max` tareas a la vez: las demás esperan en su orden. Una tarea cuya señal ya se
 * canceló cuando le toca no llega a empezar.
 */
export function limitConcurrency(max) {
    let running = 0
    const waiting = []
    const next = () => {
        if (running >= max || waiting.length === 0) {
            return
        }
        running += 1
        const {task, signal, resolve, reject} = waiting.shift()
        Promise.resolve()
            .then(() => {
                signal?.throwIfAborted()
                return task()
            })
            .then(resolve, reject)
            .finally(() => {
                running -= 1
                next()
            })
    }
    return (task, {signal} = {}) => new Promise((resolve, reject) => {
        waiting.push({task, signal, resolve, reject})
        next()
    })
}

const progressTurn = limitConcurrency(MAX_PROGRESS_REQUESTS)

/** El mapa cartográfico de una selección (un paquete, unas vías o toda la obra). */
export function useGeoMap({executionPackageId, trackIds}, enabled = true) {
    return useQuery({
        queryKey: geoMapKey({executionPackageId: executionPackageId ?? null, trackIds}),
        queryFn: ({signal}) => tracksMap({executionPackageId, trackIds}, {signal}),
        staleTime: 0,
        enabled,
    })
}

/**
 * Los mapas de producción de unas vías, para colorear por avance: cada una su consulta (la misma clave que el
 * mapa de producción, que así los comparte), como mucho cuatro a la vez. La que falla se queda sin datos y no
 * se avisa: lo dice su fila. Devuelve, por id de vía, {status, map}.
 */
export function useTrackProgressMaps(trackIds, enabled) {
    const ids = enabled ? trackIds.join(',') : ''
    // combine solo se vuelve a calcular cuando cambia algún resultado: lo que devuelve es el mismo objeto entre pintados.
    const combine = useCallback((results) => Object.fromEntries((ids ? ids.split(',') : []).map((trackId, index) => {
        const result = results[index]
        if (result?.data) {
            return [trackId, {status: PROGRESS_READY, map: result.data}]
        }
        return [trackId, {status: result?.isError ? PROGRESS_ERROR : PROGRESS_LOADING}]
    })), [ids])
    return useQueries({
        queries: (ids ? ids.split(',') : []).map((trackId) => ({
            queryKey: productionKey('progress', 'map', trackId),
            queryFn: ({signal}) => progressTurn(() => trackMap(trackId, {signal}), {signal}),
            staleTime: 0,
            retry: false,
            meta: {notifyError: false},
        })),
        combine,
    })
}
