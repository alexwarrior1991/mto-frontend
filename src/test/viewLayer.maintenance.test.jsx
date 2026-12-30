import {act, fireEvent, screen, waitFor, within} from '@testing-library/react'
import {http, HttpResponse} from 'msw'
import {afterEach, describe, expect, it, vi} from 'vitest'
import {endOfDayInstant, startOfDayInstant, toLocalDateParam} from '../api/dates.js'
import {ASSET_TYPE} from '../api/maintenance/enums.js'
import {FOLLOW_INTERVAL_MS, GENERATION_PREFER} from '../api/maintenance/operations.js'
import {buildMenu} from '../app/navigation.js'
import {P} from '../auth/permissions.js'
import {maintenanceGeoOptions} from '../features/infrastructure/geoMap/geoMapMaintenance.js'
import {buildGeoMapModel} from '../features/infrastructure/geoMap/geoMapModel.js'
import {ASSET_KINDS, readAssetSelection} from '../features/maintenance/assetSelection.js'
import {countAxis, daysText, decimalText, donutArcs, percentText} from '../features/maintenance/overview/overviewCharts.js'
import {SEVERITY_COLORS, STATE_COLORS} from '../features/maintenance/overview/overviewColors.js'
import {datesOf, readPeriod} from '../features/maintenance/overview/overviewPeriod.js'
import {kpOf, mapFilter, mapPath, readMapSelection} from '../features/maintenance/overview/overviewSelection.js'
import {pinsOf, poleAt, ribbonPercent, ribbonRuns, stretchAround, stretchSchematic} from '../features/maintenance/overview/trackStretch.js'
import {formatDateTime} from '../ui/format.js'
import {dashboard, maintenanceMap, OPEN_DEFECT, REPAIR_ORDER, schematic, SECTION_DEFECT, tracksMap} from './fixtures/maintenanceOverview.js'
import {renderRoute} from './render.jsx'
import {server} from './server.js'
import {loginAs, sessionWith} from './session.js'

/**
 * Las pantallas de mantenimiento (mantenimiento/*) con los casos de mantenimiento de ViewLayerTest del
 * backoffice, contra un mto-maintenance simulado que filtra, ordena y pagina como el de verdad, y con
 * los nombres de mto-configuration y mto-stock pedidos solo con su permiso de lectura.
 */

const BASE = '/api/maintenance'
const CONFIGURATION = '/api/configuration'
const STOCK = '/api/stock'

const ASSET_SYNCED = '3c3c3c3c-0000-4000-8000-000000000001'
const ASSET_OWN = '3c3c3c3c-0000-4000-8000-000000000002'
const ASSET_OWN_OFF = '3c3c3c3c-0000-4000-8000-000000000003'
const ASSET_OFF_HERE = '3c3c3c3c-0000-4000-8000-000000000004'
const ASSET_OFF_AT_SOURCE = '3c3c3c3c-0000-4000-8000-000000000005'
const ASSET_OFF_BOTH = '3c3c3c3c-0000-4000-8000-000000000006'
const TEAM1 = '3c3c3c3c-0000-4000-8000-000000000011'
const ORDER1 = '3c3c3c3c-0000-4000-8000-000000000012'

const MERGE_PATCH = 'application/merge-patch+json'

/** Un perfil de mto-configuration: activo solo si el origen lo tiene activo y aquí nadie lo desactivó. */
function syncedProfile({id = ASSET_SYNCED, code = 'PRF-0001', enabledAtSource = true, disabledLocally = false} = {}) {
    return {
        id, code, name: '12-2.27', type: 'PROFILE', description: null, executionPackageId: 3, trackId: 12, stationId: 4,
        startKp: 12.27, endKp: 12.27, profileSourceId: '501', sectioning: 'S-3', trackKind: null, connectedTrackId: null,
        installationType: null, switches: [], sourceService: 'mto-configuration', sourceEntityId: '501',
        enabled: enabledAtSource && !disabledLocally, enabledAtSource, disabledLocally, preventiveIntervalDays: 180,
        lastPreventiveCompletedAt: null, nextPreventiveDueAt: '2026-10-01T00:00:00Z', audit: null, version: 7,
    }
}

function ownSection(id, code, enabled) {
    return {
        id, code, name: `Tramo ${code}`, type: 'TRACK_SECTION', description: 'Tramo propio', executionPackageId: 3, trackId: 12,
        stationId: null, startKp: 12.1, endKp: 13.45, profileSourceId: null, sectioning: null, trackKind: 'MAIN', connectedTrackId: null,
        installationType: null, switches: [], sourceService: null, sourceEntityId: null, enabled, enabledAtSource: null,
        disabledLocally: !enabled, preventiveIntervalDays: null, lastPreventiveCompletedAt: null, nextPreventiveDueAt: null, audit: null,
        version: 1,
    }
}

const TEAM_SUMMARY = Object.freeze({id: TEAM1, code: 'EQ-01', name: 'Brigada norte', baseName: 'Base Norte'})

/** Una orden como la del backoffice: un preventivo sobre un tramo propio de la vía 12, con su equipo. */
function order(extra = {}) {
    return {
        id: ORDER1, code: 'MO-000001', title: 'Revisión tramo 12', description: null, type: 'PREVENTIVE', status: 'PLANNED', priority: 'HIGH',
        asset: {id: ASSET_OWN, code: 'TS-0001', name: 'Tramo 12', type: 'TRACK_SECTION', trackId: 12, startKp: 12.1, endKp: 13.45,
            sectioning: null, enabled: true},
        executionPackageId: 3, trackId: 12, stationId: null, startKp: 12.1, endKp: 13.45, plannedDate: '2026-09-14', actualStartDate: null,
        actualEndDate: null, team: TEAM_SUMMARY, assignedUser: 'mantenimiento.tecnico', closingNotes: null, cancellationReason: null,
        originInspectionId: null, originDefectId: null, stockProjectId: null, taskCount: 10, completedTaskCount: 3, estimatedMinutes: 450,
        estimatedShifts: 2, audit: null, version: 3, ...extra,
    }
}

function revision(number, operation, author, source, entity) {
    return {
        revision: {revision: number, revisionAt: `2026-09-0${number}T10:00:00Z`, operation, author, source, correlationId: `corr-${number}`},
        entity,
    }
}

/** El JSON de error de mto-maintenance, el mismo que el de mto-stock: no es problem+json. */
function maintenanceError(status, errorCode, message, validationErrors = []) {
    return HttpResponse.json({
        timestamp: '2026-09-21T10:00:00Z', status, error: 'ERROR', message, path: '/api/v1/maintenance', method: 'POST', errorCode,
        correlationId: `corr-${errorCode}`, validationErrors,
    }, {status})
}

function pageOf(rows, url) {
    const number = Number(url.searchParams.get('page') ?? 0)
    const size = Number(url.searchParams.get('size') ?? 20)
    return {
        content: rows.slice(number * size, number * size + size),
        page: {number, size, totalElements: rows.length, totalPages: Math.ceil(rows.length / size), first: number === 0,
            last: (number + 1) * size >= rows.length},
    }
}

/** Ordena como Spring: por cada sort que llega, en su orden, hasta que uno distinga. */
function sorted(rows, url) {
    const orders = url.searchParams.getAll('sort').map((sort) => sort.split(','))
    return [...rows].sort((a, b) => {
        for (const [field, direction] of orders) {
            const left = a[field]
            const right = b[field]
            const compared = typeof left === 'string' ? left.localeCompare(right) : Number(left ?? 0) - Number(right ?? 0)
            if (compared !== 0) {
                return direction === 'desc' ? -compared : compared
            }
        }
        return 0
    })
}

const has = (url, name) => url.searchParams.has(name)
const param = (url, name) => url.searchParams.get(name)

/** Las vías, estaciones y paquetes de mto-configuration, como los pide useReferenceCatalog. */
function serveConfiguration(requests) {
    const lists = {
        'execution-packages': [{id: 3, name: 'PAQ NORTE'}, {id: 5, name: 'PAQ SUR'}],
        tracks: [{id: 12, name: 'VIA 1', executionPackageId: 3}, {id: 14, name: 'VIA 2', executionPackageId: 3},
            {id: 20, name: 'VIA 9', executionPackageId: 5}],
        stations: [{id: 4, name: 'Sants', executionPackageId: 3}],
    }
    for (const [path, rows] of Object.entries(lists)) {
        server.use(http.post(`${CONFIGURATION}/${path}/filter`, ({request}) => {
            const url = new URL(request.url)
            requests.push(url)
            return HttpResponse.json(pageOf(rows, url))
        }))
    }
}

/**
 * Los catálogos de mto-stock que nombran lo que mantenimiento solo guarda como id: la búsqueda de un
 * desplegable (por código o nombre, y por activo) y la lectura de una entrada.
 */
function serveStock(requests, {materials = [], warehouses = [], projects = []} = {}) {
    for (const [catalogue, rows] of Object.entries({materials, warehouses, projects})) {
        server.use(
            http.get(`${STOCK}/${catalogue}`, ({request}) => {
                const url = new URL(request.url)
                requests.push(url)
                const search = (param(url, 'search') ?? '').toLowerCase()
                const found = rows.filter((row) => (!has(url, 'active') || String(row.active) === param(url, 'active'))
                    && (!search || `${row.code} ${row.name}`.toLowerCase().includes(search)))
                return HttpResponse.json(pageOf(found, url))
            }),
            http.get(`${STOCK}/${catalogue}/:id`, ({request, params}) => {
                requests.push(new URL(request.url))
                const found = rows.find((row) => row.id === params.id)
                return found ? HttpResponse.json(found) : HttpResponse.json({status: 404, error: 'Not Found', message: `${params.id} was not found`},
                    {status: 404})
            }),
        )
    }
}

/**
 * mto-maintenance en el gateway simulado: los activos filtran por lo que reciben, ordenan por los sort
 * que llegan y paginan; los catálogos llegan enteros. Sin revisiones, el historial es un 404. Las
 * líneas de material de una orden son una lista o, si cambian entre lecturas, una función del número
 * de lectura. Apunta cada lectura, también las de mto-configuration y mto-stock.
 */
function serveMaintenance({
    assets = [], teams = [], taskTypes = [], templates = [], assetOrders = {}, revisions = {}, orders = [], tasks = {}, history = {},
    materials = {}, stock = {}, shifts = [], shiftTasks = {}, shiftProfiles = {}, shiftReports = {}, inspections = [], defects = [],
    defectHistory = {}, reports = {},
} = {}) {
    const requests = []
    const log = (request) => {
        const url = new URL(request.url)
        requests.push(url)
        return url
    }
    serveConfiguration(requests)
    serveStock(requests, stock)
    const materialReads = {}
    server.use(
        http.get(`${BASE}/assets`, ({request}) => {
            const url = log(request)
            const name = (param(url, 'name') ?? '').toLowerCase()
            const rows = assets.filter((row) => (!has(url, 'type') || row.type === param(url, 'type'))
                && (!has(url, 'trackId') || String(row.trackId) === param(url, 'trackId'))
                && (!has(url, 'executionPackageId') || String(row.executionPackageId) === param(url, 'executionPackageId'))
                && (!has(url, 'enabled') || String(row.enabled) === param(url, 'enabled'))
                && (!name || row.name.toLowerCase().includes(name)))
            return HttpResponse.json(pageOf(sorted(rows, url), url))
        }),
        http.get(`${BASE}/assets/:id/orders`, ({request, params}) => {
            const url = log(request)
            return HttpResponse.json(pageOf(sorted(assetOrders[params.id] ?? [], url), url))
        }),
        http.get(`${BASE}/teams`, ({request}) => {
            log(request)
            return HttpResponse.json(teams)
        }),
        http.get(`${BASE}/task-types`, ({request}) => {
            const url = log(request)
            return HttpResponse.json(taskTypes.filter((type) => !has(url, 'functionalGroup') || type.functionalGroup === param(url, 'functionalGroup')))
        }),
        http.get(`${BASE}/inspection-templates`, ({request}) => {
            log(request)
            return HttpResponse.json(templates)
        }),
        http.get(`${BASE}/orders`, ({request}) => {
            const url = log(request)
            const code = (param(url, 'code') ?? '').toLowerCase()
            const rows = orders.filter((row) => ['status', 'type', 'priority', 'trackId', 'executionPackageId']
                .every((name) => !has(url, name) || String(row[name]) === param(url, name))
                && (!has(url, 'teamId') || row.team?.id === param(url, 'teamId'))
                && (!has(url, 'assignedUser') || row.assignedUser?.toLowerCase() === param(url, 'assignedUser').toLowerCase())
                && (!code || row.code.toLowerCase().includes(code))
                && (!has(url, 'plannedFrom') || row.plannedDate >= param(url, 'plannedFrom'))
                && (!has(url, 'plannedTo') || row.plannedDate <= param(url, 'plannedTo')))
            return HttpResponse.json(pageOf(sorted(rows, url), url))
        }),
        http.get(`${BASE}/orders/:id`, ({request, params}) => {
            log(request)
            const found = orders.find((row) => row.id === params.id)
            return found ? HttpResponse.json(found) : maintenanceError(404, 'ORD-404', `Maintenance order with id ${params.id} was not found`)
        }),
        http.get(`${BASE}/orders/:id/tasks`, ({request, params}) => {
            log(request)
            return HttpResponse.json(tasks[params.id] ?? [])
        }),
        http.get(`${BASE}/orders/:id/history`, ({request, params}) => {
            log(request)
            return HttpResponse.json(history[params.id] ?? [])
        }),
        http.get(`${BASE}/orders/:id/materials`, ({request, params}) => {
            log(request)
            materialReads[params.id] = (materialReads[params.id] ?? 0) + 1
            const lines = materials[params.id] ?? []
            return HttpResponse.json(typeof lines === 'function' ? lines(materialReads[params.id]) : lines)
        }),
        http.get(`${BASE}/shifts`, ({request}) => {
            const url = log(request)
            const rows = shifts.filter((row) => ['status', 'possessionType', 'executionPackageId']
                .every((name) => !has(url, name) || String(row[name]) === param(url, name))
                && (!has(url, 'teamId') || row.team?.id === param(url, 'teamId'))
                // trackId repetido, como el servicio: los turnos que recorren alguna de esas vías.
                && (!has(url, 'trackId') || url.searchParams.getAll('trackId').some((track) => row.trackIds.map(String).includes(track)))
                && (!has(url, 'dateFrom') || row.shiftDate >= param(url, 'dateFrom'))
                && (!has(url, 'dateTo') || row.shiftDate <= param(url, 'dateTo')))
            return HttpResponse.json(pageOf(sorted(rows, url), url))
        }),
        http.get(`${BASE}/shifts/:id`, ({request, params}) => {
            log(request)
            const found = shifts.find((row) => row.id === params.id)
            return found ? HttpResponse.json(found) : maintenanceError(404, 'SHF-404', `Maintenance shift with id ${params.id} was not found`)
        }),
        http.get(`${BASE}/shifts/:id/tasks`, ({request, params}) => {
            log(request)
            return HttpResponse.json(shiftTasks[params.id] ?? [])
        }),
        http.get(`${BASE}/shifts/:id/profiles`, ({request, params}) => {
            const url = log(request)
            const profiles = shiftProfiles[params.id] ?? []
            return HttpResponse.json(typeof profiles === 'function' ? profiles(param(url, 'status')) : profiles)
        }),
        http.get(`${BASE}/shifts/:id/report`, ({request, params}) => {
            const url = log(request)
            if (has(url, 'format')) {
                return new HttpResponse(new Uint8Array([80, 75, 3, 4]), {headers: {
                    'content-type': 'application/octet-stream',
                    'content-disposition': `attachment; filename="shift-report-2026-10-05-SH-000001.${param(url, 'format')}"`,
                }})
            }
            return HttpResponse.json(shiftReports[params.id])
        }),
        http.get(`${BASE}/reports/:report`, ({request, params}) => {
            const url = log(request)
            if (has(url, 'format')) {
                const name = params.report === 'monthly' ? `monthly-report-${param(url, 'month')}` : 'progress-report'
                return new HttpResponse(new Uint8Array([37, 80, 68, 70]), {headers: {
                    'content-type': 'application/octet-stream',
                    'content-disposition': `attachment; filename="${name}.${param(url, 'format')}"`,
                }})
            }
            return reports[params.report](url)
        }),
        http.get(`${BASE}/inspections`, ({request}) => {
            const url = log(request)
            const rows = inspections.filter((row) => ['result', 'trackId', 'executionPackageId', 'originOrderId']
                .every((name) => !has(url, name) || String(row[name]) === param(url, name))
                && (!has(url, 'assetType') || row.asset?.type === param(url, 'assetType'))
                && (!has(url, 'inspector') || row.inspector === param(url, 'inspector'))
                && (!has(url, 'inspectionFrom') || row.inspectionDate >= param(url, 'inspectionFrom'))
                && (!has(url, 'inspectionTo') || row.inspectionDate <= param(url, 'inspectionTo')))
            return HttpResponse.json(pageOf(sorted(rows, url), url))
        }),
        http.get(`${BASE}/inspections/:id`, ({request, params}) => {
            log(request)
            const found = inspections.find((row) => row.id === params.id)
            return found ? HttpResponse.json(found) : maintenanceError(404, 'INS-404', `Maintenance inspection with id ${params.id} was not found`)
        }),
        http.get(`${BASE}/defects`, ({request}) => {
            const url = log(request)
            const rows = defects.filter((row) => ['severity', 'status', 'orderId', 'trackId', 'executionPackageId']
                .every((name) => !has(url, name) || String(row[name]) === param(url, name))
                && (!has(url, 'detectedFrom') || new Date(row.detectedAt) >= new Date(param(url, 'detectedFrom')))
                && (!has(url, 'detectedTo') || new Date(row.detectedAt) <= new Date(param(url, 'detectedTo'))))
            return HttpResponse.json(pageOf(sorted(rows, url), url))
        }),
        http.get(`${BASE}/defects/:id`, ({request, params}) => {
            log(request)
            const found = defects.find((row) => row.id === params.id)
            return found ? HttpResponse.json(found) : maintenanceError(404, 'DEF-404', `Catenary defect with id ${params.id} was not found`)
        }),
        http.get(`${BASE}/defects/:id/history`, ({request, params}) => {
            log(request)
            return HttpResponse.json(defectHistory[params.id] ?? [])
        }),
        http.get(`${BASE}/:resource/:id/revisions`, ({request, params}) => {
            const url = log(request)
            const rows = revisions[params.id]
            return rows ? HttpResponse.json(pageOf(rows, url)) : maintenanceError(404, 'AST-404', `CatenaryAsset with id ${params.id} was not found`)
        }),
    )
    return requests
}

/** Las lecturas de una ruta, en su orden. */
function readsOf(requests, path) {
    return requests.filter((url) => url.pathname === path)
}

/** Recoge las escrituras de una ruta (cuerpo y tipo de contenido) y contesta con respond(cuerpo, número de llamada). */
function recordWrites(method, path, respond) {
    const writes = []
    server.use(http[method](path, async ({request}) => {
        const text = await request.text()
        const body = text ? JSON.parse(text) : null
        writes.push({body, contentType: request.headers.get('content-type')})
        return respond(body, writes.length)
    }))
    return writes
}

function table(name) {
    return screen.getByRole('table', {name})
}

/** Las filas con datos de una tabla, cada una como el texto de sus celdas. */
function dataRows(name) {
    return within(table(name)).getAllByRole('row').slice(1)
        .map((row) => within(row).queryAllByRole('cell'))
        .filter((cells) => cells.length > 1)
}

function textsOf(cells) {
    return cells.map((cell) => cell.textContent)
}

function firstColumn(name) {
    return dataRows(name).map((cells) => cells[0].textContent)
}

function rowOf(name, text) {
    return within(table(name)).getAllByRole('row')
        .find((row) => within(row).queryAllByRole('cell').some((cell) => cell.textContent === text))
}

/** Las filas con datos de una tabla, como elementos: para sus acciones, cuando varias se llaman igual. */
function rowElements(name) {
    return within(table(name)).getAllByRole('row').slice(1).filter((row) => within(row).queryAllByRole('cell').length > 1)
}

/** Los nombres de las acciones de una fila, en su orden. */
function actionsOf(row) {
    return within(row).queryAllByRole('button').map((button) => button.getAttribute('aria-label'))
}

async function open(path, session, tableName, expected) {
    const view = renderRoute(path, {session})
    await waitFor(() => expect(firstColumn(tableName)).toHaveLength(expected))
    return view
}

async function choose(user, container, label, option) {
    await user.click(within(container).getByRole('combobox', {name: label}))
    await user.click(await screen.findByRole('option', {name: option}))
}

async function typeInto(user, container, label, text) {
    const field = within(container).getByRole('textbox', {name: label})
    await user.clear(field)
    if (text) {
        await user.type(field, text)
    }
    return field
}

describe('el menú y las rutas', () => {
    it('«Mantenimiento» tiene las órdenes como nodo, y el perfil lee también infraestructura, catálogos, trabajos y almacén', () => {
        const menu = buildMenu(loginAs('mantenimiento.lector'))
        const maintenance = menu.find((item) => item.key === 'mantenimiento')
        expect(maintenance.children.map((child) => [child.label, child.path])).toEqual([
            ['Órdenes', '/mantenimiento'], ['Panel', '/mantenimiento/panel'], ['Mapa', '/mantenimiento/mapa'], ['Activos', '/mantenimiento/activos'],
            ['Turnos', '/mantenimiento/turnos'], ['Inspecciones', '/mantenimiento/inspecciones'], ['Defectos', '/mantenimiento/defectos'],
            ['Informes', '/mantenimiento/informes'],
            ['Equipos', '/mantenimiento/equipos'], ['Tipos de tarea', '/mantenimiento/tipos-de-tarea'],
            ['Plantillas de inspección', '/mantenimiento/plantillas']])
        const keys = menu.map((item) => item.key ?? item.path)
        expect(keys).toEqual(expect.arrayContaining(['infraestructura', 'almacen', '/trabajos']))
        expect(keys).not.toContain('usuarios')
        expect(buildMenu(loginAs('almacen.responsable')).some((item) => item.key === 'mantenimiento')).toBe(false)
    })

    it('un rol de realm llamado como un permiso no abre mantenimiento ni pide nada al servicio', async () => {
        renderRoute('/mantenimiento/activos', {session: sessionWith([P.NOTIFICATION_INBOX], {realmRoles: ['maintenance-read']})})

        expect(await screen.findByText('No tienes permiso para abrir esta pantalla')).toBeInTheDocument()
        expect(screen.getByText('maintenance-read')).toBeInTheDocument()
    })
})

describe('los activos', () => {
    it('se filtran y ordenan en el servicio con el orden físico y su desempate, y quien solo lee no ve controles de escritura', async () => {
        const requests = serveMaintenance({assets: [syncedProfile()]})
        const {user} = await open('/mantenimiento/activos', loginAs('mantenimiento.lector'), 'Activos', 1)
        const lists = () => readsOf(requests, `${BASE}/assets`)

        await waitFor(() => expect(textsOf(dataRows('Activos')[0])).toEqual(['PRF-0001', '12-2.27', 'Perfil', 'VIA 1 (PAQ NORTE)', '12.27',
            'PAQ NORTE', 'S-3', '180 d', formatDateTime('2026-10-01T00:00:00Z'), 'Activo', 'mto-configuration', '']))
        expect(lists()[0].search).toBe('?page=0&size=50&sort=trackId%2Casc&sort=startKp%2Casc&sort=id%2Casc')
        expect(screen.getByText('1 activo')).toBeInTheDocument()

        await user.click(screen.getByRole('radio', {name: 'Perfiles'}))
        await choose(user, document.body, 'Paquete', 'PAQ NORTE')
        await choose(user, document.body, 'Vía', 'VIA 1 (PAQ NORTE)')
        await choose(user, document.body, 'Estado', 'Activos')
        await typeInto(user, document.body, 'Nombre', '12-2')
        await user.type(screen.getByRole('textbox', {name: 'Preventivo vence hasta'}), '31/10/2026')
        await user.tab()
        // El nombre viaja con retardo: la fecha puede llegar antes que él, así que se espera a la
        // petición que ya lleva los dos.
        await waitFor(() => {
            expect(param(lists().at(-1), 'preventiveDueBefore')).toBe(endOfDayInstant('2026-10-31'))
            expect(param(lists().at(-1), 'name')).toBe('12-2')
        })
        const last = lists().at(-1)
        expect([param(last, 'type'), param(last, 'executionPackageId'), param(last, 'trackId'), param(last, 'enabled'), param(last, 'name'),
            param(last, 'page')]).toEqual(['PROFILE', '3', '12', 'true', '12-2', '0'])
        expect(screen.getByText('1 perfil')).toBeInTheDocument()

        expect(screen.queryByRole('button', {name: 'Nuevo tramo'})).not.toBeInTheDocument()
        expect(actionsOf(rowOf('Activos', 'PRF-0001'))).toEqual(['Órdenes de PRF-0001 - 12-2.27', 'Historial de PRF-0001 - 12-2.27'])
    })

    it('se buscan por tipo, paquete y vía: la vía se pide después del paquete, solo las suyas, y todo viaja en la URL', async () => {
        const requests = serveMaintenance({assets: [syncedProfile(),
            {...syncedProfile({id: ASSET_OFF_HERE, code: 'SIN-0001'}), name: 'SI W31', type: 'SECTION_INSULATOR'}]})
        const {user, router} = await open('/mantenimiento/activos', loginAs('mantenimiento.lector'), 'Activos', 2)
        const last = () => readsOf(requests, `${BASE}/assets`).at(-1)
        const field = (name) => screen.getByRole('combobox', {name})
        const url = () => router.state.location.search

        expect(field('Vía')).toBeDisabled()
        expect(field('Vía')).toHaveAttribute('placeholder', 'Elige antes el paquete')
        expect(field('Estación')).toBeDisabled()
        expect(screen.queryByRole('button', {name: 'Quitar filtros'})).not.toBeInTheDocument()

        await user.click(screen.getByRole('radio', {name: 'Aisladores de sección'}))
        await screen.findByText('1 aislador')
        await choose(user, document.body, 'Paquete', 'PAQ NORTE')
        await user.click(field('Vía'))
        expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual(['VIA 1 (PAQ NORTE)', 'VIA 2 (PAQ NORTE)'])
        await user.click(screen.getByRole('option', {name: 'VIA 1 (PAQ NORTE)'}))
        await choose(user, document.body, 'Estación', 'Sants (PAQ NORTE)')
        expect(url()).toBe('?type=SECTION_INSULATOR&executionPackageId=3&trackId=12&stationId=4')
        await waitFor(() => expect([param(last(), 'type'), param(last(), 'executionPackageId'), param(last(), 'trackId'), param(last(), 'stationId')])
            .toEqual(['SECTION_INSULATOR', '3', '12', '4']))

        // Un perfil no es de una estación: el filtro se va y no viaja; el paquete y la vía se quedan.
        await user.click(screen.getByRole('radio', {name: 'Perfiles'}))
        expect(screen.queryByRole('combobox', {name: 'Estación'})).not.toBeInTheDocument()
        expect(url()).toBe('?type=PROFILE&executionPackageId=3&trackId=12')
        await waitFor(() => expect(has(last(), 'stationId')).toBe(false))

        // Otro paquete no tiene esa vía, y sin paquete no se ofrece ninguna.
        await choose(user, document.body, 'Paquete', 'PAQ SUR')
        expect(url()).toBe('?type=PROFILE&executionPackageId=5')
        await user.click(screen.getByRole('button', {name: 'Quitar filtros'}))
        expect(url()).toBe('')
        expect(screen.getByRole('radio', {name: 'Todos'})).toBeChecked()
        expect(field('Vía')).toBeDisabled()
        await screen.findByText('2 activos')
    })

    it('la URL dice qué activos se buscan, e ignora lo que no entiende', async () => {
        const requests = serveMaintenance({assets: [syncedProfile()]})
        await open('/mantenimiento/activos?type=PROFILE&executionPackageId=3&trackId=12&stationId=4', loginAs('mantenimiento.lector'), 'Activos', 1)

        expect(screen.getByRole('radio', {name: 'Perfiles'})).toBeChecked()
        await waitFor(() => expect(screen.getByRole('combobox', {name: 'Vía'})).toHaveValue('VIA 1 (PAQ NORTE)'))
        expect(screen.getByRole('combobox', {name: 'Paquete'})).toHaveValue('PAQ NORTE')
        expect(readsOf(requests, `${BASE}/assets`)[0].search)
            .toBe('?type=PROFILE&trackId=12&executionPackageId=3&page=0&size=50&sort=trackId%2Casc&sort=startKp%2Casc&sort=id%2Casc')

        expect(readAssetSelection(new URLSearchParams('type=TUNNEL&executionPackageId=x&trackId=-1&stationId=04')))
            .toEqual({type: null, packageId: null, trackId: null, stationId: '4'})
        // Un tipo de activo nuevo se ofrece también aquí.
        expect(ASSET_KINDS.map((kind) => kind.type).filter(Boolean).sort()).toEqual(ASSET_TYPE.selectable().map((option) => option.value).sort())
    })

    it('sin config-read las vías se pintan #id, no se llama a configuración y no se ofrece el alta de un tramo', async () => {
        const requests = serveMaintenance({assets: [syncedProfile()]})
        await open('/mantenimiento/activos', sessionWith([P.MAINTENANCE_READ, P.MAINTENANCE_WRITE]), 'Activos', 1)

        expect(textsOf(dataRows('Activos')[0]).slice(3, 6)).toEqual(['#12', '12.27', '#3'])
        expect(requests.some((url) => url.pathname.startsWith(CONFIGURATION))).toBe(false)
        expect(screen.queryByRole('button', {name: 'Nuevo tramo'})).not.toBeInTheDocument()
        expect(actionsOf(rowOf('Activos', 'PRF-0001'))).toContain('Modificar PRF-0001 - 12-2.27')
    })

    it('un tramo se da de alta con su vía; un rango al revés no llama, y un código repetido deja el diálogo abierto', async () => {
        serveMaintenance()
        const writes = recordWrites('post', `${BASE}/assets`, (body, call) => (call === 1
            ? maintenanceError(409, 'AST-409', "Catenary asset code 'TS-0002' is already in use")
            : HttpResponse.json(ownSection(ASSET_OWN, 'TS-0002', true), {status: 201})))
        const {user} = await open('/mantenimiento/activos', loginAs('mantenimiento.tecnico'), 'Activos', 0)

        await user.click(await screen.findByRole('button', {name: 'Nuevo tramo'}))
        const dialog = await screen.findByRole('dialog', {name: 'Nuevo tramo de vía'})
        await typeInto(user, dialog, 'Código', 'TS-0002')
        await typeInto(user, dialog, 'Nombre', 'Tramo 13')
        await choose(user, dialog, 'Vía', 'VIA 1 (PAQ NORTE)')
        await typeInto(user, dialog, 'Kp inicial', '13.45')
        await typeInto(user, dialog, 'Kp final', '13.00')
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))
        expect(await within(dialog).findByText('El kp final tiene que ser mayor que el inicial')).toBeInTheDocument()
        expect(writes).toHaveLength(0)

        await typeInto(user, dialog, 'Kp final', '14.2')
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))
        expect(await screen.findByText('Ya existe otro con ese código.')).toBeInTheDocument()
        expect(screen.getByRole('dialog', {name: 'Nuevo tramo de vía'})).toBeInTheDocument()

        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))
        await waitFor(() => expect(screen.queryByRole('dialog', {name: 'Nuevo tramo de vía'})).not.toBeInTheDocument())
        expect(writes.map((write) => write.body)).toEqual([
            {code: 'TS-0002', name: 'Tramo 13', trackId: 12, startKp: 13.45, endKp: 14.2, trackKind: 'MAIN'},
            {code: 'TS-0002', name: 'Tramo 13', trackId: 12, startKp: 13.45, endKp: 14.2, trackKind: 'MAIN'}])
        expect(await screen.findByText('Guardado TS-0002 - Tramo TS-0002')).toBeInTheDocument()
    })

    it('un intervalo de cero días es un error, sin convertirse en uno; un kp se escribe también como +12.5 o 13.', async () => {
        serveMaintenance()
        const writes = recordWrites('post', `${BASE}/assets`, () => HttpResponse.json(ownSection(ASSET_OWN, 'TS-0002', true), {status: 201}))
        const {user} = await open('/mantenimiento/activos', loginAs('mantenimiento.tecnico'), 'Activos', 0)

        await user.click(await screen.findByRole('button', {name: 'Nuevo tramo'}))
        const dialog = await screen.findByRole('dialog', {name: 'Nuevo tramo de vía'})
        await typeInto(user, dialog, 'Código', 'TS-0002')
        await typeInto(user, dialog, 'Nombre', 'Tramo 13')
        await choose(user, dialog, 'Vía', 'VIA 1 (PAQ NORTE)')
        await typeInto(user, dialog, 'Kp inicial', '+12.5')
        await typeInto(user, dialog, 'Kp final', '13.')
        const interval = within(dialog).getByRole('textbox', {name: 'Intervalo preventivo (días)'})
        await user.type(interval, '0')
        await user.tab()
        expect(interval).toHaveValue('0')
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))
        expect(await within(dialog).findByText('Tiene que ser un entero mayor que cero')).toBeInTheDocument()
        expect(writes).toHaveLength(0)

        await user.clear(interval)
        await user.type(interval, '30')
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))
        await waitFor(() => expect(writes).toHaveLength(1))
        expect(writes[0].body).toMatchObject({startKp: 12.5, endKp: 13, preventiveIntervalDays: 30})
    })

    it('uno sincronizado solo cambia descripción e intervalo, y desactivarlo avisa de que sobrevive a los datos maestros', async () => {
        serveMaintenance({assets: [syncedProfile()]})
        const disables = recordWrites('delete', `${BASE}/assets/${ASSET_SYNCED}`, () => new HttpResponse(null, {status: 204}))
        const patches = recordWrites('patch', `${BASE}/assets/${ASSET_SYNCED}`, () => HttpResponse.json(syncedProfile()))
        const {user} = await open('/mantenimiento/activos', loginAs('mantenimiento.responsable'), 'Activos', 1)

        await user.click(within(rowOf('Activos', 'PRF-0001')).getByRole('button', {name: 'Desactivar PRF-0001 - 12-2.27'}))
        const confirm = await screen.findByRole('dialog', {name: 'Desactivar PRF-0001 - 12-2.27'})
        expect(confirm).toHaveTextContent('Sigue desactivado aunque mto-configuration lo mande activo.')
        await user.click(within(confirm).getByRole('button', {name: 'Desactivar'}))
        await waitFor(() => expect(disables).toHaveLength(1))
        expect(await screen.findByText('Desactivado PRF-0001 - 12-2.27')).toBeInTheDocument()

        await user.click(within(rowOf('Activos', 'PRF-0001')).getByRole('button', {name: 'Modificar PRF-0001 - 12-2.27'}))
        const dialog = await screen.findByRole('dialog', {name: 'Modificar PRF-0001 - 12-2.27'})
        expect(dialog).toHaveTextContent('Llega de mto-configuration (perfil PRF-0001 - 12-2.27)')
        expect(within(dialog).queryByRole('textbox', {name: 'Nombre'})).not.toBeInTheDocument()
        await user.clear(within(dialog).getByRole('textbox', {name: /Intervalo preventivo/}))
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))
        await waitFor(() => expect(patches).toHaveLength(1))
        expect(patches[0]).toEqual({body: {preventiveIntervalDays: null, version: 7}, contentType: MERGE_PATCH})
    })

    it('modificar sin cambiar nada cierra sin llamar', async () => {
        serveMaintenance({assets: [ownSection(ASSET_OWN, 'TS-0001', true)]})
        const patches = recordWrites('patch', `${BASE}/assets/${ASSET_OWN}`, () => HttpResponse.json(ownSection(ASSET_OWN, 'TS-0001', true)))
        const {user} = await open('/mantenimiento/activos', loginAs('mantenimiento.tecnico'), 'Activos', 1)

        await user.click(within(rowOf('Activos', 'TS-0001')).getByRole('button', {name: 'Modificar TS-0001 - Tramo TS-0001'}))
        const dialog = await screen.findByRole('dialog', {name: 'Modificar TS-0001 - Tramo TS-0001'})
        expect(within(dialog).getByRole('textbox', {name: 'Kp inicial'})).toHaveValue('12.1')
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))
        await waitFor(() => expect(screen.queryByRole('dialog', {name: 'Modificar TS-0001 - Tramo TS-0001'})).not.toBeInTheDocument())
        expect(patches).toHaveLength(0)
    })

    it('un tramo propio se desactiva con confirmación y se reactiva modificándolo con la versión leída', async () => {
        serveMaintenance({assets: [ownSection(ASSET_OWN, 'TS-0001', true), ownSection(ASSET_OWN_OFF, 'TS-0009', false)]})
        const disables = recordWrites('delete', `${BASE}/assets/${ASSET_OWN}`, () => new HttpResponse(null, {status: 204}))
        const enables = recordWrites('patch', `${BASE}/assets/${ASSET_OWN_OFF}`, () => HttpResponse.json(ownSection(ASSET_OWN_OFF, 'TS-0009', true)))
        const {user} = await open('/mantenimiento/activos', loginAs('mantenimiento.responsable'), 'Activos', 2)

        await user.click(within(rowOf('Activos', 'TS-0001')).getByRole('button', {name: 'Desactivar TS-0001 - Tramo TS-0001'}))
        expect(disables).toHaveLength(0)
        await user.click(within(await screen.findByRole('dialog', {name: 'Desactivar TS-0001 - Tramo TS-0001'})).getByRole('button', {name: 'Desactivar'}))
        expect(await screen.findByText('Desactivado TS-0001 - Tramo TS-0001')).toBeInTheDocument()
        expect(disables).toHaveLength(1)

        await user.click(within(rowOf('Activos', 'TS-0009')).getByRole('button', {name: 'Reactivar TS-0009 - Tramo TS-0009'}))
        expect(await screen.findByText('Reactivado TS-0009 - Tramo TS-0009')).toBeInTheDocument()
        expect(enables).toEqual([{body: {enabled: true, version: 1}, contentType: MERGE_PATCH}])
    })

    it('el estado dice quién desactivó un sincronizado, y solo se reactiva lo desactivado aquí', async () => {
        serveMaintenance({assets: [
            syncedProfile({id: ASSET_OFF_HERE, code: 'PRF-0013', enabledAtSource: true, disabledLocally: true}),
            syncedProfile({id: ASSET_OFF_AT_SOURCE, code: 'PRF-0014', enabledAtSource: false, disabledLocally: false}),
            syncedProfile({id: ASSET_OFF_BOTH, code: 'PRF-0015', enabledAtSource: false, disabledLocally: true}),
        ]})
        await open('/mantenimiento/activos', loginAs('mantenimiento.responsable'), 'Activos', 3)

        const stateActions = (code) => actionsOf(rowOf('Activos', code)).filter((label) => /^(Desactivar|Reactivar) /.test(label))
        expect(textsOf(dataRows('Activos')[0])).toContain('Desactivado aquí')
        expect(textsOf(dataRows('Activos')[1])).toContain('Desactivado en configuración')
        expect(textsOf(dataRows('Activos')[2])).toContain('Desactivado aquí y en configuración')
        expect(stateActions('PRF-0013')).toEqual(['Reactivar PRF-0013 - 12-2.27'])
        expect(stateActions('PRF-0014')).toEqual(['Desactivar PRF-0014 - 12-2.27'])
        expect(stateActions('PRF-0015')).toEqual([])
    })

    it('las órdenes de un activo, la más reciente primero, abren su ficha', async () => {
        const requests = serveMaintenance({assets: [ownSection(ASSET_OWN, 'TS-0001', true)], assetOrders: {[ASSET_OWN]: [order()]},
            orders: [order()]})
        const {user, router} = await open('/mantenimiento/activos', loginAs('mantenimiento.lector'), 'Activos', 1)

        await user.click(within(rowOf('Activos', 'TS-0001')).getByRole('button', {name: 'Órdenes de TS-0001 - Tramo TS-0001'}))
        await waitFor(() => expect(firstColumn('Órdenes de TS-0001 - Tramo TS-0001')).toEqual(['MO-000001']))
        expect(textsOf(dataRows('Órdenes de TS-0001 - Tramo TS-0001')[0]).slice(0, 6))
            .toEqual(['MO-000001', 'Revisión tramo 12', 'Preventiva', 'Planificada', '14/09/2026', '3/10'])
        expect(readsOf(requests, `${BASE}/assets/${ASSET_OWN}/orders`)[0].search).toBe('?page=0&size=50&sort=createdAt%2Cdesc&sort=id%2Casc')

        await user.click(screen.getByRole('button', {name: 'Abrir MO-000001'}))
        expect(await screen.findByRole('heading', {name: 'MO-000001 · Revisión tramo 12'})).toBeInTheDocument()
        expect(router.state.location.pathname).toBe(`/mantenimiento/ordenes/${ORDER1}`)
    })

    it('uno que solo llegó por datos maestros no tiene historial todavía, sin aviso, y un tramo propio sí', async () => {
        const own = ownSection(ASSET_OWN, 'TS-0002', true)
        serveMaintenance({assets: [syncedProfile(), own], revisions: {[ASSET_OWN]: [revision(6, 'UPDATED', 'mantenimiento.tecnico', 'HTTP', own)]}})
        const {user} = await open('/mantenimiento/activos', loginAs('mantenimiento.lector'), 'Activos', 2)

        await user.click(within(rowOf('Activos', 'PRF-0001')).getByRole('button', {name: 'Historial de PRF-0001 - 12-2.27'}))
        const empty = await screen.findByRole('dialog', {name: 'Historial de PRF-0001 - 12-2.27'})
        expect(await within(empty).findByText(/Sin historial todavía/)).toBeInTheDocument()
        expect(within(empty).queryByRole('table')).not.toBeInTheDocument()
        await user.click(within(empty).getAllByRole('button', {name: 'Cerrar'}).at(-1))

        await user.click(within(rowOf('Activos', 'TS-0002')).getByRole('button', {name: 'Historial de TS-0002 - Tramo TS-0002'}))
        await waitFor(() => expect(dataRows('Historial de TS-0002 - Tramo TS-0002')).toHaveLength(1))
        expect(textsOf(dataRows('Historial de TS-0002 - Tramo TS-0002')[0])).toContain('Tramo TS-0002 · KP 12.1 - 13.45 · activo · Tramo propio')
        expect(screen.queryByText(/No existe|Error/)).not.toBeInTheDocument()
    })
})

