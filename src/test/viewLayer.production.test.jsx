import {screen, waitFor, within} from '@testing-library/react'
import {http, HttpResponse} from 'msw'
import {describe, expect, it, vi} from 'vitest'
import {buildMenu} from '../app/navigation.js'
import {P} from '../auth/permissions.js'
import {errorMessage} from '../ui/errors/messages.js'
import {ConflictError} from '../api/errors.js'
import {
    axisOf, bandOf, cantileversOf, colorsOf, deviceSlots, deviceX, frameOf, geometryOf, labelledPoles, laneCount, laneY, MARGIN, MAX_SCALED_WIDTH,
    pendingOfRun, segmentsOf, spanShape, STATE_COLORS, STEP, xOf,
} from '../features/production/productionMap.js'
import {appliesToWireRun} from '../api/production/enums.js'
import {curveLayout, groupedText, pointsText, scaleSegments} from '../ui/dashboard/chartMath.js'
import {datesOf, monthOfDay, readPeriod, WORKS_PERIODS} from '../ui/dashboard/period.js'
import {dashboardParams, readDashboardSelection} from '../ui/dashboard/selection.js'
import {furthestBehind, monthlyActivity} from '../features/production/dashboard/dashboardData.js'
import {between, cellKind, resultText, runCell} from '../features/production/marking.js'
import {activitiesByStage} from '../features/production/productionTexts.js'
import {productionDashboard, productionDashboardOf, untouchedDashboard} from './fixtures/productionDashboard.js'
import {renderRoute} from './render.jsx'
import {server} from './server.js'
import {loginAs, sessionWith} from './session.js'

/**
 * Las pantallas de producción (produccion/*) contra un mto-production simulado: el avance de la obra, la
 * tira de una vía, los partes diarios con sus líneas y sus transiciones, los cantones, la planificación y
 * el catálogo de actividades.
 */

const BASE = '/api/production'
const CONFIGURATION = '/api/configuration'
const MERGE_PATCH = 'application/merge-patch+json'
const REPORT = '5e6f7081-0000-4000-8000-000000000001'
const TEAM = '6f708192-0000-4000-8000-000000000002'
const RUN = '708192a3-0000-4000-8000-000000000003'

const ACTIVITIES = [
    {id: 'a1', code: 'FOUNDATION_CONCRETE', name: 'Hormigonado de macizo', sortOrder: 30, scope: 'PROFILE', applicability: 'WITH_FOUNDATION',
        unit: 'UNIT', weight: 4, active: true, version: 1, stage: 'FOUNDATION'},
    {id: 'a2', code: 'MESSENGER_STRINGING', name: 'Tendido de sustentador', sortOrder: 100, scope: 'WIRE_RUN', applicability: 'ALL',
        unit: 'METRE', weight: 5, active: true, version: 1, stage: 'COMMISSIONING'},
]
const TEAM_ROW = {
    id: TEAM, code: 'C-01', name: 'Montaje 1', active: true, executionPackageIds: [4],
    leader: {personId: 'p1', code: 'PER-000001', fullName: 'Yossi Cohen'},
    crew: [{personId: 'p1', code: 'PER-000001', fullName: 'Yossi Cohen'}, {personId: 'p2', code: 'PER-000002', fullName: 'Dana Levi'}],
}

function report(extra = {}) {
    return {
        id: REPORT, code: 'PR-000042', reportDate: '2026-12-03', shift: 'NIGHT', status: 'DRAFT', teamId: TEAM, teamCode: 'C-01',
        teamName: 'Montaje 1', executionPackageId: 4, notes: 'Sin novedad', incidents: null, personHours: 16,
        people: [{personId: 'p1', code: 'PER-000001', fullName: 'Yossi Cohen', role: 'LEADER', hours: 8},
            {personId: 'p2', code: 'PER-000002', fullName: 'Dana Levi', role: 'LINEMAN', hours: 8}],
        entries: [{id: 'l1', activityCode: 'FOUNDATION_CONCRETE', activityName: 'Hormigonado de macizo', unit: 'UNIT', quantity: 1,
            element: {id: 'e1', type: 'PROFILE', code: '68-2.05', trackId: 7, kp: 2050, enabled: true}, wireRun: null, notes: null}],
        version: 3, ...extra,
    }
}

const mapPart = (state, total, done, draft = 0, pending = []) => ({state, total, done, draft, pending})
/** El mapa de la vía 7 tal como lo da el servicio: tres postes, dos vanos (uno sin cantón), un cantón a medias y dos equipos. */
const MAP = {
    trackId: 7, executionPackageId: 4, ratio: 0.4,
    stages: [{stage: 'FOUNDATION', ratio: 1, state: 'DONE'}, {stage: 'POLE', ratio: 0.3333, state: 'IN_PROGRESS'},
        {stage: 'WIRING', ratio: 0.5335, state: 'IN_PROGRESS'}],
    poles: [
        {id: 'e1', code: '68-2.05', kp: 2050, enabled: true, anchorage: true, portal: false, cantilevers: 2, state: 'IN_PROGRESS',
            parts: {FOUNDATION: mapPart('DONE', 3, 3), POLE: mapPart('IN_PROGRESS', 3, 1, 1, ['Vestido de poste', 'Puesta a tierra y señalización']),
                CANTILEVER: mapPart('IN_PROGRESS', 6, 3, 0, ['Montaje de ménsulas en el poste'])},
            cantileverParts: [{id: 'c1', code: 'C1', enabled: true, part: mapPart('DONE', 3, 3)},
                {id: 'c2', code: 'C2', enabled: true, part: mapPart('PENDING', 3, 0, 0, ['Montaje de ménsulas en el poste'])}]},
        {id: 'e2', code: '68-2.10', kp: 2100, enabled: true, anchorage: false, portal: true, cantilevers: 0, state: 'PENDING',
            parts: {POLE: mapPart('PENDING', 3, 0, 0, ['Izado de poste'])}},
        {id: 'e3', code: '68-2.15', kp: 2150, enabled: false, anchorage: false, portal: false, cantilevers: 0, state: 'DONE',
            parts: {FOUNDATION: mapPart('DONE', 1, 1)}},
    ],
    spans: [{index: 0, lengthM: 50, state: 'IN_PROGRESS', wireRuns: ['C-01']}, {index: 1, lengthM: 50, state: null, wireRuns: []}],
    devices: [
        {id: 'd1', type: 'DISCONNECTOR', code: 'S-12', kp: 2050, position: 0, poleId: 'e1', enabled: true, part: mapPart('DONE', 1, 1)},
        {id: 'd2', type: 'SECTION_INSULATOR', code: 'SI-3', kp: 2075, position: 0.5, poleId: null, enabled: true,
            part: mapPart('PENDING', 1, 0, 0, ['Aisladores de sección y agujas'])},
    ],
    wireRuns: [{id: RUN, code: 'C-01', startKp: 1000, endKp: 2100, lengthM: 1200.5, startPosition: -0.5, endPosition: 1, lane: 0, enabled: true,
        ratio: 0.5335, state: 'IN_PROGRESS',
        activities: [{code: 'MESSENGER_STRINGING', name: 'Tendido de sustentador', done: 1200.5, draft: 0, ratio: 1, state: 'DONE'},
            {code: 'DROPPERS', name: 'Pendolado', done: 80, draft: 20, ratio: 0.0666, state: 'IN_PROGRESS'}]}],
}

function pageOf(rows, url) {
    const number = Number(url.searchParams.get('page') ?? 0)
    const size = Number(url.searchParams.get('size') ?? 20)
    return {content: rows, page: {number, size, totalElements: rows.length, totalPages: 1, first: true, last: true}}
}

function productionError(status, errorCode, message, validationErrors = []) {
    return HttpResponse.json({status, error: 'x', message, errorCode, path: '/x', validationErrors}, {status})
}

/** El servicio simulado: apunta lo que se le pide y contesta con lo que se le da. */
function useProduction({current = report(), respond = {}} = {}) {
    const calls = []
    const note = async (request, params) => {
        const call = {method: request.method, url: new URL(request.url), params, contentType: request.headers.get('content-type')}
        const text = await request.clone().text()
        call.body = text ? JSON.parse(text) : null
        calls.push(call)
        return call
    }
    const answer = (key, fallback) => async ({request, params}) => {
        const call = await note(request, params)
        return respond[key] ? respond[key](call) : fallback(call)
    }
    server.use(
        http.post(`${CONFIGURATION}/execution-packages/filter`, ({request}) => HttpResponse.json(
            pageOf([{id: 4, name: 'EP 4'}, {id: 5, name: 'EP 5'}], new URL(request.url)))),
        http.post(`${CONFIGURATION}/stations/filter`, ({request}) => HttpResponse.json(
            pageOf([{id: 2, name: 'ESTACION SUR', executionPackageId: 4}], new URL(request.url)))),
        http.post(`${CONFIGURATION}/tracks/filter`, ({request}) => HttpResponse.json(
            pageOf([{id: 7, name: 'VIA 1', executionPackageId: 4}, {id: 8, name: 'VIA 2', executionPackageId: 5}], new URL(request.url)))),
        http.get(`${BASE}/activities`, answer('activities', () => HttpResponse.json(ACTIVITIES))),
        http.patch(`${BASE}/activities/:code`, answer('patchActivity', (call) => HttpResponse.json({...ACTIVITIES[0], ...call.body}))),
        http.get(`${BASE}/teams`, answer('teams', () => HttpResponse.json([TEAM_ROW]))),
        http.get(`${BASE}/progress/tracks`, answer('progressTracks', () => HttpResponse.json(
            [{trackId: 7, executionPackageId: 4, ratio: 0.5, activities: [{activityCode: 'FOUNDATION_CONCRETE', total: 2, done: 1, ratio: 0.5}]}]))),
        http.get(`${BASE}/progress/teams`, answer('progressTeams', () => HttpResponse.json([]))),
        http.get(`${BASE}/progress/dashboard`, answer('dashboard', (call) => HttpResponse.json(productionDashboardOf(call.url.searchParams)))),
        http.get(`${BASE}/progress`, answer('progress', () => HttpResponse.json({
            executionPackageId: null, asOf: '2026-12-04', ratio: 0.3, plannedRatio: 0.4, status: 'BEHIND',
            activities: [
                {activityCode: 'FOUNDATION_CONCRETE', activityName: 'Hormigonado de macizo', sortOrder: 30, scope: 'PROFILE', unit: 'UNIT',
                    weight: 4, total: 2, done: 1, pending: 1, ratio: 0.5, plannedStart: '2026-11-01', plannedEnd: '2026-12-31',
                    plannedRatio: 0.55, status: 'BEHIND'},
                {activityCode: 'MESSENGER_STRINGING', activityName: 'Tendido de sustentador', sortOrder: 100, scope: 'WIRE_RUN', unit: 'METRE',
                    weight: 5, total: 1200.5, done: 0, pending: 1200.5, ratio: 0, plannedStart: null, plannedEnd: null, plannedRatio: null,
                    status: null},
            ],
        }))),
        http.get(`${BASE}/tracks/:trackId/progress`, answer('track', () => HttpResponse.json({
            trackId: 7, executionPackageId: 4, ratio: 0.5,
            activities: [{code: 'FOUNDATION_CONCRETE', name: 'Hormigonado de macizo', scope: 'PROFILE', unit: 'UNIT', total: 2, done: 1, ratio: 0.5},
                {code: 'MESSENGER_STRINGING', name: 'Tendido de sustentador', scope: 'WIRE_RUN', unit: 'METRE', total: 1200.5, done: 640.5, ratio: 0.5335}],
            elements: [
                {id: 'e1', type: 'PROFILE', code: '68-2.05', kp: 2050, orderInTrack: 1, enabled: true,
                    cells: {FOUNDATION_CONCRETE: {state: 'DONE', reportId: REPORT, reportCode: 'PR-000042', reportDate: '2026-12-03'}}},
                {id: 'e2', type: 'PROFILE', code: '68-2.10', kp: 2100, orderInTrack: 2, enabled: true,
                    cells: {FOUNDATION_CONCRETE: {state: 'PENDING', reportId: null, reportCode: null, reportDate: null}}},
            ],
            wireRuns: [{id: RUN, code: 'C-01', startKp: 1000, endKp: 2200.5, lengthM: 1200.5, enabled: true,
                metres: {MESSENGER_STRINGING: {done: 640.5, draft: 0}}}],
        }))),
        http.get(`${BASE}/tracks/:trackId/map`, answer('map', () => HttpResponse.json(MAP))),
        http.get(`${BASE}/daily-reports/:id`, answer('report', () => HttpResponse.json(current))),
        http.get(`${BASE}/daily-reports`, answer('reports', (call) => HttpResponse.json(pageOf([{
            id: REPORT, code: 'PR-000042', reportDate: '2026-12-03', shift: 'NIGHT', status: 'SUBMITTED', teamId: TEAM, teamCode: 'C-01',
            teamName: 'Montaje 1', executionPackageId: 4, entries: 12, people: 5, personHours: 40, version: 3,
        }], call.url)))),
        http.post(`${BASE}/daily-reports`, answer('createReport', () => HttpResponse.json(current, {status: 201}))),
        http.patch(`${BASE}/daily-reports/:id`, answer('patchReport', () => HttpResponse.json(current))),
        http.delete(`${BASE}/daily-reports/:id/entries/:entryId`, answer('removeEntry', () => new HttpResponse(null, {status: 204}))),
        http.delete(`${BASE}/daily-reports/:id`, answer('deleteReport', () => new HttpResponse(null, {status: 204}))),
        http.post(`${BASE}/daily-reports/:id/materials/:lineId/sync`, answer('syncMaterial', () => HttpResponse.json({id: 'm1', stockStatus: 'SYNCED'}))),
        http.post(`${BASE}/daily-reports/:id/materials`, answer('addMaterial', () => HttpResponse.json({id: 'm2'}, {status: 201}))),
        http.delete(`${BASE}/daily-reports/:id/materials/:lineId`, answer('removeMaterial', () => new HttpResponse(null, {status: 204}))),
        http.put(`${BASE}/daily-reports/:id/people`, answer('people', () => HttpResponse.json(current))),
        http.put(`${BASE}/daily-reports/:id/vehicles`, answer('vehicles', () => HttpResponse.json(current))),
        // Sin que el caso diga otra cosa, un servicio anterior: no tiene la flota.
        http.get(`${BASE}/vehicles`, answer('fleet', () => productionError(404, 'HTTP-404', 'No static resource'))),
        http.post(`${BASE}/daily-reports/:id/entries`, answer('entries', () => HttpResponse.json([{id: 'l2'}], {status: 201}))),
        http.post(`${BASE}/daily-reports/:id/:transition`, answer('transition', () => HttpResponse.json(current))),
        http.get(`${BASE}/elements`, answer('elements', (call) => HttpResponse.json(pageOf([
            {id: 'e1', type: 'PROFILE', code: '68-2.05', trackId: 7, kp: 2050, enabled: true},
            {id: 'e2', type: 'PROFILE', code: '68-2.10', trackId: 7, kp: 2100, enabled: true},
        ], call.url)))),
        http.get(`${BASE}/wire-runs/proposals`, answer('proposals', () => HttpResponse.json([
            {code: 'C-02', trackId: 7, startKp: 2200.5, endKp: 3400, lengthM: 1199.5, startProfile: '68-2.20', endProfile: '68-3.40', exists: false,
                warning: null},
            {code: 'C-03', trackId: 7, startKp: 3400, endKp: 5000, lengthM: 1600, startProfile: '68-3.40', endProfile: '68-5.00', exists: false,
                warning: 'Supera los 1.400 m de longitud máxima de cantón del diseño'},
            {code: 'C-01', trackId: 7, startKp: 1000, endKp: 2200.5, lengthM: 1200.5, startProfile: '68-1.00', endProfile: '68-2.20', exists: true},
        ]))),
        http.get(`${BASE}/wire-runs`, answer('wireRuns', (call) => HttpResponse.json(pageOf([
            {id: RUN, code: 'C-01', trackId: 7, executionPackageId: 4, startKp: 1000, endKp: 2200.5, lengthM: 1200.5, notes: null, enabled: true, version: 2},
        ], call.url)))),
        http.post(`${BASE}/wire-runs`, answer('createWireRun', (call) => HttpResponse.json({id: 'nuevo', ...call.body}, {status: 201}))),
        http.patch(`${BASE}/wire-runs/:id`, answer('patchWireRun', (call) => HttpResponse.json({id: RUN, code: 'C-01', ...call.body}))),
        http.delete(`${BASE}/wire-runs/:id`, answer('deleteWireRun', () => new HttpResponse(null, {status: 204}))),
        http.get(`${BASE}/targets`, answer('targets', () => HttpResponse.json([
            {id: 't1', executionPackageId: 4, activityCode: 'FOUNDATION_CONCRETE', activityName: 'Hormigonado de macizo',
                plannedStart: '2026-11-01', plannedEnd: '2026-12-31', version: 2},
        ]))),
        http.put(`${BASE}/targets/:ep/:code`, answer('putTarget', () => HttpResponse.json({}))),
        http.delete(`${BASE}/targets/:ep/:code`, answer('removeTarget', () => new HttpResponse(null, {status: 204}))),
    )
    return calls
}

