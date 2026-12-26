import {render, screen, waitFor, within} from '@testing-library/react'
import {http, HttpResponse} from 'msw'
import {describe, expect, it} from 'vitest'
import {buildMenu} from '../app/navigation.js'
import {P} from '../auth/permissions.js'
import {MASTER_HISTORY} from '../features/infrastructure/masterHistory.js'
import {deleteWarning, MASTERS} from '../features/infrastructure/masterResources.js'
import {
    BADGE_R, box, drawingLegend, profileDrawing, RIGID, STRUCTURE, supportStructure, TYPICAL,
} from '../features/infrastructure/profileDrawing.js'
import {buildReferenceCatalog} from '../features/infrastructure/references.js'
import ProfileDrawing from '../features/infrastructure/ProfileDrawing.jsx'
import SchematicSvg from '../features/infrastructure/SchematicSvg.jsx'
import {
    BRANCH_MARK, BRANCH_RISE, BRANCH_RUN, CHAR_EM, DISCONNECTOR_HALF, DISCONNECTOR_STEP, GAP, heightsLabel, insulatorPlace, insulatorSlot, insulatorX, kpLabel, LANE, MARGIN,
    normalizeSchematic, POLE_HALF, schematicLayout, schematicSummary, sideOf, spreadLabels, staggerOffset, staggersLabel, STEP, textWidth,
    TOP, ZONE_HALF,
} from '../features/infrastructure/schematicLayout.js'
import {formatDateTime} from '../ui/format.js'
import {renderRoute} from './render.jsx'
import {server} from './server.js'
import {loginAs, sessionWith} from './session.js'

/**
 * Las pantallas de infraestructura (infraestructura/*) con los casos de maestros de ViewLayerTest del
 * backoffice: la lista paginada, buscada, filtrada y ordenada en el servicio; lo que ve quien solo lee;
 * la modificación sobre la fila leída, con lo desconocido, la versión y los hijos a null; los errores
 * del servicio; el borrado, el que el servicio rechaza por lo que cuelga y el de una vía entera; el alta y las ménsulas de un perfil; las agujas de un aislador; el perfil
 * de un seccionador; los puntos de acceso a la vía, con sus cifras comprobadas con su columna; y el
 * esquema de una vía; y el historial de una fila, solo con config-audit y config-read. Y lo que el backoffice no hacía: vaciar una referencia a catálogo de verdad ({}) y
 * no ofrecer cambiar el seccionador desde el perfil.
 */

const BASE = '/api/configuration'
const WRITER = [P.CONFIG_READ, P.CONFIG_WRITE]
const MANAGER = [P.CONFIG_READ, P.CONFIG_WRITE, P.CONFIG_DELETE]

const PACKAGES = [
    {
        id: 100, name: 'EP4', companyId: 1, startDate: '2026-01-01', endDate: '2026-12-31', length: 12000,
        initialPackage: false, enabled: true, tracks: null, stations: null, versionNumber: 2,
    },
]
const STATIONS = [
    {id: 12, name: 'ATOCHA', executionPackageId: 100, tracks: null, disconnectors: null, sectionInsulators: null, versionNumber: 1},
    {id: 13, name: 'CHAMARTIN', executionPackageId: 100, tracks: null, disconnectors: null, sectionInsulators: null, versionNumber: 1},
]
const COMPANIES = [{id: 1, identificationNumber: 'A12345678', name: 'Constructora Norte', code: 'CN'}]

function threeTracks() {
    return [
        {
            id: 3, name: 'VIA 1', enabled: true, executionPackageId: 100, stationIds: [12, 13], profiles: null,
            versionNumber: 7, versionDate: '2026-08-02T11:00:00', fieldOfTomorrow: 1,
        },
        {id: 4, name: 'VIA 2', enabled: true, executionPackageId: 100, stationIds: [], profiles: null, versionNumber: 1},
        {id: 5, name: 'VIA MUERTA', enabled: false, executionPackageId: 100, stationIds: [12], profiles: null, versionNumber: 1},
    ]
}

const CATALOGUES = Object.freeze({
    'profile-statuses': [{id: 2, code: 'OK', description: 'Correcto', enabled: true}, {id: 3, code: 'REV', description: 'En revisión', enabled: true}],
    'pole-types': [{id: 5, code: 'PT1', description: 'Poste tipo 1', enabled: true}, {id: 6, code: 'PT2', description: 'Poste tipo 2', enabled: true}],
    foundations: [],
    'anchorage-foundations': [],
    portals: [],
    'return-supports': [],
    'support-types': [],
    'assembly-configurations': [],
    sectionings: [{id: 1, code: 'A/S', description: 'Aguja', enabled: true}],
    anchorages: [],
    'disconnector-functions': [{id: 9, code: 'Disc', description: 'Seccionador', enabled: true}, {id: 10, code: 'FEED', description: 'Alimentación', enabled: true}],
    'cantilever-types': [{id: 4, code: 'CT1', description: 'Ménsula tipo 1', enabled: true}, {id: 8, code: 'CT2', description: 'Ménsula tipo 2', enabled: true}],
    'steady-arm-types': [{id: 6, code: 'SA1', description: 'Brazo tipo 1', enabled: true}],
})

/** Los filtros que entiende el servicio simulado, como el de verdad: solo filtran si vienen. */
const FILTERS = Object.freeze({
    enabled: (row, value) => row.enabled === value,
    onLoad: (row, value) => row.onLoad === value,
    trackId: (row, value) => row.trackId === value,
    executionPackageId: (row, value) => row.executionPackageId === value,
    stationId: (row, value) => (row.stationIds ?? []).includes(value),
    // Solo en el gateway simulado: el servicio lo mira en sus perfiles, que la fila no trae.
    hasProfiles: (row, value) => (row.withProfiles === true) === value,
    installationType: (row, value) => row.installationType === value,
    kind: (row, value) => row.kind === value,
    profileStatusCode: (row, value) => row.profileStatus?.code === value,
})

/**
 * Un maestro en el gateway simulado: pagina con page y size, busca searchText en el nombre (o en el
 * identificador de un perfil) y en el nombre completo de una estación, y aplica los filtros. Apunta cada petición, también las de las
 * referencias (size=1000).
 */
function serveMaster(path, rows) {
    const requests = []
    server.use(http.post(`${BASE}/${path}/filter`, async ({request}) => {
        const url = new URL(request.url)
        const body = JSON.parse((await request.text()) || '{}')
        requests.push({url, body})
        const number = Number(url.searchParams.get('page') ?? 0)
        const size = Number(url.searchParams.get('size') ?? 20)
        const text = String(body.searchText ?? '').toLowerCase()
        const matching = rows.filter((row) => (!text || [row.name ?? row.profileId, row.fullName]
            .some((value) => String(value ?? '').toLowerCase().includes(text)))
            && Object.entries(FILTERS).every(([key, test]) => body[key] === undefined || test(row, body[key])))
        return HttpResponse.json({
            content: matching.slice(number * size, number * size + size),
            page: {number, size, totalElements: matching.length, totalPages: Math.ceil(matching.length / size)},
        })
    }))
    return requests
}

/** El gateway con todo lo que piden las pantallas: los siete maestros, las empresas y los catálogos. */
function serveGateway({
    packages = PACKAGES, stations = STATIONS, tracks = threeTracks(), profiles = [], disconnectors = [], insulators = [], accessPoints = [],
} = {}) {
    const requests = {
        packages: serveMaster('execution-packages', packages),
        stations: serveMaster('stations', stations),
        tracks: serveMaster('tracks', tracks),
        profiles: serveMaster('profiles', profiles),
        disconnectors: serveMaster('disconnectors', disconnectors),
        insulators: serveMaster('section-insulators', insulators),
        accessPoints: serveMaster('track-access-points', accessPoints),
    }
    server.use(http.get(`${BASE}/business-entities`, () => HttpResponse.json(COMPANIES)))
    for (const [path, entries] of Object.entries(CATALOGUES)) {
        server.use(http.get(`${BASE}/${path}`, () => HttpResponse.json(entries)))
    }
    return requests
}

/** Las peticiones de la lista de la pantalla (las de las referencias piden 1000 filas). */
function listRequests(requests) {
    return requests.filter((request) => request.url.searchParams.get('size') === '50')
}

/** Recoge los cuerpos que llegan a una escritura y contesta con respond(cuerpo). */
function recordWrites(method, path, respond) {
    const bodies = []
    server.use(http[method](path, async ({request}) => {
        const text = await request.text()
        const body = text ? JSON.parse(text) : null
        bodies.push(body)
        return respond(body)
    }))
    return bodies
}

function problem(status, body) {
    return HttpResponse.json(body, {status, headers: {'Content-Type': 'application/problem+json'}})
}

function table(name) {
    return screen.getByRole('table', {name})
}

/** El texto de la primera columna de cada fila con datos, en su orden. */
function firstColumn(name) {
    return within(table(name)).getAllByRole('row').slice(1)
        .map((row) => within(row).queryAllByRole('cell'))
        .filter((cells) => cells.length > 1)
        .map((cells) => cells[0].textContent)
}

function rowOf(name, text) {
    return within(table(name)).getAllByRole('row')
        .find((row) => within(row).queryAllByRole('cell').some((cell) => cell.textContent === text))
}

/** Los nombres de las acciones de una fila, en su orden. */
function actionsOf(row) {
    return within(row).queryAllByRole('button').map((button) => button.getAttribute('aria-label'))
}

/** Las celdas de cada fila con datos de una tabla, como texto. */
function cellsOf(name) {
    return within(table(name)).getAllByRole('row').slice(1)
        .map((row) => within(row).queryAllByRole('cell'))
        .filter((cells) => cells.length > 1)
        .map((cells) => cells.map((cell) => cell.textContent))
}

/** Una tabla de dos columnas (su encabezado de fila y su valor), como pares [etiqueta, valor]. */
function cellsOrHeaders(element) {
    return within(element).getAllByRole('row').map((row) => [
        within(row).getByRole('rowheader').textContent, within(row).getByRole('cell').textContent])
}

function revision(number, operation, entity, {author = 'config.responsable', source = 'HTTP', correlationId = `corr-${number}`} = {}) {
    return {revision: {revision: number, revisionAt: '2026-11-13T07:29:37.512Z', operation, author, source, correlationId}, entity}
}

/**
 * El historial de las filas de un maestro en el gateway simulado: respond(id) da las revisiones de la
 * fila, de la más reciente a la más antigua, o una respuesta de error. Pagina como el servicio y apunta
 * cada petición.
 */
function serveRevisions(path, respond) {
    const requests = []
    server.use(http.get(`${BASE}/${path}/:id/revisions`, ({request, params}) => {
        const url = new URL(request.url)
        requests.push(url)
        const all = respond(Number(params.id))
        if (!Array.isArray(all)) {
            return all
        }
        const number = Number(url.searchParams.get('page'))
        const size = Number(url.searchParams.get('size'))
        return HttpResponse.json({
            content: all.slice(number * size, number * size + size),
            page: {number, size, totalElements: all.length, totalPages: Math.ceil(all.length / size)},
        })
    }))
    return requests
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
    it('los siete maestros salen bajo «Infraestructura» para quien lee la configuración, y ya no están pendientes', async () => {
        serveGateway()
        const infrastructure = buildMenu(loginAs('config.lector')).find((item) => item.key === 'infraestructura')
        expect(infrastructure.children.map((child) => child.label)).toEqual(['Paquetes de ejecución', 'Estaciones', 'Vías',
            'Perfiles', 'Seccionadores', 'Aisladores de sección', 'Accesos a vía'])
        expect(infrastructure.children.at(-1).path).toBe('/infraestructura/accesos')
        expect(buildMenu(loginAs('almacen.lector')).some((item) => item.key === 'infraestructura')).toBe(false)

        renderRoute('/infraestructura/aisladores', {session: loginAs('config.lector')})
        expect(await screen.findByRole('heading', {name: 'Aisladores de sección'})).toBeInTheDocument()
        expect(screen.queryByText(/Llega en la fase/)).not.toBeInTheDocument()
        await waitFor(() => expect(document.title).toBe('Aisladores de sección · MTO'))
    })
})

