import {keepPreviousData, useMutation, useQueries, useQuery, useQueryClient} from '@tanstack/react-query'
import {
    listActivities,
    listFleet,
    listTargets,
    listTeams,
    patchActivity,
    putTarget,
    removeTarget,
    searchElements,
} from '../../api/production/catalogue.js'
import {getProductionDashboard} from '../../api/production/dashboard.js'
import {clearProgress, listMarkings, markingStatus, markProgress, undoMarking} from '../../api/production/markings.js'
import {progressByTrack, progressSummary, teamPerformance, trackMap, trackProgress} from '../../api/production/progress.js'
import {
    addEntries,
    addMaterial,
    approveReport,
    createReport,
    deleteReport,
    getReport,
    patchReport,
    rejectReport,
    removeEntry,
    removeMaterial,
    replacePeople,
    replaceVehicles,
    searchReports,
    submitReport,
    syncMaterial,
} from '../../api/production/reports.js'
import {
    createProposedWireRuns,
    createWireRun,
    deleteWireRun,
    patchWireRun,
    proposeWireRuns,
    searchWireRuns,
} from '../../api/production/wireRuns.js'

/**
 * Las consultas y las escrituras de producción. Nada se da por fresco: el avance cambia con cada parte
 * que se envía, así que cada pantalla lo vuelve a pedir al abrirse, y toda escritura relee todo lo de
 * producción (un parte enviado mueve el panel, la tira de su vía y los rendimientos).
 */

const NOT_FRESH = 0

export const REPORTS_PAGE_SIZE = 20
export const WIRE_RUNS_PAGE_SIZE = 50
export const MARKINGS_PAGE_SIZE = 20

export function productionKey(...parts) {
    return ['production', ...parts]
}

function useInvalidate() {
    const queryClient = useQueryClient()
    return () => queryClient.invalidateQueries({queryKey: productionKey()})
}

// ---------------------------------------------------------------------------------- lo que se lee

/** El catálogo de actividades, entero. */
export function useActivities() {
    return useQuery({queryKey: productionKey('activities'), queryFn: ({signal}) => listActivities({signal}), staleTime: NOT_FRESH})
}

/** Los equipos de construcción. */
export function useTeams(filters = {}) {
    return useQuery({queryKey: productionKey('teams', filters), queryFn: ({signal}) => listTeams(filters, {signal}), staleTime: NOT_FRESH})
}

/**
 * La flota activa, para los vehículos de un parte. Un servicio anterior no tiene la ruta: su 404 no se
 * avisa, y quien la pide no ofrece cambiar los vehículos.
 */
export function useFleet({enabled = true} = {}) {
    return useQuery({
        queryKey: productionKey('fleet', 'active'),
        queryFn: ({signal}) => listFleet({active: true}, {signal}),
        enabled,
        retry: false,
        staleTime: NOT_FRESH,
        meta: {silentNotFound: true},
    })
}

export function useProgressSummary(executionPackageId) {
    return useQuery({
        queryKey: productionKey('progress', 'summary', executionPackageId ?? null),
        queryFn: ({signal}) => progressSummary(executionPackageId, {signal}),
        placeholderData: keepPreviousData,
        staleTime: NOT_FRESH,
    })
}

export function useProgressByTrack(executionPackageId, stationId = null, {enabled = true} = {}) {
    return useQuery({
        queryKey: productionKey('progress', 'tracks', executionPackageId ?? null, stationId ?? null),
        queryFn: ({signal}) => progressByTrack(executionPackageId, {signal, stationId}),
        enabled,
        placeholderData: keepPreviousData,
        staleTime: NOT_FRESH,
    })
}

export function useTrackProgress(trackId) {
    return useQuery({
        queryKey: productionKey('progress', 'track', String(trackId)),
        queryFn: ({signal}) => trackProgress(trackId, {signal}),
        enabled: trackId !== null && trackId !== undefined && trackId !== '',
        staleTime: NOT_FRESH,
    })
}

/** El panel de un ámbito y un periodo. Al cambiar de ámbito se sigue viendo el anterior hasta que llega el nuevo. */
export function useProductionDashboard(query) {
    return useQuery({
        queryKey: productionKey('dashboard', query),
        queryFn: ({signal}) => getProductionDashboard(query, {signal}),
        placeholderData: keepPreviousData,
        staleTime: NOT_FRESH,
    })
}