describe('los catálogos', () => {
    const TEAM = Object.freeze({
        id: TEAM1, code: 'EQ-01', name: 'Brigada norte', baseName: 'Base Norte', vehicle: 'DR-2', active: true,
        executionPackageIds: [5, 3], audit: null,
    })

    it('un equipo local, de antes, se lee como «Local (ya no se usa)»: ni alta ni modificar, tampoco con maintenance-write', async () => {
        serveMaintenance({teams: [TEAM]})
        await open('/mantenimiento/equipos', loginAs('mantenimiento.responsable'), 'Equipos', 1)

        await waitFor(() => expect(textsOf(dataRows('Equipos')[0]).slice(0, 10))
            .toEqual(['EQ-01', 'Brigada norte', 'Local (ya no se usa)', '', '', '', 'Base Norte', 'DR-2', 'PAQ NORTE, PAQ SUR', 'Activo']))
        expect(actionsOf(rowOf('Equipos', 'EQ-01'))).toEqual([])
        expect(screen.queryByRole('button', {name: 'Nuevo equipo'})).not.toBeInTheDocument()
        expect(screen.queryByRole('button', {name: 'Modificar EQ-01'})).not.toBeInTheDocument()
    })

    it('uno de mto-resources se lee: su origen, su jefe, su supervisor, sus linemen y sus vehículos con el principal, y la fila lleva a su unidad y a su vehículo', async () => {
        const unit = '5e6f7081-0000-4000-8000-000000000001'
        const vehicleId = '9d0e1f20-0000-4000-8000-000000000001'
        const synced = {
            id: '3c3c3c3c-0000-4000-8000-0000000000a1', code: 'A', name: 'Equipo A', baseName: null, vehicle: 'DR-01', active: true,
            executionPackageIds: [3], synchronizedFromResources: true, sourceEntityId: unit,
            leader: {id: 'p1', code: 'PER-000003', fullName: 'Yossi Cohen', username: 'equipo.jefe', category: 'TEAM_LEADER'},
            supervisor: {id: 'p2', code: 'PER-000020', fullName: 'Dana Levi', username: null, category: 'SUPERVISOR'},
            members: [{id: 'p3', code: 'PER-000011', fullName: 'Lineman 1'}, {id: 'p4', code: 'PER-000012', fullName: 'Lineman 2'}],
            defaultVehicleId: vehicleId, audit: null,
            vehicles: [{id: 'otro', code: 'BV-02', main: false}, {id: vehicleId, code: 'DR-01', main: true}],
        }
        // Uno de un servicio anterior, sin vehicles: su texto de siempre y su vehículo por defecto.
        const older = {...synced, id: '3c3c3c3c-0000-4000-8000-0000000000a2', code: 'B', name: 'Equipo B', vehicles: undefined}
        serveMaintenance({teams: [synced, older, TEAM]})
        server.use(http.get('/api/resources/vehicles/:id', () => HttpResponse.json({id: vehicleId, code: 'DR-01', name: 'Dresina 1',
            type: {mobility: 'RAIL_ONLY'}, position: null, active: true, version: 1})), http.get('/api/resources/vehicles/:id/locations',
            () => HttpResponse.json({content: [], page: {number: 0, size: 20, totalElements: 0, totalPages: 0}})))
        const {user} = await open('/mantenimiento/equipos', loginAs('mantenimiento.responsable'), 'Equipos', 3)

        await waitFor(() => expect(textsOf(dataRows('Equipos')[0]).slice(0, 8)).toEqual(['A', 'Equipo A', 'mto-resources', 'PER-000003 · Yossi Cohen',
            'PER-000020 · Dana Levi', '2', '', 'DR-01 (principal), BV-02']))
        expect(textsOf(dataRows('Equipos')[1]).slice(0, 8)).toEqual(['B', 'Equipo B', 'mto-resources', 'PER-000003 · Yossi Cohen',
            'PER-000020 · Dana Levi', '2', '', 'DR-01'])
        expect(textsOf(dataRows('Equipos')[2]).slice(2, 7)).toEqual(['Local (ya no se usa)', '', '', '', 'Base Norte'])
        expect(actionsOf(rowOf('Equipos', 'Equipo A'))).toEqual(['Abrir A en el organigrama', 'Abrir el vehículo de A'])
        expect(actionsOf(rowOf('Equipos', 'Equipo B'))).toEqual(['Abrir B en el organigrama', 'Abrir el vehículo de B'])
        expect(actionsOf(rowOf('Equipos', 'EQ-01'))).toEqual([])
        await user.click(screen.getByRole('button', {name: 'Abrir el vehículo de A'}))
        expect(await screen.findByRole('heading', {name: 'DR-01 · Dresina 1'})).toBeInTheDocument()
    })

    it('quien solo lee ve los equipos sin alta ni modificar', async () => {
        serveMaintenance({teams: [TEAM]})
        await open('/mantenimiento/equipos', loginAs('mantenimiento.lector'), 'Equipos', 1)
        expect(screen.queryByRole('button', {name: 'Nuevo equipo'})).not.toBeInTheDocument()
        expect(screen.queryByRole('button', {name: 'Modificar EQ-01'})).not.toBeInTheDocument()
    })

    it('los tipos de tarea son de solo lectura, en el orden del plan, y el grupo lo filtra el servicio', async () => {
        const requests = serveMaintenance({taskTypes: [
            {id: 't2', code: 'RG-04', description: 'Revisión del hilo de contacto', functionalGroup: 'OVERHEAD_CONDUCTORS', standardMinutesPerUnit: 12.5,
                unit: 'SPAN', fixedMinutes: null, requiresFullPossession: true, diagnostic: false, active: true, orderIndex: 4},
            {id: 't1', code: 'RG-01', description: 'Revisión visual', functionalGroup: 'STRUCTURAL_SUPPORTS', standardMinutesPerUnit: 10,
                unit: 'PROFILE', fixedMinutes: 2, requiresFullPossession: false, diagnostic: false, active: true, orderIndex: 1},
        ]})
        const {user} = await open('/mantenimiento/tipos-de-tarea', loginAs('mantenimiento.lector'), 'Tipos de tarea', 2)

        expect(firstColumn('Tipos de tarea')).toEqual(['RG-01', 'RG-04'])
        expect(textsOf(dataRows('Tipos de tarea')[1]))
            .toEqual(['RG-04', 'Revisión del hilo de contacto', 'Conductores aéreos', 'Vano', '12.5', '', 'Sí', 'No', 'Sí', '—'])
        expect(screen.queryByRole('button', {name: /^Equipo de/})).not.toBeInTheDocument()
        await choose(user, document.body, 'Grupo funcional', 'Conductores aéreos')
        await waitFor(() => expect(firstColumn('Tipos de tarea')).toEqual(['RG-04']))
        expect(param(readsOf(requests, `${BASE}/task-types`).at(-1), 'functionalGroup')).toBe('OVERHEAD_CONDUCTORS')
    })

    it('el equipo exigido sale en su columna, y sin maintenance-supervise no se cambia', async () => {
        serveMaintenance({taskTypes: EQUIPPED_TYPES})
        await open('/mantenimiento/tipos-de-tarea', loginAs('mantenimiento.tecnico'), 'Tipos de tarea', 2)

        expect(dataRows('Tipos de tarea').map((cells) => cells[9].textContent)).toEqual(['Desconocido, Puesta a tierra', 'Plataforma aislada'])
        expect(screen.queryByRole('button', {name: /^Equipo de/})).not.toBeInTheDocument()
    })

    it('quien supervisa cambia el equipo como un conjunto con la versión leída, lo desconocido se queda y una versión vieja pide recargar con el diálogo abierto', async () => {
        serveMaintenance({taskTypes: EQUIPPED_TYPES})
        const patches = recordWrites('patch', `${BASE}/task-types/:code`, (body, call) => call === 1
            ? maintenanceError(409, 'CON-001', 'Task type RG-04 was changed by someone else')
            : HttpResponse.json({...EQUIPPED_TYPES[1], ...body, version: 3}))
        const {user} = await open('/mantenimiento/tipos-de-tarea', loginAs('mantenimiento.responsable'), 'Tipos de tarea', 2)

        await user.click(screen.getByRole('button', {name: 'Equipo de RG-04'}))
        const dialog = await screen.findByRole('dialog', {name: 'Equipo que exige RG-04'})
        expect(within(dialog).getByRole('checkbox', {name: 'Plataforma aislada'})).toBeChecked()
        expect(within(dialog).getByRole('checkbox', {name: 'Puesta a tierra'})).not.toBeChecked()
        await user.click(within(dialog).getByRole('checkbox', {name: 'Puesta a tierra'}))
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))

        await waitFor(() => expect(patches).toHaveLength(1))
        expect(patches[0]).toEqual({body: {requiredEquipment: ['INSULATED_PLATFORM', 'EARTHING'], version: 2}, contentType: MERGE_PATCH})
        expect(await screen.findByText('Conflicto con otro cambio: recarga y vuelve a intentarlo.')).toBeInTheDocument()
        expect(screen.getByRole('dialog', {name: 'Equipo que exige RG-04'})).toBeInTheDocument()

        await user.click(within(dialog).getByRole('checkbox', {name: 'Plataforma aislada'}))
        await user.click(within(dialog).getByRole('checkbox', {name: 'Puesta a tierra'}))
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))
        await waitFor(() => expect(patches.map((write) => write.body)).toEqual([
            {requiredEquipment: ['INSULATED_PLATFORM', 'EARTHING'], version: 2}, {requiredEquipment: null, version: 2}]))
        expect(await screen.findByText('Guardado el equipo de RG-04')).toBeInTheDocument()
        await waitFor(() => expect(screen.queryByRole('dialog', {name: 'Equipo que exige RG-04'})).not.toBeInTheDocument())

        await user.click(screen.getByRole('button', {name: 'Equipo de RG-01'}))
        const other = await screen.findByRole('dialog', {name: 'Equipo que exige RG-01'})
        expect(within(other).getByRole('checkbox', {name: 'Puesta a tierra'})).toBeChecked()
        // Lo que esta aplicación no conoce no tiene casilla, pero se dice, como en el backoffice.
        expect(within(other).getByText('Exige también, y se conserva: CRANE_LICENCE')).toBeInTheDocument()
        await user.click(within(other).getByRole('checkbox', {name: 'Puesta a tierra'}))
        await user.click(within(other).getByRole('button', {name: 'Guardar'}))
        await waitFor(() => expect(patches.at(-1).body).toEqual({requiredEquipment: ['CRANE_LICENCE'], version: 5}))
    })

    it('las plantillas enseñan los puntos de la activa al abrir, y los de otra al elegirla', async () => {
        serveMaintenance({templates: [
            {id: 'tpl1', assetType: 'PROFILE', version: 1, name: 'Perfil', active: false, items: []},
            {id: 'tpl2', assetType: 'PROFILE', version: 2, name: 'Perfil', active: true, items: [
                {id: 'i1', code: 'P-01', label: 'Altura del hilo', unit: 'mm', minValue: 5300, maxValue: 5700, requiresMeasure: true, orderIndex: 1}]},
        ]})
        const {user} = await open('/mantenimiento/plantillas', loginAs('mantenimiento.lector'), 'Plantillas de inspección', 2)

        expect(textsOf(dataRows('Plantillas de inspección')[0]).slice(0, 5)).toEqual(['Perfil', '2', 'Perfil', 'Activa', '1'])
        expect(screen.getByRole('heading', {name: 'Puntos de Perfil (versión 2)'})).toBeInTheDocument()
        expect(textsOf(dataRows('Puntos de Perfil (versión 2)')[0])).toEqual(['P-01', 'Altura del hilo', 'Sí', 'mm', '5300', '5700'])

        await user.click(screen.getByRole('button', {name: 'Puntos de Perfil (versión 1)'}))
        expect(await screen.findByText('La plantilla no tiene puntos.')).toBeInTheDocument()
    })
})

describe('las plantillas de inspección se mantienen desde su pantalla', () => {
    const TEMPLATES = `${BASE}/inspection-templates`
    const TYPES = 'Plantilla activa de cada tipo de activo'
    const VERSIONS = 'Plantillas de inspección'
    const CREATED_AT = '2026-11-13T08:40:00Z'
    const audit = {createdAt: CREATED_AT, updatedAt: CREATED_AT, createdBy: 'config.responsable', updatedBy: 'config.responsable'}
    const point = (code, orderIndex, extra = {}) => ({id: `i-${code}`, code, label: `Punto ${code}`, unit: null, minValue: null, maxValue: null,
        requiresMeasure: false, orderIndex, ...extra})
    const height = () => point('P-01', 1, {label: 'Altura del hilo', unit: 'mm', minValue: 5300, maxValue: 5700, requiresMeasure: true})
    const bracket = () => point('P-02', 2, {label: 'Estado de la ménsula'})
    /** Perfil con la versión 2 activa y la 1 anterior, y Seccionador con una sola versión, sin activar. */
    const three = () => [
        {id: 'tpl2', assetType: 'PROFILE', version: 2, name: 'Perfil', active: true, items: [bracket(), height()], lockVersion: 0, audit},
        {id: 'tpl1', assetType: 'PROFILE', version: 1, name: 'Perfil viejo', active: false, items: [point('P-00', 1)], lockVersion: 3, audit},
        {id: 'tplD', assetType: 'DISCONNECTOR', version: 1, name: 'Seccionador', active: false, items: [], lockVersion: 1, audit},
    ]
    const SUPERVISOR = () => loginAs('mantenimiento.responsable')
    const typeRows = () => dataRows(TYPES).map((cells) => textsOf(cells).slice(0, 3))
    const versionRows = () => dataRows(VERSIONS).map((cells) => textsOf(cells).slice(0, 6))
    const typeRow = (type) => rowOf(TYPES, type)
    const versionRow = (id, templates) => rowElements(VERSIONS)[templatesOrder(templates).indexOf(id)]
    const templatesOrder = (templates) => [...templates].sort((left, right) => left.assetType.localeCompare(right.assetType)
        || right.version - left.version).map((template) => template.id)
    const field = (dialog, name) => within(dialog).getByRole('textbox', {name})
    async function retype(user, input, text) {
        await user.clear(input)
        if (text) {
            await user.type(input, text)
        }
    }

    it('enseñan la activa de cada tipo de activo, y solo supervise con write las mantiene', async () => {
        const templates = three()
        serveMaintenance({templates})
        const created = `config.responsable · ${formatDateTime(CREATED_AT)}`

        const reader = await open('/mantenimiento/plantillas', sessionWith([P.MAINTENANCE_READ, P.MAINTENANCE_WRITE]), VERSIONS, 3)
        expect(typeRows()).toEqual([
            ['Tramo de vía', 'Sin plantilla activa', '0'], ['Perfil', 'Versión 2 · Perfil', '2'],
            ['Seccionador', 'Sin plantilla activa', '1'], ['Aislador de sección', 'Sin plantilla activa', '0']])
        expect(versionRows()).toEqual([
            ['Seccionador', '1', 'Seccionador', 'Anterior', '0', created],
            ['Perfil', '2', 'Perfil', 'Activa', '2', created],
            ['Perfil', '1', 'Perfil viejo', 'Anterior', '1', created],
        ])
        // Los puntos de la activa, elegida al abrir, por su orden.
        expect(dataRows('Puntos de Perfil (versión 2)').map(textsOf)).toEqual([
            ['P-01', 'Altura del hilo', 'Sí', 'mm', '5300', '5700'], ['P-02', 'Estado de la ménsula', 'No', '', '', '']])
        // Con write sin supervise, nada que escriba: solo ver los puntos de cada versión.
        expect(rowElements(TYPES).flatMap(actionsOf)).toEqual([])
        expect(rowElements(VERSIONS).map(actionsOf)).toEqual([
            ['Puntos de Seccionador (versión 1)'], ['Puntos de Perfil (versión 2)'], ['Puntos de Perfil viejo (versión 1)']])
        reader.unmount()

        const supervisorOnly = await open('/mantenimiento/plantillas', sessionWith([P.MAINTENANCE_READ, P.MAINTENANCE_SUPERVISE]), VERSIONS, 3)
        expect(rowElements(TYPES).flatMap(actionsOf)).toEqual([])
        expect(rowElements(VERSIONS).flatMap(actionsOf).filter((name) => !name.startsWith('Puntos de'))).toEqual([])
        supervisorOnly.unmount()

        const both = await open('/mantenimiento/plantillas', SUPERVISOR(), VERSIONS, 3)
        expect(rowElements(TYPES).map(actionsOf)).toEqual([['Nueva versión de Tramo de vía'], ['Nueva versión de Perfil'],
            ['Nueva versión de Seccionador'], ['Nueva versión de Aislador de sección']])
        expect(actionsOf(versionRow('tpl2', templates))).toEqual(['Puntos de Perfil (versión 2)',
            'Nueva versión a partir de la versión 2 de Perfil', 'Renombrar la versión 2 de Perfil', 'Desactivar la versión 2 de Perfil'])
        expect(actionsOf(versionRow('tpl1', templates))).toEqual(['Puntos de Perfil viejo (versión 1)',
            'Nueva versión a partir de la versión 1 de Perfil', 'Renombrar la versión 1 de Perfil', 'Activar la versión 1 de Perfil'])
        both.unmount()

        // Un servicio anterior: una sola versión sin lockVersion y no se ofrece escribir nada; «Creada», vacía sin audit.
        templates.push({id: 'tplI', assetType: 'SECTION_INSULATOR', version: 1, name: 'Aislador', active: true, items: []})
        const older = await open('/mantenimiento/plantillas', SUPERVISOR(), VERSIONS, 4)
        expect(rowElements(TYPES).flatMap(actionsOf)).toEqual([])
        expect(rowElements(VERSIONS).flatMap(actionsOf).filter((name) => !name.startsWith('Puntos de'))).toEqual([])
        expect(versionRows().find((row) => row[2] === 'Aislador')).toEqual(['Aislador de sección', '1', 'Aislador', 'Activa', '0', ''])
        older.unmount()

        // Una versión de un tipo que esta aplicación no conoce se lee y no ofrece nada; los cuatro conocidos siguen ofreciendo crear.
        templates.pop()
        templates.push({id: 'tplX', assetType: 'SWITCH_HEATER', version: 1, name: 'Calefactor', active: true, items: [], lockVersion: 0, audit})
        await open('/mantenimiento/plantillas', SUPERVISOR(), VERSIONS, 4)
        expect(versionRows().at(-1).slice(0, 4)).toEqual(['Desconocido', '1', 'Calefactor', 'Activa'])
        expect(actionsOf(rowElements(VERSIONS).at(-1))).toEqual(['Puntos de Calefactor (versión 1)'])
        expect(rowElements(TYPES).flatMap(actionsOf)).toHaveLength(4)
        expect(typeRows()).toHaveLength(4)
    })

    it('una versión nueva parte de la activa y viaja entera, con la versión a la que sustituye', async () => {
        const templates = three()
        const requests = serveMaintenance({templates})
        const posts = recordWrites('post', TEMPLATES, (body) => {
            const made = {id: 'tpl3', assetType: 'PROFILE', version: 3, name: body.name, active: true, lockVersion: 0, audit,
                items: body.items.map((item, index) => ({id: `n-${index}`, orderIndex: index + 1, unit: null, minValue: null, maxValue: null, ...item}))}
            templates[0] = {...templates[0], active: false, lockVersion: 1}
            templates.push(made)
            return HttpResponse.json(made, {status: 201, headers: {Location: '/api/v1/maintenance/inspection-templates/tpl3'}})
        })
        const {user} = await open('/mantenimiento/plantillas', SUPERVISOR(), VERSIONS, 3)

        await user.click(within(typeRow('Perfil')).getByRole('button', {name: 'Nueva versión de Perfil'}))
        const dialog = await screen.findByRole('dialog', {name: 'Nueva versión de la plantilla de Perfil'})
        expect(within(dialog).getByText('Parte de los puntos de la versión 2. La nueva versión nace activa y la versión 2, la activa ahora, '
            + 'pasa a anterior. Los puntos de una versión no se cambian después. Las inspecciones ya creadas no cambian.')).toBeInTheDocument()
        expect(field(dialog, 'Nombre')).toHaveValue('Perfil')
        // Los puntos de la activa, en su orden (P-01 es el primero por orderIndex).
        expect([1, 2].map((position) => field(dialog, `Punto ${position}: código`).value)).toEqual(['P-01', 'P-02'])
        expect(field(dialog, 'Punto 1: texto')).toHaveValue('Altura del hilo')
        expect([field(dialog, 'Punto 1: unidad').value, field(dialog, 'Punto 1: mínimo').value, field(dialog, 'Punto 1: máximo').value])
            .toEqual(['mm', '5300', '5700'])
        expect(within(dialog).getByRole('checkbox', {name: 'Punto 1: exige medida'})).toBeChecked()
        expect(within(dialog).getByRole('checkbox', {name: 'Punto 2: exige medida'})).not.toBeChecked()
        expect(within(dialog).getByRole('button', {name: 'Subir el punto 1'})).toBeDisabled()
        expect(within(dialog).getByRole('button', {name: 'Bajar el punto 1'})).toBeEnabled()
        expect(within(dialog).getByRole('button', {name: 'Subir el punto 2'})).toBeEnabled()
        expect(within(dialog).getByRole('button', {name: 'Bajar el punto 2'})).toBeDisabled()
        const save = within(dialog).getByRole('button', {name: 'Crear y activar'})

        // Cada comprobación con su mensaje, sin llamar.
        await retype(user, field(dialog, 'Nombre'), '   ')
        await user.click(within(dialog).getByRole('button', {name: 'Añadir punto'}))
        await user.click(save)
        expect(await within(dialog).findByText('El nombre es obligatorio')).toBeInTheDocument()
        expect(within(dialog).getByText('El código es obligatorio')).toBeInTheDocument()
        expect(within(dialog).getByText('El texto es obligatorio')).toBeInTheDocument()
        expect(field(dialog, 'Punto 3: código')).toHaveAttribute('aria-invalid', 'true')

        await retype(user, field(dialog, 'Nombre'), ' Perfil 2027 ')
        await retype(user, field(dialog, 'Punto 3: texto'), 'Tercero')
        await retype(user, field(dialog, 'Punto 3: código'), 'p 3')
        await user.click(save)
        expect(await within(dialog).findByText("Mayúsculas sin tildes, cifras, '_', '.' y '-', sin espacios y empezando por letra o cifra"))
            .toBeInTheDocument()
        // El repetido es el de después, no el primero.
        await retype(user, field(dialog, 'Punto 3: código'), 'P-01')
        await user.click(save)
        expect(await within(dialog).findByText('Código repetido en la plantilla')).toBeInTheDocument()
        expect(field(dialog, 'Punto 3: código')).toHaveAttribute('aria-invalid', 'true')
        expect(field(dialog, 'Punto 1: código')).not.toHaveAttribute('aria-invalid', 'true')
        await retype(user, field(dialog, 'Punto 3: código'), 'P-03')

        await retype(user, field(dialog, 'Punto 1: mínimo'), '5800')
        await user.click(save)
        expect(await within(dialog).findByText('El mínimo no puede ser mayor que el máximo')).toBeInTheDocument()
        for (const wrong of ['1.2345', '1234567890', 'mucho']) {
            await retype(user, field(dialog, 'Punto 1: mínimo'), wrong)
            await user.click(save)
            expect(await within(dialog).findByText('Un número con punto decimal y hasta tres decimales, como 5250.5')).toBeInTheDocument()
        }
        expect(posts).toHaveLength(0)

        // Quitar el tercero y bajar el primero: viaja la lista entera en el orden de la pantalla.
        await retype(user, field(dialog, 'Punto 1: mínimo'), '-5.5')
        await user.click(within(dialog).getByRole('button', {name: 'Quitar el punto 3'}))
        await user.click(within(dialog).getByRole('button', {name: 'Bajar el punto 1'}))
        expect([1, 2].map((position) => field(dialog, `Punto ${position}: código`).value)).toEqual(['P-02', 'P-01'])
        await user.click(save)

        expect(await screen.findByText('Creada la versión 3 de la plantilla de Perfil, ya activa')).toBeInTheDocument()
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
        expect(posts).toHaveLength(1)
        expect(posts[0].contentType).toBe('application/json')
        expect(posts[0].body).toStrictEqual({
            assetType: 'PROFILE', name: 'Perfil 2027', replacesVersion: 2,
            items: [
                {code: 'P-02', label: 'Estado de la ménsula', requiresMeasure: false},
                {code: 'P-01', label: 'Altura del hilo', unit: 'mm', minValue: -5.5, maxValue: 5700, requiresMeasure: true},
            ],
        })
        // La lista se relee entera, y la nueva queda elegida.
        await waitFor(() => expect(readsOf(requests, TEMPLATES)).toHaveLength(2))
        await waitFor(() => expect(typeRows()[1]).toEqual(['Perfil', 'Versión 3 · Perfil 2027', '3']))
        expect(versionRows().map((row) => row.slice(0, 4))).toEqual([
            ['Seccionador', '1', 'Seccionador', 'Anterior'], ['Perfil', '3', 'Perfil 2027', 'Activa'], ['Perfil', '2', 'Perfil', 'Anterior'],
            ['Perfil', '1', 'Perfil viejo', 'Anterior']])
        expect(screen.getByRole('heading', {name: 'Puntos de Perfil 2027 (versión 3)'})).toBeInTheDocument()
        expect(firstColumn('Puntos de Perfil 2027 (versión 3)')).toEqual(['P-02', 'P-01'])
    })

    it('una versión a partir de una anterior, o de nada, y los errores del servicio caen en su fila', async () => {
        const templates = three()
        const requests = serveMaintenance({templates})
        const posts = recordWrites('post', TEMPLATES, (body, call) => {
            if (call === 1) {
                return maintenanceError(400, 'REQ-VALIDATION', 'Validation failed', [
                    {field: 'name', message: 'El nombre no vale'},
                    {field: 'items[1].code', message: 'El código no vale'},
                    {field: 'items[0].maxValue', message: 'Demasiadas cifras'},
                    {field: 'items', message: 'La lista no vale'},
                    {field: 'items[1]', message: 'no puede ser nulo'},
                    {field: 'replacesVersion', message: 'must be greater than or equal to 1'},
                ])
            }
            if (call === 2) {
                return maintenanceError(400, 'VAL-001', "items[1].code: 'T-1' is repeated in the template")
            }
            if (call === 3) {
                return maintenanceError(409, 'CON-001', 'The active template of TRACK_SECTION is not version null')
            }
            const made = {id: 'tplT', assetType: 'TRACK_SECTION', version: 1, name: body.name, active: true, lockVersion: 0, audit, items: []}
            templates.push(made)
            return HttpResponse.json(made, {status: 201})
        })
        const {user} = await open('/mantenimiento/plantillas', SUPERVISOR(), VERSIONS, 3)

        // Desde una anterior: parte de ella, y la que pasa a anterior es la activa del tipo.
        await user.click(screen.getByRole('button', {name: 'Nueva versión a partir de la versión 1 de Perfil'}))
        let dialog = await screen.findByRole('dialog', {name: 'Nueva versión de la plantilla de Perfil'})
        expect(within(dialog).getByText(/^Parte de los puntos de la versión 1\. La nueva versión nace activa y la versión 2, la activa ahora, pasa a anterior\. /))
            .toBeInTheDocument()
        expect(field(dialog, 'Nombre')).toHaveValue('Perfil viejo')
        expect(field(dialog, 'Punto 1: código')).toHaveValue('P-00')
        await user.click(within(dialog).getByRole('button', {name: 'Cancelar'}))
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

        // La primera de un tipo sin ninguna empieza vacía y exige un punto.
        await user.click(screen.getByRole('button', {name: 'Nueva versión de Tramo de vía'}))
        dialog = await screen.findByRole('dialog', {name: 'Nueva versión de la plantilla de Tramo de vía'})
        expect(within(dialog).getByText('Es la primera versión de Tramo de vía. La nueva versión nace activa. '
            + 'Los puntos de una versión no se cambian después. Las inspecciones ya creadas no cambian.')).toBeInTheDocument()
        expect(field(dialog, 'Nombre')).toHaveValue('')
        expect(within(dialog).queryByRole('textbox', {name: 'Punto 1: código'})).not.toBeInTheDocument()
        const save = within(dialog).getByRole('button', {name: 'Crear y activar'})
        await user.type(field(dialog, 'Nombre'), '  Tramo ')
        await user.click(save)
        expect(await within(dialog).findByText('Una plantilla lleva al menos un punto')).toBeInTheDocument()
        expect(posts).toHaveLength(0)
        await user.click(within(dialog).getByRole('button', {name: 'Añadir punto'}))
        expect(within(dialog).queryByText('Una plantilla lleva al menos un punto')).not.toBeInTheDocument()
        await user.click(within(dialog).getByRole('button', {name: 'Añadir punto'}))
        await user.type(field(dialog, 'Punto 1: código'), ' T-1 ')
        await user.type(field(dialog, 'Punto 1: texto'), ' Balasto ')
        await user.type(field(dialog, 'Punto 1: unidad'), '  ')
        await user.type(field(dialog, 'Punto 2: código'), 'T-2')
        await user.type(field(dialog, 'Punto 2: texto'), 'Traviesas')

        // Los errores del servicio, cada uno en su sitio y con el diálogo abierto.
        await user.click(save)
        expect(await within(dialog).findByText('El nombre no vale')).toBeInTheDocument()
        expect(field(dialog, 'Nombre')).toHaveAttribute('aria-invalid', 'true')
        expect(within(dialog).getByText('El código no vale')).toBeInTheDocument()
        expect(field(dialog, 'Punto 2: código')).toHaveAttribute('aria-invalid', 'true')
        expect(within(dialog).getByText('Demasiadas cifras')).toBeInTheDocument()
        expect(field(dialog, 'Punto 1: máximo')).toHaveAttribute('aria-invalid', 'true')
        expect(within(dialog).getByText('La lista no vale. Fila 2: no puede ser nulo')).toBeInTheDocument()
        expect(await screen.findByText('replacesVersion: must be greater than or equal to 1')).toBeInTheDocument()
        // Sin activa, replacesVersion no viaja; los textos van recortados y la unidad en blanco, fuera.
        expect(posts[0].body).toStrictEqual({assetType: 'TRACK_SECTION', name: 'Tramo', items: [
            {code: 'T-1', label: 'Balasto', requiresMeasure: false}, {code: 'T-2', label: 'Traviesas', requiresMeasure: false}]})

        await user.click(save)
        expect(await screen.findByText("La petición no es válida. items[1].code: 'T-1' is repeated in the template")).toBeInTheDocument()
        await user.click(save)
        expect(await screen.findByText('Conflicto con otro cambio: recarga y vuelve a intentarlo.')).toBeInTheDocument()
        expect(screen.getByRole('dialog', {name: 'Nueva versión de la plantilla de Tramo de vía'})).toBeInTheDocument()
        // Ninguno de los tres rechazos relee la lista.
        expect(readsOf(requests, TEMPLATES)).toHaveLength(1)

        await user.click(save)
        expect(await screen.findByText('Creada la versión 1 de la plantilla de Tramo de vía, ya activa')).toBeInTheDocument()
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
        await waitFor(() => expect(readsOf(requests, TEMPLATES)).toHaveLength(2))
        await waitFor(() => expect(typeRows()[0]).toEqual(['Tramo de vía', 'Versión 1 · Tramo', '1']))
        expect(posts).toHaveLength(4)
    })

    it('una versión se renombra, se activa y se desactiva con su lockVersion, y la lista se vuelve a leer', async () => {
        const templates = three()
        const requests = serveMaintenance({templates})
        const patches = recordWrites('patch', `${TEMPLATES}/:id`, (body, call) => {
            if (call === 1) {
                return maintenanceError(409, 'CON-001', 'Stale lockVersion')
            }
            if (call === 5) {
                return maintenanceError(404, 'TPL-404', 'Inspection template tplD was not found')
            }
            return HttpResponse.json({...templates[0], ...body})
        })
        const reads = () => readsOf(requests, TEMPLATES).length
        const {user} = await open('/mantenimiento/plantillas', SUPERVISOR(), VERSIONS, 3)

        // Renombrar: vacío no llama; el mismo nombre se cierra sin llamar.
        await user.click(screen.getByRole('button', {name: 'Renombrar la versión 2 de Perfil'}))
        let dialog = await screen.findByRole('dialog', {name: 'Renombrar la versión 2 de Perfil'})
        expect(field(dialog, 'Nombre')).toHaveValue('Perfil')
        await retype(user, field(dialog, 'Nombre'), '  ')
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))
        expect(await within(dialog).findByText('El nombre es obligatorio')).toBeInTheDocument()
        await retype(user, field(dialog, 'Nombre'), ' Perfil ')
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
        expect(patches).toHaveLength(0)

        // Una versión vieja: se avisa con el diálogo abierto y sin releer; después, bien.
        await user.click(screen.getByRole('button', {name: 'Renombrar la versión 2 de Perfil'}))
        dialog = await screen.findByRole('dialog', {name: 'Renombrar la versión 2 de Perfil'})
        await retype(user, field(dialog, 'Nombre'), ' Perfil 2027 ')
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))
        expect(await screen.findByText('Conflicto con otro cambio: recarga y vuelve a intentarlo.')).toBeInTheDocument()
        expect(screen.getByRole('dialog', {name: 'Renombrar la versión 2 de Perfil'})).toBeInTheDocument()
        expect(reads()).toBe(1)
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))
        expect(await screen.findByText('Renombrada la versión 2 de Perfil')).toBeInTheDocument()
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
        expect(patches.at(-1)).toStrictEqual({body: {name: 'Perfil 2027', lockVersion: 0}, contentType: 'application/merge-patch+json'})
        await waitFor(() => expect(reads()).toBe(2))

        // Activar una anterior: dice cuál pasa a anterior, y hasta confirmar no se llama.
        await user.click(screen.getByRole('button', {name: 'Activar la versión 1 de Perfil'}))
        let confirm = await screen.findByRole('dialog', {name: 'Activar la versión 1 de Perfil'})
        expect(within(confirm).getByText('La versión 2, la activa ahora, pasa a anterior. Las inspecciones nuevas de Perfil copiarán los puntos '
            + 'de la versión 1; las ya creadas no cambian.')).toBeInTheDocument()
        expect(patches).toHaveLength(2)
        await user.click(within(confirm).getByRole('button', {name: 'Activar'}))
        expect(await screen.findByText('Activada la versión 1 de Perfil')).toBeInTheDocument()
        expect(patches.at(-1)).toStrictEqual({body: {active: true, lockVersion: 3}, contentType: 'application/merge-patch+json'})
        await waitFor(() => expect(reads()).toBe(3))

        // Desactivar la activa: el tipo se queda sin plantilla.
        await user.click(screen.getByRole('button', {name: 'Desactivar la versión 2 de Perfil'}))
        confirm = await screen.findByRole('dialog', {name: 'Desactivar la versión 2 de Perfil'})
        expect(within(confirm).getByText('Perfil se queda sin plantilla activa: las inspecciones nuevas de ese tipo no tendrán checklist hasta '
            + 'que se active una versión. Las ya creadas no cambian.')).toBeInTheDocument()
        await user.click(within(confirm).getByRole('button', {name: 'Desactivar'}))
        expect(await screen.findByText('Desactivada la versión 2 de Perfil')).toBeInTheDocument()
        expect(patches.at(-1).body).toStrictEqual({active: false, lockVersion: 0})
        await waitFor(() => expect(reads()).toBe(4))

        // Activar la de un tipo sin activa (el texto corto), y un rechazo: se avisa y la lista se relee igualmente.
        await user.click(screen.getByRole('button', {name: 'Activar la versión 1 de Seccionador'}))
        confirm = await screen.findByRole('dialog', {name: 'Activar la versión 1 de Seccionador'})
        expect(within(confirm).getByText('Las inspecciones nuevas de Seccionador copiarán los puntos de la versión 1; las ya creadas no cambian.'))
            .toBeInTheDocument()
        await user.click(within(confirm).getByRole('button', {name: 'Activar'}))
        expect(await screen.findByText('Esa versión de la plantilla de inspección no existe: recarga la lista.')).toBeInTheDocument()
        expect(patches.at(-1).body).toStrictEqual({active: true, lockVersion: 1})
        await waitFor(() => expect(reads()).toBe(5))
        expect(patches).toHaveLength(5)
    })
})