describe('la lista de un maestro', () => {
    it('se busca, se filtra y se ordena en el servicio, con los nombres de sus referencias', async () => {
        const requests = serveGateway()
        const {user} = await open('/infraestructura/vias', loginAs('config.lector'), 'Vías', 3)

        expect(firstColumn('Vías')).toEqual(['VIA 1', 'VIA 2', 'VIA MUERTA'])
        expect(screen.getByText('3 vías')).toBeInTheDocument()
        expect(rowOf('Vías', 'VIA 1')).toHaveTextContent('EP4')
        expect(within(rowOf('Vías', 'VIA 1')).getByText('ATOCHA (EP4), CHAMARTIN (EP4)')).toBeInTheDocument()
        expect(within(rowOf('Vías', 'VIA 1')).getByText('02/08/2026 11:00')).toBeInTheDocument()
        expect(within(rowOf('Vías', 'VIA MUERTA')).getByText('No')).toBeInTheDocument()
        const first = listRequests(requests.tracks)[0]
        expect(first.url.search).toBe('?page=0&size=50')
        expect(first.body).toEqual({})

        await user.type(screen.getByRole('textbox', {name: 'Buscar'}), 'muerta')
        await waitFor(() => expect(firstColumn('Vías')).toEqual(['VIA MUERTA']))
        expect(screen.getByText('1 vía')).toBeInTheDocument()
        expect(listRequests(requests.tracks).at(-1).body).toEqual({searchText: 'muerta'})

        await user.click(screen.getByRole('button', {name: 'Borrar la búsqueda'}))
        await waitFor(() => expect(firstColumn('Vías')).toHaveLength(3))
        await choose(user, document.body, 'Estado', 'Activas')
        await waitFor(() => expect(firstColumn('Vías')).toEqual(['VIA 1', 'VIA 2']))
        expect(listRequests(requests.tracks).at(-1).body).toEqual({enabled: true})

        await user.click(screen.getByRole('button', {name: 'Nombre'}))
        await waitFor(() => expect(listRequests(requests.tracks).at(-1).url.searchParams.get('sort')).toBe('name,asc'))
        await user.click(screen.getByRole('button', {name: 'Nombre'}))
        await waitFor(() => expect(listRequests(requests.tracks).at(-1).url.searchParams.get('sort')).toBe('name,desc'))
        await user.click(screen.getByRole('button', {name: 'Nombre'}))
        await waitFor(() => expect(listRequests(requests.tracks).at(-1).url.searchParams.has('sort')).toBe(false))
        await user.click(screen.getByRole('button', {name: 'Paquete de ejecución'}))
        await waitFor(() => expect(listRequests(requests.tracks).at(-1).url.searchParams.get('sort')).toBe('executionPackage.name,asc'))
    })

    it('las vías se filtran en el servicio por paquete, estación (de las del paquete), estado y perfiles', async () => {
        const packages = [...PACKAGES, {id: 101, name: 'EP6', companyId: 1, startDate: '2026-01-01', endDate: '2026-12-31', length: 9000,
            initialPackage: false, enabled: true, tracks: null, stations: null, versionNumber: 1}]
        const stations = [...STATIONS, {id: 15, name: 'HER', executionPackageId: 101, tracks: null, disconnectors: null,
            sectionInsulators: null, versionNumber: 1}]
        const [via1, via2, dead] = threeTracks()
        const tracks = [{...via1, withProfiles: true}, via2, dead,
            {id: 6, name: 'TRACK 5', enabled: true, executionPackageId: 101, stationIds: [15], profiles: null, versionNumber: 1, withProfiles: true}]
        const requests = serveGateway({packages, stations, tracks})
        const {user} = await open('/infraestructura/vias', loginAs('config.lector'), 'Vías', 4)

        await choose(user, document.body, 'Paquete', 'EP6')
        await waitFor(() => expect(firstColumn('Vías')).toEqual(['TRACK 5']))
        expect(listRequests(requests.tracks).at(-1).body).toEqual({executionPackageId: 101})

        // Con un paquete elegido, la estación se elige entre las suyas.
        await user.click(screen.getByRole('combobox', {name: 'Estación'}))
        expect((await screen.findAllByRole('option')).map((option) => option.textContent)).toEqual(['HER (EP6)'])
        await user.click(screen.getByRole('option', {name: 'HER (EP6)'}))
        await waitFor(() => expect(listRequests(requests.tracks).at(-1).body).toEqual({executionPackageId: 101, stationId: 15}))

        // Otro paquete que no la tiene la vacía; una del paquete se queda al volver a elegirlo.
        await choose(user, document.body, 'Paquete', 'EP4')
        await waitFor(() => expect(firstColumn('Vías')).toEqual(['VIA 1', 'VIA 2', 'VIA MUERTA']))
        expect(listRequests(requests.tracks).at(-1).body).toEqual({executionPackageId: 100})
        expect(screen.getByRole('combobox', {name: 'Estación'})).toHaveValue('')
        await choose(user, document.body, 'Estación', 'ATOCHA (EP4)')
        await waitFor(() => expect(firstColumn('Vías')).toEqual(['VIA 1', 'VIA MUERTA']))
        expect(listRequests(requests.tracks).at(-1).body).toEqual({executionPackageId: 100, stationId: 12})

        await choose(user, document.body, 'Perfiles', 'Sin perfiles')
        await waitFor(() => expect(firstColumn('Vías')).toEqual(['VIA MUERTA']))
        expect(listRequests(requests.tracks).at(-1).body).toEqual({executionPackageId: 100, stationId: 12, hasProfiles: false})
        await choose(user, document.body, 'Estado', 'Activas')
        expect(await screen.findByText('Nada coincide con la búsqueda.')).toBeInTheDocument()
        expect(listRequests(requests.tracks).at(-1).body).toEqual({executionPackageId: 100, stationId: 12, hasProfiles: false, enabled: true})
    })

    it('las páginas se piden al servicio, y otra búsqueda vuelve a la primera', async () => {
        const profiles = Array.from({length: 120}, (_, index) => ({
            id: index + 1, profileId: `P-${String(index + 1).padStart(3, '0')}`, kp: `${index + 1}.000`, trackId: 3,
            profileStatus: {id: 2, code: 'OK'}, cantilevers: [], disconnector: null, versionNumber: 1,
        }))
        const requests = serveGateway({profiles})
        const {user} = await open('/infraestructura/perfiles', loginAs('config.lector'), 'Perfiles', 50)

        expect(screen.getByText('120 perfiles')).toBeInTheDocument()
        await user.click(screen.getByRole('button', {name: 'Página 2'}))
        await waitFor(() => expect(firstColumn('Perfiles')[0]).toBe('P-051'))
        expect(listRequests(requests.profiles).at(-1).url.searchParams.get('page')).toBe('1')
        expect(within(rowOf('Perfiles', 'P-051')).getByText('VIA 1 (EP4)')).toBeInTheDocument()

        await user.type(screen.getByRole('textbox', {name: 'Buscar'}), 'P-1')
        await waitFor(() => expect(listRequests(requests.profiles).at(-1).body).toEqual({searchText: 'P-1'}))
        expect(listRequests(requests.profiles).at(-1).url.searchParams.get('page')).toBe('0')

        await choose(user, document.body, 'Estado', 'REV · En revisión')
        await waitFor(() => expect(listRequests(requests.profiles).at(-1).body).toEqual({searchText: 'P-1', profileStatusCode: 'REV'}))
        expect(await screen.findByText('Nada coincide con la búsqueda.')).toBeInTheDocument()
    })

    it('si la página en la que se está deja de existir (se borra su última fila), la lista vuelve a la última que existe', async () => {
        const profiles = Array.from({length: 51}, (_, index) => ({
            id: index + 1, profileId: `P-${String(index + 1).padStart(3, '0')}`, kp: `${index + 1}.000`, trackId: 3,
            profileStatus: {id: 2, code: 'OK'}, cantilevers: [], disconnector: null, versionNumber: 1,
        }))
        const requests = serveGateway({profiles})
        recordWrites('delete', `${BASE}/profiles/51`, () => {
            profiles.pop()
            return new HttpResponse(null, {status: 204})
        })
        const {user} = await open('/infraestructura/perfiles', sessionWith(MANAGER), 'Perfiles', 50)
        await user.click(screen.getByRole('button', {name: 'Página 2'}))
        await waitFor(() => expect(firstColumn('Perfiles')).toEqual(['P-051']))

        await user.click(within(rowOf('Perfiles', 'P-051')).getByRole('button', {name: /^Borrar/}))
        await user.click(within(await screen.findByRole('dialog')).getByRole('button', {name: 'Borrar'}))
        // La página 2 ya no existe: en vez de una página vacía, la última que hay.
        await waitFor(() => expect(firstColumn('Perfiles')).toHaveLength(50))
        expect(firstColumn('Perfiles')[0]).toBe('P-001')
        expect(await screen.findByText('50 perfiles')).toBeInTheDocument()
        expect(listRequests(requests.profiles).at(-1).url.searchParams.get('page')).toBe('0')
    })

    it('quien solo lee no ve controles de escritura, pero cada vía ofrece su esquema', async () => {
        serveGateway()
        const {user} = await open('/infraestructura/vias', loginAs('config.lector'), 'Vías', 3)

        expect(screen.queryByRole('button', {name: 'Nuevo'})).not.toBeInTheDocument()
        expect(screen.queryByRole('button', {name: 'Modificar VIA 1'})).not.toBeInTheDocument()
        expect(screen.queryByRole('button', {name: 'Borrar VIA 1'})).not.toBeInTheDocument()
        expect(screen.queryByRole('button', {name: 'Borrar la vía entera VIA 1'})).not.toBeInTheDocument()
        expect(screen.getByRole('button', {name: 'Esquema VIA 1'})).toBeInTheDocument()
        await user.dblClick(rowOf('Vías', 'VIA 1'))
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    it('las estaciones dicen su nombre completo y su código, en ese orden, y se filtran por paquete en el servicio', async () => {
        const packages = [...PACKAGES, {id: 101, name: 'EP6', companyId: 1, startDate: '2026-01-01', endDate: '2026-12-31', length: 9000,
            initialPackage: false, enabled: true, tracks: null, stations: null, versionNumber: 1}]
        const stations = [
            {...STATIONS[0], fullName: 'Madrid Puerta de Atocha'},
            STATIONS[1],
            {id: 15, name: 'HER', fullName: 'Herzliya', executionPackageId: 101, tracks: null, disconnectors: null, sectionInsulators: null,
                versionNumber: 1},
        ]
        const requests = serveGateway({packages, stations})
        const {user} = await open('/infraestructura/estaciones', loginAs('config.lector'), 'Estaciones', 3)

        expect(within(table('Estaciones')).getAllByRole('columnheader').map((header) => header.textContent).slice(0, 3))
            .toEqual(['Nombre', 'Código', 'Paquete de ejecución'])
        expect(cellsOf('Estaciones').map((cells) => cells.slice(0, 3))).toEqual([
            ['Madrid Puerta de Atocha', 'ATOCHA', 'EP4'],
            ['', 'CHAMARTIN', 'EP4'],
            ['Herzliya', 'HER', 'EP6'],
        ])

        await choose(user, document.body, 'Paquete', 'EP6')
        await waitFor(() => expect(cellsOf('Estaciones').map((cells) => cells[1])).toEqual(['HER']))
        expect(listRequests(requests.stations).at(-1).body).toEqual({executionPackageId: 101})
        expect(screen.getByText('1 estación')).toBeInTheDocument()

        await choose(user, document.body, 'Paquete', 'EP4')
        await user.type(screen.getByRole('textbox', {name: 'Buscar'}), 'puerta')
        await waitFor(() => expect(cellsOf('Estaciones').map((cells) => cells[1])).toEqual(['ATOCHA']))
        expect(listRequests(requests.stations).at(-1).body).toEqual({executionPackageId: 100, searchText: 'puerta'})

        await user.click(screen.getByRole('button', {name: 'Nombre'}))
        await waitFor(() => expect(listRequests(requests.stations).at(-1).url.searchParams.get('sort')).toBe('fullName,asc'))
    })

    it('una referencia que no está en lo cargado se enseña como #id, no como vacía', async () => {
        serveGateway({stations: [...STATIONS, {id: 14, name: 'HUERFANA', executionPackageId: 999, versionNumber: 1}]})
        await open('/infraestructura/estaciones', loginAs('config.lector'), 'Estaciones', 3)

        expect(within(rowOf('Estaciones', 'ATOCHA')).getByText('EP4')).toBeInTheDocument()
        expect(within(rowOf('Estaciones', 'HUERFANA')).getByText('#999')).toBeInTheDocument()
    })
})

describe('el editor de un maestro', () => {
    it('modificar una vía manda la fila leída entera: lo desconocido, la versión y los perfiles a null', async () => {
        const requests = serveGateway()
        const updates = recordWrites('put', `${BASE}/tracks/3`, (body) => HttpResponse.json({...body, versionNumber: 8}))
        const {user} = await open('/infraestructura/vias', sessionWith(WRITER), 'Vías', 3)
        const reads = listRequests(requests.tracks).length

        await user.click(screen.getByRole('button', {name: 'Modificar VIA 1'}))
        const dialog = await screen.findByRole('dialog', {name: 'Modificar vía'})
        await typeInto(user, dialog, 'Nombre', 'VIA PRINCIPAL')
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))

        expect(await screen.findByText('Guardado')).toBeInTheDocument()
        expect(updates).toEqual([{...threeTracks()[0], name: 'VIA PRINCIPAL', profiles: null}])
        expect(updates[0]).toMatchObject({fieldOfTomorrow: 1, versionNumber: 7, stationIds: [12, 13], executionPackageId: 100})
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
        await waitFor(() => expect(listRequests(requests.tracks).length).toBeGreaterThan(reads))
    })

    it('una estación se escribe con su código y su nombre completo, que vacío viaja a null', async () => {
        serveGateway({stations: [{...STATIONS[0], fullName: 'Madrid Puerta de Atocha'}, STATIONS[1]]})
        const updates = recordWrites('put', `${BASE}/stations/12`, (body) => HttpResponse.json({...body, versionNumber: 2}))
        const creates = recordWrites('post', `${BASE}/stations`, (body) => HttpResponse.json({...body, id: 20, versionNumber: 0},
            {status: 201}))
        const {user} = await open('/infraestructura/estaciones', sessionWith(WRITER), 'Estaciones', 2)

        await user.click(screen.getByRole('button', {name: 'Modificar ATOCHA'}))
        let dialog = await screen.findByRole('dialog', {name: 'Modificar estación'})
        expect(within(dialog).getByRole('textbox', {name: 'Código'})).toHaveValue('ATOCHA')
        await user.clear(within(dialog).getByRole('textbox', {name: 'Nombre'}))
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))
        await waitFor(() => expect(updates).toHaveLength(1))
        expect(updates[0]).toMatchObject({name: 'ATOCHA', fullName: null, executionPackageId: 100, versionNumber: 1, tracks: null})
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

        await user.click(screen.getByRole('button', {name: 'Nuevo'}))
        dialog = await screen.findByRole('dialog', {name: 'Alta de estación'})
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))
        expect(await within(dialog).findByText('El código es obligatorio')).toBeInTheDocument()
        await typeInto(user, dialog, 'Código', 'MOM')
        await typeInto(user, dialog, 'Nombre', "  Modi'n Merkaz ")
        await choose(user, dialog, 'Paquete de ejecución', 'EP4')
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))
        await waitFor(() => expect(creates).toHaveLength(1))
        expect(creates[0]).toMatchObject({name: 'MOM', fullName: "Modi'n Merkaz", executionPackageId: 100})
    })

    it('un error del servicio cae en su desplegable y el diálogo sigue abierto', async () => {
        serveGateway()
        server.use(http.put(`${BASE}/tracks/3`, () => problem(400, {
            title: 'Petición inválida', status: 400, code: 'VAL-000', traceId: 't-2',
            errors: [{field: 'executionPackageId', code: 'VAL-001', message: 'El paquete no existe'}],
        })))
        const {user} = await open('/infraestructura/vias', sessionWith(WRITER), 'Vías', 3)

        await user.click(screen.getByRole('button', {name: 'Modificar VIA 1'}))
        const dialog = await screen.findByRole('dialog', {name: 'Modificar vía'})
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))

        expect(await within(dialog).findByText('El paquete no existe')).toBeInTheDocument()
        expect(within(dialog).getByRole('combobox', {name: 'Paquete de ejecución'})).toHaveAttribute('aria-invalid', 'true')
        expect(screen.getByRole('dialog', {name: 'Modificar vía'})).toBeInTheDocument()
    })

    it('una versión vieja (CON-001) pide recargar y deja el diálogo abierto con lo escrito', async () => {
        serveGateway()
        server.use(http.put(`${BASE}/tracks/3`, () => problem(409, {title: 'Conflicto', status: 409, code: 'CON-001', traceId: 't-409'})))
        const {user} = await open('/infraestructura/vias', sessionWith(WRITER), 'Vías', 3)

        await user.click(screen.getByRole('button', {name: 'Modificar VIA 1'}))
        const dialog = await screen.findByRole('dialog', {name: 'Modificar vía'})
        await typeInto(user, dialog, 'Nombre', 'VIA PRINCIPAL')
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))

        expect(await screen.findByText('Conflicto con otro cambio: recarga y vuelve a intentarlo.')).toBeInTheDocument()
        expect(screen.getByText('Referencia: t-409')).toBeInTheDocument()
        expect(within(dialog).getByRole('textbox', {name: 'Nombre'})).toHaveValue('VIA PRINCIPAL')
    })

    it('borrar pide confirmación y dice lo que pasa: desaparece de las listas, y con algo colgando el servicio no la borra', async () => {
        serveGateway()
        const deletes = recordWrites('delete', `${BASE}/tracks/3`, () => new HttpResponse(null, {status: 204}))
        const {user} = await open('/infraestructura/vias', sessionWith(MANAGER), 'Vías', 3)

        await user.click(screen.getByRole('button', {name: 'Borrar VIA 1'}))
        const confirm = await screen.findByRole('dialog', {name: 'Borrar vía VIA 1'})
        expect(confirm).toHaveTextContent('Desaparece de las listas: el servicio la marca como borrada y desde aquí no se puede recuperar.')
        expect(confirm).toHaveTextContent('Si tiene perfiles, seccionadores, aisladores o accesos a vía, el servicio no la borra: '
            + 'para borrarla con todo lo suyo está «Borrar la vía entera».')
        expect(deletes).toHaveLength(0)
        await user.click(within(confirm).getByRole('button', {name: 'Borrar'}))

        expect(await screen.findByText('Borrada VIA 1')).toBeInTheDocument()
        expect(deletes).toEqual([null])
    })

    it('la confirmación de cada maestro dice lo que se va con él y lo que impide borrarlo', () => {
        const base = (it, deleted) => `Desaparece de las listas: el servicio ${it} marca como ${deleted} y desde aquí no se puede recuperar.`
        expect(deleteWarning(MASTERS.executionPackages)).toBe(`${base('lo', 'borrado')} Si tiene vías o estaciones, el servicio no lo borra.`)
        expect(deleteWarning(MASTERS.stations)).toBe(`${base('la', 'borrada')} Si tiene vías enlazadas, seccionadores, aisladores o accesos a vía, `
            + 'el servicio no la borra.')
        expect(deleteWarning(MASTERS.profiles)).toBe(`${base('lo', 'borrado')} Se borran con él sus ménsulas y los brazos de ellas. `
            + 'Si tiene seccionadores en su poste, el servicio no lo borra.')
        expect(deleteWarning(MASTERS.sectionInsulators)).toBe(`${base('lo', 'borrado')} Se borran con él sus agujas.`)
        expect(deleteWarning(MASTERS.disconnectors)).toBe(base('lo', 'borrado'))
        expect(deleteWarning(MASTERS.trackAccessPoints)).toBe(base('lo', 'borrado'))
    })

    it('una vía con algo colgando no se borra (409 BUS-002): el aviso es el detalle del servicio, que dice qué cuelga y cuánto', async () => {
        serveGateway()
        const detail = 'No se puede borrar la vía: tiene 412 perfiles, 3 seccionadores y 1 aislador. Bórralos antes, o borra la vía entera '
            + 'con todo lo suyo: DELETE /tracks/{id}?cascade=true.'
        const deletes = recordWrites('delete', `${BASE}/tracks/3`, () => problem(409, {
            title: 'Conflicto', status: 409, code: 'BUS-002', traceId: 't-hang', detail,
            dependents: [{type: 'profiles', count: 412}, {type: 'disconnectors', count: 3}, {type: 'sectionInsulators', count: 1}],
        }))
        const {user} = await open('/infraestructura/vias', sessionWith(MANAGER), 'Vías', 3)

        await user.click(screen.getByRole('button', {name: 'Borrar VIA 1'}))
        const confirm = await screen.findByRole('dialog', {name: 'Borrar vía VIA 1'})
        await user.click(within(confirm).getByRole('button', {name: 'Borrar'}))

        expect(await screen.findByText(detail)).toBeInTheDocument()
        expect(screen.getByText('Referencia: t-hang')).toBeInTheDocument()
        expect(screen.queryByText(/recarga/)).not.toBeInTheDocument()
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
        expect(deletes).toHaveLength(1)
        expect(firstColumn('Vías')).toContain('VIA 1')
    })

    it('«Borrar la vía entera» dice qué se lleva, pide escribir su nombre, llama con cascade=true y relee la lista', async () => {
        const tracks = threeTracks()
        const requests = serveGateway({tracks})
        const deletes = []
        server.use(http.delete(`${BASE}/tracks/3`, ({request}) => {
            deletes.push(new URL(request.url).search)
            tracks.splice(tracks.findIndex((track) => track.id === 3), 1)
            return new HttpResponse(null, {status: 204})
        }))
        const {user} = await open('/infraestructura/vias', sessionWith(MANAGER), 'Vías', 3)
        const listed = listRequests(requests.tracks).length

        await user.click(screen.getByRole('button', {name: 'Borrar la vía entera VIA 1'}))
        const confirm = await screen.findByRole('dialog', {name: 'Borrar la vía entera VIA 1'})
        expect(confirm).toHaveTextContent('Se borra la vía con todo lo suyo: sus perfiles con sus ménsulas y sus brazos, sus seccionadores, '
            + 'sus aisladores con sus agujas y sus accesos a vía. No se puede deshacer.')
        expect(confirm).toHaveTextContent('Si algo de otra vía la usa, el servicio no borra nada y dice qué lo impide.')
        expect(confirm).toHaveTextContent('puede tardar varios segundos: si la respuesta no llega, recarga la lista antes de repetirlo.')
        const button = within(confirm).getByRole('button', {name: 'Borrar la vía entera'})
        expect(button).toBeDisabled()

        const name = within(confirm).getByRole('textbox', {name: 'Escribe el nombre de la vía para confirmar'})
        await user.type(name, 'VIA 2')
        expect(button).toBeDisabled()
        await user.clear(name)
        await user.type(name, 'VIA 1')
        expect(button).toBeEnabled()
        expect(deletes).toHaveLength(0)
        await user.click(button)

        expect(await screen.findByText('Borrada la vía entera VIA 1')).toBeInTheDocument()
        expect(deletes).toEqual(['?cascade=true'])
        await waitFor(() => expect(firstColumn('Vías')).toEqual(['VIA 2', 'VIA MUERTA']))
        expect(listRequests(requests.tracks).length).toBeGreaterThan(listed)
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    it('la vía entera no se borra si algo de otra vía la usa (409 BUS-002): el detalle del servicio, y la lista releída', async () => {
        const requests = serveGateway()
        const detail = 'No se puede borrar la vía entera: desde otras vías la usan 2 seccionadores. Cambia antes esas referencias o bórralos: '
            + 'lo que no es de la vía no se toca.'
        server.use(http.delete(`${BASE}/tracks/3`, () => problem(409, {
            title: 'Conflicto', status: 409, code: 'BUS-002', traceId: 't-other', detail, dependents: [{type: 'disconnectors', count: 2}],
        })))
        const {user} = await open('/infraestructura/vias', sessionWith(MANAGER), 'Vías', 3)
        const listed = listRequests(requests.tracks).length

        await user.click(screen.getByRole('button', {name: 'Borrar la vía entera VIA 1'}))
        const confirm = await screen.findByRole('dialog', {name: 'Borrar la vía entera VIA 1'})
        await user.type(within(confirm).getByRole('textbox', {name: 'Escribe el nombre de la vía para confirmar'}), 'VIA 1')
        await user.click(within(confirm).getByRole('button', {name: 'Borrar la vía entera'}))

        expect(await screen.findByText(detail)).toBeInTheDocument()
        expect(screen.getByText('Referencia: t-other')).toBeInTheDocument()
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
        // De una respuesta que no llega no se sabe si el servicio terminó: tras un fallo la lista se relee.
        await waitFor(() => expect(listRequests(requests.tracks).length).toBeGreaterThan(listed))
        expect(firstColumn('Vías')).toContain('VIA 1')
    })

    it('alta de un paquete con su empresa, sus fechas escritas DD/MM/AAAA y lo obligatorio antes de llamar', async () => {
        serveGateway()
        const creates = recordWrites('post', `${BASE}/execution-packages`, (body) => HttpResponse.json({...body, id: 101}, {status: 201}))
        const {user} = await open('/infraestructura/paquetes', sessionWith(WRITER), 'Paquetes de ejecución', 1)
        expect(within(rowOf('Paquetes de ejecución', 'EP4')).getByText('Constructora Norte (A12345678)')).toBeInTheDocument()

        await user.click(screen.getByRole('button', {name: 'Nuevo'}))
        const dialog = await screen.findByRole('dialog', {name: 'Alta de paquete de ejecución'})
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))
        expect(await within(dialog).findByText('El nombre es obligatorio')).toBeInTheDocument()
        expect(within(dialog).getByText('La empresa es obligatoria')).toBeInTheDocument()
        expect(creates).toHaveLength(0)

        await typeInto(user, dialog, 'Nombre', 'EP5')
        await choose(user, dialog, 'Empresa', 'Constructora Norte (A12345678)')
        await typeInto(user, dialog, 'Longitud', '8500')
        await typeInto(user, dialog, 'Inicio', '01/02/2026')
        await typeInto(user, dialog, 'Fin', '31/12/2026')
        await user.click(within(dialog).getByRole('checkbox', {name: 'Paquete inicial'}))
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))

        await waitFor(() => expect(creates).toEqual([{
            name: 'EP5', companyId: 1, length: 8500, startDate: '2026-02-01', endDate: '2026-12-31',
            initialPackage: true, enabled: true, tracks: null, stations: null,
        }]))
    })
})