const writes = (calls) => calls.filter((call) => call.method !== 'GET')
const rowOf = (table, text) => within(table).getAllByRole('row').find((row) => row.textContent.includes(text))
/** Espera a que la fila exista, que la lista llega después que la tabla. */
const findRow = (table, text) => waitFor(() => {
    const row = rowOf(table, text)
    expect(row).toBeTruthy()
    return row
})

describe('el menú de producción', () => {
    it('sale solo con production-read, con sus entradas, y un rol de realm no lo abre', () => {
        const labels = (session) => buildMenu(session).find((item) => item.label === 'Producción')?.children.map((child) => child.label)

        expect(labels(loginAs('produccion.lector'))).toEqual(['Avance', 'Panel', 'Mapa', 'Partes diarios', 'Cantones', 'Planificación', 'Rendimientos', 'Actividades'])
        // Marcar a mano es de quien aprueba los partes: hacen falta los dos permisos.
        expect(labels(loginAs('produccion.responsable'))).toEqual(
            ['Avance', 'Panel', 'Mapa', 'Marcar avance', 'Partes diarios', 'Cantones', 'Planificación', 'Rendimientos', 'Actividades'])
        expect(labels(loginAs('produccion.encargado'))).not.toContain('Marcar avance')
        expect(labels(sessionWith([P.PRODUCTION_READ, P.PRODUCTION_SUPERVISE]))).not.toContain('Marcar avance')
        expect(buildMenu(loginAs('config.lector')).some((item) => item.label === 'Producción')).toBe(false)
        expect(buildMenu(sessionWith([], {realmRoles: ['production-read']})).some((item) => item.label === 'Producción')).toBe(false)
    })

    it('los códigos de producción se dicen por lo que son, con el detalle del servicio y sin pedir recargar', () => {
        const conflict = (code, detail) => errorMessage(new ConflictError(409, {problem: {code, detail, errors: []}}))
        expect(conflict('RPT-001', 'Solo un borrador se edita')).toBe('El parte no admite ese cambio. Solo un borrador se edita')
        expect(conflict('PRG-001', 'Ya está en PR-000040')).toBe('Ese avance no se puede registrar. Ya está en PR-000040')
        expect(conflict('WRN-409', 'x')).toBe('Ya hay un cantón con ese código en esa vía.')
    })
})

describe('produccion: el avance de la obra', () => {
    it('pinta el total, una fila por actividad con lo hecho y lo previsto, y las vías con su nombre; el paquete elegido viaja', async () => {
        const calls = useProduction()
        const {user} = renderRoute('/produccion', {session: loginAs('produccion.lector')})

        const activities = await screen.findByRole('table', {name: 'Avance por actividad'})
        const concrete = await findRow(activities, 'Hormigonado de macizo')
        expect(concrete).toHaveTextContent('1 de 2 ud')
        expect(concrete).toHaveTextContent('Atrasada')
        expect(within(concrete).getByRole('progressbar', {name: 'Avance de Hormigonado de macizo'})).toBeInTheDocument()
        expect(rowOf(activities, 'Tendido de sustentador')).toHaveTextContent('0 de 1200.5 m')
        const tracks = screen.getByRole('table', {name: 'Avance por vía'})
        expect(await within(tracks).findByRole('link', {name: /^VIA 1/})).toHaveAttribute('href', '/produccion/vias/7')

        await user.click(screen.getByRole('combobox', {name: 'Paquete de ejecución'}))
        await user.click(await screen.findByRole('option', {name: 'EP 4'}))
        await waitFor(() => expect(calls.some((call) => call.url.pathname === `${BASE}/progress` && call.url.search === '?executionPackageId=4')).toBe(true))
        expect(calls.some((call) => call.url.pathname === `${BASE}/progress/tracks` && call.url.search === '?executionPackageId=4')).toBe(true)
    })

    it('el panel agrupa las actividades por fase, cada fase con su avance del servicio; de un servicio anterior, una lista', async () => {
        const activity = (code, name, stage, extra = {}) => ({activityCode: code, activityName: name, sortOrder: 10, scope: 'PROFILE', unit: 'UNIT',
            weight: 1, total: 2, done: 1, pending: 1, ratio: 0.5, plannedStart: null, plannedEnd: null, plannedRatio: null, status: null, stage, ...extra})
        const summary = {
            executionPackageId: null, asOf: '2026-12-04', ratio: 0.3, plannedRatio: null, status: null,
            activities: [
                activity('DROPPERS', 'Pendolado', 'WIRING', {scope: 'WIRE_RUN', unit: 'METRE'}),
                activity('SETTING_OUT', 'Replanteo', 'FOUNDATION'),
                activity('FOUNDATION_CONCRETE', 'Hormigonado de macizo', 'FOUNDATION'),
                activity('PORTAL', 'Pórtico', 'POLE', {total: 0, done: 0, pending: 0, ratio: null}),
                activity('HANDOVER', 'Entrega', 'COMMISSIONING'),
            ],
            stages: [
                {stage: 'FOUNDATION', ratio: 0.75, plannedRatio: 0.9, status: 'BEHIND', activities: 2},
                {stage: 'WIRING', ratio: 0.2, plannedRatio: null, status: null, activities: 1},
                {stage: 'COMMISSIONING', ratio: 0.1, plannedRatio: null, status: null, activities: 1},
            ],
        }
        useProduction({respond: {progress: () => HttpResponse.json(summary)}})
        renderRoute('/produccion', {session: loginAs('produccion.lector')})

        // En el orden de la obra, no en el que llegan; la fase que no se conoce, al final.
        const foundation = await screen.findByRole('region', {name: 'Fase Cimentación'})
        expect(screen.getAllByRole('region', {name: /^Fase /}).map((region) => region.getAttribute('aria-label')))
            .toEqual(['Fase Cimentación', 'Fase Poste', 'Fase Tendido', 'Fase Desconocido'])
        expect(screen.queryByRole('table', {name: 'Avance por actividad'})).not.toBeInTheDocument()

        // La cifra de la fase es la del servicio, con su estado; debajo, sus actividades.
        expect(within(foundation).getByRole('progressbar', {name: 'Avance de la fase Cimentación'})).toBeInTheDocument()
        expect(foundation).toHaveTextContent('Atrasada')
        expect(foundation).toHaveTextContent('2 actividades')
        const table = within(foundation).getByRole('table', {name: 'Avance de Cimentación por actividad'})
        expect(rowOf(table, 'Replanteo')).toHaveTextContent('1 de 2 ud')
        expect(rowOf(table, 'Hormigonado de macizo')).toBeInTheDocument()
        expect(within(table).queryByText('Pendolado')).not.toBeInTheDocument()
        // Una fase sin nada que hacer no trae avance: se dice, y sus actividades salen igual.
        const pole = screen.getByRole('region', {name: 'Fase Poste'})
        expect(pole).toHaveTextContent('Nada que hacer')
        expect(within(pole).queryByRole('progressbar', {name: 'Avance de la fase Poste'})).not.toBeInTheDocument()
        expect(within(pole).getByText('Pórtico')).toBeInTheDocument()

        // Las cuentas: sin `stages`, o con una actividad sin fase, no se agrupa nada.
        expect(activitiesByStage({activities: summary.activities})).toBeNull()
        expect(activitiesByStage({stages: [], activities: [{activityCode: 'X'}]})).toBeNull()
        expect(activitiesByStage(summary).map((group) => [group.stage, group.activities.length, group.progress?.ratio ?? null]))
            .toEqual([['FOUNDATION', 2, 0.75], ['POLE', 1, null], ['WIRING', 1, 0.2], ['COMMISSIONING', 1, 0.1]])
    })

    it('la tira de una vía dibuja sus postes en el orden del servicio con el estado de cada actividad, y sus cantones con sus metros', async () => {
        useProduction()
        renderRoute('/produccion/vias/7', {session: loginAs('produccion.lector')})

        const strip = await screen.findByRole('img', {name: 'Tira de avance: Perfil'})
        const titles = [...strip.querySelectorAll('title')].map((title) => title.textContent)
        expect(titles).toHaveLength(2)
        expect(titles[0]).toContain('68-2.05 · Hormigonado de macizo · Hecho · PR-000042')
        expect(titles[1]).toContain('68-2.10 · Hormigonado de macizo · Pendiente')
        const runs = screen.getByRole('table', {name: 'Cantones de la vía'})
        expect(rowOf(runs, 'C-01')).toHaveTextContent('640.5')

        // Los partes de sus celdas, una vez cada uno y como enlace: una celda solo se abre con el ratón.
        const reports = screen.getByRole('navigation', {name: 'Partes con avance en esta vía'})
        const links = within(reports).getAllByRole('link')
        expect(links).toHaveLength(1)
        expect(links[0]).toHaveTextContent('PR-000042')
        expect(links[0]).toHaveAttribute('href', `/produccion/partes/${REPORT}`)
    })
})