/** Dos tipos con su equipo exigido: uno con un valor que esta aplicación no conoce, que se conserva. */
const EQUIPPED_TYPES = Object.freeze([
    {id: 't1', code: 'RG-01', description: 'Revisión visual', functionalGroup: 'STRUCTURAL_SUPPORTS', standardMinutesPerUnit: 10, unit: 'PROFILE',
        fixedMinutes: 2, requiresFullPossession: false, diagnostic: false, active: true, orderIndex: 1, requiredEquipment: ['CRANE_LICENCE', 'EARTHING'],
        version: 5},
    {id: 't2', code: 'RG-04', description: 'Revisión del hilo de contacto', functionalGroup: 'OVERHEAD_CONDUCTORS', standardMinutesPerUnit: 12.5,
        unit: 'SPAN', fixedMinutes: null, requiresFullPossession: true, diagnostic: false, active: true, orderIndex: 4,
        requiredEquipment: ['INSULATED_PLATFORM'], version: 2},
])

const TASK1 = '3c3c3c3c-0000-4000-8000-000000000021'
const TASK2 = '3c3c3c3c-0000-4000-8000-000000000022'
const ITEM1 = '3c3c3c3c-0000-4000-8000-000000000033'
const TEAMS = Object.freeze([{id: TEAM1, code: 'EQ-01', name: 'Brigada norte', baseName: 'Base Norte', vehicle: null, active: true,
    executionPackageIds: [3], synchronizedFromResources: true, audit: null}])
const TASK_TYPES = Object.freeze([
    {id: 't1', code: 'RG-01', description: 'Revisión visual', functionalGroup: 'STRUCTURAL_SUPPORTS', standardMinutesPerUnit: 10, unit: 'PROFILE',
        fixedMinutes: null, requiresFullPossession: false, diagnostic: false, active: true, orderIndex: 1},
    {id: 't2', code: 'RG-04', description: 'Revisión del hilo de contacto', functionalGroup: 'OVERHEAD_CONDUCTORS', standardMinutesPerUnit: 12.5,
        unit: 'SPAN', fixedMinutes: null, requiresFullPossession: true, diagnostic: false, active: true, orderIndex: 4},
])

function task(id, sequence, status, extra = {}) {
    return {
        id, orderId: ORDER1, sequence, description: 'Perfil 12-2.27', status, assignedUser: null,
        asset: {id: ASSET_SYNCED, code: 'PRF-0001', name: '12-2.27', type: 'PROFILE', trackId: 12, startKp: 12.27, endKp: 12.27,
            sectioning: 'S-3', enabled: true},
        shiftId: null, startedAt: null, completedAt: null, defectsFound: null, notes: null, photoRefs: [], taskTypeCodes: ['RG-01'],
        checkItems: [], audit: null, version: 2, ...extra,
    }
}

function checkItem(extra = {}) {
    return {
        id: ITEM1, code: 'P-01', label: 'Altura del hilo', unit: 'mm', minValue: 5300, maxValue: 5700, requiresMeasure: true, measuredValue: null,
        adjusted: null, valueAfterAdjustment: null, itemResult: null, notes: null, orderIndex: 1, outOfRange: false, version: 1, ...extra,
    }
}

/** Una fecha local a unos días de hoy, como la escribe la persona y como viaja. */
function daysFromToday(days) {
    const date = new Date()
    date.setDate(date.getDate() + days)
    const pad = (value) => String(value).padStart(2, '0')
    return {typed: `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`,
        iso: `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`}
}

async function openOrder(session, current, options = {}) {
    const requests = serveMaintenance({teams: TEAMS, taskTypes: TASK_TYPES, ...options, orders: [current, ...(options.orders ?? [])]})
    const view = renderRoute(`/mantenimiento/ordenes/${current.id}`, {session})
    await screen.findByRole('heading', {name: `${current.code} · ${current.title}`})
    return {...view, requests}
}

const orderStatus = () => screen.getByLabelText('Estado de la orden')