describe('los perfiles', () => {
    function profileWithOneCantilever() {
        return {
            id: 7, profileId: 'P-007', kp: '12.345', trackId: 3, orderInTrack: 4, versionNumber: 2,
            profileStatus: {id: 2, code: 'OK', description: 'Correcto', versionNumber: 1},
            poleType: {id: 5, code: 'PT1', description: 'Poste tipo 1'}, portal: null,
            sectionings: [{id: 1, code: 'A/S', description: 'Aguja'}], anchorages: [], sectioningFeedings: [],
            span: 47.97, railPoleDistance: -4960,
            cantilevers: [{
                id: 21, cantileverType: {id: 4, code: 'CT1'}, cwHeight: 5.3, stagger: 200, profileId: 7, versionNumber: 3,
                steadyArm: {id: 31, length: 1200, steadyArmType: {id: 6, code: 'SA1'}, cantileverId: 21, versionNumber: 1},
            }],
            // Un poste con dos seccionadores: la lista, en el orden del servicio, y el primero en disconnector.
            disconnectors: [
                {id: 5, name: 'SEC-1', onLoad: true, stationId: 12, profileId: 7, versionNumber: 6,
                    disconnectorFunction: {id: 9, code: 'Disc'}},
                {id: 6, name: 'SEC-2', onLoad: false, stationId: 12, profileId: 7, versionNumber: 2,
                    disconnectorFunction: {id: 10, code: 'FEED'}},
            ],
            disconnector: {id: 5, name: 'SEC-1', onLoad: true, stationId: 12, profileId: 7, versionNumber: 6,
                disconnectorFunction: {id: 9, code: 'Disc'}},
        }
    }

    it('alta con sus referencias a catálogo y su vía; los catálogos múltiples sin tocar van vacíos y las ménsulas a null', async () => {
        serveGateway()
        const creates = recordWrites('post', `${BASE}/profiles`, (body) => HttpResponse.json({...body, id: 99}, {status: 201}))
        const {user} = renderRoute('/infraestructura/perfiles', {session: sessionWith(WRITER)})
        await screen.findByText('No hay perfiles.')

        await user.click(screen.getByRole('button', {name: 'Nuevo'}))
        const dialog = await screen.findByRole('dialog', {name: 'Alta de perfil'})
        await typeInto(user, dialog, 'Identificador', 'P-9')
        await typeInto(user, dialog, 'KP', '10.500')
        await choose(user, dialog, 'Vía', 'VIA 1 (EP4)')
        await choose(user, dialog, 'Estado', 'OK · Correcto')
        await choose(user, dialog, 'Tipo de poste', 'PT1 · Poste tipo 1')
        await typeInto(user, dialog, 'Vano hasta el siguiente (m)', '47.970')
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))

        await waitFor(() => expect(creates).toHaveLength(1))
        expect(creates[0]).toEqual({
            profileId: 'P-9', kp: '10.500', trackId: 3,
            profileStatus: {id: 2, code: 'OK'}, poleType: {id: 5, code: 'PT1'}, foundation: null, anchorageFoundation: null,
            portal: null, returnSupport: null, supportType: null, assemblyConfiguration: null,
            sectionings: [], anchorages: [], sectioningFeedings: [],
            span: 47.97, heightCantileverSupport: null, poleGaugeLocation: null, railPoleDistance: null,
            cantilevers: null,
        })
        expect(creates[0]).not.toHaveProperty('disconnector')
    })

    it('un KP con letras no llega al servicio', async () => {
        serveGateway()
        const creates = recordWrites('post', `${BASE}/profiles`, () => HttpResponse.json({}, {status: 201}))
        const {user} = renderRoute('/infraestructura/perfiles', {session: sessionWith(WRITER)})
        await screen.findByText('No hay perfiles.')

        await user.click(screen.getByRole('button', {name: 'Nuevo'}))
        const dialog = await screen.findByRole('dialog', {name: 'Alta de perfil'})
        await typeInto(user, dialog, 'Identificador', 'P-9')
        await typeInto(user, dialog, 'KP', '10,5 km')
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))

        expect(await within(dialog).findByText('Número con punto decimal, como 10.500')).toBeInTheDocument()
        expect(creates).toHaveLength(0)
    })

    it('un KP de más de 14 caracteres no llega al servicio, y +5300 o .5 son números, como en el backoffice', async () => {
        serveGateway()
        const creates = recordWrites('post', `${BASE}/profiles`, (body) => HttpResponse.json({...body, id: 99}, {status: 201}))
        const {user} = renderRoute('/infraestructura/perfiles', {session: sessionWith(WRITER)})
        await screen.findByText('No hay perfiles.')

        await user.click(screen.getByRole('button', {name: 'Nuevo'}))
        const dialog = await screen.findByRole('dialog', {name: 'Alta de perfil'})
        await typeInto(user, dialog, 'Identificador', 'P-9')
        await typeInto(user, dialog, 'KP', '-12345678901.50')
        await choose(user, dialog, 'Vía', 'VIA 1 (EP4)')
        await choose(user, dialog, 'Estado', 'OK · Correcto')
        await typeInto(user, dialog, 'Vano hasta el siguiente (m)', '.5')
        await typeInto(user, dialog, 'Altura del soporte de ménsula (mm)', '+5300')
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))
        expect(await within(dialog).findByText('Como mucho 14 caracteres')).toBeInTheDocument()
        expect(creates).toHaveLength(0)

        await typeInto(user, dialog, 'KP', '10.500')
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))
        await waitFor(() => expect(creates).toHaveLength(1))
        expect(creates[0]).toMatchObject({kp: '10.500', span: 0.5, heightCantileverSupport: 5300})
    })

    it('las ménsulas van a null sin tocar y enteras al tocarlas, con su brazo; quitar el brazo lo manda a null', async () => {
        serveGateway({profiles: [profileWithOneCantilever()]})
        const updates = recordWrites('put', `${BASE}/profiles/7`, (body) => HttpResponse.json(body))
        const {user} = await open('/infraestructura/perfiles', sessionWith(WRITER), 'Perfiles', 1)

        await user.click(screen.getByRole('button', {name: 'Modificar P-007 (kp 0+012.345)'}))
        let dialog = await screen.findByRole('dialog', {name: 'Modificar perfil'})
        expect(within(dialog).getByRole('table', {name: 'Ménsulas'})).toHaveTextContent('SA1 1200 mm')
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))
        await waitFor(() => expect(updates).toHaveLength(1))
        expect(updates[0].cantilevers).toBeNull()
        expect(updates[0].disconnector).toEqual(profileWithOneCantilever().disconnector)
        expect(updates[0].disconnectors).toEqual(profileWithOneCantilever().disconnectors)
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

        await user.click(screen.getByRole('button', {name: 'Modificar P-007 (kp 0+012.345)'}))
        dialog = await screen.findByRole('dialog', {name: 'Modificar perfil'})
        await user.click(within(dialog).getByRole('button', {name: 'Añadir'}))
        let cantilever = await screen.findByRole('dialog', {name: 'Nueva ménsula'})
        await choose(user, cantilever, 'Tipo de ménsula', 'CT2 · Ménsula tipo 2')
        await typeInto(user, cantilever, 'Descentramiento (cm, con signo)', '-30')
        await typeInto(user, cantilever, 'Altura del hilo de contacto (m)', '5.300')
        await user.click(within(cantilever).getByRole('checkbox', {name: 'Lleva brazo de atirantado'}))
        await choose(user, cantilever, 'Tipo de brazo', 'SA1 · Brazo tipo 1')
        await typeInto(user, cantilever, 'Longitud del brazo (mm)', '900')
        await user.click(within(cantilever).getByRole('button', {name: 'Aceptar'}))
        await waitFor(() => expect(screen.queryByRole('dialog', {name: 'Nueva ménsula'})).not.toBeInTheDocument())

        await user.click(within(dialog).getByRole('button', {name: 'Modificar ménsula 1 (CT1)'}))
        cantilever = await screen.findByRole('dialog', {name: 'Modificar ménsula'})
        await user.click(within(cantilever).getByRole('checkbox', {name: 'Lleva brazo de atirantado'}))
        await user.click(within(cantilever).getByRole('button', {name: 'Aceptar'}))
        await waitFor(() => expect(screen.queryByRole('dialog', {name: 'Modificar ménsula'})).not.toBeInTheDocument())
        expect(within(dialog).getByRole('table', {name: 'Ménsulas'})).toHaveTextContent('Sin brazo')
        expect(within(dialog).getByRole('button', {name: 'Añadir'})).toBeEnabled()
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))

        await waitFor(() => expect(updates).toHaveLength(2))
        const [read] = profileWithOneCantilever().cantilevers
        expect(updates[1].cantilevers).toEqual([
            {...read, steadyArm: null, cwElevation: null, windDeflection: null, armAngle: null, catenaryHeight: null},
            {
                cantileverType: {id: 8, code: 'CT2'}, cwHeight: 5.3, stagger: -30, catenaryHeight: null, cwElevation: null,
                windDeflection: null, armAngle: null, steadyArm: {length: 900, steadyArmType: {id: 6, code: 'SA1'}},
            },
        ])
    })

    it('un 400 con la ruta del campo: el del perfil en su desplegable, el de una lista en su campo, el de una ménsula bajo su tabla y el resto en un aviso', async () => {
        serveGateway({profiles: [profileWithOneCantilever()]})
        const updates = recordWrites('put', `${BASE}/profiles/7`, () => problem(400, {
            title: 'Error de validación', status: 400, code: 'VAL-000', traceId: 't-9',
            errors: [
                {field: 'poleType', code: 'BUS-001', message: 'El tipo de poste no existe'},
                {field: 'sectionings[0]', code: 'BUS-001', message: 'El seccionamiento no existe'},
                {field: 'cantilevers[0].steadyArm.steadyArmType', code: 'BUS-001', message: 'El tipo de brazo no existe'},
                {field: 'cantilevers[1].cantileverType', code: 'BUS-001', message: 'El tipo de ménsula no existe'},
                {field: 'disconnectors[0].connectedTrackId', code: 'BUS-001', message: 'Es la vía de su poste'},
            ],
        }))
        const {user} = await open('/infraestructura/perfiles', sessionWith(WRITER), 'Perfiles', 1)

        await user.click(screen.getByRole('button', {name: 'Modificar P-007 (kp 0+012.345)'}))
        const dialog = await screen.findByRole('dialog', {name: 'Modificar perfil'})
        await user.click(within(dialog).getByRole('button', {name: 'Añadir'}))
        const cantilever = await screen.findByRole('dialog', {name: 'Nueva ménsula'})
        await choose(user, cantilever, 'Tipo de ménsula', 'CT2 · Ménsula tipo 2')
        await user.click(within(cantilever).getByRole('button', {name: 'Aceptar'}))
        await waitFor(() => expect(screen.queryByRole('dialog', {name: 'Nueva ménsula'})).not.toBeInTheDocument())
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))
        await waitFor(() => expect(updates).toHaveLength(1))

        // (a) El campo directo del maestro, en su desplegable.
        expect(await within(dialog).findByText('El tipo de poste no existe')).toBeInTheDocument()
        expect(within(dialog).getByRole('combobox', {name: 'Tipo de poste'})).toHaveAttribute('aria-invalid', 'true')
        // (c) El elemento de una lista, en el campo de la lista.
        expect(within(dialog).getByText('El seccionamiento no existe')).toBeInTheDocument()
        expect(within(dialog).getByRole('combobox', {name: 'Seccionamientos'})).toHaveAccessibleDescription('El seccionamiento no existe')
        // (b) El campo de un hijo, bajo su tabla, con su fila y el campo como lo nombra el servicio.
        const childErrors = within(dialog).getByRole('alert', {name: 'Errores en Ménsulas'})
        expect(within(childErrors).getByText('Fila 1 · steadyArm.steadyArmType: El tipo de brazo no existe')).toBeInTheDocument()
        expect(within(childErrors).getByText('Fila 2 · cantileverType: El tipo de ménsula no existe')).toBeInTheDocument()
        // Lo que no tiene sitio en el editor no se pierde: un aviso con su ruta delante.
        expect(await screen.findByText('disconnectors[0].connectedTrackId: Es la vía de su poste')).toBeInTheDocument()
        expect(screen.getByRole('dialog', {name: 'Modificar perfil'})).toBeInTheDocument()

        // Tocar la lista borra lo que se dijo de ella.
        await user.click(within(dialog).getByRole('button', {name: 'Quitar ménsula 2 (CT2)'}))
        expect(within(dialog).queryByRole('alert', {name: 'Errores en Ménsulas'})).not.toBeInTheDocument()
    })

    it('vaciar un catálogo opcional viaja como {}; los seccionadores se enseñan y vuelven como se leyeron', async () => {
        serveGateway({profiles: [profileWithOneCantilever()]})
        const updates = recordWrites('put', `${BASE}/profiles/7`, (body) => HttpResponse.json(body))
        const {user} = await open('/infraestructura/perfiles', sessionWith(WRITER), 'Perfiles', 1)

        await user.click(screen.getByRole('button', {name: 'Modificar P-007 (kp 0+012.345)'}))
        const dialog = await screen.findByRole('dialog', {name: 'Modificar perfil'})
        const disconnectors = within(dialog).getByRole('textbox', {name: 'Seccionadores'})
        expect(disconnectors).toHaveValue('SEC-1 (Disc), SEC-2 (FEED)')
        expect(disconnectors).toHaveAttribute('readonly')
        expect(within(dialog).getByRole('textbox', {name: 'Orden en la vía'})).toHaveValue('4')
        // Deseleccionar la opción elegida es como se vacía un desplegable.
        await choose(user, dialog, 'Tipo de poste', 'PT1 · Poste tipo 1')
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))

        await waitFor(() => expect(updates).toHaveLength(1))
        expect(updates[0].poleType).toEqual({})
        expect(updates[0].portal).toBeNull()
        expect(updates[0].profileStatus).toEqual(profileWithOneCantilever().profileStatus)
        expect(updates[0].sectionings).toEqual(profileWithOneCantilever().sectionings)
        expect(updates[0].disconnector).toEqual(profileWithOneCantilever().disconnector)
        expect(updates[0].disconnectors).toEqual(profileWithOneCantilever().disconnectors)
        expect(updates[0]).toMatchObject({orderInTrack: 4, span: 47.97, railPoleDistance: -4960, versionNumber: 2})
    })

    it('de un servicio anterior, sin la lista, el seccionador del perfil se lee como uno; sin ninguno, «Ninguno»', async () => {
        const {disconnectors: _ignored, ...older} = profileWithOneCantilever()
        const empty = {...profileWithOneCantilever(), id: 8, profileId: 'P-008', kp: '13.000', disconnectors: [], disconnector: null}
        serveGateway({profiles: [older, empty]})
        const {user} = await open('/infraestructura/perfiles', sessionWith(WRITER), 'Perfiles', 2)

        await user.click(screen.getByRole('button', {name: 'Modificar P-007 (kp 0+012.345)'}))
        let dialog = await screen.findByRole('dialog', {name: 'Modificar perfil'})
        expect(within(dialog).getByRole('textbox', {name: 'Seccionadores'})).toHaveValue('SEC-1 (Disc)')
        await user.click(within(dialog).getByRole('button', {name: 'Cancelar'}))
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

        await user.click(screen.getByRole('button', {name: 'Modificar P-008 (kp 0+013)'}))
        dialog = await screen.findByRole('dialog', {name: 'Modificar perfil'})
        expect(within(dialog).getByRole('textbox', {name: 'Seccionadores'})).toHaveValue('Ninguno')
    })

    it('se eligen por paquete y por una de sus vías, en el servicio, y cada fila dice lo principal con el KP en km+m', async () => {
        const packages = [...PACKAGES, {id: 101, name: 'EP6', companyId: 1, startDate: '2026-01-01', endDate: '2026-12-31', length: 9000,
            initialPackage: false, enabled: true, tracks: null, stations: null, versionNumber: 1}]
        const tracks = [...threeTracks(),
            {id: 6, name: 'TRACK 5', enabled: true, executionPackageId: 101, stationIds: [], profiles: null, versionNumber: 1}]
        // executionPackageId en la fila solo es para el gateway simulado: el servicio lo mira en la vía del perfil.
        const profiles = [
            {
                id: 7, profileId: '17-1.20', kp: '17525.000', trackId: 3, executionPackageId: 100, span: 47.97,
                profileStatus: {id: 2, code: 'OK'}, poleType: {id: 5, code: 'PT1'}, sectionings: [{id: 1, code: 'A/S'}],
                cantilevers: [{id: 21, cantileverType: {id: 4, code: 'CT1'}}, {id: 22, cantileverType: {id: 8, code: 'CT2'}}],
                versionNumber: 1,
            },
            {
                id: 8, profileId: '0-0.01', kp: '-77.960', trackId: 6, executionPackageId: 101, profileStatus: {id: 2, code: 'OK'},
                sectionings: [], cantilevers: [], versionNumber: 1,
            },
        ]
        const requests = serveGateway({packages, tracks, profiles})
        const {user} = await open('/infraestructura/perfiles', loginAs('config.lector'), 'Perfiles', 2)

        expect(cellsOf('Perfiles').map((cells) => cells.slice(0, 8))).toEqual([
            ['17-1.20', '17+525', 'VIA 1 (EP4)', 'PT1', 'CT1, CT2', 'A/S', '47.97', 'OK'],
            ['0-0.01', '-0+077.96', 'TRACK 5 (EP6)', '', '', '', '', 'OK'],
        ])
        // La columna de acciones, fija a la derecha: con tantas columnas la tabla se desplaza, y «Ficha» se ve sin desplazarla.
        const actionCells = within(screen.getByRole('table', {name: 'Perfiles'})).getAllByRole('row').map((row) => row.lastElementChild)
        expect(actionCells.map((cell) => cell.classList.contains('mto-sticky-actions'))).toEqual([true, true, true])
        expect(listRequests(requests.profiles)[0].url.searchParams.has('sort')).toBe(false)

        await choose(user, document.body, 'Paquete', 'EP6')
        await waitFor(() => expect(firstColumn('Perfiles')).toEqual(['0-0.01']))
        expect(listRequests(requests.profiles).at(-1).body).toEqual({executionPackageId: 101})
        // Con un paquete elegido, la vía se elige entre las suyas.
        await user.click(screen.getByRole('combobox', {name: 'Vía'}))
        expect((await screen.findAllByRole('option')).map((option) => option.textContent)).toEqual(['TRACK 5 (EP6)'])
        await user.click(screen.getByRole('option', {name: 'TRACK 5 (EP6)'}))
        await waitFor(() => expect(listRequests(requests.profiles).at(-1).body).toEqual({executionPackageId: 101, trackId: 6}))

        // Otro paquete que no la tiene la vacía.
        await choose(user, document.body, 'Paquete', 'EP4')
        await waitFor(() => expect(firstColumn('Perfiles')).toEqual(['17-1.20']))
        expect(listRequests(requests.profiles).at(-1).body).toEqual({executionPackageId: 100})
        expect(screen.getByRole('combobox', {name: 'Vía'})).toHaveValue('')
        await choose(user, document.body, 'Vía', 'VIA 1 (EP4)')
        await waitFor(() => expect(listRequests(requests.profiles).at(-1).body).toEqual({executionPackageId: 100, trackId: 3}))
    })

    it('la ficha se abre desde su fila, también a quien solo lee: el perfil dibujado con sus cotas, sus datos y sus ménsulas', async () => {
        const detail = (id, profileId, kp, extra = {}) => ({
            id, profileId, kp, trackId: 3, orderInTrack: id, versionNumber: 1, span: '47.970',
            poleGaugeLocation: '2500', railPoleDistance: '550', heightCantileverSupport: '6000',
            profileStatus: {id: 2, code: 'OK', description: 'Correcto'}, poleType: {id: 5, code: 'PT1', description: 'Poste tipo 1'},
            sectionings: [{id: 1, code: 'A/S'}], anchorages: [], sectioningFeedings: [],
            cantilevers: [{
                id: 21, cantileverType: {id: 4, code: 'CT1', description: 'Ménsula tipo 1'}, cwHeight: '5.300', catenaryHeight: '1.400',
                stagger: '-30', armAngle: '-7.5', steadyArm: {id: 31, length: 1150, steadyArmType: {id: 6, code: 'SA1'}},
            }],
            disconnectors: [{id: 5, name: 'SEC-1'}, {id: 6, name: 'SEC-2'}],
            ...extra,
        })
        const track = [detail(6, '17-1.19', '17473.500'), detail(7, '17-1.20', '17525.000'),
            detail(8, '17-1.21', '17580.000', {cantilevers: [], disconnectors: [], poleGaugeLocation: null})]
        serveGateway({profiles: [track[1]]})
        const sheets = []
        server.use(http.get(`${BASE}/profiles/:id/sheet`, ({params}) => {
            const index = track.findIndex((profile) => profile.id === Number(params.id))
            sheets.push(Number(params.id))
            const neighbour = (profile) => (profile ? {id: profile.id, profileId: profile.profileId, kp: profile.kp} : null)
            return HttpResponse.json({profile: track[index], position: index + 1, count: track.length,
                previous: neighbour(track[index - 1]), next: neighbour(track[index + 1])})
        }))
        const {user} = await open('/infraestructura/perfiles', loginAs('config.lector'), 'Perfiles', 1)

        expect(actionsOf(rowOf('Perfiles', '17-1.20'))).toEqual(['Ficha de 17-1.20 (kp 17+525)'])
        await user.click(screen.getByRole('button', {name: 'Ficha de 17-1.20 (kp 17+525)'}))
        const dialog = await screen.findByRole('dialog', {name: 'Perfil 17-1.20 · KP 17+525'})
        expect(sheets).toEqual([7])
        expect(dialog).toHaveTextContent('Vía VIA 1 (EP4) · Perfil 2 de 3 de la vía')
        expect(within(dialog).getByText('2 / 3')).toBeInTheDocument()

        // El dibujo, con las cotas del poste y de su ménsula en sus unidades.
        const drawing = within(dialog).getByRole('img', {name: 'Sección del perfil 17-1.20'})
        const dims = Object.fromEntries([...drawing.querySelectorAll('[data-kind="dimension"]')]
            .map((dim) => [dim.dataset.dim, dim.querySelector('text').textContent]))
        expect(dims).toEqual({railToBase: '550 mm', supportHeight: '6000 mm', 'cwHeight-0': '5.3 m', 'systemHeight-0': '1.4 m',
            gauge: '2500 mm', 'stagger-0': '-30 cm'})
        expect(drawing.querySelector('[data-kind="support"]').dataset.support).toBe('mast')
        // Atirantada (descentramiento negativo): el brazo sale del lado del poste, a la izquierda del hilo.
        const arm = drawing.querySelector('[data-kind="steady-arm"] line')
        expect(Number(arm.getAttribute('x1'))).toBeLessThan(Number(arm.getAttribute('x2')))

        const facts = Object.fromEntries(cellsOrHeaders(within(dialog).getByRole('table', {name: 'Datos del perfil'})))
        expect(facts).toMatchObject({'Identificador': '17-1.20', 'KP': '17+525', 'Vía': 'VIA 1 (EP4)', 'Orden en la vía': '7',
            'Estado': 'OK · Correcto', 'Tipo de poste': 'PT1 · Poste tipo 1', 'Pórtico': '—', 'Seccionamientos': 'A/S',
            'Seccionadores en el poste': 'SEC-1, SEC-2'})
        expect(Object.fromEntries(cellsOrHeaders(within(dialog).getByRole('table', {name: 'Medidas'})))).toEqual({
            'Vano hasta el siguiente': '47.97 m', 'Distancia del eje de la vía al poste': '2500 mm',
            'Desnivel del carril a la base del soporte': '550 mm', 'Altura del soporte de la ménsula': '6000 mm'})
        const cantilevers = within(within(dialog).getByRole('table', {name: 'Ménsulas'})).getAllByRole('row').slice(1)
            .map((row) => within(row).getAllByRole('cell').map((cell) => cell.textContent))
        expect(cantilevers).toEqual([['1', 'CT1 · Ménsula tipo 1', '5.3 m', '1.4 m', '—', '—', '-30 cm', '-7.5 °', 'SA1 · 1150 mm']])

        // Al siguiente de la vía: el último, sin siguiente; y de vuelta con la flecha del teclado.
        await user.click(within(dialog).getByRole('button', {name: 'Perfil siguiente: 17-1.21 (kp 17+580)'}))
        expect(await screen.findByRole('dialog', {name: 'Perfil 17-1.21 · KP 17+580'})).toBeInTheDocument()
        expect(sheets).toEqual([7, 8])
        const last = screen.getByRole('dialog', {name: 'Perfil 17-1.21 · KP 17+580'})
        expect(last).toHaveTextContent('Perfil 3 de 3 de la vía')
        expect(within(last).getByRole('button', {name: 'Perfil siguiente'})).toBeDisabled()
        expect(within(last).getByText('Este perfil no tiene ménsulas.')).toBeInTheDocument()
        // Sin la distancia al poste, se dibuja con la típica y sin su cota.
        expect(within(last).getByRole('img').querySelector('[data-dim="gauge"]')).toBeNull()
        await user.keyboard('{ArrowLeft}')
        expect(await screen.findByRole('dialog', {name: 'Perfil 17-1.20 · KP 17+525'})).toBeInTheDocument()
        await user.click(within(screen.getByRole('dialog')).getByRole('button', {name: 'Perfil anterior: 17-1.19 (kp 17+473.5)'}))
        const first = await screen.findByRole('dialog', {name: 'Perfil 17-1.19 · KP 17+473.5'})
        expect(within(first).getByRole('button', {name: 'Perfil anterior'})).toBeDisabled()
        // Una petición por paso; en el primero, ← no pide nada.
        await user.keyboard('{ArrowLeft}')
        expect(sheets).toEqual([7, 8, 7, 6])

        await user.click(within(first).getAllByRole('button', {name: 'Cerrar'}).at(-1))
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    })

    it('una ficha que ya no existe se avisa y lo dice en su ventana', async () => {
        serveGateway({profiles: [profileWithOneCantilever()]})
        server.use(http.get(`${BASE}/profiles/7/sheet`, () => problem(404, {title: 'No encontrado', status: 404, code: 'NOT-001'})))
        const {user} = await open('/infraestructura/perfiles', loginAs('config.lector'), 'Perfiles', 1)

        await user.click(screen.getByRole('button', {name: 'Ficha de P-007 (kp 0+012.345)'}))
        const dialog = await screen.findByRole('dialog', {name: 'Ficha del perfil'})
        expect(await within(dialog).findByText('No se ha podido leer la ficha del perfil.')).toBeInTheDocument()
        expect(await screen.findByText('Ese perfil ya no existe.')).toBeInTheDocument()
    })

    it('un vecino que desapareció entre medias se avisa y se sigue viendo la ficha de antes', async () => {
        const profile = profileWithOneCantilever()
        serveGateway({profiles: [profile]})
        server.use(
            http.get(`${BASE}/profiles/7/sheet`, () => HttpResponse.json({profile, position: 1, count: 2, previous: null,
                next: {id: 8, profileId: 'P-008', kp: '13.000'}})),
            http.get(`${BASE}/profiles/8/sheet`, () => problem(404, {title: 'No encontrado', status: 404, code: 'NOT-001'})),
        )
        const {user} = await open('/infraestructura/perfiles', loginAs('config.lector'), 'Perfiles', 1)

        await user.click(screen.getByRole('button', {name: 'Ficha de P-007 (kp 0+012.345)'}))
        const dialog = await screen.findByRole('dialog', {name: 'Perfil P-007 · KP 0+012.345'})
        await user.click(within(dialog).getByRole('button', {name: 'Perfil siguiente: P-008 (kp 0+013)'}))
        expect(await screen.findByText('Ese perfil ya no existe.')).toBeInTheDocument()
        const still = screen.getByRole('dialog', {name: 'Perfil P-007 · KP 0+012.345'})
        expect(within(still).getByText('1 / 2')).toBeInTheDocument()
        expect(within(still).queryByText('No se ha podido leer la ficha del perfil.')).not.toBeInTheDocument()
        expect(within(still).getByRole('button', {name: 'Perfil siguiente: P-008 (kp 0+013)'})).toBeEnabled()
    })

    it('el dibujo de un perfil: a escala, con lo que falta a trazos y sin cota, y ningún texto pisa a otro', () => {
        const arm = (code, stagger, extra = {}) => ({cantileverType: {code}, cwHeight: '5.500', catenaryHeight: '1.400', stagger,
            armAngle: String(Number(stagger) < 0 ? -7.5 : 7.5), steadyArm: {length: 1150, steadyArmType: {code: 'PH'}}, ...extra})
        const mast = {profileId: 'M', poleGaugeLocation: '2300', railPoleDistance: '650', heightCantileverSupport: '6000',
            cantilevers: [arm('EMT-1', '-20'), arm('EMT-2', '25', {cwHeight: '5.800', catenaryHeight: '1.300'}),
                arm('EMT-1', '-20', {steadyArm: null})]}
        const tunnel = {profileId: 'T', poleGaugeLocation: '1475', railPoleDistance: '-4960', heightCantileverSupport: '200',
            cantilevers: [arm('TUN', '30', {cwHeight: '5.000', catenaryHeight: '0.400'})]}
        const empty = {profileId: 'X', cantilevers: [{cantileverType: {code: 'EMT-1'}}]}
        const wild = {profileId: 'W', poleGaugeLocation: '99999', railPoleDistance: '9125', heightCantileverSupport: '1',
            cantilevers: [arm('EMT-1', '-999', {cwHeight: '9.999', catenaryHeight: '0.001'})]}

        // Lo que no es un poste: un pendolón de pórtico, uno de túnel, un soporte de muro y la catenaria rígida.
        const portal = {profileId: 'P', poleGaugeLocation: '1782', railPoleDistance: '-5327', heightCantileverSupport: '200',
            supportType: {code: 'S2'}, poleType: {code: 'HEB-300'}, cantilevers: [arm('EMT-1P', '-20'), arm('EMT-2P', '20')]}
        const drop = {profileId: 'D', poleGaugeLocation: '1499', railPoleDistance: '-5114', heightCantileverSupport: '200',
            poleType: {code: 'S1T'}, cantilevers: [arm('EMT-1T', '-25', {cwHeight: '5.100', catenaryHeight: '0.900'})]}
        const rigid = {profileId: 'R', supportType: {code: 'OCR SUPPORT'}, poleType: {code: 'Parafil'},
            cantilevers: [{cantileverType: {code: 'OCR'}, cwHeight: '4.600', stagger: '-20'},
                {cantileverType: {code: 'OCR'}, cwHeight: '4.650', stagger: '25'}]}
        const bareRigid = {profileId: 'R0', supportType: {code: 'OCR SUPPORT'}, cantilevers: [{cantileverType: {code: 'OCR'}}]}

        for (const profile of [mast, tunnel, empty, wild, portal, drop, rigid, bareRigid, {profileId: 'sin ménsulas'}]) {
            const layout = profileDrawing(profile)
            const boxes = layout.texts.map(box)
            const overlaps = []
            boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b, j) => {
                if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) {
                    overlaps.push(`${layout.texts[i].text} pisa ${layout.texts[i + 1 + j].text}`)
                }
            }))
            expect(overlaps, profile.profileId).toEqual([])
            for (const b of boxes) {
                expect(b.left).toBeGreaterThanOrEqual(0)
                expect(b.right).toBeLessThanOrEqual(layout.width)
                expect(b.top).toBeGreaterThanOrEqual(0)
                expect(b.bottom).toBeLessThanOrEqual(layout.height)
            }
            for (const badge of layout.badges) {
                expect(badge.x - BADGE_R).toBeGreaterThanOrEqual(0)
                expect(badge.x + BADGE_R).toBeLessThanOrEqual(layout.width)
            }
        }

        // Atirantada, el brazo sale del lado del poste; empujada, del otro. Sin brazo, la ménsula llega al hilo sin él.
        const [pull, push, bare] = profileDrawing(mast).arms
        expect(pull.root.x).toBeLessThan(pull.contact.x)
        expect(push.root.x).toBeGreaterThan(push.contact.x)
        expect(push.registration.to.x).toBeGreaterThan(push.contact.x)
        expect(bare.root.x).toBe(bare.contact.x)
        // Las tres ménsulas llevan su número, sin tocarse.
        const badges = profileDrawing(mast).badges.map((badge) => badge.x).sort((a, b) => a - b)
        expect(badges[1] - badges[0]).toBeGreaterThanOrEqual(2 * BADGE_R)
        expect(badges[2] - badges[1]).toBeGreaterThanOrEqual(2 * BADGE_R)

        // Un soporte de túnel: la base por encima del carril.
        const inTunnel = profileDrawing(tunnel)
        expect(inTunnel.tunnel).toBe(true)
        expect(inTunnel.baseY).toBe(4960)
        expect(inTunnel.dimensions.find((dim) => dim.key === 'railToBase').text).toBe('-4960 mm')

        // Qué sujeta la catenaria lo dice el tipo de soporte y, si no, el tipo de poste (donde a veces se apunta).
        const structureOf = (supportType, poleType, extra = {}) => supportStructure({
            supportType: supportType ? {code: supportType} : null, poleType: poleType ? {code: poleType} : null, ...extra})
        expect(structureOf(null, 'HEB-240')).toBe(STRUCTURE.MAST)
        expect(structureOf('FLEXIBLE', 'HEB-240')).toBe(STRUCTURE.MAST)
        // Un suplemento de ménsula en poste sigue siendo un poste.
        expect(structureOf('S2-PS', 'HEB-240')).toBe(STRUCTURE.MAST)
        expect(['S1', 'S2', 'S3', 'S1/B7', 'S1(Diag)', 's1-clamp', 'C-272', 'C-273b', 'SF-2PR', 'Beam Support', 'S-1T-B1']
            .map((code) => structureOf(code, 'HEB-300'))).toEqual(Array(11).fill(STRUCTURE.PORTAL))
        expect(['S1T', 'S2T', 'S3T'].map((code) => structureOf(null, code))).toEqual(Array(3).fill(STRUCTURE.TUNNEL))
        expect(['S-1T-W', 'S-1T-H', 'S-2T-R', 'S-1T-L', 'SUPL-5 + S-1T-W'].map((code) => structureOf(null, code)))
            .toEqual(Array(5).fill(STRUCTURE.WALL))
        expect(structureOf(' ocr  support ', 'Parafil')).toBe(STRUCTURE.RIGID)
        // Sin soporte que lo diga: rígida si todas sus ménsulas lo son; de muro si la base está por encima del carril.
        expect(structureOf(null, null, {cantilevers: [{cantileverType: {code: 'OCR'}}]})).toBe(STRUCTURE.RIGID)
        expect(structureOf(null, null, {railPoleDistance: '-4960'})).toBe(STRUCTURE.WALL)
        expect(structureOf(null, null)).toBe(STRUCTURE.MAST)

        // Un pendolón: el tubo baja del dintel (o de la bóveda) hasta su base, por encima del carril, sin macizo.
        const hung = profileDrawing(portal)
        expect([hung.structure, hung.tunnel, hung.baseY]).toEqual([STRUCTURE.PORTAL, true, 5327])
        expect(hung.tube.from).toBe(5327)
        expect(hung.tube.to).toBe(hung.structureY)
        expect(hung.tube.to).toBeGreaterThan(Math.max(...hung.arms.map((each) => each.upperHinge.y)))
        expect(hung.foundationBottom).toBe(hung.groundY)
        expect(hung.dimensions.map((dim) => dim.key)).toEqual(expect.arrayContaining(['railToBase', 'supportHeight', 'gauge']))
        const underVault = profileDrawing(drop)
        expect(underVault.structure).toBe(STRUCTURE.TUNNEL)
        // Bajo la bóveda, que en los bordes es más baja que en su clave.
        expect(underVault.tube.to).toBeLessThan(underVault.structureY)
        expect(underVault.tube.to).toBe(underVault.vaultY(-1499 - 80))
        // Sin medidas, un pendolón se dibuja con las típicas de un pendolón, no con las de un poste.
        const bareDrop = profileDrawing({supportType: {code: 'S1'}, cantilevers: [arm('EMT-1P', '-20')]})
        expect([bareDrop.baseY, bareDrop.gauge.drawn, bareDrop.hingeY]).toEqual([5200, 1800, 5400])
        expect(bareDrop.dimensions.map((dim) => dim.key)).toEqual(['cwHeight-0', 'systemHeight-0', 'stagger-0'])

        // La catenaria rígida: ni poste, ni ménsula, ni sustentador. El hilo en la boca del carril conductor, colgado
        // de la bóveda por su aislador, su travesaño y sus dos varillas.
        const onRail = profileDrawing(rigid)
        expect(onRail.structure).toBe(STRUCTURE.RIGID)
        expect(onRail.tube).toBeNull()
        const [first, second] = onRail.arms
        expect([first.rigid, first.contact, first.railTop]).toEqual([true, {x: -200, y: 4600}, 4600 + RIGID.railHeight])
        expect(first.messenger).toBeUndefined()
        expect(first.bar.y).toBe(first.railTop + RIGID.insulator)
        expect(first.rods.map((rod) => [rod.from, rod.to])).toEqual(first.rods.map((rod) => [first.bar.y, onRail.vaultY(rod.x)]))
        expect(first.rods.every((rod) => rod.to > rod.from)).toBe(true)
        expect(second.contact).toEqual({x: 250, y: 4650})
        // Sus cotas: la altura de cada hilo y su descentramiento; nada del poste ni del sistema.
        expect(onRail.dimensions.map((dim) => dim.key)).toEqual(['cwHeight-0', 'cwHeight-1', 'stagger-0', 'stagger-1'])
        expect(profileDrawing(bareRigid).dimensions).toEqual([])
        expect(drawingLegend(rigid)).toContain('carril conductor')
        expect(drawingLegend(portal)).toContain('pendolón')
        expect(drawingLegend(mast)).toContain('el poste a la izquierda')

        // Y se pinta así: sin poste ni ménsula, con su carril conductor; un pendolón, bajo su dintel.
        const painted = (profile) => render(<ProfileDrawing profile={profile}/>).container
        const rigidSvg = painted(rigid)
        expect(rigidSvg.querySelector('[data-support="rigid"]')).not.toBeNull()
        expect(rigidSvg.querySelectorAll('[data-kind="rigid-support"]')).toHaveLength(2)
        expect(rigidSvg.querySelectorAll('[data-kind="conductor-rail"]')).toHaveLength(2)
        expect(rigidSvg.querySelector('[data-kind="cantilever"]')).toBeNull()
        expect(rigidSvg.querySelector('[data-kind="messenger"]')).toBeNull()
        expect(rigidSvg.querySelector('[data-support="mast"]')).toBeNull()
        const portalSvg = painted(portal)
        expect(portalSvg.querySelector('[data-support="portal-drop"] [data-kind="beam"]')).not.toBeNull()
        expect(portalSvg.querySelectorAll('[data-kind="cantilever"]')).toHaveLength(2)
        expect(painted(drop).querySelector('[data-support="tunnel-drop"] [data-kind="vault"]')).not.toBeNull()
        expect(painted(mast).querySelector('[data-support="mast"]')).not.toBeNull()

        // Lo que falta se supone, a trazos, y no lleva cota.
        const missing = profileDrawing(empty)
        expect(missing.dimensions).toEqual([])
        expect([missing.gauge.assumed, missing.arms[0].cw.assumed, missing.arms[0].stagger.assumed]).toEqual([true, true, true])
        expect(missing.gauge.drawn).toBe(TYPICAL.gauge)

        // Lo que se sale de lo razonable se dibuja en el tope, y su cota dice el valor de verdad.
        const outOfScale = profileDrawing(wild)
        expect([outOfScale.gauge.outOfScale, outOfScale.gauge.drawn]).toEqual([true, 7000])
        expect(outOfScale.dimensions.find((dim) => dim.key === 'gauge').text).toBe('99999 mm')
        expect(outOfScale.dimensions.find((dim) => dim.key === 'stagger-0').text).toBe('-999 cm')
        expect(outOfScale.arms[0].stagger.drawn).toBe(-800)
    })
})