describe('produccion/panel: cómo va la obra', () => {
    const DASHBOARD = `${BASE}/progress/dashboard`
    const tile = (name) => screen.getByRole('group', {name})
    const barsOf = (name) => within(screen.getByRole('list', {name})).getAllByRole('listitem').map((row) => row.textContent)
    const asked = (calls) => calls.filter((call) => call.url.pathname === DASHBOARD).map((call) => call.url.search)
    const placeOf = (router) => `${router.state.location.pathname}${router.state.location.search}`

    it('dice cómo va toda la obra con las cifras del servicio, y lo desconocido no lo rompe', async () => {
        const calls = useProduction()
        renderRoute('/produccion/panel', {session: loginAs('produccion.lector')})

        expect(await screen.findByLabelText('Resumen del panel')).toHaveTextContent('Toda la obra · cómo va a 30/12/2026')
        // Sin periodo no viaja ningún día: los pone el servicio, de la obra entera.
        expect(asked(calls)).toEqual([''])

        expect(tile('Avance')).toHaveTextContent('39 %Previsto: 47 %')
        expect(tile('Frente a lo previsto')).toHaveTextContent('-8 puntosAtrasada')
        expect(tile('Ritmo')).toHaveTextContent('+6.2 puntosal mes, últimos 90 días')
        expect(tile('Fin previsto')).toHaveTextContent('ene 2027A este ritmo, oct 2027')
        expect(tile('Partes por aprobar')).toHaveTextContent('6de 167 · Verlos')
        expect(tile('Horas trabajadas')).toHaveTextContent('6.981 h2 equipos')

        expect(barsOf('Avance por fase')).toEqual(['Cimentación98 %', 'Poste37 %', 'Desconocido0 %'])
        expect(barsOf('Avance por paquete')).toEqual(['EP 445 %', 'EP 512 %'])
        // La marca es lo previsto; la fase sin fechas no la lleva.
        expect([...screen.getByRole('list', {name: 'Avance por fase'}).querySelectorAll('[data-mark]')].map((mark) => mark.dataset.mark)).toEqual(['100', '62'])
        expect(barsOf('Actividades por situación')).toEqual(['Terminadas117 %', 'Adelantadas00 %', 'En plazo00 %', 'Atrasadas350 %', 'Aún no tocan00 %', 'Sin previsto117 %', 'Desconocido117 %'])
        expect(barsOf('Partes del periodo')).toEqual(['Aprobados15794 %', 'Por aprobar64 %', 'En borrador42 %'])
        // La peor primero: cuánto lleva de cuánto debería.
        expect(barsOf('Actividades más atrasadas')).toEqual(['Pórtico0 % de 90 %', 'Izado de poste56 % de 78 %', 'Hormigonado de macizo95 % de 100 %'])
        expect(barsOf('Equipos')).toEqual(['EC-01 · Cimentaciones Norte2.840 h · 61 partes', 'EC-02 · Izado310 h · 1 parte'])

        const curve = screen.getByRole('img', {name: /^Avance acumulado\./})
        expect(curve).toHaveTextContent('Real 39 %')
        expect(curve).toHaveTextContent('Previsto 47 %')
        // Lo real se para hoy; lo previsto sigue.
        expect(curve.querySelector('[data-curve="actual"]').getAttribute('d').match(/[ML]/g)).toHaveLength(4)
        expect(curve.querySelector('[data-curve="planned"]').getAttribute('d').match(/[ML]/g)).toHaveLength(6)
    })

    it('lo hecho cada mes es de una actividad, en su unidad, y dice lo que se marcó a mano sin día', async () => {
        useProduction()
        const {user} = renderRoute('/produccion/panel', {session: loginAs('produccion.lector')})

        // Se abre por la más atrasada de las que llevan algo con fecha.
        const card = await screen.findByRole('region', {name: 'Hecho cada mes'})
        expect(within(card).getByRole('img', {name: 'Izado de poste por mes. oct: 40 previsto, 12 hecho; nov: 40 previsto, 60 hecho; dic: 40 previsto, 35 hecho'})).toBeInTheDocument()
        expect(card).toHaveTextContent('En unidades')
        expect(card).toHaveTextContent('240 ud se marcaron a mano, sin decir qué día: cuentan en el avance y no salen aquí.')

        await user.click(within(card).getByRole('combobox', {name: 'Actividad'}))
        await user.click(await screen.findByRole('option', {name: 'Tendido de hilo de contacto'}))
        // Sin fechas en Planificación, solo lo hecho.
        expect(within(card).getByRole('img', {name: 'Tendido de hilo de contacto por mes. oct: 0 hecho; nov: 0 hecho; dic: 3621 hecho'})).toBeInTheDocument()
        expect(card).toHaveTextContent('En metros')
        expect(card).not.toHaveTextContent('se marcaron a mano')
    })

    it('se elige de qué se mira y de cuándo, y queda en la URL; a medida parte de los días que se ven', async () => {
        const calls = useProduction()
        const {user, router} = renderRoute('/produccion/panel', {session: loginAs('produccion.lector')})
        await screen.findByRole('list', {name: 'Avance por paquete'})

        await user.click(within(screen.getByRole('radiogroup', {name: 'Ámbito'})).getByRole('radio', {name: 'Por paquete'}))
        expect(placeOf(router)).toBe('/produccion/panel?executionPackageId=4')
        expect(await screen.findByRole('list', {name: 'Avance por vía'})).toBeInTheDocument()

        await user.click(screen.getByRole('combobox', {name: 'Periodo'}))
        await user.click(await screen.findByRole('option', {name: 'A medida'}))
        expect(placeOf(router)).toBe('/produccion/panel?executionPackageId=4&from=2026-10-01&to=2027-01-31')
        await waitFor(() => expect(asked(calls).at(-1)).toBe('?executionPackageId=4&from=2026-10-01&to=2027-01-31'))
        expect(screen.getByLabelText('Resumen del panel')).toHaveTextContent('partes y meses del 01/10/2026 al 31/01/2027')

        await user.click(screen.getByRole('combobox', {name: 'Periodo'}))
        await user.click(await screen.findByRole('option', {name: 'Toda la obra'}))
        expect(placeOf(router)).toBe('/produccion/panel?executionPackageId=4')
    })

    it('un paquete lleva a sus vías, una vía a su mapa, los partes a su lista y un equipo a los rendimientos ya consultados', async () => {
        const calls = useProduction()
        const session = loginAs('produccion.lector')
        const {user, router} = renderRoute('/produccion/panel', {session})

        await user.click(await screen.findByRole('button', {name: 'Ver las vías de EP 5: 12 %'}))
        expect(placeOf(router)).toBe('/produccion/panel?executionPackageId=5')
        // Lo que no es de ninguna vía no tiene mapa.
        const tracks = await screen.findByRole('list', {name: 'Avance por vía'})
        expect(within(tracks).getAllByRole('button')).toHaveLength(2)
        expect(within(tracks).getByText('Sin vía')).toBeInTheDocument()
        expect(screen.getByRole('link', {name: 'Por aprobar'})).toHaveAttribute('href', '/produccion/partes?executionPackageId=5&status=SUBMITTED')

        await user.click(screen.getByRole('link', {name: 'Verlos'}))
        await screen.findByRole('table', {name: 'Partes diarios'})
        await waitFor(() => expect(calls.some((call) => call.url.pathname === `${BASE}/daily-reports` && call.url.searchParams.get('status') === 'SUBMITTED'
            && call.url.searchParams.get('executionPackageId') === '5')).toBe(true))
        expect(screen.getByRole('combobox', {name: 'Estado'})).toHaveValue('Enviado')

        await router.navigate('/produccion/panel?executionPackageId=5')
        await user.click(await screen.findByRole('button', {name: 'Ver los rendimientos de EC-01 · Cimentaciones Norte: 2.840 h · 61 partes'}))
        expect(placeOf(router)).toBe('/produccion/rendimientos?executionPackageId=5&from=2026-10-01&to=2027-01-31')
        await waitFor(() => expect(calls.some((call) => call.url.pathname === `${BASE}/progress/teams` && call.url.search === '?executionPackageId=5&from=2026-10-01&to=2027-01-31')).toBe(true))

        await router.navigate('/produccion/panel?executionPackageId=5')
        await user.click(await screen.findByRole('button', {name: 'Ver en el mapa VIA 2: 12 %'}))
        expect(placeOf(router)).toBe('/produccion/mapa?executionPackageId=5&trackId=8')
    })

    it('mirando una vía los partes no se enlazan, porque su lista no sabe de vías', async () => {
        useProduction()
        renderRoute('/produccion/panel?executionPackageId=4&trackId=7', {session: loginAs('produccion.lector')})
        await screen.findByRole('list', {name: 'Partes del periodo'})
        expect(screen.queryByRole('link', {name: 'Por aprobar'})).not.toBeInTheDocument()
        expect(tile('Partes por aprobar')).toHaveTextContent('6de 167')
    })

    it('sin nada hecho ni previsto no inventa nada, y donde no hay qué hacer lo dice', async () => {
        useProduction({respond: {dashboard: () => HttpResponse.json(untouchedDashboard())}})
        const started = renderRoute('/produccion/panel', {session: loginAs('produccion.lector')})
        await screen.findByRole('list', {name: 'Avance por fase'})
        expect(tile('Avance')).toHaveTextContent('0 %Sin nada previsto')
        expect(within(tile('Frente a lo previsto')).getByRole('link', {name: 'Poner fechas en Planificación'})).toHaveAttribute('href', '/produccion/planificacion')
        expect(tile('Ritmo')).toHaveTextContent('—Sin partes todavía')
        expect(tile('Fin previsto')).toHaveTextContent('—A este ritmo, sin fecha')
        expect(screen.getByText('Ninguna va por detrás de lo previsto')).toBeInTheDocument()
        expect(screen.getByText('Ningún parte enviado en el periodo')).toBeInTheDocument()
        started.unmount()

        useProduction({respond: {dashboard: () => HttpResponse.json(productionDashboard({activities: []}))}})
        renderRoute('/produccion/panel', {session: loginAs('produccion.lector')})
        expect(await screen.findByText('Aquí no hay nada que hacer: los postes y los equipos llegan de Infraestructura.')).toBeInTheDocument()
        expect(screen.queryByRole('group', {name: 'Avance'})).not.toBeInTheDocument()
    })

    it('los nombres que producción no tiene los pone Infraestructura; sin poder leerla, el id', async () => {
        const unnamed = JSON.parse(JSON.stringify(productionDashboard({executionPackageId: 4}), (key, value) => (['executionPackageName', 'trackName'].includes(key) ? null : value)))
        useProduction({respond: {dashboard: () => HttpResponse.json(unnamed)}})
        const named = renderRoute('/produccion/panel?executionPackageId=4', {session: loginAs('produccion.lector')})
        await screen.findByRole('list', {name: 'Avance por vía'})
        await waitFor(() => expect(barsOf('Avance por vía')).toEqual(['VIA 145 %', 'VIA 212 %', 'Sin vía5 %']))
        expect(screen.getByLabelText('Resumen del panel')).toHaveTextContent('EP 4 · cómo va a 30/12/2026')
        named.unmount()

        renderRoute('/produccion/panel?executionPackageId=4', {session: sessionWith([P.PRODUCTION_READ])})
        await screen.findByRole('list', {name: 'Avance por vía'})
        expect(barsOf('Avance por vía')).toEqual(['Vía #745 %', 'Vía #812 %', 'Sin vía5 %'])
        expect(screen.getByLabelText('Resumen del panel')).toHaveTextContent('Paquete #4 · cómo va a 30/12/2026')
    })

    it('se descarga lo que se ve, y si no llega se dice en su sitio', async () => {
        const saved = []
        Object.defineProperty(URL, 'createObjectURL', {value: vi.fn(() => 'blob:mto/1'), configurable: true})
        Object.defineProperty(URL, 'revokeObjectURL', {value: vi.fn(), configurable: true})
        vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function click() {
            saved.push(this.download)
        })
        const calls = useProduction({respond: {dashboard: (call) => (call.url.searchParams.has('format')
            ? new HttpResponse('PK', {headers: {'Content-Disposition': `attachment; filename="production-dashboard.${call.url.searchParams.get('format')}"`}})
            : HttpResponse.json(productionDashboardOf(call.url.searchParams)))}})
        const {user, unmount} = renderRoute('/produccion/panel?executionPackageId=4', {session: loginAs('produccion.lector')})
        await screen.findByRole('list', {name: 'Avance por vía'})
        await user.click(screen.getByRole('button', {name: 'Descargar el panel en PDF'}))
        await waitFor(() => expect(saved).toEqual(['production-dashboard.pdf']))
        await user.click(screen.getByRole('button', {name: 'Descargar el panel en Excel'}))
        await waitFor(() => expect(saved).toHaveLength(2))
        expect(asked(calls).slice(-2)).toEqual(['?executionPackageId=4&format=pdf', '?executionPackageId=4&format=xlsx'])
        unmount()

        useProduction({respond: {dashboard: () => productionError(500, 'APP-500', 'Boom')}})
        renderRoute('/produccion/panel', {session: loginAs('produccion.lector')})
        expect(await screen.findByText(/^No se ha podido leer el panel: /)).toHaveAttribute('role', 'alert')
        expect(screen.getByRole('button', {name: 'Descargar el panel en PDF'})).toBeDisabled()
    })

    it('las cuentas: la curva pone cada día en su sitio, las barras no se salen y el periodo de partida es la obra entera', () => {
        const day = (date, ratio, plannedRatio) => ({date, ratio, plannedRatio})
        // 31 y 61 días: el segundo punto no cae en medio.
        const layout = curveLayout([day('2026-01-01', 0, 0), day('2026-02-01', 0.5, 1), day('2026-04-03', null, 1)], '2026-02-01')
        expect(layout.actual).toBe('M38 190 L230.1 101')
        expect(layout.today.marks.map((mark) => [mark.key, mark.y, mark.label.anchor])).toEqual([['actual', 101, 'start'], ['planned', 12, 'end']])
        expect(layout.months.map((month) => month.label)).toEqual(['ene 26', 'feb', 'mar'])
        // Un solo día, sin nada previsto y fuera de la curva: no se cae.
        expect(curveLayout([day('2026-01-01', null, null)], '2026-02-01')).toMatchObject({actual: '', planned: '', area: '', today: null})
        // Diez años: los nombres se saltan meses y dicen su año.
        const decade = curveLayout([day('2026-01-01', 0, 0), day('2035-12-31', 1, 1)], '2035-12-31')
        expect(decade.months).toHaveLength(15)
        expect(decade.months[1].label).toBe('sep 26')

        expect(scaleSegments([{value: 0.7}, {value: 0.6}, {value: 0}], 1.2)).toEqual({pieces: [{value: 0.7, start: 0, percent: 70}, {value: 0.6, start: 70, percent: 30}], mark: 100})
        expect(scaleSegments([{value: 0}], null)).toEqual({pieces: [], mark: null})
        expect([pointsText(null), pointsText(-0.0813), pointsText(0.0622, 1), pointsText(0), groupedText(6980.5), groupedText(310), groupedText(1234567)])
            .toEqual(['—', '-8', '+6.2', '0', '6.981', '310', '1.234.567'])
        expect([monthOfDay('2027-07-15'), monthOfDay(null)]).toEqual(['jul 2027', '—'])

        const whole = readPeriod(new URLSearchParams(), WORKS_PERIODS)
        expect([whole.period, datesOf(whole)]).toEqual(['WHOLE', {from: null, to: null}])
        expect(readDashboardSelection(new URLSearchParams('executionPackageId=8&period=THIS_YEAR'), WORKS_PERIODS)).toMatchObject({packageId: '8', period: 'THIS_YEAR'})
        expect(dashboardParams({packageId: '8', trackId: null, period: 'THIS_YEAR', from: null, to: null}, WORKS_PERIODS).toString()).toBe('executionPackageId=8&period=THIS_YEAR')

        const {activities} = productionDashboard()
        expect(furthestBehind(activities).map((activity) => activity.code)).toEqual(['PORTAL', 'POLE_ERECTION', 'FOUNDATION_CONCRETE'])
        expect(monthlyActivity(activities).code).toBe('POLE_ERECTION')
        expect(monthlyActivity(activities.filter((activity) => activity.code === 'PORTAL')).code).toBe('PORTAL')
        expect(monthlyActivity([])).toBeNull()
    })
})

