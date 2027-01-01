import {MutationObserver} from '@tanstack/react-query'
import {delay, http, HttpResponse} from 'msw'
import {afterEach, describe, expect, it, vi} from 'vitest'
import {
    downloadImportTemplate,
    downloadJobFile,
    exportFormats,
    exportProfiles,
    fallbackFileName,
    familyOf,
    getJob,
    hasErrorReport,
    importLovs,
    importProfiles,
    isDownloadable,
    isTerminal,
    JOB_FAMILIES,
    JOB_STATUS,
    JOB_TYPE,
    JOBS_PAGE_SIZE,
    listJobs,
    MAPPER_TYPES,
    rejectedJobOf,
    REPUBLISH_TARGETS,
    republish,
    toJob,
    XLSX_MIME,
} from '../api/configuration/jobs.js'
import {findLovResource, LOV_RESOURCES} from '../api/configuration/lovResources.js'
import {activityPatch, listActivities, listFleet, listTargets, listTeams as listProductionTeams, patchActivity, putTarget, removeTarget, searchElements} from '../api/production/catalogue.js'
import {downloadProductionDashboard, getProductionDashboard} from '../api/production/dashboard.js'
import {
    ACTIVITY_SITUATION, CELL_STATE, MAP_STATE, MATERIAL_SYNC_STATUS, PROGRESS_STATUS, REPORT_STATUS, WIRE_SYSTEM, WORK_APPLICABILITY, WORK_STAGE, isDraft, isMeasuredOnWireRuns, isRemovableMaterial, isSubmitted, isSyncableMaterial, wireSystemOf,
} from '../api/production/enums.js'
import {clearProgress, listMarkings, markingRequest, markingStatus, markProgress, undoMarking} from '../api/production/markings.js'
import {progressByTrack, progressSummary, teamPerformance, trackMap, trackProgress} from '../api/production/progress.js'
import {
    addEntries,
    addMaterial,
    approveReport,
    createReport,
    deleteReport,
    elementEntriesRequest,
    materialRequest as productionMaterialRequest,
    newReportRequest,
    patchReport,
    peopleRequest,
    rejectReport,
    removeEntry,
    removeMaterial as removeProductionMaterial,
    replacePeople,
    replaceVehicles,
    reportVehicleLabel,
    reportVehiclesOf,
    reportPatch,
    searchReports,
    submitReport,
    syncMaterial as syncProductionMaterial,
    wireRunEntryRequest,
} from '../api/production/reports.js'
import {
    createProposedWireRuns, createWireRun, deleteWireRun, newWireRunRequest, patchWireRun, proposalSystem, proposeWireRuns, searchWireRuns, wireRunFromProposal, wireRunPatch,
} from '../api/production/wireRuns.js'
import {
    bulkCreateLovs,
    bulkUpdateLovs,
    changedLovEntry,
    createLov,
    deleteLov,
    listLovs,
    lovEntryWithEnabled,
    lovRevisionsPath,
    newLovEntry,
    updateLov,
} from '../api/configuration/lovs.js'
import {
    CLEARED_LOV_REF,
    createMaster,
    deleteMaster,
    deleteWholeTrack,
    downloadTracksMapKml,
    filterMasters,
    getMaster,
    listBusinessEntities,
    lovRef,
    MASTER_CHILDREN,
    disconnectorsOf,
    masterBody,
    masterFilter,
    masterRevisionsPath,
    profileSheet,
    trackSchematic,
    tracksMap,
    updateMaster,
} from '../api/configuration/masters.js'
import {fileNameFromDisposition, downloadFile} from '../api/download.js'
import {endOfDayInstant, localDateTimeToInstant, startOfDayInstant, toInstantParam, toLocalDateParam, toYearMonthParam} from '../api/dates.js'
import {defineEnum, UNKNOWN} from '../api/enums.js'
import {
    ApiError,
    ConflictError,
    emptyProblem,
    ForbiddenError,
    NetworkError,
    NotFoundError,
    SessionExpiredError,
    TokenRejectedError,
    TooManyRequestsError,
    UnansweredError,
    UnavailableError,
    ValidationError,
} from '../api/errors.js'
import {apiFetch, buildUrl, configureHttp, DEFAULT_TIMEOUT_MS, FILE_TIMEOUT_MS} from '../api/http.js'
import {
    assetPatch,
    assetSummaryOf,
    canReactivate,
    createAsset,
    disableAsset,
    enableAsset,
    isDisabledAtSource,
    isDisabledLocally,
    isSynchronizedAsset,
    listAssetOrders,
    patchAsset,
    searchAssets,
    trackSectionRequest,
} from '../api/maintenance/assets.js'
import {
    isAssignableTeam,
    listInspectionTemplates,
    listTaskTypes,
    listTeams,
    patchTaskType,
    taskTypeEquipmentPatch,
    teamVehiclesOf,
    activeTemplateOf,
    baseTemplateOf,
    createInspectionTemplate,
    hasTemplateLock,
    isWritableTemplate,
    patchInspectionTemplate,
    templateActivePatch,
    templateRenamePatch,
    templateRequest,
    templatesAreWritable,
} from '../api/maintenance/catalogs.js'
import {
    createDefect,
    defectPatch,
    defectRequest,
    defectRevisionsPath,
    listDefectHistory,
    patchDefect,
    resolveRequest,
    searchDefects,
    transitionDefect,
} from '../api/maintenance/defects.js'
import {
    ASSET_TYPE,
    DEFECT_SEVERITY,
    DRIVE_TYPE,
    GENERATION_OUTCOME,
    isOpenTask,
    isSyncFailed,
    ORDER_STATUS,
    PRIORITY,
    STOCK_REQUEST,
    STOCK_SYNC_STATUS,
    TASK_EQUIPMENT,
    TASK_STATUS,
} from '../api/maintenance/enums.js'
import {
    correctiveOrderRequest,
    createCorrectiveOrder,
    createDefectFromInspection,
    createInspection,
    defectFromInspectionRequest,
    inspectionFormValues,
    inspectionPatch,
    inspectionRequest,
    patchInspection,
    patchInspectionItem,
    searchInspections,
} from '../api/maintenance/inspections.js'
import {
    isEditableLine,
    isInDoubtLine,
    isRemovableLine,
    isReservedLine,
    listOrderMaterials,
    materialPatch,
    materialRequest,
    patchMaterial,
    registerMaterial,
    removeMaterial,
    syncActionOf,
    syncMaterial,
} from '../api/maintenance/materials.js'
import {
    createOrder,
    getOrder,
    listOrderHistory,
    orderPatch,
    orderRequest,
    orderRevisionsPath,
    patchOrder,
    searchOrders,
    transitionOrder,
    transitionRequest,
} from '../api/maintenance/orders.js'
import {downloadDashboard, downloadMaintenanceMap, getDashboard, getMaintenanceMap} from '../api/maintenance/overview.js'
import {
    downloadMonthlyReport,
    downloadProgressReport,
    downloadShiftReport,
    getMonthlyReport,
    getProgressReport,
    getShiftReport,
} from '../api/maintenance/reports.js'
import {
    hasCrewToStart,
    assignTaskToShift,
    unassignTaskFromShift,
    cancelShift,
    createShift,
    crewText,
    listShiftProfiles,
    listShiftTasks,
    parkingRowError,
    parkingsRequest,
    patchShift,
    searchShifts,
    SHIFT_LEADER_CATEGORIES,
    SHIFT_SUPERVISOR_CATEGORIES,
    shiftFormValues,
    shiftPatch,
    shiftRequest,
    shiftRevisionsPath,
    shiftTransitionRequest,
    tracksOf,
    transitionShift,
} from '../api/maintenance/shifts.js'
import {
    cancelTask,
    checkItemPatch,
    completeRequest,
    completeTask,
    createTask,
    GENERATION_SCOPE,
    generateRequest,
    generateTasks,
    startTaskGeneration,
    generationRow,
    isOrderSectionOnly,
    listOrderTasks,
    patchCheckItem,
    patchTask,
    skippedOf,
    startTask,
    taskPatch,
    taskMaterialRequest,
    taskRequest,
} from '../api/maintenance/tasks.js'
import {getOperation, GENERATION_PREFER, isFinishedOperation, OPERATION_STATUS, operationError} from '../api/maintenance/operations.js'
import {assetLabel, materialLabel, teamLabel} from '../api/maintenance/values.js'
import {buildMergePatch, MERGE_PATCH} from '../api/mergePatch.js'
import {
    ACTIVITY_PAGE_SIZE,
    getActivityEvent,
    isIpLiteral,
    searchAccess,
    searchActivity,
} from '../api/notification/activity.js'
import {
    audienceProblem,
    audiencesOf,
    audiencesProblem,
    BROADCAST_CHANNELS,
    broadcastRequest,
    canRetryDelivery,
    DEAD_LETTER_PEEK,
    deadLetterQueues,
    DELIVERIES_PAGE_SIZE,
    deliveryRecipient,
    emailProblem,
    hasMessages,
    linkProblem,
    loadedRules,
    peekDeadLetters,
    reprocessDeadLetters,
    retryDelivery,
    searchDeliveries,
    sendBroadcast,
    sendTestEmail,
    sourcesStatus,
} from '../api/notification/admin.js'
import {
    ACCESS_OUTCOME,
    ACTIVITY_CATEGORY,
    ACTIVITY_SEVERITY,
    activityCategories,
    ACTOR_KIND,
    DELIVERY_SCOPE,
    DELIVERY_STATUS,
    INBOX_MESSAGE_STATUS,
    REPROCESS_OUTCOME,
    REPROCESS_STOP,
    SOURCE_CURSOR_KIND,
} from '../api/notification/enums.js'
import {INBOX_PAGE_SIZE, markAllRead, markRead, searchInbox, unreadCount, unreadCountText} from '../api/notification/inbox.js'
import {notificationTarget} from '../api/notification/links.js'
import {actorText, subjectText} from '../api/notification/values.js'
import {hasNextOffsetPage, sortParam, sortWithTieBreak, toOffsetParams, toPage, toPageParams, toUsersPage, USERS_MAX_PAGE} from '../api/paging.js'
import {runProbe, SERVICE_PROBES} from '../api/probes.js'
import {listRevisions, REVISION_OPERATION, REVISIONS_PAGE_SIZE} from '../api/revisions.js'
import {absenceDays, absenceFormValues, absencePatch, absenceRequest, addAbsence, listAbsences, patchAbsence, removeAbsence} from '../api/resources/absences.js'
import {
    ABSENCE_KIND,
    ACCESS_POINT_KIND,
    canHangFrom,
    capabilityLabel,
    categoriesAtLeast,
    categoriesOf,
    categoryRank,
    DRIVING_LICENCE,
    headCategories,
    INSTRUMENT_KIND,
    LINEMAN_CATEGORIES,
    LOCATION_KIND,
    LOCATION_SOURCE,
    PERSON_CATEGORY,
    QUALIFICATION_KIND,
    recordableKinds,
    REPAIR_KIND,
    REPAIR_STATUS,
    UNIT_KIND,
    VEHICLE_CATEGORY,
    VEHICLE_DOCUMENT_KIND,
} from '../api/resources/enums.js'
import {
    createParkingSite,
    createVehicleType,
    figureTravels,
    listTrackAccessPoints,
    newParkingSiteRequest,
    newVehicleTypeRequest,
    offerParkingSiteAgain,
    offerVehicleTypeAgain,
    parkingSitePatch,
    patchParkingSite,
    patchVehicleType,
    retireParkingSite,
    retireVehicleType,
    searchParkingSites,
    searchVehicleTypes,
    VEHICLE_TYPE_FIGURES,
    vehicleTypePatch,
} from '../api/resources/fleet.js'
import {
    createInstrument,
    getInstrument,
    instrumentPatch,
    instrumentRevisionsPath,
    newInstrumentRequest,
    patchInstrument,
    reactivateInstrument,
    retireInstrument,
    searchInstruments,
} from '../api/resources/instruments.js'
import {
    createPerson,
    deactivatePerson,
    getPerson,
    hasDisabledUser,
    newPersonRequest,
    patchPerson,
    personPatch,
    personRevisionsPath,
    reactivatePerson,
    searchPeople,
} from '../api/resources/people.js'
import {
    addPersonQualification,
    createQualificationType,
    getQualificationType,
    listPersonQualifications,
    newQualificationTypeRequest,
    offeredQualificationTypes,
    offerQualificationTypeAgain,
    patchPersonQualification,
    patchQualificationType,
    personQualificationFormValues,
    personQualificationPatch,
    personQualificationRequest,
    qualificationTypePatch,
    removePersonQualification,
    retireQualificationType,
    searchQualificationTypes,
    takesDrivingLicence,
} from '../api/resources/qualifications.js'
import {
    addMember,
    createUnit,
    currentMembers,
    deactivateUnit,
    disciplineUnder,
    flattenTree,
    getUnit,
    getUnitTree,
    leaveTeam,
    listMembers,
    newUnitRequest,
    parentsFor,
    patchUnit,
    reactivateTeam,
    reactivateUnit,
    replaceMembers,
    unitChildren,
    unitPatch,
    unitRevisionsPath,
    vehiclesOf,
} from '../api/resources/units.js'
import {daysBetween, EXPIRY_WARNING_DAYS, expiryState, personLabel, unitLabel} from '../api/resources/values.js'
import {
    createRepair,
    isLiveRepair,
    listRepairs,
    patchRepair,
    repairActions,
    repairFormValues,
    repairPatch,
    repairRequest,
    transitionRepair,
} from '../api/resources/repairs.js'
import {DISCREPANCY_SECTIONS, positionDiscrepancies, withoutActiveUserOf, withoutUserReason} from '../api/resources/reports.js'
import {
    accessPointText,
    addVehicleDocument,
    createVehicle,
    fleetPositions,
    listLocations,
    listVehicleDocuments,
    locationFields,
    locationRequest,
    newVehicleRequest,
    offeredDocumentKinds,
    patchVehicle,
    patchVehicleDocument,
    reactivateVehicle,
    recordLocation,
    removeVehicleDocument,
    retireVehicle,
    searchVehicles,
    shiftIdOf,
    vehicleDocumentFormValues,
    vehicleDocumentPatch,
    vehicleDocumentRequest,
    vehiclePatch,
    whereOf,
} from '../api/resources/vehicles.js'
import {EXPECTED_AUDIENCES, prefixOf, SERVICES} from '../api/services.js'
import {
    assemblyBody,
    catalogueEntryBody,
    catalogueRevisionsPath,
    createCatalogueEntry,
    getAssemblyAvailability,
    getCatalogueEntry,
    isSynchronizedProject,
    materialBody,
    searchCatalogue,
    updateCatalogueEntry,
} from '../api/stock/catalogues.js'
import {getMaterialStock, listLowStock} from '../api/stock/inventory.js'
import {
    ADJUSTMENT_DIRECTIONS,
    adjustmentRequest,
    entryRequest,
    listMaterialMovements,
    MOVEMENT_TYPE,
    outputRequest,
    registerAdjustment,
    registerEntry,
    registerOutput,
    registerTransfer,
    searchMovements,
    transferRequest,
} from '../api/stock/movements.js'
import {ORIGIN_TYPE, originCode, originTarget} from '../api/stock/origins.js'
import {
    cancelReservation,
    consumeReservation,
    createReservation,
    getReservation,
    isActiveReservation,
    releaseReservation,
    RESERVATION_STATUS,
    reservationRequest,
    reservationRevisionsPath,
    reservationUpdateRequest,
    searchReservations,
    updateReservation,
} from '../api/stock/reservations.js'
import {codeAndName, referenceLabel, summaryOf, textOrNull, toQuantity, withoutNulls} from '../api/stock/values.js'
import {
    assignProfile,
    getProfile,
    getUserProfiles,
    listProfileMembers,
    listProfiles,
    removeProfile,
} from '../api/users/profiles.js'
import {
    addClientRoles,
    clientLabel,
    getUserRoles,
    listClientRoleMembers,
    listClientRoles,
    listClients,
    removeClientRoles,
    toUserRoles,
} from '../api/users/roles.js'
import {
    actionsEmailOptions,
    changedUserRequest,
    createUser,
    credentialTypeLabel,
    deleteCredential,
    deleteUser,
    fullNameOf,
    getUser,
    isAttributeFilter,
    isPasswordCredential,
    isReservedUsername,
    isSelf,
    isServiceAccount,
    listCredentials,
    listOfflineSessions,
    listSessions,
    newUserRequest,
    REQUIRED_ACTION,
    requiredActionLabel,
    resetPassword,
    revokeOfflineSession,
    revokeOfflineSessions,
    revokeSession,
    revokeSessions,
    sameAttributes,
    searchUsers,
    sendActionsEmail,
    SERVICE_ACCOUNT_PREFIX,
    setUserEnabled,
    TAKE_OUT_STEPS,
    takeOut,
    targetLimits,
    touchesCredentials,
    toUser,
    updateUser,
} from '../api/users/users.js'
import {createQueryClient} from '../app/queryClient.js'
import {buildSession} from '../auth/session.js'
import {errorMessage, OUTCOME_UNKNOWN} from '../ui/errors/messages.js'
import {applyServerErrors, childErrorText, toFormPath} from '../ui/errors/serverValidation.js'
import {formatDate, formatDateTime, formatDayTime, formatPercent, formatQuantity} from '../ui/format.js'
import {incompleteDateTime, joinDateTime, parseTypedDate, parseTypedDateTime, splitDateTime} from '../ui/typedDates.js'
import {server} from './server.js'
import {fakeAccessToken} from './session.js'

/**
 * La capa de cliente (src/api y lo que traduce sus errores) contra un gateway simulado: lo que hacia
 * ClientLayerTest en el backoffice con MockRestServiceServer.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

function useToken(token = 'token-1', {renewed = null, onSessionExpired = () => {}} = {}) {
    const renew = vi.fn(async () => renewed)
    const expired = vi.fn(onSessionExpired)
    configureHttp({getAccessToken: async () => token, renewAccessToken: renew, onSessionExpired: expired})
    return {renew, expired}
}

function record(method, path, respond = () => HttpResponse.json({})) {
    const requests = []
    server.use(http[method](path, async ({request}) => {
        requests.push({
            method: request.method,
            url: new URL(request.url),
            headers: request.headers,
            body: await request.clone().text(),
        })
        return respond(request, requests.length)
    }))
    return requests
}

async function failure(promise) {
    try {
        await promise
    } catch (error) {
        return error
    }
    throw new Error('La llamada tenia que fallar')
}

describe('http.js: la puerta hacia la API', () => {
    it('cada llamada lleva el Bearer de la persona y un X-Correlation-Id nuevo', async () => {
        useToken('token-1')
        const requests = record('get', '/api/stock/materials', () => HttpResponse.json({content: []}))

        await apiFetch('/api/stock/materials')
        await apiFetch('/api/stock/materials')

        expect(requests.map((request) => request.headers.get('authorization'))).toEqual(['Bearer token-1', 'Bearer token-1'])
        const ids = requests.map((request) => request.headers.get('x-correlation-id'))
        expect(ids[0]).toMatch(UUID)
        expect(ids[1]).toMatch(UUID)
        expect(ids[0]).not.toBe(ids[1])
        expect(requests[0].headers.get('accept')).toContain('application/json')
    })

    it('un número que no cabe en coma flotante se lee como su texto exacto; los demás siguen siendo números', async () => {
        useToken()
        // El cuerpo tal como lo escribe el servicio: una cantidad numeric(19,6) con sus 19 cifras.
        const body = '{"quantity":1234567890123.123456,"reserved":-9999999999999.999999,"minimum":12.500000,"count":7,"zero":0.000000,'
            + '"ratio":0.30000000000000004,"tiny":1.0E-7,"big":12345678901234567890,"nested":[{"quantity":1.5}],"text":"1234567890123.123456"}'
        server.use(http.get('/api/stock/exact', () => new HttpResponse(body, {headers: {'Content-Type': 'application/json'}})))

        expect(await apiFetch('/api/stock/exact')).toEqual({
            quantity: '1234567890123.123456', reserved: '-9999999999999.999999', minimum: 12.5, count: 7, zero: 0,
            ratio: 0.30000000000000004, tiny: 1e-7, big: '12345678901234567890', nested: [{quantity: 1.5}], text: '1234567890123.123456',
        })
    })

    it('la query repite los arrays, deja fuera lo vacio y conserva false', async () => {
        useToken()
        const requests = record('get', '/api/stock/materials', () => HttpResponse.json({content: []}))

        await apiFetch('/api/stock/materials', {
            query: {sort: ['code,asc', 'name,desc'], active: false, search: '', warehouseId: null, page: 0, from: '2026-10-01T00:00:00.000Z'},
        })

        const params = requests[0].url.searchParams
        expect(params.getAll('sort')).toEqual(['code,asc', 'name,desc'])
        expect(params.get('active')).toBe('false')
        expect(params.get('page')).toBe('0')
        expect(params.has('search')).toBe(false)
        expect(params.has('warehouseId')).toBe(false)
        expect(requests[0].url.search).toContain('from=2026-10-01T00%3A00%3A00.000Z')
    })

    it('solo llama a /api del mismo origen y no acepta fechas como Date', () => {
        expect(() => buildUrl('http://gateway:8090/api/stock/materials')).toThrow(/mismo origen/)
        expect(() => buildUrl('//evil.example/api/x')).toThrow(/mismo origen/)
        expect(() => buildUrl('/actuator/health')).toThrow(/mismo origen/)
        expect(() => buildUrl('/api/stock/movements', {from: new Date()})).toThrow(/texto ISO/)
        expect(buildUrl('/api/stock/materials').origin).toBe(window.location.origin)
    })

    it('manda JSON, merge-patch y un DELETE con cuerpo con su Content-Type', async () => {
        useToken()
        const posts = record('post', '/api/configuration/pole-types', () => HttpResponse.json({id: 1}, {status: 201}))
        const patches = record('patch', '/api/maintenance/orders/o1', () => HttpResponse.json({id: 'o1', version: 4}))
        const deletes = record('delete', '/api/users/u1/roles/clients/c1', () => HttpResponse.json({realmRoles: [], clientRoles: []}))

        await expect(apiFetch('/api/configuration/pole-types', {method: 'POST', json: {code: 'P1'}})).resolves.toEqual({id: 1})
        await apiFetch('/api/maintenance/orders/o1', {method: 'PATCH', json: {title: null, version: 3}, contentType: MERGE_PATCH})
        await expect(apiFetch('/api/users/u1/roles/clients/c1', {method: 'DELETE', json: {roles: ['stock-read']}}))
            .resolves.toEqual({realmRoles: [], clientRoles: []})

        expect(posts[0].headers.get('content-type')).toBe('application/json')
        expect(JSON.parse(posts[0].body)).toEqual({code: 'P1'})
        expect(patches[0].headers.get('content-type')).toBe('application/merge-patch+json')
        expect(JSON.parse(patches[0].body)).toEqual({title: null, version: 3})
        expect(deletes[0].headers.get('content-type')).toBe('application/json')
        expect(JSON.parse(deletes[0].body)).toEqual({roles: ['stock-read']})
    })

    it('un 202 o un 204 sin cuerpo dan null, y un fichero llega como Blob con sus cabeceras', async () => {
        useToken()
        server.use(
            http.post('/api/users/u1/execute-actions-email', () => new HttpResponse(null, {status: 202})),
            http.get('/api/configuration/profiles/jobs/j1/file', () => new HttpResponse('a;b', {
                headers: {'Content-Type': 'text/csv', 'Content-Disposition': 'attachment; filename="perfiles.csv"'},
            })),
        )

        await expect(apiFetch('/api/users/u1/execute-actions-email', {method: 'POST', json: {}})).resolves.toBeNull()
        const {blob, headers} = await apiFetch('/api/configuration/profiles/jobs/j1/file', {responseType: 'blob'})
        expect(await blob.text()).toBe('a;b')
        expect(headers.get('content-disposition')).toContain('perfiles.csv')
    })
})

describe('http.js: el plazo de una llamada', () => {
    // Solo el reloj de los plazos: MSW y fetch siguen con el suyo.
    const fakeDeadlines = () => vi.useFakeTimers({toFake: ['setTimeout', 'clearTimeout']})
    const silent = async () => {
        await delay('infinite')
    }

    // Espera con el reloj de verdad (setImmediate no se simula) a que la peticion llegue al gateway simulado.
    const arrived = async (requests) => {
        while (requests.length === 0) {
            await new Promise((resolve) => setImmediate(resolve))
        }
    }

    afterEach(() => {
        vi.useRealTimers()
    })

    it('sin respuesta en 20 s no es un fallo de red: salio, y no se sabe si se hizo, con la referencia que se mando', async () => {
        useToken()
        const requests = record('post', '/api/stock/movements/outputs', silent)
        fakeDeadlines()
        expect(DEFAULT_TIMEOUT_MS).toBe(20_000)

        let settled = null
        const pending = failure(apiFetch('/api/stock/movements/outputs', {method: 'POST', json: {}})).then((error) => {
            settled = error
            return error
        })
        await arrived(requests)
        await vi.advanceTimersByTimeAsync(DEFAULT_TIMEOUT_MS - 1)
        expect(settled).toBeNull()

        await vi.advanceTimersByTimeAsync(1)
        const error = await pending
        expect(error).toBeInstanceOf(UnansweredError)
        expect(error).not.toBeInstanceOf(NetworkError)
        expect(error.status).toBe(0)
        expect(error.reference).toBe(requests[0].headers.get('x-correlation-id'))
        expect(error.operation).toBe('POST /api/stock/movements/outputs')
        // Como el 504 del gateway: no invita a reintentar.
        expect(errorMessage(error)).toBe(OUTCOME_UNKNOWN)
        expect(errorMessage(error)).not.toContain('vuelve a intentarlo')
        expect(requests).toHaveLength(1)
    })

    it('lo que no llega a salir sigue siendo un fallo de red, que invita a reintentar', async () => {
        useToken()
        const requests = record('post', '/api/stock/movements/outputs', () => HttpResponse.error())
        fakeDeadlines()

        const error = await failure(apiFetch('/api/stock/movements/outputs', {method: 'POST', json: {}}))

        expect(error).toBeInstanceOf(NetworkError)
        expect(error).not.toBeInstanceOf(UnansweredError)
        expect(error.reference).toBe(requests[0].headers.get('x-correlation-id'))
        expect(errorMessage(error)).toBe('No se ha podido contactar con el servidor. Comprueba la conexión y vuelve a intentarlo.')
        expect(vi.getTimerCount()).toBe(0)
    })

    it('el plazo cubre tambien el cuerpo: una respuesta que se queda a medias, por el plazo o cortada, tampoco se sabe si se hizo', async () => {
        useToken()
        // Las cabeceras llegan y el cuerpo no acaba. Con fetch simulado: cortar un cuerpo a medias a traves
        // de MSW deja en undici un error sin dueño.
        const sent = []
        vi.stubGlobal('fetch', async (_url, {headers, signal}) => {
            sent.push(headers.get('x-correlation-id'))
            return new Response(new ReadableStream({
                start(controller) {
                    controller.enqueue(new TextEncoder().encode('{"content":['))
                    signal.addEventListener('abort', () => controller.error(signal.reason))
                },
            }), {headers: {'Content-Type': 'application/json'}})
        })

        const error = await failure(apiFetch('/api/stock/materials', {timeoutMs: 100}))

        expect(error).toBeInstanceOf(UnansweredError)
        expect(error.reference).toBe(sent[0])
        expect(sent).toHaveLength(1)

        // Sin que venza ningun plazo: las cabeceras llegaron y la conexion se corta con el cuerpo a medias.
        const broken = (body) => vi.stubGlobal('fetch', async (_url, {headers}) => {
            sent.push(headers.get('x-correlation-id'))
            return new Response(new ReadableStream({
                start(controller) {
                    controller.enqueue(new TextEncoder().encode(body))
                    controller.error(new TypeError('terminated'))
                },
            }), {headers: {'Content-Type': 'application/json'}})
        })
        broken('{"content":[')
        const cut = await failure(apiFetch('/api/stock/movements/outputs', {method: 'POST', json: {}}))
        expect(cut).toBeInstanceOf(UnansweredError)
        expect(cut.reference).toBe(sent[1])
        expect(cut.cause).toBeInstanceOf(TypeError)
        expect(errorMessage(cut)).toBe(OUTCOME_UNKNOWN)

        const file = await failure(downloadFile('/api/maintenance/reports/progress', {query: {format: 'xlsx'}}))
        expect(file).toBeInstanceOf(UnansweredError)
        expect(sent).toHaveLength(3)
    })

    it('una llamada cancelada por su propia señal no es un fallo de red, ya hubiera salido o no', async () => {
        useToken()
        server.use(http.get('/api/stock/warehouses', silent))
        fakeDeadlines()

        const controller = new AbortController()
        const pending = failure(apiFetch('/api/stock/warehouses', {signal: controller.signal}))
        await vi.advanceTimersByTimeAsync(1000)
        controller.abort()
        const aborted = await pending
        expect(aborted).not.toBeInstanceOf(ApiError)
        expect(aborted.name).toBe('AbortError')

        const already = new AbortController()
        already.abort()
        const refused = await failure(apiFetch('/api/stock/warehouses', {signal: already.signal}))
        expect(refused).not.toBeInstanceOf(ApiError)
        expect(refused.name).toBe('AbortError')
    })

    it('una respuesta normal no se ve afectada, y su plazo no queda corriendo', async () => {
        useToken()
        server.use(
            http.get('/api/stock/materials', () => HttpResponse.json({content: [1]})),
            http.get('/api/stock/warehouses', () => HttpResponse.json({code: 'WH-404'}, {status: 404})),
        )
        fakeDeadlines()

        await expect(apiFetch('/api/stock/materials')).resolves.toEqual({content: [1]})
        expect(await failure(apiFetch('/api/stock/warehouses'))).toBeInstanceOf(NotFoundError)
        expect(vi.getTimerCount()).toBe(0)
        // Pasados los 20 s no pasa nada: la señal de una llamada terminada no se aborta.
        await vi.advanceTimersByTimeAsync(DEFAULT_TIMEOUT_MS * 2)
        await expect(apiFetch('/api/stock/materials', {timeoutMs: null})).resolves.toEqual({content: [1]})
        expect(vi.getTimerCount()).toBe(0)
    })

    it('un fichero que baja o que sube tiene mas plazo: dos minutos', async () => {
        useToken()
        server.use(
            http.get('/api/maintenance/reports/progress', silent),
            http.post('/api/configuration/profiles/jobs/import', silent),
        )
        fakeDeadlines()
        expect(FILE_TIMEOUT_MS).toBe(120_000)

        const settled = []
        const download = failure(downloadFile('/api/maintenance/reports/progress', {query: {format: 'xlsx'}}))
        const upload = failure(importProfiles(new File(['x'], 'profile-master.xlsx', {type: XLSX_MIME})))
        download.then(() => settled.push('download'))
        upload.then(() => settled.push('upload'))

        await vi.advanceTimersByTimeAsync(FILE_TIMEOUT_MS - 1)
        expect(settled).toEqual([])
        await vi.advanceTimersByTimeAsync(1)
        expect(await download).toBeInstanceOf(UnansweredError)
        expect(await upload).toBeInstanceOf(UnansweredError)
        expect(errorMessage(await upload)).toBe(OUTCOME_UNKNOWN)
    })
})

describe('http.js: el token caducado', () => {
    it('un 401 renueva el token una vez y repite la llamada con otro X-Correlation-Id', async () => {
        const {renew} = useToken('token-1', {renewed: 'token-2'})
        const requests = record('get', '/api/stock/materials', (_request, count) => count === 1
            ? new HttpResponse(null, {status: 401})
            : HttpResponse.json({ok: true}))

        await expect(apiFetch('/api/stock/materials')).resolves.toEqual({ok: true})

        expect(renew).toHaveBeenCalledTimes(1)
        expect(requests.map((request) => request.headers.get('authorization'))).toEqual(['Bearer token-1', 'Bearer token-2'])
        expect(requests[0].headers.get('x-correlation-id')).not.toBe(requests[1].headers.get('x-correlation-id'))
    })

    it('si la renovacion falla, la sesion ha caducado y se avisa', async () => {
        const {expired} = useToken('token-1', {renewed: null})
        server.use(http.get('/api/stock/materials', () => new HttpResponse(null, {status: 401})))

        const error = await failure(apiFetch('/api/stock/materials'))

        expect(error).toBeInstanceOf(SessionExpiredError)
        expect(expired).toHaveBeenCalledTimes(1)
    })

    it('un 401 con un token recien renovado es un token que el servicio no acepta, no una sesion caducada', async () => {
        const {expired} = useToken('token-1', {renewed: 'token-2'})
        server.use(http.get('/api/stock/materials', () => HttpResponse.json({correlationId: 'corr-401'}, {status: 401})))

        const error = await failure(apiFetch('/api/stock/materials'))

        expect(error).toBeInstanceOf(TokenRejectedError)
        expect(error.reference).toBe('corr-401')
        expect(expired).not.toHaveBeenCalled()
    })

    it('si Keycloak no contesta al pedir o renovar el token, no se ha podido contactar: no es una sesion caducada', async () => {
        const expired = vi.fn()
        const down = new TypeError('Failed to fetch')
        const calls = record('get', '/api/stock/materials', () => new HttpResponse(null, {status: 401}))

        // A punto de caducar: se renueva antes de llamar, y Keycloak no contesta. No sale ninguna llamada.
        configureHttp({getAccessToken: async () => { throw down }, renewAccessToken: async () => null, onSessionExpired: expired})
        const before = await failure(apiFetch('/api/stock/materials'))
        expect(before).toBeInstanceOf(NetworkError)
        expect(before.cause).toBe(down)
        expect(calls).toHaveLength(0)

        // El servicio responde 401 y la renovacion no llega a Keycloak.
        configureHttp({getAccessToken: async () => 'token-1', renewAccessToken: async () => { throw down }, onSessionExpired: expired})
        const after = await failure(apiFetch('/api/stock/materials'))
        expect(after).toBeInstanceOf(NetworkError)
        expect(calls).toHaveLength(1)

        expect(expired).not.toHaveBeenCalled()
        expect(errorMessage(after)).toBe('No se ha podido contactar con el servidor. Comprueba la conexión y vuelve a intentarlo.')
    })

    it('sin token no sale ninguna llamada', async () => {
        const expired = vi.fn()
        configureHttp({getAccessToken: async () => null, renewAccessToken: async () => null, onSessionExpired: expired})

        const error = await failure(apiFetch('/api/stock/materials'))

        expect(error).toBeInstanceOf(SessionExpiredError)
        expect(expired).toHaveBeenCalledTimes(1)
    })
})

describe('errors.js: los cinco formatos de error', () => {
    it('el problem+json de mto-configuration, con su codigo, sus errores por campo y el traceId como referencia', async () => {
        useToken()
        server.use(http.post('/api/configuration/pole-types', () => HttpResponse.json({
            type: 'https://api.mto-configuration/errors/VAL-001',
            title: 'Bad Request',
            status: 400,
            detail: 'Datos no validos',
            code: 'VAL-001',
            traceId: 'trace-1',
            retryable: false,
            errors: [{field: 'code', code: 'NotBlank', message: 'no puede estar vacío'}],
        }, {status: 400, headers: {'Content-Type': 'application/problem+json'}})))

        const error = await failure(apiFetch('/api/configuration/pole-types', {method: 'POST', json: {}}))

        expect(error).toBeInstanceOf(ValidationError)
        expect(error.code).toBe('VAL-001')
        expect(error.problem.retryable).toBe(false)
        expect(error.fieldErrors).toEqual([{field: 'code', code: 'NotBlank', message: 'no puede estar vacío'}])
        expect(error.reference).toBe('trace-1')
    })

    it('el problem+json de mto-users se lee por sus alias: errorCode y validationErrors sin codigo', async () => {
        useToken()
        server.use(http.post('/api/users', () => HttpResponse.json({
            title: 'Bad Request',
            status: 400,
            errorCode: 'REQ-VALIDATION',
            correlationId: 'corr-users',
            validationErrors: [{field: 'username', message: 'formato no válido'}],
        }, {status: 400, headers: {'Content-Type': 'application/problem+json'}})))

        const error = await failure(apiFetch('/api/users', {method: 'POST', json: {}}))

        expect(error.code).toBe('REQ-VALIDATION')
        expect(error.fieldErrors).toEqual([{field: 'username', code: null, message: 'formato no válido'}])
        expect(error.reference).toBe('corr-users')
    })

    it('el JSON de mto-stock y mto-maintenance: error es el titulo y message el detalle', async () => {
        useToken()
        server.use(http.post('/api/stock/movements/outputs', () => HttpResponse.json({
            timestamp: '2026-10-01T10:00:00Z',
            status: 409,
            error: 'Conflict',
            message: 'Disponible 2, pedido 5',
            path: '/api/v1/inventory/movements/outputs',
            method: 'POST',
            errorCode: 'STK-001',
            correlationId: 'corr-stock',
        }, {status: 409})))

        const error = await failure(apiFetch('/api/stock/movements/outputs', {method: 'POST', json: {}}))

        expect(error).toBeInstanceOf(ConflictError)
        expect(error.problem.title).toBe('Conflict')
        expect(error.problem.detail).toBe('Disponible 2, pedido 5')
        expect(error.code).toBe('STK-001')
        expect(errorMessage(error)).toBe('No hay stock disponible suficiente. Disponible 2, pedido 5')
    })

    it('el 403 del gateway solo trae correlationId, y es la referencia', async () => {
        useToken()
        server.use(http.get('/api/users', () => HttpResponse.json({
            type: 'about:blank', title: 'Forbidden', status: 403, detail: 'Forbidden', instance: '/api/users', correlationId: 'corr-9',
        }, {status: 403, headers: {'Content-Type': 'application/problem+json'}})))

        const error = await failure(apiFetch('/api/users'))

        expect(error).toBeInstanceOf(ForbiddenError)
        expect(error.reference).toBe('corr-9')
        expect(errorMessage(error)).toBe('No tienes permiso para esta operación.')
    })

    it('el 504 del gateway no invita a reintentar: la peticion salio y no se sabe si la operacion se hizo', async () => {
        useToken()
        server.use(http.post('/api/stock/movements/outputs', () => HttpResponse.json({
            title: 'Gateway Timeout', status: 504,
            detail: 'El servicio mto-stock no ha contestado a tiempo. No se sabe si la operación se hizo: compruébalo antes de repetirla.',
            service: 'mto-stock', correlationId: 'corr-504',
        }, {status: 504, headers: {'Content-Type': 'application/problem+json'}})))

        const error = await failure(apiFetch('/api/stock/movements/outputs', {method: 'POST', json: {}}))

        expect(error).toBeInstanceOf(UnavailableError)
        expect(error.status).toBe(504)
        expect(error.problem.service).toBe('mto-stock')
        expect(error.retryAfterSeconds).toBeNull()
        expect(error.reference).toBe('corr-504')
        expect(errorMessage(error))
            .toBe('El servicio no ha contestado a tiempo. No se sabe si la operación se hizo: compruébalo antes de repetirla.')
        // Ni el 503 ni el 502, tampoco sin cuerpo.
        expect(errorMessage(new UnavailableError(504))).toBe(errorMessage(error))
        expect(errorMessage(new UnavailableError(503))).toBe('El servicio no está disponible ahora mismo. Inténtalo más tarde.')
    })

    it('el 503 del fallback del gateway trae el servicio y cuando reintentar', async () => {
        useToken()
        server.use(http.get('/api/stock/materials', () => HttpResponse.json({
            title: 'Service Unavailable', status: 503, detail: 'El servicio mto-stock no está disponible',
            service: 'mto-stock', correlationId: 'corr-503',
        }, {status: 503, headers: {'Content-Type': 'application/problem+json', 'Retry-After': '30'}})))

        const error = await failure(apiFetch('/api/stock/materials'))

        expect(error).toBeInstanceOf(UnavailableError)
        expect(error.problem.service).toBe('mto-stock')
        expect(error.retryAfterSeconds).toBe(30)
        expect(errorMessage(error)).toBe('El servicio no está disponible ahora mismo. Inténtalo en 30 s.')
    })

    it('un cuerpo que no es JSON va acotado al detalle, y una pagina HTML no se ensena', async () => {
        useToken()
        server.use(
            http.get('/api/stock/materials', () => new HttpResponse('x'.repeat(400), {status: 500, headers: {'Content-Type': 'text/plain'}})),
            http.get('/api/stock/warehouses', () => new HttpResponse('<!doctype html><html><body>Bad Gateway</body></html>', {
                status: 502, headers: {'Content-Type': 'text/html'},
            })),
            http.get('/api/stock/suppliers', () => new HttpResponse('{roto', {status: 500, headers: {'Content-Type': 'application/json'}})),
        )

        const text = await failure(apiFetch('/api/stock/materials'))
        expect(text.status).toBe(500)
        expect(text.problem.detail).toBe(`${'x'.repeat(300)}...`)
        const html = await failure(apiFetch('/api/stock/warehouses'))
        expect(html).toBeInstanceOf(UnavailableError)
        expect(html.problem.detail).toBeNull()
        expect(errorMessage(html)).toBe('El servicio no ha podido completar la operación.')
        const broken = await failure(apiFetch('/api/stock/suppliers'))
        expect(broken.problem.detail).toBe('{roto')
    })

    it('la referencia es el traceId, si no el correlationId del cuerpo, si no la cabecera, si no el id enviado', async () => {
        useToken()
        const sent = record('get', '/api/stock/projects', () => new HttpResponse(null, {status: 404}))
        server.use(http.get('/api/stock/suppliers', () => new HttpResponse(null, {status: 404, headers: {'X-Correlation-Id': 'corr-header'}})))

        const fromHeader = await failure(apiFetch('/api/stock/suppliers'))
        const fromSent = await failure(apiFetch('/api/stock/projects'))

        expect(fromHeader).toBeInstanceOf(NotFoundError)
        expect(fromHeader.reference).toBe('corr-header')
        expect(fromSent.reference).toBe(sent[0].headers.get('x-correlation-id'))
    })

    it('un 429 trae lo rechazado en el cuerpo y cuando reintentar', async () => {
        useToken()
        server.use(http.post('/api/configuration/profiles/jobs/import', () => HttpResponse.json(
            {jobId: 'job-1', type: 'PROFILE_IMPORT', status: 'REJECTED'},
            {status: 429, headers: {'Retry-After': '30'}},
        )))

        const error = await failure(apiFetch('/api/configuration/profiles/jobs/import', {method: 'POST', json: {}}))

        expect(error).toBeInstanceOf(TooManyRequestsError)
        expect(error.body).toEqual({jobId: 'job-1', type: 'PROFILE_IMPORT', status: 'REJECTED'})
        expect(error.retryAfterSeconds).toBe(30)
    })

    it('sin respuesta es un fallo de red con el id que se mando, y una cancelacion no es un error de la API', async () => {
        useToken()
        server.use(
            http.get('/api/stock/materials', () => HttpResponse.error()),
            http.get('/api/stock/warehouses', async () => {
                await delay('infinite')
            }),
        )

        const network = await failure(apiFetch('/api/stock/materials'))
        expect(network).toBeInstanceOf(NetworkError)
        expect(network.reference).toMatch(UUID)

        const controller = new AbortController()
        const pending = apiFetch('/api/stock/warehouses', {signal: controller.signal})
        controller.abort()
        const aborted = await failure(pending)
        expect(aborted).not.toBeInstanceOf(ApiError)
        expect(aborted.name).toBe('AbortError')
    })
})

describe('ui/errors/messages.js: lo que se le dice a la persona', () => {
    const problem = (fields) => ({...emptyProblem(), ...fields})

    it('los dos 409 de mto-configuration se dicen distinto: una version vieja pide recargar y un valor repetido no', () => {
        expect(errorMessage(new ConflictError(409, {problem: problem({code: 'CON-001', detail: 'Intentelo de nuevo'})})))
            .toBe('Conflicto con otro cambio: recarga y vuelve a intentarlo.')
        expect(errorMessage(new ConflictError(409, {problem: problem({code: 'BUS-002'})})))
            .toBe('Ya existe otro registro con ese valor (un código que no se puede repetir), o la entrada está en uso.')
        // Sin dependents, el detalle de un valor repetido no se enseña: sigue el texto de siempre.
        expect(errorMessage(new ConflictError(409, {problem: problem({code: 'BUS-002', detail: "El valor del campo 'name' está repetido"})})))
            .toBe('Ya existe otro registro con ese valor (un código que no se puede repetir), o la entrada está en uso.')
    })

    it('un maestro del que cuelga algo (409 BUS-002 con dependents) se dice con el detalle del servicio, sin pedir recargar', () => {
        const dependents = [{type: 'profiles', count: 412}]
        expect(errorMessage(new ConflictError(409, {problem: problem({
            code: 'BUS-002', detail: 'No se puede borrar la vía: tiene 412 perfiles. Bórralos antes.', dependents,
        })}))).toBe('No se puede borrar la vía: tiene 412 perfiles. Bórralos antes.')
        expect(errorMessage(new ConflictError(409, {problem: problem({code: 'BUS-002', dependents})})))
            .toBe('No se puede borrar: tiene cosas colgando. Bórralas o muévelas antes.')
    })

    it('los 409 de estado de mantenimiento no piden recargar y llevan el detalle', () => {
        expect(errorMessage(new ConflictError(409, {problem: problem({code: 'TRN-001', detail: 'La orden ya está completada.'})})))
            .toBe('El estado actual no permite esta operación. La orden ya está completada.')
        expect(errorMessage(new ConflictError(409, {problem: problem({code: 'SHF-001'})}))).toBe('El turno no admite ese trabajo.')
        expect(errorMessage(new ConflictError(409, {problem: problem({code: 'MAT-001'})}))).toBe('La línea de material no admite esta operación.')
        expect(errorMessage(new ConflictError(409, {problem: problem({code: 'AST-001'})})))
            .toBe('El activo está desactivado, o ese dato lo manda mto-configuration.')
        expect(errorMessage(new ConflictError(409, {problem: problem({code: 'TEA-409', detail: 'x'})}))).toBe('Ya existe otro con ese código.')
        expect(errorMessage(new ConflictError(409, {problem: problem({detail: 'Otro'})})))
            .toBe('Conflicto con otro cambio: recarga y vuelve a intentarlo. Otro')
    })

    it('un 422 sin errores por campo es una regla de negocio; con ellos, los datos no valen', () => {
        expect(errorMessage(new ValidationError(422, {problem: problem({code: 'RES-001', detail: 'La reserva no está activa.'})})))
            .toBe('La operación no es posible. La reserva no está activa.')
        expect(errorMessage(new ValidationError(400, {
            problem: problem({errors: [{field: 'code', code: 'NotBlank', message: null}, {field: null, code: null, message: 'Algo más'}]}),
        }))).toBe('Datos no válidos: code NotBlank; Algo más')
        expect(errorMessage(new ValidationError(400, {problem: problem({code: 'SEARCH-400', detail: 'search y attribute no van juntos'})})))
            .toBe('La petición no es válida. search y attribute no van juntos')
        expect(errorMessage(new ValidationError(422, {problem: problem({code: 'INS-001'})})))
            .toBe('La inspección o su checklist no admiten esta operación.')
        expect(errorMessage(new ValidationError(422, {problem: problem({code: 'STK-422', detail: 'Material retirado'})})))
            .toBe('El almacén ha rechazado la operación. Material retirado')
    })

    it('un 502 no es transitorio y un 503 dice cuando reintentar; el STK-503 deja la linea como estaba', () => {
        expect(errorMessage(new UnavailableError(502, {problem: problem({code: 'KC-502', detail: 'No hay SMTP'})})))
            .toBe('El servicio no ha podido completar la operación. No hay SMTP')
        expect(errorMessage(new UnavailableError(503, {problem: problem({})}))).toBe('El servicio no está disponible ahora mismo. Inténtalo más tarde.')
        expect(errorMessage(new UnavailableError(503, {problem: problem({code: 'STK-503'})})))
            .toBe('El almacén no responde: la línea de material se queda como estaba. Inténtalo más tarde.')
    })

    it('mto-resources: una regla del organigrama o de la flota lleva el detalle, un valor repetido no pide recargar, y el OPS-429 dice cuándo reintentar', () => {
        expect(errorMessage(new ConflictError(409, {problem: problem({code: 'UNI-001', detail: 'Team EQ-NORTE would have 1 linemen'})})))
            .toBe('El organigrama no admite ese cambio. Team EQ-NORTE would have 1 linemen')
        expect(errorMessage(new ConflictError(409, {problem: problem({code: 'VEH-001', detail: 'A rail-only vehicle is never on the road'})})))
            .toBe('La flota no admite ese cambio. A rail-only vehicle is never on the road')
        for (const code of ['PER-409', 'UNI-409', 'VEH-409', 'VTY-409', 'PRK-409']) {
            expect(errorMessage(new ConflictError(409, {problem: problem({code, detail: 'Username equipo.jefe is already in use'})})))
                .toBe('Ya existe otro con ese valor (código, usuario, número de empleado, matrícula o número ferroviario). Username equipo.jefe is already in use')
        }
        expect(errorMessage(new TooManyRequestsError(429, {problem: problem({code: 'OPS-429'}), retryAfterSeconds: 3})))
            .toBe('Hay demasiadas operaciones en marcha. Inténtalo en 3 s.')
        expect(errorMessage(new TooManyRequestsError(429, {problem: problem({code: 'OPS-429'})})))
            .toBe('Hay demasiadas operaciones en marcha. Inténtalo más tarde.')
        // Lo que mantenimiento dice de lo que es de mto-resources: un equipo sincronizado, y una persona o un
        // vehículo que aún no ha llegado por evento.
        expect(errorMessage(new ConflictError(409, {problem: problem({code: 'TEA-001', detail: 'Team A is synchronized from mto-resources'})})))
            .toBe('Los equipos se crean y se cambian en Recursos > Organigrama. Team A is synchronized from mto-resources')
        // El usuario de una persona que Keycloak no conoce, o que es una cuenta de servicio.
        expect(errorMessage(new ValidationError(400, {problem: problem({code: 'PER-001', detail: 'No user equipo.jefe in the realm'})})))
            .toBe('Ese usuario no existe en Keycloak, o es una cuenta de servicio.')
        expect(errorMessage(new NotFoundError(404, {problem: problem({code: 'CRW-404', detail: 'Crew person not found'})})))
            .toBe('Esa persona aún no ha llegado a mantenimiento desde mto-resources: inténtalo en un momento.')
        expect(errorMessage(new NotFoundError(404, {problem: problem({code: 'FLT-404', detail: 'Fleet vehicle not found'})})))
            .toBe('Ese vehículo aún no ha llegado a mantenimiento desde mto-resources: inténtalo en un momento.')
        expect(errorMessage(new NotFoundError(404, {problem: problem({code: 'MSI-404', detail: 'Maintenance instrument not found'})})))
            .toBe('Ese instrumento aún no ha llegado a mantenimiento desde mto-resources: inténtalo en un momento.')
    })

    it('mto-resources: las cualificaciones, los documentos y los instrumentos dicen lo suyo, y un código repetido o una cualificación que ya tiene no piden recargar', () => {
        for (const code of ['QTY-409', 'INT-409']) {
            expect(errorMessage(new ConflictError(409, {problem: problem({code, detail: 'Code LIC-D already exists'})}))).toBe('Ya existe otro con ese código.')
        }
        expect(errorMessage(new ConflictError(409, {problem: problem({code: 'QUA-001', detail: 'PER-000003 already holds RAIL-DRIVER'})})))
            .toBe('La persona ya tiene esa cualificación (renovarla es cambiar su caducidad), o el tipo está retirado. PER-000003 already holds RAIL-DRIVER')
        expect(errorMessage(new ConflictError(409, {problem: problem({code: 'VDO-409', detail: 'DR-01 already has INSURANCE'})})))
            .toBe('El vehículo ya tiene un documento de ese tipo: renovarlo es cambiar su caducidad. DR-01 already has INSURANCE')
        expect(errorMessage(new NotFoundError(404, {problem: problem({code: 'QUA-404'})})))
            .toBe('Esa cualificación ya no existe: puede que otra persona la haya quitado.')
        expect(errorMessage(new NotFoundError(404, {problem: problem({code: 'VDO-404'})})))
            .toBe('Ese documento ya no existe: puede que otra persona lo haya quitado.')
        expect(errorMessage(new NotFoundError(404, {problem: problem({code: 'QTY-404'})}))).toBe('Ese tipo de cualificación no existe.')
        expect(errorMessage(new NotFoundError(404, {problem: problem({code: 'INT-404'})}))).toBe('Ese instrumento no existe.')
    })

    it('fase 5: las ausencias y el taller no piden recargar, el ámbito por EP dice el del servicio y Keycloak caído se reintenta', () => {
        expect(errorMessage(new ConflictError(409, {problem: problem({code: 'ABS-001', detail: 'Avi Levi is already absent from 2026-11-02 to 2026-11-13'})})))
            .toBe('La persona ya está ausente en esas fechas: cambia esa ausencia en vez de añadir otra. Avi Levi is already absent from 2026-11-02 to 2026-11-13')
        expect(errorMessage(new ConflictError(409, {problem: problem({code: 'REP-001', detail: 'Repair REP-000001 is PLANNED: it cannot become CLOSED'})})))
            .toBe('La reparación no admite ese cambio en su estado. Repair REP-000001 is PLANNED: it cannot become CLOSED')
        expect(errorMessage(new NotFoundError(404, {problem: problem({code: 'ABS-404'})})))
            .toBe('Esa ausencia ya no existe: puede que otra persona la haya quitado.')
        expect(errorMessage(new NotFoundError(404, {problem: problem({code: 'REP-404'})}))).toBe('Esa reparación no existe.')
        const outOfScope = new ForbiddenError(403, {problem: problem({code: 'SCP-403', detail: 'MO-000012 is in execution package 14, outside the scope of Eli Katz (PER-000010) (4, 5)'})})
        expect(errorMessage(outOfScope))
            .toBe('Queda fuera de tu ámbito. MO-000012 is in execution package 14, outside the scope of Eli Katz (PER-000010) (4, 5)')
        expect(errorMessage(new ForbiddenError(403, {problem: problem({code: 'AUTH-403'})}))).toBe('No tienes permiso para esta operación.')
        expect(errorMessage(new UnavailableError(503, {problem: problem({code: 'KCK-503', detail: 'Keycloak answered 500'})})))
            .toBe('No se puede leer Keycloak ahora mismo. Keycloak answered 500 Inténtalo más tarde.')
        expect(errorMessage(new UnavailableError(503, {problem: problem({code: 'KCK-503'}), retryAfterSeconds: 30})))
            .toBe('No se puede leer Keycloak ahora mismo. Inténtalo en 30 s.')
    })

    it('mto-users: un usuario repetido no pide recargar, una sesión o una credencial ajenas se dicen así y el KC-400 trae el texto de Keycloak', () => {
        expect(errorMessage(new ConflictError(409, {problem: problem({code: 'USR-409', detail: 'User exists with same username'})})))
            .toBe('Ya existe un usuario con ese nombre de usuario o ese email. User exists with same username')
        expect(errorMessage(new NotFoundError(404, {problem: problem({code: 'SES-404', detail: 'Session s-9 not found'})})))
            .toBe('Esa sesión ya no existe o no es de este usuario.')
        expect(errorMessage(new NotFoundError(404, {problem: problem({code: 'CRED-404'})})))
            .toBe('Esa credencial ya no existe o no es de este usuario.')
        expect(errorMessage(new ValidationError(400, {problem: problem({code: 'KC-400', detail: 'invalidPasswordMinLengthMessage'})})))
            .toBe('Keycloak ha rechazado la petición. invalidPasswordMinLengthMessage')
        expect(errorMessage(new ValidationError(400, {problem: problem({code: 'KC-400', errors: [{field: 'email', code: null, message: 'no vale'}]})})))
            .toBe('Datos no válidos: email no vale')
    })

    it('mto-users: una cuenta de servicio y uno mismo no son «no tienes permiso», y llevan el detalle del servicio', () => {
        const serviceAccount = new ForbiddenError(403, {problem: problem({
            code: 'USR-SVC-403', detail: 'User service-account-mto-stock-svc is the service account of a client: it is read-only through this API',
        })})
        expect(errorMessage(serviceAccount)).toBe('Una cuenta de servicio no se modifica desde aquí. '
            + 'User service-account-mto-stock-svc is the service account of a client: it is read-only through this API')
        expect(errorMessage(new ForbiddenError(403, {problem: problem({code: 'USR-SVC-403'})})))
            .toBe('Una cuenta de servicio no se modifica desde aquí.')
        const self = new ForbiddenError(403, {problem: problem({
            code: 'USR-SELF-403', detail: 'You cannot change your own roles: it has to be done by another administrator',
        })})
        expect(errorMessage(self)).toBe('Nadie cambia sus propios permisos ni se saca a sí mismo: tiene que hacerlo otra persona. '
            + 'You cannot change your own roles: it has to be done by another administrator')
    })

    it('mto-stock: un código repetido de un catálogo no pide recargar, y la falta de stock lleva su detalle', () => {
        for (const code of ['MAT-409', 'WH-409', 'SUP-409', 'PRJ-409', 'ASM-409']) {
            expect(errorMessage(new ConflictError(409, {problem: problem({code, detail: 'Code already exists: X-1'})})))
                .toBe('Ya existe otro con ese código.')
        }
        expect(errorMessage(new ConflictError(409, {problem: problem({code: 'STK-001', detail: 'requested 5, available 2'})})))
            .toBe('No hay stock disponible suficiente. requested 5, available 2')
        expect(errorMessage(new ValidationError(422, {problem: problem({code: 'PRJ-001', detail: 'Project is synchronized'})})))
            .toBe('La operación no es posible. Project is synchronized')
    })

    it('el resto de casos', () => {
        expect(errorMessage(new NotFoundError(404, {problem: problem({detail: 'Orden o1'})}))).toBe('No se ha encontrado lo que se pedía. Orden o1')
        expect(errorMessage(new SessionExpiredError(401))).toBe('La sesión ha caducado. Hay que volver a entrar.')
        expect(errorMessage(new TokenRejectedError(401))).toContain('audiencia')
        expect(errorMessage(new NetworkError(0))).toContain('No se ha podido contactar con el servidor')
        expect(errorMessage(new UnansweredError(0))).toBe(OUTCOME_UNKNOWN)
        expect(errorMessage(new ApiError(500, {problem: problem({detail: 'NPE'})}))).toBe('Error inesperado (500). NPE')
        expect(errorMessage(new TooManyRequestsError(429))).toBe('Error inesperado (429).')
        expect(errorMessage(new Error('otra cosa'))).toBe('Error inesperado.')
    })

    it('la administración de notificaciones: cada código dice lo que pasó, antes del mensaje genérico de su estado y sin pedir recargar', () => {
        expect(errorMessage(new NotFoundError(404, {problem: problem({code: 'DLV-404', detail: 'Delivery d-1 was not found'})}))).toBe('Esa entrega ya no existe.')
        expect(errorMessage(new ConflictError(409, {problem: problem({code: 'DLV-409', detail: 'Delivery d-1 is SENT'})})))
            .toBe('La entrega ya no admite el reintento: solo se reintenta una fallida o una omitida.')
        expect(errorMessage(new NotFoundError(404, {problem: problem({code: 'SRC-404', detail: 'Source nope is not configured'})})))
            .toBe('Esa fuente no existe en mto-notification.')
        expect(errorMessage(new ConflictError(409, {problem: problem({code: 'SRC-409', detail: 'Queue q.dlq does not exist'})})))
            .toBe('RabbitMQ está apagado en este despliegue, o esa cola de mensajes muertos no existe en el broker. Queue q.dlq does not exist')
        expect(errorMessage(new UnavailableError(503, {problem: problem({code: 'SRC-503', detail: 'Broker unavailable'})})))
            .toBe('RabbitMQ no responde ahora: la cola se queda como estaba. Inténtalo más tarde.')
        expect(errorMessage(new ValidationError(422, {problem: problem({code: 'NTF-422', detail: 'Unknown audience kind TEAM'})})))
            .toBe('El aviso nombra una audiencia o un canal que el servicio no conoce. Unknown audience kind TEAM')
    })
})

describe('ui/errors/serverValidation.js: los errores del servicio campo a campo', () => {
    function fakeForm(values) {
        return {
            values,
            errors: null,
            getValues() {
                return this.values
            },
            setErrors(errors) {
                this.errors = errors
            },
        }
    }

    it('cada error va a su campo, tambien dentro de una lista, y lo que no tiene campo se devuelve', () => {
        const form = fakeForm({code: '', description: 'x', lines: [{quantity: 0}]})
        const error = new ValidationError(400, {
            problem: {
                ...emptyProblem(),
                errors: [
                    {field: 'code', code: 'NotBlank', message: 'es obligatorio'},
                    {field: 'lines[0].quantity', code: 'Positive', message: null},
                    {field: 'versionNumber', code: null, message: 'no coincide'},
                ],
            },
        })

        expect(applyServerErrors(form, error)).toEqual(['versionNumber: no coincide'])
        expect(form.errors).toEqual({code: 'es obligatorio', 'lines.0.quantity': 'Positive'})
        expect(toFormPath('a[2].b[10]')).toBe('a.2.b.10')
    })

    it('la ruta de mto-configuration: el campo directo, el elemento de una lista en su lista, el hijo a su tabla y el resto con su ruta', () => {
        const form = fakeForm({poleType: '5', sectionings: ['1', '2'], anchorages: [], parkings: [{kp: '1'}]})
        const cantilevers = []
        const switches = [{index: 0, field: 'kp', message: 'de un intento anterior'}]
        const error = new ValidationError(400, {
            problem: {
                ...emptyProblem(),
                code: 'VAL-000',
                errors: [
                    {field: 'poleType', code: 'BUS-001', message: 'no existe'},
                    {field: 'sectionings[1]', code: 'BUS-001', message: 'el segundo no existe'},
                    {field: 'sectionings[0]', code: 'BUS-001', message: 'el primero tampoco'},
                    {field: 'anchorages[3]', code: 'BUS-001', message: 'ni ese anclaje'},
                    {field: 'parkings[0]', code: 'X', message: 'la fila entera'},
                    {field: 'cantilevers[1].cantileverType', code: 'BUS-001', message: 'tipo desconocido'},
                    {field: 'cantilevers[0].steadyArm.steadyArmType', code: 'BUS-001', message: 'brazo desconocido'},
                    {field: 'cantilevers', code: 'VAL-005', message: 'como mucho tres'},
                    {field: 'disconnectors[0].connectedTrackId', code: 'BUS-001', message: 'es la de su poste'},
                    {field: '[1].poleType', code: 'BUS-001', message: 'no existe en el lote'},
                ],
            },
        })

        const unattributed = applyServerErrors(form, error, {
            children: {
                cantilevers: (errors) => cantilevers.push(...errors),
                switches: (errors) => switches.splice(0, switches.length, ...errors),
            },
        })

        expect(form.errors).toEqual({
            poleType: 'no existe',
            sectionings: 'el segundo no existe. el primero tampoco',
            anchorages: 'ni ese anclaje',
            // La fila de una lista de objetos sigue siendo una ruta del formulario, como antes.
            'parkings.0': 'la fila entera',
        })
        expect(cantilevers).toEqual([
            {index: 1, field: 'cantileverType', message: 'tipo desconocido'},
            {index: 0, field: 'steadyArm.steadyArmType', message: 'brazo desconocido'},
            {index: null, field: '', message: 'como mucho tres'},
        ])
        expect(cantilevers.map(childErrorText)).toEqual([
            'Fila 2 · cantileverType: tipo desconocido', 'Fila 1 · steadyArm.steadyArmType: brazo desconocido', 'como mucho tres'])
        // Una colección sin errores recibe la lista vacía: lo de un intento anterior no se queda pintado.
        expect(switches).toEqual([])
        expect(unattributed).toEqual(['disconnectors[0].connectedTrackId: es la de su poste', '[1].poleType: no existe en el lote'])
        // Sin tabla de hijos que lo reciba (cualquier otro formulario), el error de un hijo se devuelve con su ruta.
        expect(applyServerErrors(fakeForm({poleType: '5'}), error)).toContain('cantilevers[1].cantileverType: tipo desconocido')
        // Y fuera de un formulario (el alta múltiple de un catálogo), el aviso dice cada error con su ruta.
        expect(errorMessage(new ValidationError(400, {
            problem: {...emptyProblem(), code: 'VAL-000', errors: [{field: '[1].code', code: 'VAL-001', message: 'El campo es obligatorio'}]},
        }))).toBe('Datos no válidos: [1].code El campo es obligatorio')
    })

    it('un error sin campos se dice entero y no toca el formulario', () => {
        const form = fakeForm({code: 'P1'})
        const error = new ConflictError(409, {problem: {...emptyProblem(), code: 'CON-001'}})

        expect(applyServerErrors(form, error)).toEqual(['Conflicto con otro cambio: recarga y vuelve a intentarlo.'])
        expect(form.errors).toBeNull()
    })

    it('un campo del servicio que en el formulario se llama de otra forma cae en el suyo por su alias', () => {
        const form = fakeForm({warehouseId: null, targetWarehouseId: null, quantity: '3'})
        const error = new ValidationError(400, {
            problem: {
                ...emptyProblem(),
                errors: [
                    {field: 'sourceWarehouseId', code: 'NotNull', message: 'must not be null'},
                    {field: 'differentWarehouses', code: 'AssertTrue', message: 'source and target warehouses must be different'},
                    {field: 'quantity', code: 'Positive', message: 'must be greater than 0'},
                ],
            },
        })

        expect(applyServerErrors(form, error, {aliases: {sourceWarehouseId: 'warehouseId', differentWarehouses: 'targetWarehouseId'}}))
            .toEqual([])
        expect(form.errors).toEqual({
            warehouseId: 'must not be null',
            targetWarehouseId: 'source and target warehouses must be different',
            quantity: 'must be greater than 0',
        })
        expect(applyServerErrors(fakeForm({warehouseId: null}), error)).toEqual([
            'sourceWarehouseId: must not be null',
            'differentWarehouses: source and target warehouses must be different',
            'quantity: must be greater than 0',
        ])
    })
})

describe('paging.js: las tres formas de paginar', () => {
    it('la pagina con forma DTO, tolerando first y last', () => {
        expect(toPage({content: [{id: 1}], page: {number: 2, size: 50, totalElements: 101, totalPages: 3, first: false, last: true}}))
            .toEqual({content: [{id: 1}], number: 2, size: 50, totalElements: 101, totalPages: 3})
        expect(toPage(null)).toEqual({content: [], number: 0, size: 0, totalElements: 0, totalPages: 0})
    })

    it('la de mto-users, con first, max y total; la pantalla cuenta páginas desde 1 y el servicio pide desde qué fila', () => {
        expect(toUsersPage({content: [{id: 'u'}], first: 200, max: 200, total: 201}))
            .toEqual({content: [{id: 'u'}], first: 200, max: 200, total: 201})
        expect(toOffsetParams({page: 1, size: 50})).toEqual({first: 0, max: 50})
        expect(toOffsetParams({page: 3, size: 50})).toEqual({first: 100, max: 50})
        expect(toOffsetParams({page: 0, size: 20})).toEqual({first: 0, max: 20})
        expect(toOffsetParams({page: 2, size: USERS_MAX_PAGE})).toEqual({first: 200, max: 200})
        expect(() => toOffsetParams({page: 1, size: 201})).toThrow(/200/)
        expect(() => toOffsetParams({page: 1})).toThrow(/200/)
    })

    it('una lista sin total solo tiene siguiente si llego llena; la pantalla cuenta desde 1 y el servicio desde 0', () => {
        expect(hasNextOffsetPage(new Array(50).fill(0), 50)).toBe(true)
        expect(hasNextOffsetPage(new Array(49).fill(0), 50)).toBe(false)
        expect(toPageParams({page: 1, size: 50})).toEqual({page: 0, size: 50})
        expect(toPageParams({page: 3, size: 20})).toEqual({page: 2, size: 20})
        expect(sortParam({field: 'code', direction: 'desc'})).toBe('code,desc')
        expect(sortParam({field: 'code'})).toBe('code,asc')
        expect(sortParam(null)).toBeUndefined()
    })

    it('una lista de mto-stock lleva siempre su orden: el de la columna o el de la pantalla, y el id para desempatar', () => {
        expect(sortWithTieBreak(null, 'code,asc')).toEqual(['code,asc', 'id,asc'])
        expect(sortWithTieBreak({field: 'name', direction: 'desc'}, 'code,asc')).toEqual(['name,desc', 'id,asc'])
        expect(sortWithTieBreak({field: 'quantity'}, 'occurredAt,desc')).toEqual(['quantity,asc', 'id,asc'])
    })
})

describe('enums.js: los enumerados toleran lo desconocido', () => {
    const ReservationStatus = defineEnum({ACTIVE: 'Activa', RELEASED: 'Liberada', CONSUMED: 'Consumida', CANCELLED: 'Cancelada'})

    it('un valor nuevo del servicio se lee como desconocido, no se ofrece y no se confunde con uno conocido', () => {
        expect(ReservationStatus.parse('ACTIVE')).toBe('ACTIVE')
        expect(ReservationStatus.parse('ON_HOLD')).toBe(UNKNOWN)
        expect(ReservationStatus.label('ON_HOLD')).toBe('Desconocido')
        expect(ReservationStatus.label('RELEASED')).toBe('Liberada')
        expect(ReservationStatus.parse(null)).toBeNull()
        expect(ReservationStatus.label(undefined)).toBe('')
        expect(ReservationStatus.isKnown('ON_HOLD')).toBe(false)
        expect(ReservationStatus.selectable().map((option) => option.value)).toEqual(['ACTIVE', 'RELEASED', 'CONSUMED', 'CANCELLED'])
    })
})

describe('mergePatch.js: una modificacion de mantenimiento', () => {
    const original = {title: 'Revisión', description: 'Antes', plannedDate: '2026-10-01', estimatedHours: '12.100', teamId: 't1', version: 3}

    it('lo cambiado viaja con su valor, lo vaciado a null, lo igual no viaja y la version siempre', () => {
        const patch = buildMergePatch(original, {
            title: '  Revisión  ',
            description: 'Después',
            plannedDate: '',
            estimatedHours: 12.1,
            teamId: 't1',
        }, {fields: ['title', 'description', 'plannedDate', 'estimatedHours', 'teamId'], numberFields: ['estimatedHours'], version: 3})

        expect(patch).toEqual({description: 'Después', plannedDate: null, version: 3})
    })

    it('los números se comparan cifra a cifra, no en coma flotante: 19 cifras que solo cambian en la última son un cambio', () => {
        const options = {fields: ['quantity'], numberFields: ['quantity'], version: 3}
        const read = {quantity: '1234567890123.123456'}

        expect(buildMergePatch(read, {quantity: '1234567890123.123457'}, options)).toEqual({quantity: '1234567890123.123457', version: 3})
        expect(buildMergePatch(read, {quantity: '+1234567890123.1234560'}, options)).toBeNull()
        expect(buildMergePatch({quantity: 12.5}, {quantity: '012.50'}, options)).toBeNull()
        expect(buildMergePatch({quantity: 0}, {quantity: '-0.0'}, options)).toBeNull()
    })

    it('sin cambios no hay nada que mandar, y con cambios la version es obligatoria', () => {
        expect(buildMergePatch(original, {...original}, {fields: ['title', 'description'], version: 3})).toBeNull()
        expect(() => buildMergePatch(original, {title: 'Otro'}, {fields: ['title']})).toThrow(/version/)
        expect(() => buildMergePatch(original, {}, {fields: []})).toThrow(/campos/)
    })
})

describe('dates.js: las fechas en los parametros', () => {
    it('LocalDate, YearMonth e Instant viajan como texto ISO', () => {
        expect(toLocalDateParam('2026-10-01')).toBe('2026-10-01')
        expect(toLocalDateParam(new Date(2026, 9, 1, 23, 30))).toBe('2026-10-01')
        expect(toLocalDateParam('')).toBeUndefined()
        expect(() => toLocalDateParam('01/10/2026')).toThrow()
        expect(toYearMonthParam('2026-10')).toBe('2026-10')
        expect(toYearMonthParam('2026-10-15')).toBe('2026-10')
        expect(toInstantParam(new Date(Date.UTC(2026, 9, 1, 8)))).toBe('2026-10-01T08:00:00.000Z')
    })

    it('un filtro por dias cubre los dos extremos enteros', () => {
        const from = new Date(startOfDayInstant('2026-10-01'))
        const to = new Date(endOfDayInstant('2026-10-01'))
        expect(from.getHours()).toBe(0)
        expect(from.getDate()).toBe(1)
        expect(to.getDate()).toBe(1)
        expect(to.getHours()).toBe(23)
        expect(to.getMilliseconds()).toBe(999)
    })

    it('un campo de fecha y hora son el día y la hora: enteros viajan, vacíos son «ahora» y a medias dicen qué falta', () => {
        expect(joinDateTime('2026-12-23', '08:30')).toBe('2026-12-23 08:30:00')
        expect(joinDateTime('2026-12-23', '08:30:00')).toBe('2026-12-23 08:30:00')
        expect([joinDateTime(null, ''), joinDateTime('2026-12-23', ''), joinDateTime(null, '08:30')]).toEqual([null, '2026-12-23', '08:30'])
        expect(splitDateTime('2026-12-23 08:30:15')).toEqual({date: '2026-12-23', time: '08:30'})
        expect([splitDateTime(null), splitDateTime('2026-12-23'), splitDateTime('08:30')]).toEqual([
            {date: null, time: ''}, {date: '2026-12-23', time: ''}, {date: null, time: '08:30'}])
        expect([incompleteDateTime('2026-12-23'), incompleteDateTime('08:30'), incompleteDateTime('2026-12-23 08:30:00'),
            incompleteDateTime(null)]).toEqual(['Falta la hora', 'Falta el día', null, null])
        expect(localDateTimeToInstant(joinDateTime('2026-12-23', '08:30'))).toBe(new Date(2026, 11, 23, 8, 30).toISOString())
    })

    it('una fecha y hora escritas viajan como el Instant de la zona del navegador; vacías no viajan y el servicio pone ahora', () => {
        expect(parseTypedDateTime('01/02/2026 08:30')).toBe('2026-02-01 08:30:00')
        expect(parseTypedDateTime('1/2/2026 8:05')).toBe('2026-02-01 08:05:00')
        expect([parseTypedDateTime('31/02/2026 08:30'), parseTypedDateTime('01/02/2026 24:00'), parseTypedDateTime('01/02/2026 08:60'),
            parseTypedDateTime('01/02/2026'), parseTypedDateTime('')]).toEqual([null, null, null, null, null])
        expect([parseTypedDate('29/02/2028'), parseTypedDate('29/02/2026')]).toEqual(['2028-02-29', null])
        expect(localDateTimeToInstant('2026-02-01 08:30:00')).toBe(new Date(2026, 1, 1, 8, 30).toISOString())
        expect(localDateTimeToInstant('2026-02-01T08:30')).toBe(new Date(2026, 1, 1, 8, 30).toISOString())
        expect([localDateTimeToInstant(''), localDateTimeToInstant(null), localDateTimeToInstant(undefined)])
            .toEqual([undefined, undefined, undefined])
        expect(() => localDateTimeToInstant('2026-02-30 08:30:00')).toThrow(/no válidas/)
        expect(() => localDateTimeToInstant('01/02/2026 08:30')).toThrow(/no válidas/)
    })
})

describe('download.js: los ficheros se piden con el token y se guardan desde un Blob', () => {
    afterEach(() => {
        delete URL.createObjectURL
        delete URL.revokeObjectURL
    })

    it('el nombre sale de Content-Disposition: filename* gana a filename, y nunca trae una ruta', () => {
        expect(fileNameFromDisposition('attachment; filename="avance.xlsx"')).toBe('avance.xlsx')
        expect(fileNameFromDisposition("attachment; filename=\"parte.pdf\"; filename*=UTF-8''parte-turno%20%C3%B1.pdf")).toBe('parte-turno ñ.pdf')
        expect(fileNameFromDisposition('attachment; filename=mensual-2026-10.pdf')).toBe('mensual-2026-10.pdf')
        expect(fileNameFromDisposition('attachment; filename="../../etc/passwd"')).toBe('passwd')
        expect(fileNameFromDisposition(null)).toBeNull()
    })

    it('se descarga con el nombre del servicio, o con el de reserva si no lo trae', async () => {
        useToken('token-download')
        const requests = record('get', '/api/maintenance/reports/progress', (request) => new HttpResponse('xlsx', {
            headers: new URL(request.url).searchParams.get('format') === 'xlsx'
                ? {'Content-Type': 'application/octet-stream', 'Content-Disposition': 'attachment; filename="avance.xlsx"'}
                : {'Content-Type': 'application/pdf'},
        }))
        Object.defineProperty(URL, 'createObjectURL', {value: vi.fn(() => 'blob:mto/1'), configurable: true})
        Object.defineProperty(URL, 'revokeObjectURL', {value: vi.fn(), configurable: true})
        const clicks = []
        vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function click() {
            clicks.push({download: this.download, href: this.href})
        })

        await expect(downloadFile('/api/maintenance/reports/progress', {query: {format: 'xlsx'}})).resolves.toBe('avance.xlsx')
        await expect(downloadFile('/api/maintenance/reports/progress', {query: {format: 'pdf'}, fallbackName: 'avance.pdf'})).resolves.toBe('avance.pdf')

        expect(requests[0].headers.get('authorization')).toBe('Bearer token-download')
        expect(clicks).toEqual([{download: 'avance.xlsx', href: 'blob:mto/1'}, {download: 'avance.pdf', href: 'blob:mto/1'}])
    })
})

describe('format.js: cifras y fechas', () => {
    it('cantidades y KP sin ceros de mas y con punto', () => {
        expect(formatQuantity('12.500')).toBe('12.5')
        expect(formatQuantity('10.000')).toBe('10')
        expect(formatQuantity('100')).toBe('100')
        expect(formatQuantity(10)).toBe('10')
        expect(formatQuantity(0.0000001)).toBe('0.0000001')
        expect(formatQuantity('-0.000')).toBe('0')
        expect(formatQuantity(null)).toBe('')
    })

    it('fechas como DD/MM/YYYY, un LocalDate sin pasar por ninguna zona, y porcentajes desde una fraccion', () => {
        expect(formatDate('2026-10-01')).toBe('01/10/2026')
        expect(formatDateTime(new Date(2026, 9, 1, 8, 5))).toBe('01/10/2026 08:05')
        expect(formatDayTime(new Date(2026, 7, 27, 9, 2, 3))).toBe('27/08 09:02:03')
        expect(formatDayTime(null)).toBe('')
        expect(formatDateTime('no es una fecha')).toBe('')
        expect(formatPercent('0.4500')).toBe('45 %')
        expect(formatPercent(0.4567)).toBe('45.67 %')
        expect(formatPercent(0.07)).toBe('7 %')
        expect(formatPercent(null)).toBe('')
    })
})

describe('services.js y probes.js: los servicios del dominio en un solo sitio', () => {
    it('las nueve audiencias que un token tiene que llevar: las siete APIs con pantallas, mto-field y el gateway', () => {
        expect(EXPECTED_AUDIENCES).toEqual(['mto-configuration-api', 'mto-users-api', 'mto-stock-api', 'mto-maintenance-api',
            'mto-notification-api', 'mto-resources-api', 'mto-production-api', 'mto-field-api', 'mto-gateway-api'])
        expect(SERVICE_PROBES.map((probe) => probe.service)).toEqual(SERVICES.map((service) => service.name))
        for (const probe of SERVICE_PROBES) {
            expect(SERVICES.find((service) => service.name === probe.service).roles).toContain(probe.permission)
        }
    })

    it('el prefijo de cada servicio sale de aqui, y uno que no existe no se inventa', () => {
        expect(prefixOf('mto-configuration')).toBe('/api/configuration')
        expect(SERVICES.map((service) => prefixOf(service.name))).toEqual(SERVICES.map((service) => service.prefix))
        expect(prefixOf('mto-resources')).toBe('/api/resources')
        // mto-field es gRPC: el token lleva su audiencia, pero aqui no tiene prefijo ni pantallas.
        expect(() => prefixOf('mto-field')).toThrow('Servicio desconocido: mto-field')
    })

    it('una sonda es una lectura a traves del gateway', async () => {
        useToken()
        const requests = record('get', '/api/users', () => HttpResponse.json({content: [], first: 0, max: 1, total: 0}))

        await expect(runProbe(SERVICE_PROBES.find((probe) => probe.service === 'mto-users'))).resolves.toBe(true)

        expect(requests[0].url.searchParams.get('max')).toBe('1')
    })
})

describe('queryClient.js: un fallo se avisa en un solo sitio', () => {
    it('avisa de lo que falla salvo que la consulta o la mutacion lo trate ella misma', async () => {
        const notify = vi.fn()
        const client = createQueryClient({notify})
        const fail = () => Promise.reject(new ConflictError(409))

        await client.fetchQuery({queryKey: ['a'], queryFn: fail, retry: false}).catch(() => {})
        await client.fetchQuery({queryKey: ['b'], queryFn: fail, retry: false, meta: {notifyError: false}}).catch(() => {})
        await new MutationObserver(client, {mutationFn: fail}).mutate().catch(() => {})
        await new MutationObserver(client, {mutationFn: fail, meta: {notifyError: false}}).mutate().catch(() => {})

        expect(notify).toHaveBeenCalledTimes(2)
    })

    it('un 404 de una consulta con notFoundMessage se dice con ese texto, una vez; cualquier otro fallo, con el suyo', async () => {
        const notify = vi.fn()
        const client = createQueryClient({notify})
        const missing = new NotFoundError(404, {problem: {...emptyProblem(), code: 'USR-404'}})
        const unavailable = new UnavailableError(503)
        const meta = {notFoundMessage: 'No existe el usuario u-9'}

        await client.fetchQuery({queryKey: ['u', 'u-9'], queryFn: () => Promise.reject(missing), retry: false, meta}).catch(() => {})
        await client.fetchQuery({queryKey: ['u', 'u-8'], queryFn: () => Promise.reject(unavailable), retry: false, meta}).catch(() => {})

        expect(notify.mock.calls).toEqual([[missing, {message: 'No existe el usuario u-9'}], [unavailable]])
    })

    it('un 404 de una consulta con silentNotFound es una respuesta, no un fallo; cualquier otro fallo se avisa igual', async () => {
        const notify = vi.fn()
        const client = createQueryClient({notify})
        const none = new NotFoundError(404, {problem: {...emptyProblem(), code: 'RES-404'}})
        const forbidden = new ForbiddenError(403)
        const meta = {silentNotFound: true}

        await client.fetchQuery({queryKey: ['revisions', 'r-1'], queryFn: () => Promise.reject(none), retry: false, meta}).catch(() => {})
        await client.fetchQuery({queryKey: ['revisions', 'r-2'], queryFn: () => Promise.reject(forbidden), retry: false, meta}).catch(() => {})
        await client.fetchQuery({queryKey: ['revisions', 'r-3'], queryFn: () => Promise.reject(none), retry: false}).catch(() => {})

        expect(notify.mock.calls).toEqual([[forbidden], [none]])
    })

    it('solo se reintenta lo que no llego a ningun sitio, y una vez', () => {
        const retry = createQueryClient({notify: () => {}}).getDefaultOptions().queries.retry
        expect(retry(0, new NetworkError(0))).toBe(true)
        expect(retry(1, new NetworkError(0))).toBe(false)
        expect(retry(0, new UnavailableError(503))).toBe(false)
        // Un plazo vencido si salio: se avisa a la primera, sin otros 20 s de espera.
        expect(retry(0, new UnansweredError(0))).toBe(false)
    })
})

describe('configuration/lovs.js: los catalogos de mto-configuration', () => {
    const json = (request) => JSON.parse(request.body)

    it('los seis endpoints por recurso, con su verbo y su cuerpo JSON; borrar es un 204 sin cuerpo', async () => {
        useToken()
        const lists = record('get', '/api/configuration/pole-types', () => HttpResponse.json([{id: 1, code: 'PT1'}]))
        const creates = record('post', '/api/configuration/pole-types', () => HttpResponse.json({id: 2}, {status: 201}))
        const updates = record('put', '/api/configuration/pole-types/2', () => HttpResponse.json({id: 2, versionNumber: 4}))
        const deletes = record('delete', '/api/configuration/pole-types/2', () => new HttpResponse(null, {status: 204}))
        const bulkCreates = record('post', '/api/configuration/pole-types/bulk', () => HttpResponse.json([{id: 3}], {status: 201}))
        const bulkUpdates = record('put', '/api/configuration/pole-types/bulk', () => HttpResponse.json([{id: 2}]))

        await expect(listLovs('pole-types')).resolves.toEqual([{id: 1, code: 'PT1'}])
        await expect(createLov('pole-types', {code: 'PT2', description: 'Dos', enabled: true})).resolves.toEqual({id: 2})
        await expect(updateLov('pole-types', {id: 2, code: 'PT2', versionNumber: 3})).resolves.toEqual({id: 2, versionNumber: 4})
        await expect(deleteLov('pole-types', 2)).resolves.toBeNull()
        await expect(bulkCreateLovs('pole-types', [{code: 'PT3', description: 'Tres', enabled: true}])).resolves.toEqual([{id: 3}])
        await expect(bulkUpdateLovs('pole-types', [{id: 2, enabled: false, versionNumber: 4}])).resolves.toEqual([{id: 2}])

        expect(lists).toHaveLength(1)
        expect(json(creates[0])).toEqual({code: 'PT2', description: 'Dos', enabled: true})
        expect(creates[0].headers.get('content-type')).toBe('application/json')
        expect(json(updates[0])).toEqual({id: 2, code: 'PT2', versionNumber: 3})
        expect(deletes[0].body).toBe('')
        expect(json(bulkCreates[0])).toEqual([{code: 'PT3', description: 'Tres', enabled: true}])
        expect(json(bulkUpdates[0])).toEqual([{id: 2, enabled: false, versionNumber: 4}])
        for (const request of [...lists, ...creates, ...updates, ...deletes, ...bulkCreates, ...bulkUpdates]) {
            expect(request.headers.get('authorization')).toBe('Bearer token-1')
        }
    })

    it('el alta lleva solo lo escrito; una modificacion, la fila leida entera con su version y lo que no se ensena', () => {
        const poleTypes = findLovResource('pole-types')
        const read = {
            id: 42, code: 'PT9', description: 'Nueve', type: null, enabled: true, versionNumber: 3,
            versionDate: '2026-09-30T08:15:00', versionUser: 'ana', drawingNumber: 77, keyAddedTomorrow: {a: 1},
        }

        expect(newLovEntry(poleTypes, {code: 'PT9', description: 'Nueve', enabled: true}))
            .toEqual({code: 'PT9', description: 'Nueve', enabled: true})
        expect(changedLovEntry(poleTypes, read, {code: 'PT9', description: 'Nueve (baja)', enabled: false}))
            .toEqual({...read, description: 'Nueve (baja)', enabled: false})
        expect(lovEntryWithEnabled(read, false)).toEqual({...read, enabled: false})
    })

    it('en los tres catalogos con tipo, el tipo viaja como referencia por su id, y sin elegir otro vuelve el leido', () => {
        expect(LOV_RESOURCES.filter((resource) => resource.parent)
            .map(({path, parent}) => [path, parent.field, parent.path])).toEqual([
            ['anchorage-foundations', 'anchorageFoundationType', 'anchorage-foundation-types'],
            ['foundations', 'foundationType', 'foundation-types'],
            ['portals', 'portalType', 'portal-types'],
        ])
        for (const resource of LOV_RESOURCES.filter((entry) => entry.parent)) {
            expect(findLovResource(resource.parent.path), resource.path).not.toBeNull()
        }

        const foundations = findLovResource('foundations')
        const read = {id: 12, code: 'Z', description: 'Zapata', enabled: true, versionNumber: 3, drawingNumber: 1234,
            foundationType: {id: 4, code: 'FT1', versionNumber: 1}}
        const values = {code: 'Z', description: 'Zapata', enabled: true}

        expect(newLovEntry(foundations, {...values, parentId: '5'})).toEqual({...values, foundationType: {id: 5}})
        expect(changedLovEntry(foundations, read, {...values, parentId: '5'})).toEqual({...read, foundationType: {id: 5}})
        expect(changedLovEntry(foundations, read, values)).toEqual(read)
    })

    it('los dos 409 se distinguen por su codigo: una version vieja (CON-001) y un valor repetido o en uso (BUS-002)', async () => {
        useToken()
        const conflict = (code) => () => HttpResponse.json({title: 'Conflicto', status: 409, code, traceId: `t-${code}`},
            {status: 409, headers: {'Content-Type': 'application/problem+json'}})
        server.use(
            http.put('/api/configuration/pole-types/42', conflict('CON-001')),
            http.delete('/api/configuration/pole-types/42', conflict('BUS-002')),
        )

        const stale = await failure(updateLov('pole-types', {id: 42, code: 'PT9', versionNumber: 2}))
        const inUse = await failure(deleteLov('pole-types', 42))

        expect(stale).toBeInstanceOf(ConflictError)
        expect([stale.code, stale.reference]).toEqual(['CON-001', 't-CON-001'])
        expect([inUse.code, inUse.reference]).toEqual(['BUS-002', 't-BUS-002'])
        expect(errorMessage(stale)).toBe('Conflicto con otro cambio: recarga y vuelve a intentarlo.')
        expect(errorMessage(inUse)).not.toContain('recarga')
    })
})

describe('configuration/masters.js: los maestros de infraestructura', () => {
    const json = (request) => JSON.parse(request.body)
    const page = (content, number, size, totalElements) =>
        ({content, page: {number, size, totalElements, totalPages: Math.ceil(totalElements / size)}})

    it('la lista es un POST /filter con la pagina del servicio (desde 0), el tamano, el orden y el cuerpo limpio', async () => {
        useToken()
        const filters = record('post', '/api/configuration/stations/filter', (request, count) => HttpResponse.json(count === 1
            ? page([{id: 4, name: 'ATOCHA', executionPackageId: 100, tracks: null, versionNumber: 3, brandNewField: 'x'}], 1, 20, 21)
            : page([], 0, 50, 0)))

        const second = await filterMasters('stations', {
            page: 2, size: 20, sort: {field: 'name', direction: 'asc'},
            filter: {searchText: ' ato ', enabled: null, name: '  ', onLoad: false, trackId: 3},
        })
        const plain = await filterMasters('stations')

        expect(filters[0].url.search).toBe('?page=1&size=20&sort=name%2Casc')
        expect(json(filters[0])).toEqual({searchText: 'ato', onLoad: false, trackId: 3})
        expect(second).toMatchObject({number: 1, size: 20, totalElements: 21, totalPages: 2})
        expect(second.content[0]).toEqual({id: 4, name: 'ATOCHA', executionPackageId: 100, tracks: null, versionNumber: 3,
            brandNewField: 'x'})
        expect(filters[1].url.search).toBe('?page=0&size=50')
        expect(json(filters[1])).toEqual({})
        expect(plain.totalElements).toBe(0)
        expect(masterFilter(undefined)).toEqual({})
    })

    it('leer, dar de alta (201), modificar con PUT /{id} y borrar (204, logico); el esquema y las empresas', async () => {
        useToken()
        const reads = record('get', '/api/configuration/tracks/3', () => HttpResponse.json({id: 3, name: 'VIA 1'}))
        const creates = record('post', '/api/configuration/profiles', () => HttpResponse.json({id: 99}, {status: 201}))
        const updates = record('put', '/api/configuration/tracks/3', () => HttpResponse.json({id: 3, versionNumber: 8}))
        const deletes = record('delete', '/api/configuration/tracks/3', () => new HttpResponse(null, {status: 204}))
        const schematics = record('get', '/api/configuration/tracks/3/schematic', () => HttpResponse.json({
            trackId: 3, trackName: 'VIA 1', enabled: true, executionPackageName: 'EP4', stations: ['ATOCHA'],
            profiles: [{id: 7, code: 'P-007', kp: '12.345', cantilevers: [{id: 21, type: 'PT1', cwHeight: '5.300'}],
                disconnectors: [{id: 40, name: 'SEC-40', track: 'VIA 3'}, {id: 41, name: 'SEC-41'}],
                disconnector: {id: 40, name: 'SEC-40', track: 'VIA 3'}}],
            sectionInsulators: [],
        }))
        const companies = record('get', '/api/configuration/business-entities', () => HttpResponse.json([
            {id: 1, identificationNumber: 'A12345678', name: 'Constructora Norte', code: 'CN'},
        ]))

        await expect(getMaster('tracks', 3)).resolves.toEqual({id: 3, name: 'VIA 1'})
        await expect(createMaster('profiles', {profileId: 'P-9', kp: '10.500'})).resolves.toEqual({id: 99})
        await expect(updateMaster('tracks', {id: 3, name: 'VIA PRINCIPAL', versionNumber: 7})).resolves.toEqual({id: 3, versionNumber: 8})
        await expect(deleteMaster('tracks', 3)).resolves.toBeNull()
        const schematic = await trackSchematic(3)
        const entities = await listBusinessEntities()

        expect(reads).toHaveLength(1)
        expect(json(creates[0])).toEqual({profileId: 'P-9', kp: '10.500'})
        expect(json(updates[0])).toEqual({id: 3, name: 'VIA PRINCIPAL', versionNumber: 7})
        expect(deletes[0].body).toBe('')
        expect(schematics).toHaveLength(1)
        expect(schematic.profiles[0].cantilevers[0].cwHeight).toBe('5.300')
        expect(disconnectorsOf(schematic.profiles[0]).map((disconnector) => disconnector.name)).toEqual(['SEC-40', 'SEC-41'])
        expect(schematic.profiles[0].disconnectors[0].track).toBe('VIA 3')
        expect(entities[0].identificationNumber).toBe('A12345678')
        expect(companies[0].headers.get('authorization')).toBe('Bearer token-1')
    })

    it('la ficha de un perfil: GET /profiles/{id}/sheet, con el perfil, su puesto en la vía y sus dos vecinos', async () => {
        useToken()
        const sheets = record('get', '/api/configuration/profiles/7/sheet', () => HttpResponse.json({
            profile: {id: 7, profileId: '17-1.20', kp: '17525.000', trackId: 3, cantilevers: [{id: 21, stagger: -30}]},
            position: 2, count: 3, previous: {id: 6, profileId: '17-1.19', kp: '17473.500'}, next: null,
        }))

        const sheet = await profileSheet(7)

        expect(sheets).toHaveLength(1)
        expect(sheets[0].headers.get('authorization')).toBe('Bearer token-1')
        expect(sheet).toMatchObject({position: 2, count: 3, next: null, previous: {id: 6, profileId: '17-1.19', kp: '17473.500'}})
        expect(sheet.profile.cantilevers[0].stagger).toBe(-30)
    })

    it('el mapa cartográfico: GET /tracks/map con el paquete y trackId repetido, y sin ninguno toda la obra', async () => {
        useToken()
        const body = {
            profiles: 120, located: 2,
            tracks: [{
                id: 7, name: 'TRACK 1', enabled: true, executionPackageId: 4, executionPackageName: 'EP RUBI', profiles: 120, located: 2,
                poles: [
                    {id: 101, code: 'P-01', kp: '17525.000', latitude: 41.160812, longitude: -8.628512, poleType: 'HEB 200', enabled: true,
                        index: 0, joinsPrevious: false},
                    {id: 103, code: 'P-03', kp: '17605.500', latitude: 41.1605, longitude: -8.6281, enabled: true, index: 2, joinsPrevious: true},
                ],
            }],
            accessPoints: [{id: 3, name: 'PN km 0+900', kind: 'PREPARED_ACCESS', trackId: 7, trackName: 'TRACK 1', kp: '900.100',
                latitude: 41.15, longitude: -8.61, enabled: true}],
        }
        const maps = record('get', '/api/configuration/tracks/map', () => HttpResponse.json(body))

        const selected = await tracksMap({executionPackageId: 4, trackIds: [7, 8]})
        await tracksMap()
        await tracksMap({executionPackageId: null, trackIds: []})

        expect(maps[0].url.search).toBe('?executionPackageId=4&trackId=7&trackId=8')
        expect(maps[0].headers.get('authorization')).toBe('Bearer token-1')
        // Lo que no se elige no viaja: toda la obra.
        expect(maps[1].url.search).toBe('')
        expect(maps[2].url.search).toBe('')
        // Las coordenadas llegan como números y el KP, como texto; lo que no viene (poleType) no está.
        expect(selected.tracks[0].poles[0]).toMatchObject({latitude: 41.160812, longitude: -8.628512, kp: '17525.000', joinsPrevious: false})
        expect(selected.tracks[0].poles[1]).toMatchObject({index: 2, joinsPrevious: true})
        expect(selected.tracks[0].poles[1].poleType).toBeUndefined()
        expect(selected.accessPoints[0]).toMatchObject({kind: 'PREPARED_ACCESS', latitude: 41.15})
    })

    it('el mapa como KML: se descarga con el token, con la selección del mapa y el nombre que pone el servicio', async () => {
        useToken()
        const kml = record('get', '/api/configuration/tracks/map/kml', (request) => new HttpResponse('<kml/>', {
            headers: {
                'Content-Type': 'application/vnd.google-earth.kml+xml',
                ...(new URL(request.url).search ? {'Content-Disposition': 'attachment; filename="catenaria-ep-rubi.kml"'} : {}),
            },
        }))
        Object.defineProperty(URL, 'createObjectURL', {value: vi.fn(() => 'blob:mto/kml'), configurable: true})
        Object.defineProperty(URL, 'revokeObjectURL', {value: vi.fn(), configurable: true})
        const saved = []
        vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function click() {
            saved.push(this.download)
        })

        await expect(downloadTracksMapKml({executionPackageId: 4, trackIds: [7, 8]})).resolves.toBe('catenaria-ep-rubi.kml')
        // Sin selección, toda la obra; y si el servicio no dice el nombre, el de reserva.
        await expect(downloadTracksMapKml()).resolves.toBe('catenaria.kml')

        expect(kml[0].url.search).toBe('?executionPackageId=4&trackId=7&trackId=8')
        expect(kml[0].headers.get('authorization')).toBe('Bearer token-1')
        expect(kml[1].url.search).toBe('')
        expect(saved).toEqual(['catenaria-ep-rubi.kml', 'catenaria.kml'])
        delete URL.createObjectURL
        delete URL.revokeObjectURL
    })

    it('las coordenadas de un perfil viajan como números JSON y vuelven como se leyeron con el resto de la fila', async () => {
        useToken()
        const updates = record('put', '/api/configuration/profiles/7', () => HttpResponse.json({id: 7, versionNumber: 3}))
        const read = {id: 7, profileId: 'P-01', kp: '17525.000', trackId: 3, latitude: 41.160812, longitude: -8.628512, cantilevers: [{id: 21}],
            versionNumber: 2, fieldOfTomorrow: 1}

        // Quien no las toca las devuelve como las leyó; quien las vacía, las dos a null.
        await updateMaster('profiles', masterBody('profiles', read, {kp: '17526.000'}))
        await updateMaster('profiles', masterBody('profiles', read, {latitude: null, longitude: null}))
        await updateMaster('profiles', masterBody('profiles', read, {latitude: 41.2, longitude: -8.6}))

        expect(json(updates[0])).toEqual({...read, kp: '17526.000', cantilevers: null})
        expect(json(updates[1])).toMatchObject({latitude: null, longitude: null, versionNumber: 2, fieldOfTomorrow: 1})
        expect(json(updates[2])).toMatchObject({latitude: 41.2, longitude: -8.6})
        expect(updates[2].body).toContain('"latitude":41.2')
    })

    it('una vía se borra entera con cascade=true, y el 409 de lo que cuelga trae su detalle y sus dependents', async () => {
        useToken()
        const detail = 'No se puede borrar la vía: tiene 412 perfiles y 3 seccionadores. Bórralos antes, o borra la vía entera con todo lo suyo: '
            + 'DELETE /tracks/{id}?cascade=true.'
        const hanging = () => HttpResponse.json({
            title: 'Conflicto', status: 409, code: 'BUS-002', traceId: 't-hang', detail,
            dependents: [{type: 'profiles', count: 412}, {type: 'disconnectors', count: 3}, 'roto', {type: 'deMañana'}],
        }, {status: 409, headers: {'Content-Type': 'application/problem+json'}})
        const whole = record('delete', '/api/configuration/tracks/3', () => new HttpResponse(null, {status: 204}))
        const refused = record('delete', '/api/configuration/tracks/4', hanging)

        await expect(deleteWholeTrack(3)).resolves.toBeNull()
        const plain = await failure(deleteMaster('tracks', 4))
        const cascade = await failure(deleteWholeTrack(4))

        expect(whole[0].url.search).toBe('?cascade=true')
        expect(whole[0].body).toBe('')
        // El borrado normal no cambia: sin parámetro.
        expect(refused.map((request) => request.url.search)).toEqual(['', '?cascade=true'])
        expect(plain).toBeInstanceOf(ConflictError)
        expect([plain.code, plain.reference, plain.problem.detail]).toEqual(['BUS-002', 't-hang', detail])
        // Lo que no es un {type, count} se ignora, y un tipo nuevo se lee igual.
        expect(plain.problem.dependents).toEqual([
            {type: 'profiles', count: 412}, {type: 'disconnectors', count: 3}, {type: 'deMañana', count: null},
        ])
        expect(errorMessage(plain)).toBe(detail)
        expect(errorMessage(cascade)).toBe(detail)
        expect(emptyProblem().dependents).toEqual([])
    })

    it('los seccionadores de un perfil: la lista del servicio, o el de un servicio anterior como una lista de uno', () => {
        const two = [{id: 5, name: 'SEC-1'}, {id: 6, name: 'SEC-2'}]
        expect(disconnectorsOf({disconnectors: two, disconnector: two[0]})).toBe(two)
        expect(disconnectorsOf({disconnectors: [], disconnector: null})).toEqual([])
        expect(disconnectorsOf({disconnector: {id: 5}})).toEqual([{id: 5}])
        expect(disconnectorsOf({disconnectors: null, disconnector: {id: 5}})).toEqual([{id: 5}])
        expect(disconnectorsOf({disconnector: null})).toEqual([])
        expect(disconnectorsOf(null)).toEqual([])
    })

    it('una modificacion es la fila leida entera: lo desconocido y la version vuelven, y los hijos sin tocar van a null', () => {
        const track = {id: 3, name: 'VIA 1', enabled: true, executionPackageId: 100, stationIds: [12, 13], profiles: null,
            versionNumber: 7, createUser: 'importador', fieldOfTomorrow: {deep: [1, 2]}}
        const profile = {id: 7, profileId: 'P-007', kp: '12.345', trackId: 3, versionNumber: 2, orderInTrack: 4,
            cantilevers: [{id: 21, cwHeight: 5.3, steadyArm: {id: 31, length: 1200}}],
            disconnectors: [{id: 5, name: 'SEC-1', versionNumber: 6}, {id: 6, name: 'SEC-2', versionNumber: 1}],
            disconnector: {id: 5, name: 'SEC-1', versionNumber: 6}}

        expect(masterBody('tracks', track, {name: 'VIA PRINCIPAL'})).toEqual({...track, name: 'VIA PRINCIPAL', profiles: null})
        const untouched = masterBody('profiles', profile, {kp: '12.500'})
        expect(untouched).toEqual({...profile, kp: '12.500', cantilevers: null})
        // Los seccionadores no son hijos del perfil: el servicio los ignora al escribir y vuelven como se leyeron.
        expect(untouched.disconnector).toEqual({id: 5, name: 'SEC-1', versionNumber: 6})
        expect(untouched.disconnectors).toEqual(profile.disconnectors)
        const edited = [...profile.cantilevers, {cwHeight: 6}]
        expect(masterBody('profiles', profile, {}, {cantilevers: edited}).cantilevers).toEqual(edited)
        expect(masterBody('stations', {}, {name: 'NUEVA'})).toEqual({name: 'NUEVA', tracks: null, disconnectors: null,
            sectionInsulators: null})
        expect(masterBody('disconnectors', {id: 5, name: 'SEC-1', profileId: 7}, {onLoad: true}))
            .toEqual({id: 5, name: 'SEC-1', profileId: 7, onLoad: true})
        // La estación de un seccionador es opcional: quitársela viaja como null, porque el PUT es la fila entera.
        expect(masterBody('disconnectors', {id: 6, name: 'KAF-NS1', stationId: 12, trackId: 3}, {stationId: null}))
            .toEqual({id: 6, name: 'KAF-NS1', stationId: null, trackId: 3})
        expect(Object.keys(MASTER_CHILDREN)).toEqual(['execution-packages', 'stations', 'tracks', 'profiles', 'disconnectors',
            'section-insulators', 'track-access-points'])
        expect(MASTER_CHILDREN['section-insulators']).toEqual(['switches'])
        expect(MASTER_CHILDREN['track-access-points']).toEqual([])
    })

    it('un punto de acceso: su /filter con sus filtros, y la fila entera de vuelta con sus cifras como números JSON', async () => {
        useToken()
        const filters = record('post', '/api/configuration/track-access-points/filter', () => HttpResponse.json(page([], 0, 50, 0)))
        const updates = record('put', '/api/configuration/track-access-points/77', () => HttpResponse.json({id: 77, versionNumber: 4}))
        const point = {id: 77, name: 'Acceso km 110+176', trackId: 3, stationId: 12, kp: 110176, kind: 'PREPARED_ACCESS', side: 'LEFT',
            roadRailAccess: true, maxAxleLoadT: 12.5, maxGrossWeightT: 40, latitude: 31.669342, longitude: 34.574119, enabled: true,
            versionNumber: 3, createUser: 'config.editor', fieldOfTomorrow: 1}

        await filterMasters('track-access-points', {filter: {searchText: ' acc ', trackId: 3, kind: 'DEPOT', enabled: false, roadRailAccess: null}})
        await updateMaster('track-access-points', masterBody('track-access-points', point, {kp: 110180.5, stationId: null}))

        expect(json(filters[0])).toEqual({searchText: 'acc', trackId: 3, kind: 'DEPOT', enabled: false})
        expect(json(updates[0])).toEqual({...point, kp: 110180.5, stationId: null})
        expect(updates[0].body).toContain('"kp":110180.5')
    })

    it('una referencia a catalogo viaja como {id, code}; quitar una opcional de un perfil es {}, porque null no la toca', () => {
        expect(lovRef({id: 5, code: 'PT1', description: 'Poste tipo 1', enabled: true, versionNumber: 3}))
            .toEqual({id: 5, code: 'PT1'})
        expect(lovRef(null)).toBeNull()
        expect(JSON.stringify({poleType: CLEARED_LOV_REF, portal: null})).toBe('{"poleType":{},"portal":null}')
        expect(Object.isFrozen(CLEARED_LOV_REF)).toBe(true)
    })

    it('el historial de un maestro llega paginado, la más reciente primero, con la fila tal como quedó', async () => {
        useToken('token-1')
        const profile = {
            id: 7, profileId: 'P-007', kp: '12.345', trackId: 3, profileStatus: {id: 2, code: 'OK'}, span: '55.000',
            cantilevers: [{id: 70, cantileverType: {id: 4, code: 'CT1'}}], versionNumber: null,
        }
        const revisions = record('get', '/api/configuration/:resource/:id/revisions', (request) => HttpResponse.json(
            new URL(request.url).pathname.includes('/tracks/')
                ? page([{
                    revision: {revision: 9, revisionAt: '2026-11-13T07:29:37.512Z', operation: 'MERGED', author: 'system', source: 'BATCH',
                        correlationId: null},
                    entity: {id: 3, name: 'VIA 1', executionPackageId: 100, stationIds: [12], profiles: null, enabled: true,
                        versionNumber: null},
                }], 1, 5, 6)
                : page([
                    {
                        revision: {revision: 4217, revisionAt: '2026-11-13T07:29:37.512Z', operation: 'UPDATED', author: 'config.responsable',
                            source: 'HTTP', correlationId: '5f0c', userId: 'u-1', requestMethod: 'PUT', requestUri: '/api/v1/x'},
                        entity: profile,
                    },
                    {revision: {revision: 4100, operation: 'CREATED', author: 'system', source: 'SYSTEM', correlationId: null}, entity: null},
                ], 0, 20, 2)))

        const history = await listRevisions(masterRevisionsPath('profiles', 7))
        const tracks = await listRevisions(masterRevisionsPath('tracks', 3), {page: 2, size: 5})

        expect(revisions.map((request) => request.url.pathname + request.url.search)).toEqual([
            '/api/configuration/profiles/7/revisions?page=0&size=20',
            '/api/configuration/tracks/3/revisions?page=1&size=5',
        ])
        expect(revisions[0].headers.get('authorization')).toBe('Bearer token-1')
        expect(history.totalElements).toBe(2)
        expect(history.content[0].revision).toMatchObject({revision: 4217, revisionAt: '2026-11-13T07:29:37.512Z', operation: 'UPDATED',
            author: 'config.responsable', source: 'HTTP', correlationId: '5f0c'})
        expect(history.content[0].entity.cantilevers).toHaveLength(1)
        expect(history.content[0].entity.versionNumber).toBeNull()
        expect(history.content[1].entity).toBeNull()
        expect(tracks.content[0].entity.profiles).toBeNull()
        expect(REVISION_OPERATION.parse(tracks.content[0].revision.operation)).toBe(UNKNOWN)
        expect(REVISION_OPERATION.label(tracks.content[0].revision.operation)).toBe('Desconocido')
        expect(tracks.content[0].revision.source).toBe('BATCH')
    })

    it('el historial de una entrada de catálogo trae su tipo, su borrado solo el id, y el 404 y el 403 llegan tipados', async () => {
        useToken()
        const problem = (status, code) => HttpResponse.json({status, title: 'x', detail: 'x', code},
            {status, headers: {'Content-Type': 'application/problem+json'}})
        record('get', '/api/configuration/:resource/:id/revisions', (request) => {
            const path = new URL(request.url).pathname
            if (path.includes('/profile-statuses/')) {
                return problem(404, 'NOT-001')
            }
            if (path.includes('/portals/')) {
                return problem(403, 'SEC-003')
            }
            return HttpResponse.json(page([
                {revision: {revision: 12, operation: 'DELETED', author: 'config.responsable', source: 'HTTP'},
                    entity: {id: 5, code: null, description: null, enabled: false, versionNumber: null}},
                {revision: {revision: 8, operation: 'CREATED', author: 'config.responsable', source: 'HTTP'},
                    entity: {id: 5, code: 'C-1', description: 'Cimentación 1', enabled: true, foundationType: {id: 2, code: 'FT-OLD'},
                        versionNumber: null}},
            ], 0, 20, 2))
        })

        const history = await listRevisions(lovRevisionsPath('foundations', 5))
        const none = await failure(listRevisions(lovRevisionsPath('profile-statuses', 1)))
        const forbidden = await failure(listRevisions(lovRevisionsPath('portals', 1)))

        expect(lovRevisionsPath('foundations', 5)).toBe('/api/configuration/foundations/5/revisions')
        expect(history.content[0].entity).toEqual({id: 5, code: null, description: null, enabled: false, versionNumber: null})
        expect(history.content[1].entity.foundationType.code).toBe('FT-OLD')
        expect(none).toBeInstanceOf(NotFoundError)
        expect(none.code).toBe('NOT-001')
        expect(forbidden).toBeInstanceOf(ForbiddenError)
    })
})

describe('configuration/jobs.js: los trabajos en segundo plano', () => {
    const JOB = '6f1c0000-0000-4000-8000-000000000001'
    const accepted = (type, extra = {}) => HttpResponse.json(
        {id: JOB, type, status: 'PENDING', createdAt: '2026-08-27T09:12:03Z', processedItems: 0, successfulItems: 0, failedItems: 0, ...extra},
        {status: 202, headers: {Location: `/api/v1/jobs/${JOB}`}},
    )

    it('las dos importaciones son un multipart con la parte file y su nombre, y dryRun viaja siempre en la query', async () => {
        useToken()
        const profiles = record('post', '/api/configuration/profiles/jobs/import', () => accepted('PROFILE_IMPORT'))
        const lovs = record('post', '/api/configuration/lovs/jobs/import', () => accepted('LOV_IMPORT'))
        // En jsdom, el Request de Vitest rehace el FormData para Node sin el nombre de cada fichero (lo
        // manda como «blob»). El nombre se comprueba donde la aplicación lo pone, en append; en un
        // navegador viaja en la parte tal cual.
        const parts = vi.spyOn(FormData.prototype, 'append')
        const profileMaster = new File(['PK-xlsx'], 'profile-master.xlsx', {type: XLSX_MIME})
        const lovMaster = new File(['PK-lov'], 'lov-master.xlsx', {type: XLSX_MIME})

        const profileJob = await importProfiles(profileMaster, {dryRun: true})
        await importLovs(lovMaster)

        expect(parts.mock.calls).toEqual([['file', profileMaster, 'profile-master.xlsx'], ['file', lovMaster, 'lov-master.xlsx']])
        expect(profiles[0].url.search).toBe('?dryRun=true')
        expect(lovs[0].url.search).toBe('?dryRun=false')
        expect(profiles[0].headers.get('content-type')).toMatch(/^multipart\/form-data; boundary=/)
        expect(profiles[0].body).toContain('Content-Disposition: form-data; name="file"; filename=')
        expect(profiles[0].body).toContain(`Content-Type: ${XLSX_MIME}`)
        expect(profiles[0].body).toContain('PK-xlsx')
        expect(lovs[0].body).toContain('PK-lov')
        expect(profiles[0].headers.get('authorization')).toBe('Bearer token-1')
        expect(profileJob).toMatchObject({id: JOB, type: 'PROFILE_IMPORT', status: 'PENDING', itemErrors: []})
        expect(profileJob).not.toHaveProperty('totalItems')
    })

    it('exportar lleva la vía y el formato; republicar, lo que se republica y su filtro, y sin barra final', async () => {
        useToken()
        const exports = record('post', '/api/configuration/profiles/jobs/export', () => accepted('PROFILE_EXPORT'))
        // Con barra final la ruta no casa con este manejador: la llamada fallaría por no tenerlo.
        const republished = record('post', '/api/configuration/master-data/republish', () => accepted('MASTER_DATA_REPUBLISH'))

        await exportProfiles({trackId: 3, mapperType: 'technical'})
        await exportProfiles({trackId: 4})
        await republish({entity: 'profile', trackId: 3})
        await republish({entity: 'disconnector', stationId: 12})
        await republish({entity: 'track-access-point', trackId: 3})
        await republish({entity: 'all'})

        expect(exports.map((request) => request.url.search)).toEqual(['?trackId=3&mapperType=technical', '?trackId=4&mapperType=basic'])
        expect(republished.map((request) => request.url.search)).toEqual(['?entity=profile&trackId=3', '?entity=disconnector&stationId=12',
            '?entity=track-access-point&trackId=3', '?entity=all'])
        expect(exports[0].body).toBe('')
        expect(MAPPER_TYPES).toEqual(['basic', 'default', 'technical'])
        expect(REPUBLISH_TARGETS.map((target) => [target.value, target.scope])).toEqual([
            ['profile', 'track'], ['disconnector', 'station'], ['section-insulator', 'station'], ['track-access-point', 'track'],
            ['execution-package', null], ['station', null], ['track', null], ['all', null]])
    })

    it('la lista pide la página del servicio (desde 0), 20 filas y los filtros, sin sort: ordena el servicio', async () => {
        useToken()
        const lists = record('get', '/api/configuration/jobs', (_request, count) => HttpResponse.json(count === 1
            ? {
                content: [{id: JOB, type: 'LOV_IMPORT', status: 'COMPLETED', createdAt: '2026-08-27T09:12:03Z', totalItems: 17,
                    processedItems: 17, successfulItems: 17, failedItems: 0}],
                page: {number: 1, size: 20, totalElements: 21, totalPages: 2, first: false, last: true},
            }
            : {content: [], page: {number: 0, size: 20, totalElements: 0, totalPages: 0}}))

        const second = await listJobs({page: 2, type: 'LOV_IMPORT', status: 'COMPLETED'})
        const first = await listJobs()

        expect(lists[0].url.search).toBe('?page=1&size=20&type=LOV_IMPORT&status=COMPLETED')
        expect(lists[1].url.search).toBe('?page=0&size=20')
        expect(second).toMatchObject({number: 1, size: 20, totalElements: 21, totalPages: 2})
        expect(second.content[0]).toMatchObject({id: JOB, totalItems: 17, itemErrors: []})
        expect(first.content).toEqual([])
        expect(JOBS_PAGE_SIZE).toBe(20)
    })

    it('el detalle se pide a la familia de su tipo, con sus errores por elemento; uno de tipo desconocido vuelve sin llamar', async () => {
        useToken()
        const detail = (type, extra = {}) => () => HttpResponse.json({id: JOB, type, status: 'COMPLETED_WITH_ERRORS', processedItems: 100,
            successfulItems: 98, failedItems: 2, ...extra})
        const profiles = record('get', `/api/configuration/profiles/jobs/${JOB}`, detail('PROFILE_IMPORT', {
            itemErrors: [{index: 118, operation: 'create', code: 'ValidationException', message: 'kp obligatorio [kp]'}],
        }))
        const lovs = record('get', `/api/configuration/lovs/jobs/${JOB}`, detail('LOV_IMPORT'))
        const republishes = record('get', `/api/configuration/master-data/republish/${JOB}`, detail('MASTER_DATA_REPUBLISH'))

        const imported = await getJob({id: JOB, type: 'PROFILE_IMPORT'})
        await getJob({id: JOB, type: 'PROFILE_BULK_UPDATE'})
        await getJob({id: JOB, type: 'LOV_IMPORT'})
        await getJob({id: JOB, type: 'MASTER_DATA_REPUBLISH'})
        const unknown = {id: JOB, type: 'PROFILE_REPAIR', status: 'RUNNING'}

        await expect(getJob(unknown)).resolves.toBe(unknown)
        expect(profiles).toHaveLength(2)
        expect(lovs).toHaveLength(1)
        expect(republishes).toHaveLength(1)
        expect(imported.itemErrors).toEqual([{index: 118, operation: 'create', code: 'ValidationException', message: 'kp obligatorio [kp]'}])
        expect(familyOf({type: 'PROFILE_EXPORT'})).toBe(JOB_FAMILIES.profiles)
        expect(familyOf({type: 'PROFILE_REPAIR'})).toBeNull()
        expect(JOB_FAMILIES.republish.producesFile).toBe(false)
    })

    describe('el fichero', () => {
        afterEach(() => {
            delete URL.createObjectURL
            delete URL.revokeObjectURL
        })

        it('se pide por familia e id con el token, con el nombre del servicio o el de reserva; lo que no se descarga no se pide', async () => {
            useToken('token-files')
            const exportFile = record('get', `/api/configuration/profiles/jobs/${JOB}/file`, () => new HttpResponse('a;b', {
                headers: {'Content-Type': 'text/csv', 'Content-Disposition': 'attachment; filename="perfiles-VIA-1-basic.csv"'},
            }))
            const report = record('get', `/api/configuration/lovs/jobs/${JOB}/file`, () => HttpResponse.json({errors: []}))
            Object.defineProperty(URL, 'createObjectURL', {value: vi.fn(() => 'blob:mto/1'), configurable: true})
            Object.defineProperty(URL, 'revokeObjectURL', {value: vi.fn(), configurable: true})
            const saved = []
            vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function click() {
                saved.push(this.download)
            })

            await expect(downloadJobFile({id: JOB, type: 'PROFILE_EXPORT', status: 'COMPLETED', trackId: 3}))
                .resolves.toBe('perfiles-VIA-1-basic.csv')
            await expect(downloadJobFile({id: JOB, type: 'LOV_IMPORT', status: 'COMPLETED_WITH_ERRORS'}))
                .resolves.toBe(`informe-catalogo-lov-${JOB}.json`)
            await expect(downloadJobFile({id: JOB, type: 'PROFILE_EXPORT', status: 'RUNNING', trackId: 3})).rejects.toThrow('no tiene fichero')
            await expect(downloadJobFile({id: JOB, type: 'MASTER_DATA_REPUBLISH', status: 'COMPLETED'})).rejects.toThrow('no tiene fichero')
            await expect(downloadJobFile({id: JOB, type: 'PROFILE_REPAIR', status: 'COMPLETED'})).rejects.toThrow('no tiene fichero')

            expect(exportFile).toHaveLength(1)
            expect(exportFile[0].headers.get('authorization')).toBe('Bearer token-files')
            expect(report).toHaveLength(1)
            expect(saved).toEqual(['perfiles-VIA-1-basic.csv', `informe-catalogo-lov-${JOB}.json`])
        })

        it('la plantilla de cada importación se pide con el token, con el nombre del servicio o el de reserva', async () => {
            useToken('token-template')
            const profiles = record('get', '/api/configuration/profiles/jobs/import/template', () => new HttpResponse('PK', {
                headers: {'Content-Type': XLSX_MIME, 'Content-Disposition': 'attachment; filename="plantilla-maestro-perfiles.xlsx"'},
            }))
            const lovs = record('get', '/api/configuration/lovs/jobs/import/template', () => new HttpResponse('PK', {
                headers: {'Content-Type': XLSX_MIME},
            }))
            Object.defineProperty(URL, 'createObjectURL', {value: vi.fn(() => 'blob:mto/2'), configurable: true})
            Object.defineProperty(URL, 'revokeObjectURL', {value: vi.fn(), configurable: true})
            const saved = []
            vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function click() {
                saved.push(this.download)
            })

            await expect(downloadImportTemplate('profiles')).resolves.toBe('plantilla-maestro-perfiles.xlsx')
            await expect(downloadImportTemplate('lovs')).resolves.toBe('plantilla-catalogo-lov.xlsx')
            await expect(downloadImportTemplate('republish')).rejects.toThrow('No hay plantilla')

            expect(profiles).toHaveLength(1)
            expect(profiles[0].headers.get('authorization')).toBe('Bearer token-template')
            expect(lovs).toHaveLength(1)
            expect(saved).toEqual(['plantilla-maestro-perfiles.xlsx', 'plantilla-catalogo-lov.xlsx'])
        })

        it('un 410 es un fichero que ya no está: se pide relanzar el trabajo', async () => {
            useToken()
            server.use(http.get(`/api/configuration/profiles/jobs/${JOB}/file`, () => HttpResponse.json(
                {status: 410, detail: `El fichero del trabajo ${JOB} ya no esta disponible`},
                {status: 410, headers: {'Content-Type': 'application/problem+json'}},
            )))

            const error = await failure(downloadJobFile({id: JOB, type: 'PROFILE_IMPORT', status: 'COMPLETED'}))

            expect(error).toBeInstanceOf(ApiError)
            expect(error.status).toBe(410)
            expect(errorMessage(error)).toBe('El fichero ya no está en el servicio: vuelve a lanzar el trabajo.')
        })
    })

    it('lo que contiene cada formato de exportación se lee del servicio, y lo que le falta se completa', async () => {
        useToken()
        const formats = record('get', '/api/configuration/profiles/jobs/export/formats', () => HttpResponse.json([
            {
                name: 'basic', title: 'Básico', summary: 'El perfil, su KP y su vía.', defaultFormat: true,
                columns: [{name: 'profileId', description: 'El identificador del perfil.', example: '17-1.20'}, {name: 'kp'}, {}],
                fileType: 'CSV (.csv)', separator: ';', encoding: 'UTF-8, sin BOM', headerRow: true, missingValue: 'N/A',
                rowOrder: 'Por KP.', sample: 'profileId;kp;track\n17-1.20;17858.000;VIA 1', notes: ['Sin comillas.', 7],
            },
            {name: 'technical'},
            {title: 'Sin nombre'},
        ]))

        const read = await exportFormats()

        expect(formats).toHaveLength(1)
        expect(read.map((format) => format.name)).toEqual(['basic', 'technical'])
        expect(read[0]).toMatchObject({title: 'Básico', defaultFormat: true, separator: ';', sample: 'profileId;kp;track\n17-1.20;17858.000;VIA 1',
            notes: ['Sin comillas.']})
        expect(read[0].columns).toEqual([{name: 'profileId', description: 'El identificador del perfil.', example: '17-1.20'},
            {name: 'kp', description: '', example: ''}])
        expect(read[1]).toMatchObject({title: 'technical', summary: '', defaultFormat: false, columns: [], headerRow: true, notes: []})
    })

    it('un 429 trae el trabajo rechazado y cuándo reintentar; un cuerpo que no es un trabajo no se convierte en uno', async () => {
        useToken()
        server.use(http.post('/api/configuration/profiles/jobs/export', () => HttpResponse.json(
            {id: JOB, type: 'PROFILE_EXPORT', status: 'REJECTED', createdAt: '2026-08-27T09:12:03Z', trackId: 3, mapperType: 'basic',
                processedItems: 0, successfulItems: 0, failedItems: 0},
            {status: 429, headers: {'Retry-After': '30'}},
        )))

        const error = await failure(exportProfiles({trackId: 3}))

        expect(error).toBeInstanceOf(TooManyRequestsError)
        expect(error.retryAfterSeconds).toBe(30)
        expect(rejectedJobOf(error)).toMatchObject({id: JOB, type: 'PROFILE_EXPORT', status: 'REJECTED', trackId: 3, itemErrors: []})
        expect(rejectedJobOf(new TooManyRequestsError(429, {body: {message: 'rate limit'}}))).toBeNull()
        expect(rejectedJobOf(new TooManyRequestsError(429))).toBeNull()
        expect(rejectedJobOf(new ValidationError(400, {body: {id: JOB}}))).toBeNull()
    })

    it('qué está terminado y qué se descarga, en cada tipo y en cada estado', () => {
        const job = (type, status) => ({id: JOB, type, status, trackId: 3})

        expect(['PENDING', 'RUNNING', 'COMPLETED', 'COMPLETED_WITH_ERRORS', 'FAILED', 'REJECTED', 'PAUSED', null]
            .map((status) => isTerminal(job('PROFILE_EXPORT', status))))
            .toEqual([false, false, true, true, true, true, true, true])
        expect(isDownloadable(job('PROFILE_EXPORT', 'COMPLETED'))).toBe(true)
        expect(isDownloadable(job('PROFILE_EXPORT', 'COMPLETED_WITH_ERRORS'))).toBe(false)
        expect(isDownloadable(job('PROFILE_IMPORT', 'COMPLETED'))).toBe(true)
        expect(isDownloadable(job('PROFILE_IMPORT', 'COMPLETED_WITH_ERRORS'))).toBe(true)
        expect(isDownloadable(job('LOV_IMPORT', 'COMPLETED_WITH_ERRORS'))).toBe(true)
        expect(isDownloadable(job('LOV_IMPORT', 'FAILED'))).toBe(false)
        expect(isDownloadable(job('PROFILE_BULK_CREATE', 'COMPLETED'))).toBe(false)
        expect(isDownloadable(job('MASTER_DATA_REPUBLISH', 'COMPLETED'))).toBe(false)
        expect(isDownloadable(job('PROFILE_REPAIR', 'COMPLETED'))).toBe(false)
        expect(isDownloadable(job('PROFILE_EXPORT', 'PAUSED'))).toBe(false)
        expect(hasErrorReport(job('PROFILE_IMPORT', 'COMPLETED_WITH_ERRORS'))).toBe(true)
        expect(hasErrorReport(job('PROFILE_EXPORT', 'COMPLETED'))).toBe(false)
        expect(hasErrorReport(job('LOV_IMPORT', 'FAILED'))).toBe(false)
        expect(fallbackFileName(job('PROFILE_EXPORT', 'COMPLETED'))).toBe('perfiles-via-3.csv')
        expect(fallbackFileName(job('PROFILE_IMPORT', 'COMPLETED'))).toBe(`informe-maestro-perfiles-${JOB}.json`)
        expect(fallbackFileName(job('PROFILE_REPAIR', 'COMPLETED'))).toBe(`trabajo-${JOB}`)
    })

    it('un tipo y un estado nuevos se leen como «Desconocido», no se ofrecen y el trabajo leído no se reescribe', () => {
        const read = toJob({id: JOB, type: 'PROFILE_REPAIR', status: 'PAUSED'})

        expect(read).toEqual({id: JOB, type: 'PROFILE_REPAIR', status: 'PAUSED', processedItems: 0, successfulItems: 0, failedItems: 0,
            itemErrors: []})
        expect(JOB_TYPE.label(read.type)).toBe('Desconocido')
        expect(JOB_STATUS.label(read.status)).toBe('Desconocido')
        expect(JOB_TYPE.label('LOV_IMPORT')).toBe('Importación del catálogo de LOV')
        expect(JOB_STATUS.label('COMPLETED_WITH_ERRORS')).toBe('Terminado con errores')
        expect(JOB_TYPE.selectable().map((option) => option.value)).not.toContain(UNKNOWN)
        expect(JOB_STATUS.selectable()).toHaveLength(6)
    })
})

describe('users/*.js: usuarios, roles y perfiles de mto-users', () => {
    const ANA = {
        id: 'u-1', username: 'ana.nueva', firstName: 'Ana', lastName: 'Nueva', email: 'ana@mto.local', emailVerified: true,
        enabled: true, createdAt: '2026-09-21T10:00:00Z', attributes: {dept: ['taller']}, requiredActions: ['UPDATE_PASSWORD'],
        unknownTomorrow: 1,
    }
    const ROLES = {realmRoles: ['mto-users-viewer'], clientRoles: [{clientId: 'mto-users-api', roles: ['users-write']}]}
    const noContent = () => new HttpResponse(null, {status: 204})
    const json = (request) => JSON.parse(request.body)

    it('la búsqueda pide first y max al estilo de Keycloak, sin orden, y lee la página con su total', async () => {
        useToken()
        const searches = record('get', '/api/users', () => HttpResponse.json({
            content: [ANA, {id: 'u-2', username: 'sin.nada', attributes: null}], first: 50, max: 50, total: 123,
        }))

        const page = await searchUsers({search: ' ana ', enabled: true, first: 50, max: 50})

        expect(searches[0].url.search).toBe('?search=ana&enabled=true&first=50&max=50')
        expect(page).toMatchObject({first: 50, max: 50, total: 123})
        expect(page.content[0]).toEqual(ANA)
        expect(page.content[1]).toEqual({id: 'u-2', username: 'sin.nada', attributes: {}, requiredActions: []})
        expect(page.content.map(fullNameOf)).toEqual(['Ana Nueva', 'sin.nada'])
        expect(fullNameOf({username: 'x', firstName: ' ', lastName: 'Ruiz'})).toBe('Ruiz')
    })

    it('el atributo repite el parámetro, codificado, y nunca viaja con la búsqueda; lo que el servicio rechazaría no sale', async () => {
        useToken()
        const searches = record('get', '/api/users', () => HttpResponse.json({content: [], first: 0, max: 20, total: 0}))

        await expect(searchUsers({attributes: ['dept:taller', 'turno:noche']})).resolves.toEqual({content: [], first: 0, max: 20, total: 0})
        await searchUsers({search: '  ', attributes: ['dept:']})
        await expect(searchUsers({search: 'ana', attributes: ['dept:taller']})).rejects.toThrow(/SEARCH-400/)
        await expect(searchUsers({attributes: ['dept:taller', 'dept:almacen']})).rejects.toThrow(/SEARCH-400/)
        await expect(searchUsers({max: USERS_MAX_PAGE + 1})).rejects.toThrow(/max/)
        await expect(searchUsers({max: 0})).rejects.toThrow(/max/)

        expect(searches.map((request) => request.url.search))
            .toEqual(['?attribute=dept%3Ataller&attribute=turno%3Anoche&first=0&max=20', '?attribute=dept%3A&first=0&max=20'])
        expect(['dept:taller', 'dept:', 'dept:a:b'].map(isAttributeFilter)).toEqual([true, true, true])
        expect(['dept', ':taller', 'dept taller:x', 'dept: x', ''].map(isAttributeFilter)).toEqual([false, false, false, false, false])
    })

    it('leer, dar de alta (201), modificar con un PUT parcial, activar con su PATCH y borrar (204); los ids van codificados', async () => {
        useToken()
        const FEDERATED = 'f:ldap:ana'
        const reads = record('get', '/api/users/:userId', () => HttpResponse.json({...ANA, id: FEDERATED}))
        const posts = record('post', '/api/users', () => HttpResponse.json(ANA, {status: 201, headers: {Location: '/api/v1/users/u-1'}}))
        const puts = record('put', '/api/users/:userId', () => HttpResponse.json({...ANA, firstName: 'Anabel', email: null}))
        const patches = record('patch', '/api/users/:userId/enabled', () => HttpResponse.json({...ANA, enabled: false}))
        const deletes = record('delete', '/api/users/:userId', noContent)

        const read = await getUser(FEDERATED)
        const created = await createUser(newUserRequest({username: ' ana.nueva ', email: 'ana@mto.local', temporaryPassword: ' Cambiame.123',
            requiredActions: ['UPDATE_PASSWORD']}))
        const updated = await updateUser('u-1', {firstName: 'Anabel', email: ''})
        const disabled = await setUserEnabled('u-1', false)
        await expect(deleteUser('u-1')).resolves.toBeNull()

        expect(reads[0].url.pathname).toBe('/api/users/f%3Aldap%3Aana')
        expect(read.id).toBe(FEDERATED)
        expect(json(posts[0])).toEqual({username: 'ana.nueva', email: 'ana@mto.local', emailVerified: false, enabled: true,
            temporaryPassword: ' Cambiame.123', requiredActions: ['UPDATE_PASSWORD']})
        expect(created).toMatchObject({id: 'u-1', username: 'ana.nueva'})
        expect(json(puts[0])).toEqual({firstName: 'Anabel', email: ''})
        expect(updated).toMatchObject({firstName: 'Anabel', email: null})
        expect(json(patches[0])).toEqual({enabled: false})
        expect(disabled.enabled).toBe(false)
        expect(deletes[0].url.pathname).toBe('/api/users/u-1')
        expect(deletes[0].body).toBe('')
    })

    it('un alta lleva lo escrito, recortado, con activo y «email verificado» siempre; una modificación, solo lo que cambió', () => {
        expect(newUserRequest({username: ' ana ', firstName: ' ', lastName: ' Nueva ', email: '', temporaryPassword: '  ', attributes: {},
            requiredActions: []}))
            .toEqual({username: 'ana', lastName: 'Nueva', emailVerified: false, enabled: true})
        expect(newUserRequest({username: 'ana', emailVerified: true, enabled: false, attributes: {dept: ['taller']}}))
            .toEqual({username: 'ana', emailVerified: true, enabled: false, attributes: {dept: ['taller']}})

        const read = toUser(ANA)
        const same = {firstName: 'Ana', lastName: 'Nueva', email: 'ana@mto.local', emailVerified: true, attributes: {dept: ['taller']}}
        expect(changedUserRequest(read, same)).toBeNull()
        expect(changedUserRequest(read, {...same, firstName: ' Ana ', email: ''})).toEqual({email: ''})
        expect(changedUserRequest(read, {...same, firstName: 'Anabel'})).toEqual({firstName: 'Anabel'})
        expect(changedUserRequest(read, {...same, emailVerified: false})).toEqual({emailVerified: false})
        expect(changedUserRequest(read, {...same, attributes: {dept: ['taller'], turno: ['noche']}}))
            .toEqual({attributes: {dept: ['taller'], turno: ['noche']}})
        expect(changedUserRequest(read, {...same, attributes: {}})).toEqual({attributes: {}})
        expect(changedUserRequest(toUser({...ANA, lastName: null}), {...same, lastName: '  '})).toBeNull()
    })

    it('dos mapas de atributos son el mismo sin mirar el orden de las claves, pero sí el de los valores', () => {
        expect(sameAttributes({a: ['1'], b: ['2', '3']}, {b: ['2', '3'], a: ['1']})).toBe(true)
        expect(sameAttributes({b: ['3', '2']}, {b: ['2', '3']})).toBe(false)
        expect(sameAttributes({a: ['1']}, {a: ['1'], b: []})).toBe(false)
        expect(sameAttributes({a: ['1']}, {b: ['1']})).toBe(false)
        expect(sameAttributes({}, {})).toBe(true)
    })

    it('la contraseña y el correo de acciones mandan su cuerpo; sin validez, vale la del realm', async () => {
        useToken()
        const resets = record('post', '/api/users/u-1/reset-password', noContent)
        const emails = record('post', '/api/users/u-1/execute-actions-email', () => new HttpResponse(null, {status: 202}))

        await expect(resetPassword('u-1', {password: ' Secreta.123', temporary: true})).resolves.toBeNull()
        await resetPassword('u-1', {password: 'Secreta.123'})
        await expect(sendActionsEmail('u-1', {actions: ['UPDATE_PASSWORD', 'VERIFY_EMAIL'], lifespanSeconds: 3600})).resolves.toBeNull()
        await sendActionsEmail('u-1', {actions: ['VERIFY_EMAIL'], lifespanSeconds: ''})

        expect(resets.map(json)).toEqual([{password: ' Secreta.123', temporary: true}, {password: 'Secreta.123', temporary: false}])
        expect(emails.map(json)).toEqual([{actions: ['UPDATE_PASSWORD', 'VERIFY_EMAIL'], lifespanSeconds: 3600}, {actions: ['VERIFY_EMAIL']}])
    })

    it('el correo de acciones con una credencial pide dos permisos: qué se ofrece a quién, y el 403 AUTH-403 tipado', async () => {
        useToken()
        expect(['UPDATE_PASSWORD', 'VERIFY_EMAIL', 'UPDATE_PROFILE', 'CONFIGURE_TOTP', 'TERMS_AND_CONDITIONS', 'WEBAUTHN_REGISTER']
            .filter(touchesCredentials)).toEqual(['UPDATE_PASSWORD', 'CONFIGURE_TOTP'])
        expect(actionsEmailOptions(false).map((option) => option.value)).toEqual(['VERIFY_EMAIL', 'UPDATE_PROFILE', 'TERMS_AND_CONDITIONS'])
        expect(actionsEmailOptions(true)).toEqual(REQUIRED_ACTION.selectable())

        server.use(http.post('/api/users/u-1/execute-actions-email', () => HttpResponse.json(
            {status: 403, title: 'Forbidden', detail: 'Access denied', errorCode: 'AUTH-403', correlationId: 'corr-403'},
            {status: 403, headers: {'Content-Type': 'application/problem+json'}})))
        const refused = await sendActionsEmail('u-1', {actions: ['UPDATE_PASSWORD']}).catch((error) => error)
        expect(refused).toBeInstanceOf(ForbiddenError)
        expect(refused.code).toBe('AUTH-403')
    })

    it('sesiones normales y offline, y credenciales: listarlas, cerrar una o todas y quitar una, cada cosa en su ruta', async () => {
        useToken()
        const SESSION = {id: 's-1', username: 'ana.nueva', ipAddress: '10.0.0.7', startedAt: '2026-09-21T09:00:00Z',
            lastAccessAt: '2026-09-21T09:30:00Z', clients: ['mto-backoffice', 'mto-frontend']}
        server.use(
            http.get('/api/users/u-1/sessions', () => HttpResponse.json([SESSION])),
            http.get('/api/users/u-1/offline-sessions', () => HttpResponse.json([])),
            http.get('/api/users/u-1/credentials', () => HttpResponse.json([
                {id: 'c-1', type: 'otp', userLabel: 'móvil', createdAt: '2026-09-21T09:00:00Z'},
                {id: 'c-2', type: 'password', userLabel: null, createdAt: '2026-09-20T09:00:00Z'},
            ])),
        )
        const deletes = record('delete', '/api/users/u-1/*', noContent)

        await expect(listSessions('u-1')).resolves.toEqual([SESSION])
        await expect(listOfflineSessions('u-1')).resolves.toEqual([])
        const credentials = await listCredentials('u-1')
        await revokeSessions('u-1')
        await revokeSession('u-1', 's-1')
        await revokeOfflineSessions('u-1')
        await revokeOfflineSession('u-1', 'o-9')
        await deleteCredential('u-1', 'c-1')

        expect(deletes.map((request) => request.url.pathname)).toEqual([
            '/api/users/u-1/sessions', '/api/users/u-1/sessions/s-1', '/api/users/u-1/offline-sessions',
            '/api/users/u-1/offline-sessions/o-9', '/api/users/u-1/credentials/c-1',
        ])
        expect(credentials.map((credential) => credentialTypeLabel(credential.type))).toEqual(['Segundo factor (OTP)', 'Contraseña'])
        expect(credentials.map(isPasswordCredential)).toEqual([false, true])
        expect(credentialTypeLabel('recovery-authn-codes')).toBe('recovery-authn-codes')
        expect(credentialTypeLabel(null)).toBe('')
    })

    it('cerrar una sesión que no es de esa persona es un 404 SES-404, que se lee por sus alias y se dice así', async () => {
        useToken()
        server.use(http.delete('/api/users/u-1/sessions/s-9', () => HttpResponse.json(
            {status: 404, title: 'Not Found', detail: 'Session s-9 not found for user u-1', errorCode: 'SES-404', correlationId: 'corr-ses'},
            {status: 404, headers: {'Content-Type': 'application/problem+json'}},
        )))

        const error = await failure(revokeSession('u-1', 's-9'))

        expect(error).toBeInstanceOf(NotFoundError)
        expect(error.code).toBe('SES-404')
        expect(error.reference).toBe('corr-ses')
        expect(errorMessage(error)).toBe('Esa sesión ya no existe o no es de este usuario.')
    })

    it('los roles de cliente: añadir es un PUT con {roles}, quitar un DELETE con el mismo cuerpo, y los dos devuelven cómo quedan', async () => {
        useToken()
        const puts = record('put', '/api/users/u-1/roles/clients/mto-users-api', () => HttpResponse.json(ROLES))
        const deletes = record('delete', '/api/users/u-1/roles/clients/mto-users-api', () => HttpResponse.json({realmRoles: ['mto-users-viewer']}))
        server.use(http.get('/api/users/u-1/roles', () => HttpResponse.json(ROLES)))

        const added = await addClientRoles('u-1', 'mto-users-api', ['users-write'])
        const removed = await removeClientRoles('u-1', 'mto-users-api', ['users-read'])
        const current = await getUserRoles('u-1')

        expect(json(puts[0])).toEqual({roles: ['users-write']})
        expect(deletes[0].headers.get('content-type')).toBe('application/json')
        expect(json(deletes[0])).toEqual({roles: ['users-read']})
        expect(added).toEqual(ROLES)
        expect(removed).toEqual({realmRoles: ['mto-users-viewer'], clientRoles: []})
        expect(current).toEqual(ROLES)
        expect(toUserRoles({clientRoles: [{clientId: 'x'}]})).toEqual({realmRoles: [], clientRoles: [{clientId: 'x', roles: []}]})
    })

    it('los perfiles: asignar es un PUT sin cuerpo y quitar un DELETE; los dos devuelven los perfiles de la persona', async () => {
        useToken()
        const PROFILES = [{name: 'mto-users-viewer', description: 'Lectura'}]
        const puts = record('put', '/api/users/u-1/profiles/mto-users-viewer', () => HttpResponse.json(PROFILES))
        const deletes = record('delete', '/api/users/u-1/profiles/mto-users-viewer', () => HttpResponse.json([]))
        server.use(http.get('/api/users/u-1/profiles', () => HttpResponse.json(PROFILES)))

        await expect(assignProfile('u-1', 'mto-users-viewer')).resolves.toEqual(PROFILES)
        await expect(removeProfile('u-1', 'mto-users-viewer')).resolves.toEqual([])
        await expect(getUserProfiles('u-1')).resolves.toEqual(PROFILES)

        expect(puts[0].body).toBe('')
        expect(puts[0].headers.get('content-type')).toBeNull()
        expect(deletes[0].body).toBe('')
    })

    it('los catálogos de clientes, roles y perfiles se leen tal cual; sus miembros son listas sin total, con first y max', async () => {
        useToken()
        server.use(
            http.get('/api/users/roles/clients', () => HttpResponse.json([
                {clientId: 'mto-users-api', name: '', description: 'Usuarios'},
                {clientId: 'mto-configuration-api', name: 'Configuración', description: null},
            ])),
            http.get('/api/users/roles/clients/mto-users-api', () => HttpResponse.json([{name: 'users-read', description: 'Consulta', composite: false}])),
            http.get('/api/users/profiles', () => HttpResponse.json([{name: 'mto-users-admin', description: 'Todo'}])),
            http.get('/api/users/profiles/mto-users-admin', () => HttpResponse.json({
                name: 'mto-users-admin', description: 'Todo', clientRoles: [{clientId: 'mto-users-api', roles: ['users-read', 'users-delete']}],
                realmRoles: null,
            })),
        )
        const roleMembers = record('get', '/api/users/roles/clients/mto-users-api/users-read/users', () => HttpResponse.json([ANA]))
        const profileMembers = record('get', '/api/users/profiles/mto-users-admin/users', () => HttpResponse.json([]))

        const clients = await listClients()
        await expect(listClientRoles('mto-users-api')).resolves.toEqual([{name: 'users-read', description: 'Consulta', composite: false}])
        await expect(listProfiles()).resolves.toEqual([{name: 'mto-users-admin', description: 'Todo'}])
        const admin = await getProfile('mto-users-admin')
        const holders = await listClientRoleMembers('mto-users-api', 'users-read')
        await expect(listProfileMembers('mto-users-admin', {first: 50, max: 50})).resolves.toEqual([])

        expect(clients.map(clientLabel)).toEqual(['mto-users-api', 'Configuración'])
        expect(admin).toEqual({
            name: 'mto-users-admin', description: 'Todo', realmRoles: [],
            clientRoles: [{clientId: 'mto-users-api', roles: ['users-read', 'users-delete']}],
        })
        expect(holders.map((user) => user.username)).toEqual(['ana.nueva'])
        expect(roleMembers[0].url.search).toBe('?first=0&max=50')
        expect(profileMembers[0].url.search).toBe('?first=50&max=50')
    })

    it('sacar a la persona son tres llamadas en este orden; para en la primera que falla y dice cuál, con su error', async () => {
        useToken()
        const calls = []
        const logged = (respond) => async ({request}) => {
            calls.push(`${request.method} ${new URL(request.url).pathname} ${await request.text()}`.trim())
            return respond()
        }
        server.use(
            http.patch('/api/users/:userId/enabled', logged(() => HttpResponse.json({...ANA, enabled: false}))),
            http.delete('/api/users/u-1/sessions', logged(noContent)),
            http.delete('/api/users/:userId/offline-sessions', logged(noContent)),
            http.delete('/api/users/u-2/sessions', logged(() => HttpResponse.json(
                {status: 503, title: 'Service Unavailable', detail: 'Keycloak no responde', errorCode: 'KC-503', correlationId: 'corr-kc'},
                {status: 503, headers: {'Content-Type': 'application/problem+json', 'Retry-After': '10'}},
            ))),
        )

        const out = await takeOut('u-1')
        const halfway = await takeOut('u-2')

        expect(TAKE_OUT_STEPS).toEqual(['disable', 'sessions', 'offline'])
        expect(out).toEqual({done: ['disable', 'sessions', 'offline'], failed: null, error: null})
        expect(calls).toEqual([
            'PATCH /api/users/u-1/enabled {"enabled":false}', 'DELETE /api/users/u-1/sessions', 'DELETE /api/users/u-1/offline-sessions',
            'PATCH /api/users/u-2/enabled {"enabled":false}', 'DELETE /api/users/u-2/sessions',
        ])
        expect(halfway).toMatchObject({done: ['disable'], failed: 'sessions'})
        expect(halfway.error).toBeInstanceOf(UnavailableError)
        expect(halfway.error.code).toBe('KC-503')
        expect(halfway.error.retryAfterSeconds).toBe(10)
        expect(errorMessage(halfway.error)).toBe('El servicio no está disponible ahora mismo. Inténtalo en 10 s.')
    })

    it('una cuenta de servicio la dice el servicio; sin la clave (un servicio anterior) no lo es, aunque se llame como una', async () => {
        useToken()
        const SVC = {id: 'u-svc', username: 'service-account-mto-stock-svc', enabled: true, serviceAccount: true}
        server.use(
            http.get('/api/users/u-svc', () => HttpResponse.json(SVC)),
            http.get('/api/users/u-old', () => HttpResponse.json({id: 'u-old', username: 'service-account-mto-stock-svc', enabled: true})),
        )

        const account = await getUser('u-svc')
        const fromOlderService = await getUser('u-old')

        expect(account.serviceAccount).toBe(true)
        expect(isServiceAccount(account)).toBe(true)
        expect(isServiceAccount(fromOlderService)).toBe(false)
        expect([{...ANA, serviceAccount: false}, {...ANA, serviceAccount: 'true'}, ANA, null, undefined].map(isServiceAccount))
            .toEqual([false, false, false, false, false])
    })

    it('uno mismo es el usuario cuyo id es el sub del token; sin sub, nadie', () => {
        const session = buildSession(fakeAccessToken({username: 'ana.nueva'}))

        expect(session.userId).toBe('sub-ana.nueva')
        expect(isSelf({id: 'sub-ana.nueva', username: 'otro.nombre'}, session)).toBe(true)
        // Lo que decide es el id, no el nombre de usuario.
        expect(isSelf({id: 'u-1', username: 'ana.nueva'}, session)).toBe(false)
        expect(isSelf({id: undefined}, {userId: undefined})).toBe(false)
        expect(isSelf({id: ''}, {userId: ''})).toBe(false)
        expect(isSelf(null, session)).toBe(false)
        expect(isSelf(ANA, null)).toBe(false)
        expect(buildSession('esto.no-es.un-jwt').userId).toBeNull()
    })

    it('el prefijo de las cuentas de servicio está reservado en un alta, sin distinguir mayúsculas', () => {
        expect(SERVICE_ACCOUNT_PREFIX).toBe('service-account-')
        expect(['service-account-x', 'Service-Account-x', ' SERVICE-ACCOUNT-', 'service-account-'].map(isReservedUsername))
            .toEqual([true, true, true, true])
        expect(['service-account', 'ana', 'mi-service-account-x', '', null, undefined].map(isReservedUsername))
            .toEqual([false, false, false, false, false, false])
    })

    it('lo que no se ofrece sobre un usuario: nada de escritura en una cuenta de servicio; en uno mismo, ni desactivar, ni borrar, ni sacar, ni permisos', () => {
        const session = buildSession(fakeAccessToken({username: 'ana.nueva'}))
        const flags = (limits) => ({
            readOnly: limits.readOnly, self: limits.self, canModify: limits.canModify, canDisable: limits.canSetEnabled(false),
            canEnable: limits.canSetEnabled(true), canDelete: limits.canDelete, canTakeOut: limits.canTakeOut,
            canChangePermissions: limits.canChangePermissions,
        })

        expect(flags(targetLimits(ANA, session))).toEqual({
            readOnly: false, self: false, canModify: true, canDisable: true, canEnable: true, canDelete: true, canTakeOut: true,
            canChangePermissions: true,
        })
        expect(flags(targetLimits({...ANA, serviceAccount: true}, session))).toEqual({
            readOnly: true, self: false, canModify: false, canDisable: false, canEnable: false, canDelete: false, canTakeOut: false,
            canChangePermissions: false,
        })
        expect(flags(targetLimits({...ANA, id: 'sub-ana.nueva'}, session))).toEqual({
            readOnly: false, self: true, canModify: true, canDisable: false, canEnable: true, canDelete: false, canTakeOut: false,
            canChangePermissions: false,
        })
    })

    it('los dos 403 de «sobre quién no se actúa» llegan tipados con su código, por el alias errorCode', async () => {
        useToken()
        const forbidden = (errorCode, detail) => () => HttpResponse.json(
            {status: 403, title: 'Forbidden', detail, errorCode, correlationId: 'corr-403'},
            {status: 403, headers: {'Content-Type': 'application/problem+json'}},
        )
        server.use(
            http.patch('/api/users/u-svc/enabled', forbidden('USR-SVC-403',
                'User service-account-mto-stock-svc is the service account of a client: it is read-only through this API')),
            http.post('/api/users', forbidden('USR-SVC-403',
                "Usernames starting with service-account- are reserved for the service accounts of the realm's clients")),
            http.delete('/api/users/u-me', forbidden('USR-SELF-403', 'You cannot delete your own account: it has to be done by another administrator')),
            http.put('/api/users/u-me/profiles/mto-users-admin', forbidden('USR-SELF-403',
                'You cannot change your own profiles: it has to be done by another administrator')),
        )

        const onServiceAccount = await setUserEnabled('u-svc', false).catch((error) => error)
        const reserved = await createUser({username: 'service-account-nuevo'}).catch((error) => error)
        const deletingMyself = await deleteUser('u-me').catch((error) => error)
        const ownProfile = await assignProfile('u-me', 'mto-users-admin').catch((error) => error)

        for (const error of [onServiceAccount, reserved, deletingMyself, ownProfile]) {
            expect(error).toBeInstanceOf(ForbiddenError)
            expect(error.reference).toBe('corr-403')
        }
        expect([onServiceAccount.code, reserved.code, deletingMyself.code, ownProfile.code])
            .toEqual(['USR-SVC-403', 'USR-SVC-403', 'USR-SELF-403', 'USR-SELF-403'])
        expect(errorMessage(reserved)).toBe('Una cuenta de servicio no se modifica desde aquí. '
            + "Usernames starting with service-account- are reserved for the service accounts of the realm's clients")
        expect(errorMessage(deletingMyself)).toBe('Nadie cambia sus propios permisos ni se saca a sí mismo: tiene que hacerlo otra persona. '
            + 'You cannot delete your own account: it has to be done by another administrator')
    })

    it('una acción requerida se nombra si se conoce; una que el servicio estrene se enseña tal cual y no se ofrece', () => {
        expect(requiredActionLabel('UPDATE_PASSWORD')).toBe('Cambiar la contraseña')
        expect(requiredActionLabel('CUSTOM_ACTION')).toBe('CUSTOM_ACTION')
        expect(requiredActionLabel(null)).toBe('')
        expect(REQUIRED_ACTION.selectable().map((option) => option.value))
            .toEqual(['UPDATE_PASSWORD', 'VERIFY_EMAIL', 'UPDATE_PROFILE', 'CONFIGURE_TOTP', 'TERMS_AND_CONDITIONS'])
    })
})

describe('stock/*.js: el almacén de mto-stock', () => {
    const MAT = '1a2b3c4d-0000-4000-8000-000000000001'
    const WH = '1a2b3c4d-0000-4000-8000-000000000002'
    const WH2 = '1a2b3c4d-0000-4000-8000-000000000003'
    const PRJ = '1a2b3c4d-0000-4000-8000-000000000004'
    const RES = '1a2b3c4d-0000-4000-8000-000000000005'
    const ASM = '1a2b3c4d-0000-4000-8000-000000000006'
    const AUDIT = {createdAt: '2026-09-01T08:00:00Z', updatedAt: '2026-09-02T08:00:00Z', createdBy: 'almacen.responsable', updatedBy: 'almacen.operario'}
    const MATERIAL = {id: MAT, code: 'MAT-001', name: 'Hilo de contacto', unitOfMeasure: 'm', active: true}
    const WAREHOUSE = {id: WH, code: 'WH-001', name: 'Central', active: true}
    const PROJECT = {id: PRJ, code: 'EP-42', name: 'Tramo', active: true}
    const MOVEMENT = {
        id: 'mv-1', type: 'OUTPUT', quantity: 3, signedQuantity: -3, material: MATERIAL, warehouse: WAREHOUSE, supplier: null,
        project: PROJECT, reservation: null, relatedMovement: null, occurredAt: '2026-09-10T10:00:00Z', externalReference: 'OT-7',
        notes: null, audit: AUDIT,
    }
    const page = (content, {number = 0, size = 50, totalElements = content.length} = {}) => ({
        content, page: {number, size, totalElements, totalPages: Math.ceil(totalElements / size), first: number === 0, last: true},
    })
    const json = (request) => JSON.parse(request.body)
    const created = (body) => HttpResponse.json(body, {status: 201, headers: {Location: '/api/v1/inventory/x/1'}})

    it('un catálogo pide search, active y el Pageable de Spring (desde 0), siempre con su orden y el id para desempatar', async () => {
        useToken()
        const warehouses = record('get', '/api/stock/warehouses', () => HttpResponse.json(page([{...WAREHOUSE, audit: AUDIT}],
            {number: 1, size: 20, totalElements: 21})))
        const suppliers = record('get', '/api/stock/suppliers', () => HttpResponse.json(page([])))

        const central = await searchCatalogue('warehouses', {search: ' cen ', active: true, page: 2, size: 20})
        await searchCatalogue('suppliers', {active: false, sort: {field: 'name', direction: 'desc'}})
        await searchCatalogue('suppliers', {search: '   '})

        expect(warehouses[0].headers.get('authorization')).toBe('Bearer token-1')
        expect(warehouses[0].url.search).toBe('?search=cen&active=true&page=1&size=20&sort=code%2Casc&sort=id%2Casc')
        expect(suppliers.map((request) => request.url.search)).toEqual([
            '?active=false&page=0&size=50&sort=name%2Cdesc&sort=id%2Casc',
            '?page=0&size=50&sort=code%2Casc&sort=id%2Casc',
        ])
        expect(central).toMatchObject({number: 1, size: 20, totalElements: 21, totalPages: 2})
        expect(central.content[0].audit.updatedBy).toBe('almacen.operario')
        await expect(searchCatalogue('movements')).rejects.toThrow(/desconocido: movements/)
    })

    it('el alta no lleva active y la modificación sí, porque su PUT es completo; un proyecto sincronizado es de mto-configuration', async () => {
        useToken()
        const supplierPosts = record('post', '/api/stock/suppliers', () => created({id: 'sup-1', code: 'SUP-001', name: 'Rail Supplier', active: true}))
        const projectPuts = record('put', '/api/stock/projects/:id', () => HttpResponse.json({...PROJECT, code: 'PRJ-001', name: 'Renovación',
            active: false, sourceService: null, synchronizedFromMasterData: false}))
        const projectReads = record('get', '/api/stock/projects/:id', () => HttpResponse.json({...PROJECT, sourceService: 'mto-configuration',
            synchronizedFromMasterData: true, newTomorrow: 1}))
        const materialPosts = record('post', '/api/stock/materials', () => created({...MATERIAL, minimumStockLevel: 100}))
        const materialPuts = record('put', '/api/stock/materials/:id', () => HttpResponse.json({...MATERIAL, active: false}))

        const supplier = await createCatalogueEntry('suppliers', catalogueEntryBody({code: ' SUP-001 ', name: 'Rail Supplier ', active: false},
            {creating: true}))
        const retired = await updateCatalogueEntry('projects', PRJ, catalogueEntryBody({code: 'PRJ-001', name: 'Renovación', active: false},
            {creating: false}))
        const synchronizedProject = await getCatalogueEntry('projects', RES)
        await createCatalogueEntry('materials', materialBody({code: 'MAT-001', name: 'Hilo de contacto', unitOfMeasure: ' m ',
            minimumStockLevel: '100', active: true}, {creating: true}))
        await updateCatalogueEntry('materials', MAT, materialBody({code: 'MAT-001', name: 'Hilo de contacto', unitOfMeasure: 'm',
            minimumStockLevel: '12.5', active: false}, {creating: false}))

        expect(json(supplierPosts[0])).toEqual({code: 'SUP-001', name: 'Rail Supplier'})
        expect(supplier).toMatchObject({id: 'sup-1', active: true})
        expect(projectPuts[0].url.pathname).toBe(`/api/stock/projects/${PRJ}`)
        expect(json(projectPuts[0])).toEqual({code: 'PRJ-001', name: 'Renovación', active: false})
        expect(projectReads[0].url.pathname).toBe(`/api/stock/projects/${RES}`)
        expect([retired, synchronizedProject].map(isSynchronizedProject)).toEqual([false, true])
        expect(synchronizedProject.sourceService).toBe('mto-configuration')
        expect(json(materialPosts[0])).toEqual({code: 'MAT-001', name: 'Hilo de contacto', unitOfMeasure: 'm', minimumStockLevel: 100})
        expect(json(materialPuts[0])).toEqual({code: 'MAT-001', name: 'Hilo de contacto', unitOfMeasure: 'm', minimumStockLevel: 12.5,
            active: false})
    })

    it('las existencias: materiales por almacén y bajo mínimo, la lista bajo mínimo, las cifras de un material y su libro', async () => {
        useToken()
        const materials = record('get', '/api/stock/materials', () => HttpResponse.json(page([])))
        const lowStock = record('get', '/api/stock/materials/low-stock', () => HttpResponse.json(page([{...MATERIAL, minimumStockLevel: 100}])))
        const figures = record('get', '/api/stock/materials/:id/stock', () => HttpResponse.json({
            material: MATERIAL, warehouse: WAREHOUSE, onHandQuantity: 12.5, activeReservedQuantity: 2, availableQuantity: 10.5,
            minimumStockLevel: 100, lowStock: true, calculatedAt: '2026-09-21T10:00:00Z',
        }))
        const ledger = record('get', '/api/stock/materials/:id/movements', () => HttpResponse.json(page([MOVEMENT])))

        await searchCatalogue('materials', {search: 'hilo', active: true, warehouseId: WH, belowMinimum: true, size: 20})
        await searchCatalogue('materials', {belowMinimum: false})
        const below = await listLowStock({size: 20})
        await listLowStock({warehouseId: WH})
        const stock = await getMaterialStock(MAT, {warehouseId: WH})
        await getMaterialStock(MAT)
        const movements = await listMaterialMovements(MAT, {fromDay: '2026-09-01', size: 20})

        expect(materials.map((request) => request.url.search)).toEqual([
            `?search=hilo&active=true&warehouseId=${WH}&belowMinimum=true&page=0&size=20&sort=code%2Casc&sort=id%2Casc`,
            '?page=0&size=50&sort=code%2Casc&sort=id%2Casc',
        ])
        expect(lowStock.map((request) => request.url.search)).toEqual([
            '?page=0&size=20&sort=code%2Casc&sort=id%2Casc',
            `?warehouseId=${WH}&page=0&size=50&sort=code%2Casc&sort=id%2Casc`,
        ])
        expect(below.content[0].minimumStockLevel).toBe(100)
        expect(figures.map((request) => request.url.pathname + request.url.search))
            .toEqual([`/api/stock/materials/${MAT}/stock?warehouseId=${WH}`, `/api/stock/materials/${MAT}/stock`])
        expect(stock).toMatchObject({availableQuantity: 10.5, activeReservedQuantity: 2, lowStock: true, warehouse: {code: 'WH-001'}})
        expect(ledger[0].url.searchParams.get('dateFrom')).toBe(new Date(2026, 8, 1).toISOString())
        expect(ledger[0].url.searchParams.has('dateTo')).toBe(false)
        expect(ledger[0].url.searchParams.has('user')).toBe(false)
        expect(ledger[0].url.searchParams.getAll('sort')).toEqual(['occurredAt,desc', 'id,asc'])
        expect(movements.content[0]).toMatchObject({type: 'OUTPUT', signedQuantity: -3, project: {code: 'EP-42'}, supplier: null})
        expect(MOVEMENT_TYPE.label(movements.content[0].type)).toBe('Salida')
    })

    it('el libro entero pide el tipo como movementType, los días enteros y quién lo registró, y sin columna lo último primero', async () => {
        useToken()
        const searches = record('get', '/api/stock/movements', () => HttpResponse.json(page([MOVEMENT])))

        await searchMovements({
            type: 'ENTRY', warehouseId: WH, projectId: PRJ, materialId: MAT, fromDay: '2026-09-01', toDay: '2026-09-30', user: ' almacen.operario ',
            page: 3, size: 20, sort: {field: 'quantity', direction: 'asc'},
        })
        await searchMovements()

        const filters = searches[0].url.searchParams
        expect(Object.fromEntries(['movementType', 'warehouseId', 'projectId', 'materialId', 'user', 'page', 'size']
            .map((name) => [name, filters.get(name)])))
            .toEqual({movementType: 'ENTRY', warehouseId: WH, projectId: PRJ, materialId: MAT, user: 'almacen.operario', page: '2', size: '20'})
        expect(filters.get('dateFrom')).toBe(new Date(2026, 8, 1).toISOString())
        expect(filters.get('dateTo')).toBe(new Date(new Date(2026, 9, 1).getTime() - 1).toISOString())
        expect(filters.getAll('sort')).toEqual(['quantity,asc', 'id,asc'])
        expect(searches[1].url.search).toBe('?page=0&size=50&sort=occurredAt%2Cdesc&sort=id%2Casc')
    })

    it('una cantidad viaja cifra a cifra: como número si cabe exacta en coma flotante y, si no, como su texto, y vuelve como se leyó', async () => {
        useToken()
        const BIG = '1234567890123.123456'
        const exact = (quantity) => new HttpResponse(`{"id":"${RES}","quantity":${quantity},"minimumStockLevel":${quantity}}`,
            {status: 200, headers: {'Content-Type': 'application/json'}})
        const entries = record('post', '/api/stock/movements/entries', () => exact(BIG))
        const outputs = record('post', '/api/stock/movements/outputs', () => exact(BIG))
        const adjustments = record('post', '/api/stock/movements/adjustments', () => exact(BIG))
        const transfers = record('post', '/api/stock/movements/transfers', () => HttpResponse.json([]))
        const reservations = record('post', '/api/stock/reservations', () => exact(BIG))
        const updates = record('put', `/api/stock/reservations/${RES}`, () => exact(BIG))
        const materials = record('put', `/api/stock/materials/${MAT}`, () => exact(BIG))
        const assemblies = record('put', `/api/stock/assemblies/${ASM}`, () => HttpResponse.json({}))
        record('get', `/api/stock/reservations/${RES}`, () => exact(BIG))

        const entered = await registerEntry(entryRequest({materialId: MAT, warehouseId: WH, quantity: BIG}))
        await registerOutput(outputRequest({materialId: MAT, warehouseId: WH, quantity: ' 9999999999999.999999 '}))
        await registerAdjustment(adjustmentRequest({materialId: MAT, warehouseId: WH, direction: 'POSITIVE', quantity: '+0000000000001.100000'}))
        await registerTransfer(transferRequest({materialId: MAT, warehouseId: WH, targetWarehouseId: WH2, quantity: '.5'}))
        await createReservation(reservationRequest({materialId: MAT, warehouseId: WH, projectId: PRJ, quantity: '5.'}))
        // Lo leído no pasó por coma flotante, así que una modificación que no toca la cantidad la devuelve igual.
        const read = await getReservation(RES)
        await updateReservation(RES, reservationUpdateRequest({warehouseId: WH2, projectId: PRJ, quantity: read.quantity}))
        await updateCatalogueEntry('materials', MAT, materialBody({code: 'MAT-001', name: 'Hilo', unitOfMeasure: 'm', minimumStockLevel: BIG,
            active: true}, {creating: false}))
        await updateCatalogueEntry('assemblies', ASM, assemblyBody({code: 'ASM-001', name: 'Ménsula', active: true},
            [{materialId: MAT, quantity: BIG}, {materialId: WH, quantity: '2.50'}], {creating: false}))

        // El cuerpo tal como sale, sin volver a leerlo como JSON (que lo pasaría otra vez por coma flotante).
        expect(entries[0].body).toBe(`{"materialId":"${MAT}","warehouseId":"${WH}","quantity":"${BIG}"}`)
        expect(entered.quantity).toBe(BIG)
        expect(outputs[0].body).toContain('"quantity":"9999999999999.999999"')
        expect(adjustments[0].body).toContain('"quantity":1.1}')
        expect(transfers[0].body).toContain('"quantity":0.5}')
        expect(reservations[0].body).toContain('"quantity":5}')
        expect(read.quantity).toBe(BIG)
        expect(updates[0].body).toBe(`{"warehouseId":"${WH2}","projectId":"${PRJ}","quantity":"${BIG}"}`)
        expect(materials[0].body).toContain(`"minimumStockLevel":"${BIG}"`)
        expect(assemblies[0].body).toContain(`"components":[{"materialId":"${MAT}","quantity":"${BIG}"},{"materialId":"${WH}","quantity":2.5}]`)
        // Lo que no es un número no viaja nunca: ni como NaN (que JSON convierte en null) ni como texto.
        expect(() => entryRequest({materialId: MAT, warehouseId: WH, quantity: '5,4'})).toThrow(/5,4/)
        expect(() => entryRequest({materialId: MAT, warehouseId: WH, quantity: '1e3'})).toThrow(/1e3/)
    })

    it('cada movimiento va a su ruta con lo escrito: lo vacío no viaja, la fecha va en UTC y una transferencia devuelve sus dos apuntes', async () => {
        useToken()
        const entries = record('post', '/api/stock/movements/entries', () => created({...MOVEMENT, type: 'ENTRY', quantity: 10, signedQuantity: 10}))
        const outputs = record('post', '/api/stock/movements/outputs', () => created(MOVEMENT))
        const adjustments = record('post', '/api/stock/movements/adjustments', () => created({...MOVEMENT, type: 'NEGATIVE_ADJUSTMENT'}))
        const transfers = record('post', '/api/stock/movements/transfers', () => created([
            {...MOVEMENT, type: 'OUTGOING_TRANSFER'},
            {...MOVEMENT, id: 'mv-2', type: 'INCOMING_TRANSFER', signedQuantity: 3, relatedMovement: {id: 'mv-1', type: 'OUTGOING_TRANSFER'}},
        ]))

        const entered = await registerEntry(entryRequest({materialId: MAT, warehouseId: WH, quantity: '10', externalReference: '  ', notes: ''}))
        await registerOutput(outputRequest({
            materialId: MAT, warehouseId: WH, projectId: PRJ, reservationId: RES, quantity: '3', externalReference: ' OT-7 ',
            occurredAt: '2026-09-10 08:30:00',
        }))
        await registerAdjustment(adjustmentRequest({materialId: MAT, warehouseId: WH, direction: 'NEGATIVE', quantity: '1', notes: 'Rotura'}))
        const transferred = await registerTransfer(transferRequest({materialId: MAT, warehouseId: WH, targetWarehouseId: WH2, quantity: '3'}))

        expect(json(entries[0])).toEqual({materialId: MAT, warehouseId: WH, quantity: 10})
        expect(entered.signedQuantity).toBe(10)
        expect(json(outputs[0])).toEqual({
            materialId: MAT, warehouseId: WH, projectId: PRJ, reservationId: RES, quantity: 3,
            occurredAt: new Date(2026, 8, 10, 8, 30).toISOString(), externalReference: 'OT-7',
        })
        expect(json(adjustments[0])).toEqual({materialId: MAT, warehouseId: WH, direction: 'NEGATIVE', quantity: 1, notes: 'Rotura'})
        expect(json(transfers[0])).toEqual({materialId: MAT, sourceWarehouseId: WH, targetWarehouseId: WH2, quantity: 3})
        expect(transferred.map((movement) => movement.type)).toEqual(['OUTGOING_TRANSFER', 'INCOMING_TRANSFER'])
        expect(transferred[1].relatedMovement.type).toBe('OUTGOING_TRANSFER')
        expect(() => adjustmentRequest({materialId: MAT, warehouseId: WH, direction: 'SIDEWAYS', quantity: '1'})).toThrow(/Sentido/)
        expect(ADJUSTMENT_DIRECTIONS.map((direction) => direction.value)).toEqual(['POSITIVE', 'NEGATIVE'])
    })

    it('una reserva: el alta, la modificación sin material, cancelar con un DELETE que la devuelve, y liberar y consumir con POST sin cuerpo', async () => {
        useToken()
        const reservation = (status, releasedAt = null) => ({
            id: RES, material: MATERIAL, warehouse: WAREHOUSE, project: PROJECT, quantity: 2, status, reservedAt: '2026-09-10T10:00:00Z',
            releasedAt, active: status === 'ACTIVE', audit: AUDIT,
        })
        const posts = record('post', '/api/stock/reservations', () => created(reservation('ACTIVE')))
        const puts = record('put', '/api/stock/reservations/:id', () => HttpResponse.json({...reservation('ACTIVE'), quantity: 3}))
        const deletes = record('delete', '/api/stock/reservations/:id', () => HttpResponse.json(reservation('CANCELLED', '2026-09-11T10:00:00Z')))
        const releases = record('post', '/api/stock/reservations/:id/release', () => HttpResponse.json(reservation('RELEASED', '2026-09-11T10:00:00Z')))
        const consumes = record('post', '/api/stock/reservations/:id/consume', () => HttpResponse.json(reservation('CONSUMED', '2026-09-11T10:00:00Z')))
        const searches = record('get', '/api/stock/reservations', () => HttpResponse.json(page([reservation('ACTIVE')], {size: 20})))

        const reserved = await createReservation(reservationRequest({materialId: MAT, warehouseId: WH, projectId: PRJ, quantity: '2'}))
        await createReservation(reservationRequest({materialId: MAT, warehouseId: WH, projectId: PRJ, quantity: '2', reservedAt: '2026-09-10 12:00:00'}))
        const updated = await updateReservation(RES, reservationUpdateRequest({warehouseId: WH2, projectId: PRJ, quantity: '3'}))
        const cancelled = await cancelReservation(RES)
        const released = await releaseReservation(RES)
        const consumed = await consumeReservation(RES)
        const active = await searchReservations({warehouseId: WH, status: 'ACTIVE', size: 20})
        await searchReservations({sort: {field: 'status', direction: 'desc'}})

        expect(json(posts[0])).toEqual({materialId: MAT, warehouseId: WH, projectId: PRJ, quantity: 2})
        expect(json(posts[1]).reservedAt).toBe(new Date(2026, 8, 10, 12).toISOString())
        expect(json(puts[0])).toEqual({warehouseId: WH2, projectId: PRJ, quantity: 3})
        expect([deletes, releases, consumes].map((requests) => [requests[0].url.pathname, requests[0].body])).toEqual([
            [`/api/stock/reservations/${RES}`, ''],
            [`/api/stock/reservations/${RES}/release`, ''],
            [`/api/stock/reservations/${RES}/consume`, ''],
        ])
        expect([reserved, updated, cancelled, released, consumed].map((result) => result.status))
            .toEqual(['ACTIVE', 'ACTIVE', 'CANCELLED', 'RELEASED', 'CONSUMED'])
        expect([reserved, cancelled, released, consumed].map(isActiveReservation)).toEqual([true, false, false, false])
        expect(searches.map((request) => request.url.search)).toEqual([
            `?warehouseId=${WH}&status=ACTIVE&page=0&size=20&sort=reservedAt%2Cdesc&sort=id%2Casc`,
            '?page=0&size=50&sort=status%2Cdesc&sort=id%2Casc',
        ])
        expect(active.content[0].material.name).toBe('Hilo de contacto')
    })

    it('un conjunto lleva su lista de materiales entera; su disponibilidad se pide en un almacén y marca el componente que limita', async () => {
        useToken()
        const assembly = {
            id: ASM, code: 'ASM-001', name: 'Ménsula', active: true, components: [{id: 'c-1', material: MATERIAL, quantity: 2, audit: AUDIT}],
            audit: AUDIT,
        }
        const posts = record('post', '/api/stock/assemblies', () => created(assembly))
        const puts = record('put', '/api/stock/assemblies/:id', () => HttpResponse.json(assembly))
        const availability = record('get', '/api/stock/assemblies/:id/availability', () => HttpResponse.json({
            assembly: {id: ASM, code: 'ASM-001', name: 'Ménsula', active: true}, warehouse: WAREHOUSE, availableQuantity: 5,
            components: [{
                material: MATERIAL, requiredQuantityPerAssembly: 2, onHandQuantity: 12, activeReservedQuantity: 2, availableQuantity: 10,
                producibleAssemblyQuantity: 5, limitingComponent: true,
            }],
            calculatedAt: '2026-09-21T10:00:00Z',
        }))

        const made = await createCatalogueEntry('assemblies', assemblyBody({code: 'ASM-001', name: 'Ménsula'}, [{materialId: MAT, quantity: '2'}],
            {creating: true}))
        await updateCatalogueEntry('assemblies', ASM, assemblyBody({code: 'ASM-001', name: 'Ménsula', active: true},
            [{materialId: MAT, quantity: '2.5'}, {materialId: 'm-2', quantity: 4}], {creating: false}))
        const result = await getAssemblyAvailability(made.id, WH)

        expect(json(posts[0])).toEqual({code: 'ASM-001', name: 'Ménsula', components: [{materialId: MAT, quantity: 2}]})
        expect(json(puts[0])).toEqual({code: 'ASM-001', name: 'Ménsula', active: true,
            components: [{materialId: MAT, quantity: 2.5}, {materialId: 'm-2', quantity: 4}]})
        expect(availability[0].url.pathname + availability[0].url.search).toBe(`/api/stock/assemblies/${ASM}/availability?warehouseId=${WH}`)
        expect(result).toMatchObject({availableQuantity: 5, warehouse: {name: 'Central'}})
        expect(result.components[0].limitingComponent).toBe(true)
        expect(() => getAssemblyAvailability(ASM, null)).toThrow(/almacen/)
        expect(availability).toHaveLength(1)
    })

    it('el historial de una fila pide page y size sin sort, la más reciente primero; sin revisiones es un 404', async () => {
        useToken()
        const revision = {
            revision: {revision: 3, revisionAt: '2026-09-02T08:00:00Z', operation: 'UPDATED', author: 'almacen.operario', source: 'HTTP', correlationId: 'c-1'},
            entity: {...MATERIAL, minimumStockLevel: 100, audit: {createdAt: null, updatedAt: null, createdBy: null, updatedBy: null}},
        }
        const materialRevisions = record('get', '/api/stock/materials/:id/revisions', () => HttpResponse.json(page([revision],
            {size: 10, totalElements: 3})))
        const reservationRevisions = record('get', '/api/stock/reservations/:id/revisions', () => HttpResponse.json({
            status: 404, error: 'NOT_FOUND', message: `No revisions found for reservation ${RES}`, errorCode: 'RES-404', validationErrors: [],
        }, {status: 404}))

        const history = await listRevisions(catalogueRevisionsPath('materials', MAT), {page: 1, size: 10})
        const none = await failure(listRevisions(reservationRevisionsPath(RES)))

        expect(materialRevisions[0].url.search).toBe('?page=0&size=10')
        expect(history.totalElements).toBe(3)
        expect(history.content[0].revision).toMatchObject({revision: 3, operation: 'UPDATED', author: 'almacen.operario', source: 'HTTP'})
        expect(REVISION_OPERATION.label(history.content[0].revision.operation)).toBe('Modificación')
        expect(reservationRevisions[0].url.pathname).toBe(`/api/stock/reservations/${RES}/revisions`)
        expect(reservationRevisions[0].url.searchParams.get('size')).toBe(String(REVISIONS_PAGE_SIZE))
        expect(none).toBeInstanceOf(NotFoundError)
        expect(catalogueRevisionsPath('assemblies', ASM)).toBe(`/api/stock/assemblies/${ASM}/revisions`)
    })

    it('el origen de una reserva y de un movimiento: se filtra como originCode, recortado, y dice a dónde lleva', async () => {
        useToken()
        const ORDER = {type: 'MAINTENANCE_ORDER', id: '3c3c3c3c-0000-4000-8000-000000000001', code: 'MO-000012'}
        const REPORT = {type: 'PRODUCTION_REPORT', id: '3c3c3c3c-0000-4000-8000-000000000002', code: 'PR-000003'}
        const ELSEWHERE = {type: 'FIELD_POSSESSION', id: '3c3c3c3c-0000-4000-8000-000000000003', code: 'PO-000007'}
        const {origin: _none, ...olderMovement} = {...MOVEMENT, id: 'mv-old'}
        const movements = record('get', '/api/stock/movements', () => HttpResponse.json(page([
            {...MOVEMENT, origin: ORDER}, {...MOVEMENT, id: 'mv-2', origin: REPORT}, {...MOVEMENT, id: 'mv-3', origin: ELSEWHERE},
            {...MOVEMENT, id: 'mv-4', origin: null}, olderMovement,
        ])))
        const reservations = record('get', '/api/stock/reservations', () => HttpResponse.json(page([
            {id: RES, material: MATERIAL, warehouse: WAREHOUSE, project: PROJECT, quantity: 2, status: 'ACTIVE', audit: AUDIT, origin: ORDER},
        ])))

        const ledger = await searchMovements({originCode: ' MO-000012 '})
        await searchMovements({originCode: '   '})
        const reserved = await searchReservations({originCode: ' MO-000012 ', status: 'ACTIVE'})
        await searchReservations({originCode: ''})

        expect(movements[0].url.search).toBe('?originCode=MO-000012&page=0&size=50&sort=occurredAt%2Cdesc&sort=id%2Casc')
        expect(movements[1].url.searchParams.has('originCode')).toBe(false)
        expect(reservations[0].url.search).toBe('?status=ACTIVE&originCode=MO-000012&page=0&size=50&sort=reservedAt%2Cdesc&sort=id%2Casc')
        expect(reservations[1].url.searchParams.has('originCode')).toBe(false)

        // El origen se lee como llega: {type, id, code}, null, o sin la clave (un mto-stock anterior).
        expect(ledger.content.map((movement) => movement.origin)).toEqual([ORDER, REPORT, ELSEWHERE, null, undefined])
        expect(reserved.content[0].origin).toEqual(ORDER)
        expect(ledger.content.map((movement) => originCode(movement.origin))).toEqual(['MO-000012', 'PR-000003', 'PO-000007', '', ''])
        expect(ledger.content.map((movement) => originTarget(movement.origin))).toEqual([
            {kind: 'MAINTENANCE_ORDER', id: ORDER.id}, {kind: 'PRODUCTION_REPORT', id: REPORT.id}, null, null, null,
        ])
        // Un tipo conocido sin id no lleva a ningún sitio, y un código en blanco no se enseña.
        expect(originTarget({type: 'MAINTENANCE_ORDER', id: null, code: 'MO-000001'})).toBeNull()
        expect(originTarget({type: 'MAINTENANCE_ORDER', id: '', code: 'MO-000001'})).toBeNull()
        expect(originCode({type: 'MAINTENANCE_ORDER', id: ORDER.id, code: '  '})).toBe('')
        expect(originCode({type: 'MAINTENANCE_ORDER', id: ORDER.id})).toBe('')
        expect(ORIGIN_TYPE.label('MAINTENANCE_ORDER')).toBe('Orden de mantenimiento')
        expect(ORIGIN_TYPE.label('PRODUCTION_REPORT')).toBe('Parte de producción')
        expect(ORIGIN_TYPE.parse('FIELD_POSSESSION')).toBe(UNKNOWN)
    })

    it('un valor que mto-stock estrene se lee como «Desconocido», no se ofrece y una reserva desconocida no está activa', async () => {
        useToken()
        record('get', '/api/stock/movements', () => HttpResponse.json(page([MOVEMENT, {...MOVEMENT, id: 'mv-9', type: 'RETURN_TO_SUPPLIER'}])))

        const ledger = await searchMovements()

        expect(ledger.content.map((movement) => movement.type)).toEqual(['OUTPUT', 'RETURN_TO_SUPPLIER'])
        expect(ledger.content.map((movement) => MOVEMENT_TYPE.label(movement.type))).toEqual(['Salida', 'Desconocido'])
        expect(MOVEMENT_TYPE.parse('RETURN_TO_SUPPLIER')).toBe(UNKNOWN)
        expect(MOVEMENT_TYPE.selectable().map((option) => option.value)).toEqual(['ENTRY', 'OUTPUT', 'POSITIVE_ADJUSTMENT',
            'NEGATIVE_ADJUSTMENT', 'INCOMING_TRANSFER', 'OUTGOING_TRANSFER'])
        expect(RESERVATION_STATUS.label('EXPIRED')).toBe('Desconocido')
        expect(isActiveReservation({status: 'EXPIRED', active: true})).toBe(false)
        expect(isActiveReservation(null)).toBe(false)
        expect(RESERVATION_STATUS.selectable().map((option) => option.value)).toEqual(['ACTIVE', 'RELEASED', 'CONSUMED', 'CANCELLED'])
        expect(REVISION_OPERATION.label('RESTORED')).toBe('Desconocido')
        expect(REVISION_OPERATION.selectable().map((option) => option.value)).toEqual(['CREATED', 'UPDATED', 'DELETED'])
    })

    it('el JSON de error de mto-stock se lee por sus alias, y cada código se dice como en el backoffice', async () => {
        useToken()
        record('post', '/api/stock/materials', () => HttpResponse.json({
            timestamp: '2026-09-21T10:00:00Z', status: 400, error: 'BAD_REQUEST', message: 'Request validation failed.',
            path: '/api/v1/inventory/materials', method: 'POST', errorCode: 'REQ-VALIDATION', correlationId: 'corr-s1',
            validationErrors: [{field: 'code', message: 'must not be blank'}],
        }, {status: 400, headers: {'X-Correlation-Id': 'corr-s1'}}))
        record('post', '/api/stock/movements/outputs', () => HttpResponse.json({
            status: 409, error: 'CONFLICT', message: `Insufficient stock for material ${MAT} in warehouse ${WH}: requested 5, available 2`,
            errorCode: 'STK-001', correlationId: null, validationErrors: [],
        }, {status: 409}))
        record('post', '/api/stock/reservations/:id/release', () => HttpResponse.json({
            status: 422, error: 'UNPROCESSABLE_CONTENT', message: 'Only active reservations can be changed', errorCode: 'RES-001', validationErrors: [],
        }, {status: 422}))
        record('post', '/api/stock/suppliers', () => HttpResponse.json({
            status: 409, error: 'CONFLICT', message: 'Supplier code already exists: SUP-001', errorCode: 'SUP-409', validationErrors: [],
        }, {status: 409}))

        const validation = await failure(createCatalogueEntry('materials', {code: '', name: 'Hilo', unitOfMeasure: 'm', minimumStockLevel: 1}))
        const insufficient = await failure(registerOutput({materialId: MAT, warehouseId: WH, quantity: 5}))
        const rule = await failure(releaseReservation(RES))
        const repeated = await failure(createCatalogueEntry('suppliers', {code: 'SUP-001', name: 'Otro'}))

        expect(validation).toBeInstanceOf(ValidationError)
        expect(validation).toMatchObject({status: 400, code: 'REQ-VALIDATION', reference: 'corr-s1'})
        expect(validation.problem).toMatchObject({title: 'BAD_REQUEST', detail: 'Request validation failed.'})
        expect(validation.fieldErrors).toEqual([{field: 'code', code: null, message: 'must not be blank'}])
        expect(insufficient).toBeInstanceOf(ConflictError)
        expect(errorMessage(insufficient)).toMatch(/^No hay stock disponible suficiente\. .*requested 5, available 2$/)
        expect(rule).toBeInstanceOf(ValidationError)
        expect(rule).toMatchObject({status: 422, code: 'RES-001'})
        expect(errorMessage(rule)).toBe('La operación no es posible. Only active reservations can be changed')
        expect(errorMessage(repeated)).toBe('Ya existe otro con ese código.')
    })

    it('cómo se nombra una referencia y cómo viajan una cantidad y un texto opcional', () => {
        expect(codeAndName('MAT-001', 'Hilo')).toBe('MAT-001 - Hilo')
        expect(codeAndName('MAT-001', ' ')).toBe('MAT-001')
        expect(codeAndName(null, 'Hilo')).toBe('Hilo')
        expect(referenceLabel(null)).toBe('')
        expect(summaryOf({...MATERIAL, minimumStockLevel: 100, audit: AUDIT})).toEqual(MATERIAL)
        expect(summaryOf({...WAREHOUSE, audit: AUDIT})).toEqual(WAREHOUSE)
        expect([toQuantity(' 12.5 '), toQuantity(''), toQuantity(null), toQuantity(3)]).toEqual([12.5, null, null, 3])
        expect([textOrNull('  '), textOrNull(' OT-7 '), textOrNull(null)]).toEqual([null, 'OT-7', null])
        expect(withoutNulls({a: 1, b: null, c: undefined, d: false, e: 0})).toEqual({a: 1, d: false, e: 0})
    })
})

describe('maintenance/*.js: el mantenimiento de mto-maintenance', () => {
    const BASE = '/api/maintenance'
    const ORDER = '2b3c4d5e-0000-4000-8000-000000000001'
    const ASSET = '2b3c4d5e-0000-4000-8000-000000000002'
    const TEAM = '2b3c4d5e-0000-4000-8000-000000000003'
    const TASK = '2b3c4d5e-0000-4000-8000-000000000050'
    const ITEM = '2b3c4d5e-0000-4000-8000-000000000051'
    const SHIFT = '2b3c4d5e-0000-4000-8000-000000000060'
    const DISCONNECTOR = '2b3c4d5e-0000-4000-8000-000000000061'
    const INSPECTION = '2b3c4d5e-0000-4000-8000-000000000070'
    const DEFECT = '2b3c4d5e-0000-4000-8000-000000000071'
    const LINE = '2b3c4d5e-0000-4000-8000-000000000080'
    const MAT = '2b3c4d5e-0000-4000-8000-000000000090'
    const WH = '2b3c4d5e-0000-4000-8000-000000000091'
    const PROJECT = '2b3c4d5e-0000-4000-8000-000000000092'
    const SECTION = {id: ASSET, code: 'TS-0001', name: 'Tramo 12', type: 'TRACK_SECTION', trackId: 12, startKp: 12.1, endKp: 13.45,
        sectioning: null, enabled: true}
    const TEAM_SUMMARY = {id: TEAM, code: 'EQ-01', name: 'Brigada norte', baseName: 'Base Norte'}
    const AUDIT = {createdAt: '2026-09-20T08:00:00Z', updatedAt: null, createdBy: 'mantenimiento.responsable', updatedBy: null}
    const order = (status, extra = {}) => ({
        id: ORDER, code: 'MO-000001', title: 'Revisión tramo 12', type: 'PREVENTIVE', status, priority: 'HIGH', asset: SECTION,
        executionPackageId: 3, trackId: 12, plannedDate: '2026-09-14', team: TEAM_SUMMARY, assignedUser: 'mantenimiento.tecnico',
        description: null, closingNotes: null, stockProjectId: null, taskCount: 10, completedTaskCount: 3, estimatedMinutes: 450,
        estimatedShifts: 2, audit: AUDIT, version: 3, ...extra,
    })
    const task = (status, extra = {}) => ({
        id: TASK, orderId: ORDER, sequence: 3, description: 'Perfil 12-2.27', status, assignedUser: null,
        asset: {id: ASSET, code: 'PRF-0001', name: '12-2.27', type: 'PROFILE', trackId: 12, startKp: 12.27, endKp: 12.27, sectioning: 'S-3',
            enabled: true},
        shiftId: null, notes: null, defectsFound: null, taskTypeCodes: ['RG-01', 'RG-04'],
        checkItems: [{id: ITEM, code: 'P-01', label: 'Altura del hilo', unit: 'mm', minValue: 5300, maxValue: 5700, measuredValue: null,
            adjusted: null, valueAfterAdjustment: null, itemResult: null, notes: null, orderIndex: 1, outOfRange: false, version: 1}],
        version: 2, ...extra,
    })
    const shift = (status, extra = {}) => ({
        id: SHIFT, code: 'SH-000001', shiftDate: '2026-10-05', team: TEAM_SUMMARY, baseName: 'Base Norte', vehicle: 'DR-2',
        possessionType: 'FULL', plannedStart: '2026-10-05T21:30:00Z', plannedEnd: '2026-10-06T04:30:00Z', actualStart: null, actualEnd: null,
        voltageCutoffAt: null, netWorkMinutes: null, blockingDisconnectors: [{id: DISCONNECTOR, code: 'DIS-0005', name: 'HSA-NS5',
            type: 'DISCONNECTOR', trackId: 12, startKp: 12, endKp: 12, sectioning: null, enabled: true}],
        earthingPoints: 'P12-3, P12-9', parkingPlace: 'Apartadero km 11', executionPackageId: 3, trackIds: [12, 13], startKp: 12, endKp: 14,
        personnel: '4 operarios', measurementEquipment: null, status, observations: null, version: 5, ...extra,
    })
    const line = (status, extra = {}) => ({
        id: LINE, orderId: ORDER, taskId: null, materialId: MAT, materialCode: 'MAT-001', materialDescriptionSnapshot: 'Hilo de contacto',
        warehouseId: WH, plannedQuantity: 4, consumedQuantity: 0, unit: 'm', allowOverConsumption: false,
        stockReservationId: status === 'RESERVED' ? '2b3c4d5e-0000-4000-8000-000000000093' : null, stockSyncStatus: status,
        stockSyncError: null, stockRequestInDoubt: null, version: 2, ...extra,
    })
    const page = (content, {number = 0, size = 50, totalElements = content.length} = {}) => ({
        content, page: {number, size, totalElements, totalPages: Math.ceil(totalElements / size), first: number === 0, last: true},
    })
    const maintenanceError = (status, errorCode, message, validationErrors = [], extra = {}) => HttpResponse.json({
        timestamp: '2026-09-26T10:00:00Z', status, error: 'ERROR', message, path: '/api/v1/maintenance/x', method: 'GET', errorCode,
        correlationId: null, validationErrors, ...extra,
    }, {status})
    const json = (request) => (request.body ? JSON.parse(request.body) : null)

    afterEach(() => {
        delete URL.createObjectURL
        delete URL.revokeObjectURL
    })

    it('las órdenes se piden con sus filtros, la más reciente primero y el id para desempatar; un valor nuevo se lee como desconocido', async () => {
        useToken()
        const lists = record('get', `${BASE}/orders`, () => HttpResponse.json(page([order('IN_PROGRESS'),
            order('ON_HOLD', {id: 'otra', code: 'MO-000002', priority: 'SOMEDAY'})], {number: 1, totalElements: 52})))
        const reads = record('get', `${BASE}/orders/:id`, () => HttpResponse.json(order('IN_PROGRESS')))

        const result = await searchOrders({status: 'IN_PROGRESS', type: 'PREVENTIVE', assetType: 'TRACK_SECTION', trackId: 12,
            plannedFrom: '2026-09-01', plannedTo: '2026-09-30', assignedUser: '  ', teamId: TEAM, code: ' MO-0000 ', page: 2,
            sort: {field: 'plannedDate', direction: 'asc'}})
        await searchOrders()
        const one = await getOrder(ORDER)

        expect(lists[0].headers.get('authorization')).toBe('Bearer token-1')
        expect(lists[0].url.search).toBe(`?status=IN_PROGRESS&type=PREVENTIVE&assetType=TRACK_SECTION&trackId=12&plannedFrom=2026-09-01`
            + `&plannedTo=2026-09-30&teamId=${TEAM}&code=MO-0000&page=1&size=50&sort=plannedDate%2Casc&sort=id%2Casc`)
        expect(lists[1].url.search).toBe('?page=0&size=50&sort=createdAt%2Cdesc&sort=id%2Casc')
        expect(reads[0].url.pathname).toBe(`${BASE}/orders/${ORDER}`)
        expect(result).toMatchObject({number: 1, totalElements: 52})
        const [first, unknown] = result.content
        expect([assetLabel(first.asset), teamLabel(first.team), first.audit.createdBy]).toEqual(['TS-0001 - Tramo 12', 'EQ-01 - Brigada norte',
            'mantenimiento.responsable'])
        expect([ORDER_STATUS.parse(unknown.status), ORDER_STATUS.label(unknown.status), PRIORITY.label(unknown.priority)])
            .toEqual(['UNKNOWN', 'Desconocido', 'Desconocido'])
        expect(ORDER_STATUS.selectable().map((option) => option.value)).toHaveLength(6)
        expect(ORDER_STATUS.selectable().map((option) => option.value)).not.toContain('UNKNOWN')
        expect(one).toEqual(first)
    })

    it('el JSON de error de mto-maintenance se lee por los mismos alias que el de mto-stock', async () => {
        useToken()
        record('get', `${BASE}/orders`, () => maintenanceError(400, 'REQ-400', 'Invalid request parameter.',
            [{field: 'sort', message: "unknown property 'nope'"}], {correlationId: 'corr-m1'}))
        record('get', `${BASE}/orders/:id`, () => maintenanceError(404, 'ORD-404', `MaintenanceOrder with id ${ORDER} was not found`))

        const sort = await failure(searchOrders({sort: {field: 'nope', direction: 'asc'}}))
        const missing = await failure(getOrder(ORDER))

        expect(sort).toBeInstanceOf(ValidationError)
        expect(sort).toMatchObject({status: 400, code: 'REQ-400', reference: 'corr-m1'})
        expect(sort.fieldErrors).toEqual([{field: 'sort', code: null, message: "unknown property 'nope'"}])
        expect(missing).toBeInstanceOf(NotFoundError)
        expect(missing.code).toBe('ORD-404')
        expect(missing.problem.detail).toMatch(/was not found$/)
    })

    it('un merge-patch compara como conjunto lo que el servicio guarda como conjunto, y vacío es vaciarlo', () => {
        const original = {trackIds: [12, 13], taskTypeCodes: ['RG-04', 'RG-01'], blockingDisconnectorIds: ['a'], version: 5}
        const options = {fields: ['trackIds', 'taskTypeCodes', 'blockingDisconnectorIds'], setFields: ['trackIds', 'taskTypeCodes',
            'blockingDisconnectorIds'], version: 5}

        expect(buildMergePatch(original, {trackIds: ['13', '12'], taskTypeCodes: ['RG-01', 'RG-04'], blockingDisconnectorIds: ['a']}, options))
            .toBeNull()
        expect(buildMergePatch(original, {trackIds: [12], taskTypeCodes: ['RG-01', 'RG-04'], blockingDisconnectorIds: []}, options))
            .toEqual({trackIds: [12], blockingDisconnectorIds: null, version: 5})
        expect(taskPatch(task('PENDING'), {...task('PENDING'), taskTypeCodes: ['RG-04', 'RG-01']})).toBeNull()
    })

    it('los activos: la búsqueda, el alta de un tramo sin lo vacío, la modificación con lo cambiado, reactivar y desactivar', async () => {
        useToken()
        const synchronized = {...SECTION, type: 'SECTION_INSULATOR', sourceService: 'mto-configuration', enabledAtSource: true,
            disabledLocally: false, description: null, preventiveIntervalDays: 180, stationId: 4, version: 4}
        const disabledBoth = {...synchronized, id: 'otro', enabled: false, enabledAtSource: false, disabledLocally: true}
        const searches = record('get', `${BASE}/assets`, () => HttpResponse.json(page([synchronized, disabledBoth])))
        const posts = record('post', `${BASE}/assets`, () => HttpResponse.json({...SECTION, code: 'TS-0002'}, {status: 201}))
        const patches = record('patch', `${BASE}/assets/:id`, () => HttpResponse.json(synchronized))
        const deletes = record('delete', `${BASE}/assets/:id`, () => new HttpResponse(null, {status: 204}))
        const orders = record('get', `${BASE}/assets/:id/orders`, () => HttpResponse.json(page([order('COMPLETED')])))

        await searchAssets({type: 'SECTION_INSULATOR', trackId: 12, enabled: true, name: ' AS ', preventiveDueBefore: '2026-10-01T22:00:00Z'})
        await createAsset(trackSectionRequest({code: ' TS-0002 ', name: 'Tramo 13', description: '  ', executionPackageId: '3', trackId: '12',
            stationId: null, startKp: '13.45', endKp: '14.2', trackKind: 'DIVERTED'}))
        await patchAsset(ASSET, assetPatch(synchronized, {...synchronized, description: '', preventiveIntervalDays: '90', name: 'Otro'}))
        await enableAsset(synchronized)
        await disableAsset(ASSET)
        await listAssetOrders(ASSET, {size: 20})

        expect(searches[0].url.search).toBe('?type=SECTION_INSULATOR&trackId=12&enabled=true&name=AS&preventiveDueBefore=2026-10-01T22%3A00%3A00Z'
            + '&page=0&size=50&sort=trackId%2Casc&sort=startKp%2Casc&sort=id%2Casc')
        expect(json(posts[0])).toEqual({code: 'TS-0002', name: 'Tramo 13', executionPackageId: 3, trackId: 12, startKp: 13.45, endKp: 14.2,
            trackKind: 'DIVERTED'})
        expect(patches.map((request) => [request.headers.get('content-type'), json(request)])).toEqual([
            [MERGE_PATCH, {preventiveIntervalDays: 90, version: 4}],
            [MERGE_PATCH, {enabled: true, version: 4}],
        ])
        expect(deletes[0].url.pathname).toBe(`${BASE}/assets/${ASSET}`)
        expect(orders[0].url.search).toBe('?page=0&size=20&sort=createdAt%2Cdesc&sort=id%2Casc')
        expect([isSynchronizedAsset(synchronized), isDisabledAtSource(disabledBoth), isDisabledLocally(disabledBoth), canReactivate(disabledBoth)])
            .toEqual([true, true, true, false])
        expect(canReactivate({...disabledBoth, enabledAtSource: true})).toBe(true)
    })

    it('los catálogos se leen enteros; un equipo trae sus vehículos, y solo el activo de mto-resources admite trabajo nuevo', async () => {
        useToken()
        const team = {id: TEAM, code: 'EQ-01', name: 'Brigada norte', baseName: 'Base Norte', vehicle: 'DR-2', active: true,
            executionPackageIds: [3, 5], synchronizedFromResources: true,
            vehicles: [{id: 'v2', code: 'BV-02', main: false}, {id: 'v1', code: 'DR-01', main: true}, {id: 'v0', code: 'AA-00', main: false}]}
        record('get', `${BASE}/teams`, () => HttpResponse.json([team]))
        const types = record('get', `${BASE}/task-types`, () => HttpResponse.json([{code: 'RG-04', unit: 'SPAN', requiresFullPossession: true}]))
        record('get', `${BASE}/inspection-templates`, () => HttpResponse.json([{id: 't', assetType: 'PROFILE', items: [{code: 'P-01'}]}]))

        expect(await listTeams()).toEqual([team])
        await listTaskTypes({functionalGroup: 'OVERHEAD_CONDUCTORS'})
        const templates = await listInspectionTemplates()

        // El principal primero y luego por código; un servicio anterior no los manda.
        expect(teamVehiclesOf(team).map((vehicle) => vehicle.code)).toEqual(['DR-01', 'AA-00', 'BV-02'])
        expect(teamVehiclesOf({...team, vehicles: undefined})).toEqual([])
        expect([isAssignableTeam(team), isAssignableTeam({...team, active: false}), isAssignableTeam({...team, synchronizedFromResources: undefined})])
            .toEqual([true, false, false])
        // Un turno se inicia con su jefe y al menos 2 linemen.
        expect([hasCrewToStart({teamLeader: {id: 'p'}, linemen: [{}, {}]}), hasCrewToStart({teamLeader: null, linemen: [{}, {}]}),
            hasCrewToStart({teamLeader: {id: 'p'}, linemen: [{}]}), hasCrewToStart({})]).toEqual([true, false, false, false])
        expect(types[0].url.search).toBe('?functionalGroup=OVERHEAD_CONDUCTORS')
        expect(templates[0].items[0].code).toBe('P-01')
    })

    it('las plantillas de inspección se versionan y se parchean con su lockVersion, nunca con su número de versión', async () => {
        useToken()
        const item = (code, orderIndex, extra = {}) => ({id: `i-${code}`, code, label: `Punto ${code}`, unit: null, minValue: null,
            maxValue: null, requiresMeasure: false, orderIndex, ...extra})
        const audit = {createdAt: '2026-11-13T08:40:00Z', updatedAt: '2026-11-13T08:40:00Z', createdBy: 'config.responsable',
            updatedBy: 'config.responsable'}
        const active = {id: 'tpl2', assetType: 'PROFILE', version: 2, name: 'Perfil', active: true, items: [item('P-01', 1)], lockVersion: 4, audit}
        const previous = {id: 'tpl1', assetType: 'PROFILE', version: 1, name: 'Perfil', active: false, items: [], lockVersion: 5, audit}
        const old = {id: 'tpl9', assetType: 'SWITCH_HEATER', version: 1, name: 'Calefactor', active: true, items: []}
        record('get', `${BASE}/inspection-templates`, () => HttpResponse.json([active, previous, old]))
        const posts = record('post', `${BASE}/inspection-templates`, (_request, call) => {
            if (call === 1) {
                return HttpResponse.json({...active, id: 'tpl3', version: 3, lockVersion: 0}, {status: 201, headers: {Location: '/api/v1/x'}})
            }
            return call === 2
                ? maintenanceError(409, 'CON-001', 'The active template of TRACK_SECTION is not version null')
                : maintenanceError(400, 'REQ-VALIDATION', 'Validation failed', [
                    {field: 'items[1].code', message: 'must match "[A-Z0-9][A-Z0-9_.-]*"'}, {field: 'items', message: 'size must be between 1 and 100'}])
        })
        const patches = record('patch', `${BASE}/inspection-templates/:id`, (request) => (new URL(request.url).pathname.endsWith('/nope')
            ? maintenanceError(404, 'TPL-404', 'Inspection template nope was not found')
            : HttpResponse.json({...active, lockVersion: 5})))

        const templates = await listInspectionTemplates()
        const created = await createInspectionTemplate(templateRequest({
            assetType: 'PROFILE', name: '  Perfil 2027 ', replacesVersion: activeTemplateOf(templates, 'PROFILE').version,
            items: [
                {key: 7, code: ' P-02 ', label: ' Estado de la ménsula ', unit: '  ', minValue: '', maxValue: '', requiresMeasure: false,
                    orderIndex: 9, id: 'x', version: 1},
                {code: 'P-01', label: 'Altura del hilo', unit: ' mm ', minValue: '-5.5', maxValue: '5700', requiresMeasure: true},
            ],
        }))
        const conflict = await failure(createInspectionTemplate(templateRequest({
            assetType: 'TRACK_SECTION', name: 'Tramo', replacesVersion: activeTemplateOf(templates, 'TRACK_SECTION')?.version ?? null,
            items: [{code: 'T-1', label: 'Balasto', requiresMeasure: false}],
        })))
        const invalid = await failure(createInspectionTemplate({assetType: 'PROFILE', name: 'x', items: []}))
        await patchInspectionTemplate('tpl2', templateRenamePatch(active, ' Perfil 2027 '))
        await patchInspectionTemplate('tpl1', templateActivePatch(previous, false))
        const missing = await failure(patchInspectionTemplate('nope', templateActivePatch(active, true)))

        // version es el número de la versión; el bloqueo es lockVersion.
        expect(templates[0]).toMatchObject({version: 2, lockVersion: 4, audit: {createdBy: 'config.responsable'}})
        expect(templates.map(hasTemplateLock)).toEqual([true, true, false])
        expect(templates.map(isWritableTemplate)).toEqual([true, true, false])
        expect(ASSET_TYPE.label(old.assetType)).toBe('Desconocido')
        expect(templatesAreWritable(templates)).toBe(false)
        expect(templatesAreWritable([active, previous])).toBe(true)
        expect(templatesAreWritable([])).toBe(true)
        expect(isWritableTemplate({...old, lockVersion: 0})).toBe(false)
        expect(baseTemplateOf([previous, {...active, active: false}], 'PROFILE').version).toBe(2)
        expect(baseTemplateOf(templates, 'TRACK_SECTION')).toBeNull()

        expect(posts[0].headers.get('content-type')).toBe('application/json')
        expect(json(posts[0])).toStrictEqual({
            assetType: 'PROFILE', name: 'Perfil 2027', replacesVersion: 2,
            items: [
                {code: 'P-02', label: 'Estado de la ménsula', requiresMeasure: false},
                {code: 'P-01', label: 'Altura del hilo', unit: 'mm', minValue: -5.5, maxValue: 5700, requiresMeasure: true},
            ],
        })
        expect(created).toMatchObject({id: 'tpl3', version: 3, lockVersion: 0})
        expect(json(posts[1])).toStrictEqual({assetType: 'TRACK_SECTION', name: 'Tramo', items: [{code: 'T-1', label: 'Balasto', requiresMeasure: false}]})
        expect(conflict).toBeInstanceOf(ConflictError)
        expect(conflict.code).toBe('CON-001')
        expect(invalid).toBeInstanceOf(ValidationError)
        expect(invalid.fieldErrors.map((error) => error.field)).toEqual(['items[1].code', 'items'])

        expect(patches.map((request) => [request.url.pathname, request.headers.get('content-type'), json(request)])).toStrictEqual([
            [`${BASE}/inspection-templates/tpl2`, MERGE_PATCH, {name: 'Perfil 2027', lockVersion: 4}],
            [`${BASE}/inspection-templates/tpl1`, MERGE_PATCH, {active: false, lockVersion: 5}],
            [`${BASE}/inspection-templates/nope`, MERGE_PATCH, {active: true, lockVersion: 4}],
        ])
        expect(templateRenamePatch(active, ' Perfil ')).toBeNull()
        expect(missing).toBeInstanceOf(NotFoundError)
        expect(missing.code).toBe('TPL-404')
        expect(errorMessage(missing)).toBe('Esa versión de la plantilla de inspección no existe: recarga la lista.')
    })

    it('el equipo exigido de un tipo de tarea viaja como conjunto con su versión, quitarlo todo es null y lo desconocido se conserva', async () => {
        useToken()
        const type = {code: 'RG-05', requiredEquipment: ['EARTHING', 'INSULATED_PLATFORM'], version: 3}
        const patches = record('patch', `${BASE}/task-types/:code`, () => HttpResponse.json(type))

        await patchTaskType('RG-05', taskTypeEquipmentPatch(type, ['EARTHING']))

        expect(patches[0].url.pathname).toBe(`${BASE}/task-types/RG-05`)
        expect([patches[0].headers.get('content-type'), json(patches[0])]).toEqual([MERGE_PATCH, {requiredEquipment: ['EARTHING'], version: 3}])
        expect(taskTypeEquipmentPatch(type, ['INSULATED_PLATFORM', 'EARTHING'])).toBeNull()
        expect(taskTypeEquipmentPatch(type, [])).toEqual({requiredEquipment: null, version: 3})
        expect(taskTypeEquipmentPatch({code: 'RG-01', requiredEquipment: [], version: 0}, [])).toBeNull()
        expect(taskTypeEquipmentPatch({code: 'RG-06', requiredEquipment: ['CRANE_LICENCE', 'EARTHING'], version: 1}, []))
            .toEqual({requiredEquipment: ['CRANE_LICENCE'], version: 1})
        expect(TASK_EQUIPMENT.label('CRANE_LICENCE')).toBe('Desconocido')
    })

    it('el ciclo de una orden: el alta sin lo vacío, la modificación con lo cambiado y cada transición con su cuerpo', async () => {
        useToken()
        const posts = record('post', `${BASE}/orders`, () => HttpResponse.json(order('DRAFT'), {status: 201}))
        const patches = record('patch', `${BASE}/orders/:id`, () => HttpResponse.json(order('DRAFT')))
        const transitions = record('post', `${BASE}/orders/:id/:transition`, (request) => (new URL(request.url).pathname.endsWith('/start')
            ? maintenanceError(409, 'TRN-001', 'Order MO-000001 cannot be started from ASSIGNED')
            : HttpResponse.json(order('PLANNED'))))
        record('get', `${BASE}/orders/:id/history`, () => HttpResponse.json([
            {id: 'h1', previousStatus: null, newStatus: 'DRAFT', changedAt: '2026-09-20T08:00:00Z', changedBy: 'mantenimiento.tecnico'},
        ]))

        await createOrder(orderRequest({title: ' Revisión tramo 12 ', description: '', type: 'PREVENTIVE', priority: 'MEDIUM', assetId: SECTION,
            plannedDate: null, teamId: null, assignedUser: ' ', stockProjectId: null}))
        await patchOrder(ORDER, orderPatch(order('DRAFT'), {title: 'Revisión tramo 12', description: '', priority: 'MEDIUM', plannedDate: '2026-10-05',
            teamId: null, assignedUser: 'mantenimiento.tecnico', stockProjectId: null, closingNotes: ''}, {readsStock: true}))
        await transitionOrder(ORDER, 'plan', transitionRequest('plan', {plannedDate: '2026-10-05', comment: ' noche del lunes '}))
        await transitionOrder(ORDER, 'assign', transitionRequest('assign', {teamId: TEAM, assignedUser: ' ', comment: ''}))
        const refused = await failure(transitionOrder(ORDER, 'start', transitionRequest('start', {comment: ''})))
        await transitionOrder(ORDER, 'complete', transitionRequest('complete', {closingNotes: 'Sin incidencias', force: true, comment: ''}))
        await transitionOrder(ORDER, 'cancel', transitionRequest('cancel', {reason: 'Duplicada'}))
        const history = await listOrderHistory(ORDER)

        expect(json(posts[0])).toEqual({title: 'Revisión tramo 12', type: 'PREVENTIVE', priority: 'MEDIUM', assetId: ASSET})
        expect(patches[0].headers.get('content-type')).toBe(MERGE_PATCH)
        expect(json(patches[0])).toEqual({priority: 'MEDIUM', plannedDate: '2026-10-05', teamId: null, version: 3})
        expect(transitions.map((request) => [new URL(request.url.href).pathname.split('/').at(-1), json(request)])).toEqual([
            ['plan', {plannedDate: '2026-10-05', comment: 'noche del lunes'}],
            ['assign', {teamId: TEAM}],
            ['start', {}],
            ['complete', {closingNotes: 'Sin incidencias', force: true}],
            ['cancel', {reason: 'Duplicada'}],
        ])
        expect(refused).toBeInstanceOf(ConflictError)
        expect(refused.code).toBe('TRN-001')
        expect(history[0].previousStatus).toBeNull()
        expect(() => transitionOrder(ORDER, 'reopen', {})).toThrow(/desconocida/)
    })

    it('fuera de borrador una orden solo cambia lo que admite, y sin stock-read su proyecto de almacén no viaja', () => {
        const running = order('IN_PROGRESS', {stockProjectId: PROJECT})
        expect(orderPatch(running, {title: 'Otro', priority: 'CRITICAL', description: 'Nueva', closingNotes: '', plannedDate: null, teamId: null,
            stockProjectId: null}, {readsStock: true})).toEqual({priority: 'CRITICAL', description: 'Nueva', version: 3})
        const draft = order('DRAFT', {stockProjectId: PROJECT})
        const values = {title: 'Revisión tramo 12', priority: 'HIGH', plannedDate: '2026-09-14', teamId: TEAM, assignedUser: 'mantenimiento.tecnico',
            stockProjectId: null}
        expect(orderPatch(draft, values, {readsStock: true})).toEqual({stockProjectId: null, version: 3})
        expect(orderPatch(draft, values, {readsStock: false})).toBeNull()
    })

    it('las tareas de una orden: la lista en su orden, el alta, generar sin cuerpo, la modificación y cancelar con su motivo', async () => {
        useToken()
        record('get', `${BASE}/orders/:id/tasks`, () => HttpResponse.json([task('ON_HOLD', {id: 'otra', sequence: 4}), task('PENDING')]))
        const posts = record('post', `${BASE}/orders/:id/tasks`, () => HttpResponse.json(task('PENDING'), {status: 201}))
        const generates = record('post', `${BASE}/orders/:id/tasks/generate`, () => HttpResponse.json({createdTasks: 14, skippedProfiles: 2,
            totalTasks: 16, estimatedMinutes: 720, estimatedShifts: 3}))
        const patches = record('patch', `${BASE}/orders/:id/tasks/:taskId`, () => HttpResponse.json(task('PENDING')))
        const cancels = record('post', `${BASE}/orders/:id/tasks/:taskId/cancel`, () => HttpResponse.json(task('CANCELLED')))

        const listed = await listOrderTasks(ORDER)
        await createTask(ORDER, taskRequest({description: ' Revisar la ménsula ', assetId: {id: ASSET}, assignedUser: '', taskTypeCodes: ['RG-04'],
            withChecklist: true}))
        const generated = await generateTasks(ORDER, generateRequest())
        await patchTask(ORDER, TASK, taskPatch(task('PENDING', {assignedUser: 'ana'}), {description: 'Perfil 12-2.27', assignedUser: '',
            taskTypeCodes: ['RG-01'], notes: 'Falta la llave', defectsFound: ''}))
        await cancelTask(ORDER, TASK, 'Perfil desmontado')

        expect(listed.map((one) => one.sequence)).toEqual([3, 4])
        expect([isOpenTask(listed[0].status), isOpenTask(listed[1].status), TASK_STATUS.label(listed[1].status)]).toEqual([true, false, 'Desconocido'])
        expect(json(posts[0])).toEqual({description: 'Revisar la ménsula', assetId: ASSET, taskTypeCodes: ['RG-04'], withChecklist: true})
        expect(json(generates[0])).toEqual({})
        expect(generated.estimatedShifts).toBe(3)
        expect(json(patches[0])).toEqual({assignedUser: null, taskTypeCodes: ['RG-01'], notes: 'Falta la llave', version: 2})
        expect(json(cancels[0])).toEqual({reason: 'Perfil desmontado'})
    })

    it('generar de verdad va con Prefer: un 202 trae la operación, que se pregunta por su id y no por su Location; un 200 el resultado', async () => {
        useToken()
        const operation = '3c3c3c3c-0000-4000-8000-0000000000c1'
        const posts = record('post', `${BASE}/orders/${ORDER}/tasks/generate`, (request, call) => (call === 1
            ? HttpResponse.json({id: operation, kind: 'GENERATE_TASKS', status: 'QUEUED'},
                {status: 202, headers: {Location: `/api/v1/maintenance/operations/${operation}`}})
            : HttpResponse.json({createdTasks: 14, skippedProfiles: 0, totalTasks: 14, estimatedMinutes: 600, estimatedShifts: 1})))
        const reads = record('get', `${BASE}/operations/:id`, () => HttpResponse.json({id: operation, status: 'PAUSED',
            error: {status: 500, errorCode: 'OPS-410', message: 'Abandoned'}}))

        expect(await startTaskGeneration(ORDER, {})).toEqual({operation: {id: operation, kind: 'GENERATE_TASKS', status: 'QUEUED'}})
        expect((await startTaskGeneration(ORDER, {})).result.createdTasks).toBe(14)
        expect(posts.map((request) => request.headers.get('prefer'))).toEqual([GENERATION_PREFER, GENERATION_PREFER])
        const unknown = await getOperation(operation)
        expect(reads[0].url.pathname).toBe(`${BASE}/operations/${operation}`)
        expect(OPERATION_STATUS.parse(unknown.status)).toBe('UNKNOWN')
        expect(isFinishedOperation(unknown)).toBe(true)
        expect(isFinishedOperation({status: 'RUNNING'})).toBe(false)
        const failure = operationError(unknown)
        expect([failure.status, failure.code]).toEqual([500, 'OPS-410'])
        expect(errorMessage(failure)).toBe('La operación se interrumpió en el servicio (se paró la instancia que la llevaba): vuelve a lanzarla.')
        expect(errorMessage(operationError({id: operation, error: {status: 409, errorCode: 'TRN-001', message: 'Order is COMPLETED'}})))
            .toBe('El estado actual no permite esta operación. Order is COMPLETED')
        // La previsualización sigue siendo síncrona: sin Prefer.
        const previews = record('post', `${BASE}/orders/${ORDER}/tasks/generate`, () => HttpResponse.json({createdTasks: 0, dryRun: true}))
        await generateTasks(ORDER, {dryRun: true})
        expect(previews[0].headers.get('prefer')).toBeNull()
    })

    it('generar el tramo de la orden es la petición de siempre: vacía, o assetTypes con los tipos para todo', async () => {
        useToken()
        const generates = record('post', `${BASE}/orders/:id/tasks/generate`, () => HttpResponse.json({createdTasks: 3, skippedProfiles: 1,
            totalTasks: 20, estimatedMinutes: 900, estimatedShifts: 4, skippedAssets: 2}))
        const rows = [generationRow('PROFILE'), generationRow('SECTION_INSULATOR'), generationRow('DISCONNECTOR')]

        const generated = await generateTasks(ORDER, generateRequest({rows, taskTypeCodes: ['RG-03', 'RP-02'], withChecklist: true}))

        expect(json(generates[0])).toEqual({taskTypeCodes: ['RG-03', 'RP-02'], withChecklist: true,
            assetTypes: ['PROFILE', 'SECTION_INSULATOR', 'DISCONNECTOR']})
        expect(generateRequest()).toEqual({})
        expect(generateRequest({rows: [generationRow('PROFILE')], dryRun: true})).toEqual({dryRun: true})
        expect(isOrderSectionOnly(rows)).toBe(true)
        expect(skippedOf(generated)).toBe(2)
        // Un servicio que todavía no cuenta los activos: los perfiles, que es lo que contaba.
        expect(skippedOf({skippedProfiles: 1})).toBe(1)
    })

    it('generar con otros sitios del EP manda una selección por fila, con sus tipos, y la previsualización trae cada activo', async () => {
        useToken()
        const generates = record('post', `${BASE}/orders/:id/tasks/generate`, () => HttpResponse.json({createdTasks: 1, skippedProfiles: 0,
            totalTasks: 1, estimatedMinutes: 45, estimatedShifts: 1, skippedAssets: 0, createdByAssetType: {DISCONNECTOR: 1},
            skippedInOtherOrders: 0, otherOrderCodes: [], skippedOtherPackage: 0, skippedWithoutTaskTypes: 0, dryRun: true,
            assets: [{assetId: ASSET, code: 'DSC-1', name: 'HSA-NS5', type: 'DISCONNECTOR', trackId: 13, connectedTrackId: null, kp: 12.9,
                taskTypeCodes: ['RP-06'], withChecklist: false, outcome: 'CREATE', otherOrderCode: null}]}))
        const rows = [
            generationRow('PROFILE'),
            {...generationRow('PROFILE', GENERATION_SCOPE.SECTION), section: {id: 'sec-2'}},
            {...generationRow('SECTION_INSULATOR', GENERATION_SCOPE.TRACK), trackId: '13', fromKp: ' 12000.5 ', toKp: ''},
            {...generationRow('DISCONNECTOR', GENERATION_SCOPE.STATION), stationId: '4', taskTypeCodes: ['RP-06']},
            generationRow('DISCONNECTOR', GENERATION_SCOPE.PACKAGE),
            {...generationRow('PROFILE', GENERATION_SCOPE.ASSETS), assetIds: [ASSET]},
        ]

        const preview = await generateTasks(ORDER, generateRequest({rows, dryRun: true, orderSectionId: 'sec-1'}))

        expect(json(generates[0])).toEqual({dryRun: true, selections: [
            {assetType: 'PROFILE', sectionId: 'sec-1'},
            {assetType: 'PROFILE', sectionId: 'sec-2'},
            {assetType: 'SECTION_INSULATOR', trackId: 13, fromKp: 12000.5},
            {assetType: 'DISCONNECTOR', stationId: 4, taskTypeCodes: ['RP-06']},
            {assetType: 'DISCONNECTOR'},
            {assetType: 'PROFILE', assetIds: [ASSET]},
        ]})
        expect(isOrderSectionOnly(rows)).toBe(false)
        // Sus propios tipos, aunque sea el tramo de la orden, son una selección.
        expect(isOrderSectionOnly([{...generationRow('PROFILE'), taskTypeCodes: ['RG-01']}])).toBe(false)
        expect(GENERATION_OUTCOME.label(preview.assets[0].outcome)).toBe('Se crea')
        expect(GENERATION_OUTCOME.parse('SOMETHING_NEW')).toBe('UNKNOWN')
        expect(DRIVE_TYPE.label('MOTOR')).toBe('Con motor')
    })

    it('los turnos de un activo que une dos vías se piden de una vez, con trackId repetido', async () => {
        useToken()
        const searches = record('get', `${BASE}/shifts`, () => HttpResponse.json(page([shift('IN_PROGRESS')])))
        const insulator = {id: ASSET, code: 'SIN-41', name: 'SI-W41', type: 'SECTION_INSULATOR', trackId: 13, connectedTrackId: 12, enabled: true}

        await searchShifts({trackId: tracksOf(insulator, 99), status: 'IN_PROGRESS'})

        expect(searches[0].url.searchParams.getAll('trackId')).toEqual(['13', '12'])
        expect(tracksOf({trackId: null, connectedTrackId: null}, 12)).toEqual([12])
        expect(tracksOf({trackId: 12, connectedTrackId: 12})).toEqual([12])
        expect(tracksOf(null)).toEqual([])
        expect(assetSummaryOf({...insulator, sourceService: 'mto-configuration', switches: []})).toEqual({id: ASSET, code: 'SIN-41', name: 'SI-W41',
            type: 'SECTION_INSULATOR', trackId: 13, startKp: undefined, endKp: undefined, sectioning: undefined, enabled: true, connectedTrackId: 12,
            executionPackageId: null, stationId: null, driveType: null})
        expect(assetSummaryOf({...insulator, type: 'DISCONNECTOR', executionPackageId: 3, stationId: 4, driveType: 'MOTOR'}))
            .toMatchObject({executionPackageId: 3, stationId: 4, driveType: 'MOTOR'})
    })

    it('los turnos: la búsqueda, el alta sin lo vacío, la modificación con los conjuntos enteros, las transiciones, sus tareas, asignar y sacar', async () => {
        useToken()
        const searches = record('get', `${BASE}/shifts`, () => HttpResponse.json(page([shift('IN_PROGRESS')])))
        const posts = record('post', `${BASE}/shifts`, () => HttpResponse.json(shift('PLANNED'), {status: 201}))
        const patches = record('patch', `${BASE}/shifts/:id`, () => HttpResponse.json(shift('PLANNED')))
        const transitions = record('post', `${BASE}/shifts/:id/:transition`, () => HttpResponse.json(shift('IN_PROGRESS')))
        const tasks = record('get', `${BASE}/shifts/:id/tasks`, () => HttpResponse.json([task('PENDING')]))
        const profiles = record('get', `${BASE}/shifts/:id/profiles`, () => HttpResponse.json([task('PENDING').asset]))
        const assigns = record('post', `${BASE}/shifts/:id/tasks/:taskId`, () => HttpResponse.json(task('PENDING', {shiftId: SHIFT})))
        const unassigns = record('post', `${BASE}/shifts/:id/tasks/:taskId/unassign`, () => HttpResponse.json(task('PENDING', {shiftId: null})))

        await searchShifts({dateFrom: '2026-10-01', dateTo: '2026-10-31', trackId: 12, status: 'IN_PROGRESS', possessionType: 'FULL'})
        await createShift(shiftRequest({shiftDate: '2026-10-05', possessionType: 'PARTIAL', trackIds: ['12'], teamId: null, baseName: ' ',
            plannedStart: '2026-10-05 21:30:00', plannedEnd: null, blockingDisconnectorIds: [], startKp: '', endKp: ''}))
        const read = shift('PLANNED')
        await patchShift(SHIFT, shiftPatch(read, {...shiftFormValues(read), trackIds: ['13', '12', '14'], blockingDisconnectorIds: [],
            plannedEnd: '2026-10-06 05:00:00', executionPackageId: '3', startKp: '12.000', endKp: '14', measurementEquipment: ' '}))
        await transitionShift(SHIFT, 'start', shiftTransitionRequest('start', {when: null, voltageCutoffAt: null}))
        await transitionShift(SHIFT, 'close', shiftTransitionRequest('close', {when: null, voltageCutoffAt: null, netWorkMinutes: '240',
            observations: 'Sin incidencias'}))
        await cancelShift(SHIFT, 'Lluvia')
        await listShiftTasks(SHIFT, {status: 'PENDING'})
        await listShiftProfiles(SHIFT)
        const assigned = await assignTaskToShift(SHIFT, TASK)
        const unassigned = await unassignTaskFromShift(SHIFT, TASK)

        expect(searches[0].url.search).toBe('?dateFrom=2026-10-01&dateTo=2026-10-31&trackId=12&status=IN_PROGRESS&possessionType=FULL'
            + '&page=0&size=50&sort=shiftDate%2Cdesc&sort=id%2Casc')
        expect(json(posts[0])).toEqual({shiftDate: '2026-10-05', possessionType: 'PARTIAL', trackIds: [12],
            plannedStart: localDateTimeToInstant('2026-10-05 21:30:00')})
        expect(json(patches[0])).toEqual({trackIds: [12, 13, 14], blockingDisconnectorIds: null,
            plannedEnd: localDateTimeToInstant('2026-10-06 05:00:00'), version: 5})
        expect(shiftPatch(read, shiftFormValues(read))).toBeNull()
        expect(transitions.map((request) => [request.url.pathname.split('/').at(-1), json(request)])).toEqual([
            ['start', {}],
            ['close', {netWorkMinutes: 240, observations: 'Sin incidencias'}],
            ['cancel', {reason: 'Lluvia'}],
        ])
        expect(tasks[0].url.search).toBe('?status=PENDING')
        expect(profiles[0].url.search).toBe('')
        expect(assigns[0].body).toBe('')
        expect(assigned.shiftId).toBe(SHIFT)
        // Sacarla es un POST sin cuerpo, como asignarla: con maintenance-write (un DELETE pediría maintenance-delete).
        expect(unassigns[0].url.pathname).toBe(`${BASE}/shifts/${SHIFT}/tasks/${TASK}/unassign`)
        expect(unassigns[0].body).toBe('')
        expect(unassigned.shiftId).toBeNull()
        expect(() => transitionShift(SHIFT, 'reopen', {})).toThrow(/desconocida/)
    })

    it('la dotación y los vehículos de un turno viajan por sus ids, como conjuntos y solo con resources-read; cerrar dice dónde queda cada vehículo', () => {
        const leader = '3c4d5e6f-0000-4000-8000-0000000000a1'
        const [first, second] = ['3c4d5e6f-0000-4000-8000-0000000000a2', '3c4d5e6f-0000-4000-8000-0000000000a3']
        const [rail, road] = ['9d0e1f20-0000-4000-8000-0000000000a1', '9d0e1f20-0000-4000-8000-0000000000a2']
        const read = shift('PLANNED', {teamLeader: {id: leader, code: 'PER-000003'}, supervisor: null,
            linemen: [{id: first, code: 'PER-000011'}, {id: second, code: 'PER-000012'}],
            vehicles: [{vehicleId: rail, code: 'DR-01', mobility: 'RAIL_ONLY', parking: null}, {vehicleId: road, code: 'VAN-01', mobility: 'ROAD_ONLY'}]})
        const values = shiftFormValues(read)
        expect([values.teamLeaderPersonId, values.linemanPersonIds, values.vehicleIds]).toEqual([leader, [first, second], [rail, road]])

        const fresh = {shiftDate: '2026-10-05', possessionType: 'PARTIAL', trackIds: ['12'], teamLeaderPersonId: leader, supervisorPersonId: null,
            linemanPersonIds: [], vehicleIds: [rail]}
        expect(shiftRequest(fresh, {readsResources: true})).toEqual({shiftDate: '2026-10-05', possessionType: 'PARTIAL', trackIds: [12],
            teamLeaderPersonId: leader, vehicleIds: [rail]})
        expect(shiftRequest(fresh)).toEqual({shiftDate: '2026-10-05', possessionType: 'PARTIAL', trackIds: [12]})
        expect(shiftPatch(read, {...values, linemanPersonIds: [second, first], vehicleIds: [road, rail]}, {readsResources: true})).toBeNull()
        expect(shiftPatch(read, {...values, linemanPersonIds: [], vehicleIds: [rail], supervisorPersonId: leader}, {readsResources: true}))
            .toEqual({linemanPersonIds: null, vehicleIds: [rail], supervisorPersonId: leader, version: 5})
        expect(shiftPatch(read, {...values, linemanPersonIds: []})).toBeNull()

        // Los instrumentos: un conjunto, como los linemen y los vehículos; quitarlos todos viaja a null y sin resources-read no viajan.
        const [pole, detector] = ['ab0c1d2e-0000-4000-8000-0000000000a1', 'ab0c1d2e-0000-4000-8000-0000000000a2']
        const equipped = {...read, instruments: [{id: pole, code: 'PT-01', name: 'Pértiga 1', kind: 'EARTHING_POLE', calibrationExpiresOn: '2027-03-31'},
            {id: detector, code: 'DT-02', name: 'Detector 2', kind: 'VOLTAGE_DETECTOR', calibrationExpiresOn: null}]}
        const withInstruments = shiftFormValues(equipped)
        expect(withInstruments.instrumentIds).toEqual([pole, detector])
        expect(shiftRequest({...fresh, instrumentIds: [pole]}, {readsResources: true})).toEqual({shiftDate: '2026-10-05', possessionType: 'PARTIAL',
            trackIds: [12], teamLeaderPersonId: leader, vehicleIds: [rail], instrumentIds: [pole]})
        expect(shiftRequest({...fresh, instrumentIds: []}, {readsResources: true})).not.toHaveProperty('instrumentIds')
        expect(shiftRequest({...fresh, instrumentIds: [pole]})).not.toHaveProperty('instrumentIds')
        expect(shiftPatch(equipped, {...withInstruments, instrumentIds: [detector, pole]}, {readsResources: true})).toBeNull()
        expect(shiftPatch(equipped, {...withInstruments, instrumentIds: [detector]}, {readsResources: true})).toEqual({instrumentIds: [detector], version: 5})
        expect(shiftPatch(equipped, {...withInstruments, instrumentIds: []}, {readsResources: true})).toEqual({instrumentIds: null, version: 5})
        expect(shiftPatch(equipped, {...withInstruments, instrumentIds: []})).toBeNull()
        expect(crewText(equipped)).toContain('Instrumentos: PT-01 · Pértiga 1, DT-02 · Detector 2')
        expect(crewText(read)).toContain('Instrumentos: -')
        expect(SHIFT_LEADER_CATEGORIES).not.toContain('WORKER')
        expect(SHIFT_SUPERVISOR_CATEGORIES).toEqual(['SUPERVISOR', 'CHIEF_SUPERVISOR', 'CHIEF_MAINTENANCE', 'CHIEF_CONSTRUCTION', 'PROJECT_MANAGER'])

        const rows = [{vehicleId: rail, parkingSiteId: null, trackId: '12', kp: '4.250', description: ' '},
            {vehicleId: road, parkingSiteId: null, trackId: null, kp: '', description: ''}]
        expect(parkingsRequest(rows)).toEqual({parkings: [{vehicleId: rail, trackId: 12, kp: 4.25}], rowOf: [0]})
        expect(parkingsRequest([rows[1]]).parkings).toBeNull()
        expect(shiftTransitionRequest('close', {when: null, voltageCutoffAt: null, netWorkMinutes: '', observations: '', parkings: rows}))
            .toEqual({parkings: [{vehicleId: rail, trackId: 12, kp: 4.25}]})
        expect(parkingRowError({vehicleId: rail, kp: '4', trackId: null}, 'RAIL_ONLY')).toEqual({field: 'trackId', message: 'Un KP va con su vía'})
        expect(parkingRowError({vehicleId: rail, description: 'Playa de vías'}, 'RAIL_ONLY')).toEqual({field: 'description',
            message: 'Uno de solo vía se deja sobre una vía: un sitio o una vía'})
        expect(parkingRowError({vehicleId: road, description: 'Puerta 3'}, 'ROAD_ONLY')).toBeNull()
        expect(parkingRowError({vehicleId: rail}, 'RAIL_ONLY')).toBeNull()
    })

    it('trabajar una tarea: iniciarla en un turno, contestar un punto y completarla con sus defectos y materiales', async () => {
        useToken()
        const starts = record('post', `${BASE}/orders/:id/tasks/:taskId/start`, () => HttpResponse.json(task('IN_PROGRESS')))
        const items = record('patch', `${BASE}/orders/:id/tasks/:taskId/check-items/:itemId`, () => maintenanceError(422, 'INS-001',
            'Item P-01 is out of range (5250 mm) and cannot be OK unless adjusted into range'))
        const completes = record('post', `${BASE}/orders/:id/tasks/:taskId/complete`, () => HttpResponse.json(task('COMPLETED')))
        const read = task('IN_PROGRESS', {notes: 'Antes'})

        await startTask(ORDER, TASK, {shiftId: SHIFT})
        const outOfRange = await failure(patchCheckItem(ORDER, TASK, ITEM, checkItemPatch(read.checkItems[0], {measuredValue: '5250', adjusted: false,
            valueAfterAdjustment: '', itemResult: 'OK', notes: ''})))
        await completeTask(ORDER, TASK, completeRequest(read, {shiftId: SHIFT, taskTypeCodes: ['RG-04', 'RG-01'], notes: 'Antes', defectsFound: '',
            workComplete: false, repairPlannedDate: '2026-10-12'}, {
            inlineDefects: [{id: 'local-1', severity: 'HIGH', description: 'Péndola rota', technicalNotes: ' ', correctionType: '', partsReplaced: ''}],
            materials: [{id: 'local-2', material: {id: MAT, code: 'MAT-001', unitOfMeasure: 'ud'}, warehouse: {id: WH}, quantity: '2'}],
        }))
        const sameTask = completeRequest(read, {shiftId: SHIFT, taskTypeCodes: [], notes: '', defectsFound: '', workComplete: true})

        expect(json(starts[0])).toEqual({shiftId: SHIFT})
        expect(json(items[0])).toEqual({measuredValue: 5250, itemResult: 'OK', version: 1})
        expect(outOfRange).toBeInstanceOf(ValidationError)
        expect(outOfRange.code).toBe('INS-001')
        expect(errorMessage(outOfRange)).toMatch(/^La inspección o su checklist no admiten esta operación\. Item P-01/)
        expect(json(completes[0])).toEqual({shiftId: SHIFT, workComplete: false, repairPlannedDate: '2026-10-12',
            inlineDefects: [{severity: 'HIGH', description: 'Péndola rota'}], materials: [{materialId: MAT, warehouseId: WH, quantity: 2, unit: 'ud'}]})
        expect(sameTask).toEqual({shiftId: SHIFT, notes: ''})
    })

    it('las inspecciones: la búsqueda, el alta desde una orden, la modificación, un punto y lo que generan', async () => {
        useToken()
        const inspection = {id: INSPECTION, code: 'INS-000001', result: 'MAJOR_DEFECT', inspectionDate: '2026-09-20', inspector: 'ana',
            inspectionKind: 'TECHNICAL', kp: 12.27, description: null, detectedDefects: 'Péndola rota', recommendedActions: null, version: 6}
        const searches = record('get', `${BASE}/inspections`, () => HttpResponse.json(page([inspection])))
        const posts = record('post', `${BASE}/inspections`, () => HttpResponse.json(inspection, {status: 201}))
        const patches = record('patch', `${BASE}/inspections/:id`, () => HttpResponse.json(inspection))
        const items = record('patch', `${BASE}/inspections/:id/items/:itemId`, () => HttpResponse.json(inspection))
        const defects = record('post', `${BASE}/inspections/:id/create-defect`, () => HttpResponse.json({id: DEFECT, code: 'DEF-000001'}))
        const orders = record('post', `${BASE}/inspections/:id/create-corrective-order`, () => HttpResponse.json(order('DRAFT', {code: 'MO-000002'})))

        await searchInspections({result: 'MAJOR_DEFECT', inspectionFrom: '2026-09-01', inspectionTo: '2026-09-30', inspector: ' ', originOrderId: ORDER})
        await createInspection(inspectionRequest({inspectionDate: '2026-09-20', inspector: '', inspectionKind: 'TECHNICAL', result: 'MAJOR_DEFECT',
            kp: '', description: '', detectedDefects: '', recommendedActions: ''}, {asset: SECTION, originOrderId: ORDER}))
        await patchInspection(INSPECTION, inspectionPatch(inspection, {inspectionDate: '2026-09-20', inspector: 'ana', inspectionKind: 'TECHNICAL',
            result: 'MINOR_DEFECT', kp: '', description: '', detectedDefects: 'Péndola rota', recommendedActions: ''}))
        await patchInspectionItem(INSPECTION, ITEM, checkItemPatch({id: ITEM, itemResult: null, notes: null, version: 0}, {measuredValue: '',
            adjusted: false, valueAfterAdjustment: '', itemResult: 'DEFECT', notes: 'Rota'}))
        const defect = await createDefectFromInspection(INSPECTION, defectFromInspectionRequest({severity: null, description: ' ', technicalNotes: '',
            force: true}))
        const corrective = await createCorrectiveOrder(INSPECTION, correctiveOrderRequest({title: '', description: '', priority: 'HIGH',
            plannedDate: null, teamId: null}))

        expect(searches[0].url.search).toBe(`?result=MAJOR_DEFECT&inspectionFrom=2026-09-01&inspectionTo=2026-09-30&originOrderId=${ORDER}`
            + '&page=0&size=50&sort=inspectionDate%2Cdesc&sort=id%2Casc')
        expect(json(posts[0])).toEqual({assetId: ASSET, inspectionDate: '2026-09-20', inspectionKind: 'TECHNICAL', result: 'MAJOR_DEFECT',
            originOrderId: ORDER})
        expect(json(patches[0])).toEqual({result: 'MINOR_DEFECT', kp: null, version: 6})
        expect(json(items[0])).toEqual({itemResult: 'DEFECT', notes: 'Rota', version: 0})
        expect(json(defects[0])).toEqual({force: true})
        expect(defectFromInspectionRequest({force: false})).toEqual({})
        expect(json(orders[0])).toEqual({priority: 'HIGH'})
        expect([defect.code, corrective.code]).toEqual(['DEF-000001', 'MO-000002'])
    })

    it('una inspección registrada en un turno lleva su shiftId en el alta, y el 409 SHF-001 de uno que no le vale llega tipado', async () => {
        useToken()
        const posts = record('post', `${BASE}/inspections`, () => maintenanceError(409, 'SHF-001',
            'Shift SH-000003 works on tracks [14] but asset SIN-41 is on track 13 and connects with track 12'))
        const values = {...inspectionFormValues(null, {today: '2026-10-05'}), assetId: {id: ASSET}, shiftId: SHIFT}

        const error = await createInspection(inspectionRequest(values)).catch((failure) => failure)

        expect(json(posts[0])).toEqual({assetId: ASSET, inspectionDate: '2026-10-05', inspectionKind: 'VISUAL', result: 'OK', shiftId: SHIFT})
        expect([error.status, error.code]).toEqual([409, 'SHF-001'])
        // Sin turno no viaja: el servicio la guarda sin parte.
        expect(inspectionRequest({...values, shiftId: null})).not.toHaveProperty('shiftId')
    })

    it('los defectos: la búsqueda por instantes, el alta desde una orden, la modificación y sus transiciones con sus cuerpos', async () => {
        useToken()
        const defect = {id: DEFECT, code: 'DEF-000001', severity: 'HIGH', status: 'OPEN', description: 'Péndola rota', technicalNotes: 'Antes',
            correctionType: null, partsReplaced: null, repairPlannedDate: null, version: 7}
        const searches = record('get', `${BASE}/defects`, () => HttpResponse.json(page([defect])))
        const posts = record('post', `${BASE}/defects`, () => HttpResponse.json({...defect, status: 'IN_PROGRESS'}, {status: 201}))
        const patches = record('patch', `${BASE}/defects/:id`, () => HttpResponse.json(defect))
        const transitions = record('post', `${BASE}/defects/:id/*`, () => HttpResponse.json({...defect, status: 'IN_PROGRESS'}))
        const history = record('get', `${BASE}/defects/:id/history`, () => HttpResponse.json([{newStatus: 'OPEN', comment: 'Created from inspection'}]))

        await searchDefects({severity: 'HIGH', status: 'OPEN', trackId: 12, detectedFrom: '2026-09-01', detectedTo: '2026-09-30'})
        await createDefect(defectRequest({severity: 'HIGH', description: ' Péndola rota ', technicalNotes: '', correctionType: '', partsReplaced: '',
            repairPlannedDate: null, detectedAt: null, startKp: '', endKp: ''}, {asset: SECTION, orderId: ORDER}))
        await patchDefect(DEFECT, defectPatch(defect, {severity: 'HIGH', description: 'Péndola rota', technicalNotes: '', correctionType: '',
            partsReplaced: '', repairPlannedDate: '2026-10-12'}))
        await transitionDefect(DEFECT, 'link', {orderId: ORDER})
        await transitionDefect(DEFECT, 'resolve', {body: resolveRequest({resolutionNotes: ' Péndola cambiada ', resolvedInShiftId: SHIFT,
            correctionType: '', partsReplaced: ''})})
        await transitionDefect(DEFECT, 'close', {body: {reason: 'Verificado'}})
        await transitionDefect(DEFECT, 'discard', {body: {reason: 'Duplicado'}})
        await listDefectHistory(DEFECT)

        expect(searches[0].url.searchParams.get('detectedFrom')).toBe(startOfDayInstant('2026-09-01'))
        expect(searches[0].url.searchParams.get('detectedTo')).toBe(endOfDayInstant('2026-09-30'))
        expect(searches[0].url.searchParams.getAll('sort')).toEqual(['detectedAt,desc', 'id,asc'])
        expect(json(posts[0])).toEqual({assetId: ASSET, severity: 'HIGH', description: 'Péndola rota', orderId: ORDER})
        expect(json(patches[0])).toEqual({technicalNotes: null, repairPlannedDate: '2026-10-12', version: 7})
        expect(transitions.map((request) => [request.url.pathname.replace(`${BASE}/defects/${DEFECT}/`, ''), request.body ? json(request) : ''])).toEqual([
            [`link-order/${ORDER}`, ''],
            ['resolve', {resolutionNotes: 'Péndola cambiada', resolvedInShiftId: SHIFT}],
            ['close', {reason: 'Verificado'}],
            ['discard', {reason: 'Duplicado'}],
        ])
        expect(history).toHaveLength(1)
        expect(() => transitionDefect(DEFECT, 'reopen')).toThrow(/desconocida/)
    })

    it('una línea dice qué petición al almacén está en duda, y lo que no se conoce no abre nada', () => {
        const reserving = line('FAILED', {stockSyncError: 'reserve: Read timed out', stockRequestInDoubt: 'RESERVATION'})
        const outputting = line('FAILED', {stockSyncError: 'consume: Read timed out', stockRequestInDoubt: 'OUTPUT'})
        const unknown = line('FAILED', {stockRequestInDoubt: 'CANCELLATION'})
        const reserved = line('RESERVED')
        const lines = [reserving, outputting, unknown, reserved]

        expect(lines.map(isInDoubtLine)).toEqual([true, true, true, false])
        expect(lines.map((one) => isRemovableLine(one, 'IN_PROGRESS'))).toEqual([true, false, false, true])
        expect(STOCK_REQUEST.label(unknown.stockRequestInDoubt)).toBe('Desconocido')
        expect(STOCK_REQUEST.selectable().map((option) => option.value)).toEqual(['RESERVATION', 'OUTPUT'])
        expect([isEditableLine(line('PARTIALLY_CONSUMED'), 'IN_PROGRESS'), isEditableLine(reserved, 'COMPLETED'), isEditableLine(reserved, 'PLANNED')])
            .toEqual([false, false, true])
        expect([syncActionOf(reserved, 'PLANNED'), syncActionOf(reserved, 'COMPLETED'), syncActionOf(line('REJECTED'), 'COMPLETED'),
            syncActionOf(line('NOT_REQUESTED'), 'DRAFT'), syncActionOf(line('NOT_REQUESTED'), 'ON_HOLD')]).toEqual(['check', null, 'retry', null, null])
        expect(materialPatch(reserving, {plannedQuantity: '9', consumedQuantity: '9', allowOverConsumption: true}))
            .toEqual({allowOverConsumption: true, version: 2})
        expect(materialLabel(reserved)).toBe('MAT-001 - Hilo de contacto')
    })

    it('las cantidades de una línea y de una tarea viajan cifra a cifra, y una que solo cambia en su última cifra es un cambio', async () => {
        useToken()
        const BIG = '1234567890123.123456'
        const exact = () => new HttpResponse(`{"id":"${LINE}","stockSyncStatus":"NOT_REQUESTED","plannedQuantity":${BIG},"consumedQuantity":0.000000,`
            + '"allowOverConsumption":false,"version":4}', {status: 200, headers: {'Content-Type': 'application/json'}})
        record('get', `${BASE}/orders/:id/materials`, () => new HttpResponse(`[${JSON.stringify(line('NOT_REQUESTED')).replace('"plannedQuantity":4', `"plannedQuantity":${BIG}`)}]`,
            {headers: {'Content-Type': 'application/json'}}))
        const posts = record('post', `${BASE}/orders/:id/materials`, exact)
        const patches = record('patch', `${BASE}/orders/:id/materials/:lineId`, exact)

        const [read] = await listOrderMaterials(ORDER)
        expect(read.plannedQuantity).toBe(BIG)
        await registerMaterial(ORDER, materialRequest({materialId: {id: MAT, unitOfMeasure: 'm'}, warehouseId: {id: WH}, plannedQuantity: BIG,
            taskId: null, allowOverConsumption: false}))
        // Sin tocar lo previsto no viaja; con la última cifra cambiada, sí, y entera.
        const untouched = materialPatch(read, {plannedQuantity: String(read.plannedQuantity), consumedQuantity: '1.5', allowOverConsumption: false})
        const changed = materialPatch(read, {plannedQuantity: '1234567890123.123457', consumedQuantity: String(read.consumedQuantity),
            allowOverConsumption: false})
        await patchMaterial(ORDER, LINE, changed)

        expect(posts[0].body).toContain(`"plannedQuantity":"${BIG}"`)
        expect(untouched).toEqual({consumedQuantity: 1.5, version: read.version})
        expect(patches[0].body).toBe(`{"plannedQuantity":"1234567890123.123457","version":${read.version}}`)
        expect(JSON.stringify(taskMaterialRequest({material: {id: MAT, unitOfMeasure: 'm'}, warehouse: {id: WH}, quantity: BIG})))
            .toBe(`{"materialId":"${MAT}","warehouseId":"${WH}","quantity":"${BIG}","unit":"m"}`)
        expect(taskMaterialRequest({material: {id: MAT}, warehouse: {id: WH}, quantity: '2.50'}).quantity).toBe(2.5)
    })

    it('las líneas de material: la lista, el alta, lo cambiado, sincronizar y quitar sin cuerpo, y el almacén caído o diciendo que no', async () => {
        useToken()
        const reason = "mto-stock rejected 'reserve' with 422 WH-001: Warehouse WH-001 is inactive"
        record('get', `${BASE}/orders/:id/materials`, () => HttpResponse.json([line('REJECTED', {stockSyncError: reason})]))
        const posts = record('post', `${BASE}/orders/:id/materials`, () => HttpResponse.json(line('NOT_REQUESTED'), {status: 201}))
        const patches = record('patch', `${BASE}/orders/:id/materials/:lineId`, () => HttpResponse.json(line('RESERVED')))
        const syncs = record('post', `${BASE}/orders/:id/materials/:lineId/sync`, (_request, call) => [
            () => HttpResponse.json(line('RESERVED')),
            () => maintenanceError(422, 'STK-422', reason),
            () => maintenanceError(409, 'STK-001', "mto-stock rejected 'reserve' with 409 STK-001: Insufficient stock"),
        ][call - 1]())
        const deletes = record('delete', `${BASE}/orders/:id/materials/:lineId`, (_request, call) => (call === 1
            ? new HttpResponse(null, {status: 204})
            : maintenanceError(503, 'STK-503', 'Stock service unavailable')))

        const [rejected] = await listOrderMaterials(ORDER)
        await registerMaterial(ORDER, materialRequest({materialId: {id: MAT, unitOfMeasure: 'm'}, warehouseId: {id: WH}, plannedQuantity: '4',
            taskId: null, allowOverConsumption: false}))
        await patchMaterial(ORDER, LINE, materialPatch(line('RESERVED'), {plannedQuantity: '5', consumedQuantity: '3', allowOverConsumption: false}))
        const synced = await syncMaterial(ORDER, LINE)
        const refused = await failure(syncMaterial(ORDER, LINE))
        const noStock = await failure(syncMaterial(ORDER, LINE))
        await removeMaterial(ORDER, LINE)
        const down = await failure(removeMaterial(ORDER, LINE))

        expect([STOCK_SYNC_STATUS.label(rejected.stockSyncStatus), rejected.stockSyncError, isSyncFailed(rejected.stockSyncStatus)])
            .toEqual(['Rechazada', reason, true])
        expect(json(posts[0])).toEqual({materialId: MAT, warehouseId: WH, plannedQuantity: 4, unit: 'm'})
        expect(json(patches[0])).toEqual({consumedQuantity: 3, version: 2})
        expect(syncs.every((request) => request.body === '')).toBe(true)
        expect(isReservedLine(synced)).toBe(true)
        expect(refused).toBeInstanceOf(ValidationError)
        expect([refused.code, refused.hasFieldErrors, errorMessage(refused)]).toEqual(['STK-422', false, `El almacén ha rechazado la operación. ${reason}`])
        expect(noStock).toBeInstanceOf(ConflictError)
        expect(errorMessage(noStock)).toBe("No hay stock disponible suficiente. mto-stock rejected 'reserve' with 409 STK-001: Insufficient stock")
        expect(deletes).toHaveLength(2)
        expect(down).toBeInstanceOf(UnavailableError)
        expect([down.status, down.code]).toEqual([503, 'STK-503'])
        expect(errorMessage(down)).toBe('El almacén no responde: la línea de material se queda como estaba. Inténtalo más tarde. Stock service unavailable')
    })

    it('el panel y el mapa se piden con sus días tal cual y cada filtro repetido, y se descargan con la misma consulta', async () => {
        useToken()
        Object.defineProperty(URL, 'createObjectURL', {value: vi.fn(() => 'blob:mto/1'), configurable: true})
        Object.defineProperty(URL, 'revokeObjectURL', {value: vi.fn(), configurable: true})
        const saved = []
        vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function click() {
            saved.push(this.download)
        })
        const respond = (body) => (request) => (new URL(request.url).searchParams.has('format')
            ? new HttpResponse('PK', {headers: {'Content-Type': 'application/octet-stream'}}) : HttpResponse.json(body))
        const dashboards = record('get', `${BASE}/reports/dashboard`, respond({progress: {ratio: 0.48}, byType: [{assetType: 'PANTOGRAPH'}]}))
        const maps = record('get', `${BASE}/reports/map`, respond({tracks: [{trackId: null, poles: [], defects: [{severity: 'EXTREME'}]}]}))

        const panel = await getDashboard({executionPackageId: 3, trackId: null, from: '2026-01-01', to: '2026-12-29'})
        await getDashboard({})
        await downloadDashboard({executionPackageId: 3, from: '2026-01-01', to: '2026-12-29'}, 'pdf')
        const filter = {executionPackageId: 3, trackIds: [12, 14], from: '2026-01-01', to: '2026-12-29', stationId: 4, assetTypes: ['PROFILE', 'DISCONNECTOR'], states: ['PENDING'],
            severities: ['HIGH', 'CRITICAL'], defects: 'OPEN', fromKp: '17500', toKp: null}
        const map = await getMaintenanceMap(filter)
        await downloadMaintenanceMap(filter, 'xlsx')

        expect(dashboards.map((request) => request.url.search)).toEqual([
            '?executionPackageId=3&from=2026-01-01&to=2026-12-29', '', '?executionPackageId=3&from=2026-01-01&to=2026-12-29&format=pdf'])
        const search = '?executionPackageId=3&trackId=12&trackId=14&from=2026-01-01&to=2026-12-29&stationId=4&assetType=PROFILE&assetType=DISCONNECTOR&state=PENDING'
            + '&severity=HIGH&severity=CRITICAL&defects=OPEN&fromKp=17500'
        expect(maps.map((request) => request.url.search)).toEqual([search, `${search}&format=xlsx`])
        expect([panel.progress.ratio, ASSET_TYPE.label(panel.byType[0].assetType), DEFECT_SEVERITY.label(map.tracks[0].defects[0].severity)]).toEqual([0.48, 'Desconocido', 'Desconocido'])
        expect(saved).toEqual(['panel-mantenimiento.pdf', 'mapa-mantenimiento.xlsx'])
    })

    it('los informes vienen en JSON o como fichero con su nombre por la misma ruta; el avance es una fracción y se lee tal cual', async () => {
        useToken()
        Object.defineProperty(URL, 'createObjectURL', {value: vi.fn(() => 'blob:mto/1'), configurable: true})
        Object.defineProperty(URL, 'revokeObjectURL', {value: vi.fn(), configurable: true})
        const saved = []
        vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function click() {
            saved.push(this.download)
        })
        const file = (name) => new HttpResponse('PK', {headers: {'Content-Type': 'application/octet-stream',
            'Content-Disposition': `attachment; filename="${name}"`}})
        const progress = record('get', `${BASE}/reports/progress`, (request) => (new URL(request.url).searchParams.has('format')
            ? file('progress-report-2026-09-30.xlsx')
            : HttpResponse.json({totalAssets: 40, checkedAssets: 18, completionRatio: 0.45, rows: [{assetType: 'PROFILE'}, {assetType: 'CROSSOVER'}]})))
        const monthly = record('get', `${BASE}/reports/monthly`, (request) => (new URL(request.url).searchParams.has('format')
            ? file('monthly-report-2026-09.pdf')
            : HttpResponse.json({month: '2026-09', averageNetMinutesPerShift: 240, materials: [{materialCode: 'MAT-001'}]})))
        const shiftReport = record('get', `${BASE}/shifts/:id/report`, (request) => (new URL(request.url).searchParams.has('format')
            ? file('shift-report-2026-10-05-SH-000001.xlsx')
            : HttpResponse.json({shift: shift('CLOSED'), tasksCompleted: 2, rows: [{taskTypeCodes: ['RG-01', 'RG-04'], photoRefs: null}]})))
        const query = {executionPackageId: 3, trackId: 12, assetType: 'PROFILE', from: '2026-09-01', to: '2026-09-30'}

        const report = await getProgressReport(query)
        await downloadProgressReport(query, 'xlsx')
        const month = await getMonthlyReport({month: '2026-09'})
        await downloadMonthlyReport({month: '2026-09', executionPackageId: 3}, 'pdf')
        const daily = await getShiftReport(SHIFT)
        await downloadShiftReport(SHIFT, 'xlsx')

        expect(progress[0].url.search).toBe(`?executionPackageId=3&trackId=12&assetType=PROFILE&from=${encodeURIComponent(startOfDayInstant('2026-09-01'))}`
            + `&to=${encodeURIComponent(endOfDayInstant('2026-09-30'))}`)
        expect(progress[1].url.searchParams.get('format')).toBe('xlsx')
        expect(progress[1].url.searchParams.get('trackId')).toBe('12')
        expect([report.completionRatio, ASSET_TYPE.label(report.rows[1].assetType)]).toEqual([0.45, 'Desconocido'])
        expect(monthly.map((request) => request.url.search)).toEqual(['?month=2026-09', '?month=2026-09&executionPackageId=3&format=pdf'])
        expect(month.materials[0].materialCode).toBe('MAT-001')
        expect(shiftReport.map((request) => request.url.search)).toEqual(['', '?format=xlsx'])
        expect(daily.shift.code).toBe('SH-000001')
        expect(saved).toEqual(['progress-report-2026-09-30.xlsx', 'monthly-report-2026-09.pdf', 'shift-report-2026-10-05-SH-000001.xlsx'])
    })

    it('el historial de cada recurso llega paginado y sin orden, y sin revisiones es un 404', async () => {
        useToken()
        const revisions = record('get', `${BASE}/:resource/:id/revisions`, (request) => (new URL(request.url).pathname.includes('/defects/')
            ? maintenanceError(404, 'DEF-404', 'No revisions')
            : HttpResponse.json(page([{revision: {number: 4, operation: 'UPDATED'}, entity: order('PLANNED')}], {size: 20}))))

        const orders = await listRevisions(orderRevisionsPath(ORDER))
        await listRevisions(shiftRevisionsPath(SHIFT), {page: 2})
        const none = await failure(listRevisions(defectRevisionsPath(DEFECT)))

        expect(revisions.map((request) => request.url.pathname + request.url.search)).toEqual([
            `${BASE}/orders/${ORDER}/revisions?page=0&size=20`,
            `${BASE}/shifts/${SHIFT}/revisions?page=1&size=20`,
            `${BASE}/defects/${DEFECT}/revisions?page=0&size=20`,
        ])
        expect(orders.content[0].entity.code).toBe('MO-000001')
        expect(none).toBeInstanceOf(NotFoundError)
    })
})

describe('resources/*.js: el personal, el organigrama y la flota de mto-resources', () => {
    const BASE = '/api/resources'
    const PERSON = '3c4d5e6f-0000-4000-8000-000000000001'
    const UNIT = '4d5e6f70-0000-4000-8000-000000000002'
    const json = (request) => JSON.parse(request.body)
    const page = (content, {number = 0, size = 50, totalElements = content.length} = {}) => ({
        content, page: {number, size, totalElements, totalPages: Math.ceil(totalElements / size), first: number === 0, last: true},
    })
    const person = (extra = {}) => ({
        id: PERSON, code: 'PER-000003', employeeNumber: 'E-1042', firstName: 'Yossi', lastName: 'Cohen', fullName: 'Yossi Cohen',
        username: 'equipo.jefe', category: 'TEAM_LEADER', employer: 'SUBCONTRACTOR', company: 'Catenarias del Norte',
        phone: '+972 50 000 0000', active: true, version: 3, ...extra,
    })

    it('las personas: la búsqueda con la categoría repetida, el alta sin lo vacío, la modificación con lo cambiado, desactivar y reactivar', async () => {
        useToken()
        const searches = record('get', `${BASE}/people`, () => HttpResponse.json(page([person(), person({id: 'otra', category: 'SAFETY_OFFICER'})])))
        const posts = record('post', `${BASE}/people`, () => HttpResponse.json(person({category: 'WORKER'}), {status: 201}))
        const patches = record('patch', `${BASE}/people/:id`, () => HttpResponse.json(person()))
        const deletes = record('delete', `${BASE}/people/:id`, () => new HttpResponse(null, {status: 204}))

        const found = await searchPeople({search: ' cohen ', categories: ['TEAM_LEADER', 'WORKER'], unitId: UNIT, active: true})
        await createPerson(newPersonRequest({firstName: ' Yossi ', lastName: 'Cohen', category: 'WORKER', employer: 'OWN',
            company: 'no viaja', employeeNumber: ' ', username: '', phone: null}))
        await patchPerson(PERSON, personPatch(person(), {...person(), category: 'SUPERVISOR', phone: '  ', employer: 'OWN'}))
        await deactivatePerson(PERSON)
        await reactivatePerson(person({active: false, version: 4}))
        await searchPeople()

        expect(searches[0].url.search).toBe(`?search=cohen&category=WORKER&category=TEAM_LEADER&unitId=${UNIT}&active=true`
            + '&page=0&size=50&sort=lastName%2Casc&sort=firstName%2Casc&sort=id%2Casc')
        expect(searches[1].url.search).toBe('?page=0&size=50&sort=lastName%2Casc&sort=firstName%2Casc&sort=id%2Casc')
        expect(json(posts[0])).toEqual({firstName: 'Yossi', lastName: 'Cohen', category: 'WORKER', employer: 'OWN'})
        expect(patches.map((request) => [request.headers.get('content-type'), json(request)])).toEqual([
            [MERGE_PATCH, {category: 'SUPERVISOR', employer: 'OWN', company: null, phone: null, version: 3}],
            [MERGE_PATCH, {active: true, version: 4}],
        ])
        expect(deletes[0].url.pathname).toBe(`${BASE}/people/${PERSON}`)
        expect(PERSON_CATEGORY.parse(found.content[1].category)).toBe('UNKNOWN')
        expect(PERSON_CATEGORY.label(found.content[1].category)).toBe('Desconocido')
        expect(personLabel(found.content[0])).toBe('PER-000003 · Yossi Cohen')
        expect(personPatch(person(), person())).toBeNull()
        expect(personRevisionsPath(PERSON)).toBe(`${BASE}/people/${PERSON}/revisions`)
        expect(categoriesAtLeast(2)).toEqual(['TEAM_LEADER', 'SUPERVISOR', 'CHIEF_SUPERVISOR', 'CHIEF_MAINTENANCE', 'CHIEF_CONSTRUCTION',
            'PROJECT_MANAGER'])
        expect(categoryRank('SAFETY_OFFICER')).toBe(0)
    })

    const TEAM = '5e6f7081-0000-4000-8000-000000000001'
    const SUPERVISION = '5e6f7081-0000-4000-8000-000000000002'
    const A = '3c4d5e6f-0000-4000-8000-00000000000a'
    const B = '3c4d5e6f-0000-4000-8000-00000000000b'
    const tree = () => [{
        id: 'prj', code: 'PRJ', name: 'Proyecto', kind: 'PROJECT', discipline: null, head: null, executionPackageIds: [], linemen: null,
        active: true, children: [
            {id: SUPERVISION, code: 'SUP-N', name: 'Supervisión norte', kind: 'SUPERVISION', discipline: 'MAINTENANCE', head: null,
                executionPackageIds: [4], linemen: null, active: true, children: [
                    {id: TEAM, code: 'A', name: 'Equipo A', kind: 'TEAM', discipline: 'MAINTENANCE', head: null, executionPackageIds: [4, 5],
                        linemen: 4, active: false, children: []},
                ]},
            {id: 'zona', code: 'ZONA', name: 'Zona', kind: 'ZONE', discipline: null, head: null, executionPackageIds: null, linemen: null,
                active: true, children: null},
            {id: 'old', code: 'OLD', name: 'OLD', kind: 'DEPARTMENT', discipline: 'CONSTRUCTION', head: null, executionPackageIds: [],
                linemen: null, active: false, children: []},
        ],
    }]
    const unit = (extra = {}) => ({
        id: SUPERVISION, code: 'SUP-N', name: 'Supervisión norte', kind: 'SUPERVISION', discipline: 'MAINTENANCE',
        parent: {id: 'prj', code: 'PRJ', name: 'Proyecto', kind: 'PROJECT'}, head: {id: PERSON, code: 'PER-000003', fullName: 'Yossi Cohen'},
        executionPackageIds: [5, 4], members: [], active: true, version: 2, ...extra,
    })

    it('el organigrama: el árbol, una unidad, sus hijas por código con el id para desempatar, el alta de un equipo completo y la modificación con los EP como conjunto', async () => {
        useToken()
        // MSW da prioridad a lo último que se registra: el árbol, después de la unidad por id.
        record('get', `${BASE}/units/:id`, () => HttpResponse.json(unit()))
        const trees = record('get', `${BASE}/units/tree`, () => HttpResponse.json(tree()))
        const lists = record('get', `${BASE}/units`, () => HttpResponse.json(page([unit()])))
        const posts = record('post', `${BASE}/units`, () => HttpResponse.json(unit(), {status: 201}))
        const patches = record('patch', `${BASE}/units/:id`, () => HttpResponse.json(unit()))
        const deletes = record('delete', `${BASE}/units/:id`, () => new HttpResponse(null, {status: 204}))

        const roots = await getUnitTree({includeInactive: true})
        const read = await getUnit(SUPERVISION)
        await unitChildren(SUPERVISION)
        await createUnit(newUnitRequest({code: ' B ', name: 'Equipo B', kind: 'TEAM', discipline: 'MAINTENANCE', parentId: SUPERVISION,
            headPersonId: PERSON, executionPackageIds: ['11', '9'], memberPersonIds: [A, B], joinedOn: '2026-10-16'}))
        await createUnit(newUnitRequest({code: 'PRJ2', name: 'Otro proyecto', kind: 'PROJECT', discipline: 'MAINTENANCE', parentId: SUPERVISION,
            headPersonId: null, executionPackageIds: [], memberPersonIds: [A], joinedOn: '2026-10-16'}))
        await patchUnit(SUPERVISION, unitPatch(read, {name: 'Supervisión norte', parentId: 'prj', headPersonId: null,
            executionPackageIds: ['6', '4']}))
        await patchUnit(SUPERVISION, unitPatch(read, {name: 'Supervisión del norte', parentId: 'prj', headPersonId: PERSON,
            executionPackageIds: []}, {readsPackages: false}))
        await deactivateUnit(SUPERVISION)
        await reactivateUnit(unit({active: false, version: 3}))

        expect(trees[0].url.search).toBe('?includeInactive=true')
        expect(lists[0].url.search).toBe(`?parentId=${SUPERVISION}&page=0&size=200&sort=code%2Casc&sort=id%2Casc`)
        expect(posts.map(json)).toEqual([
            {code: 'B', name: 'Equipo B', kind: 'TEAM', discipline: 'MAINTENANCE', parentId: SUPERVISION, headPersonId: PERSON,
                executionPackageIds: [9, 11], memberPersonIds: [A, B], joinedOn: '2026-10-16'},
            {code: 'PRJ2', name: 'Otro proyecto', kind: 'PROJECT'},
        ])
        expect(patches.map((request) => [request.headers.get('content-type'), json(request)])).toEqual([
            [MERGE_PATCH, {headPersonId: null, executionPackageIds: [4, 6], version: 2}],
            [MERGE_PATCH, {name: 'Supervisión del norte', version: 2}],
            [MERGE_PATCH, {active: true, version: 3}],
        ])
        expect(deletes[0].url.pathname).toBe(`${BASE}/units/${SUPERVISION}`)
        expect(unitPatch(read, {name: ' Supervisión norte ', parentId: 'prj', headPersonId: PERSON, executionPackageIds: ['4', '5']})).toBeNull()
        expect(unitRevisionsPath(SUPERVISION)).toBe(`${BASE}/units/${SUPERVISION}/revisions`)

        // El vehículo por defecto es de un equipo: nace con él, se cambia y se vacía; otra unidad no lo manda nunca.
        const vehicleId = '9d0e1f20-0000-4000-8000-000000000001'
        const team = {...read, kind: 'TEAM', head: {id: PERSON}, defaultVehicle: {id: vehicleId, code: 'DR-01'}}
        const same = {name: read.name, parentId: read.parent.id, headPersonId: PERSON, executionPackageIds: read.executionPackageIds}
        expect(newUnitRequest({code: 'C', name: 'Equipo C', kind: 'TEAM', discipline: 'MAINTENANCE', parentId: SUPERVISION, headPersonId: PERSON,
            executionPackageIds: [], memberPersonIds: [A, B], joinedOn: null, defaultVehicleId: vehicleId}).defaultVehicleId).toBe(vehicleId)
        expect(newUnitRequest({code: 'P', name: 'P', kind: 'PROJECT', discipline: null, parentId: null, headPersonId: null, executionPackageIds: [],
            memberPersonIds: [], defaultVehicleId: vehicleId})).not.toHaveProperty('defaultVehicleId')
        expect(unitPatch(team, {...same, defaultVehicleId: vehicleId})).toBeNull()
        expect(unitPatch(team, {...same, defaultVehicleId: null})).toEqual({defaultVehicleId: null, version: 2})
        expect(unitPatch({...team, defaultVehicle: null}, {...same, defaultVehicleId: vehicleId})).toEqual({defaultVehicleId: vehicleId, version: 2})
        expect(unitPatch(read, {...same, headPersonId: read.head?.id ?? null, defaultVehicleId: vehicleId})).toBeNull()

        // Con vehicles (el servicio de ahora) un equipo lleva varios y uno principal: el alta los manda sin repetir, la
        // modificación los compara como conjunto y nunca manda el principal a null.
        const fleet = {...team, vehicles: [{id: 'v1', code: 'DR-01', name: 'Dresina 1', main: false}, {id: vehicleId, code: 'BV-02', name: null, main: true}]}
        expect(vehiclesOf(fleet).map((vehicle) => vehicle.id)).toEqual(['v1', vehicleId])
        expect(vehiclesOf(team)).toEqual([{id: vehicleId, code: 'DR-01', main: true}])
        expect(vehiclesOf({...team, defaultVehicle: null})).toEqual([])
        const born = newUnitRequest({code: 'C', name: 'Equipo C', kind: 'TEAM', discipline: 'MAINTENANCE', parentId: SUPERVISION, headPersonId: PERSON,
            executionPackageIds: [], memberPersonIds: [A, B], joinedOn: null, vehicleIds: ['v1', 'v2', 'v1'], defaultVehicleId: 'v2'})
        expect([born.vehicleIds, born.defaultVehicleId]).toEqual([['v1', 'v2'], 'v2'])
        expect(newUnitRequest({code: 'C', name: 'Equipo C', kind: 'TEAM', discipline: 'MAINTENANCE', parentId: SUPERVISION, headPersonId: PERSON,
            executionPackageIds: [], memberPersonIds: [A, B], vehicleIds: ['v1'], defaultVehicleId: null}).defaultVehicleId).toBe('v1')
        expect(unitPatch(fleet, {...same, vehicleIds: [vehicleId, 'v1'], defaultVehicleId: vehicleId})).toBeNull()
        expect(unitPatch(fleet, {...same, vehicleIds: ['v1', 'v3'], defaultVehicleId: 'v3'}))
            .toEqual({vehicleIds: ['v1', 'v3'], defaultVehicleId: 'v3', version: 2})
        expect(unitPatch(fleet, {...same, vehicleIds: [vehicleId, 'v1'], defaultVehicleId: 'v1'})).toEqual({defaultVehicleId: 'v1', version: 2})
        expect(unitPatch(fleet, {...same, vehicleIds: [vehicleId, 'v1'], defaultVehicleId: null})).toBeNull()

        expect(flattenTree(roots).map((node) => node.code)).toEqual(['PRJ', 'SUP-N', 'A', 'ZONA', 'OLD'])
        expect(UNIT_KIND.parse(roots[0].children[1].kind)).toBe('UNKNOWN')
        expect(unitLabel(roots[0].children[2])).toBe('OLD')
        expect(unitLabel(read)).toBe('SUP-N · Supervisión norte')
        expect(parentsFor(roots, 'TEAM').map((node) => node.code)).toEqual(['PRJ', 'SUP-N'])
        expect(parentsFor(roots, 'SUPERVISION', {selfId: SUPERVISION}).map((node) => node.code)).toEqual(['PRJ'])
        expect(parentsFor(roots, null).map((node) => node.code)).toEqual(['PRJ', 'SUP-N'])
        expect(parentsFor(roots, 'TEAM', {discipline: 'CONSTRUCTION'}).map((node) => node.code)).toEqual(['PRJ'])
        expect(disciplineUnder(roots, SUPERVISION)).toBe('MAINTENANCE')
        expect(disciplineUnder(roots, 'prj')).toBeNull()
    })

    it('los linemen de un equipo: los de ahora y los que salieron, la lista entera, uno que entra, uno que sale y la reactivación con sus linemen', async () => {
        useToken()
        const reads = record('get', `${BASE}/units/:id/members`, () => HttpResponse.json([
            {id: 'm1', person: {id: A, code: 'PER-00000A'}, joinedOn: '2026-10-01', leftOn: null},
            {id: 'm2', person: {id: B, code: 'PER-00000B'}, joinedOn: '2026-10-01', leftOn: '2026-10-21'},
        ]))
        const puts = record('put', `${BASE}/units/:id/members`, () => HttpResponse.json(unit({kind: 'TEAM'})))
        const posts = record('post', `${BASE}/units/:id/members`, () => HttpResponse.json(unit({kind: 'TEAM'})))
        const leaves = record('post', `${BASE}/units/:id/members/:personId/leave`, () => HttpResponse.json(unit({kind: 'TEAM'})))
        const patches = record('patch', `${BASE}/units/:id`, () => HttpResponse.json(unit({kind: 'TEAM'})))

        const members = await listMembers(TEAM, {includeFormer: true})
        await replaceMembers(TEAM, [A, B], '2026-10-20')
        await addMember(TEAM, A)
        await leaveTeam(TEAM, A, '2026-10-21')
        await reactivateTeam({id: TEAM, version: 8}, [A, B])

        expect(reads[0].url.search).toBe('?includeFormer=true')
        expect(currentMembers(members).map((member) => member.person.code)).toEqual(['PER-00000A'])
        expect(json(puts[0])).toEqual({memberPersonIds: [A, B], effectiveOn: '2026-10-20'})
        expect(json(posts[0])).toEqual({personId: A})
        expect(leaves[0].url.pathname).toBe(`${BASE}/units/${TEAM}/members/${A}/leave`)
        expect(json(leaves[0])).toEqual({leftOn: '2026-10-21'})
        expect(json(patches[0])).toEqual({active: true, memberPersonIds: [A, B], version: 8})
    })

    it('las reglas copiadas del servicio para no ofrecer lo que va a fallar: de quién cuelga cada nivel y quién lo dirige', () => {
        expect(canHangFrom('TEAM', 'SUPERVISION')).toBe(true)
        expect(canHangFrom('TEAM', 'DEPARTMENT')).toBe(true)
        expect(canHangFrom('TEAM', 'TEAM')).toBe(false)
        expect(canHangFrom('SUPERVISION', 'SUPERVISION')).toBe(false)
        expect(canHangFrom('PROJECT', 'PROJECT')).toBe(false)
        expect(canHangFrom('TEAM', 'ZONE')).toBe(false)
        expect(headCategories('DEPARTMENT', 'MAINTENANCE')).toEqual(['CHIEF_MAINTENANCE', 'PROJECT_MANAGER'])
        expect(headCategories('DEPARTMENT', 'CONSTRUCTION')).toEqual(['CHIEF_CONSTRUCTION', 'PROJECT_MANAGER'])
        expect(headCategories('TEAM', 'MAINTENANCE')).toEqual(categoriesAtLeast(2))
        expect(headCategories('PROJECT', null)).toEqual(['PROJECT_MANAGER'])
        expect(headCategories('ZONE', null)).toEqual([])
        expect(LINEMAN_CATEGORIES).toEqual(['WORKER', 'TEAM_LEADER'])
    })

    it('los modelos: la búsqueda con sus filtros, el alta por secciones de su movilidad y la modificación con las capacidades como conjunto', async () => {
        useToken()
        const TYPE = '7b8c9d0e-0000-4000-8000-000000000001'
        const type = {id: TYPE, code: 'UNIMOG-RR', name: 'Unimog bivial', mobility: 'ROAD_RAIL', category: 'HOVERCRAFT', selfPropelled: true,
            portable: null, trackGaugeMm: 1435, railGearType: 'RAIL_WHEEL_DRIVE', needsPreparedAccess: null, seats: 3, craneCapacityT: 5,
            capabilities: ['LASER_SCANNER', 'CRANE'], active: true, version: 4}
        const searches = record('get', `${BASE}/vehicle-types`, () => HttpResponse.json(page([type])))
        const posts = record('post', `${BASE}/vehicle-types`, () => HttpResponse.json(type, {status: 201}))
        const patches = record('patch', `${BASE}/vehicle-types/:id`, () => HttpResponse.json(type))
        const deletes = record('delete', `${BASE}/vehicle-types/:id`, () => new HttpResponse(null, {status: 204}))

        const found = await searchVehicleTypes({search: ' unimog ', mobility: 'ROAD_RAIL', category: 'ROAD_RAIL_TRUCK', capability: 'CRANE', active: true})
        await createVehicleType(newVehicleTypeRequest({code: 'VAN-1', name: 'Furgoneta', mobility: 'ROAD_ONLY', category: 'VAN', selfPropelled: true,
            seats: '3', trackGaugeMm: '1435', railGearType: 'RAIL_WHEEL_DRIVE', transportModeAuthorised: true, craneCapacityT: '4',
            capabilities: ['EARTHING', 'CREW_CABIN'], maxSpeedRoadKmh: '120'}))
        await patchVehicleType(TYPE, vehicleTypePatch(type, {...type, seats: '3', trackGaugeMm: '1435', craneCapacityT: '5',
            capabilities: ['LASER_SCANNER', 'TOWING'], needsPreparedAccess: false, portable: false}))
        await retireVehicleType(TYPE)
        await offerVehicleTypeAgain({...type, active: false, version: 5})

        expect(searches[0].url.search).toBe('?search=unimog&mobility=ROAD_RAIL&category=ROAD_RAIL_TRUCK&capability=CRANE&active=true'
            + '&page=0&size=50&sort=code%2Casc&sort=id%2Casc')
        expect(json(posts[0])).toEqual({code: 'VAN-1', mobility: 'ROAD_ONLY', name: 'Furgoneta', category: 'VAN', selfPropelled: true, portable: false,
            seats: 3, maxSpeedRoadKmh: 120, capabilities: ['CREW_CABIN', 'EARTHING']})
        expect(patches.map((request) => [request.headers.get('content-type'), json(request)])).toEqual([
            [MERGE_PATCH, {craneCapacityT: null, capabilities: ['LASER_SCANNER', 'TOWING'], version: 4}],
            [MERGE_PATCH, {active: true, version: 5}],
        ])
        expect(deletes[0].url.pathname).toBe(`${BASE}/vehicle-types/${TYPE}`)
        expect(vehicleTypePatch(type, {...type, seats: 3, trackGaugeMm: 1435, craneCapacityT: 5.0})).toBeNull()
        expect(VEHICLE_CATEGORY.label(found.content[0].category)).toBe('Desconocido')
        expect(capabilityLabel('LASER_SCANNER')).toBe('LASER_SCANNER')
        expect(capabilityLabel('CRANE')).toBe('Grúa')
        expect(categoriesOf('ROAD_ONLY').map((option) => option.value)).toEqual(['VAN', 'PICKUP', 'CREW_BUS', 'CRANE_TRUCK', 'TRUCK', 'LOW_LOADER', 'CAR'])
        const crane = VEHICLE_TYPE_FIGURES.find((figure) => figure.field === 'craneCapacityT')
        const gauge = VEHICLE_TYPE_FIGURES.find((figure) => figure.field === 'trackGaugeMm')
        expect([figureTravels(crane, 'ROAD_RAIL', ['CRANE']), figureTravels(crane, 'ROAD_RAIL', []), figureTravels(gauge, 'ROAD_ONLY', [])])
            .toEqual([true, false, false])
    })

    it('los sitios de aparcamiento: la búsqueda, el alta sin lo vacío y la modificación, que sin config-read no toca EP, estación ni vía', async () => {
        useToken()
        const SITE = '8c9d0e1f-0000-4000-8000-000000000001'
        const site = {id: SITE, code: 'APT-RSH', name: 'Apartadero', kind: 'SIDING', executionPackageId: 4, stationId: 7, trackId: 12, kp: 12.3,
            railAccess: true, roadAccess: false, latitude: 32.2, longitude: 34.82, active: true, version: 2}
        const searches = record('get', `${BASE}/parking-sites`, () => HttpResponse.json(page([site])))
        const posts = record('post', `${BASE}/parking-sites`, () => HttpResponse.json(site, {status: 201}))
        const patches = record('patch', `${BASE}/parking-sites/:id`, () => HttpResponse.json(site))
        record('delete', `${BASE}/parking-sites/:id`, () => new HttpResponse(null, {status: 204}))

        await searchParkingSites({kind: 'SIDING', executionPackageId: 4, active: true})
        await createParkingSite(newParkingSiteRequest({code: ' APT-RSH ', name: 'Apartadero', kind: 'SIDING', executionPackageId: '4', stationId: null,
            trackId: '12', kp: '12.300', railAccess: true, roadAccess: false, address: ' ', latitude: '', longitude: ''}))
        await patchParkingSite(SITE, parkingSitePatch(site, {...site, executionPackageId: '5', trackId: null, kp: '12.30', latitude: '', longitude: ''}))
        await patchParkingSite(SITE, parkingSitePatch(site, {...site, executionPackageId: null, roadAccess: true}, {readsConfiguration: false}))
        await retireParkingSite(SITE)
        await offerParkingSiteAgain({...site, version: 3})

        expect(searches[0].url.search).toBe('?kind=SIDING&executionPackageId=4&active=true&page=0&size=50&sort=code%2Casc&sort=id%2Casc')
        expect(json(posts[0])).toEqual({code: 'APT-RSH', name: 'Apartadero', kind: 'SIDING', executionPackageId: 4, trackId: 12, kp: 12.3,
            railAccess: true, roadAccess: false})
        expect(patches.map(json)).toEqual([
            {executionPackageId: 5, trackId: null, latitude: null, longitude: null, version: 2},
            {roadAccess: true, version: 2},
            {active: true, version: 3},
        ])
    })

    it('los puntos de acceso de una vía son una lista entera con sus filtros; el de una ubicación viaja con su vía y se lee de trackAccessPoint o del texto', async () => {
        useToken()
        const point = {id: 77, name: 'Acceso km 110+176', trackId: 12, executionPackageId: 4, stationId: 7, kp: 110176, kind: 'PREPARED_ACCESS',
            side: 'LEFT', roadRailAccess: true, maxAxleLoadT: 12.5, maxGrossWeightT: 40, latitude: 31.669342, longitude: 34.574119, enabled: true}
        const lists = record('get', `${BASE}/track-access-points`, () => HttpResponse.json([point]))
        const locations = record('post', `${BASE}/vehicles/:id/locations`, () => HttpResponse.json({kind: 'ON_TRACK'}, {status: 201}))

        await expect(listTrackAccessPoints({trackId: 12, enabled: true})).resolves.toEqual([point])
        await expect(listTrackAccessPoints({executionPackageId: 4})).resolves.toEqual([point])
        // Como página también se lee, por su contenido, como en el backoffice.
        server.use(http.get(`${BASE}/track-access-points`, () => HttpResponse.json({content: [point],
            page: {number: 0, size: 20, totalElements: 1, totalPages: 1}})))
        await expect(listTrackAccessPoints({trackId: 12})).resolves.toEqual([point])
        await recordLocation('v-1', locationRequest({kind: 'ON_TRACK', trackId: '12', kp: '110176', accessPointId: '77', accessPoint: ' km 110 '},
            'ROAD_RAIL'))

        expect(lists.map((request) => request.url.search)).toEqual(['?trackId=12&enabled=true', '?executionPackageId=4'])
        expect(json(locations[0])).toEqual({kind: 'ON_TRACK', trackId: 12, kp: 110176, accessPointId: 77, accessPoint: 'km 110'})
        // Sin vía no viaja (es uno de los de la vía), ni donde no hay vía (en taller), ni en un aparcado de solo carretera.
        expect(locationRequest({kind: 'ON_TRACK', trackId: null, accessPointId: '77'}, 'ROAD_RAIL')).toEqual({kind: 'ON_TRACK'})
        expect(locationRequest({kind: 'IN_WORKSHOP', trackId: '12', accessPointId: '77'}, 'ROAD_RAIL')).toEqual({kind: 'IN_WORKSHOP'})
        expect(locationRequest({kind: 'PARKED', trackId: '12', accessPointId: '77'}, 'ROAD_ONLY')).toEqual({kind: 'PARKED'})
        expect(locationRequest({kind: 'PARKED', trackId: '12', accessPointId: '77'}, 'RAIL_ONLY')).toEqual({kind: 'PARKED', trackId: 12,
            accessPointId: 77})
        // Sin config-read no se elige vía, y con ella tampoco el punto.
        expect(locationRequest({kind: 'ON_TRACK', trackId: '12', accessPointId: '77'}, 'ROAD_RAIL', {readsConfiguration: false}))
            .toEqual({kind: 'ON_TRACK'})
        expect(locationFields('ON_TRACK', 'RAIL_ONLY')).toMatchObject({trackId: true, accessPointId: true, accessPoint: false})

        // El punto de acceso a la vía, por su nombre (#id sin él), gana al texto libre; sin punto, el texto.
        expect(accessPointText({trackAccessPoint: {id: 77, name: 'Acceso km 110+176', kind: 'PREPARED_ACCESS'}, accessPoint: 'km 110'}))
            .toBe('Acceso km 110+176')
        expect(accessPointText({trackAccessPoint: {id: 78, name: null, kind: 'DEPOT'}, accessPoint: null})).toBe('#78')
        expect(accessPointText({trackAccessPoint: null, accessPoint: 'LC-31'})).toBe('LC-31')
        expect(accessPointText({trackAccessPoint: null, accessPoint: null})).toBe('')
        expect(accessPointText(null)).toBe('')
        expect(ACCESS_POINT_KIND.label('LEVEL_CROSSING')).toBe('Paso a nivel')
        expect(ACCESS_POINT_KIND.label('FERRY')).toBe('Desconocido')
    })

    it('los vehículos: la búsqueda, el alta con lo que pide su modelo, la modificación, sus ubicaciones y el tablero por vía y kp', async () => {
        useToken()
        const VEHICLE = '9d0e1f20-0000-4000-8000-000000000001'
        const SHIFT = 'a0b1c2d3-0000-4000-8000-000000000001'
        const railModel = {id: 'model', code: 'DIC-30', mobility: 'RAIL_ONLY', transportModeAuthorised: true}
        const roadModel = {id: 'van', code: 'VAN', mobility: 'ROAD_ONLY'}
        const dresina = {id: VEHICLE, code: 'DR-01', type: railModel, registrationPlate: null, railVehicleNumber: '99 80', owner: 'OWN',
            operationalStatus: 'LIMITED', statusReason: 'Plataforma', manufactureYear: 2019, active: true, version: 6,
            position: {kind: 'TELEPORTED', sourceReference: `mto-maintenance:shift:${SHIFT}`}}
        const searches = record('get', `${BASE}/vehicles`, () => HttpResponse.json(page([dresina])))
        const posts = record('post', `${BASE}/vehicles`, () => HttpResponse.json(dresina, {status: 201}))
        const patches = record('patch', `${BASE}/vehicles/:id`, () => HttpResponse.json(dresina))
        record('delete', `${BASE}/vehicles/:id`, () => new HttpResponse(null, {status: 204}))
        const locations = record('post', `${BASE}/vehicles/:id/locations`, () => HttpResponse.json({kind: 'ON_TRACK'}, {status: 201}))
        const histories = record('get', `${BASE}/vehicles/:id/locations`, () => HttpResponse.json(page([])))
        // MSW da prioridad a lo último que se registra: el tablero, después de los vehículos por id.
        const boards = record('get', `${BASE}/vehicles/positions`, () => HttpResponse.json(page([{vehicle: {code: 'PL-01'}, position: {kind: 'ATTACHED'},
            effective: {kind: 'ON_TRACK', trackId: 12}}])))

        const found = await searchVehicles({search: ' dr ', mobility: 'RAIL_ONLY', status: 'LIMITED', available: true, active: true})
        await createVehicle(newVehicleRequest({code: 'DR-02', typeId: 'model', registrationPlate: 'no viaja', railVehicleNumber: ' 99 81 ',
            owner: 'OWN', ownerCompany: 'no viaja', operationalStatus: 'OPERATIONAL', statusReason: 'no viaja', manufactureYear: '2020'}, railModel))
        await patchVehicle(VEHICLE, vehiclePatch(dresina, {...dresina, typeId: 'model', operationalStatus: 'OPERATIONAL', manufactureYear: '2019',
            railVehicleNumber: '99 80'}, railModel))
        await patchVehicle(VEHICLE, vehiclePatch(dresina, {...dresina, typeId: 'van', registrationPlate: '1234-ABC', manufactureYear: 2019,
            statusReason: 'Plataforma'}, roadModel))
        await retireVehicle(VEHICLE)
        await reactivateVehicle({...dresina, active: false, version: 7})
        await recordLocation(VEHICLE, locationRequest({kind: 'ON_TRACK', parkingSiteId: 'no viaja', executionPackageId: '4', trackId: '12', kp: '10.50',
            latitude: '32', longitude: '34', accessPoint: 'no viaja', description: ' En la playa ', carrierVehicleId: 'no viaja',
            observedAt: '2026-10-16 05:40:00'}, 'RAIL_ONLY'))
        await listLocations(VEHICLE, {from: '2026-10-01', to: '2026-10-16'})
        const board = await fleetPositions({trackId: 12})

        expect(searches[0].url.search).toBe('?search=dr&mobility=RAIL_ONLY&status=LIMITED&available=true&active=true'
            + '&page=0&size=50&sort=code%2Casc&sort=id%2Casc')
        expect(json(posts[0])).toEqual({code: 'DR-02', typeId: 'model', railVehicleNumber: '99 81', manufactureYear: 2020, owner: 'OWN',
            operationalStatus: 'OPERATIONAL'})
        expect(patches.map(json)).toEqual([
            {operationalStatus: 'OPERATIONAL', statusReason: null, version: 6},
            {typeId: 'van', registrationPlate: '1234-ABC', railVehicleNumber: null, version: 6},
            {active: true, version: 7},
        ])
        expect(json(locations[0])).toEqual({kind: 'ON_TRACK', executionPackageId: 4, trackId: 12, kp: 10.5, description: 'En la playa',
            observedAt: new Date(2026, 9, 16, 5, 40).toISOString()})
        expect(histories[0].url.searchParams.get('from')).toBe(new Date(2026, 9, 1).toISOString())
        expect(histories[0].url.searchParams.get('to')).toBe(new Date(2026, 9, 17).toISOString())
        expect(histories[0].url.searchParams.has('sort')).toBe(false)
        expect(boards[0].url.search).toBe('?trackId=12&page=0&size=50&sort=trackId%2Casc&sort=kp%2Casc&sort=vehicleId%2Casc')
        expect(whereOf(board.content[0]).kind).toBe('ON_TRACK')
        expect(shiftIdOf(found.content[0].position)).toBe(SHIFT)
        expect(LOCATION_KIND.label(found.content[0].position.kind)).toBe('Desconocido')
        expect(LOCATION_KIND.label('UNKNOWN')).toBe('Desconocida')
        expect(recordableKinds('ROAD_ONLY')).toEqual(['PARKED', 'ON_ROAD', 'IN_WORKSHOP', 'ATTACHED', 'UNKNOWN'])
    })

    it('la ficha de una persona se pide por su id', async () => {
        useToken()
        const reads = record('get', `${BASE}/people/:id`, () => HttpResponse.json(person()))
        const read = await getPerson(PERSON)
        expect(reads[0].url.pathname).toBe(`${BASE}/people/${PERSON}`)
        expect(read.code).toBe('PER-000003')
    })

    const TYPE = '6a7b8c9d-0000-4000-8000-000000000001'
    const qualificationType = (extra = {}) => ({id: TYPE, code: 'LIC-C', name: 'Driving licence C', kind: 'DRIVING_LICENCE', drivingLicence: 'C',
        validityMonths: 120, description: null, active: true, version: 3, ...extra})

    it('los tipos de cualificación: la búsqueda con su desempate, el alta con el permiso solo en un permiso de conducir, la modificación con lo vaciado, retirar y volver a ofrecer', async () => {
        useToken()
        const searches = record('get', `${BASE}/qualification-types`, () => HttpResponse.json(page([qualificationType(),
            qualificationType({id: 'medico', code: 'MED', kind: 'MEDICAL', drivingLicence: 'D'})])))
        const reads = record('get', `${BASE}/qualification-types/:id`, () => HttpResponse.json(qualificationType()))
        const posts = record('post', `${BASE}/qualification-types`, () => HttpResponse.json(qualificationType(), {status: 201}))
        const patches = record('patch', `${BASE}/qualification-types/:id`, () => HttpResponse.json(qualificationType()))
        const deletes = record('delete', `${BASE}/qualification-types/:id`, () => new HttpResponse(null, {status: 204}))

        const found = await searchQualificationTypes({search: ' lic ', kind: 'DRIVING_LICENCE', active: true, page: 2, size: 20,
            sort: {field: 'name', direction: 'desc'}})
        await searchQualificationTypes()
        await getQualificationType(TYPE)
        await createQualificationType(newQualificationTypeRequest({code: ' LIC-D ', name: 'Driving licence D', kind: 'DRIVING_LICENCE',
            drivingLicence: 'C_E', validityMonths: '120', description: ' '}))
        await createQualificationType(newQualificationTypeRequest({code: 'ALTURA', name: 'Trabajos en altura', kind: 'SAFETY', drivingLicence: 'B',
            validityMonths: '', description: 'Arnés'}))
        await patchQualificationType(TYPE, qualificationTypePatch(qualificationType(), {name: 'Driving licence C', kind: 'VEHICLE_OPERATION',
            drivingLicence: 'C', validityMonths: '', description: 'Nueva'}))
        await retireQualificationType(TYPE)
        await offerQualificationTypeAgain(qualificationType({active: false, version: 4}))

        expect(searches[0].url.search).toBe('?search=lic&kind=DRIVING_LICENCE&active=true&page=1&size=20&sort=name%2Cdesc&sort=id%2Casc')
        expect(searches[1].url.search).toBe('?page=0&size=50&sort=code%2Casc&sort=id%2Casc')
        expect(reads[0].url.pathname).toBe(`${BASE}/qualification-types/${TYPE}`)
        expect(posts.map(json)).toEqual([
            {code: 'LIC-D', name: 'Driving licence D', kind: 'DRIVING_LICENCE', drivingLicence: 'C_E', validityMonths: 120},
            {code: 'ALTURA', name: 'Trabajos en altura', kind: 'SAFETY', description: 'Arnés'},
        ])
        expect(patches.map((request) => [request.headers.get('content-type'), json(request)])).toEqual([
            [MERGE_PATCH, {kind: 'VEHICLE_OPERATION', drivingLicence: null, validityMonths: null, description: 'Nueva', version: 3}],
            [MERGE_PATCH, {active: true, version: 4}],
        ])
        expect(deletes[0].url.pathname).toBe(`${BASE}/qualification-types/${TYPE}`)
        expect(qualificationTypePatch(qualificationType(), {name: ' Driving licence C ', kind: 'DRIVING_LICENCE', drivingLicence: 'C',
            validityMonths: '120.0', description: ''})).toBeNull()
        expect(QUALIFICATION_KIND.label(found.content[1].kind)).toBe('Desconocido')
        expect(DRIVING_LICENCE.label(found.content[1].drivingLicence)).toBe('Desconocido')
        expect(QUALIFICATION_KIND.selectable().map((option) => option.value)).not.toContain('UNKNOWN')
        expect([takesDrivingLicence('DRIVING_LICENCE'), takesDrivingLicence('SAFETY'), takesDrivingLicence('UNKNOWN')]).toEqual([true, false, false])
    })

    it('las cualificaciones de una persona: la lista entera, el alta sin lo vacío, la modificación con lo vaciado y la versión, y quitar', async () => {
        useToken()
        const HELD = '7c8d9e0f-0000-4000-8000-000000000001'
        const held = {id: HELD, personId: PERSON, qualificationType: {id: TYPE, code: 'LIC-C', name: 'Driving licence C', kind: 'DRIVING_LICENCE'},
            reference: 'C-1234', issuedOn: '2016-01-01', expiresOn: '2026-12-31', notes: 'Renovar', expired: false, version: 2}
        const lists = record('get', `${BASE}/people/:id/qualifications`, () => HttpResponse.json([held]))
        const posts = record('post', `${BASE}/people/:id/qualifications`, () => HttpResponse.json(held, {status: 201}))
        const patches = record('patch', `${BASE}/people/:id/qualifications/:qualificationId`, () => HttpResponse.json(held))
        const deletes = record('delete', `${BASE}/people/:id/qualifications/:qualificationId`, () => new HttpResponse(null, {status: 204}))

        const list = await listPersonQualifications(PERSON)
        await addPersonQualification(PERSON, personQualificationRequest({qualificationTypeId: TYPE, reference: ' ', issuedOn: '2026-10-10',
            expiresOn: null, notes: ''}))
        const values = personQualificationFormValues(held)
        await patchPersonQualification(PERSON, HELD, personQualificationPatch(held, {...values, reference: '', expiresOn: '2031-12-31', notes: ' Renovar '}))
        await removePersonQualification(PERSON, HELD)

        expect(lists[0].url.pathname).toBe(`${BASE}/people/${PERSON}/qualifications`)
        expect(lists[0].url.search).toBe('')
        expect(list).toHaveLength(1)
        expect(json(posts[0])).toEqual({qualificationTypeId: TYPE, issuedOn: '2026-10-10'})
        expect(patches[0].url.pathname).toBe(`${BASE}/people/${PERSON}/qualifications/${HELD}`)
        expect([patches[0].headers.get('content-type'), json(patches[0])]).toEqual([MERGE_PATCH, {reference: null, expiresOn: '2031-12-31', version: 2}])
        expect(deletes[0].url.pathname).toBe(`${BASE}/people/${PERSON}/qualifications/${HELD}`)
        expect(personQualificationPatch(held, values)).toBeNull()
        expect(values).toEqual({qualificationTypeId: TYPE, reference: 'C-1234', issuedOn: '2016-01-01', expiresOn: '2026-12-31', notes: 'Renovar'})
        // El alta no ofrece lo que la persona ya tiene ni lo retirado: el servicio respondería 409 QUA-001.
        expect(offeredQualificationTypes([{id: TYPE, active: true}, {id: 'otro', active: true}, {id: 'viejo', active: false}], [held])
            .map((type) => type.id)).toEqual(['otro'])
    })

    it('cómo está una caducidad: caducada, que caduca en 30 días o menos, vigente o sin fecha; manda lo que diga el servicio', () => {
        const today = '2026-10-17'
        expect(EXPIRY_WARNING_DAYS).toBe(30)
        expect(daysBetween('2026-10-17', '2026-11-16')).toBe(30)
        expect(daysBetween('2026-10-17', '2026-10-14')).toBe(-3)
        expect(daysBetween(null, '2026-10-14')).toBeNull()
        expect(expiryState('2026-10-14', {today})).toEqual({state: 'EXPIRED', daysLeft: -3})
        expect(expiryState('2026-10-17', {today})).toEqual({state: 'EXPIRING', daysLeft: 0})
        expect(expiryState('2026-11-16', {today})).toEqual({state: 'EXPIRING', daysLeft: 30})
        expect(expiryState('2026-11-17', {today})).toEqual({state: 'VALID', daysLeft: 31})
        expect(expiryState(null, {today})).toEqual({state: 'NONE', daysLeft: null})
        // En la zona del servicio puede ser otro día: si dice que no ha caducado, aún es el último día; si dice que sí, lo está.
        expect(expiryState('2026-10-16', {today, expired: false})).toEqual({state: 'EXPIRING', daysLeft: 0})
        expect(expiryState('2026-10-17', {today, expired: true})).toEqual({state: 'EXPIRED', daysLeft: 0})
        expect(expiryState(null, {today, expired: true}).state).toBe('EXPIRED')
    })

    it('los documentos de un vehículo: la lista, el alta con su tipo, la modificación con la versión, y quitar; un tipo nuevo se lee como desconocido', async () => {
        useToken()
        const VEHICLE = '9d0e1f20-0000-4000-8000-000000000001'
        const DOCUMENT = 'bc1d2e3f-0000-4000-8000-000000000001'
        const document = {id: DOCUMENT, vehicleId: VEHICLE, kind: 'ROAD_INSPECTION', reference: 'ITV-2026-118', issuedOn: '2026-02-28',
            expiresOn: '2027-02-28', notes: null, expired: false, version: 4}
        const lists = record('get', `${BASE}/vehicles/:id/documents`, () => HttpResponse.json([document, {...document, id: 'x', kind: 'NOISE'}]))
        const posts = record('post', `${BASE}/vehicles/:id/documents`, () => HttpResponse.json(document, {status: 201}))
        const patches = record('patch', `${BASE}/vehicles/:id/documents/:documentId`, () => HttpResponse.json(document))
        const deletes = record('delete', `${BASE}/vehicles/:id/documents/:documentId`, () => new HttpResponse(null, {status: 204}))

        const list = await listVehicleDocuments(VEHICLE)
        await addVehicleDocument(VEHICLE, vehicleDocumentRequest({kind: 'INSURANCE', reference: ' POL-77 ', issuedOn: null, expiresOn: '2027-01-15',
            notes: ''}))
        const values = vehicleDocumentFormValues(document)
        await patchVehicleDocument(VEHICLE, DOCUMENT, vehicleDocumentPatch(document, {...values, expiresOn: '2028-02-28', issuedOn: null}))
        await removeVehicleDocument(VEHICLE, DOCUMENT)

        expect(lists[0].url.pathname).toBe(`${BASE}/vehicles/${VEHICLE}/documents`)
        expect(json(posts[0])).toEqual({kind: 'INSURANCE', reference: 'POL-77', expiresOn: '2027-01-15'})
        expect(patches[0].url.pathname).toBe(`${BASE}/vehicles/${VEHICLE}/documents/${DOCUMENT}`)
        expect([patches[0].headers.get('content-type'), json(patches[0])]).toEqual([MERGE_PATCH, {issuedOn: null, expiresOn: '2028-02-28', version: 4}])
        expect(deletes[0].url.pathname).toBe(`${BASE}/vehicles/${VEHICLE}/documents/${DOCUMENT}`)
        expect(vehicleDocumentPatch(document, values)).toBeNull()
        expect(VEHICLE_DOCUMENT_KIND.label(list[1].kind)).toBe('Desconocido')
        expect(offeredDocumentKinds(VEHICLE_DOCUMENT_KIND.selectable(), list).map((option) => option.value))
            .toEqual(['RAIL_INSPECTION', 'INSURANCE', 'CRANE_CERTIFICATE', 'PLATFORM_CERTIFICATE', 'OTHER'])
    })

    it('las ausencias de una persona: la lista, el alta sin lo vacío, la modificación con la versión, quitar y los días que dura', async () => {
        useToken()
        const PERSON = '5f6a7b8c-0000-4000-8000-000000000001'
        const ABSENCE = 'cd2e3f40-0000-4000-8000-000000000001'
        const absence = {id: ABSENCE, personId: PERSON, kind: 'VACATION', startsOn: '2026-11-02', endsOn: '2026-11-13', notes: 'Otoño', version: 2}
        const lists = record('get', `${BASE}/people/:id/absences`, () => HttpResponse.json([absence, {...absence, id: 'x', kind: 'SABBATICAL'}]))
        const posts = record('post', `${BASE}/people/:id/absences`, () => HttpResponse.json(absence, {status: 201}))
        const patches = record('patch', `${BASE}/people/:id/absences/:absenceId`, () => HttpResponse.json(absence))
        const deletes = record('delete', `${BASE}/people/:id/absences/:absenceId`, () => new HttpResponse(null, {status: 204}))

        const list = await listAbsences(PERSON)
        await addAbsence(PERSON, absenceRequest({kind: 'SICK_LEAVE', startsOn: '2026-12-01', endsOn: '2026-12-03', notes: ' '}))
        const values = absenceFormValues(absence)
        await patchAbsence(PERSON, ABSENCE, absencePatch(absence, {...values, endsOn: '2026-11-20', notes: ''}))
        await removeAbsence(PERSON, ABSENCE)

        expect(lists[0].url.pathname).toBe(`${BASE}/people/${PERSON}/absences`)
        expect(json(posts[0])).toEqual({kind: 'SICK_LEAVE', startsOn: '2026-12-01', endsOn: '2026-12-03'})
        expect(patches[0].url.pathname).toBe(`${BASE}/people/${PERSON}/absences/${ABSENCE}`)
        expect([patches[0].headers.get('content-type'), json(patches[0])]).toEqual([MERGE_PATCH, {endsOn: '2026-11-20', notes: null, version: 2}])
        expect(deletes[0].url.pathname).toBe(`${BASE}/people/${PERSON}/absences/${ABSENCE}`)
        expect(absencePatch(absence, values)).toBeNull()
        expect(absenceDays(absence)).toBe(12)
        expect(absenceDays({startsOn: '2026-11-02', endsOn: '2026-11-02'})).toBe(1)
        expect(ABSENCE_KIND.label(list[1].kind)).toBe('Desconocido')
    })

    it('el taller de un vehículo: planificar o abrir, modificar con lo que su estado deja, cada transición su POST y lo que admite cada estado', async () => {
        useToken()
        const VEHICLE = '9d0e1f20-0000-4000-8000-000000000002'
        const REPAIR = 'de3f4051-0000-4000-8000-000000000001'
        const open = {id: REPAIR, code: 'REP-000007', vehicleId: VEHICLE, kind: 'BREAKDOWN', status: 'OPEN', immobilises: true, description: 'Fuga',
            workshop: null, plannedFrom: null, plannedTo: '2026-10-24', openedAt: '2026-10-19T06:10:00Z', closedAt: null, odometerKm: 48210,
            engineHours: 3120.5, cost: null, notes: null, version: 1}
        const lists = record('get', `${BASE}/vehicles/:id/repairs`, () => HttpResponse.json([open, {...open, id: 'y', status: 'ON_HOLD', kind: 'PAINT'}]))
        const posts = record('post', `${BASE}/vehicles/:id/repairs`, () => HttpResponse.json(open, {status: 201}))
        const patches = record('patch', `${BASE}/vehicles/:id/repairs/:repairId`, () => HttpResponse.json(open))
        const transitions = record('post', `${BASE}/vehicles/:id/repairs/:repairId/:transition`, () => HttpResponse.json(open))

        const list = await listRepairs(VEHICLE)
        await createRepair(VEHICLE, repairRequest({...repairFormValues(null), kind: 'SERVICE', description: ' Revisión anual ', workshop: '',
            plannedFrom: '2026-11-09', plannedTo: '2026-11-11', cost: '1250.50'}))
        await createRepair(VEHICLE, repairRequest({...repairFormValues(null), status: 'OPEN', kind: 'BREAKDOWN', immobilises: false, description: 'Luz'}))
        const values = repairFormValues(open)
        await patchRepair(VEHICLE, REPAIR, repairPatch(open, {...values, plannedTo: null, cost: '18450', immobilises: false}))
        await transitionRepair(VEHICLE, REPAIR, 'close')

        expect(lists[0].url.pathname).toBe(`${BASE}/vehicles/${VEHICLE}/repairs`)
        expect(posts.map(json)).toEqual([
            {status: 'PLANNED', kind: 'SERVICE', immobilises: true, description: 'Revisión anual', plannedFrom: '2026-11-09', plannedTo: '2026-11-11',
                cost: 1250.5},
            {status: 'OPEN', kind: 'BREAKDOWN', immobilises: false, description: 'Luz'},
        ])
        expect([patches[0].headers.get('content-type'), json(patches[0])]).toEqual([MERGE_PATCH, {plannedTo: null, cost: 18450, version: 1}])
        expect(transitions[0].url.pathname).toBe(`${BASE}/vehicles/${VEHICLE}/repairs/${REPAIR}/close`)
        expect(repairPatch(open, values)).toBeNull()
        const closed = {...open, status: 'CLOSED'}
        expect(repairPatch(closed, {...repairFormValues(closed), plannedTo: '2026-12-01', notes: 'Pagada'})).toEqual({notes: 'Pagada', version: 1})
        expect(['PLANNED', 'OPEN', 'CLOSED', 'CANCELLED', 'ON_HOLD'].map((status) => repairActions({status})))
            .toEqual([['open', 'edit', 'cancel'], ['close', 'edit', 'cancel'], ['edit'], ['edit'], []])
        expect([isLiveRepair({status: 'OPEN'}), isLiveRepair({status: 'CLOSED'})]).toEqual([true, false])
        expect([REPAIR_STATUS.label(list[1].status), REPAIR_KIND.label(list[1].kind)]).toEqual(['Desconocido', 'Desconocido'])
    })

    it('el dispositivo GPS de un vehículo viaja en el alta y en la modificación, vaciarlo es null, y su origen se lee «GPS»', () => {
        const type = {id: 't', mobility: 'ROAD_ONLY', transportModeAuthorised: false}
        const vehicle = {id: 'v1', code: 'VAN-1', type, registrationPlate: '12-345-67', owner: 'OWN', operationalStatus: 'OPERATIONAL',
            telematicsDeviceId: 'GPS-4471', version: 3}
        const values = {code: 'VAN-1', typeId: 't', registrationPlate: '12-345-67', owner: 'OWN', operationalStatus: 'OPERATIONAL',
            telematicsDeviceId: ' GPS-4471 '}
        expect(newVehicleRequest(values, type).telematicsDeviceId).toBe('GPS-4471')
        expect(vehiclePatch(vehicle, values, type)).toBeNull()
        expect(vehiclePatch(vehicle, {...values, telematicsDeviceId: ''}, type)).toEqual({telematicsDeviceId: null, version: 3})
        expect(LOCATION_SOURCE.label('TELEMATICS')).toBe('GPS')
    })

    it('el informe de puestos y perfiles se pide entero y en cuatro secciones, y Keycloak caído es su 503 KCK-503', async () => {
        useToken()
        const report = {generatedAt: '2026-10-19T07:00:00Z', peopleChecked: 3, usersWithPosition: 2, wrongProfile: [], severalProfiles: [],
            withoutProfile: [], withoutRecord: [{personId: null, username: 'old.user', profiles: ['mto-position-worker']}]}
        const gets = record('get', `${BASE}/reports/position-discrepancies`, () => HttpResponse.json(report))

        expect(await positionDiscrepancies()).toEqual(report)
        expect(gets[0].url.pathname).toBe(`${BASE}/reports/position-discrepancies`)
        expect(DISCREPANCY_SECTIONS.map((section) => section.key)).toEqual(['wrongProfile', 'severalProfiles', 'withoutProfile', 'withoutRecord'])
        // «Sin usuario activo» es del servicio de ahora: sin la clave, la sección no existe; un motivo nuevo se dice tal cual.
        expect(withoutActiveUserOf(report)).toBeNull()
        expect(withoutActiveUserOf({...report, withoutActiveUser: [{personId: 'p', username: 'ido', reason: 'USER_DISABLED'}]})).toHaveLength(1)
        expect(['USER_NOT_FOUND', 'USER_DISABLED', 'OTHER'].map(withoutUserReason)).toEqual(['El usuario no existe', 'Usuario desactivado', 'OTHER'])
        // El usuario de una persona: desactivado solo si el servicio lo dice (un servicio anterior no lo dice).
        expect([hasDisabledUser({username: 'a', userEnabled: false}), hasDisabledUser({username: 'a'}), hasDisabledUser({username: 'a', userEnabled: true}),
            hasDisabledUser({username: null, userEnabled: false})]).toEqual([true, false, false, false])

        server.use(http.get(`${BASE}/reports/position-discrepancies`, () => HttpResponse.json({status: 503, error: 'Service Unavailable',
            message: 'Keycloak cannot be read now', errorCode: 'KCK-503'}, {status: 503})))
        const error = await positionDiscrepancies().catch((failure) => failure)
        expect(error).toBeInstanceOf(UnavailableError)
        expect(error.code).toBe('KCK-503')
    })

    it('los instrumentos: la búsqueda con «calibración caduca antes de», el alta, la modificación con lo vaciado, retirar, reactivar y su historial', async () => {
        useToken()
        const INSTRUMENT = 'ab0c1d2e-0000-4000-8000-000000000001'
        const instrument = {id: INSTRUMENT, code: 'PT-01', name: 'Pértiga 1', kind: 'EARTHING_POLE', serialNumber: 'SN-1', calibratedOn: '2026-03-31',
            calibrationExpiresOn: '2027-03-31', calibrationExpired: false, notes: null, active: true, version: 5}
        const searches = record('get', `${BASE}/instruments`, () => HttpResponse.json(page([instrument, {...instrument, id: 'laser', kind: 'LASER'}])))
        const reads = record('get', `${BASE}/instruments/:id`, () => HttpResponse.json(instrument))
        const posts = record('post', `${BASE}/instruments`, () => HttpResponse.json(instrument, {status: 201}))
        const patches = record('patch', `${BASE}/instruments/:id`, () => HttpResponse.json(instrument))
        const deletes = record('delete', `${BASE}/instruments/:id`, () => new HttpResponse(null, {status: 204}))

        const found = await searchInstruments({search: ' pt ', kind: 'EARTHING_POLE', active: true, calibrationExpiresBefore: '2026-12-31'})
        await searchInstruments({sort: {field: 'calibrationExpiresOn', direction: 'asc'}})
        await getInstrument(INSTRUMENT)
        await createInstrument(newInstrumentRequest({code: ' PT-05 ', name: 'Pértiga 5', kind: 'EARTHING_POLE', serialNumber: ' ', calibratedOn: null,
            calibrationExpiresOn: '', notes: ''}))
        await patchInstrument(INSTRUMENT, instrumentPatch(instrument, {name: 'Pértiga 1', kind: 'EARTHING_POLE', serialNumber: '', calibratedOn: '2026-10-05',
            calibrationExpiresOn: null, notes: 'Revisada'}))
        await retireInstrument(INSTRUMENT)
        await reactivateInstrument({...instrument, active: false, version: 6})

        expect(searches[0].url.search).toBe('?search=pt&kind=EARTHING_POLE&active=true&calibrationExpiresBefore=2026-12-31'
            + '&page=0&size=50&sort=code%2Casc&sort=id%2Casc')
        expect(searches[1].url.search).toBe('?page=0&size=50&sort=calibrationExpiresOn%2Casc&sort=id%2Casc')
        expect(reads[0].url.pathname).toBe(`${BASE}/instruments/${INSTRUMENT}`)
        expect(json(posts[0])).toEqual({code: 'PT-05', name: 'Pértiga 5', kind: 'EARTHING_POLE'})
        expect(patches.map((request) => [request.headers.get('content-type'), json(request)])).toEqual([
            [MERGE_PATCH, {serialNumber: null, calibratedOn: '2026-10-05', calibrationExpiresOn: null, notes: 'Revisada', version: 5}],
            [MERGE_PATCH, {active: true, version: 6}],
        ])
        expect(deletes[0].url.pathname).toBe(`${BASE}/instruments/${INSTRUMENT}`)
        expect(instrumentPatch(instrument, {...instrument, name: ' Pértiga 1 '})).toBeNull()
        expect(instrumentRevisionsPath(INSTRUMENT)).toBe(`${BASE}/instruments/${INSTRUMENT}/revisions`)
        expect(INSTRUMENT_KIND.label(found.content[1].kind)).toBe('Desconocido')
        expect(INSTRUMENT_KIND.parse(found.content[1].kind)).toBe('UNKNOWN')
    })

    it('el modelo dice la habilitación de su conductor: en el alta solo si se elige, al modificar por su id, y vaciarla viaja a null', async () => {
        useToken()
        const MODEL = '7b8c9d0e-0000-4000-8000-000000000001'
        const RR = '6a7b8c9d-0000-4000-8000-000000000004'
        const model = {id: MODEL, code: 'UNIMOG-RR', name: 'Unimog bivial', mobility: 'ROAD_RAIL', category: 'ROAD_RAIL_TRUCK', selfPropelled: true,
            portable: false, railGearType: 'RAIL_WHEEL_DRIVE', capabilities: [], version: 4,
            requiredDriverQualification: {id: RR, code: 'RR-OPERATOR', name: 'Road-rail machine operator', kind: 'VEHICLE_OPERATION'}}
        const posts = record('post', `${BASE}/vehicle-types`, () => HttpResponse.json(model, {status: 201}))
        const base = {code: 'VAN-1', name: 'Furgoneta', mobility: 'ROAD_ONLY', category: 'VAN', selfPropelled: true, capabilities: []}

        await createVehicleType(newVehicleTypeRequest({...base, requiredDriverQualificationTypeId: RR}))
        await createVehicleType(newVehicleTypeRequest({...base, requiredDriverQualificationTypeId: null}))

        expect(posts.map((request) => json(request).requiredDriverQualificationTypeId)).toEqual([RR, undefined])
        const same = {...model, requiredDriverQualificationTypeId: RR}
        expect(vehicleTypePatch(model, same)).toBeNull()
        expect(vehicleTypePatch(model, {...same, requiredDriverQualificationTypeId: TYPE})).toEqual({requiredDriverQualificationTypeId: TYPE, version: 4})
        expect(vehicleTypePatch(model, {...same, requiredDriverQualificationTypeId: null})).toEqual({requiredDriverQualificationTypeId: null, version: 4})
        expect(vehicleTypePatch({...model, requiredDriverQualification: null}, {...same, requiredDriverQualificationTypeId: ''})).toBeNull()
    })

    it('un usuario repetido es un 409 PER-409 con la forma de los de mantenimiento', async () => {
        useToken()
        record('post', `${BASE}/people`, () => HttpResponse.json({
            timestamp: '2026-10-16T06:07:00Z', status: 409, error: 'CONFLICT', message: 'Username equipo.jefe is already in use',
            path: '/api/v1/resources/people', method: 'POST', errorCode: 'PER-409', correlationId: 'corr-r1', validationErrors: [],
        }, {status: 409}))

        const error = await failure(createPerson({firstName: 'Otra', lastName: 'Persona', category: 'WORKER', username: 'equipo.jefe'}))

        expect(error).toBeInstanceOf(ConflictError)
        expect(error.code).toBe('PER-409')
        expect(error.reference).toBe('corr-r1')
    })
})

describe('notification/*.js: la bandeja, el registro y los accesos de mto-notification', () => {
    const BASE = '/api/notifications'
    const N1 = '5e6f7a8b-0000-4000-8000-000000000501'
    const N2 = '5e6f7a8b-0000-4000-8000-000000000502'
    const EVENT = '5e6f7a8b-0000-4000-8000-000000000511'
    const ORDER = '5e6f7a8b-0000-4000-8000-000000000521'
    const item = (id, read, severity) => ({
        id, ruleKey: 'maintenance.order.urgent', category: 'MAINTENANCE', severity, title: 'Orden urgente MO-000012', body: 'Revisar hoy',
        link: `/mantenimiento/ordenes/${ORDER}`, subjectType: 'order', subjectId: ORDER, activityEventId: EVENT, createdAt: '2026-09-28T06:07:00Z',
        read, readAt: read ? '2026-09-28T07:00:00Z' : null,
    })
    const event = (category, actorKind, supersededBy = null) => ({
        id: EVENT, seq: 118, sourceService: 'mto-users', sourceEventId: 'u-ev-1', category, type: 'users.user.created', severity: 'INFO',
        occurredAt: '2026-09-28T06:07:00Z', recordedAt: '2026-09-28T06:07:01Z',
        actor: {kind: actorKind, username: 'usuarios.responsable', id: 'a0000000-0000-4000-8000-000000000042'},
        subject: {type: 'user', id: 'u-1', label: 'nueva.persona'}, correlationId: 'corr-n7', eventCount: 1,
        payload: {targetUsername: 'nueva.persona', temporaryCredential: true, actions: ['VERIFY_EMAIL']}, supersededBy, unknownTomorrow: 1,
    })
    const page = (content, {number = 0, size = 20, totalElements = content.length} = {}) => ({
        content, page: {number, size, totalElements, totalPages: Math.ceil(totalElements / size), first: number === 0, last: true},
    })
    const notificationError = (status, errorCode, message, validationErrors = [], correlationId = null) => HttpResponse.json({
        timestamp: '2026-09-28T06:07:00Z', status, error: 'ERROR', message, path: '/api/v1/notifications', method: 'GET', errorCode,
        correlationId, validationErrors,
    }, {status})

    it('la bandeja se pide con sus filtros, la más reciente primero, y una gravedad nueva se lee como desconocida', async () => {
        useToken()
        const lists = record('get', `${BASE}/inbox`, (_request, call) => HttpResponse.json(call === 1
            ? page([item(N1, false, 'CRITICAL'), item(N2, true, 'FATAL')], {totalElements: 2})
            : page([], {number: 1})))

        const result = await searchInbox({unread: true, category: 'MAINTENANCE', from: '2026-09-01'})
        // Sin filtros no viaja ninguno, y con una columna createdAt desempata: el servicio no admite el id.
        await searchInbox({unread: false, page: 2, sort: {field: 'severity', direction: 'asc'}})

        expect(lists[0].headers.get('authorization')).toBe('Bearer token-1')
        expect(lists[0].url.search).toBe(`?unread=true&category=MAINTENANCE&from=${encodeURIComponent(startOfDayInstant('2026-09-01'))}`
            + '&page=0&size=20&sort=createdAt%2Cdesc')
        expect(lists[1].url.search).toBe('?page=1&size=20&sort=severity%2Casc&sort=createdAt%2Cdesc')
        expect(INBOX_PAGE_SIZE).toBe(20)
        const [unread, read] = result.content
        expect([unread.read, unread.readAt, unread.link]).toEqual([false, null, `/mantenimiento/ordenes/${ORDER}`])
        expect([read.read, read.readAt]).toEqual([true, '2026-09-28T07:00:00Z'])
        expect([ACTIVITY_SEVERITY.label(unread.severity), ACTIVITY_SEVERITY.label(read.severity), ACTIVITY_SEVERITY.parse(read.severity)])
            .toEqual(['Crítica', 'Desconocido', 'UNKNOWN'])
        expect(result.totalElements).toBe(2)
    })

    it('el contador está acotado, y las marcas son POST sin cuerpo; un NTF-404 se lee por alias', async () => {
        useToken()
        record('get', `${BASE}/inbox/unread-count`, () => HttpResponse.json({count: 100, capped: true}))
        const marks = record('post', `${BASE}/inbox/:id/read`, (request) => (new URL(request.url).pathname.includes(N1)
            ? HttpResponse.json(item(N1, true, 'CRITICAL'))
            : notificationError(404, 'NTF-404', `Notification ${N2} is not addressed to config.responsable`, [], 'corr-n1')))
        const readAll = record('post', `${BASE}/inbox/read-all`, () => HttpResponse.json({allReadUntil: '2026-09-28T06:07:00Z'}))

        const count = await unreadCount()
        const marked = await markRead(N1)
        const all = await markAllRead()
        const notMine = await failure(markRead(N2))

        expect([count, unreadCountText(count), unreadCountText({count: 3, capped: false}), unreadCountText(null)]).toEqual([
            {count: 100, capped: true}, '100+', '3', ''])
        expect(marked.read).toBe(true)
        expect(all.allReadUntil).toBe('2026-09-28T06:07:00Z')
        expect([...marks, ...readAll].map((request) => [request.method, request.body, request.headers.get('content-type')])).toEqual([
            ['POST', '', null], ['POST', '', null], ['POST', '', null]])
        expect(notMine).toBeInstanceOf(NotFoundError)
        expect([notMine.code, notMine.reference]).toEqual(['NTF-404', 'corr-n1'])
        expect(errorMessage(notMine)).toBe('Esa notificación ya no existe o no va dirigida a ti.')
    })

    it('el registro se busca con todos sus filtros, includeSuperseded solo viaja verdadero, y el detalle trae el payload', async () => {
        useToken()
        const searches = record('get', `${BASE}/activity`, (_request, call) => HttpResponse.json(call === 1
            ? page([event('USERS', 'PERSON'), {...event('TELEMETRY', 'ROBOT', EVENT), id: N2}], {size: 50})
            : page([], {size: 50})))
        const details = record('get', `${BASE}/activity/:id`, () => HttpResponse.json(event('USERS', 'SERVICE')))

        const result = await searchActivity({category: 'USERS', type: ' users.user.created ', actorUsername: 'usuarios.responsable',
            subjectType: 'user', subjectId: 'u-1', severity: 'INFO', sourceService: 'mto-users', from: '2026-09-01', to: '2026-09-30',
            includeSuperseded: true})
        await searchActivity({includeSuperseded: false, type: '  '})
        const detail = await getActivityEvent(EVENT)
        const access = await failure(searchActivity({category: 'ACCESS'}))

        expect(searches[0].url.search).toBe('?category=USERS&type=users.user.created&actorUsername=usuarios.responsable&subjectType=user'
            + `&subjectId=u-1&severity=INFO&sourceService=mto-users&from=${encodeURIComponent(startOfDayInstant('2026-09-01'))}`
            + `&to=${encodeURIComponent(endOfDayInstant('2026-09-30'))}&includeSuperseded=true&page=0&size=50`
            + '&sort=occurredAt%2Cdesc&sort=seq%2Cdesc')
        expect(searches[1].url.search).toBe('?page=0&size=50&sort=occurredAt%2Cdesc&sort=seq%2Cdesc')
        expect(ACTIVITY_PAGE_SIZE).toBe(50)
        const [created, superseded] = result.content
        expect([actorText(created.actor), subjectText(created.subject), created.correlationId]).toEqual(['usuarios.responsable',
            'user nueva.persona', 'corr-n7'])
        expect([ACTIVITY_CATEGORY.label(superseded.category), ACTOR_KIND.label(superseded.actor.kind), superseded.supersededBy])
            .toEqual(['Desconocido', 'Desconocido', EVENT])
        expect(details[0].url.pathname).toBe(`${BASE}/activity/${EVENT}`)
        expect(actorText(detail.actor, {withKind: true})).toBe('usuarios.responsable (Servicio)')
        expect(detail.payload).toEqual({targetUsername: 'nueva.persona', temporaryCredential: true, actions: ['VERIFY_EMAIL']})
        expect(access.message).toMatch(/accesos/)
        expect(searches).toHaveLength(2)
        expect(activityCategories().map((option) => option.value)).toEqual(['USERS', 'CONFIGURATION', 'MAINTENANCE', 'STOCK', 'FIELD', 'RESOURCES', 'PRODUCTION', 'SYSTEM'])
    })

    it('quién y sobre qué se nombran como en el backoffice: sin nombre de usuario, su clase; sin etiqueta, el id', () => {
        expect(actorText({kind: 'SYSTEM', username: null})).toBe('Sistema')
        expect(actorText({kind: 'SYSTEM', username: null}, {withKind: true})).toBe('Sistema')
        expect(actorText({kind: null, username: 'alice'}, {withKind: true})).toBe('alice')
        expect(actorText(null)).toBe('')
        expect(subjectText({type: 'order', id: 'MO-000012', label: null})).toBe('order MO-000012')
        expect(subjectText({type: 'profile', id: null, label: null})).toBe('profile')
        expect(subjectText({type: null, id: 'u-1', label: 'nueva.persona'})).toBe('nueva.persona')
    })

    it('los accesos se buscan por usuario, IP, tipo y resultado; una IP que no lo es no llega a pedirse', async () => {
        useToken()
        const searches = record('get', `${BASE}/access`, () => HttpResponse.json(page([
            {id: EVENT, seq: 7, type: 'access.login.failed', severity: 'WARNING', outcome: 'FAILURE', occurredAt: '2026-09-28T06:07:00Z',
                recordedAt: '2026-09-28T06:07:20Z', username: 'config.lector', userId: 'a-41', ipAddress: '10.0.0.7', correlationId: null,
                eventCount: 1, payload: {error: 'invalid_user_credentials', username: 'config.lector'}},
            {id: N2, seq: 8, type: 'access.login.streak', severity: 'CRITICAL', outcome: 'BLOCKED', occurredAt: '2026-09-28T06:08:00Z',
                recordedAt: '2026-09-28T06:08:20Z', username: 'config.lector', userId: null, ipAddress: '10.0.0.7', correlationId: null,
                eventCount: 3, payload: {dimension: 'username', value: 'config.lector', count: 3}},
        ], {size: 50})))

        const result = await searchAccess({username: ' config.lector ', ipAddress: '10.0.0.7', type: 'access.login.failed', outcome: 'FAILURE'})
        const notAnIp = await failure(searchAccess({ipAddress: 'dead.beef'}))

        expect(searches[0].url.search).toBe('?username=config.lector&ipAddress=10.0.0.7&type=access.login.failed&outcome=FAILURE'
            + '&page=0&size=50&sort=occurredAt%2Cdesc&sort=seq%2Cdesc')
        expect(searches).toHaveLength(1)
        expect(notAnIp.message).toMatch(/dead\.beef/)
        const [failed, streak] = result.content
        expect([ACCESS_OUTCOME.label(failed.outcome), failed.payload.error]).toEqual(['Fallido', 'invalid_user_credentials'])
        expect([ACCESS_OUTCOME.label(streak.outcome), streak.eventCount, streak.payload.count]).toEqual(['Desconocido', 3, 3])
        expect(['10.0.0.7', '255.255.255.255', '::1', 'fe80::1', '::ffff:10.0.0.7'].map(isIpLiteral)).toEqual([true, true, true, true, true])
        expect(['10.0.0.', '10.0.0', '256.1.1.1', 'dead.beef', 'mto-gateway', '', '1.2.3.4.5'].map(isIpLiteral))
            .toEqual([false, false, false, false, false, false, false])
    })

    it('un sort que el servicio no admite es un 400 REQ-400 sobre el campo sort, leído por alias', async () => {
        useToken()
        record('get', `${BASE}/activity`, () => notificationError(400, 'REQ-400', 'Invalid sort property.',
            [{field: 'sort', message: "unsupported property 'payload'"}], 'corr-n2'))

        const invalid = await failure(searchActivity({sort: {field: 'payload', direction: 'asc'}}))

        expect(invalid).toBeInstanceOf(ValidationError)
        expect([invalid.status, invalid.code, invalid.reference]).toEqual([400, 'REQ-400', 'corr-n2'])
        expect(invalid.fieldErrors).toEqual([{field: 'sort', code: null, message: "unsupported property 'payload'"}])
    })

    it('el enlace de una notificación: una ruta de la aplicación, un http(s) absoluto, o nada', () => {
        expect(notificationTarget('/actividad?category=SYSTEM&type=system.source.stalled')).toEqual({path: '/actividad?category=SYSTEM&type=system.source.stalled'})
        expect(notificationTarget(` /mantenimiento/ordenes/${ORDER} `)).toEqual({path: `/mantenimiento/ordenes/${ORDER}`})
        expect(notificationTarget('https://estado.example/incidencia/7')).toEqual({url: 'https://estado.example/incidencia/7'})
        expect(notificationTarget('HTTP://estado.example')).toEqual({url: 'http://estado.example/'})
        for (const discarded of ['//evil.example/x', '/\\evil.example', 'javascript:alert(1)', 'mailto:a@b.c', 'ftp://x', 'actividad', '',
            null, '/actividad\nX-Header: 1']) {
            expect(notificationTarget(discarded), String(discarded)).toBeNull()
        }
    })

    it('una línea del registro que ya no existe es un ACT-404, que se dice como tal', async () => {
        useToken()
        record('get', `${BASE}/activity/:id`, () => notificationError(404, 'ACT-404', `Activity event with id ${EVENT} was not found`))

        const missing = await failure(getActivityEvent(EVENT))

        expect(missing).toBeInstanceOf(NotFoundError)
        expect(errorMessage(missing)).toBe('Esa línea del registro ya no existe.')
    })

    it('el desempate es el de cada servicio, y no se repite si el orden ya lleva su campo', () => {
        expect(sortWithTieBreak(null, 'occurredAt,desc', 'seq,desc')).toEqual(['occurredAt,desc', 'seq,desc'])
        expect(sortWithTieBreak({field: 'type', direction: 'asc'}, 'occurredAt,desc', 'seq,desc')).toEqual(['type,asc', 'seq,desc'])
        expect(sortWithTieBreak(null, 'createdAt,desc', 'createdAt,desc')).toEqual(['createdAt,desc'])
        expect(sortWithTieBreak({field: 'createdAt', direction: 'asc'}, 'createdAt,desc', 'createdAt,desc')).toEqual(['createdAt,asc'])
        expect(sortWithTieBreak({field: 'title', direction: 'desc'}, 'createdAt,desc', 'createdAt,desc')).toEqual(['title,desc', 'createdAt,desc'])
        expect(sortWithTieBreak(null, ['trackId,asc', 'startKp,asc'])).toEqual(['trackId,asc', 'startKp,asc', 'id,asc'])
    })

    it('la administración: las reglas cargadas y el estado de las fuentes se leen como los da el servicio', async () => {
        useToken('token-1')
        const rules = record('get', `${BASE}/admin/rules`, () => HttpResponse.json({
            source: 'classpath:notification-rules.yml',
            variables: {'large-burst-threshold': 50},
            rules: [
                {key: 'maintenance-order-urgent', events: ['maintenance.order.created'], when: "payload.type == 'URGENT'", severity: 'CRITICAL',
                    audiences: ['PROFILE:mto-maintenance-manager', 'USER:#{payload.assignedUser}'], channels: ['inbox', 'email'],
                    title: 'Orden urgente', body: 'Cuerpo', link: '/mantenimiento/ordenes/#{event.subjectId}', throttleWindow: 'PT30M',
                    throttleKey: '#{payload.code}', keyOfTomorrow: 1},
                {key: 'rara', events: null, when: null, severity: 'FATAL', audiences: null, channels: null, title: null, link: null},
            ],
        }))
        const sources = record('get', `${BASE}/admin/sources`, () => HttpResponse.json({
            cursors: [
                {kind: 'KEYCLOAK_LOGIN', lastEventTime: '2026-09-28T06:07:00Z', leaseOwner: 'pod-1', leaseUntil: '2026-09-28T06:08:00Z',
                    lastPollAt: '2026-09-28T06:07:10Z', lastSuccessAt: '2026-09-28T06:07:10Z', lastError: null},
                {kind: 'KEYCLOAK_WEBHOOK', lastEventTime: null},
            ],
            inbox: [{sourceService: 'mto-maintenance', status: 'PROCESSED', total: 1204}, {sourceService: 'mto-stock', status: 'PARKED', total: 2}],
            openBursts: 3,
            deliveries: {PENDING: 1, SENT: 40, DEFERRED: 7},
        }))

        const loaded = await loadedRules()
        const status = await sourcesStatus()

        expect(rules[0].headers.get('authorization')).toBe('Bearer token-1')
        expect(loaded.source).toBe('classpath:notification-rules.yml')
        expect(loaded.variables).toEqual({'large-burst-threshold': 50})
        expect(loaded.rules[0]).toMatchObject({key: 'maintenance-order-urgent', throttleWindow: 'PT30M', channels: ['inbox', 'email']})
        expect(ACTIVITY_SEVERITY.label(loaded.rules[1].severity)).toBe('Desconocido')
        expect(loaded.rules[1]).toMatchObject({events: [], audiences: [], channels: []})
        expect(sources[0].url.pathname).toBe(`${BASE}/admin/sources`)
        expect(status.cursors.map((cursor) => SOURCE_CURSOR_KIND.label(cursor.kind))).toEqual(['Accesos de Keycloak', 'Desconocido'])
        expect(SOURCE_CURSOR_KIND.label('KEYCLOAK_ADMIN')).toBe('Administración de Keycloak')
        expect(status.inbox.map((count) => INBOX_MESSAGE_STATUS.label(count.status))).toEqual(['Procesado', 'Desconocido'])
        expect(INBOX_MESSAGE_STATUS.selectable().map((option) => option.label)).toEqual(['Recibido', 'En proceso', 'Procesado', 'Fallido'])
        expect(status.openBursts).toBe(3)
        expect(status.deliveries).toEqual({PENDING: 1, SENT: 40, DEFERRED: 7})
    })

    it('la administración: las entregas se filtran y se ordenan en el servicio, y solo una fallida o una omitida se reintenta', async () => {
        useToken()
        const delivery = (id, status, scope = 'RECIPIENT') => ({
            id, notificationId: N1, channel: 'email', scope, audienceKey: 'PROFILE:mto-ops', recipient: 'ops@mto.local',
            recipientUsername: 'config.ops', status, attempts: 3, maxAttempts: 5, nextAttemptAt: null, sentAt: null,
            lastError: 'Connection refused', createdAt: '2026-09-28T06:07:00Z',
        })
        const lists = record('get', `${BASE}/admin/deliveries`, (_request, call) => HttpResponse.json(call === 1
            ? page([delivery('d-1', 'FAILED'), delivery('d-2', 'BOUNCED', 'TOPIC')], {size: 50})
            : page([], {size: 50})))
        const retries = record('post', `${BASE}/admin/deliveries/:id/retry`, (request) => {
            const id = new URL(request.url).pathname.split('/').at(-2)
            if (id === 'd-sent') {
                return notificationError(409, 'DLV-409', 'Delivery d-sent is SENT')
            }
            return id === 'd-gone' ? notificationError(404, 'DLV-404', 'Delivery d-gone was not found') : HttpResponse.json(delivery(id, 'PENDING'))
        })

        const filtered = await searchDeliveries({status: 'FAILED', channel: ' email ', notificationId: ` ${N1} `,
            sort: {field: 'status', direction: 'asc'}})
        await searchDeliveries()
        await searchDeliveries({sort: {field: 'createdAt', direction: 'asc'}, page: 2})
        const retried = await retryDelivery('d-1')
        const conflict = await failure(retryDelivery('d-sent'))
        const gone = await failure(retryDelivery('d-gone'))

        expect(lists[0].url.search).toBe(`?status=FAILED&channel=email&notificationId=${N1}&page=0&size=50&sort=status%2Casc&sort=createdAt%2Cdesc`)
        expect(lists[1].url.search).toBe('?page=0&size=50&sort=createdAt%2Cdesc')
        expect(lists[2].url.search).toBe('?page=1&size=50&sort=createdAt%2Casc')
        expect(DELIVERIES_PAGE_SIZE).toBe(50)
        // Un id a medias no llega al servicio, que respondería 400.
        await expect(searchDeliveries({notificationId: '5e6f7a8b-0000'})).rejects.toThrow(/No es el id/)
        expect(lists).toHaveLength(3)

        expect(filtered.content.map((row) => DELIVERY_STATUS.label(row.status))).toEqual(['Fallida', 'Desconocido'])
        expect(filtered.content.map((row) => DELIVERY_SCOPE.label(row.scope))).toEqual(['Destinatario', 'Desconocido'])
        expect(DELIVERY_STATUS.selectable().map((option) => option.label)).toEqual(['Pendiente', 'En curso', 'Enviada', 'Fallida', 'Omitida'])
        expect(['PENDING', 'IN_PROGRESS', 'SENT', 'FAILED', 'SKIPPED', 'BOUNCED', null].map(canRetryDelivery))
            .toEqual([false, false, false, true, true, false, false])
        expect(deliveryRecipient(filtered.content[0])).toBe('ops@mto.local (config.ops)')
        expect(deliveryRecipient({recipient: 'ops@mto.local', recipientUsername: null})).toBe('ops@mto.local')
        expect(deliveryRecipient({recipient: null, audienceKey: 'PROFILE:mto-ops'})).toBe('PROFILE:mto-ops')

        expect(retries[0].method).toBe('POST')
        expect(retries[0].url.pathname).toBe(`${BASE}/admin/deliveries/d-1/retry`)
        expect(retries[0].body).toBe('')
        expect(retried.status).toBe('PENDING')
        expect(conflict).toBeInstanceOf(ConflictError)
        expect(conflict.code).toBe('DLV-409')
        expect(gone).toBeInstanceOf(NotFoundError)
        expect(gone.code).toBe('DLV-404')
    })

    it('la administración: las colas de mensajes muertos se cuentan, se miran y se reprocesan, y sus errores llegan tipados', async () => {
        useToken()
        const queue = (source, messages) => ({source, queue: `mto.notification.${source}.queue`,
            deadLetterQueue: `mto.notification.${source}.queue.dlq`, messages})
        const lists = record('get', `${BASE}/admin/dead-letters`, (_request, call) => HttpResponse.json(call === 1
            ? {enabled: true, queues: [queue('maintenance', 3), queue('stock', 0), queue('field', null)]}
            : {enabled: false, queues: null}))
        const peeks = record('get', `${BASE}/admin/dead-letters/:source`, (request) => {
            const source = new URL(request.url).pathname.split('/').at(-1)
            if (source !== 'maintenance') {
                return notificationError(404, 'SRC-404', `Source ${source} is not configured`)
            }
            return HttpResponse.json({
                source, deadLetterQueue: 'mto.notification.maintenance.queue.dlq', messages: 3,
                peeked: [
                    {
                        message: {messageId: 'm-1', sourceService: 'mto-maintenance', eventType: 'MAINTENANCE_ORDER_CREATED',
                            aggregateType: 'order', aggregateId: 'o-1', exchange: 'mto.maintenance.exchange',
                            routingKey: 'mto.maintenance.order.created', deathReason: 'rejected', deathCount: 2,
                            deadLetteredAt: '2026-09-28T06:07:00Z', payloadBytes: 812, problem: null},
                        inbox: {status: 'FAILED', attempts: 3, failedAt: '2026-09-28T06:07:00Z', failureReason: 'No rule engine'},
                    },
                    {message: {messageId: null, problem: 'The body is not an envelope'}, inbox: null},
                ],
            })
        })
        const runs = record('post', `${BASE}/admin/dead-letters/:source/reprocess`, (request, call) => {
            const source = new URL(request.url).pathname.split('/').at(-2)
            if (source === 'field') {
                return notificationError(409, 'SRC-409', 'The queue does not exist')
            }
            if (source === 'stock') {
                return notificationError(503, 'SRC-503', 'The broker is unavailable')
            }
            return HttpResponse.json(call === 1
                ? {source, deadLetterQueue: 'q.dlq', requested: 10, fetched: 3, processed: 1, duplicates: 1, failed: 1, remaining: 1,
                    stoppedBy: 'EMPTY', results: [
                        {messageId: 'm-1', eventType: 'X', routingKey: 'k', outcome: 'PROCESSED', reason: null},
                        {messageId: 'm-2', eventType: 'X', routingKey: 'k', outcome: 'PARKED', reason: 'later'},
                    ]}
                : {source, deadLetterQueue: 'q.dlq', requested: 20, fetched: 0, stoppedBy: 'BROKER_GONE', remaining: null, results: null})
        })

        const queues = await deadLetterQueues()
        const off = await deadLetterQueues()
        const peek = await peekDeadLetters('maintenance', {max: 5})
        await peekDeadLetters('maintenance')
        const unknownSource = await failure(peekDeadLetters('nope'))
        const first = await reprocessDeadLetters('maintenance', 10)
        const second = await reprocessDeadLetters('maintenance', 20)
        const noQueue = await failure(reprocessDeadLetters('field', 20))
        const broker = await failure(reprocessDeadLetters('stock', 20))

        expect(lists[0].url.pathname).toBe(`${BASE}/admin/dead-letters`)
        expect(queues.enabled).toBe(true)
        expect(queues.queues.map(hasMessages)).toEqual([true, false, false])
        expect(off).toEqual({enabled: false, queues: []})

        expect(peeks.map((request) => request.url.pathname + request.url.search)).toEqual([
            `${BASE}/admin/dead-letters/maintenance?max=5`, `${BASE}/admin/dead-letters/maintenance?max=${DEAD_LETTER_PEEK}`,
            `${BASE}/admin/dead-letters/nope?max=20`])
        expect(peek.peeked[0].message).toMatchObject({messageId: 'm-1', deathCount: 2, payloadBytes: 812})
        expect(INBOX_MESSAGE_STATUS.label(peek.peeked[0].inbox.status)).toBe('Fallido')
        expect(peek.peeked[1]).toEqual({message: {messageId: null, problem: 'The body is not an envelope'}, inbox: null})
        expect(unknownSource).toBeInstanceOf(NotFoundError)
        expect(unknownSource.code).toBe('SRC-404')

        expect(runs[0].method).toBe('POST')
        expect(runs[0].url.pathname + runs[0].url.search).toBe(`${BASE}/admin/dead-letters/maintenance/reprocess?max=10`)
        expect(runs[0].body).toBe('')
        expect(first).toMatchObject({requested: 10, fetched: 3, processed: 1, duplicates: 1, failed: 1, remaining: 1, stoppedBy: 'EMPTY'})
        expect(first.results.map((result) => REPROCESS_OUTCOME.label(result.outcome))).toEqual(['Procesado', 'Desconocido'])
        expect(REPROCESS_STOP.label(first.stoppedBy)).toBe('la cola se quedó sin mensajes')
        expect(REPROCESS_STOP.isKnown(second.stoppedBy)).toBe(false)
        expect(second.remaining).toBeNull()
        expect(second.results).toEqual([])
        expect(noQueue).toBeInstanceOf(ConflictError)
        expect(noQueue.code).toBe('SRC-409')
        expect(broker).toBeInstanceOf(UnavailableError)
        expect(broker.code).toBe('SRC-503')

        // Fuera de 1..100 no se llama: el servicio respondería 400 VAL-001.
        for (const max of [0, 101, 2.5, '', null]) {
            await expect(reprocessDeadLetters('maintenance', max)).rejects.toThrow(/de 1 a 100/)
        }
        expect(runs).toHaveLength(4)
    })

    it('la administración: un correo de prueba y un aviso general viajan con su cuerpo, y sus rechazos llegan tipados', async () => {
        useToken()
        const created = (ruleKey, audiences) => ({id: N1, ruleKey, category: 'SYSTEM', severity: 'INFO', title: 'x', audiences,
            createdAt: '2026-09-28T06:07:00Z', createdBy: 'notificacion.responsable'})
        const mails = record('post', `${BASE}/admin/test-email`, (_request, call) => (call === 1
            ? HttpResponse.json(created('test-email', ['USER:notificacion.responsable']), {status: 202})
            : notificationError(400, 'REQ-VALIDATION', 'Validation failed', [{field: 'to', message: 'must be a well-formed email address'}])))
        const broadcasts = record('post', `${BASE}/admin/broadcasts`, (_request, call) => (call === 1
            ? HttpResponse.json(created('manual-broadcast', ['PROFILE:mto-ops']), {status: 201, headers: {Location: '/api/v1/x'}})
            : notificationError(422, 'NTF-422', 'Unknown audience kind TEAM')))

        const mail = await sendTestEmail('  ops@mto.local ')
        const badMail = await failure(sendTestEmail('ops@'))
        const request = broadcastRequest({
            title: '  Parada programada del sábado ', body: '   ', link: '', severity: 'WARNING',
            audiences: 'PROFILE:mto-ops\n\n  CLIENT_ROLE:mto-notification-api:notification-inbox \nPROFILE:mto-ops',
            channels: ['email', 'inbox'],
        })
        const sent = await sendBroadcast(request)
        const rejected = await failure(sendBroadcast({...request, audiences: ['TEAM:a']}))

        expect(JSON.parse(mails[0].body)).toEqual({to: 'ops@mto.local'})
        expect(mail.ruleKey).toBe('test-email')
        expect(badMail).toBeInstanceOf(ValidationError)
        expect(badMail.fieldErrors).toEqual([expect.objectContaining({field: 'to', message: 'must be a well-formed email address'})])
        expect(JSON.parse(broadcasts[0].body)).toEqual({
            title: 'Parada programada del sábado', severity: 'WARNING',
            audiences: ['PROFILE:mto-ops', 'CLIENT_ROLE:mto-notification-api:notification-inbox'], channels: ['inbox', 'email'],
        })
        expect(sent.audiences).toEqual(['PROFILE:mto-ops'])
        expect(broadcastRequest({title: 'a', body: ' b ', link: ' /notificaciones ', severity: 'INFO', audiences: 'USER:a', channels: ['inbox']}))
            .toEqual({title: 'a', body: 'b', link: '/notificaciones', severity: 'INFO', audiences: ['USER:a'], channels: ['inbox']})
        expect(rejected).toBeInstanceOf(ValidationError)
        expect(rejected.code).toBe('NTF-422')
        expect(rejected.hasFieldErrors).toBe(false)
    })

    it('la administración: una audiencia se comprueba con la regla del servicio antes de viajar', () => {
        for (const valid of ['USER:nombre.de.usuario', 'USER_ID:9f1c', 'PROFILE:mto-admin', 'CLIENT_ROLE:mto-stock-api:stock-read',
            'profile:mto-admin', 'user-id:9f1c', ' client-role : mto-stock-api:stock-read ']) {
            expect(audienceProblem(valid), valid).toBeNull()
        }
        expect(audienceProblem('mto-admin')).toBe('«mto-admin» no es CLASE:clave')
        expect(audienceProblem(':mto-admin')).toBe('«:mto-admin» no es CLASE:clave')
        expect(audienceProblem('PROFILE:  ')).toBe('«PROFILE:» no es CLASE:clave')
        expect(audienceProblem('TEAM:a')).toBe('«TEAM:a»: la clase es USER, USER_ID, PROFILE o CLIENT_ROLE')
        expect(audienceProblem('CLIENT_ROLE:stock-read')).toBe('«CLIENT_ROLE:stock-read»: un rol de cliente es CLIENT_ROLE:cliente:rol')
        expect(audienceProblem(`USER:${'a'.repeat(300)}`)).toBe('Una audiencia tiene como mucho 300 caracteres')

        expect(audiencesOf(' USER:a \r\n\nPROFILE:b\nUSER:a')).toEqual(['USER:a', 'PROFILE:b'])
        expect(audiencesProblem(' \n ')).toBe('Al menos una audiencia')
        expect(audiencesProblem('USER:a\nTEAM:b\nmal')).toBe('«TEAM:b»: la clase es USER, USER_ID, PROFILE o CLIENT_ROLE')
        expect(audiencesProblem('USER:a\nPROFILE:b')).toBeNull()
        expect(BROADCAST_CHANNELS).toEqual([{value: 'inbox', label: 'Bandeja'}, {value: 'email', label: 'Correo'}])

        expect(emailProblem('  ')).toBe('La dirección es obligatoria')
        expect(emailProblem('ops@')).toBe('No tiene forma de email')
        expect(emailProblem(`${'a'.repeat(315)}@mto.local`)).toBe('Como mucho 320 caracteres')
        expect(emailProblem(' ops@mto.local ')).toBeNull()
        expect(linkProblem('')).toBeNull()
        expect(linkProblem('/notificaciones')).toBeNull()
        expect(linkProblem('https://estado.example/x')).toBeNull()
        expect(linkProblem('notificaciones')).toBe('Una ruta de la aplicación (/notificaciones) o una dirección http(s)')
        expect(linkProblem(`/${'a'.repeat(500)}`)).toBe('Como mucho 500 caracteres')
    })
})

describe('production/*.js: el avance de la obra y los partes diarios de mto-production', () => {
    const BASE = '/api/production'
    const REPORT = '5e6f7081-0000-4000-8000-000000000001'
    const TEAM = '6f708192-0000-4000-8000-000000000002'
    const RUN = '708192a3-0000-4000-8000-000000000003'
    const json = (request) => JSON.parse(request.body)
    const page = (content, {number = 0, size = 20} = {}) => ({
        content, page: {number, size, totalElements: content.length, totalPages: 1, first: true, last: true},
    })
    const report = (extra = {}) => ({
        id: REPORT, code: 'PR-000042', reportDate: '2026-12-03', shift: 'NIGHT', status: 'DRAFT', teamId: TEAM, teamCode: 'C-01',
        teamName: 'Montaje 1', executionPackageId: 4, notes: 'Sin novedad', incidents: null, people: [], entries: [], version: 3, ...extra,
    })

    it('el panel de la obra se pide con su ámbito y sus días, sin los que no se dicen, y se descarga con la misma consulta', async () => {
        useToken()
        Object.defineProperty(URL, 'createObjectURL', {value: vi.fn(() => 'blob:mto/1'), configurable: true})
        Object.defineProperty(URL, 'revokeObjectURL', {value: vi.fn(), configurable: true})
        const saved = []
        vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function click() {
            saved.push(this.download)
        })
        const dashboards = record('get', `${BASE}/progress/dashboard`, (request) => (new URL(request.url).searchParams.has('format')
            ? new HttpResponse('PK', {headers: {'Content-Type': 'application/octet-stream'}})
            : HttpResponse.json({progress: {ratio: 0.3913}, situations: [{situation: 'PAUSED', activities: 1}]})))

        const dashboard = await getProductionDashboard({executionPackageId: null, trackId: null, from: null, to: null})
        await getProductionDashboard({executionPackageId: 8, trackId: 9, from: '2026-10-01', to: '2026-12-31'})
        await downloadProductionDashboard({executionPackageId: 8}, 'pdf')
        await downloadProductionDashboard({executionPackageId: 8}, 'xlsx')

        expect(dashboards.map((request) => request.url.search)).toEqual(['', '?executionPackageId=8&trackId=9&from=2026-10-01&to=2026-12-31',
            '?executionPackageId=8&format=pdf', '?executionPackageId=8&format=xlsx'])
        expect([dashboard.progress.ratio, ACTIVITY_SITUATION.label(dashboard.situations[0].situation), ACTIVITY_SITUATION.label('NOT_DUE')])
            .toEqual([0.3913, 'Desconocido', 'Aún no tocan'])
        expect(saved).toEqual(['panel-produccion.pdf', 'panel-produccion.xlsx'])
    })

    it('el avance: el resumen y las vías con su paquete solo si se elige, la tira de una vía y los rendimientos entre fechas', async () => {
        useToken()
        const summaries = record('get', `${BASE}/progress`, () => HttpResponse.json({ratio: 0.25, activities: [{activityCode: 'POLE_ERECTION', status: 'LATE'}]}))
        const tracks = record('get', `${BASE}/progress/tracks`, () => HttpResponse.json([{trackId: 7, ratio: 0.5, activities: []}]))
        const strips = record('get', `${BASE}/tracks/:trackId/progress`, () => HttpResponse.json({trackId: 7, elements: [], wireRuns: []}))
        const teams = record('get', `${BASE}/progress/teams`, () => HttpResponse.json([{teamCode: 'C-01', perDay: 6}]))

        const summary = await progressSummary()
        await progressSummary(4)
        expect(await progressByTrack(4)).toHaveLength(1)
        await trackProgress(7)
        expect(await teamPerformance({executionPackageId: 4, from: '2026-12-01', to: '2026-12-31'})).toEqual([{teamCode: 'C-01', perDay: 6}])

        expect(summaries.map((request) => request.url.search)).toEqual(['', '?executionPackageId=4'])
        expect(tracks[0].url.search).toBe('?executionPackageId=4')
        expect(strips[0].url.pathname).toBe(`${BASE}/tracks/7/progress`)
        expect(teams[0].url.search).toBe('?executionPackageId=4&from=2026-12-01&to=2026-12-31')
        // Un estado de avance, de celda o de parte que esta aplicación no conoce se lee como desconocido.
        expect(PROGRESS_STATUS.label(summary.activities[0].status)).toBe('Desconocido')
        expect(CELL_STATE.parse('REVIEWED')).toBe('UNKNOWN')
        expect(REPORT_STATUS.parse('ARCHIVED')).toBe('UNKNOWN')

        // El mapa de una vía se pide a su ruta y llega ya calculado; una fase o un estado nuevos se leen como desconocidos.
        const maps = record('get', `${BASE}/tracks/:trackId/map`, () => HttpResponse.json({trackId: 7, ratio: 0.4, poles: [], spans: [],
            devices: [], wireRuns: [{id: 'r1', code: 'C-01', segments: [{fromKp: 50, toKp: 100, startPosition: 0, endPosition: 1,
                state: 'DONE', assumed: true}]}], stages: [{stage: 'COMMISSIONING', ratio: 0.1, state: 'BLOCKED'}]}))
        const map = await trackMap(7)
        expect(maps[0].url.pathname).toBe(`${BASE}/tracks/7/map`)
        expect(maps[0].url.search).toBe('')
        expect(WORK_STAGE.label(map.stages[0].stage)).toBe('Desconocido')
        expect(MAP_STATE.parse(map.stages[0].state)).toBe('UNKNOWN')
        expect(MAP_STATE.label('IN_PROGRESS')).toBe('En curso')
        // Por dónde va lo tendido de un cantón, tal como lo da el servicio.
        expect(map.wireRuns[0].segments).toEqual([{fromKp: 50, toKp: 100, startPosition: 0, endPosition: 1, state: 'DONE', assumed: true}])
        expect([isDraft({status: 'ARCHIVED'}), isSubmitted({status: 'ARCHIVED'})]).toEqual([false, false])
    })

    it('los partes: la lista con sus filtros y su desempate, el alta sin lo vacío, el merge-patch con la versión y sus transiciones', async () => {
        useToken()
        const searches = record('get', `${BASE}/daily-reports`, () => HttpResponse.json(page([report()])))
        const posts = record('post', `${BASE}/daily-reports`, () => HttpResponse.json(report(), {status: 201}))
        const patches = record('patch', `${BASE}/daily-reports/:id`, () => HttpResponse.json(report()))
        const deletes = record('delete', `${BASE}/daily-reports/:id`, () => new HttpResponse(null, {status: 204}))
        const transitions = record('post', `${BASE}/daily-reports/:id/:transition`, () => HttpResponse.json(report({status: 'SUBMITTED'})))

        const found = await searchReports({search: ' PR-0 ', teamId: TEAM, executionPackageId: 4, status: 'SUBMITTED', shift: 'NIGHT',
            from: '2026-12-01', to: '2026-12-31', page: 2, sort: {field: 'code', direction: 'asc'}})
        await searchReports()
        await createReport(newReportRequest({reportDate: '2026-12-03', shift: 'DAY', teamId: TEAM, executionPackageId: '4', notes: ' ', incidents: ' Lluvia '}))
        await patchReport(REPORT, reportPatch(report(), {reportDate: '2026-12-04', shift: 'NIGHT', notes: '', incidents: 'Corte de vía tarde'}))
        expect(reportPatch(report(), {reportDate: '2026-12-03', shift: 'NIGHT', notes: 'Sin novedad', incidents: ''})).toBeNull()
        await submitReport(REPORT)
        await approveReport(REPORT)
        await rejectReport(REPORT, ' Faltan los macizos ')
        await deleteReport(REPORT)

        expect(found.totalElements).toBe(1)
        expect(searches[0].url.search).toBe(`?search=PR-0&teamId=${TEAM}&executionPackageId=4&status=SUBMITTED&shift=NIGHT`
            + '&from=2026-12-01&to=2026-12-31&page=1&size=20&sort=code%2Casc&sort=id%2Cdesc')
        expect(searches[1].url.search).toBe('?page=0&size=20&sort=reportDate%2Cdesc&sort=id%2Cdesc')
        expect(json(posts[0])).toEqual({reportDate: '2026-12-03', shift: 'DAY', teamId: TEAM, executionPackageId: 4, incidents: 'Lluvia'})
        expect([patches[0].headers.get('content-type'), json(patches[0])]).toEqual(
            [MERGE_PATCH, {reportDate: '2026-12-04', notes: null, incidents: 'Corte de vía tarde', version: 3}])
        expect(transitions.map((request) => [request.url.pathname.split('/').pop(), request.body])).toEqual(
            [['submit', ''], ['approve', ''], ['reject', '{"reason":"Faltan los macizos"}']])
        expect(deletes[0].url.pathname).toBe(`${BASE}/daily-reports/${REPORT}`)
    })

    it('las líneas y las personas de un parte: varios elementos de una vez, unos metros exactos, quitar una línea y la lista entera de quién trabajó', async () => {
        useToken()
        const posts = record('post', `${BASE}/daily-reports/:id/entries`, () => HttpResponse.json([{id: 'l1', warning: 'Sin izado de poste'}], {status: 201}))
        const deletes = record('delete', `${BASE}/daily-reports/:id/entries/:entryId`, () => new HttpResponse(null, {status: 204}))
        const puts = record('put', `${BASE}/daily-reports/:id/people`, () => HttpResponse.json(report()))

        const created = await addEntries(REPORT, elementEntriesRequest('FOUNDATION_CONCRETE', ['e1', 'e2'], ' '))
        await addEntries(REPORT, wireRunEntryRequest('MESSENGER_STRINGING', RUN, '640.5', ' Hasta el 68-2.05 '))
        await removeEntry(REPORT, 'l1')
        await replacePeople(REPORT, peopleRequest([{personId: 'p1', hours: '8', fullName: 'no viaja'}, {personId: 'p2', hours: '6.5'}]))

        expect(created[0].warning).toBe('Sin izado de poste')
        expect(posts.map(json)).toEqual([
            {activityCode: 'FOUNDATION_CONCRETE', elementIds: ['e1', 'e2']},
            {activityCode: 'MESSENGER_STRINGING', wireRunId: RUN, quantity: 640.5, notes: 'Hasta el 68-2.05'},
        ])
        expect(deletes[0].url.pathname).toBe(`${BASE}/daily-reports/${REPORT}/entries/l1`)
        expect(json(puts[0])).toEqual({people: [{personId: 'p1', hours: 8}, {personId: 'p2', hours: 6.5}]})
    })

    it('los vehículos de un parte viajan enteros y sin repetir, la flota se pide activa, y un servicio anterior no tiene ni la clave ni la ruta', async () => {
        useToken()
        const saved = {...report(), vehicles: [{vehicleId: 'v1', code: 'V-01', name: 'Dresina 1'}, {vehicleId: 'v2', code: 'V-02', name: null}]}
        const puts = record('put', `${BASE}/daily-reports/:id/vehicles`, () => HttpResponse.json(saved))
        const fleets = record('get', `${BASE}/vehicles`, () => HttpResponse.json([{id: 'v1', code: 'V-01', name: 'Dresina 1', typeCode: 'DR',
            typeName: 'Dresina', mobility: 'RAIL', active: true, available: true, operationalStatus: 'OPERATIONAL'}]))

        const answered = await replaceVehicles(REPORT, ['v1', 'v2', 'v1'])
        await replaceVehicles(REPORT, [])
        const fleet = await listFleet({active: true})

        expect(puts.map((request) => [request.url.pathname, json(request)])).toEqual([
            [`${BASE}/daily-reports/${REPORT}/vehicles`, {vehicleIds: ['v1', 'v2']}],
            [`${BASE}/daily-reports/${REPORT}/vehicles`, {vehicleIds: []}],
        ])
        expect(reportVehiclesOf(answered).map(reportVehicleLabel)).toEqual(['V-01 · Dresina 1', '#V-02'])
        expect(reportVehiclesOf(report())).toEqual([])
        expect([fleets[0].url.search, fleet[0].code]).toEqual(['?active=true', 'V-01'])

        server.use(http.get(`${BASE}/vehicles`, () => HttpResponse.json({status: 404, error: 'Not Found', message: 'No static resource',
            errorCode: 'HTTP-404'}, {status: 404})))
        expect(await listFleet({active: true}).catch((failure) => failure)).toBeInstanceOf(NotFoundError)
        expect([isMeasuredOnWireRuns({scope: 'WIRE_RUN'}), isMeasuredOnWireRuns({scope: 'PROFILE'}), isMeasuredOnWireRuns(null)]).toEqual([true, false, false])
    })

    it('el material de un parte: se apunta con los ids del almacén y su cantidad exacta, se quita, se sincroniza, y lo que admite cada línea', async () => {
        useToken()
        const posts = record('post', `${BASE}/daily-reports/:id/materials`, () => HttpResponse.json({id: 'm1', stockStatus: 'PENDING'}, {status: 201}))
        const deletes = record('delete', `${BASE}/daily-reports/:id/materials/:lineId`, () => new HttpResponse(null, {status: 204}))
        const syncs = record('post', `${BASE}/daily-reports/:id/materials/:lineId/sync`, () => HttpResponse.json(
            {id: 'm1', stockStatus: 'REJECTED', stockErrorCode: 'STK-001', stockError: 'Not enough stock'}))

        await addMaterial(REPORT, productionMaterialRequest({materialId: {id: 'mat-1', code: 'HA-25'}, warehouseId: {id: 'wh-1'},
            quantity: '1234567890123.123456', notes: ' '}))
        await removeProductionMaterial(REPORT, 'm1')
        const synced = await syncProductionMaterial(REPORT, 'm1')

        // Una cantidad de 19 cifras no cabe en un número de JavaScript: viaja como texto, cifra a cifra.
        expect(json(posts[0])).toEqual({materialId: 'mat-1', warehouseId: 'wh-1', quantity: '1234567890123.123456'})
        expect(deletes[0].url.pathname).toBe(`${BASE}/daily-reports/${REPORT}/materials/m1`)
        expect([syncs[0].url.pathname, syncs[0].body]).toEqual([`${BASE}/daily-reports/${REPORT}/materials/m1/sync`, ''])
        expect(MATERIAL_SYNC_STATUS.label(synced.stockStatus)).toBe('Rechazada')
        // Una línea se quita de un borrador si seguro que no salió (sin respuesta, pudo salir), y se sincroniza en un
        // parte enviado o aprobado.
        const line = (stockStatus) => ({stockStatus})
        expect(['PENDING', 'FAILED', 'REJECTED', 'SYNCED', 'NEW'].map((status) => isRemovableMaterial({status: 'DRAFT'}, line(status))))
            .toEqual([true, false, true, false, false])
        expect(['PENDING', 'FAILED', 'REJECTED', 'SYNCED', 'NEW'].map((status) => isSyncableMaterial({status: 'SUBMITTED'}, line(status))))
            .toEqual([true, true, true, false, false])
        expect([isSyncableMaterial({status: 'DRAFT'}, line('PENDING')), isSyncableMaterial({status: 'APPROVED'}, line('FAILED')),
            isRemovableMaterial({status: 'SUBMITTED'}, line('PENDING')), isSyncableMaterial({status: 'ARCHIVED'}, line('FAILED'))])
            .toEqual([false, true, false, false])
    })

    it('un parte repetido, un elemento ya hecho y un parte fuera del ámbito llegan tipados con su código', async () => {
        useToken()
        const error = (status, errorCode, message) => HttpResponse.json({status, error: 'x', message, errorCode, path: '/x'}, {status})
        server.use(
            http.post(`${BASE}/daily-reports`, () => error(409, 'RPT-001', 'The team already has a report for that date and shift')),
            http.post(`${BASE}/daily-reports/:id/entries`, () => error(409, 'PRG-001', 'Already recorded in PR-000040')),
            http.post(`${BASE}/daily-reports/:id/submit`, () => error(403, 'SCP-403', 'Team C-02 is outside your scope')),
        )

        await expect(createReport({})).rejects.toMatchObject({name: 'ConflictError', code: 'RPT-001'})
        await expect(addEntries(REPORT, {})).rejects.toMatchObject({name: 'ConflictError', code: 'PRG-001'})
        const denied = await submitReport(REPORT).catch((failure) => failure)
        expect(denied).toBeInstanceOf(ForbiddenError)
        expect(errorMessage(denied)).toContain('Queda fuera de tu ámbito')
    })

    it('los cantones: la lista por vía y kp con su desempate, el alta, la propuesta y el merge-patch con sus cifras', async () => {
        useToken()
        const run = {id: RUN, code: 'C-01', trackId: 7, startKp: 1000, endKp: 2200.5, lengthM: 1200.5, notes: null, enabled: true, version: 2}
        const searches = record('get', `${BASE}/wire-runs`, () => HttpResponse.json(page([run])))
        const proposals = record('get', `${BASE}/wire-runs/proposals`, () => HttpResponse.json(
            [{code: 'C-02', trackId: 7, startKp: 2200.5, endKp: 3400, lengthM: 1199.5, startProfile: '68-2.05', endProfile: '68-3.10', exists: false}]))
        const posts = record('post', `${BASE}/wire-runs`, () => HttpResponse.json(run, {status: 201}))
        const patches = record('patch', `${BASE}/wire-runs/:id`, () => HttpResponse.json(run))
        const deletes = record('delete', `${BASE}/wire-runs/:id`, () => new HttpResponse(null, {status: 204}))

        await searchWireRuns({search: ' c-0 ', trackId: 7, enabled: true})
        const proposed = await proposeWireRuns(7, ' AnMC ')
        await createWireRun(newWireRunRequest({code: ' C-01 ', trackId: '7', startKp: '1000', endKp: '2200.5', lengthM: '', notes: ''}))
        await createWireRun(wireRunFromProposal(proposed[0]))
        await patchWireRun(RUN, wireRunPatch(run, {code: 'C-01', startKp: '1000.000', endKp: '2200.5', lengthM: '1215', notes: 'Medido', enabled: false}))
        expect(wireRunPatch(run, {code: 'C-01', startKp: '1000', endKp: '2200.500', lengthM: '1200.5', notes: '', enabled: true})).toBeNull()
        await deleteWireRun(RUN)

        expect(searches[0].url.search).toBe('?search=c-0&trackId=7&enabled=true&page=0&size=50&sort=trackId%2Casc&sort=startKp%2Casc&sort=id%2Casc')
        expect(proposals[0].url.search).toBe('?trackId=7&anchorageCode=AnMC')

        // El sistema de la propuesta: el de siempre no viaja; sin código de anclaje, solo flexible o tranviaria.
        await proposeWireRuns(7, '', {system: 'FLEXIBLE'})
        await proposeWireRuns(7, '', {system: 'TRAMWAY'})
        await proposeWireRuns(7, '', {system: 'FEEDER'})
        await proposeWireRuns(7, 'AnFW', {system: 'FEEDER'})
        expect(proposals.slice(1).map((call) => call.url.search)).toEqual(
            ['?trackId=7', '?trackId=7&system=TRAMWAY', '?trackId=7', '?trackId=7&anchorageCode=AnFW&system=FEEDER'])
        expect(proposalSystem(' ', 'RIGID')).toBeNull()
        expect(wireRunFromProposal({code: 'C-01', trackId: 7, startKp: 0, endKp: 200, lengthM: 200, system: 'RIGID', exists: false})).toEqual(
            {code: 'C-01', trackId: 7, startKp: 0, endKp: 200, lengthM: 200, system: 'RIGID'})
        expect(wireRunFromProposal({code: 'C-02', trackId: 7, startKp: 0, endKp: 200, lengthM: 200, system: 'FLEXIBLE'})).not.toHaveProperty('system')
        expect(posts.map(json)).toEqual([
            {trackId: 7, code: 'C-01', startKp: 1000, endKp: 2200.5},
            {code: 'C-02', trackId: 7, startKp: 2200.5, endKp: 3400, lengthM: 1199.5},
        ])
        expect([patches[0].headers.get('content-type'), json(patches[0])]).toEqual(
            [MERGE_PATCH, {lengthM: 1215, notes: 'Medido', enabled: false, version: 2}])
        expect(deletes[0].url.pathname).toBe(`${BASE}/wire-runs/${RUN}`)

        // El sistema de un tramo: en el alta viaja si no es el de siempre; al modificar, solo si es otro que el leído
        // (y el que no lo dice, de un servicio anterior, es catenaria flexible).
        expect(newWireRunRequest({code: 'R-01', trackId: 7, startKp: '0', endKp: '800', lengthM: '', notes: '', system: 'RIGID'}))
            .toEqual({trackId: 7, code: 'R-01', startKp: 0, endKp: 800, system: 'RIGID'})
        expect(newWireRunRequest({code: 'C-09', trackId: 7, startKp: '0', endKp: '800', lengthM: '', notes: '', system: 'FLEXIBLE'}))
            .toEqual({trackId: 7, code: 'C-09', startKp: 0, endKp: 800})
        const same = {code: 'C-01', startKp: '1000', endKp: '2200.5', lengthM: '1200.5', notes: '', enabled: true}
        expect(wireRunPatch(run, {...same, system: 'FLEXIBLE'})).toBeNull()
        expect(wireRunPatch(run, {...same, system: 'TRAMWAY'})).toEqual({system: 'TRAMWAY', version: 2})
        expect(wireRunPatch({...run, system: 'RIGID'}, {...same, system: 'RIGID'})).toBeNull()
        expect([WIRE_SYSTEM.label('RIGID'), WIRE_SYSTEM.label('THIRD_RAIL'), wireSystemOf({}), wireSystemOf({system: 'RETURN'})])
            .toEqual(['Catenaria rígida', 'Desconocido', 'FLEXIBLE', 'RETURN'])
        expect(WORK_APPLICABILITY.label('CONVENTIONAL')).toBe('Apoyos con poste')
    })

    it('el avance puesto a mano: cómo está en unas vías, marcar y desmarcar sin lo vacío, lo marcado y deshacerlo, y los cantones propuestos', async () => {
        useToken()
        const MARKING = '91a2b3c4-0000-4000-8000-000000000001'
        const states = record('get', `${BASE}/progress/markings/status`, () => HttpResponse.json(
            {executionPackageId: 4, trackIds: [7, 8], activities: [{code: 'POLE_ERECTION', pending: 72}], tracksWithoutWireRuns: [8]}))
        const marks = record('post', `${BASE}/progress/markings`, () => HttpResponse.json({markingId: MARKING, lines: [{activityCode: 'POLE_ERECTION', changed: 72}]}))
        const clears = record('post', `${BASE}/progress/markings/clear`, () => HttpResponse.json({markingId: null, lines: []}))
        const lists = record('get', `${BASE}/progress/markings`, () => HttpResponse.json(page([{id: MARKING, elements: 72}])))
        const undos = record('post', `${BASE}/progress/markings/:id/undo`, () => HttpResponse.json({id: MARKING, undoneBy: 'yo'}))
        const runs = record('post', `${BASE}/wire-runs/proposals`, () => HttpResponse.json({created: [{id: RUN}], toReview: [], skipped: [8]}))

        expect((await markingStatus(4, [7, 8])).activities[0].pending).toBe(72)
        await markingStatus(4)
        expect((await markProgress(markingRequest({executionPackageId: '4', activityCodes: ['POLE_ERECTION'], notes: ' '}))).lines[0].changed).toBe(72)
        await markProgress(markingRequest({executionPackageId: 4, trackIds: [7], activityCodes: ['DROPPERS'], fromKp: '17525.5', toKp: '-20', notes: ' Antes de 2026 '}))
        await clearProgress(markingRequest({executionPackageId: 4, trackIds: [7], activityCodes: ['POLE_ERECTION'], elementIds: ['e1', 'e2']}))
        expect((await listMarkings({executionPackageId: 4, page: 2})).content[0].elements).toBe(72)
        expect((await undoMarking(MARKING)).undoneBy).toBe('yo')
        expect(await createProposedWireRuns([7, 8])).toEqual({created: [{id: RUN}], toReview: [], skipped: [8]})

        expect(states.map((request) => request.url.search)).toEqual(['?executionPackageId=4&trackId=7&trackId=8', '?executionPackageId=4'])
        // Sin vías ni selección es todo el paquete: lo vacío no viaja, ni una lista vacía.
        expect(marks.map(json)).toEqual([
            {executionPackageId: 4, activityCodes: ['POLE_ERECTION']},
            {executionPackageId: 4, trackIds: [7], activityCodes: ['DROPPERS'], fromKp: 17525.5, toKp: -20, notes: 'Antes de 2026'},
        ])
        expect(json(clears[0])).toEqual({executionPackageId: 4, trackIds: [7], activityCodes: ['POLE_ERECTION'], elementIds: ['e1', 'e2']})
        expect(lists[0].url.search).toBe('?executionPackageId=4&page=1&size=20')
        expect([undos[0].url.pathname, undos[0].body]).toEqual([`${BASE}/progress/markings/${MARKING}/undo`, ''])
        expect(json(runs[0])).toEqual({trackIds: [7, 8]})
    })

    it('el catálogo: una actividad se cambia por su código, un objetivo se pone por paquete y actividad, y los equipos y elementos se leen', async () => {
        useToken()
        const activity = {id: 'a1', code: 'POLE_ERECTION', name: 'Izado de poste', sortOrder: 50, scope: 'PROFILE', weight: 4, active: true, version: 1}
        record('get', `${BASE}/activities`, () => HttpResponse.json([activity]))
        const patches = record('patch', `${BASE}/activities/:code`, () => HttpResponse.json(activity))
        const targets = record('get', `${BASE}/targets`, () => HttpResponse.json([]))
        const puts = record('put', `${BASE}/targets/:ep/:code`, () => HttpResponse.json({}))
        const deletes = record('delete', `${BASE}/targets/:ep/:code`, () => new HttpResponse(null, {status: 204}))
        const teams = record('get', `${BASE}/teams`, () => HttpResponse.json([{id: TEAM, code: 'C-01'}]))
        const elements = record('get', `${BASE}/elements`, () => HttpResponse.json(page([{id: 'e1', code: '68-2.05'}])))

        expect(await listActivities()).toEqual([activity])
        await patchActivity('POLE_ERECTION', activityPatch(activity, {name: 'Izado de postes', sortOrder: 50, weight: '4.00', active: false}))
        expect(activityPatch(activity, {name: 'Izado de poste', sortOrder: '50', weight: '4', active: true})).toBeNull()
        await listTargets(4)
        await putTarget(4, 'POLE_ERECTION', {plannedStart: '2027-01-10', plannedEnd: '2027-03-31'})
        await putTarget(4, 'POLE_ERECTION', {plannedStart: '2027-01-10', plannedEnd: '2027-04-15', version: 2})
        await removeTarget(4, 'POLE_ERECTION')
        await listProductionTeams({active: true, executionPackageId: 4})
        expect((await searchElements({type: 'PROFILE', trackId: 7, executionPackageId: 4, enabled: true, size: 500})).content).toHaveLength(1)

        expect(patches[0].url.pathname).toBe(`${BASE}/activities/POLE_ERECTION`)
        expect(json(patches[0])).toEqual({name: 'Izado de postes', active: false, version: 1})
        expect(targets[0].url.search).toBe('?executionPackageId=4')
        expect(puts.map((request) => [request.url.pathname, json(request)])).toEqual([
            [`${BASE}/targets/4/POLE_ERECTION`, {plannedStart: '2027-01-10', plannedEnd: '2027-03-31'}],
            [`${BASE}/targets/4/POLE_ERECTION`, {plannedStart: '2027-01-10', plannedEnd: '2027-04-15', version: 2}],
        ])
        expect(deletes).toHaveLength(1)
        expect(teams[0].url.search).toBe('?active=true&executionPackageId=4')
        expect(elements[0].url.search).toBe('?type=PROFILE&trackId=7&executionPackageId=4&enabled=true&page=0&size=500'
            + '&sort=trackId%2Casc&sort=orderInTrack%2Casc&sort=kp%2Casc&sort=id%2Casc')
    })
})