describe('los seccionadores', () => {
    const known = {
        id: 5, name: 'SEC-1', onLoad: true, normallyOpen: null, driveType: null, stationId: 12, profileId: 7,
        kp: null, trackId: null, connectedTrackId: null, profileCode: 'P-007', profileKp: '12.345',
        disconnectorFunction: {id: 9, code: 'Disc', description: 'Seccionador'}, versionNumber: 4,
    }
    const bare = {id: 6, name: 'SEC-2', onLoad: false, stationId: 13, profileId: 8, versionNumber: 1}

    it('se eligen por paquete en el servicio, y solo salen los suyos', async () => {
        const packages = [...PACKAGES, {id: 101, name: 'EP6', companyId: 1, startDate: '2026-01-01', endDate: '2026-12-31', length: 9000,
            initialPackage: false, enabled: true, tracks: null, stations: null, versionNumber: 1}]
        // executionPackageId solo existe en el gateway simulado: el servicio lo mira en su estación y en sus vías.
        const requests = serveGateway({packages, disconnectors: [
            {...known, executionPackageId: 100},
            {...bare, executionPackageId: 100},
            {id: 7, name: 'SEC-EP6', onLoad: true, stationId: null, profileId: null, kp: '3.000', trackId: 3, executionPackageId: 101,
                versionNumber: 1},
        ]})
        const {user} = await open('/infraestructura/seccionadores', loginAs('config.lector'), 'Seccionadores', 3)

        await choose(user, document.body, 'Paquete', 'EP6')
        await waitFor(() => expect(firstColumn('Seccionadores')).toEqual(['SEC-EP6']))
        expect(listRequests(requests.disconnectors).at(-1).body).toEqual({executionPackageId: 101})
        expect(screen.getByText('1 seccionador')).toBeInTheDocument()

        await choose(user, document.body, 'Carga', 'En carga')
        await waitFor(() => expect(listRequests(requests.disconnectors).at(-1).body).toEqual({executionPackageId: 101, onLoad: true}))

        await choose(user, document.body, 'Paquete', 'EP4')
        await waitFor(() => expect(firstColumn('Seccionadores')).toEqual(['SEC-1']))
        expect(listRequests(requests.disconnectors).at(-1).body).toEqual({executionPackageId: 100, onLoad: true})
    })

    it('la lista nombra el perfil por su código y su KP, y sin código por su id', async () => {
        serveGateway({disconnectors: [known, bare]})
        await open('/infraestructura/seccionadores', loginAs('config.lector'), 'Seccionadores', 2)

        expect(within(rowOf('Seccionadores', 'SEC-1')).getByText('P-007 (kp 0+012.345)')).toBeInTheDocument()
        expect(within(rowOf('Seccionadores', 'SEC-1')).getByText('Disc')).toBeInTheDocument()
        expect(within(rowOf('Seccionadores', 'SEC-2')).getByText('#8')).toBeInTheDocument()
    })

    it('el perfil se busca en el servidor y cambiarlo manda su id; lo demás vuelve como se leyó', async () => {
        const requests = serveGateway({
            disconnectors: [known],
            profiles: [{id: 20, profileId: 'P-020', kp: '30.000', trackId: 3, cantilevers: []}],
        })
        const updates = recordWrites('put', `${BASE}/disconnectors/5`, (body) => HttpResponse.json(body))
        const {user} = await open('/infraestructura/seccionadores', sessionWith(WRITER), 'Seccionadores', 1)

        await user.click(screen.getByRole('button', {name: 'Modificar SEC-1'}))
        const dialog = await screen.findByRole('dialog', {name: 'Modificar seccionador'})
        const profile = within(dialog).getByRole('combobox', {name: 'Perfil'})
        expect(profile).toHaveValue('P-007 (kp 0+012.345)')
        await user.clear(profile)
        await user.type(profile, 'P-02')
        await user.click(await screen.findByRole('option', {name: 'P-020 (kp 0+030)'}))
        const search = requests.profiles.at(-1)
        expect(search.url.search).toBe('?page=0&size=50&sort=profileId%2Casc')
        expect(search.body).toEqual({searchText: 'P-02'})
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))

        await waitFor(() => expect(updates).toEqual([{...known, profileId: 20}]))
    })

    it('el poste es opcional, y el estado normal y el accionamiento viajan con el seccionador', async () => {
        // Los de los pórticos de subestación y los de puesta a tierra no están en un poste.
        serveGateway({disconnectors: [known]})
        const updates = recordWrites('put', `${BASE}/disconnectors/5`, (body) => HttpResponse.json(body))
        const {user} = await open('/infraestructura/seccionadores', sessionWith(WRITER), 'Seccionadores', 1)

        await user.click(screen.getByRole('button', {name: 'Modificar SEC-1'}))
        const dialog = await screen.findByRole('dialog', {name: 'Modificar seccionador'})
        // Elegir otra vez el perfil que tiene lo quita, también con el teclado.
        await choose(user, dialog, 'Perfil', 'P-007 (kp 0+012.345)')
        await choose(user, dialog, 'Estado normal', 'Normalmente abierto')
        await choose(user, dialog, 'Accionamiento', 'Motor')
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))

        await waitFor(() => expect(updates).toEqual([{...known, profileId: null, normallyOpen: true, driveType: 'MOTOR'}]))
    })

    // V26 de mto-configuration: uno sin poste lleva su propio KP y su vía; con poste son los del perfil.
    const poleLess = {
        ...known, name: 'HSA-FP1.1', profileId: null, profileCode: null, profileKp: null, kp: '98375.5', trackId: 3,
    }

    it('un poste de antes del origen de la kilometración lleva su KP con signo, como en el backoffice', async () => {
        serveGateway()
        const creates = recordWrites('post', `${BASE}/profiles`, (body) => HttpResponse.json({...body, id: 99}, {status: 201}))
        const {user} = renderRoute('/infraestructura/perfiles', {session: sessionWith(WRITER)})
        await screen.findByText('No hay perfiles.')

        await user.click(screen.getByRole('button', {name: 'Nuevo'}))
        const dialog = await screen.findByRole('dialog', {name: 'Alta de perfil'})
        await typeInto(user, dialog, 'Identificador', '0-1.01')
        await choose(user, dialog, 'Vía', 'VIA 1 (EP4)')
        await choose(user, dialog, 'Estado', 'OK · Correcto')
        for (const typed of ['+5', '--5', '- 5', '-5,5']) {
            await typeInto(user, dialog, 'KP', typed)
            await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))
            expect(await within(dialog).findByText('Número con punto decimal, como 10.500')).toBeInTheDocument()
        }
        expect(creates).toHaveLength(0)

        await typeInto(user, dialog, 'KP', ' -77.960 ')
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))
        await waitFor(() => expect(creates).toHaveLength(1))
        expect(creates[0]).toMatchObject({profileId: '0-1.01', kp: '-77.960'})
    })

    it('sin poste, el seccionador lleva su KP y su vía, y el KP se comprueba antes de llamar', async () => {
        serveGateway({disconnectors: [poleLess]})
        const updates = recordWrites('put', `${BASE}/disconnectors/5`, (body) => HttpResponse.json(body))
        const {user} = await open('/infraestructura/seccionadores', sessionWith(WRITER), 'Seccionadores', 1)

        await user.click(screen.getByRole('button', {name: 'Modificar HSA-FP1.1'}))
        const dialog = await screen.findByRole('dialog', {name: 'Modificar seccionador'})
        const kp = within(dialog).getByRole('textbox', {name: 'KP propio (m)'})
        expect(kp).toHaveValue('98375.5')
        expect(kp).toBeEnabled()
        expect(within(dialog).getByRole('combobox', {name: 'Vía propia'})).toHaveValue('VIA 1 (EP4)')

        await user.clear(kp)
        await user.type(kp, '98+375')
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))
        expect(await within(dialog).findByText('Número con punto decimal, como 10.500')).toBeInTheDocument()
        expect(updates).toEqual([])

        // Con signo, como el del perfil: antes del origen de la kilometración.
        await user.clear(kp)
        await user.type(kp, ' -12.5 ')
        await choose(user, dialog, 'Vía propia', 'VIA 2 (EP4)')
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))

        await waitFor(() => expect(updates).toEqual([{...poleLess, kp: '-12.5', trackId: 4}]))
    })

    it('elegir un poste vacía el KP propio, que ya no se ofrece, pero la vía se queda', async () => {
        // Con poste, la vía propia es la que maniobra si no es la del poste: quien la tenía la ve y decide.
        serveGateway({
            disconnectors: [poleLess],
            profiles: [{id: 20, profileId: 'P-020', kp: '30.000', trackId: 3, cantilevers: []}],
        })
        const updates = recordWrites('put', `${BASE}/disconnectors/5`, (body) => HttpResponse.json(body))
        const {user} = await open('/infraestructura/seccionadores', sessionWith(WRITER), 'Seccionadores', 1)

        await user.click(screen.getByRole('button', {name: 'Modificar HSA-FP1.1'}))
        const dialog = await screen.findByRole('dialog', {name: 'Modificar seccionador'})
        const profile = within(dialog).getByRole('combobox', {name: 'Perfil'})
        await user.type(profile, 'P-02')
        await user.click(await screen.findByRole('option', {name: 'P-020 (kp 0+030)'}))
        const kp = within(dialog).getByRole('textbox', {name: 'KP propio (m)'})
        expect(kp).toHaveValue('')
        expect(kp).toBeDisabled()
        const track = within(dialog).getByRole('combobox', {name: 'Vía propia'})
        expect(track).toHaveValue('VIA 1 (EP4)')
        expect(track).toBeEnabled()
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))

        await waitFor(() => expect(updates).toEqual([{...poleLess, profileId: 20, kp: null}]))
    })

    // En un haz de vías (talleres, cocheras) uno cuelga a veces del poste de una vía y maniobra otra, o
    // une dos que no son la del poste: con poste, su vía propia es la que maniobra.
    const switching = {...known, name: 'DEP-12', trackId: 4, connectedTrackId: 3}

    it('con poste, la vía propia es la que maniobra: la lista la enseña y vaciarla vuelve a la del poste', async () => {
        serveGateway({disconnectors: [switching]})
        const updates = recordWrites('put', `${BASE}/disconnectors/5`, (body) => HttpResponse.json(body))
        const {user} = await open('/infraestructura/seccionadores', sessionWith(WRITER), 'Seccionadores', 1)

        expect(within(rowOf('Seccionadores', 'DEP-12')).getByText('VIA 2 (EP4)')).toBeInTheDocument()
        expect(within(rowOf('Seccionadores', 'DEP-12')).getByText('VIA 1 (EP4)')).toBeInTheDocument()
        await user.click(screen.getByRole('button', {name: 'Modificar DEP-12'}))
        const dialog = await screen.findByRole('dialog', {name: 'Modificar seccionador'})
        expect(within(dialog).getByRole('textbox', {name: 'KP propio (m)'})).toBeDisabled()
        const track = within(dialog).getByRole('combobox', {name: 'Vía propia'})
        expect(track).toHaveValue('VIA 2 (EP4)')
        expect(track).toBeEnabled()
        expect(within(dialog).getByRole('combobox', {name: 'Vía conectada'})).toHaveValue('VIA 1 (EP4)')

        // Elegir otra vez la que tiene la quita: vuelve a maniobrar la de su poste.
        await choose(user, dialog, 'Vía propia', 'VIA 2 (EP4)')
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))

        await waitFor(() => expect(updates).toEqual([{...switching, trackId: null}]))
    })

    it('la estación es opcional, y que no quede en ningún sitio lo dice el servicio en su campo', async () => {
        // Uno en plena vía, en una zona neutra o en una subestación no es de ninguna estación. Tiene que
        // estar en algún sitio (con su estación, en un poste o con su vía propia): lo decide el servicio.
        serveGateway({disconnectors: [poleLess]})
        const updates = recordWrites('put', `${BASE}/disconnectors/5`, (body) => (
            body.stationId === null && body.profileId === null && body.trackId === null
                ? problem(400, {
                    title: 'Petición inválida', status: 400, code: 'VAL-000', traceId: 't-5',
                    errors: [{field: 'stationId', code: 'BUS-001', message: 'Regla de negocio violada: stationId'}],
                })
                : HttpResponse.json(body)))
        const {user} = await open('/infraestructura/seccionadores', sessionWith(WRITER), 'Seccionadores', 1)

        await user.click(screen.getByRole('button', {name: 'Modificar HSA-FP1.1'}))
        const dialog = await screen.findByRole('dialog', {name: 'Modificar seccionador'})
        const station = within(dialog).getByRole('combobox', {name: 'Estación'})
        expect(station).toHaveValue('ATOCHA (EP4)')
        expect(within(dialog).getByText(/Vacía si no es de ninguna estación/)).toBeInTheDocument()

        // Elegir otra vez la que tiene la quita; sin la vía propia tampoco, no queda en ningún sitio.
        await choose(user, dialog, 'Estación', 'ATOCHA (EP4)')
        await choose(user, dialog, 'Vía propia', 'VIA 1 (EP4)')
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))
        expect(await within(dialog).findByText('Regla de negocio violada: stationId')).toBeInTheDocument()
        expect(station).toHaveAttribute('aria-invalid', 'true')

        await choose(user, dialog, 'Vía propia', 'VIA 1 (EP4)')
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))

        await waitFor(() => expect(updates).toEqual([
            {...poleLess, stationId: null, trackId: null},
            {...poleLess, stationId: null},
        ]))
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    })

    // V27 de mto-configuration: uno que pone dos vías en paralelo lleva la otra, con poste o sin él.
    const paralleling = {...known, name: 'SEC-B01', onLoad: false, connectedTrackId: 4}

    it('la lista enseña la vía conectada de uno que pone dos en paralelo', async () => {
        serveGateway({disconnectors: [paralleling, bare]})
        await open('/infraestructura/seccionadores', loginAs('config.lector'), 'Seccionadores', 2)

        expect(within(rowOf('Seccionadores', 'SEC-B01')).getByText('VIA 2 (EP4)')).toBeInTheDocument()
        expect(within(rowOf('Seccionadores', 'SEC-2')).queryByText(/VIA/)).not.toBeInTheDocument()
    })

    it('la vía conectada se cambia y se quita también con poste, y que sea la suya lo dice el servicio en su campo', async () => {
        serveGateway({disconnectors: [paralleling]})
        const updates = recordWrites('put', `${BASE}/disconnectors/5`, (body) => (body.connectedTrackId === 3
            ? problem(400, {
                title: 'Petición inválida', status: 400, code: 'VAL-000', traceId: 't-3',
                errors: [{field: 'connectedTrackId', code: 'BUS-001', message: 'Es la vía de su poste'}],
            })
            : HttpResponse.json(body)))
        const {user} = await open('/infraestructura/seccionadores', sessionWith(WRITER), 'Seccionadores', 1)

        await user.click(screen.getByRole('button', {name: 'Modificar SEC-B01'}))
        const dialog = await screen.findByRole('dialog', {name: 'Modificar seccionador'})
        const connected = within(dialog).getByRole('combobox', {name: 'Vía conectada'})
        expect(connected).toHaveValue('VIA 2 (EP4)')
        expect(connected).toBeEnabled()

        await choose(user, dialog, 'Vía conectada', 'VIA 1 (EP4)')
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))
        expect(await within(dialog).findByText('Es la vía de su poste')).toBeInTheDocument()
        expect(connected).toHaveAttribute('aria-invalid', 'true')

        // Elegir otra vez la que tiene la quita: deja de poner dos vías en paralelo.
        await choose(user, dialog, 'Vía conectada', 'VIA 1 (EP4)')
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))

        await waitFor(() => expect(updates).toEqual([
            {...paralleling, connectedTrackId: 3},
            {...paralleling, connectedTrackId: null},
        ]))
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    })
})