/** Cómo está cada actividad en las vías de un paquete que se van a marcar a mano. */
export function useMarkingStatus(executionPackageId, trackIds) {
    return useQuery({
        queryKey: productionKey('progress', 'marking', executionPackageId, trackIds),
        queryFn: ({signal}) => markingStatus(executionPackageId, trackIds, {signal}),
        placeholderData: keepPreviousData,
        staleTime: NOT_FRESH,
    })
}

export function useMarkings(executionPackageId, page) {
    return useQuery({
        queryKey: productionKey('markings', executionPackageId, page),
        queryFn: ({signal}) => listMarkings({executionPackageId, page, size: MARKINGS_PAGE_SIZE}, {signal}),
        placeholderData: keepPreviousData,
        staleTime: NOT_FRESH,
    })
}

/** Los mapas de varias vías, cada uno su consulta y todos a la vez: una que falla no deja sin dibujo a las demás. */
export function useTrackMaps(trackIds) {
    return useQueries({
        queries: trackIds.map((trackId) => ({
            queryKey: productionKey('progress', 'map', String(trackId)),
            queryFn: ({signal}) => trackMap(trackId, {signal}),
            staleTime: NOT_FRESH,
        })),
    })
}

/** La consulta es la que se fijó al pulsar «Consultar»; sin fechas, toda la obra. */
export function useTeamPerformance(query) {
    return useQuery({
        queryKey: productionKey('progress', 'teams', query),
        queryFn: ({signal}) => teamPerformance(query, {signal}),
        enabled: query !== null,
        staleTime: NOT_FRESH,
    })
}

export function useTargets(executionPackageId) {
    return useQuery({
        queryKey: productionKey('targets', executionPackageId ?? null),
        queryFn: ({signal}) => listTargets(executionPackageId, {signal}),
        enabled: executionPackageId !== null && executionPackageId !== undefined,
        staleTime: NOT_FRESH,
    })
}

export function useReportList(params) {
    return useQuery({
        queryKey: productionKey('reports', 'list', params),
        queryFn: ({signal}) => searchReports({...params, size: REPORTS_PAGE_SIZE}, {signal}),
        placeholderData: keepPreviousData,
        staleTime: NOT_FRESH,
    })
}

/** La ficha de un parte; si no existe, se dice una vez. */
export function useReport(reportId) {
    return useQuery({
        queryKey: productionKey('reports', 'report', reportId),
        queryFn: ({signal}) => getReport(reportId, {signal}),
        enabled: Boolean(reportId),
        retry: false,
        staleTime: NOT_FRESH,
        meta: {notFoundMessage: 'No existe ese parte diario.'},
    })
}

export function useWireRunList(params) {
    return useQuery({
        queryKey: productionKey('wireRuns', 'list', params),
        queryFn: ({signal}) => searchWireRuns({...params, size: WIRE_RUNS_PAGE_SIZE}, {signal}),
        placeholderData: keepPreviousData,
        staleTime: NOT_FRESH,
    })
}

/** Los cantones activos de una vía, enteros: lo que se ofrece al registrar metros. */
export function useWireRunsOfTrack(trackId) {
    return useQuery({
        queryKey: productionKey('wireRuns', 'track', String(trackId)),
        queryFn: ({signal}) => searchWireRuns({trackId, enabled: true, size: 200}, {signal}),
        enabled: trackId !== null && trackId !== undefined && trackId !== '',
        staleTime: NOT_FRESH,
    })
}

export function useWireRunProposals(trackId, anchorageCode, system) {
    return useQuery({
        queryKey: productionKey('wireRuns', 'proposals', String(trackId), anchorageCode ?? '', system ?? ''),
        queryFn: ({signal}) => proposeWireRuns(trackId, anchorageCode, {signal, system}),
        enabled: trackId !== null && trackId !== undefined && trackId !== '',
        staleTime: NOT_FRESH,
    })
}