describe('las órdenes', () => {
    it('se filtran en el servicio, la más reciente primero, y una fila abre su ficha, que quien solo lee no puede tocar', async () => {
        const requests = serveMaintenance({teams: TEAMS, orders: [order({status: 'IN_PROGRESS'})]})
        const {user} = await open('/mantenimiento', loginAs('mantenimiento.lector'), 'Órdenes', 1)
        const lists = () => readsOf(requests, `${BASE}/orders`)

        expect(lists()[0].search).toBe('?page=0&size=50&sort=createdAt%2Cdesc&sort=id%2Casc')
        expect(textsOf(dataRows('Órdenes')[0]).slice(0, 13)).toEqual(['MO-000001', 'Revisión tramo 12', 'Preventiva', 'En curso', 'Alta',
            'TS-0001 - Tramo 12', 'VIA 1 (PAQ NORTE)', '12.1 - 13.45', 'PAQ NORTE', '14/09/2026', 'EQ-01 - Brigada norte', '3/10',
            'mantenimiento.tecnico'])
        await choose(user, document.body, 'Estado', 'En curso')
        await choose(user, document.body, 'Tipo', 'Preventiva')
        await choose(user, document.body, 'Prioridad', 'Alta')
        await choose(user, document.body, 'Vía', 'VIA 1 (PAQ NORTE)')
        await choose(user, document.body, 'Paquete', 'PAQ NORTE')
        await choose(user, document.body, 'Equipo', 'EQ-01 - Brigada norte')
        await typeInto(user, document.body, 'Código', 'MO-0000')
        await typeInto(user, document.body, 'Asignada a', 'mantenimiento.tecnico')
        await user.type(screen.getByRole('textbox', {name: 'Prevista desde'}), '01/09/2026')
        await user.type(screen.getByRole('textbox', {name: 'Prevista hasta'}), '30/09/2026')
        await user.tab()
        await waitFor(() => expect(param(lists().at(-1), 'plannedTo')).toBe('2026-09-30'))
        const last = lists().at(-1)
        expect(['status', 'type', 'priority', 'trackId', 'executionPackageId', 'teamId', 'code', 'assignedUser', 'plannedFrom']
            .map((name) => param(last, name)))
            .toEqual(['IN_PROGRESS', 'PREVENTIVE', 'HIGH', '12', '3', TEAM1, 'MO-0000', 'mantenimiento.tecnico', '2026-09-01'])
        await waitFor(() => expect(firstColumn('Órdenes')).toEqual(['MO-000001']))
        expect(screen.queryByRole('button', {name: 'Nueva orden'})).not.toBeInTheDocument()

        await user.click(screen.getByRole('button', {name: 'Abrir MO-000001'}))
        expect(await screen.findByRole('heading', {name: 'MO-000001 · Revisión tramo 12'})).toBeInTheDocument()
        expect(screen.getByLabelText('Resumen de la orden')).toHaveTextContent(
            'Activo: TS-0001 - Tramo 12 · Vía: VIA 1 (PAQ NORTE) · KP 12.1 - 13.45 · Paquete: PAQ NORTE')
        expect(screen.getByLabelText('Resumen de la orden')).toHaveTextContent('Tareas: 3 de 10 completadas · Estimación: 450 min en 2 turnos')
        expect(screen.queryByRole('button', {name: 'Modificar'})).not.toBeInTheDocument()
        expect(screen.queryByRole('button', {name: 'Completar'})).not.toBeInTheDocument()
    })

    it('una orden nueva busca su activo en el servidor entre los activos y abre su ficha', async () => {
        const created = order({status: 'DRAFT', title: 'Revisión tramo 12'})
        const requests = serveMaintenance({teams: TEAMS, assets: [ownSection(ASSET_OWN, 'TS-0001', true)], orders: [created]})
        const posts = recordWrites('post', `${BASE}/orders`, () => HttpResponse.json(created, {status: 201}))
        const {user, router} = await open('/mantenimiento', loginAs('mantenimiento.tecnico'), 'Órdenes', 1)

        await user.click(screen.getByRole('button', {name: 'Nueva orden'}))
        const dialog = await screen.findByRole('dialog', {name: 'Nueva orden'})
        await user.type(within(dialog).getByRole('combobox', {name: 'Activo'}), 'TS')
        await waitFor(() => expect(param(readsOf(requests, `${BASE}/assets`).at(-1), 'name')).toBe('TS'))
        expect(param(readsOf(requests, `${BASE}/assets`).at(-1), 'enabled')).toBe('true')
        await user.click(await screen.findByRole('option', {name: 'TS-0001 - Tramo TS-0001'}))
        await typeInto(user, dialog, 'Título', 'Revisión tramo 12')
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))

        await waitFor(() => expect(router.state.location.pathname).toBe(`/mantenimiento/ordenes/${ORDER1}`))
        expect(posts.map((write) => write.body)).toEqual([{title: 'Revisión tramo 12', type: 'PREVENTIVE', priority: 'MEDIUM', assetId: ASSET_OWN}])
        expect(await screen.findByRole('heading', {name: 'MO-000001 · Revisión tramo 12'})).toBeInTheDocument()
    })

    it('la ficha ofrece lo que admite cada estado: un preventivo en borrador se planifica y una urgente arranca', async () => {
        await openOrder(loginAs('mantenimiento.tecnico'), order({status: 'DRAFT'}))
        expect(screen.getByRole('button', {name: 'Modificar'})).toBeInTheDocument()
        expect(screen.getByRole('button', {name: 'Planificar'})).toBeInTheDocument()
        for (const name of ['Iniciar', 'Asignar', 'Completar', 'Cancelar']) {
            expect(screen.queryByRole('button', {name})).not.toBeInTheDocument()
        }
    })

    it('una urgente en borrador arranca sin planificar', async () => {
        await openOrder(loginAs('mantenimiento.tecnico'), order({status: 'DRAFT', type: 'URGENT'}))
        expect(screen.getByRole('button', {name: 'Iniciar'})).toBeInTheDocument()
    })

    it('cancelar pide supervise y un motivo, y una orden cancelada ya no ofrece nada', async () => {
        const cancels = recordWrites('post', `${BASE}/orders/${ORDER1}/cancel`, () => HttpResponse.json(order({status: 'CANCELLED',
            cancellationReason: 'Duplicada'})))
        const {user} = await openOrder(loginAs('mantenimiento.responsable'), order({status: 'ASSIGNED'}))
        for (const name of ['Asignar', 'Iniciar', 'Cancelar']) {
            expect(screen.getByRole('button', {name})).toBeInTheDocument()
        }

        await user.click(screen.getByRole('button', {name: 'Cancelar'}))
        const dialog = await screen.findByRole('dialog', {name: 'Cancelar MO-000001'})
        await user.click(within(dialog).getByRole('button', {name: 'Cancelar la orden'}))
        expect(await within(dialog).findByText('El motivo es obligatorio')).toBeInTheDocument()
        expect(cancels).toHaveLength(0)
        await user.type(within(dialog).getByRole('textbox', {name: 'Motivo'}), 'Duplicada')
        await user.click(within(dialog).getByRole('button', {name: 'Cancelar la orden'}))

        expect(await screen.findByText('MO-000001 cancelada')).toBeInTheDocument()
        expect(cancels.map((write) => write.body)).toEqual([{reason: 'Duplicada'}])
        await waitFor(() => expect(orderStatus()).toHaveTextContent('Cancelada'))
        expect(screen.getByLabelText('Resumen de la orden')).toHaveTextContent('Motivo de la cancelación: Duplicada')
        expect(screen.queryByRole('button', {name: 'Modificar'})).not.toBeInTheDocument()
        expect(screen.queryByRole('button', {name: 'Cancelar'})).not.toBeInTheDocument()
    })

    it('una orden que no existe se dice una vez y vuelve a la lista', async () => {
        serveMaintenance({teams: TEAMS})
        const missing = '3c3c3c3c-0000-4000-8000-0000000000ff'
        const {router} = renderRoute(`/mantenimiento/ordenes/${missing}`, {session: loginAs('mantenimiento.lector')})

        expect(await screen.findByText(`No existe la orden ${missing}`)).toBeInTheDocument()
        await waitFor(() => expect(router.state.location.pathname).toBe('/mantenimiento'))
    })

    it('planificar repinta la orden con lo que devuelve el servicio, y una transición rechazada se avisa con el diálogo abierto', async () => {
        const nextWeek = daysFromToday(7)
        const plans = recordWrites('post', `${BASE}/orders/${ORDER1}/plan`, () => HttpResponse.json(order({status: 'PLANNED',
            plannedDate: nextWeek.iso})))
        recordWrites('post', `${BASE}/orders/${ORDER1}/start`, () => maintenanceError(409, 'TRN-001', 'Order MO-000001 cannot be started from PLANNED'))
        const {user} = await openOrder(loginAs('mantenimiento.tecnico'), order({status: 'DRAFT', plannedDate: null}))

        await user.click(screen.getByRole('button', {name: 'Planificar'}))
        const plan = await screen.findByRole('dialog', {name: 'Planificar MO-000001'})
        expect(plan).toHaveTextContent('Al planificar se reservan en el almacén los materiales de la orden.')
        const date = within(plan).getByRole('textbox', {name: 'Prevista'})
        await user.clear(date)
        await user.type(date, nextWeek.typed)
        await user.click(within(plan).getByRole('button', {name: 'Planificar'}))
        await waitFor(() => expect(plans.map((write) => write.body)).toEqual([{plannedDate: nextWeek.iso}]))
        await waitFor(() => expect(orderStatus()).toHaveTextContent('Planificada'))
        expect(screen.getByRole('button', {name: 'Iniciar'})).toBeInTheDocument()
        expect(screen.getByRole('button', {name: 'Asignar'})).toBeInTheDocument()
        expect(screen.queryByRole('button', {name: 'Planificar'})).not.toBeInTheDocument()

        await user.click(screen.getByRole('button', {name: 'Iniciar'}))
        const start = await screen.findByRole('dialog', {name: 'Iniciar MO-000001'})
        await user.click(within(start).getByRole('button', {name: 'Iniciar'}))
        expect(await screen.findByText('El estado actual no permite esta operación. Order MO-000001 cannot be started from PLANNED'))
            .toBeInTheDocument()
        expect(screen.getByRole('dialog', {name: 'Iniciar MO-000001'})).toBeInTheDocument()
    })

    it('asignar pide un equipo, una persona o los dos, y dice que sin persona va al jefe del equipo', async () => {
        const assigns = recordWrites('post', `${BASE}/orders/${ORDER1}/assign`, () => HttpResponse.json(order({status: 'ASSIGNED'})))
        const {user} = await openOrder(loginAs('mantenimiento.tecnico'), order({status: 'PLANNED', team: null, assignedUser: null}))

        await user.click(screen.getByRole('button', {name: 'Asignar'}))
        const dialog = await screen.findByRole('dialog', {name: 'Asignar MO-000001'})
        expect(within(dialog).getByText('Vacía: el jefe del equipo, si es de Recursos')).toBeInTheDocument()
        await user.click(within(dialog).getByRole('button', {name: 'Asignar'}))
        expect(await within(dialog).findByText('Hace falta un equipo, una persona o los dos')).toBeInTheDocument()
        expect(assigns).toHaveLength(0)
        await choose(user, dialog, 'Equipo', 'EQ-01 - Brigada norte')
        await typeInto(user, dialog, 'Comentario para el historial', 'Esta noche')
        await user.click(within(dialog).getByRole('button', {name: 'Asignar'}))
        await waitFor(() => expect(assigns.map((write) => write.body)).toEqual([{teamId: TEAM1, comment: 'Esta noche'}]))
        expect(await screen.findByText('MO-000001: asignada')).toBeInTheDocument()
    })

    it('los desplegables de equipo solo ofrecen los activos de mto-resources, y el que ya tenía la orden se ve aunque ya no se ofrezca', async () => {
        const local = {id: 'local-1', code: 'L-01', name: 'Local de antes', active: true, executionPackageIds: [3], audit: null}
        const retired = {id: 'ret-1', code: 'R-01', name: 'Retirado', active: false, synchronizedFromResources: true, executionPackageIds: [3]}
        const {user} = await openOrder(loginAs('mantenimiento.tecnico'), order({status: 'PLANNED', team: {id: 'local-1', code: 'L-01', name: 'Local de antes'}}),
            {teams: [...TEAMS, local, retired]})

        await user.click(screen.getByRole('button', {name: 'Asignar'}))
        const dialog = await screen.findByRole('dialog', {name: 'Asignar MO-000001'})
        await user.click(within(dialog).getByRole('combobox', {name: 'Equipo'}))
        expect((await screen.findAllByRole('option')).map((option) => option.textContent))
            .toEqual(['L-01 - Local de antes (ya no se ofrece)', 'EQ-01 - Brigada norte'])
    })

    it('la persona de una orden se elige entre las activas de Recursos con usuario, y viaja su usuario; sin resources-read, texto', async () => {
        const people = []
        server.use(http.get('/api/resources/people', ({request}) => {
            people.push(new URL(request.url))
            return HttpResponse.json({content: [
                {id: 'p1', code: 'PER-000003', fullName: 'Yossi Cohen', username: 'equipo.jefe', category: 'TEAM_LEADER', active: true},
                {id: 'p2', code: 'PER-000011', fullName: 'Lineman Uno', username: null, category: 'WORKER', active: true},
            ], page: {number: 0, size: 50, totalElements: 2, totalPages: 1}})
        }))
        const assigns = recordWrites('post', `${BASE}/orders/${ORDER1}/assign`, (_body, count) => (count === 1
            ? maintenanceError(400, 'VAL-001', 'assignedUser: no active person of mto-resources has the username equipo.jefe')
            : HttpResponse.json(order({status: 'ASSIGNED'}))))
        const first = await openOrder(loginAs('mantenimiento.tecnico'), order({status: 'PLANNED', team: null, assignedUser: 'de.antes'}))

        await first.user.click(screen.getByRole('button', {name: 'Asignar'}))
        const dialog = await screen.findByRole('dialog', {name: 'Asignar MO-000001'})
        // Lo leído se ve aunque nadie lo tenga ya.
        expect(within(dialog).getByRole('combobox', {name: 'Persona'})).toHaveValue('de.antes')
        await first.user.click(within(dialog).getByRole('combobox', {name: 'Persona'}))
        await first.user.click(await screen.findByRole('option', {name: 'PER-000003 · Yossi Cohen (equipo.jefe)'}))
        expect(screen.queryByRole('option', {name: /Lineman Uno/})).not.toBeInTheDocument()
        expect(people.at(-1).searchParams.get('active')).toBe('true')
        await first.user.click(within(dialog).getByRole('button', {name: 'Asignar'}))

        await waitFor(() => expect(assigns.map((write) => write.body)).toEqual([{assignedUser: 'equipo.jefe'}]))
        // El 400 VAL-001 de la persona cae en su campo, con el diálogo abierto.
        expect(await within(dialog).findByText('no active person of mto-resources has the username equipo.jefe')).toBeInTheDocument()
        expect(screen.getByRole('dialog', {name: 'Asignar MO-000001'})).toBeInTheDocument()
        first.unmount()

        const plain = await openOrder(sessionWith([P.MAINTENANCE_READ, P.MAINTENANCE_WRITE]), order({status: 'PLANNED', team: null, assignedUser: null}))
        await plain.user.click(screen.getByRole('button', {name: 'Asignar'}))
        const free = await screen.findByRole('dialog', {name: 'Asignar MO-000001'})
        await typeInto(plain.user, free, 'Persona', ' quien.sea ')
        await plain.user.click(within(free).getByRole('button', {name: 'Asignar'}))
        await waitFor(() => expect(assigns.at(-1).body).toEqual({assignedUser: 'quien.sea'}))
        expect(plain.requests.some((url) => url.pathname.startsWith('/api/resources'))).toBe(false)
    })

    it('la persona de una tarea se elige como la de la orden, sin quien tiene el usuario desactivado; su rechazo cae en su campo; sin resources-read, texto', async () => {
        server.use(http.get('/api/resources/people', () => HttpResponse.json({content: [
            {id: 'p1', code: 'PER-000003', fullName: 'Yossi Cohen', username: 'equipo.jefe', category: 'TEAM_LEADER', active: true, userEnabled: true},
            {id: 'p2', code: 'PER-000011', fullName: 'Lineman Uno', username: 'lineman.uno', category: 'WORKER', active: true, userEnabled: false},
            {id: 'p3', code: 'PER-000012', fullName: 'Lineman Dos', username: 'lineman.dos', category: 'WORKER', active: true, userEnabled: null},
            // Un servicio anterior no manda la clave: se ofrece.
            {id: 'p4', code: 'PER-000013', fullName: 'Lineman Tres', username: 'lineman.tres', category: 'WORKER', active: true},
        ], page: {number: 0, size: 50, totalElements: 4, totalPages: 1}})))
        const creates = recordWrites('post', `${BASE}/orders/${ORDER1}/tasks`, (_body, count) => (count === 1
            ? maintenanceError(400, 'VAL-001', 'assignedUser: the user equipo.jefe of PER-000003 is disabled in Keycloak (Usuarios): it cannot sign in')
            : HttpResponse.json(task(TASK2, 3, 'PENDING'), {status: 201})))
        const patches = recordWrites('patch', `${BASE}/orders/${ORDER1}/tasks/${TASK1}`, () => HttpResponse.json(task(TASK1, 1, 'PENDING')))
        const first = await openOrder(loginAs('mantenimiento.tecnico'), order({status: 'DRAFT'}),
            {tasks: {[ORDER1]: [{...task(TASK1, 1, 'PENDING'), assignedUser: 'de.antes'}]}})

        await first.user.click(await screen.findByRole('button', {name: 'Añadir tarea'}))
        const add = await screen.findByRole('dialog', {name: 'Nueva tarea en MO-000001'})
        // El «vacía: el jefe del equipo» es de la orden: en una tarea, vacía es nadie.
        expect(add).not.toHaveTextContent('el jefe del equipo')
        await typeInto(first.user, add, 'Descripción', 'Revisar la ménsula')
        await first.user.click(within(add).getByRole('combobox', {name: 'Asignada a'}))
        await waitFor(() => expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
            'PER-000003 · Yossi Cohen (equipo.jefe)', 'PER-000012 · Lineman Dos (lineman.dos)', 'PER-000013 · Lineman Tres (lineman.tres)']))
        await first.user.click(screen.getByRole('option', {name: 'PER-000003 · Yossi Cohen (equipo.jefe)'}))
        await first.user.click(within(add).getByRole('button', {name: 'Guardar'}))

        await waitFor(() => expect(creates.map((write) => write.body)).toEqual([{description: 'Revisar la ménsula', assignedUser: 'equipo.jefe'}]))
        // El 400 VAL-001 de la persona cae en su campo, con el diálogo abierto.
        expect(await within(add).findByText('the user equipo.jefe of PER-000003 is disabled in Keycloak (Usuarios): it cannot sign in')).toBeInTheDocument()
        expect(screen.getByRole('dialog', {name: 'Nueva tarea en MO-000001'})).toBeInTheDocument()
        await first.user.click(within(add).getByRole('button', {name: 'Cancelar'}))

        // Lo leído se ve aunque nadie lo tenga ya, y sin tocarlo no viaja.
        await first.user.click(screen.getByRole('button', {name: 'Modificar la tarea 1'}))
        const edit = await screen.findByRole('dialog', {name: 'Tarea 1 de MO-000001'})
        expect(within(edit).getByRole('combobox', {name: 'Asignada a'})).toHaveValue('de.antes')
        await typeInto(first.user, edit, 'Notas', 'Falta la llave')
        await first.user.click(within(edit).getByRole('button', {name: 'Guardar'}))
        await waitFor(() => expect(patches.map((write) => write.body)).toEqual([{notes: 'Falta la llave', version: 2}]))
        first.unmount()

        const plain = await openOrder(sessionWith([P.MAINTENANCE_READ, P.MAINTENANCE_WRITE]), order({status: 'DRAFT'}))
        await plain.user.click(await screen.findByRole('button', {name: 'Añadir tarea'}))
        const free = await screen.findByRole('dialog', {name: 'Nueva tarea en MO-000001'})
        await typeInto(plain.user, free, 'Descripción', 'Revisar la ménsula')
        await typeInto(plain.user, free, 'Asignada a', ' quien.sea ')
        await plain.user.click(within(free).getByRole('button', {name: 'Guardar'}))
        await waitFor(() => expect(creates.at(-1).body).toEqual({description: 'Revisar la ménsula', assignedUser: 'quien.sea'}))
        expect(plain.requests.some((url) => url.pathname.startsWith('/api/resources'))).toBe(false)
    })

    it('el editor vacía lo que se vació, con la versión leída, y una versión vieja pide recargar con el diálogo abierto', async () => {
        const patches = recordWrites('patch', `${BASE}/orders/${ORDER1}`, () => maintenanceError(409, 'CON-001',
            'Maintenance order MO-000001 was changed by someone else'))
        const {user} = await openOrder(loginAs('mantenimiento.tecnico'), order({status: 'DRAFT'}))

        await user.click(screen.getByRole('button', {name: 'Modificar'}))
        const dialog = await screen.findByRole('dialog', {name: 'Modificar MO-000001'})
        await user.clear(within(dialog).getByRole('textbox', {name: 'Prevista'}))
        await choose(user, dialog, 'Equipo', 'EQ-01 - Brigada norte')
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))

        await waitFor(() => expect(patches).toHaveLength(1))
        expect(patches[0]).toEqual({body: {plannedDate: null, teamId: null, version: 3}, contentType: MERGE_PATCH})
        expect(await screen.findByText('Conflicto con otro cambio: recarga y vuelve a intentarlo.')).toBeInTheDocument()
        expect(screen.getByRole('dialog', {name: 'Modificar MO-000001'})).toBeInTheDocument()
    })

    it('sin stock-read el editor no ofrece el proyecto de almacén, no lo nombra y no lo manda a vaciar', async () => {
        const withProject = order({status: 'DRAFT', stockProjectId: '3c3c3c3c-0000-4000-8000-000000000057'})
        const patches = recordWrites('patch', `${BASE}/orders/${ORDER1}`, () => HttpResponse.json(withProject))
        const {user, requests} = await openOrder(sessionWith([P.MAINTENANCE_READ, P.MAINTENANCE_WRITE, P.CONFIG_READ]), withProject)

        expect(screen.getByLabelText('Resumen de la orden')).toHaveTextContent('Proyecto de almacén: #3c3c3c3c')
        await user.click(screen.getByRole('button', {name: 'Modificar'}))
        const dialog = await screen.findByRole('dialog', {name: 'Modificar MO-000001'})
        expect(within(dialog).queryByRole('combobox', {name: 'Proyecto de almacén'})).not.toBeInTheDocument()
        await choose(user, dialog, 'Prioridad', 'Crítica')
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))

        await waitFor(() => expect(patches.map((write) => write.body)).toEqual([{priority: 'CRITICAL', version: 3}]))
        expect(requests.some((url) => url.pathname.startsWith('/api/stock'))).toBe(false)
    })

    it('en curso solo cambia lo que el servicio admite, y completar con force pide supervise', async () => {
        const running = order({status: 'IN_PROGRESS'})
        const patches = recordWrites('patch', `${BASE}/orders/${ORDER1}`, () => HttpResponse.json(running))
        const completes = recordWrites('post', `${BASE}/orders/${ORDER1}/complete`, () => HttpResponse.json(order({status: 'COMPLETED'})))
        const technician = await openOrder(loginAs('mantenimiento.tecnico'), running)

        await technician.user.click(screen.getByRole('button', {name: 'Modificar'}))
        const dialog = await screen.findByRole('dialog', {name: 'Modificar MO-000001'})
        expect(dialog).toHaveTextContent('La orden está en curso: ya solo se cambian la descripción, la prioridad y las notas de cierre.')
        expect(within(dialog).queryByRole('textbox', {name: 'Título'})).not.toBeInTheDocument()
        await choose(technician.user, dialog, 'Prioridad', 'Crítica')
        await technician.user.click(within(dialog).getByRole('button', {name: 'Guardar'}))
        await waitFor(() => expect(patches.map((write) => write.body)).toEqual([{priority: 'CRITICAL', version: 3}]))

        await technician.user.click(screen.getByRole('button', {name: 'Completar'}))
        const complete = await screen.findByRole('dialog', {name: 'Completar MO-000001'})
        expect(within(complete).queryByRole('checkbox', {name: /Completar aunque haya líneas/})).not.toBeInTheDocument()
        await technician.user.click(within(complete).getByRole('button', {name: 'Completar'}))
        await waitFor(() => expect(completes.map((write) => write.body)).toEqual([{}]))
        technician.unmount()

        const manager = await openOrder(loginAs('mantenimiento.responsable'), running)
        await manager.user.click(screen.getByRole('button', {name: 'Completar'}))
        const forced = await screen.findByRole('dialog', {name: 'Completar MO-000001'})
        await manager.user.click(within(forced).getByRole('checkbox', {name: /Completar aunque haya líneas/}))
        await typeInto(manager.user, forced, 'Notas de cierre', 'Sin incidencias')
        await manager.user.click(within(forced).getByRole('button', {name: 'Completar'}))
        await waitFor(() => expect(completes.map((write) => write.body)).toEqual([{}, {closingNotes: 'Sin incidencias', force: true}]))
    })

    it('completar con líneas sin sincronizar dice qué hacer según quién lo pide', async () => {
        recordWrites('post', `${BASE}/orders/${ORDER1}/complete`, () => maintenanceError(409, 'MAT-001',
            'Order MO-000001 has material lines not synchronized with stock'))
        const {user} = await openOrder(loginAs('mantenimiento.tecnico'), order({status: 'IN_PROGRESS'}))

        await user.click(screen.getByRole('button', {name: 'Completar'}))
        await user.click(within(await screen.findByRole('dialog', {name: 'Completar MO-000001'})).getByRole('button', {name: 'Completar'}))
        expect(await screen.findByText(/o pide a quien supervisa que la complete igualmente\./)).toBeInTheDocument()
        expect(screen.getByRole('dialog', {name: 'Completar MO-000001'})).toBeInTheDocument()
    })

    describe('una generación larga', () => {
        const OPERATION = '3c3c3c3c-0000-4000-8000-0000000000c1'
        afterEach(() => vi.useRealTimers())

        /** El POST con Prefer, que contesta 202 con la operación, y GET /operations/{id}, que contesta lo que diga state(). */
        function serveGeneration(state) {
            const posts = []
            const asked = []
            server.use(
                http.post(`${BASE}/orders/${ORDER1}/tasks/generate`, async ({request}) => {
                    posts.push({prefer: request.headers.get('prefer'), body: await request.json()})
                    return HttpResponse.json({id: OPERATION, kind: 'GENERATE_TASKS', scope: 'EP-3', status: 'QUEUED'},
                        {status: 202, headers: {Location: `/api/v1/maintenance/operations/${OPERATION}`, 'Preference-Applied': 'respond-async'}})
                }),
                http.get(`${BASE}/operations/:id`, ({params}) => {
                    asked.push(params.id)
                    return HttpResponse.json(state())
                }),
            )
            return {posts, asked}
        }

        it('se sigue en el diálogo cada 2 s hasta su resultado, que dice lo mismo que la llamada síncrona y relee las tareas', async () => {
            vi.useFakeTimers({shouldAdvanceTime: true})
            let current = {id: OPERATION, status: 'RUNNING'}
            const {posts, asked} = serveGeneration(() => current)
            const {user, requests} = await openOrder(loginAs('mantenimiento.tecnico'), order({status: 'DRAFT'}), {tasks: {[ORDER1]: []}})

            await user.click(await screen.findByRole('button', {name: 'Generar tareas'}))
            const dialog = await screen.findByRole('dialog', {name: 'Generar tareas de MO-000001'})
            await user.click(within(dialog).getByRole('button', {name: 'Generar'}))
            await waitFor(() => expect(within(dialog).getByRole('status')).toHaveTextContent(
                'La generación sigue en el servicio (en marcha): se comprueba cada 2 s. Si cierras el diálogo, continúa allí.'))
            expect(posts).toEqual([{prefer: GENERATION_PREFER, body: {}}])
            expect(asked).toEqual([OPERATION])
            expect(within(dialog).getByRole('button', {name: 'Generar'})).toBeDisabled()
            const taskReads = readsOf(requests, `${BASE}/orders/${ORDER1}/tasks`).length

            current = {id: OPERATION, status: 'SUCCEEDED', resultStatus: 200, result: {createdTasks: 412, skippedProfiles: 0, totalTasks: 412,
                estimatedMinutes: 6000, estimatedShifts: 12}}
            await act(() => vi.advanceTimersByTimeAsync(FOLLOW_INTERVAL_MS))
            expect(await screen.findByText('Tareas nuevas: 412; ya en la orden: 0. Total: 412, unos 6000 min en 12 turnos.')).toBeInTheDocument()
            await waitFor(() => expect(screen.queryByRole('dialog', {name: 'Generar tareas de MO-000001'})).not.toBeInTheDocument())
            await waitFor(() => expect(readsOf(requests, `${BASE}/orders/${ORDER1}/tasks`).length).toBeGreaterThan(taskReads))
            await act(() => vi.advanceTimersByTimeAsync(FOLLOW_INTERVAL_MS * 2))
            expect(asked).toHaveLength(2)
        })

        it('si la primera pregunta por la operación falla, se sigue preguntando cada 2 s hasta su resultado', async () => {
            vi.useFakeTimers({shouldAdvanceTime: true})
            let asks = 0
            serveGeneration(() => ({id: OPERATION, status: 'SUCCEEDED', resultStatus: 200, result: {createdTasks: 3, skippedProfiles: 0,
                totalTasks: 3, estimatedMinutes: 60, estimatedShifts: 1}}))
            server.use(http.get(`${BASE}/operations/:id`, () => {
                asks += 1
                return asks === 1
                    ? HttpResponse.json({status: 503, error: 'SERVICE_UNAVAILABLE', message: 'down'}, {status: 503})
                    : HttpResponse.json({id: OPERATION, status: 'SUCCEEDED', resultStatus: 200, result: {createdTasks: 3,
                        skippedProfiles: 0, totalTasks: 3, estimatedMinutes: 60, estimatedShifts: 1}})
            }))
            const {user} = await openOrder(loginAs('mantenimiento.tecnico'), order({status: 'DRAFT'}), {tasks: {[ORDER1]: []}})

            await user.click(await screen.findByRole('button', {name: 'Generar tareas'}))
            const dialog = await screen.findByRole('dialog', {name: 'Generar tareas de MO-000001'})
            await user.click(within(dialog).getByRole('button', {name: 'Generar'}))
            await waitFor(() => expect(asks).toBe(1))
            // Sin respuesta, la operación no está terminada: el diálogo la sigue esperando.
            expect(within(dialog).getByRole('status')).toHaveTextContent('(en cola)')

            await act(() => vi.advanceTimersByTimeAsync(FOLLOW_INTERVAL_MS))
            expect(await screen.findByText('Tareas nuevas: 3; ya en la orden: 0. Total: 3, unos 60 min en 1 turno.')).toBeInTheDocument()
            expect(asks).toBe(2)
            await waitFor(() => expect(screen.queryByRole('dialog', {name: 'Generar tareas de MO-000001'})).not.toBeInTheDocument())
        })

        it('mientras se espera la respuesta de generar, el diálogo no se cierra: ni la X ni Escape', async () => {
            let answer
            const answered = new Promise((resolve) => {
                answer = resolve
            })
            server.use(http.post(`${BASE}/orders/${ORDER1}/tasks/generate`, async () => {
                await answered
                return HttpResponse.json({createdTasks: 2, skippedProfiles: 0, totalTasks: 2, estimatedMinutes: 30, estimatedShifts: 1})
            }))
            const {user} = await openOrder(loginAs('mantenimiento.tecnico'), order({status: 'DRAFT'}), {tasks: {[ORDER1]: []}})

            await user.click(await screen.findByRole('button', {name: 'Generar tareas'}))
            const dialog = await screen.findByRole('dialog', {name: 'Generar tareas de MO-000001'})
            await user.click(within(dialog).getByRole('button', {name: 'Generar'}))
            const closeButton = within(dialog).getAllByRole('button', {name: 'Cerrar'})[0]
            await waitFor(() => expect(closeButton).toBeDisabled())
            expect(within(dialog).getByRole('button', {name: 'Volver'})).toBeDisabled()
            await user.keyboard('{Escape}')
            expect(screen.getByRole('dialog', {name: 'Generar tareas de MO-000001'})).toBeInTheDocument()

            answer()
            expect(await screen.findByText('Tareas nuevas: 2; ya en la orden: 0. Total: 2, unos 30 min en 1 turno.')).toBeInTheDocument()
            await waitFor(() => expect(screen.queryByRole('dialog', {name: 'Generar tareas de MO-000001'})).not.toBeInTheDocument())
        })

        it('una que falla dice su error con el diálogo abierto, y cerrar uno que la sigue avisa de que continúa en el servicio', async () => {
            const {posts} = serveGeneration(() => ({id: OPERATION, status: 'FAILED', error: {status: 409, errorCode: 'TRN-001',
                message: 'Order MO-000001 is COMPLETED: no tasks can be generated'}}))
            const {user} = await openOrder(loginAs('mantenimiento.tecnico'), order({status: 'DRAFT'}), {tasks: {[ORDER1]: []}})

            await user.click(await screen.findByRole('button', {name: 'Generar tareas'}))
            const dialog = await screen.findByRole('dialog', {name: 'Generar tareas de MO-000001'})
            await user.click(within(dialog).getByRole('button', {name: 'Generar'}))
            expect(await screen.findByText('El estado actual no permite esta operación. Order MO-000001 is COMPLETED: no tasks can be generated'))
                .toBeInTheDocument()
            expect(within(dialog).queryByRole('status')).not.toBeInTheDocument()
            expect(within(dialog).getByRole('button', {name: 'Generar'})).toBeEnabled()

            server.use(http.get(`${BASE}/operations/:id`, () => HttpResponse.json({id: OPERATION, status: 'RUNNING'})))
            await user.click(within(dialog).getByRole('button', {name: 'Generar'}))
            await waitFor(() => expect(within(dialog).getByRole('status')).toHaveTextContent('(en marcha)'))
            await user.click(within(dialog).getByRole('button', {name: 'Volver'}))
            expect(await screen.findByText('La generación sigue en el servicio: sus tareas aparecerán en la orden al terminar.')).toBeInTheDocument()
            expect(screen.queryByRole('dialog', {name: 'Generar tareas de MO-000001'})).not.toBeInTheDocument()
            expect(posts).toHaveLength(2)
        })

        it('mientras se sigue, «Añadir qué generar» queda deshabilitado con Previsualizar y Generar, y vuelve si la generación falla', async () => {
            vi.useFakeTimers({shouldAdvanceTime: true})
            let current = {id: OPERATION, status: 'RUNNING'}
            serveGeneration(() => current)
            const {user} = await openOrder(loginAs('mantenimiento.tecnico'), order({status: 'DRAFT'}), {tasks: {[ORDER1]: []}})

            await user.click(await screen.findByRole('button', {name: 'Generar tareas'}))
            const dialog = await screen.findByRole('dialog', {name: 'Generar tareas de MO-000001'})
            const buttons = () => ['Añadir qué generar', 'Previsualizar', 'Generar'].map((name) => within(dialog).getByRole('button', {name}))
            buttons().forEach((button) => expect(button).toBeEnabled())
            await user.click(within(dialog).getByRole('button', {name: 'Generar'}))
            await waitFor(() => expect(within(dialog).getByRole('status')).toHaveTextContent('(en marcha)'))
            buttons().forEach((button) => expect(button).toBeDisabled())
            expect(within(dialog).getAllByRole('group', {name: /^Qué generar/})).toHaveLength(1)

            current = {id: OPERATION, status: 'FAILED', error: {status: 409, errorCode: 'TRN-001', message: 'Order MO-000001 is COMPLETED'}}
            await act(() => vi.advanceTimersByTimeAsync(FOLLOW_INTERVAL_MS))
            expect(await screen.findByText('El estado actual no permite esta operación. Order MO-000001 is COMPLETED')).toBeInTheDocument()
            buttons().forEach((button) => expect(button).toBeEnabled())
        })

        it('si la operación ya no existe (404) se deja de preguntar, se dice una vez, se releen las tareas y el diálogo sigue abierto', async () => {
            vi.useFakeTimers({shouldAdvanceTime: true})
            const {posts} = serveGeneration(() => ({id: OPERATION, status: 'RUNNING'}))
            let asks = 0
            server.use(http.get(`${BASE}/operations/:id`, () => {
                asks += 1
                return asks === 1
                    ? HttpResponse.json({id: OPERATION, status: 'RUNNING'})
                    : HttpResponse.json({status: 404, error: 'NOT_FOUND', message: `Operation ${OPERATION} not found`, errorCode: 'OPS-404'},
                        {status: 404})
            }))
            const {user, requests} = await openOrder(loginAs('mantenimiento.tecnico'), order({status: 'DRAFT'}), {tasks: {[ORDER1]: []}})

            await user.click(await screen.findByRole('button', {name: 'Generar tareas'}))
            const dialog = await screen.findByRole('dialog', {name: 'Generar tareas de MO-000001'})
            await user.click(within(dialog).getByRole('button', {name: 'Generar'}))
            await waitFor(() => expect(within(dialog).getByRole('status')).toHaveTextContent('(en marcha)'))
            const taskReads = readsOf(requests, `${BASE}/orders/${ORDER1}/tasks`).length

            await act(() => vi.advanceTimersByTimeAsync(FOLLOW_INTERVAL_MS))
            const gone = 'La operación ya no existe en el servicio; comprueba las tareas de la orden.'
            expect(await screen.findByText(gone)).toBeInTheDocument()
            expect(asks).toBe(2)
            await waitFor(() => expect(readsOf(requests, `${BASE}/orders/${ORDER1}/tasks`).length).toBeGreaterThan(taskReads))
            // No se pregunta más, y el aviso no se repite.
            await act(() => vi.advanceTimersByTimeAsync(FOLLOW_INTERVAL_MS * 3))
            expect(asks).toBe(2)
            expect(screen.getAllByText(gone)).toHaveLength(1)
            // El diálogo sigue abierto y se puede usar: sin seguimiento, con sus botones.
            expect(screen.getByRole('dialog', {name: 'Generar tareas de MO-000001'})).toBeInTheDocument()
            expect(within(dialog).queryByRole('status')).not.toBeInTheDocument()
            ;['Añadir qué generar', 'Previsualizar', 'Generar'].forEach((name) => expect(within(dialog).getByRole('button', {name})).toBeEnabled())
            // Cerrarlo ya no avisa de que la generación continúa: no hay nada que seguir.
            await user.click(within(dialog).getByRole('button', {name: 'Volver'}))
            await waitFor(() => expect(screen.queryByRole('dialog', {name: 'Generar tareas de MO-000001'})).not.toBeInTheDocument())
            expect(screen.queryByText('La generación sigue en el servicio: sus tareas aparecerán en la orden al terminar.')).not.toBeInTheDocument()
            expect(posts).toHaveLength(1)
        })

        it('por encima del tope de operaciones, el 429 OPS-429 dice cuándo reintentar con el diálogo abierto', async () => {
            server.use(http.post(`${BASE}/orders/${ORDER1}/tasks/generate`, () => HttpResponse.json({status: 429, error: 'TOO_MANY_REQUESTS',
                message: 'There are already 8 background operations', errorCode: 'OPS-429'}, {status: 429, headers: {'Retry-After': '5'}})))
            const {user} = await openOrder(loginAs('mantenimiento.tecnico'), order({status: 'DRAFT'}), {tasks: {[ORDER1]: []}})

            await user.click(await screen.findByRole('button', {name: 'Generar tareas'}))
            const dialog = await screen.findByRole('dialog', {name: 'Generar tareas de MO-000001'})
            await user.click(within(dialog).getByRole('button', {name: 'Generar'}))
            expect(await screen.findByText('Hay demasiadas operaciones en marcha. Inténtalo en 5 s.')).toBeInTheDocument()
            expect(screen.getByRole('dialog', {name: 'Generar tareas de MO-000001'})).toBeInTheDocument()
        })
    })

    it('la pestaña Tareas añade, genera, modifica y cancela solo las abiertas, y cada cambio relee la cabecera', async () => {
        const draft = order({status: 'DRAFT'})
        const generates = recordWrites('post', `${BASE}/orders/${ORDER1}/tasks/generate`, () => HttpResponse.json({createdTasks: 14,
            skippedProfiles: 2, totalTasks: 16, estimatedMinutes: 720.0, estimatedShifts: 3}))
        const creates = recordWrites('post', `${BASE}/orders/${ORDER1}/tasks`, () => HttpResponse.json(task(TASK2, 3, 'PENDING'), {status: 201}))
        const patches = recordWrites('patch', `${BASE}/orders/${ORDER1}/tasks/${TASK1}`, () => HttpResponse.json(task(TASK1, 1, 'PENDING')))
        const cancels = recordWrites('post', `${BASE}/orders/${ORDER1}/tasks/${TASK1}/cancel`, () => HttpResponse.json(task(TASK1, 1, 'CANCELLED')))
        const {user, requests} = await openOrder(loginAs('mantenimiento.tecnico'), draft,
            {tasks: {[ORDER1]: [task(TASK2, 2, 'COMPLETED'), task(TASK1, 1, 'PENDING')]}})

        await waitFor(() => expect(firstColumn('Tareas de MO-000001')).toEqual(['1', '2']))
        expect(textsOf(dataRows('Tareas de MO-000001')[0]).slice(0, 7))
            .toEqual(['1', 'Perfil 12-2.27', 'PRF-0001 - 12-2.27', '12.27', 'RG-01', 'Pendiente', ''])
        expect(actionsOf(rowOf('Tareas de MO-000001', '1'))).toEqual(['Modificar la tarea 1', 'Cancelar la tarea 1'])
        expect(actionsOf(rowOf('Tareas de MO-000001', '2'))).toEqual([])

        await user.click(screen.getByRole('button', {name: 'Generar tareas'}))
        const generate = await screen.findByRole('dialog', {name: 'Generar tareas de MO-000001'})
        expect(generate).toHaveTextContent('Una tarea por cada perfil habilitado entre los KP 12.1 - 13.45 del tramo')
        await user.click(within(generate).getByRole('button', {name: 'Generar'}))
        expect(await screen.findByText('Tareas nuevas: 14; ya en la orden: 2. Total: 16, unos 720 min en 3 turnos.'))
            .toBeInTheDocument()
        expect(generates.map((write) => write.body)).toEqual([{}])

        await user.click(screen.getByRole('button', {name: 'Añadir tarea'}))
        const add = await screen.findByRole('dialog', {name: 'Nueva tarea en MO-000001'})
        await typeInto(user, add, 'Descripción', 'Revisar la ménsula')
        await choose(user, add, 'Tipos de tarea', 'RG-04 - Revisión del hilo de contacto')
        await user.click(within(add).getByRole('button', {name: 'Guardar'}))
        await waitFor(() => expect(creates.map((write) => write.body)).toEqual([{description: 'Revisar la ménsula', taskTypeCodes: ['RG-04']}]))

        await user.click(screen.getByRole('button', {name: 'Modificar la tarea 1'}))
        const edit = await screen.findByRole('dialog', {name: 'Tarea 1 de MO-000001'})
        await typeInto(user, edit, 'Notas', 'Falta la llave')
        await user.click(within(edit).getByRole('button', {name: 'Guardar'}))
        await waitFor(() => expect(patches).toEqual([{body: {notes: 'Falta la llave', version: 2}, contentType: MERGE_PATCH}]))

        await user.click(screen.getByRole('button', {name: 'Cancelar la tarea 1'}))
        const cancel = await screen.findByRole('dialog', {name: 'Cancelar la tarea 1'})
        await user.type(within(cancel).getByRole('textbox', {name: 'Motivo'}), 'Perfil desmontado')
        await user.click(within(cancel).getByRole('button', {name: 'Cancelar la tarea'}))
        await waitFor(() => expect(cancels.map((write) => write.body)).toEqual([{reason: 'Perfil desmontado'}]))
        expect(await screen.findByText('Tarea 1 cancelada')).toBeInTheDocument()
        await waitFor(() => expect(readsOf(requests, `${BASE}/orders/${ORDER1}`).length).toBeGreaterThanOrEqual(5))
    })

    it('generar con los aisladores del tramo añade una fila y manda los dos tipos de activo con la petición de siempre', async () => {
        const generates = recordWrites('post', `${BASE}/orders/${ORDER1}/tasks/generate`, () => HttpResponse.json({createdTasks: 3,
            skippedProfiles: 14, totalTasks: 19, estimatedMinutes: 810.0, estimatedShifts: 3, skippedAssets: 16}))
        const {user} = await openOrder(loginAs('mantenimiento.tecnico'), order({status: 'PLANNED'}), {tasks: {[ORDER1]: []}})

        await user.click(await screen.findByRole('button', {name: 'Generar tareas'}))
        const generate = await screen.findByRole('dialog', {name: 'Generar tareas de MO-000001'})
        expect(generate).toHaveTextContent('RG-03 y RP-02 en cada aislador (y RG-04 y RP-03 si tiene agujas); RP-07 en cada seccionador (y RP-06 si tiene motor, RG-06 si es una autoválvula)')
        await user.click(within(generate).getByRole('button', {name: 'Añadir qué generar'}))
        const second = within(generate).getByRole('group', {name: 'Qué generar 2'})
        expect(within(second).getByRole('combobox', {name: 'Activos'})).toHaveValue('Aisladores de sección')
        expect(within(second).getByRole('combobox', {name: 'Dónde'})).toHaveValue('El tramo de la orden')
        await user.click(within(generate).getByRole('button', {name: 'Generar'}))

        expect(await screen.findByText('Tareas nuevas: 3; ya en la orden: 16. Total: 19, unos 810 min en 3 turnos.')).toBeInTheDocument()
        expect(generates.map((write) => write.body)).toEqual([{assetTypes: ['PROFILE', 'SECTION_INSULATOR']}])
    })

    it('una orden mezcla los perfiles de su tramo con los aisladores de otra vía y los seccionadores del EP, y antes lo previsualiza', async () => {
        const preview = {createdTasks: 2, skippedProfiles: 0, totalTasks: 2, estimatedMinutes: 120, estimatedShifts: 1, skippedAssets: 0,
            createdByAssetType: {PROFILE: 1, SECTION_INSULATOR: 1, DISCONNECTOR: 0}, skippedInOtherOrders: 1, otherOrderCodes: ['MO-000042'],
            skippedOtherPackage: 0, skippedWithoutTaskTypes: 1, dryRun: true, assets: [
                {assetId: 'a1', code: 'PRF-0001', name: '12-2.27', type: 'PROFILE', trackId: 12, connectedTrackId: null, kp: 12.27,
                    taskTypeCodes: ['RG-01'], withChecklist: false, outcome: 'CREATE', otherOrderCode: null},
                {assetId: 'a2', code: 'SIN-0002', name: 'SI-W41', type: 'SECTION_INSULATOR', trackId: 14, connectedTrackId: 12, kp: 150,
                    taskTypeCodes: ['RG-03'], withChecklist: false, outcome: 'CREATE', otherOrderCode: null},
                {assetId: 'a3', code: 'SIN-0003', name: 'SI-W42', type: 'SECTION_INSULATOR', trackId: 14, connectedTrackId: null, kp: 180,
                    taskTypeCodes: ['RG-03'], withChecklist: false, outcome: 'IN_OTHER_ORDER', otherOrderCode: 'MO-000042'},
                {assetId: 'a4', code: 'DSC-0004', name: 'HSA-NS6', type: 'DISCONNECTOR', trackId: 12, connectedTrackId: null, kp: 12.9,
                    taskTypeCodes: [], withChecklist: false, outcome: 'NO_TASK_TYPES', otherOrderCode: null},
            ]}
        const generates = recordWrites('post', `${BASE}/orders/${ORDER1}/tasks/generate`, (body) => HttpResponse.json(body.dryRun
            ? preview
            : {...preview, dryRun: false, assets: []}))
        const {user} = await openOrder(loginAs('mantenimiento.tecnico'), order({status: 'DRAFT'}), {tasks: {[ORDER1]: []}})

        await user.click(await screen.findByRole('button', {name: 'Generar tareas'}))
        const generate = await screen.findByRole('dialog', {name: 'Generar tareas de MO-000001'})
        await user.click(within(generate).getByRole('button', {name: 'Añadir qué generar'}))
        const insulators = within(generate).getByRole('group', {name: 'Qué generar 2'})
        await choose(user, insulators, 'Dónde', 'Una vía del EP')
        await user.click(within(insulators).getByRole('combobox', {name: 'Vía'}))
        expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual(['VIA 1 (PAQ NORTE)', 'VIA 2 (PAQ NORTE)'])
        await user.click(screen.getByRole('option', {name: 'VIA 2 (PAQ NORTE)'}))
        await typeInto(user, insulators, 'Desde KP', '100')
        await typeInto(user, insulators, 'Hasta KP', '200.5')
        await user.click(within(generate).getByRole('button', {name: 'Añadir qué generar'}))
        const disconnectors = within(generate).getByRole('group', {name: 'Qué generar 3'})
        await choose(user, disconnectors, 'Activos', 'Seccionadores')
        await choose(user, disconnectors, 'Dónde', 'Todo el EP')
        await choose(user, disconnectors, 'Sus tipos de tarea', 'RG-04 - Revisión del hilo de contacto')

        await user.click(within(generate).getByRole('button', {name: 'Previsualizar'}))
        await within(generate).findByRole('table', {name: 'Lo que se generaría'})
        const lines = dataRows('Lo que se generaría')
        expect(lines.map((cells) => cells[5].textContent)).toEqual(['Se crea', 'Se crea', 'En MO-000042', 'Sin tipo de tarea: elige tipos'])
        expect(textsOf(lines[1]).slice(0, 5)).toEqual(['SIN-0002 - SI-W41', 'Aislador de sección', 'VIA 2 (PAQ NORTE)', '150', 'RG-03'])
        expect(generate).toHaveTextContent('Se crearían: 2 (perfil: 1, aislador de sección: 1, seccionador: 0); ya en la orden: 0; '
            + 'en otras órdenes: 1 (MO-000042); sin tipo de tarea: 1.')
        const selections = [
            {assetType: 'PROFILE', sectionId: ASSET_OWN},
            {assetType: 'SECTION_INSULATOR', trackId: 14, fromKp: 100, toKp: 200.5},
            {assetType: 'DISCONNECTOR', taskTypeCodes: ['RG-04']},
        ]
        expect(generates.map((write) => write.body)).toEqual([{selections, dryRun: true}])

        // Cambiar algo borra la previsualización: ya no dice lo que se pediría.
        await user.click(within(generate).getByRole('checkbox', {name: 'Con la checklist de la plantilla de cada activo'}))
        expect(within(generate).queryByRole('table', {name: 'Lo que se generaría'})).not.toBeInTheDocument()

        await user.click(within(generate).getByRole('button', {name: 'Generar'}))
        expect(await screen.findByText(/^Tareas nuevas: 2 \(perfil: 1, aislador de sección: 1, seccionador: 0\)/)).toBeInTheDocument()
        expect(generates.map((write) => write.body)[1]).toEqual({withChecklist: true, selections})
    })

    it('una orden sobre un aislador también genera, desde todo su EP, y lo que falta en una fila se dice antes de llamar', async () => {
        const generates = recordWrites('post', `${BASE}/orders/${ORDER1}/tasks/generate`, () => maintenanceError(400, 'REQ-VALIDATION',
            'selections[0].sectionId: TS-0009 is not in the execution package of order MO-000001; it goes in another order'))
        const onInsulator = order({status: 'DRAFT', asset: {id: ASSET_SYNCED, code: 'SIN-0001', name: 'SI-W31', type: 'SECTION_INSULATOR',
            trackId: 12, connectedTrackId: 14, startKp: 12.5, endKp: 12.6, sectioning: null, enabled: true}})
        const {user} = await openOrder(loginAs('mantenimiento.tecnico'), onInsulator, {tasks: {[ORDER1]: []},
            assets: [ownSection(ASSET_OWN, 'TS-0001', true)]})

        await user.click(await screen.findByRole('button', {name: 'Generar tareas'}))
        const generate = await screen.findByRole('dialog', {name: 'Generar tareas de MO-000001'})
        expect(generate).not.toHaveTextContent('Una tarea por cada perfil habilitado')
        const first = within(generate).getByRole('group', {name: 'Qué generar 1'})
        expect(within(first).getByRole('combobox', {name: 'Dónde'})).toHaveValue('Todo el EP')
        await user.click(within(first).getByRole('combobox', {name: 'Dónde'}))
        expect(screen.getAllByRole('option').map((option) => option.textContent))
            .toEqual(['Otro tramo del EP', 'Una vía del EP', 'Una estación del EP', 'Todo el EP', 'Activos elegidos'])
        await user.click(screen.getByRole('option', {name: 'Otro tramo del EP'}))

        await user.click(within(generate).getByRole('button', {name: 'Previsualizar'}))
        expect(within(first).getByText('Elige un tramo')).toBeInTheDocument()
        expect(generates).toEqual([])

        await user.click(within(first).getByRole('combobox', {name: 'Tramo'}))
        await user.click(await screen.findByRole('option', {name: 'TS-0001 - Tramo TS-0001'}))
        await user.click(within(generate).getByRole('button', {name: 'Generar'}))
        await waitFor(() => expect(generates.map((write) => write.body)).toEqual([{selections: [{assetType: 'PROFILE', sectionId: ASSET_OWN}]}]))
        expect(await screen.findByText(/is not in the execution package of order MO-000001/)).toBeInTheDocument()
        expect(screen.getByRole('dialog', {name: 'Generar tareas de MO-000001'})).toBeInTheDocument()
    })

    it('una orden sin EP solo genera su tramo, con la petición de siempre y sin tipos por fila', async () => {
        const generates = recordWrites('post', `${BASE}/orders/${ORDER1}/tasks/generate`, () => HttpResponse.json({createdTasks: 2,
            skippedProfiles: 0, totalTasks: 2, estimatedMinutes: 60, estimatedShifts: 1, skippedAssets: 0}))
        const {user} = await openOrder(loginAs('mantenimiento.tecnico'), order({status: 'DRAFT', executionPackageId: null}), {tasks: {[ORDER1]: []}})

        await user.click(await screen.findByRole('button', {name: 'Generar tareas'}))
        const generate = await screen.findByRole('dialog', {name: 'Generar tareas de MO-000001'})
        expect(generate).toHaveTextContent('La orden no tiene EP: solo genera su tramo')
        await user.click(within(generate).getByRole('button', {name: 'Añadir qué generar'}))
        const second = within(generate).getByRole('group', {name: 'Qué generar 2'})
        await choose(user, second, 'Activos', 'Seccionadores')
        await user.click(within(second).getByRole('combobox', {name: 'Dónde'}))
        expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual(['El tramo de la orden'])
        await user.keyboard('{Escape}')
        expect(within(generate).queryByRole('combobox', {name: 'Sus tipos de tarea'})).not.toBeInTheDocument()
        await user.click(within(generate).getByRole('button', {name: 'Generar'}))
        await waitFor(() => expect(generates.map((write) => write.body)).toEqual([{assetTypes: ['PROFILE', 'DISCONNECTOR']}]))
    })

    it('el checklist de una tarea abierta guarda cada punto con su versión y se repinta con lo que devuelve el servicio', async () => {
        const withChecklist = task(TASK1, 1, 'PENDING', {checkItems: [checkItem()]})
        const items = recordWrites('patch', `${BASE}/orders/${ORDER1}/tasks/${TASK1}/check-items/${ITEM1}`, () => HttpResponse.json({
            ...withChecklist, checkItems: [checkItem({measuredValue: 5800, itemResult: 'DEFECT', outOfRange: true, version: 2})],
        }))
        const {user} = await openOrder(loginAs('mantenimiento.tecnico'), order({status: 'IN_PROGRESS'}), {tasks: {[ORDER1]: [withChecklist]}})

        await user.click(await screen.findByRole('button', {name: 'Checklist de la tarea 1'}))
        const dialog = await screen.findByRole('dialog', {name: 'Checklist de la tarea 1'})
        const point = within(dialog).getByRole('group', {name: 'Punto P-01'})
        expect(point).toHaveTextContent('P-01 Altura del hilo (5300 - 5700 mm)')
        await typeInto(user, point, 'Medida', '5800')
        await choose(user, point, 'Resultado', 'Defecto')
        await user.click(within(point).getByRole('button', {name: 'Guardar P-01'}))

        expect(await screen.findByText('Guardado P-01')).toBeInTheDocument()
        expect(items).toEqual([{body: {measuredValue: 5800, itemResult: 'DEFECT', version: 1}, contentType: MERGE_PATCH}])
        expect(await within(dialog).findByText('Fuera de rango')).toBeInTheDocument()
    })

    it('una medida que no es un número no llega al servicio: viajaría vacía y borraría la guardada', async () => {
        const withChecklist = task(TASK1, 1, 'PENDING', {checkItems: [checkItem({measuredValue: 5400})]})
        const items = recordWrites('patch', `${BASE}/orders/${ORDER1}/tasks/${TASK1}/check-items/${ITEM1}`, () => HttpResponse.json(withChecklist))
        const {user} = await openOrder(loginAs('mantenimiento.tecnico'), order({status: 'IN_PROGRESS'}), {tasks: {[ORDER1]: [withChecklist]}})

        await user.click(await screen.findByRole('button', {name: 'Checklist de la tarea 1'}))
        const dialog = await screen.findByRole('dialog', {name: 'Checklist de la tarea 1'})
        const point = within(dialog).getByRole('group', {name: 'Punto P-01'})
        await typeInto(user, point, 'Medida', '5,4')
        await typeInto(user, point, 'Tras el ajuste', '5300.0001')
        await user.click(within(point).getByRole('button', {name: 'Guardar P-01'}))
        expect(await within(point).findAllByText('Un número con punto decimal y hasta tres decimales, como 5250.5')).toHaveLength(2)
        expect(items).toHaveLength(0)

        await typeInto(user, point, 'Medida', '5450')
        await typeInto(user, point, 'Tras el ajuste', '')
        await user.click(within(point).getByRole('button', {name: 'Guardar P-01'}))
        await waitFor(() => expect(items).toHaveLength(1))
        expect(items[0].body).toEqual({measuredValue: 5450, version: 1})
    })

    it('la pestaña Estados se pide al abrirla y nombra los estados', async () => {
        const {user, requests} = await openOrder(loginAs('mantenimiento.lector'), order(), {history: {[ORDER1]: [
            {id: 'h1', previousStatus: null, newStatus: 'DRAFT', changedAt: '2026-09-20T08:00:00Z', changedBy: 'mantenimiento.tecnico',
                comment: 'Order created'},
            {id: 'h2', previousStatus: 'DRAFT', newStatus: 'PLANNED', changedAt: '2026-09-21T08:00:00Z', changedBy: 'mantenimiento.tecnico',
                comment: null},
        ]}})
        expect(readsOf(requests, `${BASE}/orders/${ORDER1}/history`)).toHaveLength(0)

        await user.click(screen.getByRole('tab', {name: 'Estados'}))
        await waitFor(() => expect(dataRows('Estados de MO-000001')).toHaveLength(2))
        expect(textsOf(dataRows('Estados de MO-000001')[0]).slice(1)).toEqual(['', 'Borrador', 'mantenimiento.tecnico', 'Order created'])
        expect(textsOf(dataRows('Estados de MO-000001')[1])[2]).toBe('Planificada')
    })

    it('el historial de una orden dice cómo quedó en cada revisión', async () => {
        const {user} = await openOrder(loginAs('mantenimiento.lector'), order(), {revisions: {[ORDER1]: [
            revision(4, 'UPDATED', 'mantenimiento.tecnico', 'HTTP', order())]}})

        await user.click(screen.getByRole('button', {name: 'Historial'}))
        await waitFor(() => expect(dataRows('Historial de MO-000001')).toHaveLength(1))
        expect(textsOf(dataRows('Historial de MO-000001')[0]))
            .toContain('Revisión tramo 12 · Planificada · prioridad Alta · plan 14/09/2026 · EQ-01 · mantenimiento.tecnico')
    })

    it('la ficha de una orden marca «Órdenes» en el menú', async () => {
        await openOrder(loginAs('mantenimiento.lector'), order())
        const menu = within(screen.getByRole('navigation', {name: 'Menú principal'}))
        expect(menu.getByRole('link', {name: 'Órdenes'})).toHaveAttribute('aria-current', 'page')
    })
})