describe('los aisladores de sección', () => {
    function insulatorWithOneSwitch() {
        return {
            id: 9, name: 'B7', stationId: 12, kp: 110176, installationType: 'TRACK_CONNECTION', trackId: 3,
            connectedTrackId: 4, enabled: true, versionNumber: 1,
            switches: [{id: 41, code: 'W31', kp: 110176, turnoutDenominator: 9, trackId: 3, enabled: true, versionNumber: 2}],
        }
    }

    it('se eligen por paquete en el servicio, y solo salen los suyos', async () => {
        const packages = [...PACKAGES, {id: 101, name: 'EP6', companyId: 1, startDate: '2026-01-01', endDate: '2026-12-31', length: 9000,
            initialPackage: false, enabled: true, tracks: null, stations: null, versionNumber: 1}]
        // executionPackageId solo existe en el gateway simulado: el servicio lo mira en su estación y en su vía.
        const requests = serveGateway({packages, insulators: [
            {...insulatorWithOneSwitch(), executionPackageId: 100},
            {id: 10, name: 'SI-EP6', stationId: null, kp: 3000, installationType: 'IN_TRACK', trackId: 3, enabled: true,
                executionPackageId: 101, switches: [], versionNumber: 1},
        ]})
        const {user} = await open('/infraestructura/aisladores', loginAs('config.lector'), 'Aisladores de sección', 2)

        await choose(user, document.body, 'Paquete', 'EP6')
        await waitFor(() => expect(firstColumn('Aisladores de sección')).toEqual(['SI-EP6']))
        expect(listRequests(requests.insulators).at(-1).body).toEqual({executionPackageId: 101})
        expect(screen.getByText('1 aislador de sección')).toBeInTheDocument()

        await choose(user, document.body, 'Paquete', 'EP4')
        await waitFor(() => expect(firstColumn('Aisladores de sección')).toEqual(['B7']))
        expect(listRequests(requests.insulators).at(-1).body).toEqual({executionPackageId: 100})
    })

    it('las agujas van a null sin tocar y enteras al tocarlas; el código tiene forma fija', async () => {
        serveGateway({insulators: [insulatorWithOneSwitch()]})
        const updates = recordWrites('put', `${BASE}/section-insulators/9`, (body) => HttpResponse.json(body))
        const {user} = await open('/infraestructura/aisladores', sessionWith(WRITER), 'Aisladores de sección', 1)
        expect(within(rowOf('Aisladores de sección', 'B7')).getByText('Conexión de vías')).toBeInTheDocument()
        expect(within(rowOf('Aisladores de sección', 'B7')).getByText('VIA 2 (EP4)')).toBeInTheDocument()

        await user.click(screen.getByRole('button', {name: 'Modificar B7'}))
        let dialog = await screen.findByRole('dialog', {name: 'Modificar aislador de sección'})
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))
        await waitFor(() => expect(updates).toHaveLength(1))
        expect(updates[0].switches).toBeNull()
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

        await user.click(screen.getByRole('button', {name: 'Modificar B7'}))
        dialog = await screen.findByRole('dialog', {name: 'Modificar aislador de sección'})
        expect(within(dialog).getByRole('table', {name: 'Agujas'})).toHaveTextContent('1:9')
        await user.click(within(dialog).getByRole('button', {name: 'Añadir'}))
        const aguja = await screen.findByRole('dialog', {name: 'Nueva aguja'})
        await typeInto(user, aguja, 'Código', 'X1')
        await user.click(within(aguja).getByRole('button', {name: 'Aceptar'}))
        expect(await within(aguja).findByText('W y hasta cuatro cifras, como W31')).toBeInTheDocument()
        await typeInto(user, aguja, 'Código', 'W41')
        await typeInto(user, aguja, 'KP (m)', '110249')
        await typeInto(user, aguja, 'Denominador de la tangente (1:n)', '12')
        await choose(user, aguja, 'Vía', 'VIA 2 (EP4)')
        await user.click(within(aguja).getByRole('button', {name: 'Aceptar'}))
        await waitFor(() => expect(screen.queryByRole('dialog', {name: 'Nueva aguja'})).not.toBeInTheDocument())
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))

        await waitFor(() => expect(updates).toHaveLength(2))
        expect(updates[1].switches).toEqual([
            insulatorWithOneSwitch().switches[0],
            {code: 'W41', kp: 110249, turnoutDenominator: 12, trackId: 4, enabled: true},
        ])
    })

    it('el 400 de una aguja con su ruta se dice bajo la tabla de agujas, con su fila y su campo', async () => {
        serveGateway({insulators: [insulatorWithOneSwitch()]})
        let rejected = true
        const updates = recordWrites('put', `${BASE}/section-insulators/9`, (body) => (rejected
            ? problem(400, {
                title: 'Error de validación', status: 400, code: 'VAL-000', traceId: 't-10',
                errors: [{field: 'switches[0].trackId', code: 'BUS-001', message: 'La vía no existe'}],
            })
            : HttpResponse.json(body)))
        const {user} = await open('/infraestructura/aisladores', sessionWith(WRITER), 'Aisladores de sección', 1)

        await user.click(screen.getByRole('button', {name: 'Modificar B7'}))
        const dialog = await screen.findByRole('dialog', {name: 'Modificar aislador de sección'})
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))

        const childErrors = await within(dialog).findByRole('alert', {name: 'Errores en Agujas'})
        expect(within(childErrors).getByText('Fila 1 · trackId: La vía no existe')).toBeInTheDocument()
        expect(screen.getByRole('dialog', {name: 'Modificar aislador de sección'})).toBeInTheDocument()

        // Volver a guardar borra lo del intento anterior.
        rejected = false
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))
        await waitFor(() => expect(updates).toHaveLength(2))
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    })

    it('la vía conectada solo cuenta en una conexión de vías: pasar a «En una vía» la vacía', async () => {
        serveGateway({insulators: [insulatorWithOneSwitch()]})
        const updates = recordWrites('put', `${BASE}/section-insulators/9`, (body) => HttpResponse.json(body))
        const {user} = await open('/infraestructura/aisladores', sessionWith(WRITER), 'Aisladores de sección', 1)

        await user.click(screen.getByRole('button', {name: 'Modificar B7'}))
        const dialog = await screen.findByRole('dialog', {name: 'Modificar aislador de sección'})
        expect(within(dialog).getByRole('combobox', {name: 'Vía conectada'})).toBeEnabled()
        await choose(user, dialog, 'Instalación', 'En una vía')
        expect(within(dialog).getByRole('combobox', {name: 'Vía conectada'})).toBeDisabled()
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))

        await waitFor(() => expect(updates).toHaveLength(1))
        expect(updates[0]).toMatchObject({installationType: 'IN_TRACK', connectedTrackId: null, trackId: 3, switches: null})
    })
})

