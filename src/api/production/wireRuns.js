import {decimalOrNull, textOrNull, withoutNulls} from '../bodies.js'
import {apiFetch} from '../http.js'
import {buildMergePatch, MERGE_PATCH} from '../mergePatch.js'
import {sortWithTieBreak, toPage, toPageParams} from '../paging.js'
import {DEFAULT_WIRE_SYSTEM, wireSystemOf} from './enums.js'
import {productionPath} from './values.js'

/**
 * Los cantones de mto-production: el tramo de hilo entre dos anclajes de una vía, sobre el que se miden
 * en metros el tendido, el pendolado y la regulación. Escribirlos pide production-supervise y
 * production-write; borrar uno, production-delete, y no se borra el que tiene avance (409 PRG-001): se
 * desactiva.
 */

export const BY_TRACK = Object.freeze(['trackId,asc', 'startKp,asc'])

export async function searchWireRuns({search = '', trackId = null, enabled = null, page = 1, size = 50, sort = null} = {}, {signal} = {}) {
    const body = await apiFetch(productionPath('wire-runs'), {
        query: {search: textOrNull(search), trackId, enabled, ...toPageParams({page, size}), sort: sortWithTieBreak(sort, BY_TRACK)},
        signal,
    })
    return toPage(body)
}

/** 201; 409 WRN-409 si la vía ya tiene uno con ese código. */
export function createWireRun(body) {
    return apiFetch(productionPath('wire-runs'), {method: 'POST', json: body})
}

export function patchWireRun(id, patch) {
    return apiFetch(productionPath('wire-runs', id), {method: 'PATCH', json: patch, contentType: MERGE_PATCH})
}

export function deleteWireRun(id) {
    return apiFetch(productionPath('wire-runs', id), {method: 'DELETE', responseType: 'none'})
}

/** Los cantones que saldrían de los anclajes de una vía. No guarda nada. */
export async function proposeWireRuns(trackId, anchorageCode = '', {signal} = {}) {
    const body = await apiFetch(productionPath('wire-runs', 'proposals'), {query: {trackId, anchorageCode: textOrNull(anchorageCode)}, signal})
    return Array.isArray(body) ? body : []
}

export function wireRunRevisionsPath(id) {
    return productionPath('wire-runs', id, 'revisions')
}

function wireRunValues(values) {
    return {
        code: textOrNull(values.code),
        startKp: decimalOrNull(values.startKp),
        endKp: decimalOrNull(values.endKp),
        lengthM: decimalOrNull(values.lengthM),
        notes: textOrNull(values.notes),
    }
}

/**
 * El alta; sin longitud no viaja, y el servicio pone la distancia entre los dos kp. El sistema viaja si no es el
 * de siempre (catenaria flexible), que es el que pone el servicio.
 */
export function newWireRunRequest(values) {
    return withoutNulls({
        trackId: values.trackId === null || values.trackId === '' ? null : Number(values.trackId),
        ...wireRunValues(values),
        system: values.system && values.system !== DEFAULT_WIRE_SYSTEM ? values.system : null,
    })
}

/** El alta de uno propuesto: sus cifras tal como las dio el servicio. */
export function wireRunFromProposal(proposal) {
    return {code: proposal.code, trackId: proposal.trackId, startKp: proposal.startKp, endKp: proposal.endKp, lengthM: proposal.lengthM}
}

const WIRE_RUN_FIELDS = Object.freeze(['code', 'startKp', 'endKp', 'lengthM', 'notes', 'enabled', 'system'])

/**
 * La modificación: lo cambiado, las notas vaciadas a null y la versión. Su vía no cambia; su sistema, solo si es
 * otro (y el servicio lo rechaza si ya tiene avance). null si nada.
 */
export function wireRunPatch(original, values) {
    return buildMergePatch({...original, system: wireSystemOf(original)},
        {...wireRunValues(values), enabled: values.enabled ?? null, system: values.system ?? wireSystemOf(original)},
        {fields: WIRE_RUN_FIELDS, numberFields: ['startKp', 'endKp', 'lengthM'], version: original.version})
}