const MAT1 = '3c3c3c3c-0000-4000-8000-000000000041'
const WH1 = '3c3c3c3c-0000-4000-8000-000000000042'
const LINE_RESERVED = '3c3c3c3c-0000-4000-8000-000000000051'
const LINE_FAILED = '3c3c3c3c-0000-4000-8000-000000000052'
const LINE_CONSUMED = '3c3c3c3c-0000-4000-8000-000000000053'
const PROJECT = '3c3c3c3c-0000-4000-8000-000000000054'
const OTHER_PROJECT = '3c3c3c3c-0000-4000-8000-000000000055'
const LINE_REJECTED = '3c3c3c3c-0000-4000-8000-000000000056'
const LINE_OUTPUT = '3c3c3c3c-0000-4000-8000-000000000058'
const REJECTION = "mto-stock rejected 'reserve' with 422 WH-001: Warehouse WH-000 is inactive"
const STOCK_CATALOGUES = Object.freeze({
    materials: [{id: MAT1, code: 'MAT-001', name: 'Péndola', unitOfMeasure: 'ud', minimumStockLevel: null, active: true}],
    warehouses: [{id: WH1, code: 'WH-000', name: 'Central', active: true}],
    projects: [
        {id: PROJECT, code: 'EP-3', name: 'Paquete norte', active: true, sourceService: 'mto-configuration', synchronizedFromMasterData: true},
        {id: OTHER_PROJECT, code: 'EP-5', name: 'Paquete sur', active: true, sourceService: 'mto-configuration', synchronizedFromMasterData: true},
    ],
})

/** Una línea de material como la del backoffice: cuatro péndolas del almacén central. */
function line(id, status, extra = {}) {
    return {
        id, orderId: ORDER1, taskId: null, materialId: MAT1, materialCode: 'MAT-001', materialDescriptionSnapshot: 'Péndola', warehouseId: WH1,
        plannedQuantity: 4, consumedQuantity: status === 'CONSUMED' ? 4 : 0, unit: 'ud', allowOverConsumption: false,
        stockReservationId: status === 'RESERVED' || status === 'CONSUMED' ? '3c3c3c3c-0000-4000-8000-000000000099' : null,
        stockSyncStatus: status, stockSyncError: {FAILED: 'Stock service unavailable', REJECTED: REJECTION}[status] ?? null,
        stockRequestInDoubt: null, version: 2, audit: null, ...extra,
    }
}

/** Una línea fallida que mandó esa petición al almacén y se quedó sin respuesta. */
function inDoubt(id, request) {
    return line(id, 'FAILED', {stockSyncError: `${request === 'OUTPUT' ? 'consume' : 'reserve'}: Read timed out`, stockRequestInDoubt: request})
}

const MATERIALS = 'Materiales de MO-000001'
const PENDOLA = 'MAT-001 - Péndola'

/** Abre la ficha de una orden en la pestaña Materiales, con la tarea 1 y los catálogos de mto-stock. */
async function openMaterials(session, current, lines, options = {}) {
    const view = await openOrder(session, current, {tasks: {[ORDER1]: [task(TASK1, 1, 'PENDING')]}, materials: {[ORDER1]: lines},
        stock: STOCK_CATALOGUES, ...options})
    await view.user.click(screen.getByRole('tab', {name: 'Materiales'}))
    const expected = typeof lines === 'function' ? lines(1).length : lines.length
    if (expected > 0) {
        await waitFor(() => expect(dataRows(MATERIALS)).toHaveLength(expected))
    } else {
        await screen.findByText('La orden no tiene materiales.')
    }
    return view
}

/** El texto del tooltip de un estado, al pasar por encima. */
async function tooltipOf(user, element) {
    await user.hover(element)
    const tooltip = await screen.findByRole('tooltip')
    const text = tooltip.textContent
    await user.unhover(element)
    await waitFor(() => expect(screen.queryByRole('tooltip')).not.toBeInTheDocument())
    return text
}

describe('las líneas de material', () => {
    it('la pestaña enseña cada línea con su almacén y ofrece lo que admite cada una', async () => {
        const {user, requests, unmount} = await openMaterials(loginAs('mantenimiento.responsable'), order({status: 'PLANNED'}), [
            line(LINE_RESERVED, 'RESERVED', {taskId: TASK1}), line(LINE_FAILED, 'FAILED'), line(LINE_CONSUMED, 'CONSUMED'),
            line(LINE_REJECTED, 'REJECTED'),
        ])

        await waitFor(() => expect(textsOf(dataRows(MATERIALS)[0]).slice(0, 5)).toEqual([PENDOLA, 'WH-000 - Central', '4 ud', '0 ud', 'Tarea 1']))
        expect(readsOf(requests, `${STOCK}/warehouses/${WH1}`)).toHaveLength(1)
        expect(textsOf(dataRows(MATERIALS)[1])[5]).toBe('Fallida')
        expect(await tooltipOf(user, within(dataRows(MATERIALS)[1][5]).getByText('Fallida'))).toBe('Stock service unavailable')
        expect(textsOf(dataRows(MATERIALS)[2])[5]).toBe('Consumida')
        expect(await tooltipOf(user, within(dataRows(MATERIALS)[3][5]).getByText('Rechazada'))).toBe(REJECTION)

        const rows = rowElements(MATERIALS)
        expect(actionsOf(rows[0])).toEqual([`Modificar ${PENDOLA}`, `Comprobar la reserva de ${PENDOLA} en el almacén`, `Quitar ${PENDOLA}`])
        expect(actionsOf(rows[1])).toEqual([`Modificar ${PENDOLA}`, `Sincronizar ${PENDOLA} con el almacén`, `Quitar ${PENDOLA}`])
        expect(actionsOf(rows[2])).toEqual([])
        expect(actionsOf(rows[3])).toEqual([`Modificar ${PENDOLA}`, `Sincronizar ${PENDOLA} con el almacén`, `Quitar ${PENDOLA}`])
        expect(screen.getByRole('button', {name: 'Añadir material'})).toBeInTheDocument()
        unmount()

        await openMaterials(loginAs('mantenimiento.lector'), order({status: 'PLANNED'}), [line(LINE_FAILED, 'FAILED')])
        expect(actionsOf(rowElements(MATERIALS)[0])).toEqual([])
        expect(screen.queryByRole('button', {name: 'Añadir material'})).not.toBeInTheDocument()
    })

    it('una línea se registra desde el almacén, y de una reservada solo cambia lo consumido', async () => {
        const reserved = line(LINE_RESERVED, 'RESERVED', {taskId: TASK1})
        const posts = recordWrites('post', `${BASE}/orders/${ORDER1}/materials`, () => HttpResponse.json(reserved, {status: 201}))
        const patches = recordWrites('patch', `${BASE}/orders/${ORDER1}/materials/${LINE_RESERVED}`, () => HttpResponse.json(reserved))
        const {user, requests, unmount} = await openMaterials(loginAs('mantenimiento.tecnico'), order({status: 'PLANNED'}), [reserved])

        await user.click(screen.getByRole('button', {name: 'Añadir material'}))
        const add = await screen.findByRole('dialog', {name: 'Nuevo material en MO-000001'})
        expect(add).toHaveTextContent('La orden ya está planificada: la línea se reserva al momento en el almacén.')
        await choose(user, add, 'Material', PENDOLA)
        await choose(user, add, 'Almacén', 'WH-000 - Central')
        expect(readsOf(requests, `${STOCK}/materials`).length).toBeGreaterThan(0)
        expect(readsOf(requests, `${STOCK}/materials`).every((url) => param(url, 'active') === 'true')).toBe(true)
        expect(readsOf(requests, `${STOCK}/warehouses`).every((url) => param(url, 'active') === 'true')).toBe(true)
        await typeInto(user, add, 'Previsto', '4')
        await choose(user, add, 'Tarea', '1 · Perfil 12-2.27')
        await user.click(within(add).getByRole('button', {name: 'Guardar'}))
        await waitFor(() => expect(posts.map((write) => write.body))
            .toEqual([{materialId: MAT1, warehouseId: WH1, plannedQuantity: 4, unit: 'ud', taskId: TASK1}]))
        expect(await screen.findByText('MAT-001 añadido a MO-000001')).toBeInTheDocument()

        await user.click(screen.getByRole('button', {name: `Modificar ${PENDOLA}`}))
        const edit = await screen.findByRole('dialog', {name: `Modificar ${PENDOLA}`})
        expect(within(edit).getByRole('textbox', {name: 'Previsto'})).toHaveAttribute('readonly')
        expect(edit).toHaveTextContent('Tiene reserva en el almacén: para cambiar lo previsto, quita la línea y regístrala de nuevo')
        await typeInto(user, edit, 'Consumido', '3')
        await user.click(within(edit).getByRole('button', {name: 'Guardar'}))
        await waitFor(() => expect(patches).toEqual([{body: {consumedQuantity: 3, version: 2}, contentType: MERGE_PATCH}]))
        unmount()

        const withoutStock = await openMaterials(sessionWith([P.MAINTENANCE_READ, P.MAINTENANCE_WRITE, P.CONFIG_READ]), order({status: 'PLANNED'}),
            [reserved])
        expect(screen.queryByRole('button', {name: 'Añadir material'})).not.toBeInTheDocument()
        expect(screen.getByText('Añadir materiales pide leer el almacén (stock-read).')).toBeInTheDocument()
        expect(textsOf(dataRows(MATERIALS)[0])[1]).toBe('#3c3c3c3c')
        expect(withoutStock.requests.some((url) => url.pathname.startsWith(STOCK))).toBe(false)
    })

    it('el alta exige material, almacén y lo previsto, y no admite una cantidad negativa', async () => {
        const posts = recordWrites('post', `${BASE}/orders/${ORDER1}/materials`, () => HttpResponse.json(line(LINE_FAILED, 'NOT_REQUESTED'),
            {status: 201}))
        const {user} = await openMaterials(loginAs('mantenimiento.tecnico'), order({status: 'DRAFT'}), [])

        await user.click(screen.getByRole('button', {name: 'Añadir material'}))
        const add = await screen.findByRole('dialog', {name: 'Nuevo material en MO-000001'})
        expect(add).not.toHaveTextContent('La orden ya está planificada')
        await typeInto(user, add, 'Previsto', '-1')
        await user.click(within(add).getByRole('button', {name: 'Guardar'}))
        expect(await within(add).findByText('El material es obligatorio')).toBeInTheDocument()
        expect(within(add).getByText('El almacén es obligatorio')).toBeInTheDocument()
        expect(within(add).getByText('No puede ser negativo')).toBeInTheDocument()
        expect(posts).toHaveLength(0)

        await choose(user, add, 'Material', PENDOLA)
        await choose(user, add, 'Almacén', 'WH-000 - Central')
        await typeInto(user, add, 'Previsto', '0')
        await user.click(within(add).getByRole('checkbox', {name: 'Admite consumir más de lo previsto'}))
        await user.click(within(add).getByRole('button', {name: 'Guardar'}))
        await waitFor(() => expect(posts.map((write) => write.body))
            .toEqual([{materialId: MAT1, warehouseId: WH1, plannedQuantity: 0, unit: 'ud', allowOverConsumption: true}]))
    })

    it('quitar una línea reservada avisa de su reserva, el almacén caído se avisa, y sincronizar una fallida dice cómo quedó', async () => {
        const deletes = recordWrites('delete', `${BASE}/orders/${ORDER1}/materials/${LINE_RESERVED}`, (_body, call) => (call === 1
            ? maintenanceError(503, 'STK-503', 'Stock service unavailable')
            : new HttpResponse(null, {status: 204})))
        const syncs = recordWrites('post', `${BASE}/orders/${ORDER1}/materials/${LINE_FAILED}/sync`,
            () => HttpResponse.json(line(LINE_FAILED, 'RESERVED')))
        const {user, requests} = await openMaterials(loginAs('mantenimiento.responsable'), order({status: 'PLANNED'}),
            [line(LINE_RESERVED, 'RESERVED', {taskId: TASK1}), line(LINE_FAILED, 'FAILED')])
        const reads = () => readsOf(requests, `${BASE}/orders/${ORDER1}/materials`).length

        await user.click(within(rowElements(MATERIALS)[0]).getByRole('button', {name: `Quitar ${PENDOLA}`}))
        const confirm = await screen.findByRole('dialog', {name: `Quitar ${PENDOLA}`})
        expect(confirm).toHaveTextContent('Se libera antes su reserva en el almacén, y la línea desaparece (queda en su historial).')
        await user.click(within(confirm).getByRole('button', {name: 'Quitar'}))
        expect(await screen.findByText(
            'El almacén no responde: la línea de material se queda como estaba. Inténtalo más tarde. Stock service unavailable')).toBeInTheDocument()
        await waitFor(() => expect(reads()).toBe(2))

        await user.click(within(rowElements(MATERIALS)[0]).getByRole('button', {name: `Quitar ${PENDOLA}`}))
        await user.click(within(await screen.findByRole('dialog', {name: `Quitar ${PENDOLA}`})).getByRole('button', {name: 'Quitar'}))
        expect(await screen.findByText('Quitado MAT-001')).toBeInTheDocument()
        expect(deletes).toHaveLength(2)
        await waitFor(() => expect(reads()).toBe(3))

        await user.click(within(rowElements(MATERIALS)[1]).getByRole('button', {name: `Sincronizar ${PENDOLA} con el almacén`}))
        expect(await screen.findByText('MAT-001: reservada')).toBeInTheDocument()
        expect(syncs).toHaveLength(1)
        await waitFor(() => expect(reads()).toBe(4))
    })

    it('sincronizar una rechazada dice por qué dijo que no el almacén y relee la línea; terminada la orden, solo queda reintentar', async () => {
        recordWrites('post', `${BASE}/orders/${ORDER1}/materials/${LINE_REJECTED}/sync`, (_body, call) => (call === 1
            ? maintenanceError(422, 'STK-422', REJECTION)
            : maintenanceError(409, 'STK-001', "mto-stock rejected 'reserve' with 409 STK-001: Insufficient stock")))
        const {user, requests, unmount} = await openMaterials(loginAs('mantenimiento.tecnico'), order({status: 'IN_PROGRESS'}),
            [line(LINE_REJECTED, 'REJECTED')])
        const sync = () => user.click(screen.getByRole('button', {name: `Sincronizar ${PENDOLA} con el almacén`}))

        await sync()
        expect(await screen.findByText(`El almacén ha rechazado la operación. ${REJECTION}`)).toBeInTheDocument()
        await waitFor(() => expect(readsOf(requests, `${BASE}/orders/${ORDER1}/materials`)).toHaveLength(2))
        await sync()
        expect(await screen.findByText("No hay stock disponible suficiente. mto-stock rejected 'reserve' with 409 STK-001: Insufficient stock"))
            .toBeInTheDocument()
        unmount()

        await openMaterials(loginAs('mantenimiento.responsable'), order({status: 'COMPLETED'}),
            [line(LINE_REJECTED, 'REJECTED'), line(LINE_RESERVED, 'RESERVED')])
        const rows = rowElements(MATERIALS)
        expect(actionsOf(rows[0])).toEqual([`Sincronizar ${PENDOLA} con el almacén`])
        expect(actionsOf(rows[1])).toEqual([])
    })

    it('un estado o una petición que no se conocen se pintan como «Desconocido» y no abren nada', async () => {
        await openMaterials(loginAs('mantenimiento.responsable'), order({status: 'IN_PROGRESS'}), [
            line(LINE_RESERVED, 'PARTIALLY_CONSUMED'), {...inDoubt(LINE_FAILED, 'RESERVATION'), stockRequestInDoubt: 'RETURN'},
        ])

        expect(textsOf(dataRows(MATERIALS)[0])[5]).toBe('Desconocido')
        expect(textsOf(dataRows(MATERIALS)[1])[5]).toBe('Fallida · Desconocido')
        const rows = rowElements(MATERIALS)
        expect(actionsOf(rows[0])).toEqual([])
        expect(actionsOf(rows[1])).toEqual([`Modificar ${PENDOLA}`, `Sincronizar ${PENDOLA} con el almacén`])
    })

    it('una línea esperando al almacén lo dice y solo ofrece lo que el servicio acepta mientras tanto', async () => {
        const waiting = inDoubt(LINE_FAILED, 'RESERVATION')
        const patches = recordWrites('patch', `${BASE}/orders/${ORDER1}/materials/${LINE_FAILED}`, () => HttpResponse.json(waiting))
        const deletes = recordWrites('delete', `${BASE}/orders/${ORDER1}/materials/${LINE_FAILED}`, () => new HttpResponse(null, {status: 204}))
        const {user} = await openMaterials(loginAs('mantenimiento.responsable'), order({status: 'IN_PROGRESS'}),
            [waiting, inDoubt(LINE_OUTPUT, 'OUTPUT')])

        expect(textsOf(dataRows(MATERIALS)[0])[5]).toBe('Fallida · Reserva sin respuesta')
        expect(await tooltipOf(user, within(dataRows(MATERIALS)[0][5]).getByText('Fallida · Reserva sin respuesta')))
            .toMatch(/^reserve: Read timed out\. El almacén no contestó: se reintenta sola cada 5 minutos/)
        expect(textsOf(dataRows(MATERIALS)[1])[5]).toBe('Fallida · Salida sin respuesta')
        const rows = rowElements(MATERIALS)
        expect(actionsOf(rows[0])).toEqual([`Modificar ${PENDOLA}`, `Sincronizar ${PENDOLA} con el almacén`, `Quitar ${PENDOLA}`])
        expect(actionsOf(rows[1])).toEqual([`Modificar ${PENDOLA}`, `Sincronizar ${PENDOLA} con el almacén`])

        await user.click(within(rows[0]).getByRole('button', {name: `Modificar ${PENDOLA}`}))
        const edit = await screen.findByRole('dialog', {name: `Modificar ${PENDOLA}`})
        expect(within(edit).getByRole('textbox', {name: 'Previsto'})).toHaveAttribute('readonly')
        expect(within(edit).getByRole('textbox', {name: 'Consumido'})).toHaveAttribute('readonly')
        expect(edit).toHaveTextContent('Reserva sin respuesta. El almacén no contestó')
        await user.click(within(edit).getByRole('checkbox', {name: 'Admite consumir más de lo previsto'}))
        await user.click(within(edit).getByRole('button', {name: 'Guardar'}))
        await waitFor(() => expect(patches).toEqual([{body: {allowOverConsumption: true, version: 2}, contentType: MERGE_PATCH}]))

        await user.click(within(rowElements(MATERIALS)[0]).getByRole('button', {name: `Quitar ${PENDOLA}`}))
        const confirm = await screen.findByRole('dialog', {name: `Quitar ${PENDOLA}`})
        expect(confirm).toHaveTextContent('Antes se confirma con el almacén la reserva que se quedó sin respuesta y se libera')
        await user.click(within(confirm).getByRole('button', {name: 'Quitar'}))
        await waitFor(() => expect(deletes).toHaveLength(1))
    })

    it('el proyecto de almacén de una orden no se ofrece mientras una de sus líneas espera al almacén', async () => {
        const planned = order({status: 'PLANNED'})
        const patches = recordWrites('patch', `${BASE}/orders/${ORDER1}`, () => HttpResponse.json(planned))
        const {user} = await openOrder(loginAs('mantenimiento.responsable'), planned, {stock: STOCK_CATALOGUES,
            materials: {[ORDER1]: (read) => [read === 1 ? inDoubt(LINE_FAILED, 'RESERVATION') : line(LINE_FAILED, 'RESERVED')]}})

        await user.click(screen.getByRole('button', {name: 'Modificar'}))
        const dialog = await screen.findByRole('dialog', {name: 'Modificar MO-000001'})
        const project = await within(dialog).findByRole('combobox', {name: 'Proyecto de almacén'})
        await waitFor(() => expect(project).toHaveAttribute('readonly'))
        expect(dialog).toHaveTextContent('Hay líneas de material esperando respuesta del almacén: el proyecto no cambia hasta que contesten')
        await choose(user, dialog, 'Prioridad', 'Crítica')
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))
        await waitFor(() => expect(patches.map((write) => write.body)).toEqual([{priority: 'CRITICAL', version: 3}]))

        await user.click(screen.getByRole('button', {name: 'Modificar'}))
        const again = await screen.findByRole('dialog', {name: 'Modificar MO-000001'})
        await waitFor(() => expect(within(again).getByRole('combobox', {name: 'Proyecto de almacén'})).not.toHaveAttribute('readonly'))
    })

    it('la orden lleva su proyecto de almacén con su nombre, y el editor parte de él', async () => {
        const withProject = order({status: 'DRAFT', stockProjectId: PROJECT})
        const patches = recordWrites('patch', `${BASE}/orders/${ORDER1}`, () => HttpResponse.json({...withProject, stockProjectId: OTHER_PROJECT}))
        const {user} = await openOrder(loginAs('mantenimiento.tecnico'), withProject, {stock: STOCK_CATALOGUES})

        await waitFor(() => expect(screen.getByLabelText('Resumen de la orden')).toHaveTextContent('Proyecto de almacén: EP-3 - Paquete norte'))
        await user.click(screen.getByRole('button', {name: 'Modificar'}))
        const dialog = await screen.findByRole('dialog', {name: 'Modificar MO-000001'})
        expect(within(dialog).getByRole('combobox', {name: 'Proyecto de almacén'})).toHaveValue('EP-3 - Paquete norte')
        await choose(user, dialog, 'Proyecto de almacén', 'EP-5 - Paquete sur')
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))
        await waitFor(() => expect(patches.map((write) => write.body)).toEqual([{stockProjectId: OTHER_PROJECT, version: 3}]))
    })
})

const SHIFT1 = '3c3c3c3c-0000-4000-8000-000000000031'
const SHIFT2 = '3c3c3c3c-0000-4000-8000-000000000034'
const SHIFT3 = '3c3c3c3c-0000-4000-8000-000000000035'
const DISC1 = '3c3c3c3c-0000-4000-8000-000000000032'
const ORDER2 = '3c3c3c3c-0000-4000-8000-000000000013'
const TASK3 = '3c3c3c3c-0000-4000-8000-000000000023'
const DISCONNECTOR = Object.freeze({id: DISC1, code: 'DIS-0005', name: 'HSA-NS5', type: 'DISCONNECTOR', trackId: 12, startKp: 12, endKp: 12,
    sectioning: null, enabled: true})

/** Un turno como el del backoffice: la noche del 5 de octubre en la vía 12, con posesión total y un seccionador abierto. */
function shift(status, extra = {}) {
    return {
        id: SHIFT1, code: 'SH-000001', shiftDate: '2026-10-05', team: TEAM_SUMMARY, baseName: 'Base Norte', vehicle: 'DR-2', possessionType: 'FULL',
        plannedStart: null, plannedEnd: null, actualStart: null, actualEnd: null, voltageCutoffAt: null, netWorkMinutes: null,
        blockingDisconnectors: [DISCONNECTOR], earthingPoints: null, parkingPlace: null, executionPackageId: 3, trackIds: [12], startKp: 12,
        endKp: 14, personnel: null, measurementEquipment: null, status, observations: null, audit: null, version: 3, ...extra,
    }
}

const CREW_LEADER = '3c4d5e6f-0000-4000-8000-0000000000a1'
const CREW_A = '3c4d5e6f-0000-4000-8000-0000000000a2'
const CREW_B = '3c4d5e6f-0000-4000-8000-0000000000a3'
const CREW_VEHICLE = '9d0e1f20-0000-4000-8000-0000000000a1'
const CREW_VAN = '9d0e1f20-0000-4000-8000-0000000000a2'
const CREW_SITE = '8c9d0e1f-0000-4000-8000-0000000000a1'

/** La dotación de un turno de mto-resources: su jefe, dos linemen, una dresina (con dónde quedó) y una furgoneta. */
function withCrew({parking = null} = {}) {
    return {
        teamLeader: {id: CREW_LEADER, code: 'PER-000003', fullName: 'Yossi Cohen', username: 'equipo.jefe', category: 'TEAM_LEADER'},
        supervisor: null,
        linemen: [{id: CREW_A, code: 'PER-000011', fullName: 'Lineman Uno', username: null, category: 'WORKER'},
            {id: CREW_B, code: 'PER-000012', fullName: 'Lineman Dos', username: null, category: 'WORKER'}],
        vehicles: [{vehicleId: CREW_VEHICLE, code: 'DR-01', name: 'Dresina 1', mobility: 'RAIL_ONLY', category: 'CATENARY_TOWER_CAR', available: true,
            parking}, {vehicleId: CREW_VAN, code: 'VAN-01', name: 'Furgoneta', mobility: 'ROAD_ONLY', category: 'VAN', available: true, parking: null}],
    }
}

const INSTRUMENT_PT = 'ab0c1d2e-0000-4000-8000-0000000000a1'
const INSTRUMENT_DT = 'ab0c1d2e-0000-4000-8000-0000000000a2'
const INSTRUMENT_OLD = 'ab0c1d2e-0000-4000-8000-0000000000a3'

/** Un instrumento de un turno, como lo trae mto-maintenance. */
function shiftInstrument(id, code, name, kind, calibrationExpiresOn) {
    return {id, code, name, kind, calibrationExpiresOn}
}

const PERTIGA = shiftInstrument(INSTRUMENT_PT, 'PT-01', 'Pértiga 1', 'EARTHING_POLE', '2027-03-31')
const DETECTOR = shiftInstrument(INSTRUMENT_DT, 'DT-02', 'Detector 2', 'VOLTAGE_DETECTOR', '2027-01-15')

/** mto-resources para los turnos: las personas, los vehículos disponibles, los instrumentos activos y los sitios, con la URL de cada petición. */
function serveCrew() {
    const requests = []
    const page = (rows) => ({content: rows, page: {number: 0, size: 20, totalElements: rows.length, totalPages: 1}})
    server.use(
        http.get('/api/resources/instruments', ({request}) => {
            requests.push(new URL(request.url))
            return HttpResponse.json(page([{...PERTIGA, serialNumber: 'SN-1', calibrationExpired: false, active: true},
                {...DETECTOR, serialNumber: 'SN-2', calibrationExpired: false, active: true},
                shiftInstrument(INSTRUMENT_OLD, 'PT-09', 'Pértiga 9', 'EARTHING_POLE', '2026-01-01')]))
        }),
    )
    server.use(
        http.get('/api/resources/people', ({request}) => {
            requests.push(new URL(request.url))
            return HttpResponse.json(page([{id: CREW_LEADER, code: 'PER-000003', fullName: 'Yossi Cohen', category: 'TEAM_LEADER', active: true},
                {id: CREW_A, code: 'PER-000011', fullName: 'Lineman Uno', category: 'WORKER', active: true}]))
        }),
        http.get('/api/resources/vehicles', ({request}) => {
            requests.push(new URL(request.url))
            return HttpResponse.json(page([{id: CREW_VEHICLE, code: 'DR-01', name: 'Dresina 1', active: true}]))
        }),
        http.get('/api/resources/parking-sites', ({request}) => {
            requests.push(new URL(request.url))
            return HttpResponse.json(page([
                {id: CREW_SITE, code: 'APT-RSH', name: 'Apartadero de Rishpon', kind: 'SIDING', railAccess: true, roadAccess: false, active: true},
                {id: '8c9d0e1f-0000-4000-8000-0000000000a2', code: 'PRK-RSH', name: 'Parking de Rishpon', kind: 'ROAD_PARKING', railAccess: false,
                    roadAccess: true, active: true}]))
        }),
    )
    return requests
}

async function openShift(session, current, options = {}) {
    const requests = serveMaintenance({teams: TEAMS, taskTypes: TASK_TYPES, ...options, shifts: [current, ...(options.shifts ?? [])]})
    const view = renderRoute(`/mantenimiento/turnos/${current.id}`, {session})
    await screen.findByRole('heading', {name: `${current.code} · 05/10/2026`})
    return {...view, requests}
}

const shiftStatus = () => screen.getByLabelText('Estado del turno')

/** Lo que guarda el navegador al descargar: el nombre de cada fichero. */
function captureDownloads() {
    Object.defineProperty(URL, 'createObjectURL', {value: vi.fn(() => 'blob:mto/1'), configurable: true})
    Object.defineProperty(URL, 'revokeObjectURL', {value: vi.fn(), configurable: true})
    const saved = []
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function click() {
        saved.push(this.download)
    })
    return saved
}