describe('los puntos de acceso a la vía', () => {
    function accessPoint(extra = {}) {
        return {
            id: 77, name: 'Acceso km 110+176', trackId: 3, stationId: 12, kp: 110176, kind: 'PREPARED_ACCESS', side: 'LEFT', roadRailAccess: true,
            maxAxleLoadT: 12.5, maxGrossWeightT: 40, latitude: 31.669342, longitude: 34.574119, enabled: true, versionNumber: 3,
            createUser: 'config.editor', fieldOfTomorrow: {deep: 1}, ...extra,
        }
    }
    const crossing = () => accessPoint({id: 78, name: 'PN Rishpon', trackId: 4, stationId: null, kp: 110900.5, kind: 'LEVEL_CROSSING',
        side: 'BOTH', roadRailAccess: false, maxAxleLoadT: null, maxGrossWeightT: null, latitude: null, longitude: null, versionNumber: 1})

    it('la lista dice su vía, su estación, su tipo y su lado, y se filtra y se ordena en el servicio; quien solo lee no ve controles', async () => {
        const requests = serveGateway({accessPoints: [accessPoint(), crossing()]})
        const {user} = await open('/infraestructura/accesos', loginAs('config.lector'), 'Accesos a vía', 2)

        expect(screen.getByRole('heading', {name: 'Accesos a vía'})).toBeInTheDocument()
        expect(screen.getByText('2 accesos a vía')).toBeInTheDocument()
        const cellsOf = (name) => within(rowOf('Accesos a vía', name)).getAllByRole('cell').map((cell) => cell.textContent).slice(0, 8)
        expect(cellsOf('Acceso km 110+176')).toEqual(['Acceso km 110+176', 'VIA 1 (EP4)', 'ATOCHA (EP4)', '110+176', 'Acceso preparado',
            'Izquierda', 'Sí', 'Sí'])
        expect(cellsOf('PN Rishpon')).toEqual(['PN Rishpon', 'VIA 2 (EP4)', '', '110+900.5', 'Paso a nivel', 'Los dos lados', 'No', 'Sí'])
        expect(screen.queryByRole('button', {name: 'Nuevo'})).not.toBeInTheDocument()
        expect(screen.queryByRole('button', {name: 'Modificar PN Rishpon'})).not.toBeInTheDocument()
        expect(screen.queryByRole('button', {name: 'Borrar PN Rishpon'})).not.toBeInTheDocument()

        await choose(user, document.body, 'Vía', 'VIA 2 (EP4)')
        await waitFor(() => expect(firstColumn('Accesos a vía')).toEqual(['PN Rishpon']))
        expect(listRequests(requests.accessPoints).at(-1).body).toEqual({trackId: 4})
        await choose(user, document.body, 'Tipo', 'Paso a nivel')
        await choose(user, document.body, 'Estado', 'Activos')
        await waitFor(() => expect(listRequests(requests.accessPoints).at(-1).body).toEqual({trackId: 4, kind: 'LEVEL_CROSSING', enabled: true}))
        await user.click(screen.getByRole('button', {name: 'Tipo'}))
        await waitFor(() => expect(listRequests(requests.accessPoints).at(-1).url.searchParams.get('sort')).toBe('kind,asc'))
    })

    it('se eligen por paquete y por una de sus vías, en el servicio y en el orden de la vía', async () => {
        const packages = [...PACKAGES, {id: 101, name: 'EP6', companyId: 1, startDate: '2026-01-01', endDate: '2026-12-31', length: 9000,
            initialPackage: false, enabled: true, tracks: null, stations: null, versionNumber: 1}]
        const tracks = [...threeTracks(),
            {id: 6, name: 'TRACK 5', enabled: true, executionPackageId: 101, stationIds: [], profiles: null, versionNumber: 1}]
        // executionPackageId en la fila solo es para el gateway simulado: el servicio lo mira en la vía del acceso.
        const accessPoints = [accessPoint({executionPackageId: 100}), {...crossing(), executionPackageId: 100},
            accessPoint({id: 79, name: 'Acceso Herzliya', trackId: 6, stationId: null, kp: -77.96, executionPackageId: 101})]
        const requests = serveGateway({packages, tracks, accessPoints})
        const {user} = await open('/infraestructura/accesos', loginAs('config.lector'), 'Accesos a vía', 3)

        // Sin orden elegido no viaja sort: el servicio los da vía a vía y por KP.
        expect(listRequests(requests.accessPoints)[0].url.searchParams.has('sort')).toBe(false)
        const kpOf = (name) => within(rowOf('Accesos a vía', name)).getAllByRole('cell')[3].textContent
        expect(kpOf('Acceso Herzliya')).toBe('-0+077.96')

        await choose(user, document.body, 'Paquete', 'EP6')
        await waitFor(() => expect(firstColumn('Accesos a vía')).toEqual(['Acceso Herzliya']))
        expect(listRequests(requests.accessPoints).at(-1).body).toEqual({executionPackageId: 101})
        // Con un paquete elegido, la vía se elige entre las suyas.
        await user.click(screen.getByRole('combobox', {name: 'Vía'}))
        expect((await screen.findAllByRole('option')).map((option) => option.textContent)).toEqual(['TRACK 5 (EP6)'])
        await user.click(screen.getByRole('option', {name: 'TRACK 5 (EP6)'}))
        await waitFor(() => expect(listRequests(requests.accessPoints).at(-1).body).toEqual({executionPackageId: 101, trackId: 6}))

        // Otro paquete que no la tiene la vacía.
        await choose(user, document.body, 'Paquete', 'EP4')
        await waitFor(() => expect(firstColumn('Accesos a vía')).toEqual(['Acceso km 110+176', 'PN Rishpon']))
        expect(listRequests(requests.accessPoints).at(-1).body).toEqual({executionPackageId: 100})
        expect(screen.getByRole('combobox', {name: 'Vía'})).toHaveValue('')
        await choose(user, document.body, 'Vía', 'VIA 2 (EP4)')
        await waitFor(() => expect(firstColumn('Accesos a vía')).toEqual(['PN Rishpon']))
        expect(listRequests(requests.accessPoints).at(-1).body).toEqual({executionPackageId: 100, trackId: 4})
    })

    it('el alta comprueba cada cifra con su columna antes de llamar, y viaja con las cifras como números', async () => {
        const requests = serveGateway()
        const creates = recordWrites('post', `${BASE}/track-access-points`, (body) => HttpResponse.json({...body, id: 80, versionNumber: 0},
            {status: 201}))
        const {user} = await open('/infraestructura/accesos', sessionWith(WRITER), 'Accesos a vía', 0)

        await user.click(screen.getByRole('button', {name: 'Nuevo'}))
        const dialog = await screen.findByRole('dialog', {name: 'Alta de acceso a vía'})
        expect(within(dialog).getByRole('checkbox', {name: /Admite biviales/})).toBeChecked()
        expect(within(dialog).getByRole('checkbox', {name: 'Activo'})).toBeChecked()
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))
        expect(await within(dialog).findByText('El nombre es obligatorio')).toBeInTheDocument()
        expect(within(dialog).getByText('La vía es obligatoria')).toBeInTheDocument()
        expect(within(dialog).getByText('Hay que decir qué tipo de acceso es')).toBeInTheDocument()
        expect(within(dialog).getByText('Hay que decir por qué lado se entra')).toBeInTheDocument()

        await typeInto(user, dialog, 'Nombre', 'Acceso km 12+400')
        await choose(user, dialog, 'Vía', 'VIA 1 (EP4)')
        await choose(user, dialog, 'Tipo', 'Base o cochera')
        await choose(user, dialog, 'Lado', 'Derecha')
        await typeInto(user, dialog, 'KP (m)', '-5')
        await typeInto(user, dialog, 'Carga máxima por eje (t)', '12.5555')
        await typeInto(user, dialog, 'Peso bruto máximo (t)', '123456')
        await typeInto(user, dialog, 'Latitud', '91')
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))
        expect(await within(dialog).findByText('No puede ser negativo')).toBeInTheDocument()
        expect(within(dialog).getByText('Como mucho 3 decimales')).toBeInTheDocument()
        expect(within(dialog).getByText('Como mucho 5 cifras enteras')).toBeInTheDocument()
        expect(within(dialog).getByText('Entre -90 y 90')).toBeInTheDocument()
        expect(within(dialog).getByText('Con la latitud va también la longitud')).toBeInTheDocument()

        await typeInto(user, dialog, 'KP (m)', '12400.5')
        await typeInto(user, dialog, 'Carga máxima por eje (t)', '12.5')
        await typeInto(user, dialog, 'Peso bruto máximo (t)', '+40.')
        await typeInto(user, dialog, 'Latitud', '31.6693421')
        await typeInto(user, dialog, 'Longitud', '-181')
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))
        expect(await within(dialog).findByText('Como mucho 6 decimales')).toBeInTheDocument()
        expect(within(dialog).getByText('Entre -180 y 180')).toBeInTheDocument()
        expect(creates).toHaveLength(0)

        await typeInto(user, dialog, 'Latitud', '31.669342')
        await typeInto(user, dialog, 'Longitud', '34.574119')
        await user.click(within(dialog).getByRole('checkbox', {name: /Admite biviales/}))
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))
        await waitFor(() => expect(creates).toHaveLength(1))
        expect(creates[0]).toEqual({name: 'Acceso km 12+400', trackId: 3, stationId: null, kp: 12400.5, kind: 'DEPOT', side: 'RIGHT',
            roadRailAccess: false, maxAxleLoadT: 12.5, maxGrossWeightT: 40, latitude: 31.669342, longitude: 34.574119, enabled: true})
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
        expect(listRequests(requests.accessPoints).length).toBeGreaterThan(1)
    })

    it('la modificación devuelve la fila entera con su versión y lo que no conoce; un nombre repetido en la vía deja el diálogo abierto', async () => {
        // Un lado que esta pantalla no conoce se enseña tal cual y, si nadie lo cambia, vuelve tal cual.
        const read = accessPoint({side: 'UPHILL'})
        serveGateway({accessPoints: [read]})
        const updates = recordWrites('put', `${BASE}/track-access-points/77`, (body) => (updates.length === 1
            ? problem(409, {title: 'Conflicto', status: 409, code: 'BUS-002', detail: 'Duplicated name in track', traceId: 't-bus'})
            : HttpResponse.json({...body, versionNumber: 4})))
        const deletes = recordWrites('delete', `${BASE}/track-access-points/77`, () => new HttpResponse(null, {status: 204}))
        const {user} = await open('/infraestructura/accesos', sessionWith(MANAGER), 'Accesos a vía', 1)
        expect(within(rowOf('Accesos a vía', 'Acceso km 110+176')).getByText('UPHILL')).toBeInTheDocument()

        await user.click(screen.getByRole('button', {name: 'Modificar Acceso km 110+176'}))
        const dialog = await screen.findByRole('dialog', {name: 'Modificar acceso a vía'})
        expect(within(dialog).getByRole('textbox', {name: 'KP (m)'})).toHaveValue('110176')
        expect(within(dialog).getByRole('combobox', {name: 'Lado'})).toHaveValue('UPHILL')
        await choose(user, dialog, 'Tipo', 'Paso a nivel')
        await typeInto(user, dialog, 'Latitud', '')
        await typeInto(user, dialog, 'Longitud', '')
        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))
        expect(await screen.findByText('Ya existe otro registro con ese valor (un código que no se puede repetir), o la entrada está en uso.'))
            .toBeInTheDocument()
        expect(screen.getByRole('dialog', {name: 'Modificar acceso a vía'})).toBeInTheDocument()

        await user.click(within(dialog).getByRole('button', {name: 'Guardar'}))
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
        expect(updates).toHaveLength(2)
        expect(updates[1]).toEqual({...read, kind: 'LEVEL_CROSSING', latitude: null, longitude: null})

        await user.click(screen.getByRole('button', {name: 'Borrar Acceso km 110+176'}))
        const confirm = await screen.findByRole('dialog', {name: 'Borrar acceso a vía Acceso km 110+176'})
        expect(confirm).toHaveTextContent('Desaparece de las listas: el servicio lo marca como borrado y desde aquí no se puede recuperar.')
        await user.click(within(confirm).getByRole('button', {name: 'Borrar'}))
        expect(await screen.findByText('Borrado Acceso km 110+176')).toBeInTheDocument()
        expect(deletes).toEqual([null])
    })
})

describe('el avance de la obra desde una vía', () => {
    it('«Avance» se ofrece solo con production-read, detrás del esquema, y lleva al avance de esa vía', async () => {
        serveGateway()
        server.use(http.get('/api/production/tracks/:trackId/progress', () => HttpResponse.json(
            {trackId: 1, executionPackageId: null, ratio: 0, activities: [], elements: [], wireRuns: []})))

        // Un rol de realm que se llame igual no lo da.
        const reader = await open('/infraestructura/vias', sessionWith([P.CONFIG_READ], {realmRoles: ['production-read']}), 'Vías', 3)
        expect(actionsOf(rowOf('Vías', 'VIA 1'))).toEqual(['Esquema VIA 1'])
        reader.unmount()

        const {user, router} = await open('/infraestructura/vias', sessionWith([P.CONFIG_READ, P.PRODUCTION_READ]), 'Vías', 3)
        expect(actionsOf(rowOf('Vías', 'VIA 1'))).toEqual(['Esquema VIA 1', 'Avance VIA 1'])
        await user.click(screen.getByRole('button', {name: 'Avance VIA 1'}))
        await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/produccion\/vias\/\d+$/))
    })
})

describe('el historial de una fila', () => {
    const AUDITOR = [P.CONFIG_READ, P.CONFIG_AUDIT]

    it('se ofrece solo con config-audit y config-read juntos, detrás de las acciones del maestro y antes de borrar', async () => {
        serveGateway()
        const revisions = serveRevisions('tracks', () => [])

        // Un rol de realm que se llame igual no lo da.
        const reader = await open('/infraestructura/vias', sessionWith([P.CONFIG_READ], {realmRoles: ['config-audit']}), 'Vías', 3)
        expect(actionsOf(rowOf('Vías', 'VIA 1'))).toEqual(['Esquema VIA 1'])
        reader.unmount()

        const auditor = await open('/infraestructura/vias', sessionWith(AUDITOR), 'Vías', 3)
        expect(actionsOf(rowOf('Vías', 'VIA 1'))).toEqual(['Esquema VIA 1', 'Historial de VIA 1'])
        expect(screen.queryByRole('button', {name: 'Nuevo'})).not.toBeInTheDocument()
        auditor.unmount()

        await open('/infraestructura/vias', sessionWith([...MANAGER, P.CONFIG_AUDIT]), 'Vías', 3)
        expect(actionsOf(rowOf('Vías', 'VIA 1'))).toEqual(['Modificar VIA 1', 'Esquema VIA 1', 'Historial de VIA 1', 'Borrar VIA 1', 'Borrar la vía entera VIA 1'])
        // Pintar la lista no pide ningún historial.
        expect(revisions).toHaveLength(0)
    })

    it('se pagina en el servicio, la más reciente primero, y nombra sus referencias', async () => {
        serveGateway()
        const track = (extra = {}) => ({id: 3, name: 'VIA 1', executionPackageId: 100, stationIds: [12, 99], profiles: null, enabled: true,
            versionNumber: null, ...extra})
        const all = Array.from({length: 30}, (_, index) => {
            const number = 30 - index
            if (number === 30) {
                return revision(30, 'DELETED', track({enabled: false}))
            }
            if (number === 29) {
                return revision(29, 'MERGED', null, {author: 'system', source: 'SYSTEM', correlationId: null})
            }
            return revision(number, number === 1 ? 'CREATED' : 'UPDATED', track())
        })
        const revisions = serveRevisions('tracks', () => all)
        const details = []
        server.use(http.get(`${BASE}/tracks/3`, ({request}) => {
            details.push(request.url)
            return HttpResponse.json({})
        }))
        const {user} = await open('/infraestructura/vias', sessionWith(AUDITOR), 'Vías', 3)

        await user.click(screen.getByRole('button', {name: 'Historial de VIA 1'}))
        const dialog = await screen.findByRole('dialog', {name: 'Historial de VIA 1'})
        expect(await within(dialog).findByText('30 revisiones, la más reciente primero')).toBeInTheDocument()

        const rows = cellsOf('Historial de VIA 1')
        expect(rows).toHaveLength(20)
        expect(rows[0]).toEqual(['30', formatDateTime('2026-11-13T07:29:37.512Z'), 'Baja', 'config.responsable', 'HTTP',
            'VIA 1 · EP4 · estaciones: ATOCHA (EP4), #99 · inactiva', 'corr-30'])
        expect(rows[1]).toEqual(['29', expect.any(String), 'Desconocido', 'system', 'SYSTEM', 'Sin datos de la fila en esta revisión', ''])
        expect(rows[2][5]).toBe('VIA 1 · EP4 · estaciones: ATOCHA (EP4), #99 · activa')

        await user.click(within(dialog).getByRole('button', {name: 'Página 2'}))
        await waitFor(() => expect(cellsOf('Historial de VIA 1')).toHaveLength(10))
        expect(cellsOf('Historial de VIA 1').at(-1)[2]).toBe('Alta')
        expect(revisions.map((url) => url.pathname + url.search)).toEqual([
            `${BASE}/tracks/3/revisions?page=0&size=20`, `${BASE}/tracks/3/revisions?page=1&size=20`])
        expect(details).toHaveLength(0)
        expect(screen.queryByText(/Referencia:/)).not.toBeInTheDocument()

        await user.click(within(dialog).getAllByRole('button', {name: 'Cerrar'}).at(-1))
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    })

    it('cada maestro dice cómo quedó su fila, sin separadores sueltos por lo que falta', () => {
        const references = buildReferenceCatalog({
            packages: PACKAGES,
            stations: STATIONS,
            tracks: threeTracks(),
            companies: [{id: 1, name: 'ACME', identificationNumber: 'B-1'}],
        })
        const line = (path, entity) => MASTER_HISTORY[path](entity, references)

        expect(line('execution-packages', {name: 'EP4', companyId: 1, startDate: '2026-01-15', endDate: null, length: 120000,
            initialPackage: true, enabled: true})).toBe('EP4 · ACME (B-1) · inicio 15/01/2026 · longitud 120000 · inicial · activo')
        expect(line('execution-packages', {name: 'EP5', companyId: null, startDate: null, endDate: '2026-12-31', length: null,
            initialPackage: false, enabled: false})).toBe('EP5 · fin 31/12/2026 · inactivo')
        expect(line('stations', {name: 'ATOCHA', executionPackageId: 100})).toBe('ATOCHA · EP4')
        expect(line('stations', {name: 'ATOCHA', fullName: 'Madrid Puerta de Atocha', executionPackageId: 100}))
            .toBe('ATOCHA · Madrid Puerta de Atocha · EP4')
        expect(line('tracks', {name: 'VIA 1', executionPackageId: 100, stationIds: [12, 99], enabled: true}))
            .toBe('VIA 1 · EP4 · estaciones: ATOCHA (EP4), #99 · activa')
        expect(line('tracks', {name: 'VIA 9', executionPackageId: null, stationIds: [], enabled: null})).toBe('VIA 9')
        expect(line('profiles', {profileId: 'P-007', kp: '12.345', trackId: 3, profileStatus: {id: 2, code: 'PT1'},
            poleType: {id: 5, code: 'HEB'}, span: '55.000', cantilevers: [{id: 1}]}))
            .toBe('P-007 · KP 12.345 · VIA 1 (EP4) · estado PT1 · poste HEB · vano 55.000 m · 1 ménsula')
        expect(line('profiles', {profileId: 'P-008', kp: '13.000', trackId: 3, cantilevers: null})).toBe('P-008 · KP 13.000 · VIA 1 (EP4)')
        expect(line('profiles', {profileId: 'P-009', kp: '14.000', trackId: 77, cantilevers: [{}, {}]})).toBe('P-009 · KP 14.000 · #77 · 2 ménsulas')
        expect(line('disconnectors', {name: 'SEC-40', stationId: 12, disconnectorFunction: {id: 9, code: 'Disc'}, profileId: 7,
            profileCode: 'P-007', profileKp: '12.345', onLoad: true, normallyOpen: false, driveType: 'MOTOR', trackId: null,
            connectedTrackId: 4}))
            .toBe('SEC-40 · ATOCHA (EP4) · Disc · perfil P-007 (kp 0+012.345) · en carga · normalmente cerrado · accionamiento motor · vía conectada VIA 2 (EP4)')
        expect(line('disconnectors', {name: 'SEC-40', stationId: null, disconnectorFunction: null, profileId: null, kp: '110176.000',
            onLoad: false, normallyOpen: null, driveType: null, trackId: 3, connectedTrackId: null}))
            .toBe('SEC-40 · sin poste, KP 110176.000 · sin carga · vía propia VIA 1 (EP4)')
        expect(line('disconnectors', {name: 'SEC-41', disconnectorFunction: {code: 'FEED', description: 'Alimentación'}, profileId: 8,
            onLoad: null, driveType: 'HIDRAULICO'})).toBe('SEC-41 · FEED - Alimentación · perfil #8 · accionamiento hidraulico')
        expect(line('section-insulators', {name: 'AIS-50', stationId: 12, kp: '15.000', installationType: 'TRACK_CONNECTION', trackId: 3,
            connectedTrackId: 4, switches: [{}, {}], enabled: true}))
            .toBe('AIS-50 · ATOCHA (EP4) · KP 15.000 · Conexión de vías · VIA 1 (EP4) · vía conectada VIA 2 (EP4) · 2 agujas · activo')
        expect(line('section-insulators', {name: 'AIS-51', kp: 15.5, installationType: 'IN_TRACK', trackId: 3, switches: [{}], enabled: false}))
            .toBe('AIS-51 · KP 15.5 · En una vía · VIA 1 (EP4) · 1 aguja · inactivo')
        // Un tipo de acceso que esta pantalla no conoce se enseña crudo.
        expect(line('track-access-points', {name: 'Acceso km 110+176', trackId: 3, stationId: 12, kp: '110176.000', kind: 'FERRY',
            side: 'LEFT', roadRailAccess: false, enabled: false}))
            .toBe('Acceso km 110+176 · VIA 1 (EP4) · ATOCHA (EP4) · KP 110176.000 · FERRY · Izquierda · sin biviales · inactivo')
        expect(Object.keys(MASTER_HISTORY)).toEqual(['execution-packages', 'stations', 'tracks', 'profiles', 'disconnectors',
            'section-insulators', 'track-access-points'])
    })

    it('una fila sin revisiones lo dice sin aviso, y cualquier otro fallo se avisa y deja la tabla vacía', async () => {
        serveGateway()
        serveRevisions('tracks', (id) => (id === 3
            ? problem(404, {status: 404, title: 'Not found', detail: 'No revisions', code: 'NOT-001', traceId: 'ref-404'})
            : problem(403, {status: 403, title: 'Forbidden', detail: 'Access denied', code: 'SEC-003', traceId: 'ref-403'})))
        const {user} = await open('/infraestructura/vias', sessionWith(AUDITOR), 'Vías', 3)

        await user.click(screen.getByRole('button', {name: 'Historial de VIA 1'}))
        let dialog = await screen.findByRole('dialog', {name: 'Historial de VIA 1'})
        expect(await within(dialog).findByText('Sin historial todavía: el servicio no guarda ninguna revisión de esta fila.')).toBeInTheDocument()
        expect(within(dialog).queryByRole('table')).not.toBeInTheDocument()
        expect(screen.queryByText(/Referencia:/)).not.toBeInTheDocument()
        await user.click(within(dialog).getAllByRole('button', {name: 'Cerrar'}).at(-1))
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

        await user.click(screen.getByRole('button', {name: 'Historial de VIA 2'}))
        dialog = await screen.findByRole('dialog', {name: 'Historial de VIA 2'})
        expect(await screen.findByText(/No tienes permiso para esta operación/)).toBeInTheDocument()
        expect(screen.getByText(/Referencia: ref-403/)).toBeInTheDocument()
        expect(await within(dialog).findByText('No se ha podido leer el historial.')).toBeInTheDocument()
        expect(within(dialog).queryByText(/Sin historial todavía/)).not.toBeInTheDocument()
    })

    it('el de un perfil lleva su identificador y su KP en el título', async () => {
        const profile = {id: 7, profileId: 'P-007', kp: '12.345', trackId: 3, profileStatus: {id: 2, code: 'OK'}, cantilevers: [],
            disconnector: null, versionNumber: 1}
        serveGateway({profiles: [profile]})
        serveRevisions('profiles', () => [revision(2, 'UPDATED', {...profile, span: '55.000', cantilevers: [{id: 1}], versionNumber: null})])
        const {user} = await open('/infraestructura/perfiles', sessionWith(AUDITOR), 'Perfiles', 1)

        await user.click(screen.getByRole('button', {name: 'Historial de P-007 (kp 0+012.345)'}))
        const dialog = await screen.findByRole('dialog', {name: 'Historial de P-007 (kp 0+012.345)'})
        expect(await within(dialog).findByText('P-007 · KP 12.345 · VIA 1 (EP4) · estado OK · vano 55.000 m · 1 ménsula')).toBeInTheDocument()
    })
})