describe('produccion/mapa: el mapa de producción', () => {
    it('abre con la primera vía y la dibuja como la da el servicio: cada poste por partes, cada vano con su tendido y cada cantón con su avance', async () => {
        const calls = useProduction()
        renderRoute('/produccion/mapa', {session: loginAs('produccion.lector')})

        const drawing = await screen.findByRole('img', {name: /^Mapa de producción de VIA 1/})
        expect(calls.some((call) => call.url.pathname === `${BASE}/tracks/7/map`)).toBe(true)
        expect(screen.getByLabelText('Resumen del mapa de VIA 1 (EP 4)')).toHaveTextContent('Paquete EP 4 · 3 postes · 2 vanos · 1 cantón · 2 equipos')

        // Los postes, en el orden del servicio, cada parte con su estado; lo que no le aplica no se pinta.
        const poles = [...drawing.querySelectorAll('[data-kind="pole"]')]
        expect(poles.map((pole) => pole.getAttribute('data-id'))).toEqual(['e1', 'e2', 'e3'])
        expect(poles[0].querySelector('[data-part="FOUNDATION"]')).toHaveAttribute('data-state', 'DONE')
        expect(poles[0].querySelector('[data-part="POLE"]')).toHaveAttribute('data-state', 'IN_PROGRESS')
        // Una doble ménsula: las dos, una a una y cada una con su estado, y su «×2».
        expect([...poles[0].querySelectorAll('[data-part="CANTILEVER"]')].map((arm) => arm.getAttribute('data-state'))).toEqual(['DONE', 'PENDING'])
        expect(poles[0].querySelector('[data-kind="cantilever-count"]')).toHaveTextContent('×2')
        expect(poles[0].querySelector('[data-kind="anchorage"]')).not.toBeNull()
        expect(poles[0].querySelector('title').textContent).toBe([
            '68-2.05 · KP 2+050 · En curso · anclaje de catenaria · 2 ménsulas',
            'Cimentación: 3 de 3',
            'Poste: 1 de 3 (1 en borrador). Falta: Vestido de poste, Puesta a tierra y señalización',
            'Ménsulas: 3 de 6. Falta: Montaje de ménsulas en el poste',
            'Ménsula C1: 3 de 3',
            'Ménsula C2: 0 de 3. Falta: Montaje de ménsulas en el poste',
        ].join('\n'))
        expect(poles[1].querySelector('[data-part="FOUNDATION"]')).toBeNull()
        expect(poles[1].querySelector('[data-part="CANTILEVER"]')).toBeNull()
        expect(poles[1].querySelector('[data-kind="portal"]')).not.toBeNull()
        expect(poles[2]).toHaveAttribute('opacity', '0.45')
        expect(poles[2].querySelector('title').textContent).toContain('retirado en el origen')

        // Los vanos: el que cubre un cantón, con su tendido; el que no, a trazos y sin péndolas.
        const spans = [...drawing.querySelectorAll('[data-kind="span"]')]
        expect(spans[0]).toHaveAttribute('data-state', 'IN_PROGRESS')
        expect(spans[0].querySelector('title').textContent).toBe('Vano 68-2.05 – 68-2.10 · 50 m · Tendido: En curso (C-01)')
        expect(spans[0].querySelectorAll('line')).toHaveLength(4)
        expect(spans[1].querySelector('title').textContent).toContain('Sin cantón dado de alta')
        expect(spans[1].querySelector('path')).toHaveAttribute('stroke-dasharray', '5 5')
        expect(spans[1].querySelectorAll('line')).toHaveLength(1)

        const band = drawing.querySelector('[data-kind="wire-run"]')
        expect(band).toHaveTextContent('C-01 · 53.35 %')
        expect(band.querySelector('title').textContent).toContain('Pendolado: 80 de 1200.5 m (6.66 %) · 20 m en borrador')
        const devices = [...drawing.querySelectorAll('[data-kind="device"]')]
        expect(devices.map((device) => [device.getAttribute('data-type'), device.getAttribute('data-state')]))
            .toEqual([['DISCONNECTOR', 'DONE'], ['SECTION_INSULATOR', 'PENDING']])
        expect(devices[1].querySelector('title').textContent).toContain('Falta: Aisladores de sección y agujas')

        const stages = screen.getByLabelText('Avance por fase de VIA 1 (EP 4)')
        expect(within(stages).getByRole('progressbar', {name: 'Avance de Cimentación en VIA 1 (EP 4)'})).toBeInTheDocument()
        expect(within(stages).getByRole('progressbar', {name: 'Avance de Tendido en VIA 1 (EP 4)'})).toBeInTheDocument()
        expect(within(screen.getByLabelText('Leyenda')).getByText('Vano sin cantón')).toBeInTheDocument()
        const runs = screen.getByRole('table', {name: 'Cantones de VIA 1 (EP 4)'})
        expect(rowOf(runs, 'C-01')).toHaveTextContent('En curso')
        expect(rowOf(runs, 'C-01')).toHaveTextContent('Pendolado')
        expect(rowOf(runs, 'C-01')).not.toHaveTextContent('Tendido de sustentador')
        expect(screen.getByRole('link', {name: 'Detalle por actividad de VIA 1 (EP 4)'})).toHaveAttribute('href', '/produccion/vias/7')
    })

    it('la banda de un cantón se pinta por donde va lo tendido, y lo que no dijo dónde, más tenue', async () => {
        const segments = [
            {fromKp: 1000, toKp: 2050, startPosition: -0.5, endPosition: 0, state: 'DONE', assumed: true},
            {fromKp: 2050, toKp: 2075, startPosition: 0, endPosition: 0.5, state: 'IN_PROGRESS', assumed: false},
        ]
        useProduction({respond: {map: () => HttpResponse.json({...MAP, wireRuns: [{...MAP.wireRuns[0], segments}]})}})
        renderRoute('/produccion/mapa', {session: loginAs('produccion.lector')})

        const drawing = await screen.findByRole('img', {name: /^Mapa de producción de VIA 1/})
        const band = drawing.querySelector('[data-kind="wire-run"]')
        const pieces = [...band.querySelectorAll('[data-kind="wire-run-segment"]')]
        expect(pieces.map((piece) => [piece.getAttribute('data-state'), piece.getAttribute('data-assumed')]))
            .toEqual([['DONE', 'true'], ['IN_PROGRESS', 'false']])
        // Cada trozo, de su posición a su posición: el segundo es medio vano.
        expect(Number(pieces[0].getAttribute('x'))).toBe(xOf(-0.5))
        expect(Number(pieces[1].getAttribute('x'))).toBe(xOf(0))
        expect(Number(pieces[1].getAttribute('width'))).toBe(xOf(0.5) - xOf(0))
        expect(pieces[0]).toHaveAttribute('opacity', '0.55')
        expect(band.querySelector('title').textContent).toContain('sin tramo dicho, se supone desde el inicio')

        // Las cuentas: un servicio anterior no da trozos (se rellena por el avance); sin nada tendido, ninguno.
        const whole = bandOf(MAP.wireRuns[0])
        expect(segmentsOf(MAP.wireRuns[0], whole)).toBeNull()
        expect(segmentsOf({...MAP.wireRuns[0], segments: []}, whole)).toEqual([])
        // Alineado por KP, cada trozo va por sus KP y no por su posición.
        const byKp = axisOf(MAP, frameOf([MAP]))
        const scaled = segmentsOf({...MAP.wireRuns[0], segments}, bandOf(MAP.wireRuns[0], byKp), byKp)
        expect(scaled[1].width).toBeCloseTo(scaled[0].width * 25 / 1050, 5)
    })

    it('el paquete y la vía viajan en la URL; cambiar de paquete olvida la vía, y un mapa que no llega se dice con «Reintentar»', async () => {
        let fail = true
        const calls = useProduction({respond: {
            progressTracks: (call) => HttpResponse.json(call.url.searchParams.get('executionPackageId') === '5'
                ? [] : [{trackId: 7, executionPackageId: 4, ratio: 0.5, activities: []}, {trackId: 8, executionPackageId: 4, ratio: 0, activities: []}]),
            map: (call) => (fail ? productionError(500, 'APP-500', 'boom') : HttpResponse.json({...MAP, trackId: Number(call.params.trackId)})),
        }})
        const {user, router} = renderRoute('/produccion/mapa?executionPackageId=4&trackId=8', {session: loginAs('produccion.lector')})

        expect(await screen.findByText(/No se ha podido leer el mapa de la vía/)).toBeInTheDocument()
        expect(calls.some((call) => call.url.pathname === `${BASE}/progress/tracks` && call.url.search === '?executionPackageId=4')).toBe(true)
        expect(calls.some((call) => call.url.pathname === `${BASE}/tracks/8/map`)).toBe(true)
        expect(calls.some((call) => call.url.pathname === `${BASE}/tracks/7/map`)).toBe(false)

        fail = false
        await user.click(screen.getByRole('button', {name: /^Reintentar el mapa de VIA 2/}))
        expect(await screen.findByRole('img', {name: /^Mapa de producción de VIA 2/})).toBeInTheDocument()

        // Otra vía más: las dos juntas, una debajo de otra, y las dos en la URL.
        await user.click(screen.getByLabelText('Vías', {selector: 'input'}))
        await user.click(await screen.findByRole('option', {name: /VIA 1/}))
        await waitFor(() => expect(new URLSearchParams(router.state.location.search).get('trackId')).toBe('8,7'))
        expect(await screen.findByRole('img', {name: /^Mapa de producción de VIA 1/})).toBeInTheDocument()
        expect(screen.getByRole('img', {name: /^Mapa de producción de VIA 2/})).toBeInTheDocument()
        expect(screen.getAllByRole('region', {name: /^Mapa de VIA/}).map((section) => section.getAttribute('aria-label')))
            .toEqual(['Mapa de VIA 2 (EP 5)', 'Mapa de VIA 1 (EP 4)'])

        // Otro paquete, sin vías con algo que construir: las vías se olvidan y se dice.
        await user.click(screen.getByRole('combobox', {name: 'Paquete de ejecución'}))
        await user.click(await screen.findByRole('option', {name: 'EP 5'}))
        await waitFor(() => expect(router.state.location.search).toBe('?executionPackageId=5'))
        expect(await screen.findByText(/Todavía no hay nada que construir en este paquete/)).toBeInTheDocument()
        expect(screen.queryByRole('img', {name: /Mapa de producción/})).toBeNull()
    })

    it('varias vías de la URL se dibujan juntas, cada una con su petición; «Todas las del paquete» las pone todas, y lo que no es un id se ignora', async () => {
        const calls = useProduction({respond: {
            progressTracks: () => HttpResponse.json([{trackId: 7, executionPackageId: 4, ratio: 0.5, activities: []},
                {trackId: 8, executionPackageId: 4, ratio: 0, activities: []}]),
            map: (call) => HttpResponse.json({...MAP, trackId: Number(call.params.trackId)}),
        }})
        const {user, router} = renderRoute('/produccion/mapa?executionPackageId=4&trackId=7,x,7', {session: loginAs('produccion.lector')})

        expect(await screen.findByRole('img', {name: /^Mapa de producción de VIA 1/})).toBeInTheDocument()
        expect(screen.getAllByRole('img', {name: /^Mapa de producción de /})).toHaveLength(1)

        await user.click(screen.getByRole('button', {name: 'Todas las del paquete'}))
        await waitFor(() => expect(new URLSearchParams(router.state.location.search).get('trackId')).toBe('7,8'))
        expect(await screen.findByRole('img', {name: /^Mapa de producción de VIA 2/})).toBeInTheDocument()
        expect(screen.getAllByRole('img', {name: /^Mapa de producción de /})).toHaveLength(2)
        expect(calls.filter((call) => call.url.pathname === `${BASE}/tracks/8/map`)).toHaveLength(1)
        expect(screen.getAllByLabelText('Leyenda')).toHaveLength(1)
    })

    it('con una estación se dibujan todas sus vías, y «Alinear por KP» las pone a escala con el mismo origen; una vía solo con cantones también se dibuja', async () => {
        const calls = useProduction({respond: {
            progressTracks: (call) => HttpResponse.json(call.url.searchParams.get('stationId') === '2'
                ? [{trackId: 7, executionPackageId: 4, ratio: 0.5, activities: []}, {trackId: 8, executionPackageId: 4, ratio: 0, activities: []}]
                : [{trackId: 7, executionPackageId: 4, ratio: 0.5, activities: []}]),
            // La vía 8 no tiene postes: solo un cantón, que empieza 50 m antes que los postes de la 7.
            map: (call) => HttpResponse.json(call.params.trackId === '8'
                ? {trackId: 8, executionPackageId: 4, ratio: 0, stages: [], poles: [], spans: [], devices: [],
                    wireRuns: [{...MAP.wireRuns[0], id: 'r8', code: 'C-08', startKp: 2000, endKp: 2150, startPosition: null, endPosition: null}]}
                : MAP),
        }})
        const {user, router} = renderRoute('/produccion/mapa?executionPackageId=4', {session: loginAs('produccion.lector')})
        await screen.findByRole('img', {name: /^Mapa de producción de VIA 1/})

        await user.click(screen.getByRole('combobox', {name: 'Estación'}))
        await user.click(await screen.findByRole('option', {name: /ESTACION SUR/}))
        await waitFor(() => expect(router.state.location.search).toBe('?executionPackageId=4&stationId=2'))
        const second = await screen.findByRole('img', {name: /^Mapa de producción de VIA 2/})
        expect(calls.some((call) => call.url.pathname === `${BASE}/progress/tracks` && call.url.search === '?executionPackageId=4&stationId=2')).toBe(true)
        expect(screen.getByRole('button', {name: 'Todas las de la estación'})).toBeInTheDocument()
        // Sin postes, sus cantones se dibujan por su KP.
        expect(second).toHaveAttribute('data-axis', 'kp')
        expect(second.querySelector('[data-kind="wire-run"]')).toHaveTextContent('C-08')
        const first = screen.getByRole('img', {name: /^Mapa de producción de VIA 1/})
        expect(first).toHaveAttribute('data-axis', 'uniform')

        await user.click(screen.getByRole('switch', {name: /Alinear por KP/}))
        await waitFor(() => expect(new URLSearchParams(router.state.location.search).get('align')).toBe('kp'))
        const aligned = screen.getAllByRole('img', {name: /^Mapa de producción de /})
        expect(aligned.map((drawing) => drawing.getAttribute('data-axis'))).toEqual(['kp', 'kp'])
        // El mismo ancho y el mismo origen: el cantón C-01 (KP 1000) manda, y un poste queda en el mismo sitio en las dos.
        expect(aligned[0].getAttribute('width')).toBe(aligned[1].getAttribute('width'))
    })

    it('las cuentas del dibujo: de la posición del servicio a su sitio, los carriles, los huecos de los equipos y un estado desconocido', () => {
        expect(xOf(0)).toBe(MARGIN)
        expect(xOf(2.5) - xOf(1.5)).toBe(STEP)
        expect(geometryOf(MAP).width).toBe(MARGIN * 2 + 2 * STEP)
        expect(geometryOf({poles: []}).width).toBe(MARGIN * 2)
        expect(laneCount({wireRuns: [{lane: 0}, {lane: 2}]})).toBe(3)
        expect(geometryOf({poles: [], wireRuns: [{lane: 2}]}).height).toBeGreaterThan(geometryOf(MAP).height)
        expect(bandOf(MAP.wireRuns[0], axisOf(MAP))).toEqual({x: xOf(-0.5), width: STEP * 1.5, y: laneY(0)})
        expect(bandOf({startPosition: null, endPosition: 3}, axisOf(MAP))).toBeNull()
        // A escala de KP: el vano habitual (50 m) queda a un paso, todo sale de su KP y comparte origen.
        const frame = frameOf([MAP])
        expect(frame).toEqual({originKp: 1000, endKp: 2150, scale: STEP / 50})
        const scaled = axisOf(MAP, frame)
        expect(scaled.byKp).toBe(true)
        expect(scaled.poleXs[1] - scaled.poleXs[0]).toBeCloseTo(STEP)
        expect(scaled.poleXs[0]).toBeCloseTo(MARGIN + 1050 * (STEP / 50))
        expect(bandOf(MAP.wireRuns[0], scaled).x).toBe(MARGIN)
        expect(deviceX(MAP.devices[0], MAP.poles, scaled)).toBe(scaled.poleXs[0])
        expect(deviceX(MAP.devices[1], MAP.poles, scaled)).toBeCloseTo(MARGIN + 1075 * (STEP / 50))
        expect(frameOf([{poles: [{kp: null}]}])).toBeNull()
        expect(frameOf([{poles: [{kp: 0}, {kp: 1000000}]}]).scale).toBeCloseTo(MAX_SCALED_WIDTH / 1000000)
        expect(labelledPoles([0, 30, 60, 200])).toEqual([true, false, true, true])
        expect(deviceSlots([{type: 'DISCONNECTOR', position: 3}, {type: 'DISCONNECTOR', position: 3}, {type: 'SECTION_INSULATOR', position: 3}]))
            .toEqual([0, 1, 0])
        expect(colorsOf('DONE')).toBe(STATE_COLORS.DONE)
        expect(colorsOf('BLOCKED')).toBe(STATE_COLORS.NONE)
        expect(colorsOf(null)).toBe(STATE_COLORS.NONE)
        expect(pendingOfRun(MAP.wireRuns[0])).toEqual(['Pendolado'])
        // Las ménsulas, una a una; de un servicio anterior, que solo da la suma, una sola con el estado de todas.
        expect(cantileversOf(MAP.poles[0]).map((cantilever) => cantilever.part.state)).toEqual(['DONE', 'PENDING'])
        expect(cantileversOf({parts: {CANTILEVER: mapPart('PENDING', 3, 0)}})).toHaveLength(1)
        expect(cantileversOf(MAP.poles[1])).toEqual([])
    })

    it('la tira de una vía y el avance por vía enlazan su mapa, con su paquete', async () => {
        useProduction()
        const first = renderRoute('/produccion/vias/7', {session: loginAs('produccion.lector')})
        expect(await screen.findByRole('link', {name: 'Ver en el mapa'})).toHaveAttribute('href', '/produccion/mapa?executionPackageId=4&trackId=7')
        first.unmount()

        renderRoute('/produccion', {session: loginAs('produccion.lector')})
        expect(await screen.findByRole('link', {name: /^Mapa de VIA 1/})).toHaveAttribute('href', '/produccion/mapa?executionPackageId=4&trackId=7')
    })
})