describe('los turnos', () => {
    afterEach(() => {
        delete URL.createObjectURL
        delete URL.revokeObjectURL
    })

    it('se filtran en el servidor, el más reciente primero, y una fila abre su ficha, que quien solo lee no puede tocar', async () => {
        const requests = serveMaintenance({teams: TEAMS, shifts: [shift('IN_PROGRESS')]})
        const {user} = await open('/mantenimiento/turnos', loginAs('mantenimiento.lector'), 'Turnos', 1)
        const lists = () => readsOf(requests, `${BASE}/shifts`)

        expect(lists()[0].search).toBe('?page=0&size=50&sort=shiftDate%2Cdesc&sort=id%2Casc')
        expect(textsOf(dataRows('Turnos')[0]).slice(0, 7))
            .toEqual(['SH-000001', '05/10/2026', 'EQ-01 - Brigada norte', 'Total', 'VIA 1 (PAQ NORTE)', '12 - 14', 'En curso'])
        await user.type(screen.getByRole('textbox', {name: 'Desde'}), '01/10/2026')
        await user.type(screen.getByRole('textbox', {name: 'Hasta'}), '31/10/2026')
        await user.tab()
        await choose(user, document.body, 'Equipo', 'EQ-01 - Brigada norte')
        await choose(user, document.body, 'Vía', 'VIA 1 (PAQ NORTE)')
        await choose(user, document.body, 'Paquete', 'PAQ NORTE')
        await choose(user, document.body, 'Estado', 'En curso')
        await choose(user, document.body, 'Posesión', 'Total')
        await waitFor(() => expect(param(lists().at(-1), 'possessionType')).toBe('FULL'))
        const last = lists().at(-1)
        expect(['dateFrom', 'dateTo', 'teamId', 'trackId', 'executionPackageId', 'status'].map((name) => param(last, name)))
            .toEqual(['2026-10-01', '2026-10-31', TEAM1, '12', '3', 'IN_PROGRESS'])
        await waitFor(() => expect(firstColumn('Turnos')).toEqual(['SH-000001']))
        expect(screen.queryByRole('button', {name: 'Nuevo turno'})).not.toBeInTheDocument()

        await user.click(screen.getByRole('button', {name: 'Abrir SH-000001'}))
        expect(await screen.findByRole('heading', {name: 'SH-000001 · 05/10/2026'})).toBeInTheDocument()
        expect(screen.getByLabelText('Resumen del turno')).toHaveTextContent(
            'Equipo: EQ-01 - Brigada norte · Base: Base Norte · Vehículo: DR-2')
        expect(screen.getByLabelText('Resumen del turno')).toHaveTextContent('Vías: VIA 1 (PAQ NORTE) · KP 12 - 14 · Paquete: PAQ NORTE')
        expect(screen.getByLabelText('Resumen del turno')).toHaveTextContent('Seccionadores abiertos: DIS-0005 - HSA-NS5')
        for (const name of ['Modificar', 'Asignar tareas', 'Cerrar', 'Cancelar']) {
            expect(screen.queryByRole('button', {name})).not.toBeInTheDocument()
        }
    })

    it('un turno nuevo empieza hoy, como en el backoffice: sin tocar la fecha, viaja la de hoy', async () => {
        const created = shift('PLANNED')
        const posts = recordWrites('post', `${BASE}/shifts`, () => HttpResponse.json(created, {status: 201}))
        serveMaintenance({teams: TEAMS, shifts: [created], assets: [DISCONNECTOR]})
        const {user} = await open('/mantenimiento/turnos', loginAs('mantenimiento.tecnico'), 'Turnos', 1)
        const today = toLocalDateParam(new Date())

        await user.click(screen.getByRole('button', {name: 'Nuevo turno'}))
        const dialog = await screen.findByRole('dialog', {name: 'Nuevo turno'})
        expect(within(dialog).getByRole('textbox', {name: 'Fecha'})).toHaveValue(today.split('-').reverse().join('/'))
        await choose(user, dialog, 'Vías', 'VIA 1 (PAQ NORTE)')
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))

        await waitFor(() => expect(posts.map((write) => write.body.shiftDate)).toEqual([today]))
    })

    it('un turno nuevo pide una vía y manda sus seccionadores, y abre su ficha', async () => {
        const created = shift('PLANNED')
        const posts = recordWrites('post', `${BASE}/shifts`, () => HttpResponse.json(created, {status: 201}))
        const requests = serveMaintenance({teams: TEAMS, shifts: [created], assets: [DISCONNECTOR]})
        const {user, router} = await open('/mantenimiento/turnos', loginAs('mantenimiento.tecnico'), 'Turnos', 1)

        await user.click(screen.getByRole('button', {name: 'Nuevo turno'}))
        const dialog = await screen.findByRole('dialog', {name: 'Nuevo turno'})
        const date = within(dialog).getByRole('textbox', {name: 'Fecha'})
        await user.clear(date)
        await user.type(date, '05/10/2026')
        await choose(user, dialog, 'Posesión', 'Total')
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))
        expect(await within(dialog).findByText('Al menos una vía')).toBeInTheDocument()
        expect(posts).toHaveLength(0)

        await choose(user, dialog, 'Vías', 'VIA 1 (PAQ NORTE)')
        await choose(user, dialog, 'Seccionadores que se abren', 'DIS-0005 - HSA-NS5')
        const search = readsOf(requests, `${BASE}/assets`).at(-1)
        expect([param(search, 'type'), param(search, 'enabled')]).toEqual(['DISCONNECTOR', 'true'])
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))

        await waitFor(() => expect(posts.map((write) => write.body))
            .toEqual([{shiftDate: '2026-10-05', possessionType: 'FULL', blockingDisconnectorIds: [DISC1], trackIds: [12]}]))
        await waitFor(() => expect(router.state.location.pathname).toBe(`/mantenimiento/turnos/${SHIFT1}`))
        expect(await screen.findByRole('heading', {name: 'SH-000001 · 05/10/2026'})).toBeInTheDocument()
    })

    it('sin config-read no se ofrece el alta: no habría vías entre las que elegir', async () => {
        const requests = serveMaintenance({teams: TEAMS, shifts: [shift('PLANNED')]})
        await open('/mantenimiento/turnos', sessionWith([P.MAINTENANCE_READ, P.MAINTENANCE_WRITE]), 'Turnos', 1)

        expect(screen.queryByRole('button', {name: 'Nuevo turno'})).not.toBeInTheDocument()
        expect(textsOf(dataRows('Turnos')[0])[4]).toBe('#12')
        expect(requests.some((request) => request.pathname.startsWith(CONFIGURATION))).toBe(false)
    })

    it('el editor manda solo lo cambiado con la versión leída: las vías enteras y los seccionadores quitados, a null', async () => {
        const patches = recordWrites('patch', `${BASE}/shifts/${SHIFT1}`, () => HttpResponse.json(shift('PLANNED', {trackIds: [12, 14],
            blockingDisconnectors: [], baseName: null, version: 4})))
        const {user} = await openShift(loginAs('mantenimiento.tecnico'), shift('PLANNED'))

        await user.click(screen.getByRole('button', {name: 'Modificar'}))
        const dialog = await screen.findByRole('dialog', {name: 'Modificar SH-000001'})
        expect(within(dialog).getByRole('textbox', {name: 'Fecha'})).toHaveValue('05/10/2026')
        await typeInto(user, dialog, 'Base', '')
        await choose(user, dialog, 'Vías', 'VIA 2 (PAQ NORTE)')
        await user.click(within(dialog).getByRole('combobox', {name: 'Seccionadores que se abren'}))
        await user.keyboard('{Backspace}')
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))

        await waitFor(() => expect(patches).toHaveLength(1))
        expect(patches[0]).toEqual({body: {baseName: null, blockingDisconnectorIds: null, trackIds: [12, 14], version: 3}, contentType: MERGE_PATCH})
        expect(await screen.findByText('Guardado SH-000001')).toBeInTheDocument()
        await waitFor(() => expect(screen.getByLabelText('Resumen del turno')).toHaveTextContent('Vías: VIA 1 (PAQ NORTE), VIA 2 (PAQ NORTE)'))
        expect(screen.getByLabelText('Resumen del turno')).toHaveTextContent('Seccionadores abiertos: -')
    })

    it('la ficha ofrece lo que admite su estado, e iniciar y cerrar repintan el turno', async () => {
        const starts = recordWrites('post', `${BASE}/shifts/${SHIFT1}/start`, () => HttpResponse.json(shift('IN_PROGRESS', {
            actualStart: '2026-10-05T21:00:00Z'})))
        const closes = recordWrites('post', `${BASE}/shifts/${SHIFT1}/close`, () => HttpResponse.json(shift('CLOSED', {
            actualStart: '2026-10-05T21:00:00Z', actualEnd: '2026-10-06T03:00:00Z', netWorkMinutes: 240})))
        const crew = {teamLeader: {id: 'p1', code: 'PER-000003', fullName: 'Yossi Cohen'},
            linemen: [{id: 'p3', code: 'PER-000011', fullName: 'Lineman 1'}, {id: 'p4', code: 'PER-000012', fullName: 'Lineman 2'}]}
        const {user} = await openShift(loginAs('mantenimiento.tecnico'), shift('PLANNED', crew), {orders: [order({status: 'IN_PROGRESS'})],
            shiftTasks: {[SHIFT1]: [task(TASK1, 1, 'PENDING', {shiftId: SHIFT1})]}})

        expect(screen.queryByText(/El turno necesita su jefe y de 2 a 6 linemen/)).not.toBeInTheDocument()
        for (const name of ['Modificar', 'Asignar tareas', 'Iniciar', 'Cancelar']) {
            expect(screen.getByRole('button', {name})).toBeInTheDocument()
        }
        await waitFor(() => expect(actionsOf(rowElements('Tareas de SH-000001')[0]))
            .toEqual(['Abrir la orden de la tarea 1 de MO-000001', 'Quitar la tarea 1 de MO-000001 del turno', 'Cancelar la tarea 1 de MO-000001']))
        expect(screen.queryByRole('button', {name: 'Cerrar'})).not.toBeInTheDocument()
        await user.click(screen.getByRole('button', {name: 'Iniciar'}))
        const start = await screen.findByRole('dialog', {name: 'Iniciar SH-000001'})
        await user.click(within(start).getByRole('button', {name: 'Iniciar'}))
        await waitFor(() => expect(starts.map((write) => write.body)).toEqual([{}]))
        expect(await screen.findByText('SH-000001: en curso')).toBeInTheDocument()
        await waitFor(() => expect(shiftStatus()).toHaveTextContent('En curso'))
        expect(screen.queryByRole('button', {name: 'Iniciar'})).not.toBeInTheDocument()

        await user.click(screen.getByRole('button', {name: 'Cerrar'}))
        const finish = await screen.findByRole('dialog', {name: 'Cerrar SH-000001'})
        expect(finish).toHaveTextContent('Las tareas que no se terminaron vuelven a su orden, sin cancelarse.')
        await typeInto(user, finish, 'Minutos netos de trabajo', '240')
        await user.click(within(finish).getAllByRole('button', {name: 'Cerrar'}).at(-1))
        await waitFor(() => expect(closes.map((write) => write.body)).toEqual([{netWorkMinutes: 240}]))
        await waitFor(() => expect(shiftStatus()).toHaveTextContent('Cerrado'))
        expect(screen.getByLabelText('Resumen del turno')).toHaveTextContent('Neto: 240 min')
        for (const name of ['Modificar', 'Asignar tareas', 'Cerrar', 'Cancelar']) {
            expect(screen.queryByRole('button', {name})).not.toBeInTheDocument()
        }
    })

    it('sin su jefe o con menos de 2 linemen, «Iniciar» no se puede pulsar y se dice por qué', async () => {
        const leader = {id: 'p1', code: 'PER-000003', fullName: 'Yossi Cohen'}
        const lineman = {id: 'p3', code: 'PER-000011', fullName: 'Lineman 1'}
        const bare = await openShift(loginAs('mantenimiento.tecnico'), shift('PLANNED'))
        expect(screen.getByRole('button', {name: 'Iniciar'})).toBeDisabled()
        expect(screen.getByText(/El turno necesita su jefe y de 2 a 6 linemen/)).toBeInTheDocument()
        bare.unmount()

        const short = await openShift(loginAs('mantenimiento.tecnico'), shift('PLANNED', {teamLeader: leader, linemen: [lineman]}))
        expect(screen.getByRole('button', {name: 'Iniciar'})).toBeDisabled()
        short.unmount()

        // A quien solo lee no se le dice nada: no puede iniciar.
        await openShift(loginAs('mantenimiento.lector'), shift('PLANNED'))
        expect(screen.queryByRole('button', {name: 'Iniciar'})).not.toBeInTheDocument()
        expect(screen.queryByText(/El turno necesita su jefe/)).not.toBeInTheDocument()
    })

    it('un turno nuevo elige su dotación y sus vehículos en mto-resources, y lo que se deja vacío no viaja', async () => {
        const created = shift('PLANNED', withCrew())
        const posts = recordWrites('post', `${BASE}/shifts`, () => HttpResponse.json(created, {status: 201}))
        serveMaintenance({teams: TEAMS, shifts: [created], assets: [DISCONNECTOR]})
        const resources = serveCrew()
        const {user} = await open('/mantenimiento/turnos', loginAs('mantenimiento.tecnico'), 'Turnos', 1)

        await user.click(screen.getByRole('button', {name: 'Nuevo turno'}))
        const dialog = await screen.findByRole('dialog', {name: 'Nuevo turno'})
        await typeInto(user, dialog, 'Fecha', '05/10/2026')
        await choose(user, dialog, 'Vías', 'VIA 1 (PAQ NORTE)')
        await user.keyboard('{Escape}')
        expect(within(dialog).getAllByText('Vacío: el del equipo, si es de mto-resources')).toHaveLength(3)
        await choose(user, dialog, 'Jefe del turno', 'PER-000003 · Yossi Cohen')
        const leaders = resources.filter((url) => url.pathname === '/api/resources/people').at(-1)
        expect(leaders.searchParams.getAll('category'))
            .toEqual(['TEAM_LEADER', 'SUPERVISOR', 'CHIEF_SUPERVISOR', 'CHIEF_MAINTENANCE', 'CHIEF_CONSTRUCTION', 'PROJECT_MANAGER'])
        expect(param(leaders, 'active')).toBe('true')
        await choose(user, dialog, 'Linemen', 'PER-000011 · Lineman Uno')
        await user.keyboard('{Escape}')
        await choose(user, dialog, 'Vehículos', 'DR-01 · Dresina 1')
        await user.keyboard('{Escape}')
        const offered = resources.filter((url) => url.pathname === '/api/resources/vehicles').at(-1)
        expect([param(offered, 'available'), param(offered, 'active')]).toEqual(['true', 'true'])
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))

        await waitFor(() => expect(posts.map((write) => write.body)).toEqual([{shiftDate: '2026-10-05', possessionType: 'PARTIAL', trackIds: [12],
            teamLeaderPersonId: CREW_LEADER, linemanPersonIds: [CREW_A], vehicleIds: [CREW_VEHICLE]}]))
        expect(await screen.findByLabelText('Dotación del turno')).toHaveTextContent(
            'Jefe: PER-000003 · Yossi Cohen · Supervisor: - · Linemen (2): PER-000011 · Lineman Uno, PER-000012 · Lineman Dos')
    })

    it('la dotación de un turno cambia como conjunto: quitar todos los linemen viaja a null, y un CRW-404 deja el diálogo abierto', async () => {
        const current = shift('PLANNED', withCrew())
        const patches = recordWrites('patch', `${BASE}/shifts/${SHIFT1}`, (body, call) => (call === 1
            ? maintenanceError(404, 'CRW-404', 'Crew person not found')
            : HttpResponse.json(current)))
        serveCrew()
        const {user} = await openShift(loginAs('mantenimiento.tecnico'), current)

        await user.click(screen.getByRole('button', {name: 'Modificar'}))
        const dialog = await screen.findByRole('dialog', {name: 'Modificar SH-000001'})
        await user.click(within(dialog).getByRole('combobox', {name: 'Linemen'}))
        await user.keyboard('{Backspace}{Backspace}')
        await user.click(within(dialog).getByRole('combobox', {name: 'Vehículos'}))
        await user.keyboard('{Backspace}{Escape}')
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))
        expect(await screen.findByText('Esa persona aún no ha llegado a mantenimiento desde mto-resources: inténtalo en un momento.'))
            .toBeInTheDocument()
        expect(screen.getByRole('dialog', {name: 'Modificar SH-000001'})).toBeInTheDocument()
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))
        await waitFor(() => expect(patches).toHaveLength(2))
        expect(patches.map((write) => write.body)).toEqual([1, 2].map(() => ({linemanPersonIds: null, vehicleIds: [CREW_VEHICLE], version: 3})))
    })

    it('sin resources-read la dotación de un turno se lee como está, no se pide nada a mto-resources y no viaja', async () => {
        const current = shift('PLANNED', {...withCrew(), instruments: [PERTIGA]})
        const patches = recordWrites('patch', `${BASE}/shifts/${SHIFT1}`, () => HttpResponse.json(current))
        const {user, requests} = await openShift(sessionWith([P.MAINTENANCE_READ, P.MAINTENANCE_WRITE, P.CONFIG_READ]), current)

        await user.click(screen.getByRole('button', {name: 'Modificar'}))
        const dialog = await screen.findByRole('dialog', {name: 'Modificar SH-000001'})
        expect(within(dialog).queryByRole('combobox', {name: 'Linemen'})).not.toBeInTheDocument()
        expect(within(dialog).getByLabelText('Dotación del turno')).toHaveTextContent('Jefe: PER-000003 · Yossi Cohen · Supervisor: - · '
            + 'Linemen: PER-000011 · Lineman Uno, PER-000012 · Lineman Dos · Vehículos: DR-01 · Dresina 1, VAN-01 · Furgoneta · '
            + 'Instrumentos: PT-01 · Pértiga 1')
        expect(within(dialog).queryByRole('combobox', {name: 'Instrumentos'})).not.toBeInTheDocument()
        await user.type(within(dialog).getByRole('textbox', {name: 'Observaciones'}), 'Con lluvia')
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))
        await waitFor(() => expect(patches.map((write) => write.body)).toEqual([{observations: 'Con lluvia', version: 3}]))
        expect(requests.some((url) => url.pathname.startsWith('/api/resources'))).toBe(false)
    })

    it('un turno elige sus instrumentos activos en mto-resources, con la calibración caducada marcada, y la ficha y el parte los enseñan', async () => {
        const created = shift('PLANNED', {instruments: [PERTIGA]})
        const posts = recordWrites('post', `${BASE}/shifts`, () => HttpResponse.json(created, {status: 201}))
        serveMaintenance({teams: TEAMS, shifts: [created], assets: [DISCONNECTOR], shiftReports: {[SHIFT1]: {shift: created, tasksCompleted: 0,
            tasksPending: 0, profilesReviewed: 0, defectsFound: 0, defectsResolved: 0, rows: [], inspectionsRecorded: 0, inspections: []}}})
        const resources = serveCrew()
        const {user} = await open('/mantenimiento/turnos', loginAs('mantenimiento.tecnico'), 'Turnos', 1)

        await user.click(screen.getByRole('button', {name: 'Nuevo turno'}))
        const dialog = await screen.findByRole('dialog', {name: 'Nuevo turno'})
        await typeInto(user, dialog, 'Fecha', '05/10/2026')
        await choose(user, dialog, 'Vías', 'VIA 1 (PAQ NORTE)')
        await user.keyboard('{Escape}')
        await user.click(within(dialog).getByRole('combobox', {name: 'Instrumentos'}))
        expect((await screen.findAllByRole('option')).map((option) => option.textContent)).toEqual(['PT-01 · Pértiga 1', 'DT-02 · Detector 2',
            'PT-09 · Pértiga 9 · calibración caducada'])
        expect(param(resources.filter((url) => url.pathname === '/api/resources/instruments').at(-1), 'active')).toBe('true')
        await user.click(screen.getByRole('option', {name: 'PT-01 · Pértiga 1'}))
        await user.keyboard('{Escape}')
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))

        await waitFor(() => expect(posts.map((write) => write.body)).toEqual([{shiftDate: '2026-10-05', possessionType: 'PARTIAL', trackIds: [12],
            instrumentIds: [INSTRUMENT_PT]}]))
        expect(await screen.findByLabelText('Instrumentos del turno')).toHaveTextContent('Instrumentos: PT-01 · Pértiga 1 (calibración hasta 31/03/2027)')
        await user.click(screen.getByRole('tab', {name: 'Parte'}))
        await waitFor(() => expect(dataRows('Instrumentos de SH-000001')).toHaveLength(1))
        expect(textsOf(dataRows('Instrumentos de SH-000001')[0])).toEqual(['PT-01', 'Pértiga 1', 'Pértiga de puesta a tierra', '31/03/2027'])
    })

    it('los instrumentos de un turno cambian como conjunto: un MSI-404 deja el diálogo abierto, y quitarlos todos viaja a null', async () => {
        const current = shift('PLANNED', {...withCrew(), instruments: [PERTIGA]})
        const patches = recordWrites('patch', `${BASE}/shifts/${SHIFT1}`, (body, call) => (call === 1
            ? maintenanceError(404, 'MSI-404', 'Maintenance instrument DT-02 not found')
            : HttpResponse.json(current)))
        serveCrew()
        const {user} = await openShift(loginAs('mantenimiento.tecnico'), current)
        expect(screen.getByLabelText('Instrumentos del turno')).toHaveTextContent('PT-01 · Pértiga 1 (calibración hasta 31/03/2027)')

        await user.click(screen.getByRole('button', {name: 'Modificar'}))
        const dialog = await screen.findByRole('dialog', {name: 'Modificar SH-000001'})
        await user.click(within(dialog).getByRole('combobox', {name: 'Instrumentos'}))
        await user.click(await screen.findByRole('option', {name: 'DT-02 · Detector 2'}))
        await user.keyboard('{Escape}')
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))
        expect(await screen.findByText('Ese instrumento aún no ha llegado a mantenimiento desde mto-resources: inténtalo en un momento.'))
            .toBeInTheDocument()
        expect(screen.getByRole('dialog', {name: 'Modificar SH-000001'})).toBeInTheDocument()

        await user.click(within(dialog).getByRole('combobox', {name: 'Instrumentos'}))
        await user.keyboard('{Backspace}{Backspace}{Escape}')
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))
        await waitFor(() => expect(patches).toHaveLength(2))
        expect(patches.map((write) => write.body)).toEqual([{instrumentIds: [INSTRUMENT_PT, INSTRUMENT_DT], version: 3},
            {instrumentIds: null, version: 3}])
    })

    it('al cerrar, cada vehículo dice dónde se deja; lo evidente se dice en su fila, solo viaja lo rellenado y un SHF-001 deja el diálogo abierto', async () => {
        const current = shift('IN_PROGRESS', withCrew())
        const closes = recordWrites('post', `${BASE}/shifts/${SHIFT1}/close`, (body, call) => {
            if (call === 1) {
                return maintenanceError(409, 'SHF-001', 'Vehicle DR-01 is rail-only: it is left on a track')
            }
            Object.assign(current, withCrew({parking: {siteId: CREW_SITE, trackId: 12, kp: 4.25, description: null}}), {status: 'CLOSED'})
            return HttpResponse.json(current)
        })
        serveCrew()
        const {user} = await openShift(loginAs('mantenimiento.tecnico'), current)

        await user.click(screen.getByRole('button', {name: 'Cerrar'}))
        const dialog = await screen.findByRole('dialog', {name: 'Cerrar SH-000001'})
        const rail = within(dialog).getByRole('group', {name: 'Dónde queda DR-01'})
        const road = within(dialog).getByRole('group', {name: 'Dónde queda VAN-01'})
        expect(within(road).queryByRole('combobox', {name: 'Vía'})).not.toBeInTheDocument()
        await user.click(within(rail).getByRole('combobox', {name: 'Sitio'}))
        expect((await screen.findAllByRole('option')).map((option) => option.textContent)).toEqual(['APT-RSH · Apartadero de Rishpon'])
        await user.keyboard('{Escape}')
        await user.click(within(road).getByRole('combobox', {name: 'Sitio'}))
        expect((await screen.findAllByRole('option')).map((option) => option.textContent)).toEqual(['PRK-RSH · Parking de Rishpon'])
        await user.keyboard('{Escape}')

        await user.type(within(rail).getByRole('textbox', {name: 'Descripción'}), 'En la playa de vías')
        await user.click(within(dialog).getAllByRole('button', {name: 'Cerrar'}).at(-1))
        expect(await within(rail).findByText('Uno de solo vía se deja sobre una vía: un sitio o una vía')).toBeInTheDocument()
        await user.clear(within(rail).getByRole('textbox', {name: 'Descripción'}))
        await user.type(within(rail).getByRole('textbox', {name: 'KP'}), '4.25')
        await user.click(within(dialog).getAllByRole('button', {name: 'Cerrar'}).at(-1))
        expect(await within(rail).findByText('Un KP va con su vía')).toBeInTheDocument()
        expect(closes).toHaveLength(0)

        await choose(user, rail, 'Vía', 'VIA 1 (PAQ NORTE)')
        await choose(user, rail, 'Sitio', 'APT-RSH · Apartadero de Rishpon')
        await user.click(within(dialog).getAllByRole('button', {name: 'Cerrar'}).at(-1))
        expect(await screen.findByText('El turno no admite ese trabajo. Vehicle DR-01 is rail-only: it is left on a track')).toBeInTheDocument()
        expect(screen.getByRole('dialog', {name: 'Cerrar SH-000001'})).toBeInTheDocument()
        await user.click(within(dialog).getAllByRole('button', {name: 'Cerrar'}).at(-1))
        await waitFor(() => expect(closes).toHaveLength(2))
        expect(closes.map((write) => write.body)).toEqual([1, 2].map(() => ({
            parkings: [{vehicleId: CREW_VEHICLE, parkingSiteId: CREW_SITE, trackId: 12, kp: 4.25}]})))
        await waitFor(() => expect(shiftStatus()).toHaveTextContent('Cerrado'))
        await waitFor(() => expect(screen.getByLabelText('Vehículos del turno')).toHaveTextContent(
            'Vehículos: DR-01 · Dresina 1 (aparcado: APT-RSH · VIA 1 (PAQ NORTE) kp 4.25), VAN-01 · Furgoneta'))
    })

    it('cancelar pide un motivo, y un turno que no existe se dice una vez y vuelve a la lista', async () => {
        const cancels = recordWrites('post', `${BASE}/shifts/${SHIFT1}/cancel`, () => HttpResponse.json(shift('CANCELLED', {
            observations: 'Cancelled: Lluvia'})))
        const {user, unmount} = await openShift(loginAs('mantenimiento.tecnico'), shift('PLANNED'))

        await user.click(screen.getByRole('button', {name: 'Cancelar'}))
        const dialog = await screen.findByRole('dialog', {name: 'Cancelar SH-000001'})
        await user.type(within(dialog).getByRole('textbox', {name: 'Motivo'}), 'Lluvia')
        await user.click(within(dialog).getByRole('button', {name: 'Cancelar el turno'}))
        expect(await screen.findByText('SH-000001 cancelado')).toBeInTheDocument()
        expect(cancels.map((write) => write.body)).toEqual([{reason: 'Lluvia'}])
        await waitFor(() => expect(shiftStatus()).toHaveTextContent('Cancelado'))
        expect(screen.getByLabelText('Resumen del turno')).toHaveTextContent('Observaciones: Cancelled: Lluvia')
        unmount()

        serveMaintenance({teams: TEAMS})
        const missing = '3c3c3c3c-0000-4000-8000-0000000000fe'
        const {router} = renderRoute(`/mantenimiento/turnos/${missing}`, {session: loginAs('mantenimiento.lector')})
        expect(await screen.findByText(`No existe el turno ${missing}`)).toBeInTheDocument()
        await waitFor(() => expect(router.state.location.pathname).toBe('/mantenimiento/turnos'))
    })

    it('asignar tareas solo ofrece las órdenes abiertas de la vía y cuenta las que el servicio rechaza', async () => {
        recordWrites('post', `${BASE}/shifts/${SHIFT1}/tasks/${TASK1}`, () => HttpResponse.json(task(TASK1, 1, 'PENDING', {shiftId: SHIFT1})))
        recordWrites('post', `${BASE}/shifts/${SHIFT1}/tasks/${TASK2}`, () => maintenanceError(409, 'SHF-001',
            'Shift SH-000001 has partial possession; the task includes work that needs full track possession'))
        const {user, requests} = await openShift(loginAs('mantenimiento.tecnico'), shift('IN_PROGRESS'), {
            orders: [order({status: 'IN_PROGRESS'}), order({id: ORDER2, code: 'MO-000002', status: 'COMPLETED'})],
            tasks: {[ORDER1]: [task(TASK1, 1, 'PENDING'), task(TASK2, 2, 'PENDING'), task(TASK3, 3, 'COMPLETED')]},
        })

        await user.click(screen.getByRole('button', {name: 'Asignar tareas'}))
        const dialog = await screen.findByRole('dialog', {name: 'Asignar tareas a SH-000001'})
        await user.click(within(dialog).getByRole('combobox', {name: 'Orden'}))
        expect((await screen.findAllByRole('option')).map((option) => option.textContent)).toEqual(['MO-000001 · Revisión tramo 12 (en curso)'])
        const search = readsOf(requests, `${BASE}/orders`).at(-1)
        expect([param(search, 'trackId'), param(search, 'size'), search.searchParams.getAll('sort')])
            .toEqual(['12', '100', ['plannedDate,asc', 'id,asc']])
        await user.click(screen.getByRole('option', {name: 'MO-000001 · Revisión tramo 12 (en curso)'}))
        await waitFor(() => expect(dataRows('Tareas pendientes para SH-000001')).toHaveLength(2))
        await user.click(within(dialog).getByRole('checkbox', {name: 'Elegir la tarea 1'}))
        await user.click(within(dialog).getByRole('checkbox', {name: 'Elegir la tarea 2'}))
        await user.click(within(dialog).getByRole('button', {name: 'Asignar'}))

        expect(await screen.findByText('Asignadas: 1. Rechazadas: tarea 2 (El turno no admite ese trabajo. Shift SH-000001 has partial '
            + 'possession; the task includes work that needs full track possession)')).toBeInTheDocument()
        expect(screen.getByRole('dialog', {name: 'Asignar tareas a SH-000001'})).toBeInTheDocument()
    })

    it('una tarea abierta se quita del turno y vuelve a su orden; lo terminado y un turno cerrado no lo ofrecen', async () => {
        const unassigns = recordWrites('post', `${BASE}/shifts/${SHIFT1}/tasks/${TASK1}/unassign`, () => HttpResponse.json(task(TASK1, 1, 'PENDING')))
        const {user, unmount} = await openShift(loginAs('mantenimiento.tecnico'), shift('IN_PROGRESS'), {
            orders: [order({status: 'IN_PROGRESS'})],
            shiftTasks: {[SHIFT1]: [task(TASK1, 1, 'IN_PROGRESS', {shiftId: SHIFT1}), task(TASK2, 2, 'COMPLETED', {shiftId: SHIFT1})]},
        })

        await waitFor(() => expect(rowElements('Tareas de SH-000001')).toHaveLength(2))
        await waitFor(() => expect(actionsOf(rowElements('Tareas de SH-000001')[1])).toEqual(['Abrir la orden de la tarea 2 de MO-000001']))
        await user.click(screen.getByRole('button', {name: 'Quitar la tarea 1 de MO-000001 del turno'}))
        expect(await screen.findByText('Tarea 1 quitada del turno: vuelve a su orden')).toBeInTheDocument()
        expect(unassigns).toHaveLength(1)
        unmount()

        await openShift(loginAs('mantenimiento.tecnico'), shift('CLOSED'), {
            orders: [order({status: 'IN_PROGRESS'})], shiftTasks: {[SHIFT1]: [task(TASK1, 1, 'PENDING', {shiftId: SHIFT1})]},
        })
        await waitFor(() => expect(rowElements('Tareas de SH-000001')).toHaveLength(1))
        expect(screen.queryByRole('button', {name: 'Quitar la tarea 1 de MO-000001 del turno'})).not.toBeInTheDocument()
    })

    it('una tarea se inicia, se rellena su checklist y se completa en el turno con sus defectos y materiales', async () => {
        const withChecklist = task(TASK1, 1, 'PENDING', {shiftId: SHIFT1, checkItems: [checkItem()]})
        const starts = recordWrites('post', `${BASE}/orders/${ORDER1}/tasks/${TASK1}/start`, () => HttpResponse.json({...withChecklist,
            status: 'IN_PROGRESS'}))
        const items = recordWrites('patch', `${BASE}/orders/${ORDER1}/tasks/${TASK1}/check-items/${ITEM1}`, (_body, call) => (call === 1
            ? maintenanceError(422, 'INS-001', 'Item P-01 is out of range (5250 mm) and cannot be OK unless adjusted into range')
            : HttpResponse.json({...withChecklist, checkItems: [checkItem({measuredValue: 5250, itemResult: 'DEFECT', outOfRange: true, version: 2})]})))
        const completes = recordWrites('post', `${BASE}/orders/${ORDER1}/tasks/${TASK1}/complete`, () => HttpResponse.json({...withChecklist,
            status: 'COMPLETED'}))
        const {user, requests} = await openShift(loginAs('mantenimiento.tecnico'), shift('IN_PROGRESS'), {
            orders: [order({status: 'IN_PROGRESS'})], shiftTasks: {[SHIFT1]: [withChecklist]}, stock: STOCK_CATALOGUES,
        })
        const name = 'la tarea 1 de MO-000001'

        await waitFor(() => expect(firstColumn('Tareas de SH-000001')).toEqual(['MO-000001']))
        expect(readsOf(requests, `${BASE}/orders/${ORDER1}`)).toHaveLength(1)
        await user.click(screen.getByRole('button', {name: `Iniciar ${name}`}))
        await waitFor(() => expect(starts.map((write) => write.body)).toEqual([{shiftId: SHIFT1}]))
        expect(await screen.findByText('Tarea 1 iniciada')).toBeInTheDocument()

        await user.click(screen.getByRole('button', {name: `Checklist de ${name}`}))
        const checklist = await screen.findByRole('dialog', {name: `Checklist de ${name}`})
        const point = within(checklist).getByRole('group', {name: 'Punto P-01'})
        await typeInto(user, point, 'Medida', '5250')
        await choose(user, point, 'Resultado', 'Correcto')
        await user.click(within(point).getByRole('button', {name: 'Guardar P-01'}))
        expect(await screen.findByText('La inspección o su checklist no admiten esta operación. Item P-01 is out of range (5250 mm) and cannot be '
            + 'OK unless adjusted into range')).toBeInTheDocument()
        await choose(user, point, 'Resultado', 'Defecto')
        await user.click(within(point).getByRole('button', {name: 'Guardar P-01'}))
        await waitFor(() => expect(items.at(-1)).toEqual({body: {measuredValue: 5250, itemResult: 'DEFECT', version: 1}, contentType: MERGE_PATCH}))
        await user.click(within(checklist).getAllByRole('button', {name: 'Cerrar'}).at(-1))

        await user.click(screen.getByRole('button', {name: `Completar ${name}`}))
        const complete = await screen.findByRole('dialog', {name: `Completar ${name} · PRF-0001 - 12-2.27`})
        expect(within(complete).getByRole('combobox', {name: 'Turno'})).toHaveValue('SH-000001 · 05/10/2026 · EQ-01 - Brigada norte')
        await user.click(within(complete).getByRole('button', {name: 'Añadir defecto'}))
        const defect = await screen.findByRole('dialog', {name: 'Defecto encontrado'})
        await choose(user, defect, 'Gravedad', 'Alta')
        await user.type(within(defect).getByRole('textbox', {name: 'Descripción'}), 'Péndola rota')
        await user.click(within(defect).getByRole('button', {name: 'Añadir'}))
        await user.click(within(complete).getByRole('button', {name: 'Añadir material'}))
        const material = await screen.findByRole('dialog', {name: 'Material usado'})
        await choose(user, material, 'Material', PENDOLA)
        await choose(user, material, 'Almacén', 'WH-000 - Central')
        await typeInto(user, material, 'Cantidad', '2')
        await user.click(within(material).getByRole('button', {name: 'Añadir'}))
        expect(textsOf(dataRows(`Defectos de ${name}`)[0]).slice(0, 2)).toEqual(['Alta', 'Péndola rota'])
        expect(textsOf(dataRows(`Materiales de ${name}`)[0]).slice(0, 3)).toEqual([PENDOLA, 'WH-000 - Central', '2 ud'])
        await user.click(within(complete).getByRole('checkbox', {name: 'Trabajo terminado en este turno'}))
        await user.type(within(complete).getByRole('textbox', {name: 'Reparación prevista'}), '12/10/2026')
        await user.click(within(complete).getByRole('button', {name: 'Completar'}))

        await waitFor(() => expect(completes.map((write) => write.body)).toEqual([{
            shiftId: SHIFT1, workComplete: false, repairPlannedDate: '2026-10-12',
            inlineDefects: [{severity: 'HIGH', description: 'Péndola rota'}],
            materials: [{materialId: MAT1, warehouseId: WH1, quantity: 2, unit: 'ud'}],
        }]))
        expect(await screen.findByText('Tarea 1 completada')).toBeInTheDocument()
        await waitFor(() => expect(screen.queryByRole('dialog', {name: `Completar ${name} · PRF-0001 - 12-2.27`})).not.toBeInTheDocument())
        // Al entrar, tras iniciar, tras guardar el punto y tras completar: el turno enseña lo que dice el servicio.
        await waitFor(() => expect(readsOf(requests, `${BASE}/shifts/${SHIFT1}/tasks`).length).toBeGreaterThanOrEqual(4))
    })

    it('completar desde la orden elige un turno en curso de su vía, y sin stock-read no se eligen materiales', async () => {
        const completes = recordWrites('post', `${BASE}/orders/${ORDER1}/tasks/${TASK1}/complete`, () => HttpResponse.json(task(TASK1, 1,
            'COMPLETED')))
        const {user, requests} = await openOrder(sessionWith([P.MAINTENANCE_READ, P.MAINTENANCE_WRITE, P.CONFIG_READ]), order({status: 'IN_PROGRESS'}),
            {tasks: {[ORDER1]: [task(TASK1, 1, 'PENDING')]}, shifts: [shift('IN_PROGRESS')]})

        await user.click(await screen.findByRole('button', {name: 'Completar la tarea 1'}))
        const dialog = await screen.findByRole('dialog', {name: 'Completar la tarea 1 · PRF-0001 - 12-2.27'})
        expect(within(dialog).queryByRole('button', {name: 'Añadir material'})).not.toBeInTheDocument()
        expect(dialog).toHaveTextContent('Elegir materiales pide leer el almacén (stock-read).')
        await user.click(within(dialog).getByRole('button', {name: 'Completar'}))
        expect(await within(dialog).findByText('Hace falta un turno en curso de su vía')).toBeInTheDocument()
        expect(completes).toHaveLength(0)

        await choose(user, dialog, 'Turno', 'SH-000001 · 05/10/2026 · EQ-01 - Brigada norte')
        const search = readsOf(requests, `${BASE}/shifts`).at(-1)
        expect([param(search, 'trackId'), param(search, 'status')]).toEqual(['12', 'IN_PROGRESS'])
        await user.click(within(dialog).getByRole('button', {name: 'Completar'}))
        await waitFor(() => expect(completes.map((write) => write.body)).toEqual([{shiftId: SHIFT1}]))
        expect(requests.some((request) => request.pathname.startsWith(STOCK))).toBe(false)
    })

    it('completar desde la orden la tarea de un aislador que une dos vías ofrece los turnos en curso de las dos', async () => {
        const completes = recordWrites('post', `${BASE}/orders/${ORDER1}/tasks/${TASK1}/complete`, () => HttpResponse.json(task(TASK1, 1,
            'COMPLETED')))
        const insulator = {id: ASSET_SYNCED, code: 'SIN-0041', name: 'SI-W41', type: 'SECTION_INSULATOR', trackId: 13, startKp: 12.92, endKp: 12.96,
            sectioning: null, enabled: true, connectedTrackId: 12}
        const onConnected = shift('IN_PROGRESS', {id: SHIFT2, code: 'SH-000002', trackIds: [12]})
        const elsewhere = shift('IN_PROGRESS', {id: SHIFT3, code: 'SH-000003', trackIds: [14]})
        const {user, requests} = await openOrder(sessionWith([P.MAINTENANCE_READ, P.MAINTENANCE_WRITE, P.CONFIG_READ]), order({status: 'IN_PROGRESS'}),
            {tasks: {[ORDER1]: [task(TASK1, 1, 'PENDING', {asset: insulator, taskTypeCodes: ['RG-03']})]}, shifts: [onConnected, elsewhere]})

        await user.click(await screen.findByRole('button', {name: 'Completar la tarea 1'}))
        const dialog = await screen.findByRole('dialog', {name: 'Completar la tarea 1 · SIN-0041 - SI-W41'})
        expect(dialog).toHaveTextContent('Los turnos en curso de sus dos vías')
        await user.click(within(dialog).getByRole('combobox', {name: 'Turno'}))
        expect((await screen.findAllByRole('option')).map((option) => option.textContent)).toEqual(['SH-000002 · 05/10/2026 · EQ-01 - Brigada norte'])
        expect(readsOf(requests, `${BASE}/shifts`).at(-1).searchParams.getAll('trackId')).toEqual(['13', '12'])
        await user.click(screen.getByRole('option', {name: 'SH-000002 · 05/10/2026 · EQ-01 - Brigada norte'}))
        await user.click(within(dialog).getByRole('button', {name: 'Completar'}))
        await waitFor(() => expect(completes.map((write) => write.body)).toEqual([{shiftId: SHIFT2}]))
    })

    it('los perfiles empiezan en los ya revisados y se filtran por el estado de su tarea', async () => {
        const profile = {id: ASSET_SYNCED, code: 'PRF-0001', name: '12-2.27', type: 'PROFILE', trackId: 12, startKp: 12.27, endKp: 12.27,
            sectioning: 'S-3', enabled: true}
        const {user, requests} = await openShift(loginAs('mantenimiento.lector'), shift('IN_PROGRESS'), {
            shiftProfiles: {[SHIFT1]: (status) => (status === 'COMPLETED' ? [profile] : [])},
        })

        await user.click(screen.getByRole('tab', {name: 'Perfiles'}))
        await waitFor(() => expect(dataRows('Perfiles de SH-000001')).toHaveLength(1))
        expect(textsOf(dataRows('Perfiles de SH-000001')[0])).toEqual(['12-2.27', 'PRF-0001', '12.27', 'S-3'])
        expect(param(readsOf(requests, `${BASE}/shifts/${SHIFT1}/profiles`)[0], 'status')).toBe('COMPLETED')
        await choose(user, document.body, 'Tareas', 'Pendiente')
        expect(await screen.findByText('Ningún perfil.')).toBeInTheDocument()
        expect(param(readsOf(requests, `${BASE}/shifts/${SHIFT1}/profiles`).at(-1), 'status')).toBe('PENDING')
        // El filtro no se vacía: sin estado el servicio daría los completados, no «todas».
        expect(within(screen.getByRole('tabpanel', {name: 'Perfiles'})).queryByRole('button', {name: /borrar|limpiar|clear/i})).not.toBeInTheDocument()
        await choose(user, document.body, 'Tareas', 'Pendiente')
        expect(screen.getByRole('combobox', {name: 'Tareas'})).toHaveValue('Pendiente')
        expect(readsOf(requests, `${BASE}/shifts/${SHIFT1}/profiles`).every((read) => param(read, 'status') !== null)).toBe(true)
    })

    it('el parte se pide al abrir su pestaña, enseña lo que compone el servicio y descarga sus ficheros', async () => {
        const closed = shift('CLOSED')
        const row = {number: 1, taskId: TASK1, orderCode: 'MO-000001', executionPackageId: 3, trackId: 12, profileCode: 'PRF-0001',
            profileName: '12-2.27', kp: 12.27, sectioning: 'S-3', switches: [], taskTypeCodes: ['RG-01', 'RG-04'], worksPerformed: 'Revisión general',
            defectsFound: 'DEF-000001', materials: ['MAT-001 2 m'], startedAt: null, completedAt: null, status: 'COMPLETED', workComplete: true,
            repairPlannedDate: null, photoRefs: []}
        const {user, requests} = await openShift(loginAs('mantenimiento.lector'), closed, {shiftReports: {[SHIFT1]: {
            shift: closed, tasksCompleted: 2, tasksPending: 1, profilesReviewed: 2, defectsFound: 1, defectsResolved: 0, rows: [row]}}})
        const saved = captureDownloads()
        expect(readsOf(requests, `${BASE}/shifts/${SHIFT1}/report`)).toHaveLength(0)

        await user.click(screen.getByRole('tab', {name: 'Parte'}))
        expect(await screen.findByLabelText('Resumen del parte')).toHaveTextContent(
            'Tareas: 2 completadas, 1 pendiente · Perfiles revisados: 2 · Defectos: 1 encontrado, 0 resueltos')
        expect(textsOf(dataRows('Parte de SH-000001')[0])).toEqual(['1', 'MO-000001', '12-2.27', '12.27', 'RG-01, RG-04', 'Revisión general',
            'DEF-000001', 'MAT-001 2 m', 'Completada'])
        await user.click(screen.getByRole('button', {name: 'Excel'}))
        await waitFor(() => expect(saved).toEqual(['shift-report-2026-10-05-SH-000001.xlsx']))
        expect(param(readsOf(requests, `${BASE}/shifts/${SHIFT1}/report`).at(-1), 'format')).toBe('xlsx')
        expect(screen.getByRole('button', {name: 'PDF'})).toBeInTheDocument()
        expect(screen.getByText('No se registró ninguna inspección en el turno.')).toBeInTheDocument()
    })

    it('el parte enseña las inspecciones registradas en el turno con su recuento, y cada una abre su ficha', async () => {
        const closed = shift('CLOSED')
        const recorded = {inspectionId: INSPECTION1, code: 'INS-000040', inspectionDate: '2026-10-06', assetCode: 'SIN-0041', assetName: 'SI-W41',
            assetType: 'SECTION_INSULATOR', trackId: 13, kp: 12.921, inspectionKind: 'VISUAL', result: 'UNSAFE', inspector: 'dana',
            detectedDefects: 'Patín quemado', generatedDefectCode: 'DEF-000007', generatedOrderCode: 'MO-000031'}
        const {user} = await openShift(loginAs('mantenimiento.lector'), closed, {
            shiftReports: {[SHIFT1]: {shift: closed, tasksCompleted: 0, tasksPending: 0, profilesReviewed: 0, defectsFound: 0, defectsResolved: 0,
                rows: [], inspectionsRecorded: 1, inspections: [recorded]}},
            inspections: [inspection('UNSAFE')],
        })

        await user.click(screen.getByRole('tab', {name: 'Parte'}))
        expect(await screen.findByLabelText('Resumen del parte')).toHaveTextContent('· Inspecciones: 1')
        await waitFor(() => expect(dataRows('Inspecciones de SH-000001')).toHaveLength(1))
        expect(textsOf(dataRows('Inspecciones de SH-000001')[0])).toEqual(['INS-000040', '06/10/2026', 'SIN-0041 - SI-W41', '12.921', 'Visual',
            'Insegura', 'dana', 'Patín quemado', 'DEF-000007, MO-000031', ''])
        await user.click(screen.getByRole('button', {name: 'Abrir INS-000040'}))
        expect(await screen.findByRole('heading', {name: 'INS-000001 · 20/09/2026'})).toBeInTheDocument()
    })

    it('el historial de un turno dice cómo quedó en cada revisión', async () => {
        const {user} = await openShift(loginAs('mantenimiento.lector'), shift('CLOSED', {netWorkMinutes: 240}), {revisions: {[SHIFT1]: [
            revision(2, 'UPDATED', 'mantenimiento.tecnico', 'HTTP', shift('CLOSED', {netWorkMinutes: 240}))]}})

        await user.click(screen.getByRole('button', {name: 'Historial'}))
        await waitFor(() => expect(dataRows('Historial de SH-000001')).toHaveLength(1))
        expect(textsOf(dataRows('Historial de SH-000001')[0])).toContain('Cerrado · 05/10/2026 · EQ-01 · ocupación Total · 240 min netos')
    })
})