describe('el esquema de una vía', () => {
    function schematicOfVia1() {
        return {
            trackId: 3, trackName: 'VIA 1', enabled: true, executionPackageName: 'EP4', stations: ['ATOCHA', 'CHAMARTIN'],
            profiles: [
                {
                    id: 1, code: 'P-001', kp: '10.000', orderInTrack: 1, span: '55.000', poleType: 'HEB', profileStatus: 'OK',
                    railPoleDistance: '-2500', sectionings: ['S1'],
                    cantilevers: [{id: 21, type: 'PT1', stagger: '-30', cwHeight: '5.300', catenaryHeight: '1.400',
                        steadyArmType: 'SA1', steadyArmLength: 1200}],
                },
                {
                    id: 2, code: 'P-002', kp: '20.000', orderInTrack: 2, railPoleDistance: '2500', sectionings: [], cantilevers: [],
                    // Dos en el mismo poste. El primero cuelga de un poste de VIA 1 y une otras dos: un haz de vías.
                    disconnectors: [
                        {
                            id: 40, name: 'SEC-40', onLoad: true, function: 'FEED', station: 'ATOCHA', track: 'VIA 3',
                            connectedTrack: 'VIA 2',
                        },
                        {id: 41, name: 'SEC-41', onLoad: false, function: 'Disc', station: 'ATOCHA'},
                    ],
                    disconnector: {
                        id: 40, name: 'SEC-40', onLoad: true, function: 'FEED', station: 'ATOCHA', track: 'VIA 3',
                        connectedTrack: 'VIA 2',
                    },
                },
            ],
            sectionInsulators: [{
                id: 50, name: 'AIS-50', kp: '15.000', installationType: 'TRACK_CONNECTION', enabled: true, station: 'ATOCHA',
                track: 'VIA 1', connectedTrack: 'VIA 2', switches: [{id: 60, code: 'W31', kp: '15.500', turnoutDenominator: 9, track: 'VIA 1'}],
            }],
            // Dónde está cada estación en la vía, como lo sitúa el servicio; la que no puede situar va sin KP.
            stationZones: [
                {name: 'ATOCHA', fullName: 'Madrid Puerta de Atocha', fromKp: '15.000', toKp: '20.000'},
                {name: 'CHAMARTIN'},
            ],
        }
    }

    function serveSchematic(trackId, respond) {
        const calls = {count: 0}
        server.use(http.get(`${BASE}/tracks/${trackId}/schematic`, () => {
            calls.count += 1
            return respond()
        }))
        return calls
    }

    it('se abre desde su fila en una llamada y dibuja en planta lo que mandó el servicio, en su orden', async () => {
        serveGateway()
        const calls = serveSchematic(3, () => HttpResponse.json(schematicOfVia1()))
        const {user} = await open('/infraestructura/vias', loginAs('config.lector'), 'Vías', 3)

        await user.click(screen.getByRole('button', {name: 'Esquema VIA 1'}))
        const dialog = await screen.findByRole('dialog', {name: 'Esquema · VIA 1 (EP4)'})
        expect(calls.count).toBe(1)
        expect(dialog).toHaveTextContent(
            '2 perfiles · 1 ménsula · 2 seccionadores · 1 aislador · Estaciones: ATOCHA (Madrid Puerta de Atocha), CHAMARTIN')
        const drawing = within(dialog).getByRole('img', {name: 'Esquema de la vía VIA 1'})
        const poles = [...drawing.querySelectorAll('[data-kind="pole"]')]
        expect(poles.map((pole) => pole.dataset.id)).toEqual(['1', '2'])
        // En planta, los postes debajo de la vía: el maestro no dice a qué lado está cada uno, y el desnivel negativo del primero
        // (un soporte de túnel) no es un lado.
        expect(poles.map((pole) => pole.dataset.side)).toEqual(['bottom', 'bottom'])
        // El bloque de cada poste, una fila por dato; el vano hasta el siguiente; el rótulo del aislador, una línea por dato;
        // el nombre de la estación sobre su tramo.
        for (const text of ['P-001', '0+010', 'HEB', 'OK', 'PT1', 'S1', '(55)', 'P-002', '0+020', 'SEC-40 · maniobra VIA 3', 'SEC-41',
            'AIS-50', 'conexión de vías', '↔ VIA 2 · ATOCHA', 'W31 1:9', 'ATOCHA · Madrid Puerta de Atocha']) {
            expect(within(drawing).getByText(text)).toBeInTheDocument()
        }
        expect(drawing.querySelector('[data-kind="arm"] title')).toHaveTextContent(
            'Ménsula PT1 · descentramiento -30 cm · altura hilo 5.300 m · altura del sistema 1.400 m · brazo SA1 1200 mm')
        // La estación que se sitúa lleva su banda; la otra solo sale en el resumen.
        expect([...drawing.querySelectorAll('[data-kind="station"] title')].map((title) => title.textContent)).toEqual([
            'Estación ATOCHA · Madrid Puerta de Atocha · KP 15.000 a 20.000'])
        // Los dos del poste, cada uno con su detalle, uno tras otro hacia fuera y en el orden del servicio.
        const marks = [...drawing.querySelectorAll('[data-kind="pole"][data-id="2"] [data-kind="disconnector"]')]
        expect(marks.map((mark) => mark.dataset.id)).toEqual(['40', '41'])
        expect(marks.map((mark) => mark.querySelector('title').textContent)).toEqual([
            'Seccionador SEC-40 · en carga · función FEED · estación ATOCHA · maniobra la vía VIA 3 · en paralelo con VIA 2',
            'Seccionador SEC-41 · sin carga · función Disc · estación ATOCHA',
        ])
        const heights = marks.map((mark) => Number(mark.querySelector('line').getAttribute('y1')))
        expect(heights[1] - heights[0]).toBe(DISCONNECTOR_STEP)
        expect(within(dialog).getByText(/En planta, como el layout/)).toBeInTheDocument()

        // La escala: a su tamaño real, más grande, ajustado al ancho de la ventana y de vuelta.
        const svg = () => within(dialog).getByRole('img', {name: 'Esquema de la vía VIA 1'})
        const real = Number(svg().getAttribute('data-width'))
        expect(svg().getAttribute('width')).toBe(String(real))
        expect(within(dialog).getByRole('button', {name: 'Tamaño real'})).toBeDisabled()
        await user.click(within(dialog).getByRole('button', {name: 'Acercar'}))
        expect(svg().getAttribute('width')).toBe(String(Math.round(real * 1.25)))
        expect(within(dialog).getByText('125 %')).toBeInTheDocument()
        await user.click(within(dialog).getByRole('button', {name: 'Ajustar al ancho'}))
        expect(svg().getAttribute('width')).toBe('100%')
        expect(svg().getAttribute('viewBox')).toBe(`0 0 ${real} ${svg().getAttribute('viewBox').split(' ')[3]}`)
        await user.click(within(dialog).getByRole('button', {name: 'Tamaño real'}))
        expect(svg().getAttribute('width')).toBe(String(real))
        const zoomOut = within(dialog).getByRole('button', {name: 'Alejar'})
        await user.click(zoomOut)
        await user.click(zoomOut)
        expect(within(dialog).getByText('50 %')).toBeInTheDocument()
        expect(zoomOut).toBeDisabled()

        // La X de la ventana también se llama «Cerrar»; el del pie es el segundo.
        await user.click(within(dialog).getAllByRole('button', {name: 'Cerrar'}).at(-1))
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    })

    it('en una pantalla estrecha la ventana ocupa la pantalla entera', async () => {
        const matchMedia = window.matchMedia
        window.matchMedia = (query) => ({...matchMedia(query), matches: query === '(max-width: 48em)'})
        try {
            serveGateway()
            serveSchematic(3, () => HttpResponse.json(schematicOfVia1()))
            const {user} = await open('/infraestructura/vias', loginAs('config.lector'), 'Vías', 3)

            await user.click(screen.getByRole('button', {name: 'Esquema VIA 1'}))
            const dialog = await screen.findByRole('dialog', {name: 'Esquema · VIA 1 (EP4)'})
            await waitFor(() => expect(dialog).toHaveAttribute('data-full-screen', 'true'))
            expect(within(dialog).getByRole('toolbar', {name: 'Escala del esquema'})).toBeInTheDocument()
        } finally {
            window.matchMedia = matchMedia
        }
    })

    it('lo que manda el servicio se pinta como texto, nunca como HTML', async () => {
        serveGateway()
        serveSchematic(3, () => HttpResponse.json({
            trackId: 3, trackName: 'VIA "1" & <b>', enabled: true, stations: [],
            // Como lo manda un servicio anterior, solo con disconnector: se dibuja igual.
            profiles: [{id: 9, code: '<script>P</script>', kp: '1.000', sectionings: ['<b>'], cantilevers: [],
                disconnector: {id: 1, name: '"SEC" & co', track: '<i>'}}],
            sectionInsulators: [],
            stationZones: [{name: '<u>', fullName: '<script>x</script>', fromKp: '1.000', toKp: '1.000'}],
        }))
        const {user} = await open('/infraestructura/vias', loginAs('config.lector'), 'Vías', 3)

        await user.click(screen.getByRole('button', {name: 'Esquema VIA 1'}))
        const dialog = await screen.findByRole('dialog', {name: 'Esquema · VIA "1" & <b>'})
        const drawing = within(dialog).getByRole('img', {name: 'Esquema de la vía VIA "1" & <b>'})
        expect(within(drawing).getByText('<script>P</script>')).toBeInTheDocument()
        expect(within(drawing).getByText('"SEC" & co · maniobra <i>')).toBeInTheDocument()
        expect(within(drawing).getByText('<u> · <script>x</script>')).toBeInTheDocument()
        expect(drawing.querySelector('script')).toBeNull()
        expect(drawing.querySelector('b')).toBeNull()
        expect(drawing.querySelector('i')).toBeNull()
        expect(drawing.querySelector('u')).toBeNull()
    })

    it('si el esquema falla se avisa con su referencia y no se abre ninguna ventana', async () => {
        serveGateway()
        serveSchematic(4, () => problem(404, {title: 'Recurso no encontrado', status: 404, code: 'NOT-001', traceId: 't-9'}))
        const {user} = await open('/infraestructura/vias', loginAs('config.lector'), 'Vías', 3)

        await user.click(screen.getByRole('button', {name: 'Esquema VIA 2'}))

        expect(await screen.findByText('Referencia: t-9')).toBeInTheDocument()
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    it('una vía sin perfiles lo dice en vez de dibujar', async () => {
        serveGateway()
        serveSchematic(4, () => HttpResponse.json({trackId: 4, trackName: 'VIA 2', enabled: false, executionPackageName: 'EP4',
            stations: null, profiles: null, sectionInsulators: null, stationZones: null}))
        const {user} = await open('/infraestructura/vias', loginAs('config.lector'), 'Vías', 3)

        await user.click(screen.getByRole('button', {name: 'Esquema VIA 2'}))
        const dialog = await screen.findByRole('dialog', {name: 'Esquema · VIA 2 (EP4)'})
        expect(within(dialog).getByText('Esta vía no tiene perfiles: no hay nada que dibujar.')).toBeInTheDocument()
        expect(within(dialog).queryByRole('img', {name: 'Esquema de la vía VIA 2'})).not.toBeInTheDocument()
        expect(within(dialog).queryByRole('button', {name: 'Acercar'})).not.toBeInTheDocument()
        expect(dialog).toHaveTextContent('0 perfiles · 0 ménsulas · 0 seccionadores · 0 aisladores · sin estaciones · vía inactiva')
    })

    it('el reparto en planta: cada poste a su lado, el paso de siempre si caben sus rótulos y cada cosa entre sus vecinos por KP', () => {
        const schematic = normalizeSchematic(schematicOfVia1())
        const {profiles} = schematic
        // El maestro no dice el lado de un poste y todos van abajo; el reparto sabe ponerlos a los dos lados, y aquí se prueba
        // con uno arriba.
        expect(profiles.map(sideOf)).toEqual(['bottom', 'bottom'])
        const twoSides = {sideOf: (profile) => (['P-001', 'B'].includes(profile.code) ? 'top' : 'bottom')}
        const layout = schematicLayout(schematic, twoSides)
        const {xs, trackY} = layout

        expect(xs[0]).toBeGreaterThanOrEqual(MARGIN)
        expect(xs[1] - xs[0]).toBeGreaterThanOrEqual(STEP)
        expect(insulatorX(profiles, '15.000', xs)).toBeCloseTo((xs[0] + xs[1]) / 2)
        expect(insulatorX(profiles, '12.500', xs)).toBeCloseTo(xs[0] + (xs[1] - xs[0]) * 0.25)
        expect(insulatorX(profiles, '99.000', xs)).toBeCloseTo(xs[1] + STEP / 2)
        expect(insulatorX(profiles, '1.000', xs)).toBeCloseTo(Math.max(12, xs[0] - STEP / 2))
        expect(insulatorX(profiles, null, xs)).toBeCloseTo(xs[1] + STEP / 2)
        expect(insulatorX(profiles, 'diez', xs)).toBeCloseTo(xs[1] + STEP / 2)

        // Arriba o abajo de la vía, con el código junto a ella.
        const [top, bottom] = layout.poles
        expect(top.poleY).toBeLessThan(trackY)
        expect(bottom.poleY).toBeGreaterThan(trackY)
        const rowY = (pole, key) => pole.rows.find((row) => row.key === key).y
        expect(rowY(top, 'code')).toBeGreaterThan(rowY(top, 'kp'))
        expect(rowY(top, 'code')).toBeLessThan(top.poleY)
        expect(rowY(bottom, 'code')).toBeLessThan(rowY(bottom, 'disconnector'))
        expect(rowY(bottom, 'code')).toBeGreaterThan(bottom.poleY)
        // Los rótulos de los aisladores van del lado con menos postes (con empate, arriba) y los vanos, del otro.
        expect([layout.labelSide, layout.spanSide]).toEqual(['top', 'bottom'])
        expect(layout.insulators[0].lines[0].y).toBeLessThan(trackY)
        expect(layout.spans).toEqual([{text: '(55)', x: (xs[0] + xs[1]) / 2, y: expect.any(Number)}])
        expect(layout.spans[0].y).toBeGreaterThan(trackY)

        // La ménsula acaba en el hilo, apartado del eje lo que dice su descentramiento: en cm, 3 por px y hasta 12, hacia el
        // poste el negativo.
        expect([staggerOffset({stagger: '-30'}), staggerOffset({stagger: '24'}), staggerOffset({stagger: '100'}), staggerOffset({}),
            staggerOffset({stagger: 'x'})]).toEqual([10, -8, -12, 0, 0])
        expect(top.arms[0].wireY).toBe(trackY - 10)
        const bottomOnly = schematicLayout(schematic)
        expect(bottomOnly.poles[0].arms[0].wireY).toBe(bottomOnly.trackY + 10)
        // El hilo, por la primera ménsula de cada poste que la tiene; la segunda, de poste a poste si los dos la llevan.
        const zigzag = schematicLayout(normalizeSchematic({profiles: [
            {id: 1, kp: '1', cantilevers: [{id: 1, stagger: '-24'}, {id: 2, stagger: '24'}]},
            {id: 2, kp: '2', cantilevers: [{id: 3, stagger: '24'}, {id: 4, stagger: '-24'}]},
            {id: 3, kp: '3', cantilevers: []},
            {id: 4, kp: '4', cantilevers: [{id: 5, stagger: '-24'}]},
        ], sectionInsulators: []}))
        expect(zigzag.wires.map((wire) => [wire.main, wire.points.map(([, y]) => y - zigzag.trackY)])).toEqual([
            [true, [8, -8, 8]], [false, [-8, 8]]])

        // Dos postes con rótulos cortos: el paso de siempre y el margen de siempre.
        const plain = normalizeSchematic({profiles: [{id: 1, code: 'A', kp: '1'}, {id: 2, code: 'B', kp: '2'}], sectionInsulators: []})
        expect(schematicLayout(plain).xs).toEqual([MARGIN, MARGIN + STEP])
        // Del mismo lado, sus bloques no se pisan: el hueco es lo que piden los dos, fila a fila. A los dos lados de la
        // vía no se estorban, pero el siguiente del mismo lado se aparta del anterior de su lado.
        const long = 'HEB-320PL (CP) PROVISIONAL DEFINITIVO 2026'
        const sameSide = normalizeSchematic({profiles: [{id: 1, code: 'A', kp: '1', poleType: long}, {id: 2, code: 'B', kp: '2', poleType: long}],
            sectionInsulators: []})
        const sameXs = schematicLayout(sameSide).xs
        expect(sameXs[1] - sameXs[0]).toBeCloseTo(textWidth(long, 10) + GAP)
        const facing = normalizeSchematic({profiles: [
            {id: 1, code: 'A', kp: '1', poleType: long},
            {id: 2, code: 'B', kp: '2', poleType: long},
            {id: 3, code: 'C', kp: '3', poleType: long},
        ], sectionInsulators: []})
        const facingXs = schematicLayout(facing, twoSides).xs
        expect(facingXs[1] - facingXs[0]).toBe(STEP)
        expect(facingXs[2] - facingXs[0]).toBeCloseTo(textWidth(long, 10) + GAP)

        // Los seccionadores de un poste, uno tras otro hacia fuera, y sus filas al final del bloque; sin la lista, el de un
        // servicio anterior.
        expect(bottom.disconnectors.map((placed) => placed.y - bottom.poleY)).toEqual([
            POLE_HALF + 4 + DISCONNECTOR_STEP / 2, POLE_HALF + 4 + DISCONNECTOR_STEP * 1.5])
        expect(bottom.rows.filter((row) => row.key === 'disconnector').map((row) => row.text)).toEqual(['SEC-40 · maniobra VIA 3', 'SEC-41'])
        expect(profiles[0].disconnectors).toEqual([])
        const older = normalizeSchematic({profiles: [{id: 1, disconnector: {id: 7}}, {id: 2, disconnector: null}], sectionInsulators: []})
        expect(older.profiles.map((profile) => profile.disconnectors.map((disconnector) => disconnector.id))).toEqual([[7], []])
        expect(schematicSummary(older)).toBe('2 perfiles · 0 ménsulas · 1 seccionador · 0 aisladores · sin estaciones')

        // Cada estación, en su tramo entre sus vecinos por KP; la de un solo KP, con un ancho mínimo; la que no se sitúa, sin
        // banda. Dos que se pisan van en dos filas, y la vía baja una fila.
        expect(layout.stations.map((station) => [station.zone.name, station.lane])).toEqual([['ATOCHA', 0]])
        expect(layout.stations[0].x1).toBeCloseTo((xs[0] + xs[1]) / 2)
        expect(layout.stations[0].x2).toBeCloseTo(xs[1])
        expect(layout.stations[0].labelY).toBe(TOP + 10)
        const lanes = schematicLayout(normalizeSchematic({...schematicOfVia1(), stationZones: [
            {name: 'A', fromKp: '11.000', toKp: '19.000'}, {name: 'B', fromKp: '15.000', toKp: '15.000'},
            {name: 'C', fromKp: '30.000', toKp: '30.000'}, {name: 'D'}]}), twoSides)
        expect(lanes.stations.map((station) => [station.zone.name, station.lane])).toEqual([['A', 0], ['B', 1], ['C', 0]])
        expect(lanes.stations[1].x2 - lanes.stations[1].x1).toBe(2 * ZONE_HALF)
        expect(lanes.trackY - layout.trackY).toBe(LANE)

        // Dos tramos con la kilometración reiniciada: lo de un KP cae en el primer tramo que lo contiene.
        const restart = {id: 3, code: 'P-003', kp: '5.000', sectionings: [], cantilevers: [], disconnectors: []}
        const twoSections = [...profiles, restart]
        const threeXs = [MARGIN, MARGIN + STEP, MARGIN + 2 * STEP]
        expect(insulatorX(twoSections, '15.000', threeXs)).toBeCloseTo(MARGIN + STEP * 0.5)
        expect(insulatorX(twoSections, '8.000', threeXs)).toBeCloseTo(MARGIN + STEP + STEP * (20 - 8) / (20 - 5))

        // El KP como en el layout, y los rótulos de una fila en el orden de sus marcas, sin pisarse.
        expect([kpLabel('153948.600'), kpLabel('83114'), kpLabel(null), kpLabel('-77.960')]).toEqual(['153+948.6', '83+114', '?', '-0+077.96'])
        const centers = spreadLabels([{x: 100, width: 80}, {x: 102, width: 80}, {x: 400, width: 40}], 0, 1000)
        expect(centers[1] - centers[0]).toBeCloseTo(80)
        expect((centers[0] + centers[1]) / 2).toBeCloseTo(101)
        expect(centers[2]).toBeCloseTo(400)
        expect(spreadLabels([{x: 5, width: 80}], 0, 1000)).toEqual([40])
    })

    it('ningún texto pisa a otro ni a un poste o un seccionador, ni en una vía apretada con sus estaciones', () => {
        const arms = (...types) => types.map((type, index) => ({id: index + 1, type, stagger: index % 2 ? '30' : '-30'}))
        const insulator = (id, name, kp, extra = {}) => ({id, name, kp, installationType: 'TRACK_CONNECTION', track: 'TRACK 2',
            connectedTrack: 'TRACK 4', station: 'ASK', switches: [{id: id * 10, code: 'W12', turnoutDenominator: 12},
                {id: id * 10 + 1, code: 'W10', turnoutDenominator: 12}], ...extra})
        const schematic = normalizeSchematic({
            trackId: 9, trackName: 'TRACK 2', stations: ['ASK'],
            stationZones: [
                {name: 'ASK', fullName: 'Ashkelon Station', fromKp: '153974.600', toKp: '154080.900'},
                {name: 'ASK-D', fullName: 'Ashkelon Depot', fromKp: '154080.000', toKp: '154080.000'},
                {name: 'PSGL', fullName: 'Rosh Ha-ayin Ma\'arav', fromKp: '153900.000', toKp: '153900.000'},
            ],
            profiles: [
                {id: 1, code: '153-2.21', kp: '153948.600', span: '26.000', poleType: 'HEB-260', profileStatus: 'DEFINITIVE',
                    sectionings: ['P50(CS)'], cantilevers: arms('EMT-2P', 'EMT-1P')},
                {id: 2, code: '153-2.22', kp: '153974.600', span: '29.600', poleType: 'HEB-260', profileStatus: 'DEFINITIVE',
                    sectionings: ['S/A'], cantilevers: arms('EMT-1P', 'EMT-TP'),
                    disconnectors: [{id: 21, name: 'RHT-01', station: 'PSGL', track: 'TRACK 1 EASTERN LINE'},
                        {id: 22, name: 'RHT-02', station: 'PSGL'}]},
                {id: 3, code: '154-2.01', kp: '154004.200', span: '45.000', poleType: '2HEB-260', profileStatus: 'PROVISIONAL',
                    sectionings: ['P40(CS)', 'S/A'], railPoleDistance: '-2500', cantilevers: arms('C12R_L 2PR1-D(XX.Xm)', 'EMT-TP', 'EMT-2P'),
                    disconnectors: [{id: 23, name: 'RHT-03'}]},
                {id: 4, code: '154-2.02', kp: '154049.200', span: '31.700', poleType: 'HEB-260', profileStatus: 'DEFINITIVE',
                    sectionings: ['P40(CS)', 'S/A'], cantilevers: arms('EMT-1P', 'EMT-2P', 'EMT-TP')},
                {id: 5, code: '154-2.03', kp: '154080.900', span: '25.800', poleType: 'HEB-260', profileStatus: 'DEFINITIVE',
                    sectionings: ['MP'], railPoleDistance: '-2500', cantilevers: arms('EMT-1P')},
                {id: 6, code: '154-2.04', kp: '154106.700', poleType: 'HEB-260', profileStatus: 'DEFINITIVE', cantilevers: arms('EMT-1P')},
            ],
            sectionInsulators: [
                insulator(31, 'SI W22-W20', '153974.600'),
                insulator(32, 'SI W12-W10', '154078.000'),
                insulator(33, 'SI W14-W16', '154080.000'),
                insulator(34, 'SI W16-W18', '154080.900'),
                insulator(35, 'SI W1-W3', '153900.000', {track: 'TRACK 2', connectedTrack: null, installationType: 'IN_TRACK'}),
                insulator(36, 'SI SIN KP', null),
            ],
        })
        const {container} = render(<SchematicSvg schematic={schematic}/>)
        const svg = container.querySelector('svg')
        const width = Number(svg.getAttribute('width'))
        const height = Number(svg.getAttribute('height'))

        const boxes = [...svg.querySelectorAll('text')].map((text) => {
            const font = Number(text.getAttribute('font-size'))
            const length = [...text.textContent].length * font * CHAR_EM
            const x = Number(text.getAttribute('x'))
            const anchor = text.getAttribute('text-anchor') ?? 'start'
            const left = anchor === 'middle' ? x - length / 2 : anchor === 'end' ? x - length : x
            const y = Number(text.getAttribute('y'))
            return {what: `«${text.textContent}»`, left, right: left + length, top: y - 0.75 * font, bottom: y + 0.2 * font}
        })
        const layout = schematicLayout(schematic)
        const glyphs = layout.poles.flatMap((pole) => [
            {what: `el poste ${pole.profile.code}`, left: pole.x - POLE_HALF, right: pole.x + POLE_HALF, top: pole.poleY - POLE_HALF,
                bottom: pole.poleY + POLE_HALF},
            ...pole.disconnectors.map((placed) => ({what: `el seccionador ${placed.disconnector.name}`, left: pole.x - DISCONNECTOR_HALF,
                right: pole.x + DISCONNECTOR_HALF, top: placed.y - 7, bottom: placed.y + 3})),
        ]).concat(layout.insulators.filter((placed) => placed.branch).map((placed) => {
            const xs = placed.branch.strokes.flatMap((stroke) => [stroke.x1, stroke.x2])
            const ys = placed.branch.strokes.flatMap((stroke) => [stroke.y1, stroke.y2])
            return {what: `el aislador ${placed.mark.name}`, left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys),
                bottom: Math.max(...ys)}
        }))
        const touches = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5
        const overlaps = []
        boxes.forEach((a, i) => {
            boxes.slice(i + 1).filter((b) => touches(a, b)).forEach((b) => overlaps.push(`${a.what} pisa ${b.what}`))
            glyphs.filter((b) => touches(a, b)).forEach((b) => overlaps.push(`${a.what} pisa ${b.what}`))
        })
        expect(overlaps).toEqual([])
        for (const box of boxes) {
            expect(box.left).toBeGreaterThanOrEqual(0)
            expect(box.right).toBeLessThanOrEqual(width)
            expect(box.top).toBeGreaterThanOrEqual(0)
            expect(box.bottom).toBeLessThanOrEqual(height)
        }

        // Cada aislador con su doble barra en su KP, su línea de llamada y su rótulo, en el orden de sus marcas y dentro de su vano.
        const marks = [...svg.querySelectorAll('[data-kind="insulator"]')]
        expect(marks).toHaveLength(6)
        expect(svg.querySelectorAll('[data-kind="leader"]')).toHaveLength(6)
        const placed = marks.map((mark) => ({
            x: Number(mark.querySelector('[data-kind="leader"]').getAttribute('x1')),
            label: Number(mark.querySelector('text').getAttribute('x')),
        })).sort((a, b) => a.x - b.x)
        expect(placed.map((mark) => mark.label)).toEqual([...placed.map((mark) => mark.label)].sort((a, b) => a - b))
        const {xs} = layout
        const w1012 = layout.insulators.find((insulator) => insulator.mark.name === 'SI W12-W10')
        const half = Math.max(...w1012.lines.map((line) => textWidth(line.text, 10))) / 2
        expect(w1012.labelX - half).toBeGreaterThan(xs[3])
        expect(w1012.labelX + half).toBeLessThan(xs[4])
        // Las filas del bloque, alineadas de un poste a otro; el vano, una vez.
        const codeRows = [...svg.querySelectorAll('[data-kind="pole"] [data-row="code"]')]
        expect(codeRows).toHaveLength(6)
        expect(new Set(codeRows.map((text) => text.getAttribute('y'))).size).toBe(1)
        expect(within(svg).getAllByText('(26)')).toHaveLength(1)
        // Las tres estaciones, cada una con su banda y su nombre.
        expect(svg.querySelectorAll('[data-kind="station"]')).toHaveLength(3)
    })

    it('con la kilometración reiniciada cada aislador va a su vano, y el de conexión de vías, en su rama hacia la otra', () => {
        // Como la TRACK 1 del EP11: del 17+967 salta al -0+077.96, y ese salto «contiene» todos los KP de 0 a 17967.
        const profile = (id, code, kp) => ({id, code, kp, sectionings: [], cantilevers: [], disconnectors: []})
        const connection = (id, name, own, other) => ({id, name, kp: '7072', installationType: 'TRACK_CONNECTION', track: 'TRACK 2',
            connectedTrack: 'TRACK 1', station: 'MOM', switches: [{id: id * 10, code: own.code, kp: own.kp, track: 'TRACK 1'},
                {id: id * 10 + 1, code: other.code, kp: other.kp, track: 'TRACK 2'}]})
        const schematic = normalizeSchematic({
            trackId: 1, trackName: 'TRACK 1',
            profiles: [profile(1, '17-1.21', '17912'), profile(2, '17-1.22', '17967'), profile(3, '0-1.01', '-77.96'),
                profile(4, '0-1.02', '48.26'), profile(5, '0-1.50', '7000'), profile(6, '0-1.51', '7050'), profile(7, '0-1.52', '7100'),
                profile(8, '0-1.53', '7200')],
            // Una diagonal doble: las dos ramas se cruzan en el 7072.
            sectionInsulators: [connection(31, 'SI W4-W3', {code: 'W3', kp: '7024'}, {code: 'W4', kp: '7120'}),
                connection(32, 'SI W1-W2', {code: 'W2', kp: '7120'}, {code: 'W1', kp: '7024'}),
                {id: 33, name: 'SI EN VIA', kp: '7180', installationType: 'IN_TRACK', track: 'TRACK 1', switches: []}],
            stationZones: [{name: 'MOM', fullName: "Modi'n Merkaz", fromKp: '7000', toKp: '7200'}],
        })
        const layout = schematicLayout(schematic)
        const {xs, trackY} = layout
        const [w43, w12, inTrack] = layout.insulators

        // Al vano del 7050 al 7100, no al salto entre el 17-1.22 y el 0-1.01; y la estación, del 7000 al 7200.
        expect(insulatorX(schematic.profiles, '7072', xs)).toBeCloseTo(xs[5] + (xs[6] - xs[5]) * 22 / 50)
        expect(inTrack.x).toBeCloseTo(xs[6] + (xs[7] - xs[6]) * 80 / 100)
        expect(layout.stations[0].x1).toBeCloseTo(xs[4])
        expect(layout.stations[0].x2).toBeCloseTo(xs[7])

        // Cada rama sale de la vía en su aguja de esta vía y sube hacia la otra; las dos se cruzan.
        const x = (kp) => insulatorX(schematic.profiles, kp, xs)
        expect(w43.branch).toMatchObject({x1: x('7024'), y1: trackY, x2: x('7120'), y2: trackY - BRANCH_RISE})
        expect(w12.branch).toMatchObject({x1: x('7120'), y1: trackY, x2: x('7024'), y2: trackY - BRANCH_RISE})
        expect(inTrack.branch).toBeNull()
        // Los dos aisladores no caen uno encima del otro en el cruce, y el rótulo empieza por encima de las ramas.
        const center = (placed) => ({x: (placed.branch.strokes[0].x1 + placed.branch.strokes[1].x2) / 2,
            y: (placed.branch.strokes[0].y1 + placed.branch.strokes[1].y2) / 2})
        const [a, b] = [center(w43), center(w12)]
        expect(Math.abs(a.x - b.x) >= 2 * BRANCH_MARK || Math.abs(a.y - b.y) >= 2 * BRANCH_MARK).toBe(true)
        for (const placed of layout.insulators) {
            expect(placed.leader.y2).toBeLessThan(trackY - BRANCH_RISE)
        }

        const {container} = render(<SchematicSvg schematic={schematic}/>)
        const svg = container.querySelector('svg')
        const branches = [...svg.querySelectorAll('[data-kind="insulator"][data-shape="branch"]')]
        expect(branches).toHaveLength(2)
        for (const branch of branches) {
            expect(branch.querySelectorAll('[data-kind="branch"]')).toHaveLength(1)
            expect(branch.querySelectorAll('[data-kind="branch-mark"]')).toHaveLength(2)
            expect(branch.querySelectorAll('rect')).toHaveLength(0)
        }
        expect(svg.querySelector('[data-kind="insulator"][data-shape="in-track"]').querySelectorAll('rect')).toHaveLength(3)
    })

    it('lo que no es de la kilometración de la vía no se dibuja donde caería: va en su aguja o, más tenue, detrás', () => {
        const profile = (id, code, kp) => ({id, code, kp, sectionings: [], cantilevers: [], disconnectors: []})
        // Un salto de más de JUMP_SPAN no es un vano: no contiene nada; y lo de cerca de los extremos es de la vía.
        const jump = [profile(1, 'A', '17912'), profile(2, 'B', '17967'), profile(3, 'C', '-77.96'), profile(4, 'D', '48.26')]
        expect(insulatorSlot(jump, '5000')).toEqual({outside: true})
        expect(insulatorSlot(jump, '17500')).toEqual({before: true})
        expect(insulatorSlot(jump, '400')).toEqual({after: true})
        expect(insulatorSlot(jump, '17000')).toEqual({outside: true})

        // Una vía de estación con su kilometración propia (como la TRACK 1 MOM, del 0 al 730), y tres aisladores: uno con el KP
        // y la aguja de la vía principal, que no dicen dónde está; uno con el KP de la principal y su aguja aquí; y dos en vía
        // antes del primer poste.
        const switchOf = (id, code, kp, track) => ({id, code, kp, track})
        const schematic = normalizeSchematic({
            trackId: 9, trackName: 'TRACK 1 MOM',
            profiles: [profile(1, '0-1M.01', '20'), profile(2, '0-1M.02', '60'), profile(3, '0-1M.03', '100')],
            sectionInsulators: [
                {id: 1, name: 'SI W5-W6', kp: '7174', installationType: 'TRACK_CONNECTION', track: 'TRACK 1', connectedTrack: 'TRACK 1 MOM',
                    station: 'MOM', switches: [switchOf(10, 'W5', '7127', 'TRACK 1'), switchOf(11, 'W6', '7221', 'TRACK 1 MOM')]},
                {id: 2, name: 'SI W10-W12', kp: '3155', installationType: 'TRACK_CONNECTION', track: 'TRACK 2', connectedTrack: 'TRACK 1 MOM',
                    station: 'MOM', switches: [switchOf(20, 'W10', '3155', 'TRACK 2'), switchOf(21, 'W12', '40', 'TRACK 1 MOM')]},
                {id: 3, name: 'SI ANTES 1', kp: '5', installationType: 'IN_TRACK', track: 'TRACK 1 MOM', switches: []},
                {id: 4, name: 'SI ANTES 2', kp: '12', installationType: 'IN_TRACK', track: 'TRACK 1 MOM', switches: []},
            ],
        })
        expect(insulatorPlace(schematic.sectionInsulators[0], 'TRACK 1 MOM', schematic.profiles).slot).toEqual({outside: true})
        expect(insulatorPlace(schematic.sectionInsulators[1], 'TRACK 1 MOM', schematic.profiles))
            .toMatchObject({kp: '40', onTrack: false, slot: {index: 0, fraction: 0.5}})
        const layout = schematicLayout(schematic)
        const {xs} = layout
        const [w56, w1012, before1, before2] = layout.insulators

        // Fuera de la vía: detrás del último poste, y su rótulo lo dice.
        expect(w56.outside).toBe(true)
        expect(w56.x).toBeGreaterThan(xs[2])
        expect(w56.lines.at(-1).text).toBe('Fuera de esta vía · KP 7174')
        // En su aguja de esta vía, en el 40: la rama sube desde ella.
        expect(w1012.outside).toBe(false)
        expect(w1012.branch.x1).toBeCloseTo((xs[0] + xs[1]) / 2)
        expect(w1012.branch.x2 - w1012.branch.x1).toBeCloseTo(BRANCH_RUN)
        // Los dos de antes del primer poste, cada uno en su sitio, el más lejano más a la izquierda, y sin pisarse.
        expect(before1.x).toBeLessThan(before2.x)
        expect(before2.x).toBeLessThan(xs[0])
        const half = (placed) => Math.max(...placed.lines.map((line) => textWidth(line.text, 10))) / 2
        expect(before1.labelX + half(before1)).toBeLessThanOrEqual(before2.labelX - half(before2) + 0.01)

        const {container} = render(<SchematicSvg schematic={schematic}/>)
        const svg = container.querySelector('svg')
        expect(svg.querySelectorAll('[data-kind="insulator"]')).toHaveLength(4)
        const outside = svg.querySelector('[data-kind="insulator"][data-placement="outside"]')
        expect(outside.getAttribute('data-id')).toBe('1')
        expect(outside.querySelector('[data-kind="branch"]').getAttribute('stroke-dasharray')).toBe('4 3')
        expect(within(outside).getByText('Fuera de esta vía · KP 7174')).toBeInTheDocument()
    })

    it('cada poste dice la altura del hilo y el descentramiento de cada ménsula', () => {
        const pole = (cantilevers) => ({cantilevers})
        expect(heightsLabel(pole([{cwHeight: '5.300', stagger: '20'}, {cwHeight: '5.250', stagger: '-20.0'}]))).toBe('Alt. 5.3 / 5.25 m')
        expect(staggersLabel(pole([{cwHeight: '5.300', stagger: '20'}, {cwHeight: '5.250', stagger: '-20.0'}]))).toBe('Desc. +20 / -20 cm')
        expect(staggersLabel(pole([{stagger: '0'}, {stagger: null}]))).toBe('Desc. 0 / ? cm')
        expect(heightsLabel(pole([{type: 'EMT-1'}]))).toBeNull()
        expect(staggersLabel(pole([]))).toBeNull()

        const schematic = normalizeSchematic({trackId: 1, trackName: 'VIA 1', profiles: [
            {id: 1, code: 'P-001', kp: '10', cantilevers: [{id: 1, type: 'EMT-1', cwHeight: '5.300', stagger: '-25'}]},
            {id: 2, code: 'P-002', kp: '60', cantilevers: [{id: 2, type: 'EMT-2', cwHeight: '5.300', stagger: '25'},
                {id: 3, type: 'EMT-T', cwHeight: '5.450', stagger: '-10'}]},
        ]})
        const {container} = render(<SchematicSvg schematic={schematic}/>)
        const svg = container.querySelector('svg')
        expect([...svg.querySelectorAll('[data-row="heights"]')].map((text) => text.textContent)).toEqual(['Alt. 5.3 m', 'Alt. 5.3 / 5.45 m'])
        expect([...svg.querySelectorAll('[data-row="staggers"]')].map((text) => text.textContent)).toEqual(['Desc. -25 cm', 'Desc. +25 / -10 cm'])
    })
})