describe('produccion/marcar: el avance puesto a mano', () => {
    const MARKING = '91a2b3c4-0000-4000-8000-000000000001'
    const STATUS = {
        executionPackageId: 4, trackIds: [7], tracksWithoutWireRuns: [],
        activities: [
            {code: 'FOUNDATION_CONCRETE', name: 'Hormigonado de macizo', stage: 'FOUNDATION', scope: 'PROFILE', unit: 'UNIT', total: 120, done: 48, draft: 3,
                manual: 40, pending: 69, ratio: 0.4},
            {code: 'SETTING_OUT', name: 'Replanteo', stage: 'FOUNDATION', scope: 'PROFILE', unit: 'UNIT', total: 120, done: 120, draft: 0, manual: 0, pending: 0, ratio: 1},
            {code: 'MESSENGER_STRINGING', name: 'Tendido de sustentador', stage: 'WIRING', scope: 'WIRE_RUN', unit: 'METRE', total: 2401, done: 0, draft: 0,
                manual: 0, pending: 2401, ratio: 0},
        ],
    }
    const done = (extra) => ({state: 'DONE', reportId: null, reportCode: null, reportDate: null, markingId: null, ...extra})
    const PENDING = {state: 'PENDING', reportId: null, reportCode: null, reportDate: null, markingId: null}
    const pole = (id, code, kp, cells, extra = {}) => ({id, type: 'PROFILE', code, kp, orderInTrack: 1, sourceEntityId: Number(id.slice(1)), parentSourceId: null,
        enabled: true, cells, ...extra})
    const TRACK = {
        trackId: 7, executionPackageId: 4, ratio: 0.5,
        activities: [
            {code: 'FOUNDATION_CONCRETE', name: 'Hormigonado de macizo', scope: 'PROFILE', unit: 'UNIT', total: 4, done: 2, ratio: 0.5},
            {code: 'ANCHOR_FOUNDATION', name: 'Macizo de anclaje', scope: 'PROFILE', unit: 'UNIT', total: 1, done: 0, ratio: 0},
            {code: 'CANTILEVER_MOUNTING', name: 'Montaje de ménsula', scope: 'CANTILEVER', unit: 'UNIT', total: 1, done: 0, ratio: 0},
            {code: 'MESSENGER_STRINGING', name: 'Tendido de sustentador', scope: 'WIRE_RUN', unit: 'METRE', total: 2401, done: 1200.5, ratio: 0.5},
        ],
        elements: [
            pole('e1', '68-1', 1000, {FOUNDATION_CONCRETE: done({reportId: REPORT, reportCode: 'PR-000042', reportDate: '2026-12-03'}), ANCHOR_FOUNDATION: PENDING}),
            pole('e2', '68-2', 1050, {FOUNDATION_CONCRETE: done({markingId: MARKING})}),
            pole('e3', '68-3', 1100, {FOUNDATION_CONCRETE: PENDING}),
            pole('e4', '68-4', 1150, {FOUNDATION_CONCRETE: {...done({reportId: REPORT, reportCode: 'PR-000042', reportDate: '2026-12-03'}), state: 'DRAFT'}}),
            pole('e5', '68-5', 1200, {FOUNDATION_CONCRETE: done({markingId: MARKING})}, {enabled: false}),
            pole('e9', 'C1', 1050, {CANTILEVER_MOUNTING: PENDING}, {type: 'CANTILEVER', parentSourceId: 2}),
        ],
        wireRuns: [
            {id: RUN, code: 'C-01', startKp: 1000, endKp: 2200.5, lengthM: 1200.5, enabled: true, system: 'FLEXIBLE',
                metres: {MESSENGER_STRINGING: {done: 1200.5, draft: 0, manual: 700.5}}},
            {id: 'r2', code: 'C-02', startKp: 2200, endKp: 3400.5, lengthM: 1200.5, enabled: true, system: 'FLEXIBLE', metres: {MESSENGER_STRINGING: {done: 0, draft: 0, manual: 0}}},
        ],
    }
    const line = (changed, extra = {}) => ({activityCode: 'FOUNDATION_CONCRETE', activityName: 'Hormigonado de macizo', unit: 'UNIT', changed, alreadyDone: 0, draft: 0, ...extra})

    /** El servicio de siempre más las rutas de lo puesto a mano. */
    function useMarkings(respond = {}) {
        const calls = useProduction({respond: {track: () => HttpResponse.json(TRACK), ...respond}})
        const answer = (key, fallback) => async ({request, params}) => {
            const text = await request.clone().text()
            const call = {method: request.method, url: new URL(request.url), params, body: text ? JSON.parse(text) : null}
            calls.push(call)
            return respond[key] ? respond[key](call) : fallback(call)
        }
        server.use(
            http.get(`${BASE}/progress/markings/status`, answer('status', () => HttpResponse.json(STATUS))),
            http.post(`${BASE}/progress/markings`, answer('mark', () => HttpResponse.json({markingId: MARKING, lines: [line(1)]}))),
            http.post(`${BASE}/progress/markings/clear`, answer('clear', () => HttpResponse.json({markingId: null, lines: [line(1)]}))),
            http.post(`${BASE}/progress/markings/:id/undo`, answer('undo', () => HttpResponse.json({id: MARKING}))),
            http.get(`${BASE}/progress/markings`, answer('markings', (call) => HttpResponse.json(pageOf([
                {id: MARKING, executionPackageId: 4, trackIds: [7], activities: [{code: 'FOUNDATION_CONCRETE', name: 'Hormigonado de macizo'}], notes: 'Antes de 2026',
                    elements: 40, metres: 0, remainingElements: 38, remainingMetres: 0, markedAt: '2026-12-20T10:00:00Z', markedBy: 'produccion.responsable',
                    undoneAt: null, undoneBy: null},
                {id: 'm2', executionPackageId: 4, trackIds: [7, 8], activities: [{code: 'MESSENGER_STRINGING', name: 'Tendido de sustentador'}], notes: null,
                    elements: 0, metres: 1200.5, remainingElements: 0, remainingMetres: 0, markedAt: '2026-12-19T10:00:00Z', markedBy: 'otra.persona',
                    undoneAt: '2026-12-19T11:00:00Z', undoneBy: 'produccion.responsable'},
            ], call.url)))),
            http.post(`${BASE}/wire-runs/proposals`, answer('createProposals', () => HttpResponse.json({created: [{id: 'r8'}], toReview: [], skipped: []}))),
        )
        return calls
    }
    const session = () => loginAs('produccion.responsable')

    it('pide un paquete, y una actividad o una fase entera se marca al 100 % diciendo antes cuánto y qué no se toca', async () => {
        const calls = useMarkings({mark: (call) => HttpResponse.json({markingId: MARKING, lines: [line(69, {draft: 3})].slice(0, call.body.activityCodes.length)})})
        const {user} = renderRoute('/produccion/marcar', {session: session()})

        expect(await screen.findByText('Elige el paquete de ejecución de lo que quieres marcar.')).toBeInTheDocument()
        expect(calls.some((call) => call.url.pathname.startsWith(`${BASE}/progress`))).toBe(false)
        await user.click(screen.getByRole('combobox', {name: 'Paquete de ejecución'}))
        await user.click(await screen.findByRole('option', {name: 'EP 4'}))

        const foundation = await screen.findByRole('region', {name: 'Fase Cimentación'})
        const concrete = within(foundation).getByRole('group', {name: 'Hormigonado de macizo'})
        expect(concrete).toHaveTextContent('48 de 120 ud')
        expect(concrete).toHaveTextContent('40 ud a mano')
        expect(concrete).toHaveTextContent('3 ud en un parte en borrador')
        // Lo que ya está entero no se puede marcar otra vez.
        expect(screen.getByRole('button', {name: 'Al 100 %: Replanteo'})).toBeDisabled()

        await user.type(screen.getByRole('textbox', {name: 'Nota'}), 'Antes de 2026')
        await user.click(screen.getByRole('button', {name: 'Al 100 %: Hormigonado de macizo'}))
        const dialog = await screen.findByRole('dialog', {name: 'Marcar Hormigonado de macizo al 100 %'})
        expect(dialog).toHaveTextContent('todas las vías del paquete: 69 ud.')
        expect(dialog).toHaveTextContent('En partes en borrador hay 3 ud, que no se tocan.')
        expect(writes(calls)).toHaveLength(0)
        await user.click(within(dialog).getByRole('button', {name: 'Marcar como hecho'}))
        expect(await screen.findByText('Marcado como hecho: Hormigonado de macizo, 69 ud. En un parte en borrador hay 3 ud, que no se tocan.')).toBeInTheDocument()
        expect(writes(calls)[0].body).toEqual({executionPackageId: 4, activityCodes: ['FOUNDATION_CONCRETE'], notes: 'Antes de 2026'})
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

        // Una fase entera son las actividades a las que les falta algo; y «todo», las de todas las fases.
        await user.click(screen.getByRole('button', {name: 'Toda la fase al 100 %: Cimentación'}))
        await user.click(within(await screen.findByRole('dialog')).getByRole('button', {name: 'Cancelar'}))
        await user.click(screen.getByRole('button', {name: 'Todo al 100 %'}))
        const everything = await screen.findByRole('dialog', {name: 'Marcar todo al 100 %'})
        expect(everything).toHaveTextContent('69 ud y 2401 m en 2 actividades')
        await user.click(within(everything).getByRole('button', {name: 'Marcar como hecho'}))
        await waitFor(() => expect(writes(calls)).toHaveLength(2))
        expect(writes(calls)[1].body.activityCodes).toEqual(['FOUNDATION_CONCRETE', 'MESSENGER_STRINGING'])
    })

    it('uno a uno: tocar una casilla la marca, tocar una puesta a mano la quita, y lo de un parte lleva a su parte', async () => {
        let track = TRACK
        const cells = (id, cell) => {
            track = {...track, elements: track.elements.map((element) => (element.id === id ? {...element, cells: {...element.cells, FOUNDATION_CONCRETE: cell}} : element))}
        }
        const calls = useMarkings({
            track: () => HttpResponse.json(track),
            mark: (call) => {
                cells(call.body.elementIds[0], done({markingId: MARKING}))
                return HttpResponse.json({markingId: MARKING, lines: [line(1)]})
            },
            clear: (call) => {
                cells(call.body.elementIds[0], PENDING)
                return HttpResponse.json({markingId: null, lines: [line(1)]})
            },
        })
        const {user} = renderRoute('/produccion/marcar?executionPackageId=4&trackId=7&view=elements', {session: session()})

        const table = await screen.findByRole('table', {name: 'Postes de VIA 1 (EP 4)'})
        // Los postes activos, en su orden; lo que no le aplica no tiene casilla.
        expect(within(table).getAllByRole('rowheader').map((cell) => cell.textContent)).toEqual(['68-11+000', '68-21+050', '68-31+100', '68-41+150'])
        expect(within(table).getByRole('button', {name: 'Macizo de anclaje en 68-1: pendiente'})).toBeInTheDocument()
        expect(within(table).queryByRole('button', {name: /Macizo de anclaje en 68-3/})).not.toBeInTheDocument()
        expect(within(table).getByRole('link', {name: 'Hormigonado de macizo en 68-1: hecho, parte PR-000042'})).toHaveAttribute('href', `/produccion/partes/${REPORT}`)
        expect(within(table).getByRole('link', {name: 'Hormigonado de macizo en 68-4: en un borrador, parte PR-000042'})).toBeInTheDocument()

        await user.click(within(table).getByRole('button', {name: 'Hormigonado de macizo en 68-3: pendiente'}))
        expect(await within(table).findByRole('button', {name: 'Hormigonado de macizo en 68-3: puesto a mano', pressed: true})).toBeInTheDocument()
        await user.click(within(table).getByRole('button', {name: 'Hormigonado de macizo en 68-2: puesto a mano'}))
        expect(await within(table).findByRole('button', {name: 'Hormigonado de macizo en 68-2: pendiente', pressed: false})).toBeInTheDocument()
        expect(writes(calls).map((call) => [call.url.pathname, call.body])).toEqual([
            [`${BASE}/progress/markings`, {executionPackageId: 4, trackIds: [7], activityCodes: ['FOUNDATION_CONCRETE'], elementIds: ['e3']}],
            [`${BASE}/progress/markings/clear`, {executionPackageId: 4, trackIds: [7], activityCodes: ['FOUNDATION_CONCRETE'], elementIds: ['e2']}],
        ])

        // Una ménsula se nombra con su poste, porque su código se repite en cada uno.
        await user.click(screen.getByRole('radio', {name: 'Ménsulas (1)'}))
        await user.click(await screen.findByRole('button', {name: 'Montaje de ménsula en C1 · poste 68-2: pendiente'}))
        await waitFor(() => expect(writes(calls)).toHaveLength(3))
        expect(writes(calls)[2].body).toMatchObject({activityCodes: ['CANTILEVER_MOUNTING'], elementIds: ['e9']})
    })

    it('uno a uno: lo que el servicio rechaza se avisa, y si otra persona ya lo registró se dice sin dejarlo como hecho', async () => {
        let answer = () => HttpResponse.json({markingId: null, lines: [line(0, {alreadyDone: 1})]})
        useMarkings({mark: () => answer()})
        const {user} = renderRoute('/produccion/marcar?executionPackageId=4&trackId=7&view=elements', {session: session()})
        const pending = await screen.findByRole('button', {name: 'Hormigonado de macizo en 68-3: pendiente'})

        await user.click(pending)
        expect(await screen.findByText('No había nada que marcar: ya estaba hecho.')).toBeInTheDocument()
        answer = () => productionError(404, 'ELM-404', 'Element not found')
        await user.click(await screen.findByRole('button', {name: 'Hormigonado de macizo en 68-3: pendiente'}))
        expect(await screen.findByText('Ese elemento no existe o aún no ha llegado desde Infraestructura.')).toBeInTheDocument()
        expect(await screen.findByRole('button', {name: 'Hormigonado de macizo en 68-3: pendiente'})).toBeEnabled()
    })

    it('varios de una vez: del poste tal al poste cual, también para sus ménsulas, y desmarcar se confirma', async () => {
        const calls = useMarkings()
        const {user} = renderRoute('/produccion/marcar?executionPackageId=4&trackId=7', {session: session()})

        // «Elegir postes» lleva al apartado uno a uno con esa actividad puesta.
        await user.click(await screen.findByRole('button', {name: 'Elegir postes: Hormigonado de macizo'}))
        const bulk = await screen.findByRole('group', {name: 'Marcar varios postes'})
        expect(within(bulk).getByRole('button', {name: 'Marcar como hecho'})).toBeDisabled()
        await user.click(screen.getByRole('combobox', {name: 'Del poste'}))
        await user.click(await screen.findByRole('option', {name: '68-4 (1+150)'}))
        await user.click(screen.getByRole('combobox', {name: 'al poste'}))
        await user.click(await screen.findByRole('option', {name: '68-2 (1+050)'}))
        await user.click(screen.getByRole('button', {name: 'Elegir 3'}))
        expect(within(bulk).getByRole('status')).toHaveTextContent('3 postes en la selección')
        await user.click(screen.getByRole('checkbox', {name: 'Elegir 68-4'}))
        expect(within(bulk).getByRole('status')).toHaveTextContent('2 postes en la selección')

        await user.click(within(bulk).getByRole('combobox', {name: 'Actividades'}))
        await user.click(await screen.findByRole('option', {name: 'Montaje de ménsula'}))
        await user.click(within(bulk).getByRole('button', {name: 'Marcar como hecho'}))
        expect(await screen.findByText('Marcado como hecho: Hormigonado de macizo, 1 ud.')).toBeInTheDocument()
        const [marked] = writes(calls)
        expect(marked.body).toMatchObject({trackIds: [7], activityCodes: ['FOUNDATION_CONCRETE', 'CANTILEVER_MOUNTING']})
        expect([...marked.body.elementIds].sort()).toEqual(['e2', 'e3'])
        // Al acabar, la selección empieza de cero.
        expect(within(bulk).getByRole('status')).toHaveTextContent('Para varios a la vez, elige postes en la tabla')

        await user.click(screen.getByRole('checkbox', {name: 'Elegir todo: postes'}))
        await user.click(within(bulk).getByRole('button', {name: 'Desmarcar'}))
        const dialog = await screen.findByRole('dialog', {name: 'Desmarcar 4 postes'})
        expect(writes(calls)).toHaveLength(1)
        await user.click(within(dialog).getByRole('button', {name: 'Desmarcar'}))
        await waitFor(() => expect(writes(calls)).toHaveLength(2))
        expect(writes(calls)[1].url.pathname).toBe(`${BASE}/progress/markings/clear`)
        expect(writes(calls)[1].body.elementIds).toHaveLength(4)
    })

    it('los cantones se marcan enteros tocándolos, o entre dos KP sin elegir ninguno', async () => {
        const calls = useMarkings()
        const {user} = renderRoute('/produccion/marcar?executionPackageId=4&trackId=7&view=elements', {session: session()})
        await user.click(await screen.findByRole('radio', {name: 'Cantones (2)'}))

        await user.click(await screen.findByRole('button', {name: 'Tendido de sustentador en C-02: 0 de 1200.5 m. Marcar lo que falta'}))
        await waitFor(() => expect(writes(calls)).toHaveLength(1))
        expect(writes(calls)[0].body).toEqual({executionPackageId: 4, trackIds: [7], activityCodes: ['MESSENGER_STRINGING'], wireRunIds: ['r2']})
        // Entero y con algo puesto a mano, tocarlo lo quita.
        await user.click(await screen.findByRole('button', {name: 'Tendido de sustentador en C-01: 1200.5 de 1200.5 m. Quitar lo puesto a mano'}))
        await waitFor(() => expect(writes(calls)).toHaveLength(2))
        expect(writes(calls)[1].body.wireRunIds).toEqual([RUN])

        const bulk = screen.getByRole('group', {name: 'Marcar varios cantones'})
        await user.click(within(bulk).getByRole('combobox', {name: 'Actividades'}))
        await user.click(await screen.findByRole('option', {name: 'Tendido de sustentador'}))
        await user.type(within(bulk).getByRole('textbox', {name: 'Desde KP'}), '1500')
        expect(within(bulk).getByText('Con un KP va también el otro')).toBeInTheDocument()
        expect(within(bulk).getByRole('button', {name: 'Marcar como hecho'})).toBeDisabled()
        await user.type(within(bulk).getByRole('textbox', {name: 'Hasta KP'}), '2800.5')
        await user.click(within(bulk).getByRole('button', {name: 'Marcar como hecho'}))
        await waitFor(() => expect(writes(calls)).toHaveLength(3))
        expect(writes(calls)[2].body).toEqual({executionPackageId: 4, trackIds: [7], activityCodes: ['MESSENGER_STRINGING'], fromKp: 1500, toKp: 2800.5})
    })

    it('una vía sin cantones se dice, y se crean ahí mismo los que propone el servicio; los dudosos se quedan por revisar', async () => {
        const calls = useMarkings({
            status: () => HttpResponse.json({...STATUS, tracksWithoutWireRuns: [7]}),
            createProposals: () => HttpResponse.json({created: [{id: 'r8'}, {id: 'r9'}], skipped: [],
                toReview: [{code: 'C-03', trackId: 7, warning: 'Supera los 1.400 m de longitud máxima de cantón del diseño'}]}),
        })
        const {user} = renderRoute('/produccion/marcar?executionPackageId=4', {session: session()})

        const notice = await screen.findByRole('alert')
        expect(notice).toHaveTextContent('Una vía sin cantones')
        await waitFor(() => expect(notice).toHaveTextContent('VIA 1 (EP 4) no tiene ninguno'))
        await user.click(within(notice).getByRole('button', {name: 'Crear los cantones propuestos'}))
        expect(await screen.findByText('Dados de alta 2 cantones. Ya se puede marcar su tendido.')).toBeInTheDocument()
        expect(writes(calls)[0].body).toEqual({trackIds: [7]})
        expect(notice).toHaveTextContent('C-03 de VIA 1 (EP 4) (Supera los 1.400 m')
        expect(within(notice).getByRole('link', {name: 'Darlos de alta en Cantones'})).toHaveAttribute('href', '/produccion/cantones')
    })

    it('lo marcado dice quién, cuándo y qué sigue puesto, y se deshace con confirmación; lo deshecho no ofrece nada', async () => {
        const calls = useMarkings()
        const {user} = renderRoute('/produccion/marcar?executionPackageId=4&view=history', {session: session()})

        const table = await screen.findByRole('table', {name: 'Lo marcado a mano'})
        const mine = await findRow(table, 'Antes de 2026')
        await waitFor(() => expect(mine).toHaveTextContent('VIA 1'))
        expect(mine).toHaveTextContent('40 ud')
        expect(mine).toHaveTextContent('38 ud')
        const undone = rowOf(table, 'otra.persona')
        expect(undone).toHaveTextContent('Deshecho por produccion.responsable')
        expect(within(undone).queryByRole('button')).not.toBeInTheDocument()

        await user.click(within(mine).getByRole('button', {name: /^Deshacer lo marcado el/}))
        const dialog = await screen.findByRole('dialog', {name: 'Deshacer lo marcado'})
        expect(dialog).toHaveTextContent('Hormigonado de macizo: 38 ud')
        await user.click(within(dialog).getByRole('button', {name: 'Deshacer'}))
        await waitFor(() => expect(writes(calls)[0].url.pathname).toBe(`${BASE}/progress/markings/${MARKING}/undo`))
        // Al entrar por aquí no se ha pedido lo de los otros apartados.
        expect(calls.some((call) => call.url.pathname.endsWith('/markings/status'))).toBe(false)
    })

    it('las cuentas: qué se toca de cada celda, de dónde a dónde, y cómo se dice lo que hizo el servicio', () => {
        expect([undefined, PENDING, done({markingId: MARKING}), done({reportId: REPORT}), {...done(), state: 'DRAFT'}].map(cellKind))
            .toEqual(['NONE', 'PENDING', 'MANUAL', 'REPORT', 'DRAFT'])
        const rows = ['a', 'b', 'c', 'd'].map((id) => ({id}))
        expect([between(rows, 'b', 'd'), between(rows, 'd', 'b'), between(rows, 'c', null), between(rows, null, null)].map((found) => found.map((row) => row.id).join('')))
            .toEqual(['bcd', 'bcd', 'c', ''])
        const activity = {code: 'DROPPERS', scope: 'WIRE_RUN', wireSystems: ['FLEXIBLE']}
        expect(runCell({lengthM: 1200.3, system: 'FLEXIBLE', metres: {DROPPERS: {done: 0.1, draft: 0.2}}}, activity)).toEqual({done: 0.1, draft: 0.2, manual: 0, length: 1200.3, missing: 1200})
        expect(runCell({lengthM: 100, system: 'RIGID', metres: {DROPPERS: {done: 0, draft: 0}}}, activity)).toBeNull()
        expect(resultText({lines: [line(12), line(300, {unit: 'METRE'})]}, 'mark').message).toBe('Marcado como hecho: 12 ud y 300 m en 2 actividades.')
        expect(resultText({lines: [line(0, {draft: 2})]}, 'mark')).toEqual({done: false, message: 'No había nada que marcar: lo que falta está en un parte en borrador.'})
        expect(resultText({lines: [line(3, {alreadyDone: 1})]}, 'clear').message).toBe('Desmarcado: Hormigonado de macizo, 3 ud. Lo de un parte diario sigue como estaba.')
        expect(resultText({lines: [line(0, {alreadyDone: 1})]}, 'clear')).toEqual({done: false, message: 'No se ha desmarcado nada: es de un parte diario, y se cambia en su parte.'})
    })
})