const INSPECTION1 = '3c3c3c3c-0000-4000-8000-000000000061'
const DEFECT1 = '3c3c3c3c-0000-4000-8000-000000000062'
const INSPECTION_ITEM = '3c3c3c3c-0000-4000-8000-000000000063'
const PROFILE_SUMMARY = Object.freeze({id: ASSET_SYNCED, code: 'PRF-0001', name: '12-2.27', type: 'PROFILE', trackId: 12, startKp: 12.27,
    endKp: 12.27, sectioning: 'S-3', enabled: true})

/** Una inspección como la del backoffice: la técnica de ana sobre el perfil 12-2.27, con un punto sin contestar. */
function inspection(result, extra = {}) {
    return {
        id: INSPECTION1, code: 'INS-000001', asset: PROFILE_SUMMARY, executionPackageId: 3, trackId: 12, stationId: null, kp: 12.27,
        inspectionDate: '2026-09-20', inspector: 'ana', inspectionKind: 'TECHNICAL', templateId: null, result, description: null,
        detectedDefects: 'Péndola rota', recommendedActions: null, generatedDefectId: null, generatedOrderId: null, originOrderId: null,
        shiftId: null, items: [checkItem({id: INSPECTION_ITEM})], audit: null, version: 1, ...extra,
    }
}

/** El defecto que salió de esa inspección. */
function defect(status, extra = {}) {
    return {
        id: DEFECT1, code: 'DEF-000001', asset: PROFILE_SUMMARY, inspectionId: INSPECTION1, orderId: null, severity: 'HIGH', status,
        description: 'Péndola rota', technicalNotes: null, detectedAt: '2026-09-20T00:00:00Z', resolvedAt: null, resolutionNotes: null,
        discardReason: null, executionPackageId: 3, trackId: 12, stationId: null, startKp: 12.27, endKp: 12.27, correctionType: null,
        partsReplaced: null, resolvedInShiftId: null, repairPlannedDate: null, foundInTaskId: null, photoRefs: [], audit: null, version: 1,
        ...extra,
    }
}

async function openInspection(session, current, options = {}) {
    const requests = serveMaintenance({teams: TEAMS, ...options, inspections: [current, ...(options.inspections ?? [])]})
    const view = renderRoute(`/mantenimiento/inspecciones/${current.id}`, {session})
    await screen.findByRole('heading', {name: `${current.code} · 20/09/2026`})
    return {...view, requests}
}

async function openDefect(session, current, options = {}) {
    const requests = serveMaintenance({teams: TEAMS, ...options, defects: [current, ...(options.defects ?? [])]})
    const view = renderRoute(`/mantenimiento/defectos/${current.id}`, {session})
    await screen.findByRole('heading', {name: current.code})
    return {...view, requests}
}

const defectStatus = () => screen.getByLabelText('Estado del defecto')

describe('las inspecciones', () => {
    it('se filtran en el servidor, y la ficha ofrece crear lo que encontró o enlaza a lo que ya generó', async () => {
        const requests = serveMaintenance({teams: TEAMS, inspections: [inspection('MAJOR_DEFECT')]})
        const {user, unmount} = await open('/mantenimiento/inspecciones', loginAs('mantenimiento.tecnico'), 'Inspecciones', 1)
        const lists = () => readsOf(requests, `${BASE}/inspections`)

        expect(lists()[0].search).toBe('?page=0&size=50&sort=inspectionDate%2Cdesc&sort=id%2Casc')
        expect(textsOf(dataRows('Inspecciones')[0]).slice(0, 10)).toEqual(['INS-000001', '20/09/2026', 'PRF-0001 - 12-2.27', 'VIA 1 (PAQ NORTE)',
            '12.27', 'Técnica', 'Defecto grave', 'ana', '', ''])
        await choose(user, document.body, 'Resultado', 'Defecto grave')
        await user.type(screen.getByRole('textbox', {name: 'Desde'}), '01/09/2026')
        await user.tab()
        await typeInto(user, document.body, 'Inspector', 'ana')
        await waitFor(() => expect(param(lists().at(-1), 'inspector')).toBe('ana'))
        expect([param(lists().at(-1), 'result'), param(lists().at(-1), 'inspectionFrom')]).toEqual(['MAJOR_DEFECT', '2026-09-01'])
        await waitFor(() => expect(firstColumn('Inspecciones')).toEqual(['INS-000001']))

        await user.click(screen.getByRole('button', {name: 'Abrir INS-000001'}))
        expect(await screen.findByRole('heading', {name: 'INS-000001 · 20/09/2026'})).toBeInTheDocument()
        expect(screen.getByLabelText('Resumen de la inspección')).toHaveTextContent(
            'Activo: PRF-0001 - 12-2.27 · Vía: VIA 1 (PAQ NORTE) · KP 12.27 · Tipo: Técnica · Inspector: ana')
        expect(screen.getByLabelText('Resumen de la inspección')).toHaveTextContent('Defectos observados: Péndola rota')
        expect(screen.getByRole('button', {name: 'Crear defecto'})).toBeInTheDocument()
        expect(screen.getByRole('button', {name: 'Crear orden correctiva'})).toBeInTheDocument()
        expect(screen.queryByRole('button', {name: 'Ver el defecto'})).not.toBeInTheDocument()
        expect(firstColumn('Puntos de INS-000001')).toEqual(['P-01'])
        const defects = recordWrites('post', `${BASE}/inspections/${INSPECTION1}/create-defect`, () => HttpResponse.json(defect('OPEN'),
            {status: 201}))
        await user.click(screen.getByRole('button', {name: 'Crear defecto'}))
        const create = await screen.findByRole('dialog', {name: 'Defecto de INS-000001'})
        expect(within(create).queryByRole('checkbox', {name: 'Registrar como defecto aunque sea leve'})).not.toBeInTheDocument()
        await user.type(within(create).getByRole('textbox', {name: 'Descripción'}), 'Péndola rota en el vano 3')
        await user.click(within(create).getByRole('button', {name: 'Crear el defecto'}))
        await waitFor(() => expect(defects.map((write) => write.body)).toEqual([{description: 'Péndola rota en el vano 3'}]))
        unmount()

        const linked = await openInspection(loginAs('mantenimiento.tecnico'), inspection('MAJOR_DEFECT', {generatedDefectId: DEFECT1,
            generatedOrderId: ORDER1}), {defects: [defect('OPEN')]})
        expect(screen.getByRole('button', {name: 'Ver la orden correctiva'})).toBeInTheDocument()
        expect(screen.queryByRole('button', {name: 'Crear defecto'})).not.toBeInTheDocument()
        expect(screen.queryByRole('button', {name: 'Crear orden correctiva'})).not.toBeInTheDocument()
        await linked.user.click(screen.getByRole('button', {name: 'Ver el defecto'}))
        expect(await screen.findByRole('heading', {name: 'DEF-000001'})).toBeInTheDocument()
        linked.unmount()

        await openInspection(loginAs('mantenimiento.tecnico'), inspection('OK'))
        expect(screen.queryByRole('button', {name: 'Crear defecto'})).not.toBeInTheDocument()
        expect(screen.queryByRole('button', {name: 'Crear orden correctiva'})).not.toBeInTheDocument()
    })

    it('una con defecto leve crea su defecto con force, y su orden correctiva abre la orden', async () => {
        const defects = recordWrites('post', `${BASE}/inspections/${INSPECTION1}/create-defect`, () => HttpResponse.json(defect('OPEN'),
            {status: 201}))
        const orders = recordWrites('post', `${BASE}/inspections/${INSPECTION1}/create-corrective-order`, () => HttpResponse.json(order({
            status: 'DRAFT', type: 'CORRECTIVE'}), {status: 201}))
        const {user, requests, router} = await openInspection(loginAs('mantenimiento.tecnico'), inspection('MINOR_DEFECT'), {
            orders: [order({status: 'DRAFT', type: 'CORRECTIVE'})]})

        await user.click(screen.getByRole('button', {name: 'Crear defecto'}))
        const defectDialog = await screen.findByRole('dialog', {name: 'Defecto de INS-000001'})
        await user.click(within(defectDialog).getByRole('checkbox', {name: 'Registrar como defecto aunque sea leve'}))
        await user.click(within(defectDialog).getByRole('button', {name: 'Crear el defecto'}))
        await waitFor(() => expect(defects.map((write) => write.body)).toEqual([{force: true}]))
        expect(await screen.findByText('Defecto DEF-000001 creado')).toBeInTheDocument()
        await waitFor(() => expect(readsOf(requests, `${BASE}/inspections/${INSPECTION1}`).length).toBeGreaterThanOrEqual(2))

        await user.click(screen.getByRole('button', {name: 'Crear orden correctiva'}))
        const orderDialog = await screen.findByRole('dialog', {name: 'Orden correctiva de INS-000001'})
        await choose(user, orderDialog, 'Prioridad', 'Alta')
        await user.click(within(orderDialog).getByRole('button', {name: 'Crear la orden'}))
        await waitFor(() => expect(orders.map((write) => write.body)).toEqual([{priority: 'HIGH'}]))
        await waitFor(() => expect(router.state.location.pathname).toBe(`/mantenimiento/ordenes/${ORDER1}`))
        expect(await screen.findByRole('heading', {name: 'MO-000001 · Revisión tramo 12'})).toBeInTheDocument()
    })

    it('se da de alta desde una orden de inspección, sobre su activo, y sus puntos se contestan', async () => {
        const created = inspection('OK', {originOrderId: ORDER1})
        const posts = recordWrites('post', `${BASE}/inspections`, () => HttpResponse.json(created, {status: 201}))
        const items = recordWrites('patch', `${BASE}/inspections/${INSPECTION1}/items/${INSPECTION_ITEM}`, () => HttpResponse.json({...created,
            items: [checkItem({id: INSPECTION_ITEM, itemResult: 'OK', version: 2})]}))
        const {user, requests, unmount} = await openOrder(loginAs('mantenimiento.tecnico'), order({status: 'IN_PROGRESS', type: 'INSPECTION'}))

        await user.click(screen.getByRole('tab', {name: 'Inspecciones'}))
        expect(await screen.findByText('La orden no tiene inspecciones.')).toBeInTheDocument()
        expect(param(readsOf(requests, `${BASE}/inspections`)[0], 'originOrderId')).toBe(ORDER1)
        await user.click(screen.getByRole('button', {name: 'Nueva inspección'}))
        const dialog = await screen.findByRole('dialog', {name: 'Nueva inspección'})
        expect(dialog).toHaveTextContent('Inspección de la orden MO-000001 sobre TS-0001 - Tramo 12.')
        expect(within(dialog).queryByRole('combobox', {name: 'Activo'})).not.toBeInTheDocument()
        const date = within(dialog).getByRole('textbox', {name: 'Fecha'})
        await user.clear(date)
        await user.type(date, '20/09/2026')
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))
        await waitFor(() => expect(posts.map((write) => write.body)).toEqual([{assetId: ASSET_OWN, inspectionDate: '2026-09-20',
            inspectionKind: 'VISUAL', result: 'OK', originOrderId: ORDER1}]))
        expect(await screen.findByText('Guardada INS-000001')).toBeInTheDocument()
        await waitFor(() => expect(readsOf(requests, `${BASE}/inspections`).length).toBeGreaterThanOrEqual(2))
        unmount()

        const detail = await openInspection(loginAs('mantenimiento.tecnico'), created)
        await detail.user.click(screen.getByRole('button', {name: 'Contestar puntos'}))
        const point = within(await screen.findByRole('dialog', {name: 'Puntos de INS-000001'})).getByRole('group', {name: 'Punto P-01'})
        await choose(detail.user, point, 'Resultado', 'Correcto')
        await detail.user.click(within(point).getByRole('button', {name: 'Guardar P-01'}))
        await waitFor(() => expect(items).toEqual([{body: {itemResult: 'OK', version: 1}, contentType: MERGE_PATCH}]))
        expect(await screen.findByText('Guardado P-01')).toBeInTheDocument()
        await waitFor(() => expect(textsOf(dataRows('Puntos de INS-000001')[0])[4]).toBe('Correcto'))
    })

    it('el alta puede llevar el turno en que se hizo: los trabajados de la vía de su activo, y otro activo lo vacía', async () => {
        const posts = recordWrites('post', `${BASE}/inspections`, () => HttpResponse.json(inspection('OK', {originOrderId: ORDER1, shiftId: SHIFT1}),
            {status: 201}))
        const {user, requests} = await openOrder(loginAs('mantenimiento.tecnico'), order({status: 'IN_PROGRESS', type: 'INSPECTION'}), {shifts: [
            shift('CLOSED'), shift('PLANNED', {id: SHIFT2, code: 'SH-000002'}), shift('IN_PROGRESS', {id: SHIFT3, code: 'SH-000003', trackIds: [14]}),
        ]})

        await user.click(screen.getByRole('tab', {name: 'Inspecciones'}))
        await user.click(await screen.findByRole('button', {name: 'Nueva inspección'}))
        const dialog = await screen.findByRole('dialog', {name: 'Nueva inspección'})
        await user.click(within(dialog).getByRole('combobox', {name: 'Turno'}))
        // El planificado no se ha trabajado y el de la vía 14 no recorre la del activo.
        expect((await screen.findAllByRole('option')).map((option) => option.textContent))
            .toEqual(['SH-000001 · 05/10/2026 · EQ-01 - Brigada norte · Cerrado'])
        expect(readsOf(requests, `${BASE}/shifts`).at(-1).searchParams.getAll('trackId')).toEqual(['12'])
        await user.click(screen.getByRole('option', {name: 'SH-000001 · 05/10/2026 · EQ-01 - Brigada norte · Cerrado'}))
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))
        await waitFor(() => expect(posts.map((write) => write.body)).toEqual([expect.objectContaining({assetId: ASSET_OWN, originOrderId: ORDER1,
            shiftId: SHIFT1})]))
    })

    it('elegir otro activo en el alta vacía el turno elegido, que podría no recorrer sus vías', async () => {
        const insulator = {id: ASSET_OWN, code: 'SIN-0041', name: 'SI-W41', type: 'SECTION_INSULATOR', trackId: 13, connectedTrackId: 12,
            startKp: 12.92, endKp: 12.96, sectioning: null, enabled: true}
        const requests = serveMaintenance({teams: TEAMS, inspections: [inspection('OK')], assets: [{...PROFILE_SUMMARY}, insulator],
            shifts: [shift('IN_PROGRESS')]})
        const posts = recordWrites('post', `${BASE}/inspections`, () => HttpResponse.json(inspection('OK'), {status: 201}))
        const {user} = await open('/mantenimiento/inspecciones', loginAs('mantenimiento.tecnico'), 'Inspecciones', 1)

        await user.click(screen.getByRole('button', {name: 'Nueva inspección'}))
        const dialog = await screen.findByRole('dialog', {name: 'Nueva inspección'})
        expect(within(dialog).getByRole('combobox', {name: 'Turno'})).toBeDisabled()
        await user.type(within(dialog).getByRole('combobox', {name: 'Activo'}), 'SI')
        await user.click(await screen.findByRole('option', {name: 'SIN-0041 - SI-W41'}))
        // El aislador une la 13 con la 12: el turno de la 12 le vale.
        await choose(user, dialog, 'Turno', 'SH-000001 · 05/10/2026 · EQ-01 - Brigada norte · En curso')
        expect(readsOf(requests, `${BASE}/shifts`).at(-1).searchParams.getAll('trackId')).toEqual(['13', '12'])
        const asset = within(dialog).getByRole('combobox', {name: 'Activo'})
        await user.clear(asset)
        await user.type(asset, '12-2')
        await user.click(await screen.findByRole('option', {name: 'PRF-0001 - 12-2.27'}))
        expect(within(dialog).getByRole('combobox', {name: 'Turno'})).toHaveValue('')
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))
        await waitFor(() => expect(posts).toHaveLength(1))
        expect(posts[0].body).not.toHaveProperty('shiftId')
        expect(posts[0].body.assetId).toBe(ASSET_SYNCED)
    })

    it('una que no existe se dice una vez y vuelve a la lista, y su historial dice cómo quedó', async () => {
        serveMaintenance({teams: TEAMS})
        const missing = '3c3c3c3c-0000-4000-8000-0000000000fd'
        const {router, unmount} = renderRoute(`/mantenimiento/inspecciones/${missing}`, {session: loginAs('mantenimiento.lector')})
        expect(await screen.findByText(`No existe la inspección ${missing}`)).toBeInTheDocument()
        await waitFor(() => expect(router.state.location.pathname).toBe('/mantenimiento/inspecciones'))
        unmount()

        const {user} = await openInspection(loginAs('mantenimiento.lector'), inspection('MAJOR_DEFECT'), {revisions: {[INSPECTION1]: [
            revision(2, 'UPDATED', 'ana', 'HTTP', inspection('MAJOR_DEFECT'))]}})
        expect(screen.queryByRole('button', {name: 'Modificar'})).not.toBeInTheDocument()
        expect(screen.queryByRole('button', {name: 'Crear defecto'})).not.toBeInTheDocument()
        await user.click(screen.getByRole('button', {name: 'Historial'}))
        await waitFor(() => expect(dataRows('Historial de INS-000001')).toHaveLength(1))
        expect(textsOf(dataRows('Historial de INS-000001')[0])).toContain('Técnica · 20/09/2026 · ana · Defecto grave')
    })
})

describe('los defectos', () => {
    const HISTORY = [{id: 'h1', previousStatus: null, newStatus: 'OPEN', changedAt: '2026-09-20T08:00:00Z', changedBy: 'ana',
        comment: 'Created from inspection INS-000001'}]

    it('se filtran en el servidor, y la ficha ofrece lo que admite su estado a quien puede', async () => {
        const requests = serveMaintenance({teams: TEAMS, defects: [defect('OPEN')], defectHistory: {[DEFECT1]: HISTORY}})
        const {user, unmount} = await open('/mantenimiento/defectos', loginAs('mantenimiento.tecnico'), 'Defectos', 1)
        const lists = () => readsOf(requests, `${BASE}/defects`)

        expect(lists()[0].search).toBe('?page=0&size=50&sort=detectedAt%2Cdesc&sort=id%2Casc')
        expect(textsOf(dataRows('Defectos')[0]).slice(2, 9)).toEqual(['PRF-0001 - 12-2.27', 'VIA 1 (PAQ NORTE)', '12.27', 'Alta', 'Abierto', '',
            'Péndola rota'])
        await choose(user, document.body, 'Gravedad', 'Alta')
        await choose(user, document.body, 'Estado', 'Abierto')
        await user.type(screen.getByRole('textbox', {name: 'Detectado desde'}), '01/09/2026')
        await user.tab()
        await waitFor(() => expect(param(lists().at(-1), 'detectedFrom')).toBe(startOfDayInstant('2026-09-01')))
        expect([param(lists().at(-1), 'severity'), param(lists().at(-1), 'status')]).toEqual(['HIGH', 'OPEN'])
        await waitFor(() => expect(firstColumn('Defectos')).toEqual(['DEF-000001']))

        await user.click(screen.getByRole('button', {name: 'Abrir DEF-000001'}))
        expect(await screen.findByRole('heading', {name: 'DEF-000001'})).toBeInTheDocument()
        await waitFor(() => expect(textsOf(dataRows('Estados de DEF-000001')[0]).slice(1)).toEqual(['', 'Abierto', 'ana',
            'Created from inspection INS-000001']))
        for (const name of ['Modificar', 'Vincular a una orden', 'Ver la inspección']) {
            expect(screen.getByRole('button', {name})).toBeInTheDocument()
        }
        expect(screen.queryByRole('button', {name: 'Resolver'})).not.toBeInTheDocument()
        expect(screen.queryByRole('button', {name: 'Descartar'})).not.toBeInTheDocument()
        unmount()

        const open1 = await openDefect(loginAs('mantenimiento.responsable'), defect('OPEN'))
        expect(screen.getByRole('button', {name: 'Resolver'})).toBeInTheDocument()
        expect(screen.getByRole('button', {name: 'Descartar'})).toBeInTheDocument()
        expect(screen.queryByRole('button', {name: 'Cerrar'})).not.toBeInTheDocument()
        open1.unmount()

        await openDefect(loginAs('mantenimiento.responsable'), defect('RESOLVED'))
        expect(screen.getByRole('button', {name: 'Cerrar'})).toBeInTheDocument()
        expect(screen.getByRole('button', {name: 'Modificar'})).toBeInTheDocument()
        for (const name of ['Resolver', 'Descartar', 'Vincular a una orden']) {
            expect(screen.queryByRole('button', {name})).not.toBeInTheDocument()
        }
    })

    it('se vincula a una orden abierta de su vía, se resuelve con el turno tras un TRN-001 y se descarta con su motivo', async () => {
        const links = recordWrites('post', `${BASE}/defects/${DEFECT1}/link-order/${ORDER1}`, () => HttpResponse.json(defect('IN_PROGRESS',
            {orderId: ORDER1})))
        const resolves = recordWrites('post', `${BASE}/defects/${DEFECT1}/resolve`, (_body, call) => (call === 1
            ? maintenanceError(409, 'TRN-001', 'Defect DEF-000001 is linked to order MO-000001 which is PLANNED')
            : HttpResponse.json(defect('RESOLVED', {orderId: ORDER1, resolutionNotes: 'Péndola cambiada'}))))
        const discards = recordWrites('post', `${BASE}/defects/${DEFECT1}/discard`, () => HttpResponse.json(defect('DISCARDED',
            {discardReason: 'Duplicado'})))
        const {user, requests, unmount} = await openDefect(loginAs('mantenimiento.responsable'), defect('OPEN'), {
            orders: [order({status: 'PLANNED', type: 'CORRECTIVE'}), order({id: ORDER2, code: 'MO-000009', status: 'CANCELLED'})],
            shifts: [shift('CLOSED')],
        })

        await user.click(screen.getByRole('button', {name: 'Vincular a una orden'}))
        const link = await screen.findByRole('dialog', {name: 'Vincular DEF-000001 a una orden'})
        await user.click(within(link).getByRole('combobox', {name: 'Orden'}))
        expect((await screen.findAllByRole('option')).map((option) => option.textContent)).toEqual(['MO-000001 · Revisión tramo 12 (planificada)'])
        await user.click(screen.getByRole('option', {name: 'MO-000001 · Revisión tramo 12 (planificada)'}))
        await user.click(within(link).getByRole('button', {name: 'Vincular'}))
        await waitFor(() => expect(links).toHaveLength(1))
        expect(await screen.findByText('DEF-000001 vinculado a MO-000001')).toBeInTheDocument()
        await waitFor(() => expect(defectStatus()).toHaveTextContent('En curso'))
        expect(screen.queryByRole('button', {name: 'Descartar'})).not.toBeInTheDocument()

        await user.click(screen.getByRole('button', {name: 'Resolver'}))
        const resolve = await screen.findByRole('dialog', {name: 'Resolver DEF-000001'})
        await user.click(within(resolve).getByRole('button', {name: 'Resolver'}))
        expect(await within(resolve).findByText('Hay que decir cómo se resolvió')).toBeInTheDocument()
        expect(resolves).toHaveLength(0)
        await user.type(within(resolve).getByRole('textbox', {name: 'Cómo se resolvió'}), 'Péndola cambiada')
        await user.click(within(resolve).getByRole('button', {name: 'Resolver'}))
        expect(await screen.findByText('El estado actual no permite esta operación. Defect DEF-000001 is linked to order MO-000001 which is PLANNED'))
            .toBeInTheDocument()
        expect(screen.getByRole('dialog', {name: 'Resolver DEF-000001'})).toBeInTheDocument()
        await choose(user, resolve, 'Turno en el que se corrigió', 'SH-000001 · 05/10/2026')
        expect(param(readsOf(requests, `${BASE}/shifts`).at(-1), 'trackId')).toBe('12')
        await user.click(within(resolve).getByRole('button', {name: 'Resolver'}))
        await waitFor(() => expect(resolves.map((write) => write.body).at(-1)).toEqual({resolutionNotes: 'Péndola cambiada',
            resolvedInShiftId: SHIFT1}))
        await waitFor(() => expect(defectStatus()).toHaveTextContent('Resuelto'))
        expect(screen.getByLabelText('Resumen del defecto')).toHaveTextContent('Resolución: Péndola cambiada')
        unmount()

        const again = await openDefect(loginAs('mantenimiento.responsable'), defect('OPEN'))
        await again.user.click(screen.getByRole('button', {name: 'Descartar'}))
        const discard = await screen.findByRole('dialog', {name: 'Descartar DEF-000001'})
        await again.user.type(within(discard).getByRole('textbox', {name: 'Motivo'}), 'Duplicado')
        await again.user.click(within(discard).getByRole('button', {name: 'Descartar el defecto'}))
        await waitFor(() => expect(discards.map((write) => write.body)).toEqual([{reason: 'Duplicado'}]))
        expect(await screen.findByText('DEF-000001 descartado')).toBeInTheDocument()
        await waitFor(() => expect(defectStatus()).toHaveTextContent('Descartado'))
    })

    it('el editor vacía la reparación prevista con la versión leída', async () => {
        const patches = recordWrites('patch', `${BASE}/defects/${DEFECT1}`, () => HttpResponse.json(defect('OPEN')))
        const {user} = await openDefect(loginAs('mantenimiento.tecnico'), defect('OPEN', {repairPlannedDate: '2026-10-12'}))

        expect(screen.getByLabelText('Resumen del defecto')).toHaveTextContent('Reparación prevista: 12/10/2026')
        await user.click(screen.getByRole('button', {name: 'Modificar'}))
        const dialog = await screen.findByRole('dialog', {name: 'Modificar DEF-000001'})
        await user.clear(within(dialog).getByRole('textbox', {name: 'Reparación prevista'}))
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))
        await waitFor(() => expect(patches).toEqual([{body: {repairPlannedDate: null, version: 1}, contentType: MERGE_PATCH}]))
        expect(await screen.findByText('Guardado DEF-000001')).toBeInTheDocument()
    })

    it('una orden enseña sus defectos, da de alta uno vinculado a ella y enlaza a su inspección de origen', async () => {
        const posts = recordWrites('post', `${BASE}/defects`, () => HttpResponse.json(defect('IN_PROGRESS', {orderId: ORDER1}), {status: 201}))
        const {user, requests} = await openOrder(loginAs('mantenimiento.tecnico'), order({status: 'IN_PROGRESS', type: 'CORRECTIVE',
            originInspectionId: INSPECTION1}), {defects: [defect('IN_PROGRESS', {orderId: ORDER1})],
            inspections: [inspection('MAJOR_DEFECT', {generatedOrderId: ORDER1})]})
        expect(readsOf(requests, `${BASE}/defects`)).toHaveLength(0)

        await user.click(screen.getByRole('tab', {name: 'Defectos'}))
        await waitFor(() => expect(firstColumn('Defectos de MO-000001')).toEqual(['DEF-000001']))
        expect(param(readsOf(requests, `${BASE}/defects`)[0], 'orderId')).toBe(ORDER1)
        await user.click(screen.getByRole('button', {name: 'Nuevo defecto'}))
        const dialog = await screen.findByRole('dialog', {name: 'Nuevo defecto'})
        expect(dialog).toHaveTextContent('Defecto de la orden MO-000001 sobre TS-0001 - Tramo 12; queda vinculado a ella.')
        expect(within(dialog).queryByRole('combobox', {name: 'Activo'})).not.toBeInTheDocument()
        await choose(user, dialog, 'Gravedad', 'Alta')
        await user.type(within(dialog).getByRole('textbox', {name: 'Descripción'}), 'Péndola rota')
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))
        await waitFor(() => expect(posts.map((write) => write.body)).toEqual([{assetId: ASSET_OWN, severity: 'HIGH', description: 'Péndola rota',
            orderId: ORDER1}]))
        await waitFor(() => expect(readsOf(requests, `${BASE}/defects`).length).toBeGreaterThanOrEqual(2))

        await user.click(screen.getByRole('tab', {name: 'Inspecciones'}))
        expect(await screen.findByText('La orden no tiene inspecciones.')).toBeInTheDocument()
        expect(screen.queryByRole('button', {name: 'Nueva inspección'})).not.toBeInTheDocument()

        await user.click(screen.getByRole('button', {name: 'Inspección de origen'}))
        expect(await screen.findByRole('heading', {name: 'INS-000001 · 20/09/2026'})).toBeInTheDocument()
    })

    it('uno que no existe se dice una vez y vuelve a la lista, y su historial dice cómo quedó', async () => {
        serveMaintenance({teams: TEAMS})
        const missing = '3c3c3c3c-0000-4000-8000-0000000000fc'
        const {router, unmount} = renderRoute(`/mantenimiento/defectos/${missing}`, {session: loginAs('mantenimiento.lector')})
        expect(await screen.findByText(`No existe el defecto ${missing}`)).toBeInTheDocument()
        await waitFor(() => expect(router.state.location.pathname).toBe('/mantenimiento/defectos'))
        unmount()

        const {user} = await openDefect(loginAs('mantenimiento.lector'), defect('OPEN', {repairPlannedDate: '2026-10-12'}), {revisions: {[DEFECT1]: [
            revision(3, 'UPDATED', 'ana', 'HTTP', defect('OPEN', {repairPlannedDate: '2026-10-12'}))]}})
        expect(screen.queryByRole('button', {name: 'Modificar'})).not.toBeInTheDocument()
        await user.click(screen.getByRole('button', {name: 'Historial'}))
        await waitFor(() => expect(dataRows('Historial de DEF-000001')).toHaveLength(1))
        expect(textsOf(dataRows('Historial de DEF-000001')[0])).toContain('Alta · Abierto · reparar el 12/10/2026')
    })
})