/** Los elementos activos de un tipo en una vía de un paquete, enteros: lo que se ofrece al registrar una actividad. */
export function useElementsOfTrack({trackId, type, executionPackageId}) {
    return useQuery({
        queryKey: productionKey('elements', String(trackId), type, executionPackageId ?? null),
        // Página a página hasta la última: una vía larga tiene más elementos de los que caben en una, y el que no
        // se ofreciera no se podría registrar desde ningún otro sitio.
        queryFn: async ({signal}) => {
            const content = []
            for (let page = 1; ; page += 1) {
                const found = await searchElements({trackId, type, executionPackageId, enabled: true, page, size: 500}, {signal})
                content.push(...found.content)
                if (page >= found.totalPages || found.content.length === 0) {
                    return {content}
                }
            }
        },
        enabled: trackId !== null && trackId !== undefined && trackId !== '' && Boolean(type),
        staleTime: NOT_FRESH,
    })
}

// ------------------------------------------------------------------------------- lo que se escribe

/** Las escrituras de un formulario, que lleva sus errores a sus campos y deja el diálogo abierto. */
function useFormMutation(mutationFn) {
    const invalidate = useInvalidate()
    return useMutation({mutationFn, meta: {notifyError: false}, onSuccess: invalidate})
}

/** Las acciones de una fila o de una ficha: el fallo se avisa y, haya ido bien o no, se relee. */
function useActionMutation(mutationFn) {
    const invalidate = useInvalidate()
    return useMutation({mutationFn, onSettled: invalidate})
}

export function useSaveReport() {
    return useFormMutation(({id = null, body}) => (id === null ? createReport(body) : patchReport(id, body)))
}

export function useReplacePeople() {
    return useFormMutation(({id, people}) => replacePeople(id, people))
}

/** Los vehículos de un parte, enteros; la ficha pinta el parte que devuelve el servicio. */
export function useReplaceVehicles() {
    const queryClient = useQueryClient()
    return useMutation({
        mutationFn: ({id, vehicleIds}) => replaceVehicles(id, vehicleIds),
        meta: {notifyError: false},
        onSuccess: (report, {id}) => {
            if (report && typeof report === 'object') {
                queryClient.setQueryData(productionKey('reports', 'report', id), report)
            }
            return queryClient.invalidateQueries({queryKey: productionKey('reports'), refetchType: 'none'})
        },
    })
}

export function useAddEntries() {
    return useFormMutation(({id, body}) => addEntries(id, body))
}

export function useAddMaterial() {
    return useFormMutation(({id, body}) => addMaterial(id, body))
}

export function useRejectReport() {
    return useFormMutation(({id, reason}) => rejectReport(id, reason))
}

export function useReportAction() {
    return useActionMutation(({action, id, entryId, lineId}) => {
        switch (action) {
            case 'submit':
                return submitReport(id)
            case 'approve':
                return approveReport(id)
            case 'delete':
                return deleteReport(id)
            case 'removeEntry':
                return removeEntry(id, entryId)
            case 'removeMaterial':
                return removeMaterial(id, lineId)
            case 'syncMaterial':
                return syncMaterial(id, lineId)
            default:
                throw new Error(`Acción desconocida: ${action}`)
        }
    })
}

export function useSaveWireRun() {
    return useFormMutation(({id = null, body}) => (id === null ? createWireRun(body) : patchWireRun(id, body)))
}

export function useWireRunAction() {
    return useActionMutation(({action, run, body}) => (action === 'delete' ? deleteWireRun(run.id) : createWireRun(body)))
}

/** Marcar, desmarcar y deshacer: el fallo se avisa y, haya ido bien o no, se relee lo que cuenta ahora. */
export function useMarkingAction() {
    return useActionMutation(({action, body, id}) => {
        switch (action) {
            case 'mark':
                return markProgress(body)
            case 'clear':
                return clearProgress(body)
            case 'undo':
                return undoMarking(id)
            default:
                throw new Error(`Acción desconocida: ${action}`)
        }
    })
}

export function useCreateProposedWireRuns() {
    return useActionMutation((trackIds) => createProposedWireRuns(trackIds))
}

export function useSaveActivity() {
    return useFormMutation(({code, patch}) => patchActivity(code, patch))
}

export function useSaveTarget() {
    return useFormMutation(({executionPackageId, activityCode, body}) => putTarget(executionPackageId, activityCode, body))
}

export function useRemoveTarget() {
    return useActionMutation(({executionPackageId, activityCode}) => removeTarget(executionPackageId, activityCode))
}