describe('produccion/partes: los partes diarios', () => {
    it('la lista se filtra en el servidor, y «Nuevo parte» solo sale con production-write', async () => {
        const calls = useProduction()
        const {user, unmount} = renderRoute('/produccion/partes', {session: loginAs('produccion.lector')})

        const table = await screen.findByRole('table', {name: 'Partes diarios'})
        const row = await findRow(table, 'PR-000042')
        expect(row).toHaveTextContent('Montaje 1')
        expect(row).toHaveTextContent('Enviado')
        expect(row).toHaveTextContent('EP 4')
        expect(screen.queryByRole('button', {name: 'Nuevo parte'})).not.toBeInTheDocument()

        await user.click(screen.getByRole('combobox', {name: 'Estado'}))
        await user.click(await screen.findByRole('option', {name: 'Borrador'}))
        await waitFor(() => expect(calls.at(-1).url.searchParams.get('status')).toBe('DRAFT'))
        expect(calls.at(-1).url.searchParams.getAll('sort')).toEqual(['reportDate,desc', 'id,desc'])
        unmount()

        renderRoute('/produccion/partes', {session: loginAs('produccion.encargado')})
        expect(await screen.findByRole('button', {name: 'Nuevo parte'})).toBeInTheDocument()
    })

    it('el alta ofrece los paquetes del equipo, exige lo evidente antes de llamar y abre la ficha del parte creado', async () => {
        const calls = useProduction()
        const {user, router} = renderRoute('/produccion/partes', {session: loginAs('produccion.encargado')})

        await user.click(await screen.findByRole('button', {name: 'Nuevo parte'}))
        const dialog = await screen.findByRole('dialog', {name: 'Nuevo parte diario'})
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))
        expect(await within(dialog).findByText('La fecha es obligatoria')).toBeInTheDocument()
        expect(within(dialog).getByText('El equipo es obligatorio')).toBeInTheDocument()
        expect(writes(calls)).toHaveLength(0)

        await user.type(within(dialog).getByRole('textbox', {name: 'Fecha'}), '03/12/2026')
        await user.click(within(dialog).getByRole('combobox', {name: 'Equipo'}))
        await user.click(await screen.findByRole('option', {name: /C-01/}))
        // Con un solo paquete en el equipo no hay nada que elegir.
        await waitFor(() => expect(within(dialog).getByRole('combobox', {name: 'Paquete de ejecución'})).toHaveValue('EP 4'))
        await user.type(within(dialog).getByRole('textbox', {name: 'Incidencias'}), 'Lluvia')
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))

        await waitFor(() => expect(writes(calls)).toHaveLength(1))
        expect(writes(calls)[0].body).toEqual({reportDate: '2026-12-03', shift: 'DAY', teamId: TEAM, executionPackageId: 4, incidents: 'Lluvia'})
        await waitFor(() => expect(router.state.location.pathname).toBe(`/produccion/partes/${REPORT}`))
    })

    it('un borrador se modifica, se le registra avance y se envía con production-write; quien solo lee no ve nada de eso', async () => {
        const calls = useProduction()
        const {user, unmount} = renderRoute(`/produccion/partes/${REPORT}`, {session: loginAs('produccion.lector')})

        expect(await screen.findByRole('heading', {name: 'PR-000042'})).toBeInTheDocument()
        expect(screen.getByLabelText('Estado del parte')).toHaveTextContent('Borrador')
        expect(rowOf(screen.getByRole('table', {name: 'Avance registrado'}), 'Hormigonado de macizo')).toHaveTextContent('68-2.05')
        expect(rowOf(screen.getByRole('table', {name: 'Quién trabajó'}), 'Yossi Cohen')).toHaveTextContent('Jefe de equipo')
        for (const name of ['Modificar', 'Enviar', 'Registrar avance', 'Cambiar', 'Borrar', 'Aprobar']) {
            expect(screen.queryByRole('button', {name})).not.toBeInTheDocument()
        }
        expect(screen.getByRole('button', {name: 'Historial'})).toBeInTheDocument()
        unmount()

        renderRoute(`/produccion/partes/${REPORT}`, {session: loginAs('produccion.encargado')})
        await user.click(await screen.findByRole('button', {name: 'Enviar'}))
        const confirm = await screen.findByRole('dialog', {name: /Enviar PR-000042/})
        await user.click(within(confirm).getByRole('button', {name: 'Enviar'}))
        await waitFor(() => expect(writes(calls).map((call) => call.url.pathname)).toEqual([`${BASE}/daily-reports/${REPORT}/submit`]))
        // Aprobar y borrar no son de quien solo escribe.
        expect(screen.queryByRole('button', {name: 'Borrar'})).not.toBeInTheDocument()
    })

    it('registrar avance: varios elementos de la vía de una vez, y el aviso de orden se dice sin dejar de guardar', async () => {
        const calls = useProduction({respond: {entries: () => HttpResponse.json(
            [{id: 'l2', warning: 'Hormigonado de macizo sin Excavación de cimentación en 68-2.10'}], {status: 201})}})
        const {user} = renderRoute(`/produccion/partes/${REPORT}`, {session: loginAs('produccion.encargado')})

        await user.click(await screen.findByRole('button', {name: 'Registrar avance'}))
        const dialog = await screen.findByRole('dialog', {name: 'Registrar avance en PR-000042'})
        await user.click(within(dialog).getByRole('button', {name: 'Registrar'}))
        expect(await within(dialog).findByText('La actividad es obligatoria')).toBeInTheDocument()

        await user.click(within(dialog).getByRole('combobox', {name: 'Actividad'}))
        await user.click(await screen.findByRole('option', {name: 'Hormigonado de macizo'}))
        await user.click(within(dialog).getByRole('combobox', {name: 'Vía'}))
        // Solo las vías del paquete del parte.
        expect(screen.queryByRole('option', {name: /VIA 2/})).not.toBeInTheDocument()
        await user.click(await screen.findByRole('option', {name: /VIA 1/}))
        await user.click(await within(dialog).findByRole('combobox', {name: 'Perfil'}))
        await user.click(await screen.findByRole('option', {name: /68-2\.10/}))
        await user.click(within(dialog).getByRole('button', {name: 'Registrar'}))

        await waitFor(() => expect(writes(calls)).toHaveLength(1))
        expect(writes(calls)[0].body).toEqual({activityCode: 'FOUNDATION_CONCRETE', elementIds: ['e2']})
        expect(calls.find((call) => call.url.pathname === `${BASE}/elements`).url.search).toContain('type=PROFILE&trackId=7&executionPackageId=4&enabled=true')
        expect(await screen.findByText('Hormigonado de macizo sin Excavación de cimentación en 68-2.10')).toBeInTheDocument()
    })

    it('el tramo entre dos KP de un cantón: los dos o ninguno y distintos; con él los metros pueden ir vacíos, y la línea lo dice', async () => {
        const calls = useProduction({current: report({entries: [{id: 'l9', activityCode: 'MESSENGER_STRINGING', activityName: 'Tendido de sustentador',
            unit: 'METRE', quantity: 640.5, element: null, wireRun: {id: RUN, code: 'C-01', trackId: 7, lengthM: 1200.5}, notes: null,
            fromKp: 1000, toKp: 1640.5}]})})
        server.use(http.get(`${BASE}/wire-runs`, ({request}) => HttpResponse.json(pageOf(
            [{id: RUN, code: 'C-01', trackId: 7, startKp: 1000, endKp: 2200.5, lengthM: 1200.5, enabled: true}], new URL(request.url)))))
        const {user} = renderRoute(`/produccion/partes/${REPORT}`, {session: loginAs('produccion.encargado')})

        // La línea que ya dijo su tramo lo enseña.
        expect(await screen.findByText('Cantón C-01 · KP 1+000 a 1+640.5')).toBeInTheDocument()

        await user.click(screen.getByRole('button', {name: 'Registrar avance'}))
        const dialog = await screen.findByRole('dialog', {name: 'Registrar avance en PR-000042'})
        await user.click(within(dialog).getByRole('combobox', {name: 'Actividad'}))
        await user.click(await screen.findByRole('option', {name: 'Tendido de sustentador'}))
        await user.click(within(dialog).getByRole('combobox', {name: 'Vía'}))
        await user.click(await screen.findByRole('option', {name: /VIA 1/}))
        await user.click(await within(dialog).findByRole('combobox', {name: 'Cantón'}))
        await user.click(await screen.findByRole('option', {name: 'C-01'}))
        expect(within(dialog).getByText('El cantón empieza en 1+000')).toBeInTheDocument()

        // Un KP solo, y luego los dos iguales: no se llama.
        await user.type(within(dialog).getByRole('textbox', {name: 'Desde KP'}), '1640.5')
        await user.click(within(dialog).getByRole('button', {name: 'Registrar'}))
        expect(await within(dialog).findByText('Con un KP va también el otro')).toBeInTheDocument()
        await user.type(within(dialog).getByRole('textbox', {name: 'Hasta KP'}), '1640.5')
        await user.click(within(dialog).getByRole('button', {name: 'Registrar'}))
        expect(await within(dialog).findByText('Tiene que ser otro KP')).toBeInTheDocument()
        expect(writes(calls)).toHaveLength(0)

        // Con el tramo, sin metros: viajan los dos KP y los metros los pone el servicio.
        await user.clear(within(dialog).getByRole('textbox', {name: 'Hasta KP'}))
        await user.type(within(dialog).getByRole('textbox', {name: 'Hasta KP'}), '2000')
        await user.click(within(dialog).getByRole('button', {name: 'Registrar'}))
        await waitFor(() => expect(writes(calls)).toHaveLength(1))
        expect(writes(calls)[0].body).toEqual({activityCode: 'MESSENGER_STRINGING', wireRunId: RUN, fromKp: 1640.5, toKp: 2000})
    })

    it('unos metros sobre un cantón se comprueban antes de llamar, y lo que ya está hecho se dice con el diálogo abierto', async () => {
        const calls = useProduction({respond: {entries: () => productionError(409, 'PRG-001', 'Pasa de la longitud del cantón')}})
        server.use(http.get(`${BASE}/wire-runs`, ({request}) => HttpResponse.json(pageOf(
            [{id: RUN, code: 'C-01', trackId: 7, lengthM: 1200.5, enabled: true}], new URL(request.url)))))
        const {user} = renderRoute(`/produccion/partes/${REPORT}`, {session: loginAs('produccion.encargado')})

        await user.click(await screen.findByRole('button', {name: 'Registrar avance'}))
        const dialog = await screen.findByRole('dialog', {name: 'Registrar avance en PR-000042'})
        await user.click(within(dialog).getByRole('combobox', {name: 'Actividad'}))
        await user.click(await screen.findByRole('option', {name: 'Tendido de sustentador'}))
        await user.click(within(dialog).getByRole('combobox', {name: 'Vía'}))
        await user.click(await screen.findByRole('option', {name: /VIA 1/}))
        await user.click(await within(dialog).findByRole('combobox', {name: 'Cantón'}))
        await user.click(await screen.findByRole('option', {name: 'C-01'}))
        await user.type(within(dialog).getByRole('textbox', {name: 'Metros'}), '0')
        await user.click(within(dialog).getByRole('button', {name: 'Registrar'}))
        expect(writes(calls)).toHaveLength(0)

        await user.clear(within(dialog).getByRole('textbox', {name: 'Metros'}))
        await user.type(within(dialog).getByRole('textbox', {name: 'Metros'}), '5000')
        await user.click(within(dialog).getByRole('button', {name: 'Registrar'}))
        await waitFor(() => expect(writes(calls)).toHaveLength(1))
        expect(writes(calls)[0].body).toEqual({activityCode: 'MESSENGER_STRINGING', wireRunId: RUN, quantity: 5000})
        expect(await screen.findByText(/Ese avance no se puede registrar\. Pasa de la longitud del cantón/)).toBeInTheDocument()
        expect(screen.getByRole('dialog', {name: 'Registrar avance en PR-000042'})).toBeInTheDocument()
    })

    it('un parte enviado se aprueba o se rechaza con su motivo, solo con supervise y write', async () => {
        const calls = useProduction({current: report({status: 'SUBMITTED', submittedBy: 'produccion.encargado', submittedAt: '2026-12-04T06:00:00Z'})})
        const {user, unmount} = renderRoute(`/produccion/partes/${REPORT}`, {session: loginAs('produccion.encargado')})
        expect(await screen.findByRole('heading', {name: 'PR-000042'})).toBeInTheDocument()
        for (const name of ['Aprobar', 'Rechazar', 'Modificar', 'Enviar', 'Registrar avance']) {
            expect(screen.queryByRole('button', {name})).not.toBeInTheDocument()
        }
        unmount()
        // Supervisar sin escribir no basta.
        const supervisor = renderRoute(`/produccion/partes/${REPORT}`, {session: sessionWith([P.PRODUCTION_READ, P.PRODUCTION_SUPERVISE])})
        expect(await screen.findByRole('heading', {name: 'PR-000042'})).toBeInTheDocument()
        expect(screen.queryByRole('button', {name: 'Aprobar'})).not.toBeInTheDocument()
        supervisor.unmount()

        renderRoute(`/produccion/partes/${REPORT}`, {session: loginAs('produccion.responsable')})
        await user.click(await screen.findByRole('button', {name: 'Rechazar'}))
        const dialog = await screen.findByRole('dialog', {name: 'Rechazar PR-000042'})
        await user.click(within(dialog).getByRole('button', {name: 'Rechazar'}))
        expect(await within(dialog).findByText('El motivo es obligatorio')).toBeInTheDocument()
        expect(writes(calls)).toHaveLength(0)
        await user.type(within(dialog).getByRole('textbox', {name: 'Motivo'}), 'Faltan los macizos')
        await user.click(within(dialog).getByRole('button', {name: 'Rechazar'}))
        await waitFor(() => expect(writes(calls)).toHaveLength(1))
        expect([writes(calls)[0].url.pathname, writes(calls)[0].body]).toEqual([`${BASE}/daily-reports/${REPORT}/reject`, {reason: 'Faltan los macizos'}])

        await user.click(await screen.findByRole('button', {name: 'Aprobar'}))
        await user.click(within(await screen.findByRole('dialog', {name: /Aprobar PR-000042/})).getByRole('button', {name: 'Aprobar'}))
        await waitFor(() => expect(writes(calls).at(-1).url.pathname).toBe(`${BASE}/daily-reports/${REPORT}/approve`))
    })

    it('quién trabajó viaja entero: se quita al ausente, se ajustan las horas y unas horas imposibles no llaman', async () => {
        const calls = useProduction()
        const {user} = renderRoute(`/produccion/partes/${REPORT}`, {session: loginAs('produccion.encargado')})

        await user.click(await screen.findByRole('button', {name: 'Cambiar'}))
        const dialog = await screen.findByRole('dialog', {name: 'Quién trabajó en PR-000042'})
        const hours = within(dialog).getByRole('textbox', {name: 'Horas de Yossi Cohen'})
        await user.clear(hours)
        await user.type(hours, '30')
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))
        expect(within(dialog).getByText('Como mucho 24 horas')).toBeInTheDocument()
        expect(writes(calls)).toHaveLength(0)

        await user.clear(hours)
        await user.type(hours, '6.5')
        await user.click(within(dialog).getByRole('button', {name: 'Quitar a Dana Levi'}))
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))
        await waitFor(() => expect(writes(calls)).toHaveLength(1))
        expect(writes(calls)[0].body).toEqual({people: [{personId: 'p1', hours: 6.5}]})
    })
})