describe('los informes', () => {
    afterEach(() => {
        delete URL.createObjectURL
        delete URL.revokeObjectURL
    })

    it('el avance pinta las cifras del servicio con los nombres, y sus ficheros aparecen tras consultar; un fallo no deja nada', async () => {
        const from = startOfDayInstant('2026-09-01')
        const to = endOfDayInstant('2026-09-30')
        const row = {executionPackageId: 3, trackId: 12, assetType: 'PROFILE', totalAssets: 40, checkedAssets: 18, completionRatio: 0.45,
            coveredKm: 5.4, totalKm: 12}
        const requests = serveMaintenance({reports: {progress: (url) => (has(url, 'trackId')
            ? HttpResponse.json({from, to, totalAssets: 40, checkedAssets: 18, completionRatio: 0.45, coveredKm: 5.4, totalKm: 12, rows: [row]})
            : HttpResponse.json({status: 503, error: 'Service Unavailable', message: null}, {status: 503}))}})
        const {user} = renderRoute('/mantenimiento/informes', {session: loginAs('mantenimiento.lector')})
        const saved = captureDownloads()
        const reads = () => readsOf(requests, `${BASE}/reports/progress`)

        await user.click(await screen.findByRole('button', {name: 'Consultar'}))
        expect(await screen.findByText(/El servicio no está disponible ahora mismo/)).toBeInTheDocument()
        expect(screen.queryByRole('button', {name: 'Excel'})).not.toBeInTheDocument()

        await choose(user, document.body, 'Paquete', 'PAQ NORTE')
        await choose(user, document.body, 'Vía', 'VIA 1 (PAQ NORTE)')
        await choose(user, document.body, 'Tipo de activo', 'Perfil')
        await user.type(screen.getByRole('textbox', {name: 'Desde'}), '01/09/2026')
        await user.type(screen.getByRole('textbox', {name: 'Hasta'}), '30/09/2026')
        await user.tab()
        await user.click(screen.getByRole('button', {name: 'Consultar'}))

        expect(await screen.findByLabelText('Resumen del avance')).toHaveTextContent('18 de 40 activos revisados (45 %) · 5.4 de 12 km')
        expect(['executionPackageId', 'trackId', 'assetType', 'from', 'to'].map((name) => param(reads().at(-1), name)))
            .toEqual(['3', '12', 'PROFILE', from, to])
        expect(textsOf(dataRows('Avance por paquete, vía y tipo')[0])).toEqual(['PAQ NORTE', 'VIA 1 (PAQ NORTE)', 'Perfil', '18 de 40', '45 %',
            '5.4 de 12 km'])
        await user.click(screen.getByRole('button', {name: 'Excel'}))
        await waitFor(() => expect(saved).toEqual(['progress-report.xlsx']))
        expect([param(reads().at(-1), 'format'), param(reads().at(-1), 'trackId')]).toEqual(['xlsx', '12'])
        expect(screen.getByRole('button', {name: 'PDF'})).toBeInTheDocument()
    })

    it('el mensual ofrece los últimos 24 meses con el actual, pide el mes y descarga lo consultado aunque cambien los filtros', async () => {
        const now = new Date()
        const current = new Date(now.getFullYear(), now.getMonth(), 1)
        const last = new Date(now.getFullYear(), now.getMonth() - 1, 1)
        const yearMonth = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
        const label = (date) => `${new Intl.DateTimeFormat('es', {month: 'long'}).format(date)} ${date.getFullYear()}`
        const requests = serveMaintenance({reports: {monthly: (url) => HttpResponse.json({month: param(url, 'month'), executionPackageId: 3,
            shiftsPlanned: 8, shiftsClosed: 6, shiftsCancelled: 1, netWorkMinutes: 1440, averageNetMinutesPerShift: 240, ordersCompleted: 3,
            tasksCompleted: 45, profilesChecked: 44, coveredKm: 2.9, defectsDetected: 5, defectsResolved: 3, correctiveOrdersCreated: 2,
            materials: [{materialId: MAT1, materialCode: 'MAT-001', unit: 'm', consumedQuantity: 12.5}]})}})
        const {user} = renderRoute('/mantenimiento/informes', {session: loginAs('mantenimiento.lector')})
        const saved = captureDownloads()
        const reads = () => readsOf(requests, `${BASE}/reports/monthly`)

        await user.click(await screen.findByRole('tab', {name: 'Mensual'}))
        const month = await screen.findByRole('combobox', {name: 'Mes'})
        expect(month).toHaveValue(label(current))
        await user.click(month)
        const options = await screen.findAllByRole('option')
        expect(options).toHaveLength(24)
        expect(options[1]).toHaveTextContent(label(last))
        await user.click(options[1])
        // Volver a elegir lo elegido lo deja vacío: el botón de vaciar de Mantine no se ofrece a un lector de pantalla.
        await choose(user, document.body, 'Mes', label(last))
        await user.click(screen.getByRole('button', {name: 'Consultar'}))
        expect(await screen.findByText('Elige un mes')).toBeInTheDocument()
        expect(reads()).toHaveLength(0)

        await choose(user, document.body, 'Mes', label(last))
        await choose(user, document.body, 'Paquete', 'PAQ NORTE')
        await user.click(screen.getByRole('button', {name: 'Consultar'}))
        const summary = await screen.findByLabelText('Resumen del mes')
        expect(summary).toHaveTextContent('Turnos: 8 planificados, 6 cerrados, 1 cancelado · 1440 min netos (240 por turno)')
        expect(summary).toHaveTextContent('Órdenes completadas: 3 · Tareas completadas: 45 · Perfiles revisados: 44 · 2.9 km')
        expect(summary).toHaveTextContent('Defectos: 5 detectados, 3 resueltos · Órdenes correctivas: 2')
        expect([param(reads()[0], 'month'), param(reads()[0], 'executionPackageId')]).toEqual([yearMonth(last), '3'])
        expect(textsOf(dataRows('Materiales consumidos en el mes')[0])).toEqual(['MAT-001', '12.5', 'm'])

        await choose(user, document.body, 'Paquete', 'PAQ SUR')
        await user.click(screen.getByRole('button', {name: 'PDF'}))
        await waitFor(() => expect(saved).toEqual([`monthly-report-${yearMonth(last)}.pdf`]))
        expect(['month', 'executionPackageId', 'format'].map((name) => param(reads().at(-1), name))).toEqual([yearMonth(last), '3', 'pdf'])
    })
})

describe('abrir una fila', () => {
    it('una orden, un turno, una inspección o un defecto se abren con doble clic; un clic no abre nada', async () => {
        const created = {id: 'h1', previousStatus: null, newStatus: 'OPEN', changedAt: '2026-09-20T08:00:00Z', changedBy: 'ana', comment: null}
        serveMaintenance({teams: TEAMS, orders: [order()], shifts: [shift('IN_PROGRESS')], inspections: [inspection('MAJOR_DEFECT')],
            defects: [defect('OPEN')], defectHistory: {[DEFECT1]: [created]}})
        const lists = [
            ['/mantenimiento', 'Órdenes', 'MO-000001', 'MO-000001 · Revisión tramo 12', `/mantenimiento/ordenes/${ORDER1}`],
            ['/mantenimiento/turnos', 'Turnos', 'SH-000001', 'SH-000001 · 05/10/2026', `/mantenimiento/turnos/${SHIFT1}`],
            ['/mantenimiento/inspecciones', 'Inspecciones', 'INS-000001', 'INS-000001 · 20/09/2026', `/mantenimiento/inspecciones/${INSPECTION1}`],
            ['/mantenimiento/defectos', 'Defectos', 'DEF-000001', 'DEF-000001', `/mantenimiento/defectos/${DEFECT1}`],
        ]
        for (const [path, name, code, heading, detail] of lists) {
            const {user, router, unmount} = await open(path, loginAs('mantenimiento.lector'), name, 1)
            await user.click(rowOf(name, code))
            expect(router.state.location.pathname).toBe(path)
            await user.dblClick(rowOf(name, code))
            expect(await screen.findByRole('heading', {name: heading})).toBeInTheDocument()
            expect(router.state.location.pathname).toBe(detail)
            unmount()
        }
    })

    it('las órdenes de un activo también se abren con doble clic', async () => {
        serveMaintenance({assets: [ownSection(ASSET_OWN, 'TS-0001', true)], assetOrders: {[ASSET_OWN]: [order()]}, orders: [order()]})
        const {user, router} = await open('/mantenimiento/activos', loginAs('mantenimiento.lector'), 'Activos', 1)

        await user.click(within(rowOf('Activos', 'TS-0001')).getByRole('button', {name: 'Órdenes de TS-0001 - Tramo TS-0001'}))
        await waitFor(() => expect(firstColumn('Órdenes de TS-0001 - Tramo TS-0001')).toEqual(['MO-000001']))
        await user.click(rowOf('Órdenes de TS-0001 - Tramo TS-0001', 'MO-000001'))
        expect(router.state.location.pathname).toBe('/mantenimiento/activos')
        await user.dblClick(rowOf('Órdenes de TS-0001 - Tramo TS-0001', 'MO-000001'))
        expect(await screen.findByRole('heading', {name: 'MO-000001 · Revisión tramo 12'})).toBeInTheDocument()
        expect(router.state.location.pathname).toBe(`/mantenimiento/ordenes/${ORDER1}`)
    })
})

/** El panel, el mapa y el esquema de mto-maintenance y de mto-configuration; devuelve lo que se pidió. */
function serveOverview({onDashboard = () => HttpResponse.json(dashboard()), onMap = () => HttpResponse.json(maintenanceMap()),
    onSchematic = () => HttpResponse.json(schematic())} = {}) {
    const requests = []
    serveConfiguration(requests)
    const serve = (path, respond) => server.use(http.get(path, ({request}) => {
        const url = new URL(request.url)
        requests.push(url)
        return respond(url)
    }))
    serve(`${BASE}/reports/dashboard`, onDashboard)
    serve(`${BASE}/reports/map`, onMap)
    serve(`${CONFIGURATION}/tracks/:trackId/schematic`, onSchematic)
    serve(`${CONFIGURATION}/tracks/map`, () => HttpResponse.json(tracksMap()))
    return {requests, asked: (path) => requests.filter((url) => url.pathname === path)}
}

/** Lo mismo que responde mantenimiento, sin los nombres de Infraestructura: no le han llegado todavía. */
function withoutNames(response) {
    const unnamed = JSON.parse(JSON.stringify(response, (key, value) => (['executionPackageName', 'trackName'].includes(key) ? null : value)))
    unnamed.tracks?.forEach((track) => track.stations.forEach((station) => Object.assign(station, {name: null, fullName: null})))
    return unnamed
}

describe('el panel de mantenimiento', () => {
    const DASHBOARD = `${BASE}/reports/dashboard`
    const tile = (name) => screen.getByRole('group', {name})
    const barsOf = (name) => within(screen.getByRole('list', {name})).getAllByRole('listitem').map((row) => row.textContent)

    it('dice el avance y los defectos del año con las cifras del servicio, y lo desconocido no lo rompe', async () => {
        const {asked} = serveOverview()
        renderRoute('/mantenimiento/panel', {session: loginAs('mantenimiento.lector')})

        expect(await screen.findByText('Lo revisado y los defectos del 01/01/2026 al 29/12/2026')).toBeInTheDocument()
        const year = new Date().getFullYear()
        expect(param(asked(DASHBOARD)[0], 'from')).toBe(`${year}-01-01`)
        expect(has(asked(DASHBOARD)[0], 'executionPackageId')).toBe(false)

        expect(tile('Avance')).toHaveTextContent('48 %96 de 200 activos')
        expect(tile('Km revisados')).toHaveTextContent('24.8 kmde 51.2 km')
        expect(tile('Defectos abiertos')).toHaveTextContent('74 al empezar · 3 en reparación')
        expect(tile('Defectos resueltos')).toHaveTextContent('50 %7 de 14 en el periodo')
        expect(tile('Tiempo en resolver')).toHaveTextContent('24.8 díasCríticos: —')
        expect(tile('Críticos abiertos')).toHaveTextContent('1El más antiguo, DEF-000012: 41 días')
        expect(within(tile('Críticos abiertos')).getByRole('link', {name: 'DEF-000012'})).toHaveAttribute('href', `/mantenimiento/defectos/${OPEN_DEFECT}`)

        expect(barsOf('Avance por paquete')).toEqual(['PAQ NORTE60 %', 'PAQ SUR12 %'])
        expect(barsOf('Avance por tipo de activo')).toEqual(['Perfil50 %', 'Seccionador33 %', 'Desconocido25 %'])
        expect(barsOf('Defectos abiertos por gravedad')).toEqual(['Crítica114 %', 'Alta229 %', 'Media457 %', 'Leve00 %'])
        expect(barsOf('Abiertos y resueltos por gravedad')).toEqual(['Crítica1/2', 'Alta1/3', 'Media3/7', 'Leve2/2'])
        expect(barsOf('Vías con más defectos abiertos')).toEqual(['PAQ NORTE · VIA 15', 'PAQ NORTE · Sin vía2'])
        expect(barsOf('Antigüedad de los abiertos')).toEqual(['Menos de 7 días0', 'De 7 a 30 días2', 'De 1 a 3 meses4', 'Más de 3 meses1'])
        expect(screen.getByRole('img', {name: 'Defectos por mes. ene: 4 detectados, 0 resueltos; feb: 6 detectados, 7 resueltos'})).toBeInTheDocument()
        // Un trozo por cifra, ninguno por un cero.
        expect(document.querySelectorAll('circle[data-slice]')).toHaveLength(3 + 3)
    })

    it('se elige de qué se mira, y queda en la URL: todo, un paquete o una vía, y el periodo', async () => {
        const {asked} = serveOverview()
        const {user, router} = renderRoute('/mantenimiento/panel', {session: loginAs('mantenimiento.lector')})
        await screen.findByRole('list', {name: 'Avance por paquete'})
        expect(screen.queryByRole('combobox', {name: 'Paquete'})).not.toBeInTheDocument()
        const scope = within(screen.getByRole('radiogroup', {name: 'Ámbito'}))

        await user.click(scope.getByRole('radio', {name: 'Por vía'}))
        expect(router.state.location.search).toBe('?executionPackageId=3&trackId=12')
        await waitFor(() => expect(param(asked(DASHBOARD).at(-1), 'trackId')).toBe('12'))
        expect(await screen.findByRole('list', {name: 'Avance por vía'})).toBeInTheDocument()
        // Otro paquete lleva a su primera vía.
        await choose(user, document.body, 'Paquete', 'PAQ SUR')
        expect(router.state.location.search).toBe('?executionPackageId=5&trackId=20')
        await user.click(scope.getByRole('radio', {name: 'Por paquete'}))
        expect(router.state.location.search).toBe('?executionPackageId=5')
        await choose(user, document.body, 'Periodo', 'El año pasado')
        expect(router.state.location.search).toBe('?executionPackageId=5&period=LAST_YEAR')
        const last = new Date().getFullYear() - 1
        await waitFor(() => expect([param(asked(DASHBOARD).at(-1), 'from'), param(asked(DASHBOARD).at(-1), 'to')]).toEqual([`${last}-01-01`, `${last}-12-31`]))
        await user.click(scope.getByRole('radio', {name: 'Global'}))
        expect(router.state.location.search).toBe('?period=LAST_YEAR')
    })

    it('un paquete lleva a sus vías, y una vía, a su mapa con el mismo periodo', async () => {
        serveOverview()
        const {user, router} = renderRoute('/mantenimiento/panel?period=LAST_3_MONTHS', {session: loginAs('mantenimiento.lector')})

        await user.click(await screen.findByRole('button', {name: 'Ver las vías de PAQ NORTE: 60 %'}))
        expect(router.state.location.search).toBe('?executionPackageId=3&period=LAST_3_MONTHS')
        await user.click(await screen.findByRole('button', {name: 'Ver en el mapa VIA 2: 20 %'}))
        expect(`${router.state.location.pathname}${router.state.location.search}`).toBe('/mantenimiento/mapa?executionPackageId=3&trackId=14&period=LAST_3_MONTHS')
    })

    it('se descarga lo que se ve, y si no llega se dice en su sitio', async () => {
        const saved = []
        Object.defineProperty(URL, 'createObjectURL', {value: vi.fn(() => 'blob:mto/1'), configurable: true})
        Object.defineProperty(URL, 'revokeObjectURL', {value: vi.fn(), configurable: true})
        vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function click() {
            saved.push(this.download)
        })
        const {asked} = serveOverview({onDashboard: (url) => (has(url, 'format')
            ? new HttpResponse('PK', {headers: {'Content-Disposition': `attachment; filename="maintenance-dashboard.${param(url, 'format')}"`}})
            : HttpResponse.json(dashboard()))})
        const {user, unmount} = renderRoute('/mantenimiento/panel?executionPackageId=3', {session: loginAs('mantenimiento.lector')})
        await user.click(await screen.findByRole('button', {name: 'Descargar el panel en PDF'}))
        await waitFor(() => expect(saved).toEqual(['maintenance-dashboard.pdf']))
        await user.click(screen.getByRole('button', {name: 'Descargar el panel en Excel'}))
        await waitFor(() => expect(saved).toHaveLength(2))
        expect(asked(DASHBOARD).filter((url) => has(url, 'format')).map((url) => [param(url, 'format'), param(url, 'executionPackageId')]))
            .toEqual([['pdf', '3'], ['xlsx', '3']])
        unmount()

        serveOverview({onDashboard: () => maintenanceError(500, 'APP-500', 'Boom')})
        renderRoute('/mantenimiento/panel', {session: loginAs('mantenimiento.lector')})
        expect(await screen.findByText(/^No se ha podido leer el panel: /)).toHaveAttribute('role', 'alert')
        expect(screen.getByRole('button', {name: 'Descargar el panel en PDF'})).toBeDisabled()
    })

    it('las cuentas de las gráficas: ejes redondos, anillos con su hueco y cifras sin inventar', () => {
        expect(countAxis([0, 0])).toEqual({top: 1, ticks: [0, 1]})
        expect(countAxis([3])).toEqual({top: 3, ticks: [0, 1, 2, 3]})
        expect(countAxis([54, 12]).ticks).toEqual([0, 20, 40, 60])
        expect(donutArcs([{label: 'a', value: 0}])).toEqual([])
        expect(donutArcs([{label: 'a', value: 5}, {label: 'b', value: 0}])).toEqual([{label: 'a', value: 5, start: 0, sweep: 360}])
        expect(donutArcs([{label: 'a', value: 1}, {label: 'b', value: 3}]).map(({start, sweep}) => [start, sweep])).toEqual([[1, 88], [91, 268]])
        expect([percentText(null), percentText('0.4850'), decimalText(null), decimalText(24.75), daysText(1), daysText(null)]).toEqual(['—', '49 %', '—', '24.8', '1 día', '—'])
        // El periodo son días de quien mira, y uno a medida manda sobre su nombre.
        const today = new Date(2026, 2, 31)
        expect(datesOf({period: 'LAST_3_MONTHS'}, today)).toEqual({from: '2026-01-01', to: '2026-03-31'})
        expect(datesOf({period: 'LAST_12_MONTHS'}, today)).toEqual({from: '2025-04-01', to: '2026-03-31'})
        expect(datesOf(readPeriod(new URLSearchParams('period=NEVER')), today)).toEqual({from: '2026-01-01', to: '2026-03-31'})
        expect(readPeriod(new URLSearchParams('period=LAST_YEAR&from=2026-02-01'))).toEqual({period: 'CUSTOM', from: '2026-02-01', to: null})
    })

    it('si mantenimiento no sabe un nombre se dice el de Infraestructura; sin poder leerla, el id', async () => {
        serveOverview({onDashboard: () => HttpResponse.json(withoutNames(dashboard()))})
        const everything = renderRoute('/mantenimiento/panel', {session: loginAs('mantenimiento.lector')})
        await screen.findByRole('list', {name: 'Avance por paquete'})
        await waitFor(() => expect(barsOf('Avance por paquete')).toEqual(['PAQ NORTE60 %', 'PAQ SUR12 %']))
        expect(barsOf('Vías con más defectos abiertos')).toEqual(['PAQ NORTE · VIA 15', 'PAQ NORTE · Sin vía2'])
        everything.unmount()

        const onePackage = renderRoute('/mantenimiento/panel?executionPackageId=3', {session: loginAs('mantenimiento.lector')})
        await screen.findByRole('list', {name: 'Avance por vía'})
        await waitFor(() => expect(barsOf('Avance por vía')).toEqual(['VIA 180 %', 'VIA 220 %']))
        onePackage.unmount()

        renderRoute('/mantenimiento/panel', {session: sessionWith([P.MAINTENANCE_READ])})
        await screen.findByRole('list', {name: 'Avance por paquete'})
        expect(barsOf('Avance por paquete')).toEqual(['Paquete #360 %', 'Paquete #512 %'])
    })
})

describe('el mapa de mantenimiento', () => {
    const MAP = `${BASE}/reports/map`
    const drawing = () => screen.findByRole('group', {name: 'Esquema de la vía VIA 1'})
    const colorsOf = (container, kind) => [...container.querySelectorAll(`[data-kind="${kind}"]`)].map((node) => node.querySelector('[data-state-color]')?.dataset.stateColor)

    it('dibuja cada vía entera y un trozo con sus ménsulas, cada cosa con su estado, sus defectos y su ficha', async () => {
        const {asked} = serveOverview()
        const {user} = renderRoute('/mantenimiento/mapa', {session: loginAs('mantenimiento.lector')})

        // Sin paquete en la URL, el primero.
        const ribbons = await screen.findByRole('list', {name: 'Vías'})
        expect(param(asked(MAP)[0], 'executionPackageId')).toBe('3')
        expect(screen.getByLabelText('Resumen del mapa')).toHaveTextContent('26 activos · 14 revisados · 2 defectos abiertos · 1 resuelto · del 01/01/2026 al 29/12/2026')
        expect(within(ribbons).getAllByRole('img').map((ribbon) => ribbon.getAttribute('aria-label')))
            .toEqual(['PAQ NORTE · VIA 1: 48 % revisado, 2 defectos abiertos', 'PAQ NORTE · VIA 2: 100 % revisado, 0 defectos abiertos'])
        expect(ribbons.querySelectorAll('rect[data-run]')).toHaveLength(3)

        // Se abre por el defecto abierto más grave: el del poste 16, con el que ya se resolvió en la misma marca.
        const svg = await drawing()
        expect(screen.getByText('Postes 9 a 20 de 20 · KP 17+400 a 17+950')).toBeInTheDocument()
        await waitFor(() => expect(svg.querySelectorAll('[data-kind="arm"]')).toHaveLength(12))
        expect(svg.querySelectorAll('[data-row="poleType"]')[0]).toHaveTextContent('HEB-240')
        expect(colorsOf(svg, 'pole').slice(0, 3)).toEqual([STATE_COLORS.CHECKED, STATE_COLORS.CHECKED, STATE_COLORS.PENDING])
        expect(svg).toHaveTextContent('SNT · Sants')
        expect(within(svg).getAllByRole('button').map((pin) => [pin.getAttribute('aria-label'), pin.querySelector('text').textContent])).toEqual([
            ['12-16: DEF-000012, alta, abierto; DEF-000009, crítica, resuelto', '2'],
            ['Tramo norte: DEF-000015, leve, abierto', '!'],
        ])

        await user.click(within(svg).getAllByRole('button')[0])
        const details = screen.getByRole('region', {name: 'Perfil 12-16'})
        expect(details).toHaveTextContent('EstadoPendienteKP17+750Ménsulas1Última revisiónNunca')
        expect(within(details).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
            'DEF-000012AltaEn cursoPéndola rotaAbierto el 18/11/2026, hace 41 díasAbrir defectoOrden MO-000007',
            'DEF-000009CríticaResueltoPéndola rotaResuelto el 04/03/2026, en 1 díaAbrir defecto',
        ])
        expect(within(details).getByRole('link', {name: 'Orden MO-000007'})).toHaveAttribute('href', `/mantenimiento/ordenes/${REPAIR_ORDER}`)
        expect(within(details).getByRole('link', {name: 'Abrir el defecto DEF-000012'})).toHaveAttribute('href', `/mantenimiento/defectos/${OPEN_DEFECT}`)
    })

    it('los seccionadores y los aisladores van con su estado, se recorre la vía y se busca un sitio por su nombre', async () => {
        serveOverview()
        const {user} = renderRoute('/mantenimiento/mapa?executionPackageId=3', {session: loginAs('mantenimiento.lector')})
        const svg = await drawing()

        await user.click(screen.getByRole('button', {name: 'Tramo anterior'}))
        expect(screen.getByText('Postes 1 a 12 de 20 · KP 17+000 a 17+550')).toBeInTheDocument()
        expect(screen.getByRole('button', {name: 'Tramo anterior'})).toBeDisabled()
        await waitFor(() => expect(colorsOf(svg, 'disconnector')).toEqual([STATE_COLORS.IN_PROGRESS]))
        expect(colorsOf(svg, 'insulator')).toEqual([STATE_COLORS.CHECKED])
        await user.click(svg.querySelector('[data-kind="insulator"] text'))
        expect(screen.getByRole('region', {name: 'Aislador de sección SI W31-W41'})).toHaveTextContent('Última revisión01/02/2026Sin defectos en el periodo.')
        await user.click(svg.querySelector('[data-kind="disconnector"] circle'))
        expect(screen.getByRole('region', {name: 'Seccionador HSA-NS1'})).toHaveTextContent('Próxima31/12/2026')
        // El que no se sabe dónde va se dice aparte, y también se abre.
        expect(screen.getByText('1 equipo de esta vía no se sabe dónde va:')).toBeInTheDocument()
        await user.click(screen.getByRole('button', {name: 'HSA-SUB1'}))
        expect(screen.getByRole('region', {name: 'Seccionador HSA-SUB1'})).toHaveTextContent('EstadoPendiente')

        await choose(user, document.body, 'Buscar un poste o un defecto', 'DEF-000015 · PAQ NORTE · VIA 1')
        expect(screen.getByText('Postes 9 a 20 de 20 · KP 17+400 a 17+950')).toBeInTheDocument()
        expect(screen.getByRole('region', {name: 'Tramo de vía Tramo norte'})).toHaveTextContent('DEF-000015')
        await user.click(screen.getByRole('button', {name: 'Ver PAQ NORTE · VIA 2'}))
        expect(await screen.findByText('Postes 1 a 3 de 3 · KP 17+000 a 17+100')).toBeInTheDocument()
    })

    it('los filtros viajan en la URL y al servicio, lo que no casa se atenúa y se quitan de una vez', async () => {
        const filtered = () => {
            const map = maintenanceMap()
            const [track] = map.tracks
            track.poles.forEach((pole, index) => {
                pole.matches = index === 15
            })
            track.equipment.forEach((item) => {
                item.matches = false
            })
            track.defects.forEach((defect) => {
                defect.matches = defect.id !== SECTION_DEFECT
            })
            return {...map, matching: {assets: 1, checked: 0, inProgress: 0, pending: 1, openDefects: 1, resolvedDefects: 1}}
        }
        const {asked} = serveOverview({onMap: (url) => HttpResponse.json(has(url, 'severity') ? filtered() : maintenanceMap())})
        const {user, router} = renderRoute('/mantenimiento/mapa?executionPackageId=3', {session: loginAs('mantenimiento.lector')})
        await drawing()
        const filters = within(screen.getByRole('group', {name: 'Buscar en el mapa'}))
        expect(filters.queryByRole('button', {name: 'Quitar filtros'})).not.toBeInTheDocument()

        await user.click(filters.getByRole('checkbox', {name: 'Perfiles'}))
        await user.click(filters.getByRole('checkbox', {name: 'Pendiente'}))
        await user.click(filters.getByRole('checkbox', {name: 'Alta'}))
        await user.click(filters.getByRole('checkbox', {name: 'Crítica'}))
        await choose(user, document.body, 'Defectos', 'Con defectos abiertos')
        await choose(user, document.body, 'Estación', 'Sants (PAQ NORTE)')
        await user.type(filters.getByRole('textbox', {name: 'Desde KP'}), '17+x')
        await user.tab()
        expect(filters.getByText('KP no válido')).toBeInTheDocument()
        await user.clear(filters.getByRole('textbox', {name: 'Desde KP'}))
        await user.type(filters.getByRole('textbox', {name: 'Desde KP'}), '17+500{Enter}')

        const search = new URLSearchParams(router.state.location.search)
        expect(Object.fromEntries(search)).toEqual({executionPackageId: '3', stationId: '4', assetType: 'PROFILE', state: 'PENDING', severity: 'HIGH,CRITICAL', defects: 'OPEN', fromKp: '17500'})
        await waitFor(() => expect(asked(MAP).at(-1).searchParams.getAll('severity')).toEqual(['HIGH', 'CRITICAL']))
        const url = asked(MAP).at(-1)
        expect(['stationId', 'assetType', 'state', 'defects', 'fromKp', 'toKp'].map((name) => param(url, name))).toEqual(['4', 'PROFILE', 'PENDING', 'OPEN', '17500', null])
        await waitFor(() => expect(screen.getByLabelText('Resumen del mapa')).toHaveTextContent(/^1 de 26 activos · 0 revisados · 1 defecto abierto/))
        const svg = await drawing()
        expect([...svg.querySelectorAll('[data-kind="pole"]:not([data-faded])')].map((node) => node.dataset.id)).toEqual(['1215'])

        await user.click(filters.getByRole('button', {name: 'Quitar filtros'}))
        expect(router.state.location.search).toBe('?executionPackageId=3')
    })

    it('sin leer configuración, o si su esquema falla, el dibujo sale igual con lo que sabe mantenimiento', async () => {
        const {asked} = serveOverview()
        const {unmount} = renderRoute('/mantenimiento/mapa', {session: sessionWith([P.MAINTENANCE_READ])})
        let svg = await drawing()
        expect(has(asked(MAP)[0], 'executionPackageId')).toBe(false)
        expect(asked(`${CONFIGURATION}/tracks/12/schematic`)).toHaveLength(0)
        expect(svg.querySelectorAll('[data-kind="pole"]')).toHaveLength(12)
        expect(svg.querySelectorAll('[data-kind="arm"]')).toHaveLength(12)
        unmount()

        serveOverview({onSchematic: () => HttpResponse.json({status: 500}, {status: 500})})
        renderRoute('/mantenimiento/mapa', {session: loginAs('mantenimiento.lector')})
        svg = await drawing()
        expect(svg.querySelectorAll('[data-kind="pole"]')).toHaveLength(12)
        expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    })

    it('si mantenimiento no sabe un nombre se dice el de Infraestructura; sin poder leerla, el id', async () => {
        serveOverview({onMap: () => HttpResponse.json(withoutNames(maintenanceMap()))})
        const {user, unmount} = renderRoute('/mantenimiento/mapa?executionPackageId=3', {session: loginAs('mantenimiento.lector')})
        const ribbonsOf = (list) => within(list).getAllByRole('img').map((ribbon) => ribbon.getAttribute('aria-label').split(':')[0])
        const ribbons = await screen.findByRole('list', {name: 'Vías'})
        await waitFor(() => expect(ribbonsOf(ribbons)).toEqual(['PAQ NORTE · VIA 1', 'PAQ NORTE · VIA 2']))
        expect(screen.getByRole('heading', {name: 'PAQ NORTE · VIA 1'})).toBeInTheDocument()
        expect(await drawing()).toHaveTextContent('Sants')
        expect(screen.queryByText(/#\d/)).not.toBeInTheDocument()
        await choose(user, document.body, 'Buscar un poste o un defecto', '14-1 · PAQ NORTE · VIA 2')
        expect(screen.getByRole('heading', {name: 'PAQ NORTE · VIA 2'})).toBeInTheDocument()
        unmount()

        renderRoute('/mantenimiento/mapa', {session: sessionWith([P.MAINTENANCE_READ])})
        expect(ribbonsOf(await screen.findByRole('list', {name: 'Vías'}))).toEqual(['Paquete #3 · Vía #12', 'Paquete #3 · Vía #14'])
        expect(await screen.findByRole('group', {name: /^Esquema de la vía/})).toHaveTextContent('#4')
    })

    it('en el cartográfico, los mismos estados y defectos sobre los postes con coordenadas, con sus enlaces', async () => {
        vi.stubGlobal('ResizeObserver', class {
            observe() {}

            unobserve() {}

            disconnect() {}
        })
        vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(900)
        vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(600)
        serveMaintenance({defects: [defect('OPEN', {id: OPEN_DEFECT})], defectHistory: {[OPEN_DEFECT]: []}})
        const {asked} = serveOverview()
        const {user, router} = renderRoute('/mantenimiento/mapa?executionPackageId=3', {session: loginAs('mantenimiento.lector')})
        await drawing()
        await user.click(within(screen.getByRole('radiogroup', {name: 'Vista'})).getByRole('radio', {name: 'Cartográfico'}))
        expect(router.state.location.search).toBe('?executionPackageId=3&view=geo')

        const region = await screen.findByRole('region', {name: 'Mapa del mantenimiento'})
        expect(param(asked(`${CONFIGURATION}/tracks/map`)[0], 'executionPackageId')).toBe('3')
        const tracks = within(screen.getByRole('list', {name: 'Vías'})).getAllByRole('listitem').map((row) => row.textContent)
        expect(tracks).toEqual(['VIA 1PAQ NORTE2 defectos abiertos48 %', 'VIA 2PAQ NORTESin coordenadas'])
        // Leaflet pasa el punto de la pulsación a coordenadas: hace falta uno.
        fireEvent.click(within(region).getByRole('button', {name: /^12-16: DEF-000012 · Alta · Abierto · 41 días/}), {clientX: 1, clientY: 1})
        expect(region).toHaveTextContent('Perfil 12-16')
        await user.click(within(region).getByRole('link', {name: 'DEF-000012'}))
        expect(router.state.location.pathname).toBe(`/mantenimiento/defectos/${OPEN_DEFECT}`)
    })

    it('las cuentas: la cinta, el trozo, las marcas, los kp y el modelo del cartográfico', () => {
        const [track] = maintenanceMap().tracks
        expect(ribbonRuns(track.poles)).toEqual([{from: 0, count: 10, state: 'CHECKED', matches: true}, {from: 10, count: 10, state: 'PENDING', matches: true}])
        expect([ribbonPercent(0, 20), ribbonPercent(19, 20), ribbonPercent(5, 0), poleAt(0.99, 20), poleAt(1, 20)]).toEqual([2.5, 97.5, 0, 19, 19])
        expect([stretchAround(0, 20), stretchAround(10, 20), stretchAround(1, 3), stretchAround(0, 0)])
            .toEqual([{from: 0, to: 12}, {from: 4, to: 16}, {from: 0, to: 3}, {from: 0, to: 0}])
        expect(pinsOf(track).map(({position, severity, open, text}) => [position, severity, open, text])).toEqual([[15, 'HIGH', true, '2'], [16.6, 'LOW', true, '!']])
        // La estación se recorta al trozo, y su kp sale de los postes.
        expect(stretchSchematic(track, null, {from: 8, to: 16}).stationZones).toEqual([{name: 'SNT', fullName: 'Sants', fromKp: 17650, toKp: 17750}])
        expect(stretchSchematic(track, null, {from: 0, to: 8}).stationZones).toEqual([])
        expect(['17+525', '17525,5', '-0+077.96', 'x', ''].map(kpOf)).toEqual(['17525', '17525.5', '-77.96', '', ''])
        expect(mapPath({packageId: null, trackId: 12, period: 'THIS_YEAR', from: null, to: null})).toBe('/mantenimiento/mapa?trackId=12')
        // Lo que la URL trae de más no llega al servicio.
        const read = readMapSelection(new URLSearchParams('executionPackageId=all&trackId=7,x,7&assetType=PROFILE,TRACK_SECTION&state=NEW&severity=LOW&defects=NONE'))
        expect(mapFilter(read)).toMatchObject({executionPackageId: null, trackIds: [7], assetTypes: ['PROFILE'], states: [], severities: ['LOW'], defects: null})

        const states = Object.fromEntries(Object.entries(STATE_COLORS).map(([state, color]) => [state, {label: state, color}]))
        const severities = Object.fromEntries(Object.entries(SEVERITY_COLORS).map(([severity, color]) => [severity, {label: severity, color}]))
        const options = maintenanceGeoOptions(maintenanceMap(), tracksMap(), {states, severities, kinds: {}, defectHref: (id) => `/d/${id}`})
        const model = buildGeoMapModel(tracksMap(), options)
        const [first] = model.tracks
        expect(first.poles.map((pole) => pole.color).slice(8, 10)).toEqual([STATE_COLORS.CHECKED, STATE_COLORS.PENDING])
        // El sexto poste no está situado: la línea se corta donde lo dice el servicio, y el aislador se queda en el quinto.
        expect(first.segments.map(({color, points}) => [color, points.length])).toEqual([[STATE_COLORS.CHECKED, 5], [STATE_COLORS.CHECKED, 5], [STATE_COLORS.PENDING, 10]])
        expect(model.marks.map((mark) => [mark.shape, Number(mark.lat.toFixed(4)), mark.hollow ?? false])).toEqual([
            ['square', 41.002, false], ['square', 41.004, false], ['pin', 41.015, false], ['pin', 41.0166, false]])
        expect(model.legend.map((entry) => entry.kind)).toEqual(['line', 'line', 'line', 'line', 'access', 'square', 'pin', 'pin', 'pin', 'pin', 'pin'])
    })
})