describe('los vehículos de un parte', () => {
    const FLEET = [
        {id: 'v1', code: 'V-01', name: 'Dresina 1', typeCode: 'DR', typeName: 'Dresina', mobility: 'RAIL', active: true, available: true,
            operationalStatus: 'OPERATIONAL'},
        {id: 'v2', code: 'V-02', name: null, typeCode: 'BV', typeName: 'Bivial', mobility: 'ROAD_RAIL', active: true, available: false,
            operationalStatus: 'UNDER_REPAIR'},
    ]
    const fleet = () => HttpResponse.json(FLEET)

    it('la ficha los enseña con su código y su nombre, o #código sin él; un parte sin la clave no tiene ninguno', async () => {
        useProduction({current: report({status: 'SUBMITTED', vehicles: [{vehicleId: 'v1', code: 'V-01', name: 'Dresina 1'},
            {vehicleId: 'v9', code: 'V-09', name: null}]})})
        const first = renderRoute(`/produccion/partes/${REPORT}`, {session: sessionWith([P.PRODUCTION_READ])})
        expect(await screen.findByLabelText('Vehículos del parte')).toHaveTextContent('V-01 · Dresina 1, #V-09')
        expect(screen.getByText('2 vehículos')).toBeInTheDocument()
        first.unmount()

        useProduction()
        renderRoute(`/produccion/partes/${REPORT}`, {session: sessionWith([P.PRODUCTION_READ])})
        expect(await screen.findByLabelText('Vehículos del parte')).toHaveTextContent('Este parte no tiene vehículos.')
    })

    it('en un borrador se cambian enteros con production-write, y la ficha pinta lo que devuelve el servicio', async () => {
        const saved = report({vehicles: [{vehicleId: 'v2', code: 'V-02', name: null}]})
        const calls = useProduction({
            current: report({vehicles: [{vehicleId: 'v1', code: 'V-01', name: 'Dresina 1'}]}),
            respond: {fleet, vehicles: () => HttpResponse.json(saved)},
        })
        const {user} = renderRoute(`/produccion/partes/${REPORT}`, {session: loginAs('produccion.encargado')})

        await user.click(await screen.findByRole('button', {name: 'Vehículos'}))
        const dialog = await screen.findByRole('dialog', {name: 'Vehículos de PR-000042'})
        expect(calls.find((call) => call.url.pathname === `${BASE}/vehicles`).url.searchParams.get('active')).toBe('true')
        await user.click(within(dialog).getByRole('combobox', {name: 'Vehículos'}))
        await user.click(await screen.findByRole('option', {name: '#V-02'}))
        await user.keyboard('{Escape}')
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))

        await waitFor(() => expect(writes(calls)).toHaveLength(1))
        expect([writes(calls)[0].method, writes(calls)[0].url.pathname, writes(calls)[0].body])
            .toEqual(['PUT', `${BASE}/daily-reports/${REPORT}/vehicles`, {vehicleIds: ['v1', 'v2']}])
        await waitFor(() => expect(screen.getByLabelText('Vehículos del parte')).toHaveTextContent('#V-02'))
        expect(screen.getByLabelText('Vehículos del parte')).not.toHaveTextContent('V-01')
    })

    it('la lista puede quedar vacía, y lo que el servicio rechaza se dice con el diálogo abierto', async () => {
        const calls = useProduction({
            current: report({vehicles: [{vehicleId: 'v1', code: 'V-01', name: 'Dresina 1'}]}),
            respond: {fleet, vehicles: () => productionError(409, 'RPT-001', 'Report PR-000042 is not a draft')},
        })
        const {user} = renderRoute(`/produccion/partes/${REPORT}`, {session: loginAs('produccion.encargado')})

        await user.click(await screen.findByRole('button', {name: 'Vehículos'}))
        const dialog = await screen.findByRole('dialog', {name: 'Vehículos de PR-000042'})
        await user.click(within(dialog).getByRole('combobox', {name: 'Vehículos'}))
        await user.keyboard('{Backspace}')
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))

        await waitFor(() => expect(writes(calls)).toHaveLength(1))
        expect(writes(calls)[0].body).toEqual({vehicleIds: []})
        expect(await screen.findByText(/Report PR-000042 is not a draft/)).toBeInTheDocument()
        expect(screen.getByRole('dialog', {name: 'Vehículos de PR-000042'})).toBeInTheDocument()
    })

    it('no se ofrece cambiarlos ante un servicio anterior (sin flota, 404), ni en un parte enviado, ni a quien solo lee', async () => {
        const calls = useProduction()
        const older = renderRoute(`/produccion/partes/${REPORT}`, {session: loginAs('produccion.encargado')})
        await screen.findByRole('button', {name: 'Cambiar'})
        await waitFor(() => expect(calls.some((call) => call.url.pathname === `${BASE}/vehicles`)).toBe(true))
        await waitFor(() => expect(screen.queryByRole('button', {name: 'Vehículos'})).not.toBeInTheDocument())
        expect(screen.queryByRole('alert')).not.toBeInTheDocument()
        older.unmount()

        const submitted = useProduction({current: report({status: 'SUBMITTED'}), respond: {fleet}})
        const sent = renderRoute(`/produccion/partes/${REPORT}`, {session: loginAs('produccion.encargado')})
        await screen.findByLabelText('Vehículos del parte')
        expect(screen.queryByRole('button', {name: 'Vehículos'})).not.toBeInTheDocument()
        expect(submitted.some((call) => call.url.pathname === `${BASE}/vehicles`)).toBe(false)
        sent.unmount()

        const read = useProduction({respond: {fleet}})
        renderRoute(`/produccion/partes/${REPORT}`, {session: sessionWith([P.PRODUCTION_READ])})
        await screen.findByLabelText('Vehículos del parte')
        expect(screen.queryByRole('button', {name: 'Vehículos'})).not.toBeInTheDocument()
        expect(read.some((call) => call.url.pathname === `${BASE}/vehicles`)).toBe(false)
    })
})

describe('el material gastado en un parte', () => {
    const STOCK = '/api/stock'
    const MATERIAL = {id: 'aaaaaaaa-0000-4000-8000-000000000001', code: 'HA-25', name: 'Hormigón HA-25', unitOfMeasure: 'm3', active: true}
    const WAREHOUSE = {id: 'bbbbbbbb-0000-4000-8000-000000000002', code: 'ALM-1', name: 'Almacén central', active: true}
    const line = (extra = {}) => ({
        id: 'm1', materialId: MATERIAL.id, materialCode: 'HA-25', materialName: 'Hormigón HA-25', unitOfMeasure: 'm3', warehouseId: WAREHOUSE.id,
        quantity: 12.5, notes: null, stockStatus: 'PENDING', stockErrorCode: null, stockError: null, version: 0, ...extra,
    })
    const useStock = () => server.use(
        http.get(`${STOCK}/warehouses/:id`, () => HttpResponse.json(WAREHOUSE)),
        http.get(`${STOCK}/materials`, ({request}) => HttpResponse.json(pageOf([MATERIAL], new URL(request.url)))),
        http.get(`${STOCK}/warehouses`, ({request}) => HttpResponse.json(pageOf([WAREHOUSE], new URL(request.url)))),
    )
    const stockForeman = () => sessionWith([P.PRODUCTION_READ, P.PRODUCTION_WRITE, P.CONFIG_READ, P.STOCK_READ])

    it('se apunta en el borrador con el material y el almacén de mto-stock, y una cantidad que no vale no llama', async () => {
        const calls = useProduction({current: report({materials: [line()]})})
        useStock()
        const {user} = renderRoute(`/produccion/partes/${REPORT}`, {session: stockForeman()})

        const table = await screen.findByRole('table', {name: 'Material gastado'})
        const row = await findRow(table, 'HA-25')
        expect(row).toHaveTextContent('12.5 m3')
        expect(row).toHaveTextContent('Pendiente')
        await waitFor(() => expect(row).toHaveTextContent('ALM-1'))
        // En un borrador nada ha salido todavía: se quita, no se sincroniza.
        expect(within(row).getByRole('button', {name: 'Quitar HA-25'})).toBeInTheDocument()
        expect(within(row).queryByRole('button', {name: 'Sincronizar HA-25'})).not.toBeInTheDocument()

        await user.click(screen.getByRole('button', {name: 'Apuntar material'}))
        const dialog = await screen.findByRole('dialog', {name: 'Material gastado en PR-000042'})
        await user.click(within(dialog).getByRole('combobox', {name: 'Material'}))
        await user.click(await screen.findByRole('option', {name: /HA-25/}))
        await user.click(within(dialog).getByRole('combobox', {name: 'Almacén'}))
        await user.click(await screen.findByRole('option', {name: /ALM-1/}))
        await user.type(within(dialog).getByRole('textbox', {name: 'Cantidad'}), '0')
        await user.click(within(dialog).getByRole('button', {name: 'Apuntar'}))
        expect(writes(calls)).toHaveLength(0)

        await user.clear(within(dialog).getByRole('textbox', {name: 'Cantidad'}))
        await user.type(within(dialog).getByRole('textbox', {name: 'Cantidad'}), '3.75')
        await user.click(within(dialog).getByRole('button', {name: 'Apuntar'}))
        await waitFor(() => expect(writes(calls)).toHaveLength(1))
        expect([writes(calls)[0].url.pathname, writes(calls)[0].body]).toEqual(
            [`${BASE}/daily-reports/${REPORT}/materials`, {materialId: MATERIAL.id, warehouseId: WAREHOUSE.id, quantity: 3.75}])

        await user.click(within(await findRow(screen.getByRole('table', {name: 'Material gastado'}), 'HA-25')).getByRole('button', {name: 'Quitar HA-25'}))
        await waitFor(() => expect(writes(calls).at(-1).url.pathname).toBe(`${BASE}/daily-reports/${REPORT}/materials/m1`))
        expect(writes(calls).at(-1).method).toBe('DELETE')
    })

    it('en un parte enviado, la línea que el almacén rechazó dice por qué y se vuelve a pedir; la que ya salió no ofrece nada', async () => {
        const calls = useProduction({current: report({status: 'SUBMITTED', materials: [
            line({stockStatus: 'REJECTED', stockErrorCode: 'STK-001', stockError: 'Not enough stock: available 2, requested 12.5'}),
            line({id: 'm2', materialCode: 'CU-107', materialName: 'Hilo de contacto', unitOfMeasure: 'm', stockStatus: 'SYNCED'}),
        ]})})
        useStock()
        const {user, unmount} = renderRoute(`/produccion/partes/${REPORT}`, {session: stockForeman()})

        const table = await screen.findByRole('table', {name: 'Material gastado'})
        const rejected = await findRow(table, 'HA-25')
        expect(rejected).toHaveTextContent('Rechazada')
        const synced = rowOf(table, 'CU-107')
        expect(synced).toHaveTextContent('En el almacén')
        expect(within(synced).queryByRole('button')).not.toBeInTheDocument()
        expect(within(rejected).queryByRole('button', {name: 'Quitar HA-25'})).not.toBeInTheDocument()
        expect(screen.queryByRole('button', {name: 'Apuntar material'})).not.toBeInTheDocument()

        await user.click(within(rejected).getByRole('button', {name: 'Sincronizar HA-25'}))
        await waitFor(() => expect(writes(calls)).toHaveLength(1))
        expect(writes(calls)[0].url.pathname).toBe(`${BASE}/daily-reports/${REPORT}/materials/m1/sync`)
        expect(await screen.findByText('Material sacado del almacén')).toBeInTheDocument()

        // El servicio responde 200 también cuando el almacén vuelve a decir que no: se avisa con su motivo, no como hecho.
        server.use(http.post(`${BASE}/daily-reports/:id/materials/:lineId/sync`,
            () => HttpResponse.json({id: 'm1', stockStatus: 'REJECTED', stockError: 'Not enough stock'})))
        await user.click(within(await findRow(table, 'HA-25')).getByRole('button', {name: 'Sincronizar HA-25'}))
        expect(await screen.findByText('El almacén no ha hecho la salida: Rechazada: Not enough stock')).toBeInTheDocument()
        unmount()

        // Quien solo lee no sincroniza; y sin stock-read el almacén se ve como su id, sin llamar a mto-stock.
        renderRoute(`/produccion/partes/${REPORT}`, {session: loginAs('produccion.lector')})
        const readOnly = await findRow(await screen.findByRole('table', {name: 'Material gastado'}), 'HA-25')
        expect(within(readOnly).queryByRole('button')).not.toBeInTheDocument()
        expect(readOnly).toHaveTextContent('#bbbbbbbb')
    })
})

describe('produccion/cantones, planificacion y actividades: lo de quien supervisa', () => {
    it('un tramo dice su sistema: se elige en el alta, se cambia al modificar, y al registrar solo se ofrecen los de la actividad', async () => {
        const runs = [
            {id: RUN, code: 'C-01', trackId: 7, executionPackageId: 4, startKp: 1000, endKp: 2200.5, lengthM: 1200.5, notes: null, enabled: true, version: 2},
            {id: 'r2', code: 'R-01', trackId: 7, executionPackageId: 4, startKp: 0, endKp: 800, lengthM: 800, notes: null, enabled: true, version: 0,
                system: 'RIGID'},
            {id: 'r3', code: 'Z-01', trackId: 7, executionPackageId: 4, startKp: 0, endKp: 10, lengthM: 10, notes: null, enabled: true, version: 0,
                system: 'THIRD_RAIL'},
        ]
        const activities = [
            {...ACTIVITIES[1], wireSystems: ['FLEXIBLE']},
            {id: 'a3', code: 'RIGID_BAR_ASSEMBLY', name: 'Montaje de barras de carril conductor', sortOrder: 102, scope: 'WIRE_RUN', applicability: 'ALL',
                unit: 'METRE', weight: 5, active: true, version: 0, stage: 'WIRING', wireSystems: ['RIGID']},
            {id: 'a4', code: 'RIGID_SUPPORT', name: 'Montaje de soportes de catenaria rígida', sortOrder: 52, scope: 'PROFILE', applicability: 'RIGID',
                unit: 'UNIT', weight: 4, active: true, version: 0, stage: 'POLE', wireSystems: []},
        ]
        const calls = useProduction({respond: {
            wireRuns: (call) => HttpResponse.json(pageOf(runs, call.url)),
            activities: () => HttpResponse.json(activities),
        }})
        const {user, unmount} = renderRoute('/produccion/cantones', {session: loginAs('produccion.responsable')})

        // El que no lo dice (un servicio anterior) es catenaria flexible; uno que no se conoce, «Desconocido».
        const table = await screen.findByRole('table', {name: 'Cantones'})
        expect(await findRow(table, 'C-01')).toHaveTextContent('Catenaria flexible')
        expect(rowOf(table, 'R-01')).toHaveTextContent('Catenaria rígida')
        expect(rowOf(table, 'Z-01')).toHaveTextContent('Desconocido')

        // El alta: el de siempre no viaja (lo pone el servicio); otro, sí.
        await user.click(screen.getByRole('button', {name: 'Nuevo cantón'}))
        const dialog = await screen.findByRole('dialog', {name: 'Nuevo cantón'})
        await user.type(within(dialog).getByRole('textbox', {name: 'Código'}), 'F-01')
        await user.click(within(dialog).getByRole('combobox', {name: 'Vía'}))
        await user.click(await screen.findByRole('option', {name: /VIA 1/}))
        await user.click(within(dialog).getByRole('combobox', {name: 'Sistema'}))
        // Con espera: el desplegable de la vía puede seguir cerrándose.
        await waitFor(() => expect(screen.getAllByRole('option').map((option) => option.textContent))
            .toEqual(['Catenaria flexible', 'Catenaria tranviaria', 'Catenaria rígida', 'Feeder', 'Retorno']))
        await user.click(screen.getByRole('option', {name: 'Feeder'}))
        await user.type(within(dialog).getByRole('textbox', {name: 'KP inicial'}), '0')
        await user.type(within(dialog).getByRole('textbox', {name: 'KP final'}), '500')
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))
        await waitFor(() => expect(writes(calls)).toHaveLength(1))
        expect(writes(calls)[0].body).toEqual({trackId: 7, code: 'F-01', startKp: 0, endKp: 500, system: 'FEEDER'})

        // Modificar: solo viaja si es otro.
        await user.click(await screen.findByRole('button', {name: 'Modificar R-01'}))
        const editor = await screen.findByRole('dialog', {name: 'Modificar R-01'})
        await user.click(within(editor).getByRole('combobox', {name: 'Sistema'}))
        await user.click(await screen.findByRole('option', {name: 'Catenaria tranviaria'}))
        await user.click(within(editor).getByRole('button', {name: 'Guardar'}))
        await waitFor(() => expect(writes(calls)).toHaveLength(2))
        expect(writes(calls)[1].body).toEqual({system: 'TRAMWAY', version: 0})
        unmount()

        // Las cuentas: una actividad que no dice sus sistemas (un servicio anterior) vale para todos.
        expect(appliesToWireRun(activities[0], runs[0])).toBe(true)
        expect(appliesToWireRun(activities[0], runs[1])).toBe(false)
        expect(appliesToWireRun(activities[1], runs[1])).toBe(true)
        expect(appliesToWireRun(ACTIVITIES[1], runs[1])).toBe(true)

        // Al registrar, cada actividad ofrece solo los tramos de su sistema.
        const second = renderRoute(`/produccion/partes/${REPORT}`, {session: loginAs('produccion.encargado')})
        await second.user.click(await screen.findByRole('button', {name: 'Registrar avance'}))
        const entries = await screen.findByRole('dialog', {name: 'Registrar avance en PR-000042'})
        await second.user.click(within(entries).getByRole('combobox', {name: 'Actividad'}))
        await second.user.click(await screen.findByRole('option', {name: 'Montaje de barras de carril conductor'}))
        await second.user.click(within(entries).getByRole('combobox', {name: 'Vía'}))
        await second.user.click(await screen.findByRole('option', {name: /VIA 1/}))
        await second.user.click(await within(entries).findByRole('combobox', {name: 'Cantón'}))
        await waitFor(() => expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual(['R-01']))
        await second.user.click(screen.getByRole('option', {name: 'R-01'}))
        expect(within(entries).getByText(/^Catenaria rígida · Longitud: 800 m/)).toBeInTheDocument()
        second.unmount()

        // El catálogo dice a qué sistemas aplica una de tendido, y a qué apoyos una de perfil.
        renderRoute('/produccion/actividades', {session: loginAs('produccion.lector')})
        const catalogue = await screen.findByRole('table', {name: 'Actividades de obra'})
        expect(await findRow(catalogue, 'Montaje de barras de carril conductor')).toHaveTextContent('Catenaria rígida')
        expect(rowOf(catalogue, 'Tendido de sustentador')).toHaveTextContent('Catenaria flexible')
        expect(rowOf(catalogue, 'Montaje de soportes de catenaria rígida')).toHaveTextContent('Soportes de catenaria rígida')
    })

    it('el mapa dibuja la rígida como barra y sin poste, y la tranviaria sin sustentador ni péndolas', async () => {
        const map = {
            ...MAP,
            poles: [{...MAP.poles[0], rigid: true}, {...MAP.poles[1], rigid: true}, MAP.poles[2]],
            spans: [{index: 0, lengthM: 50, state: 'IN_PROGRESS', wireRuns: ['R-01'], system: 'RIGID'},
                {index: 1, lengthM: 50, state: 'DONE', wireRuns: ['T-01'], system: 'TRAMWAY'}],
            wireRuns: [{...MAP.wireRuns[0], code: 'R-01', system: 'RIGID'}],
        }
        useProduction({respond: {map: () => HttpResponse.json(map)}})
        renderRoute('/produccion/mapa', {session: loginAs('produccion.lector')})

        const drawing = await screen.findByRole('img', {name: /^Mapa de producción de VIA 1/})
        const spans = [...drawing.querySelectorAll('[data-kind="span"]')]
        expect(spans.map((span) => span.getAttribute('data-system'))).toEqual(['RIGID', 'TRAMWAY'])
        // La rígida: una barra, sin sustentador ni péndolas.
        expect(spans[0].querySelector('[data-kind="rigid-bar"]')).not.toBeNull()
        expect(spans[0].querySelector('path')).toBeNull()
        expect(spans[0].querySelectorAll('line')).toHaveLength(0)
        expect(spans[0].querySelector('title').textContent).toBe('Vano 68-2.05 – 68-2.10 · 50 m · Catenaria rígida · Tendido: En curso (R-01)')
        // La tranviaria: solo el hilo de contacto.
        expect(spans[1].querySelector('path')).toBeNull()
        expect(spans[1].querySelectorAll('line')).toHaveLength(1)
        expect(spans[1].querySelector('[data-kind="rigid-bar"]')).toBeNull()
        // Un soporte de rígida cuelga del techo: ni macizo ni ménsulas, y lo dice.
        const poles = [...drawing.querySelectorAll('[data-kind="pole"]')]
        expect(poles.map((pole) => pole.getAttribute('data-rigid'))).toEqual(['true', 'true', null])
        expect(poles[0].querySelector('[data-part="FOUNDATION"]')).toBeNull()
        expect(poles[0].querySelector('[data-part="CANTILEVER"]')).toBeNull()
        expect(poles[0].querySelector('[data-part="POLE"]')).toHaveAttribute('data-state', 'IN_PROGRESS')
        expect(poles[0].querySelector('title').textContent).toContain('soporte de catenaria rígida')
        expect(drawing.querySelector('[data-kind="wire-run"] title').textContent).toContain('Cantón R-01 · Catenaria rígida')
        expect(rowOf(screen.getByRole('table', {name: /^Cantones de VIA 1/}), 'R-01')).toHaveTextContent('Catenaria rígida')
        // Las cuentas: lo que no se conoce se dibuja como la flexible.
        expect([spanShape({system: 'RIGID'}), spanShape({system: 'TRAMWAY'}), spanShape({system: 'MAGLEV'}), spanShape({})])
            .toEqual(['RIGID', 'TRAMWAY', 'FLEXIBLE', 'FLEXIBLE'])
    })

    it('los cantones se leen con production-read; el alta comprueba lo evidente y la propuesta da de alta lo que no existe', async () => {
        const calls = useProduction()
        const {user, unmount} = renderRoute('/produccion/cantones', {session: loginAs('produccion.encargado')})
        const table = await screen.findByRole('table', {name: 'Cantones'})
        expect(await findRow(table, 'C-01')).toHaveTextContent('VIA 1')
        expect(screen.queryByRole('button', {name: 'Nuevo cantón'})).not.toBeInTheDocument()
        expect(screen.queryByRole('button', {name: 'Modificar C-01'})).not.toBeInTheDocument()
        unmount()

        renderRoute('/produccion/cantones', {session: loginAs('produccion.responsable')})
        await user.click(await screen.findByRole('button', {name: 'Nuevo cantón'}))
        const dialog = await screen.findByRole('dialog', {name: 'Nuevo cantón'})
        await user.type(within(dialog).getByRole('textbox', {name: 'Código'}), 'C-03')
        await user.click(within(dialog).getByRole('combobox', {name: 'Vía'}))
        await user.click(await screen.findByRole('option', {name: /VIA 1/}))
        await user.type(within(dialog).getByRole('textbox', {name: 'KP inicial'}), '3400')
        await user.type(within(dialog).getByRole('textbox', {name: 'KP final'}), '3000')
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))
        expect(await within(dialog).findByText('No puede ser anterior al kp inicial')).toBeInTheDocument()
        expect(writes(calls)).toHaveLength(0)
        await user.clear(within(dialog).getByRole('textbox', {name: 'KP final'}))
        await user.type(within(dialog).getByRole('textbox', {name: 'KP final'}), '4600.5')
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))
        await waitFor(() => expect(writes(calls)).toHaveLength(1))
        expect(writes(calls)[0].body).toEqual({trackId: 7, code: 'C-03', startKp: 3400, endKp: 4600.5})

        await user.click(screen.getByRole('button', {name: 'Proponer desde los anclajes'}))
        const proposals = await screen.findByRole('dialog', {name: 'Proponer cantones desde los anclajes'})
        await user.click(within(proposals).getByRole('combobox', {name: 'Vía'}))
        await user.click(await screen.findByRole('option', {name: /VIA 1/}))
        const proposed = await within(proposals).findByRole('table', {name: 'Cantones propuestos'})
        await waitFor(() => expect(rowOf(proposed, 'C-01')).toHaveTextContent('Ya existe'))
        // El que el diseño no admite tal cual se propone igual, marcado para revisar.
        expect(rowOf(proposed, 'C-03')).toHaveTextContent('Revisar')
        expect(rowOf(proposed, 'C-02')).not.toHaveTextContent('Revisar')
        expect(within(proposals).queryByRole('button', {name: 'Dar de alta C-01'})).not.toBeInTheDocument()
        await user.click(within(proposals).getByRole('button', {name: 'Dar de alta C-02'}))
        await waitFor(() => expect(writes(calls)).toHaveLength(2))
        expect(writes(calls)[1].body).toEqual({code: 'C-02', trackId: 7, startKp: 2200.5, endKp: 3400, lengthM: 1199.5})
    })

    it('la propuesta de una vía de metro dice el sistema de cada cantón, y lo que va con poste es flexible o tranviaria', async () => {
        const calls = useProduction({respond: {proposals: (call) => {
            const asked = call.url.searchParams.get('system') ?? 'FLEXIBLE'
            return HttpResponse.json([
                {code: 'C-01', trackId: 7, startKp: 0, endKp: 200, lengthM: 200, startProfile: 'R-1', endProfile: 'R-2', exists: false, system: 'RIGID'},
                {code: 'C-02', trackId: 7, startKp: 210, endKp: 800, lengthM: 590, startProfile: 'P-1', endProfile: 'P-2', exists: false, system: asked},
            ])
        }}})
        const {user} = renderRoute('/produccion/cantones', {session: loginAs('produccion.responsable')})

        await user.click(await screen.findByRole('button', {name: 'Proponer desde los anclajes'}))
        const proposals = await screen.findByRole('dialog', {name: 'Proponer cantones desde los anclajes'})
        await user.click(within(proposals).getByRole('combobox', {name: 'Vía'}))
        await user.click(await screen.findByRole('option', {name: /VIA 1/}))
        const proposed = await within(proposals).findByRole('table', {name: 'Cantones propuestos'})
        await waitFor(() => expect(rowOf(proposed, 'C-01')).toHaveTextContent('Catenaria rígida'))
        expect(rowOf(proposed, 'C-02')).toHaveTextContent('Catenaria flexible')
        const asked = () => calls.filter((call) => call.url.pathname.endsWith('/wire-runs/proposals')).map((call) => call.url.search)
        expect(asked()).toEqual(['?trackId=7'])

        // Sin código de anclaje se propone la catenaria: solo flexible o tranviaria, y la de siempre no viaja.
        const system = within(proposals).getByRole('combobox', {name: 'Sistema'})
        expect(system).toHaveValue('Catenaria flexible')
        await user.click(system)
        const offered = await screen.findAllByRole('option')
        expect(offered.map((option) => option.textContent)).toEqual(['Catenaria flexible', 'Catenaria tranviaria'])
        await user.click(screen.getByRole('option', {name: 'Catenaria tranviaria'}))
        await waitFor(() => expect(rowOf(proposed, 'C-02')).toHaveTextContent('Catenaria tranviaria'))
        expect(rowOf(proposed, 'C-01')).toHaveTextContent('Catenaria rígida')
        expect(asked().at(-1)).toBe('?trackId=7&system=TRAMWAY')

        // Cada uno se da de alta con su sistema.
        await user.click(within(proposals).getByRole('button', {name: 'Dar de alta C-01'}))
        await waitFor(() => expect(writes(calls)).toHaveLength(1))
        await user.click(within(proposals).getByRole('button', {name: 'Dar de alta C-02'}))
        await waitFor(() => expect(writes(calls)).toHaveLength(2))
        expect(writes(calls).map((call) => call.body)).toEqual([
            {code: 'C-01', trackId: 7, startKp: 0, endKp: 200, lengthM: 200, system: 'RIGID'},
            {code: 'C-02', trackId: 7, startKp: 210, endKp: 800, lengthM: 590, system: 'TRAMWAY'},
        ])

        // Con un código de anclaje se ofrecen todos: un tramo de feeder entre sus anclajes.
        await user.type(within(proposals).getByRole('textbox', {name: 'Código de anclaje'}), 'AnFW')
        await user.click(within(proposals).getByRole('combobox', {name: 'Sistema'}))
        await user.click(await screen.findByRole('option', {name: 'Feeder'}))
        await waitFor(() => expect(asked().at(-1)).toBe('?trackId=7&anchorageCode=AnFW&system=FEEDER'))
    })

    it('un objetivo es de un paquete: se elige, se pone con su versión y el fin no es anterior al inicio', async () => {
        const calls = useProduction()
        const {user} = renderRoute('/produccion/planificacion', {session: loginAs('produccion.responsable')})

        expect(await screen.findByText('Los objetivos son de un paquete de ejecución: elige uno.')).toBeInTheDocument()
        await user.click(screen.getByRole('combobox', {name: 'Paquete de ejecución'}))
        await user.click(await screen.findByRole('option', {name: 'EP 4'}))
        const table = await screen.findByRole('table', {name: 'Planificación'})
        await waitFor(() => expect(rowOf(table, 'Hormigonado de macizo')).toHaveTextContent('01/11/2026'))
        expect(rowOf(table, 'Tendido de sustentador')).toHaveTextContent('Sin objetivo')

        await user.click(screen.getByRole('button', {name: 'Cambiar el objetivo de Hormigonado de macizo'}))
        const dialog = await screen.findByRole('dialog', {name: 'Objetivo de Hormigonado de macizo'})
        const end = within(dialog).getByRole('textbox', {name: 'Fin previsto'})
        await user.clear(end)
        await user.type(end, '15/10/2026')
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))
        expect(await within(dialog).findByText('El fin no puede ser anterior al inicio')).toBeInTheDocument()
        expect(writes(calls)).toHaveLength(0)
        await user.clear(end)
        await user.type(end, '15/01/2027')
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))
        await waitFor(() => expect(writes(calls)).toHaveLength(1))
        expect([writes(calls)[0].url.pathname, writes(calls)[0].body]).toEqual(
            [`${BASE}/targets/4/FOUNDATION_CONCRETE`, {plannedStart: '2026-11-01', plannedEnd: '2027-01-15', version: 2}])
    })

    it('una actividad cambia su nombre, su orden, su peso y si está activa, con la versión leída y solo con supervise y write', async () => {
        const calls = useProduction()
        const {user, unmount} = renderRoute('/produccion/actividades', {session: loginAs('produccion.encargado')})
        const table = await screen.findByRole('table', {name: 'Actividades de obra'})
        expect(await findRow(table, 'Hormigonado de macizo')).toHaveTextContent('Con cimentación')
        // Cada actividad dice su fase; una que esta aplicación no conoce, «Desconocido».
        expect(within(table).getByRole('columnheader', {name: 'Fase'})).toBeInTheDocument()
        expect(within(rowOf(table, 'Hormigonado de macizo')).getByText('Cimentación')).toBeInTheDocument()
        expect(within(rowOf(table, 'Tendido de sustentador')).getByText('Desconocido')).toBeInTheDocument()
        expect(screen.queryByRole('button', {name: 'Modificar Hormigonado de macizo'})).not.toBeInTheDocument()
        unmount()

        renderRoute('/produccion/actividades', {session: loginAs('produccion.responsable')})
        await user.click(await screen.findByRole('button', {name: 'Modificar Hormigonado de macizo'}))
        const dialog = await screen.findByRole('dialog', {name: 'Modificar Hormigonado de macizo'})
        const weight = within(dialog).getByRole('textbox', {name: 'Peso'})
        await user.clear(weight)
        await user.type(weight, '6.5')
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))
        await waitFor(() => expect(writes(calls)).toHaveLength(1))
        expect([writes(calls)[0].url.pathname, writes(calls)[0].contentType, writes(calls)[0].body]).toEqual(
            [`${BASE}/activities/FOUNDATION_CONCRETE`, MERGE_PATCH, {weight: 6.5, version: 1}])
    })
})
