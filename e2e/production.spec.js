import {expect, test} from '@playwright/test'
import process from 'node:process'
import {apiAs, catalogueEntry, createRealmUser, deleteRealmUsers} from './api.js'
import {signIn} from './keycloak.js'

/**
 * El recorrido de producción (mto-production) contra la plataforma real, con datos de usar y tirar:
 *
 * - una vía con tres perfiles, anclada en sus dos extremos, llega a mto-production por evento, como el equipo
 *   de construcción que se da de alta en mto-resources;
 * - sus cantones se proponen desde los anclajes y el propuesto se da de alta en pantalla;
 * - un parte diario del equipo se crea en pantalla, con avance sobre dos perfiles, un tramo entre dos KP sobre el cantón y
 *   una línea de material; se envía y se aprueba;
 * - el material sale del almacén al enviarlo (mto-stock lo dice), y el panel y la tira de la vía enseñan el
 *   avance, también en el backoffice; y el mapa de producción de la vía se dibuja en las dos.
 *
 * Y una segunda vía del mismo paquete, de metro: dos soportes de catenaria rígida (su tipo de soporte, `OCR SUPPORT`) y
 * un tramo de carril conductor dado de alta en pantalla con su sistema. Un parte de noche del mismo equipo registra el
 * montaje de los soportes y de las barras, y el mapa dibuja en las dos aplicaciones los soportes colgados y la barra.
 * En esa vía van además un tramo de feeder y otro de retorno, y en una tercera, de dos postes, uno de catenaria
 * tranviaria: cada actividad de tendido ofrece solo los tramos de su sistema, y el mapa dibuja la tranviaria sin
 * sustentador ni péndolas.
 *
 * Y sobre esa vía de tranvía, el avance puesto a mano, sin parte: un poste tocado en su casilla, el resto de esa
 * actividad al 100 %, y las dos marcas en «Lo marcado», que se deshacen.
 *
 * Quien dirige un equipo tiene que tener un usuario que exista en Keycloak: la encargada lleva uno de usar y tirar,
 * dado de alta por mto-users y borrado al acabar. Nunca el de un usuario de desarrollo: el ámbito de mto-production
 * limita a la persona del token a los partes de sus equipos, y este usuario nuevo no entra nunca. Y el equipo nace
 * con su vehículo, de usar y tirar también.
 *
 * Un parte aprobado no se borra: queda, con el código de su pasada. Lo demás se quita, se desactiva o se retira al
 * acabar (el material y el almacén, que mto-stock no borra).
 */

const SUFFIX = Date.now().toString(36).toUpperCase().slice(-6)
const PROJECT_ROOT = '0195b000-0000-7000-8000-000000000001'
const BACKOFFICE_URL = process.env.E2E_BACKOFFICE_URL ?? 'http://localhost:8085'
/** La primera visita al backoffice entra por Keycloak y crea su sesión. */
const FIRST_VISIT = {timeout: 60_000}
/** Lo que llega por evento (el outbox, el broker y el inbox del consumidor). */
const BY_EVENT = {timeout: 60_000, intervals: [1_000, 2_000, 5_000]}

const PACKAGE_NAME = `E2E-PP-${SUFFIX}`
const STATION_NAME = `E2E-PS-${SUFFIX}`
const TRACK_NAME = `E2E-PT-${SUFFIX}`
const PROFILES = [
    {code: `E2E-A-${SUFFIX}`, kp: '0', anchored: true},
    {code: `E2E-B-${SUFFIX}`, kp: '500', anchored: false},
    {code: `E2E-C-${SUFFIX}`, kp: '1000', anchored: true},
]
/** La vía de catenaria rígida: dos soportes colgados del techo, sin poste ni ménsula. */
const RIGID_TRACK_NAME = `E2E-RT-${SUFFIX}`
const RIGID_SUPPORTS = [
    {code: `E2E-R1-${SUFFIX}`, kp: '0'},
    {code: `E2E-R2-${SUFFIX}`, kp: '400'},
]
const RIGID_RUN = 'PAC-01'
const FEEDER_RUN = 'FEED-01'
const RETURN_RUN = 'RET-01'
/** La vía de catenaria tranviaria: dos postes de siempre y solo el hilo de contacto. */
const TRAM_TRACK_NAME = `E2E-TT-${SUFFIX}`
const TRAM_POLES = [
    {code: `E2E-T1-${SUFFIX}`, kp: '0'},
    {code: `E2E-T2-${SUFFIX}`, kp: '300'},
]
const TRAM_RUN = 'TRAM-01'
const DEPARTMENT = {code: `E2E-D${SUFFIX}`, name: `Construcción e2e ${SUFFIX}`}
const TEAM = {code: `E2E-C${SUFFIX}`, name: `Montaje e2e ${SUFFIX}`}
const MATERIAL = {code: `E2E-PM-${SUFFIX}`, name: `Péndola e2e ${SUFFIX}`}
const WAREHOUSE = {code: `E2E-PW-${SUFFIX}`, name: `Acopio e2e ${SUFFIX}`}

/** Hoy, como se escribe en un campo de fecha. */
function todayTyped() {
    const date = new Date()
    const pad = (value) => String(value).padStart(2, '0')
    return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`
}

/** Por el menú y no con goto: recargar la página es volver a entrar por el SSO. */
async function openFromMenu(page, name, heading = name) {
    const menu = page.getByRole('navigation', {name: 'Menú principal'})
    const link = menu.getByRole('link', {name, exact: true})
    if (!(await link.isVisible())) {
        await menu.getByRole('button', {name: 'Producción'}).click()
    }
    await link.click()
    await expect(page.getByRole('heading', {name: heading, level: 2})).toBeVisible()
}

/** Un desplegable con sus opciones ya cargadas; la opción, por lo que contiene (una vía se nombra con su paquete). */
async function chooseOption(page, container, label, text) {
    await container.getByRole('combobox', {name: label, exact: true}).click()
    await page.getByRole('option', {name: text}).first().click()
}

/** Un desplegable que busca en el servidor: se escribe el código y se elige su opción. */
async function searchAndChoose(page, container, label, text) {
    const field = container.getByRole('combobox', {name: label, exact: true})
    await field.click()
    await field.fill(text)
    await page.getByRole('option', {name: text}).first().click()
}

const created = {people: [], units: [], profiles: [], rigidProfiles: [], tramProfiles: [], users: []}

test.beforeAll(async ({playwright}) => {
    const configuration = await apiAs(playwright, 'config.responsable')
    try {
        const [company] = await configuration.get('/api/configuration/business-entities')
        created.package = await configuration.post('/api/configuration/execution-packages', {
            name: PACKAGE_NAME, companyId: company.id, length: 1000, startDate: '2026-01-01', endDate: '2026-12-31',
            initialPackage: false, enabled: true, tracks: null, stations: null,
        })
        created.station = await configuration.post('/api/configuration/stations', {
            name: STATION_NAME, executionPackageId: created.package.id, tracks: null, disconnectors: null, sectionInsulators: null,
        })
        created.track = await configuration.post('/api/configuration/tracks', {
            name: TRACK_NAME, executionPackageId: created.package.id, stationIds: [created.station.id], enabled: true, profiles: null,
        })
        const status = await catalogueEntry(configuration, 'profile-statuses', 'E2E-OK', 'Estado de las pruebas e2e')
        // Un anclaje de sustentador e hilo de contacto con contrapesos: lo que delimita un cantón.
        const anchorage = await catalogueEntry(configuration, 'anchorages', 'CP+AnMC', 'Anclaje de catenaria compensado')
        for (const profile of PROFILES) {
            created.profiles.push(await configuration.post('/api/configuration/profiles', {
                profileId: profile.code, kp: profile.kp, trackId: created.track.id,
                profileStatus: {id: status.id, code: status.code},
                anchorages: profile.anchored ? [{id: anchorage.id, code: anchorage.code}] : [],
            }))
        }
        // La vía de metro: lo que hace rígido a un soporte es su tipo de soporte, que mto-production lee del evento.
        created.rigidTrack = await configuration.post('/api/configuration/tracks', {
            name: RIGID_TRACK_NAME, executionPackageId: created.package.id, stationIds: [created.station.id], enabled: true, profiles: null,
        })
        const rigidSupport = await catalogueEntry(configuration, 'support-types', 'OCR SUPPORT', 'Soporte de catenaria rígida')
        for (const support of RIGID_SUPPORTS) {
            created.rigidProfiles.push(await configuration.post('/api/configuration/profiles', {
                profileId: support.code, kp: support.kp, trackId: created.rigidTrack.id,
                profileStatus: {id: status.id, code: status.code},
                supportType: {id: rigidSupport.id, code: rigidSupport.code},
            }))
        }
        // La vía de tranvía: postes de siempre, sin anclajes (su tramo se da de alta a mano).
        created.tramTrack = await configuration.post('/api/configuration/tracks', {
            name: TRAM_TRACK_NAME, executionPackageId: created.package.id, stationIds: [created.station.id], enabled: true, profiles: null,
        })
        for (const pole of TRAM_POLES) {
            created.tramProfiles.push(await configuration.post('/api/configuration/profiles', {
                profileId: pole.code, kp: pole.kp, trackId: created.tramTrack.id,
                profileStatus: {id: status.id, code: status.code},
            }))
        }
    } finally {
        await configuration.dispose()
    }

    // El usuario de la encargada, antes que su ficha: mto-resources comprueba en Keycloak que existe.
    const users = await apiAs(playwright, 'usuarios.responsable')
    try {
        created.users.push(await createRealmUser(users, `e2e.prd.encargada.${SUFFIX}`, {firstName: 'Encargada', lastName: `E2E ${SUFFIX}`}))
    } finally {
        await users.dispose()
    }

    const resources = await apiAs(playwright, 'recursos.responsable')
    try {
        const person = async (firstName, category, username = null) => {
            const saved = await resources.post('/api/resources/people', {firstName, lastName: `E2E ${SUFFIX}`, category, employer: 'OWN',
                ...(username ? {username} : {})})
            created.people.push(saved)
            return saved
        }
        const leader = await person('Encargada', 'TEAM_LEADER', created.users[0].username)
        const linemen = [await person('Montador', 'WORKER'), await person('Montadora', 'WORKER')]
        // La plataforma recién levantada solo trae el departamento de mantenimiento: el de construcción, de usar y tirar.
        created.department = await resources.post('/api/resources/units', {
            ...DEPARTMENT, kind: 'DEPARTMENT', discipline: 'CONSTRUCTION', parentId: PROJECT_ROOT,
        })
        // El vehículo del equipo: un equipo nace con uno. vehicleIds es del mto-resources de ahora (uno anterior lo
        // ignora y se queda con defaultVehicleId).
        created.vehicleType = await resources.post('/api/resources/vehicle-types', {
            code: `E2E-PM${SUFFIX}`, name: `Modelo de producción ${SUFFIX}`, mobility: 'ROAD_RAIL', category: 'ROAD_RAIL_TRUCK',
            railGearType: 'RAIL_WHEEL_DRIVE', selfPropelled: true,
        })
        created.vehicle = await resources.post('/api/resources/vehicles', {
            code: `E2E-PV${SUFFIX}`, name: `Camión de producción ${SUFFIX}`, typeId: created.vehicleType.id, registrationPlate: `E2E-${SUFFIX}-P`,
        })
        created.team = await resources.post('/api/resources/units', {
            ...TEAM, kind: 'TEAM', discipline: 'CONSTRUCTION', parentId: created.department.id, headPersonId: leader.id,
            memberPersonIds: linemen.map((lineman) => lineman.id), executionPackageIds: [created.package.id],
            vehicleIds: [created.vehicle.id], defaultVehicleId: created.vehicle.id,
        })
        // Primero el equipo, que suelta a sus linemen; después, su departamento.
        created.units.push(created.team, created.department)
    } finally {
        await resources.dispose()
    }

    const stock = await apiAs(playwright, 'almacen.responsable')
    try {
        created.material = await stock.post('/api/stock/materials', {...MATERIAL, unitOfMeasure: 'ud', minimumStockLevel: 0})
        created.warehouse = await stock.post('/api/stock/warehouses', WAREHOUSE)
        await stock.post('/api/stock/movements/entries', {materialId: created.material.id, warehouseId: created.warehouse.id, quantity: 100})
        // El proyecto de almacén del paquete (EP-<id>) lo crea mto-stock al recibir el paquete: contra él sale el material.
        await expect.poll(async () => {
            const projects = await stock.get(`/api/stock/projects?search=EP-${created.package.id}&page=0&size=5&sort=code,asc`)
            return projects.content.some((project) => project.code === `EP-${created.package.id}`)
        }, BY_EVENT).toBe(true)
    } finally {
        await stock.dispose()
    }

    // Los perfiles y el equipo llegan a mto-production por evento.
    const production = await apiAs(playwright, 'produccion.responsable')
    try {
        await expect.poll(async () => {
            const elements = await production.get(`/api/production/elements?trackId=${created.track.id}&type=PROFILE&page=0&size=10`)
            return elements.content.length
        }, BY_EVENT).toBe(PROFILES.length)
        // Los dos soportes de la vía de metro, ya como rígidos.
        await expect.poll(async () => {
            const elements = await production.get(`/api/production/elements?trackId=${created.rigidTrack.id}&type=PROFILE&page=0&size=10`)
            return elements.content.map((element) => element.rigid)
        }, BY_EVENT).toEqual([true, true])
        await expect.poll(async () => {
            const elements = await production.get(`/api/production/elements?trackId=${created.tramTrack.id}&type=PROFILE&page=0&size=10`)
            return elements.content.map((element) => element.rigid)
        }, BY_EVENT).toEqual([false, false])
        await expect.poll(async () => {
            const teams = await production.get('/api/production/teams?active=true')
            return teams.some((team) => team.code === TEAM.code)
        }, BY_EVENT).toBe(true)
    } finally {
        await production.dispose()
    }
})

test.afterAll(async ({playwright}) => {
    // Un catálogo del almacén no se borra: el material y el almacén de la pasada se retiran.
    const stock = await apiAs(playwright, 'almacen.responsable')
    try {
        if (created.material) {
            await stock.put(`/api/stock/materials/${created.material.id}`, {...MATERIAL, unitOfMeasure: 'ud', minimumStockLevel: 0, active: false})
                .catch(() => undefined)
        }
        if (created.warehouse) {
            await stock.put(`/api/stock/warehouses/${created.warehouse.id}`, {...WAREHOUSE, active: false}).catch(() => undefined)
        }
    } finally {
        await stock.dispose()
    }
    const resources = await apiAs(playwright, 'recursos.responsable')
    try {
        for (const unit of created.units) {
            await resources.delete(`/api/resources/units/${unit.id}`).catch(() => undefined)
        }
        // El vehículo, ya sin equipo, se retira, y su modelo se deja de ofrecer.
        if (created.vehicle) {
            await resources.delete(`/api/resources/vehicles/${created.vehicle.id}`).catch(() => undefined)
        }
        if (created.vehicleType) {
            const current = await resources.get(`/api/resources/vehicle-types/${created.vehicleType.id}`).catch(() => null)
            if (current) {
                await resources.patch(`/api/resources/vehicle-types/${current.id}`, {active: false, version: current.version}).catch(() => undefined)
            }
        }
        for (const person of created.people) {
            await resources.delete(`/api/resources/people/${person.id}`).catch(() => undefined)
        }
    } finally {
        await resources.dispose()
    }
    await deleteRealmUsers(playwright, created.users)
    const configuration = await apiAs(playwright, 'config.responsable')
    try {
        // La vía entera, con sus perfiles; el avance ya registrado sobre ellos se queda en su parte.
        for (const track of [created.track, created.rigidTrack, created.tramTrack]) {
            if (track) {
                await configuration.delete(`/api/configuration/tracks/${track.id}?cascade=true`).catch(() => undefined)
            }
        }
        if (created.station) {
            await configuration.delete(`/api/configuration/stations/${created.station.id}`).catch(() => undefined)
        }
        if (created.package) {
            await configuration.delete(`/api/configuration/execution-packages/${created.package.id}`).catch(() => undefined)
        }
    } finally {
        await configuration.dispose()
    }
})

test('un parte diario de punta a punta: cantones, avance, material, envío y aprobación, y el avance en las dos aplicaciones', async ({page, context, playwright}) => {
    test.setTimeout(300_000)
    await page.goto('/produccion/cantones')
    await signIn(page, 'produccion.responsable')
    await expect(page.getByRole('heading', {name: 'Cantones', level: 2})).toBeVisible()

    // Los cantones de la vía, propuestos desde sus dos anclajes: uno, de punta a punta.
    await page.getByRole('button', {name: 'Proponer desde los anclajes'}).click()
    const proposing = page.getByRole('dialog', {name: 'Proponer cantones desde los anclajes'})
    await chooseOption(page, proposing, 'Vía', TRACK_NAME)
    await proposing.getByRole('button', {name: 'Dar de alta C-01'}).click()
    await expect(page.getByText('Dado de alta el cantón C-01')).toBeVisible()
    // El del pie: la X del diálogo se llama igual.
    await proposing.getByRole('button', {name: 'Cerrar'}).last().click()
    await expect(proposing).toBeHidden()

    // El parte del equipo, hoy y de día: con un solo paquete no hay nada que elegir.
    await openFromMenu(page, 'Partes diarios')
    await page.getByRole('button', {name: 'Nuevo parte'}).click()
    const editor = page.getByRole('dialog', {name: 'Nuevo parte diario'})
    await editor.getByRole('textbox', {name: 'Fecha'}).fill(todayTyped())
    await editor.getByRole('textbox', {name: 'Fecha'}).press('Tab')
    await chooseOption(page, editor, 'Equipo', TEAM.code)
    await editor.getByRole('button', {name: 'Guardar'}).click()
    await expect(page).toHaveURL(/\/produccion\/partes\/[0-9a-f-]{36}$/)
    const reportId = page.url().split('/').pop()
    const title = page.getByRole('heading', {level: 2})
    await expect(title).toHaveText(/^PR-\d{6}$/)
    const reportCode = await title.textContent()
    await expect(page.getByLabel('Estado del parte')).toHaveText('Borrador')

    // Avance sobre dos perfiles: una unidad cada uno. El orden de montaje avisa, no bloquea.
    await page.getByRole('button', {name: 'Registrar avance'}).click()
    const entries = page.getByRole('dialog', {name: `Registrar avance en ${reportCode}`})
    await chooseOption(page, entries, 'Actividad', 'Izado de poste')
    await chooseOption(page, entries, 'Vía', TRACK_NAME)
    const profiles = entries.getByRole('combobox', {name: 'Perfil', exact: true})
    for (const profile of PROFILES.slice(0, 2)) {
        await profiles.click()
        await profiles.fill(profile.code)
        await page.getByRole('option', {name: profile.code}).first().click()
    }
    await profiles.press('Escape')
    await entries.getByRole('button', {name: 'Registrar'}).click()
    await expect(page.getByText('Registrado: 2 líneas')).toBeVisible()
    await expect(entries).toBeHidden()

    // Metros sobre el cantón: un cantón admite parciales.
    await page.getByRole('button', {name: 'Registrar avance'}).click()
    await chooseOption(page, entries, 'Actividad', 'Tendido de sustentador')
    await chooseOption(page, entries, 'Vía', TRACK_NAME)
    await chooseOption(page, entries, 'Cantón', 'C-01')
    // Entre qué KP se tendió, el primer vano: sin metros, que los pone el servicio (su distancia).
    await entries.getByRole('textbox', {name: 'Desde KP'}).fill('0')
    await entries.getByRole('textbox', {name: 'Hasta KP'}).fill('500')
    await entries.getByRole('button', {name: 'Registrar'}).click()
    await expect(page.getByText('Registrado: 1 línea')).toBeVisible()
    await expect(entries).toBeHidden()
    await expect(page.getByText(/Cantón C-01 · KP .* a .*/).first()).toBeVisible()

    // El material gastado: sale del almacén cuando el parte se envía.
    await page.getByRole('button', {name: 'Apuntar material'}).click()
    const material = page.getByRole('dialog', {name: `Material gastado en ${reportCode}`})
    await searchAndChoose(page, material, 'Material', MATERIAL.code)
    await searchAndChoose(page, material, 'Almacén', WAREHOUSE.code)
    await material.getByRole('textbox', {name: 'Cantidad'}).fill('5')
    await material.getByRole('button', {name: 'Apuntar'}).click()
    await expect(page.getByText('Material apuntado')).toBeVisible()
    await expect(material).toBeHidden()

    // Enviar y aprobar: produccion.responsable escribe y supervisa.
    await page.getByRole('button', {name: 'Enviar', exact: true}).click()
    await page.getByRole('dialog', {name: new RegExp(`^Enviar ${reportCode}`)}).getByRole('button', {name: 'Enviar', exact: true}).click()
    await expect(page.getByText(`Enviado el parte ${reportCode}`)).toBeVisible()
    await expect(page.getByLabel('Estado del parte')).toHaveText('Enviado')
    await page.getByRole('button', {name: 'Aprobar', exact: true}).click()
    await page.getByRole('dialog', {name: new RegExp(`^Aprobar ${reportCode}`)}).getByRole('button', {name: 'Aprobar', exact: true}).click()
    await expect(page.getByText(`Aprobado el parte ${reportCode}`)).toBeVisible()
    await expect(page.getByLabel('Estado del parte')).toHaveText('Aprobado')

    // El material salió de verdad: la línea lo dice y mto-stock tiene cinco menos.
    const production = await apiAs(playwright, 'produccion.responsable')
    const stock = await apiAs(playwright, 'almacen.responsable')
    try {
        await expect.poll(async () => {
            const report = await production.get(`/api/production/daily-reports/${reportId}`)
            return report.materials.map((line) => line.stockStatus)
        }, BY_EVENT).toEqual(['SYNCED'])
        const figures = await stock.get(`/api/stock/materials/${created.material.id}/stock?warehouseId=${created.warehouse.id}`)
        expect(Number(figures.onHandQuantity)).toBe(95)
    } finally {
        await production.dispose()
        await stock.dispose()
    }

    // El panel, con el paquete elegido: el izado cuenta dos de sus cinco postes (los soportes de rígida no se izan).
    await openFromMenu(page, 'Avance', 'Avance de la obra')
    await chooseOption(page, page, 'Paquete de ejecución', PACKAGE_NAME)
    const erection = page.getByRole('progressbar', {name: 'Avance de Izado de poste'})
    await expect(erection).toBeVisible()
    await expect.poll(async () => Number(await erection.getAttribute('aria-valuenow'))).toBeGreaterThan(30)
    await expect(page.getByRole('progressbar', {name: 'Avance de Tendido de sustentador'})).toBeVisible()
    // Agrupado por fase: cada una con su avance, y sus actividades dentro.
    await expect(page.getByRole('progressbar', {name: 'Avance de la fase Tendido'})).toBeVisible()
    await expect(page.getByRole('region', {name: 'Fase Poste'}).getByRole('progressbar', {name: 'Avance de Izado de poste'})).toBeVisible()

    // La tira de su vía, por su enlace.
    await page.getByRole('link', {name: new RegExp(TRACK_NAME)}).first().click()
    await expect(page).toHaveURL(new RegExp(`/produccion/vias/${created.track.id}$`))
    await expect(page.getByRole('img', {name: 'Tira de avance: Perfil'})).toBeVisible()
    // El cantón, en su tabla y por su código exacto: un perfil de esta pasada puede llamarse `E2E-C-01…` (el sufijo es
    // aleatorio), y su `<title>` oculto en la tira casaría antes con «C-01» a secas.
    await expect(page.getByRole('table', {name: /^Cantones de /}).getByText('C-01', {exact: true})).toBeVisible()

    // La misma pantalla en el backoffice, sin volver a entrar.
    const [backoffice] = await Promise.all([
        context.waitForEvent('page'),
        page.getByRole('link', {name: 'Abrir en el backoffice'}).click(),
    ])
    await expect(backoffice).toHaveURL(new RegExp(`/produccion/vias/${created.track.id}(\\?|$)`), FIRST_VISIT)
    expect(backoffice.url().startsWith(BACKOFFICE_URL)).toBe(true)
    await expect(backoffice.getByText('C-01', {exact: true}).first()).toBeVisible(FIRST_VISIT)

    // Y la ficha del parte allí, con su estado.
    await backoffice.goto(`${BACKOFFICE_URL}/produccion/partes/${reportId}`)
    await expect(backoffice.getByRole('heading', {name: reportCode, level: 2})).toBeVisible(FIRST_VISIT)
    await expect(backoffice.getByText('Aprobado').first()).toBeVisible()

    // El mapa de producción de su vía, desde la tira: sus tres postes, sus dos vanos y su cantón, dibujados.
    await page.getByRole('link', {name: 'Ver en el mapa'}).click()
    await expect(page).toHaveURL(new RegExp(`/produccion/mapa\\?(executionPackageId=\\d+&)?trackId=${created.track.id}$`))
    const map = page.getByRole('img', {name: /^Mapa de producción de /})
    await expect(map).toBeVisible()
    await expect(map.locator('[data-kind="pole"]')).toHaveCount(3)
    await expect(map.locator('[data-kind="span"]')).toHaveCount(2)
    await expect(map.locator('[data-kind="wire-run"]')).toHaveCount(1)
    // El izado de dos de sus postes cuenta: su mástil ya no está pendiente.
    await expect(map.locator('[data-part="POLE"]:not([data-state="PENDING"])')).toHaveCount(2)
    // El tramo dicho en el parte: el primer vano tiene tendido, el segundo no, y la banda del cantón lo pinta ahí.
    await expect(map.locator('[data-kind="span"]').nth(0)).toHaveAttribute('data-state', 'IN_PROGRESS')
    await expect(map.locator('[data-kind="span"]').nth(1)).toHaveAttribute('data-state', 'PENDING')
    await expect(map.locator('[data-kind="wire-run-segment"]')).toHaveCount(1)
    await expect(map.locator('[data-kind="wire-run-segment"]')).toHaveAttribute('data-assumed', 'false')
    await expect(page.getByRole('table', {name: /^Cantones de /}).getByText('C-01', {exact: true})).toBeVisible()

    // Y el mismo mapa en el backoffice, con la vía en la URL.
    await backoffice.goto(`${BACKOFFICE_URL}/produccion/mapa?trackId=${created.track.id}`)
    const drawing = backoffice.locator(`#map-drawing-${created.track.id} svg`)
    await expect(drawing).toBeVisible(FIRST_VISIT)
    await expect(drawing.locator('[data-kind="pole"]')).toHaveCount(3)
    await expect(drawing.locator('[data-kind="wire-run"]')).toHaveCount(1)
    await expect(drawing.locator('[data-kind="wire-run-segment"]')).toHaveCount(1)
})

/** Un tramo de tendido dado de alta en pantalla, con su sistema: los que no son de catenaria flexible van a mano. */
async function createRun(page, {code, track, system, endKp}) {
    await page.getByRole('button', {name: 'Nuevo cantón'}).click()
    const editor = page.getByRole('dialog', {name: 'Nuevo cantón'})
    await editor.getByRole('textbox', {name: 'Código'}).fill(code)
    await chooseOption(page, editor, 'Vía', track)
    await chooseOption(page, editor, 'Sistema', system)
    await editor.getByRole('textbox', {name: 'KP inicial'}).fill('0')
    await editor.getByRole('textbox', {name: 'KP final'}).fill(endKp)
    await editor.getByRole('button', {name: 'Guardar'}).click()
    await expect(page.getByText(`Guardado el cantón ${code}`)).toBeVisible()
    await expect(editor).toBeHidden()
}

/** Metros de una actividad de tendido sobre un tramo: la vía solo ofrece los de los sistemas de la actividad. */
async function recordMetres(page, entries, {activity, track, run, notOffered = [], metres}) {
    await page.getByRole('button', {name: 'Registrar avance'}).click()
    await chooseOption(page, entries, 'Actividad', activity)
    await chooseOption(page, entries, 'Vía', track)
    const field = entries.getByRole('combobox', {name: 'Cantón', exact: true})
    await field.click()
    await expect(page.getByRole('option', {name: run})).toHaveCount(1)
    for (const other of notOffered) {
        await expect(page.getByRole('option', {name: other})).toHaveCount(0)
    }
    await page.getByRole('option', {name: run}).click()
    await entries.getByRole('textbox', {name: 'Metros'}).fill(metres)
    await entries.getByRole('button', {name: 'Registrar'}).click()
    await expect(page.getByText('Registrado: 1 línea').last()).toBeVisible()
    await expect(entries).toBeHidden()
}

test('una vía de metro: un tramo de catenaria rígida, sus soportes y sus barras, y el mapa en las dos aplicaciones', async ({page, context}) => {
    test.setTimeout(300_000)
    await page.goto('/produccion/cantones')
    await signIn(page, 'produccion.responsable')
    await expect(page.getByRole('heading', {name: 'Cantones', level: 2})).toBeVisible()

    // Los tramos se dan de alta a mano, cada uno con su sistema: la propuesta desde los anclajes es de la flexible.
    await createRun(page, {code: RIGID_RUN, track: RIGID_TRACK_NAME, system: 'Catenaria rígida', endKp: '400'})
    await createRun(page, {code: FEEDER_RUN, track: RIGID_TRACK_NAME, system: 'Feeder', endKp: '400'})
    await createRun(page, {code: RETURN_RUN, track: RIGID_TRACK_NAME, system: 'Retorno', endKp: '400'})
    await createRun(page, {code: TRAM_RUN, track: TRAM_TRACK_NAME, system: 'Catenaria tranviaria', endKp: '300'})

    // La propuesta de la vía de rígida: de su primer soporte al último, como catenaria rígida, y ya dado de alta.
    await page.getByRole('button', {name: 'Proponer desde los anclajes'}).click()
    const proposing = page.getByRole('dialog', {name: 'Proponer cantones desde los anclajes'})
    await chooseOption(page, proposing, 'Vía', RIGID_TRACK_NAME)
    const proposedRigid = proposing.getByRole('table', {name: 'Cantones propuestos'}).getByRole('row', {name: /C-01/})
    await expect(proposedRigid).toContainText('Catenaria rígida')
    await expect(proposedRigid).toContainText('Ya existe')
    await proposing.getByRole('button', {name: 'Cerrar'}).last().click()
    await expect(proposing).toBeHidden()

    // Otro parte del mismo equipo y del mismo día: el de noche, porque hay uno por equipo, fecha y turno.
    await openFromMenu(page, 'Partes diarios')
    await page.getByRole('button', {name: 'Nuevo parte'}).click()
    const editor = page.getByRole('dialog', {name: 'Nuevo parte diario'})
    await editor.getByRole('textbox', {name: 'Fecha'}).fill(todayTyped())
    await editor.getByRole('textbox', {name: 'Fecha'}).press('Tab')
    await chooseOption(page, editor, 'Turno', 'Noche')
    await chooseOption(page, editor, 'Equipo', TEAM.code)
    await editor.getByRole('button', {name: 'Guardar'}).click()
    await expect(page).toHaveURL(/\/produccion\/partes\/[0-9a-f-]{36}$/)
    const title = page.getByRole('heading', {level: 2})
    await expect(title).toHaveText(/^PR-\d{6}$/)
    const reportCode = await title.textContent()

    // El montaje de los dos soportes: la actividad de poste de una vía de rígida.
    await page.getByRole('button', {name: 'Registrar avance'}).click()
    const entries = page.getByRole('dialog', {name: `Registrar avance en ${reportCode}`})
    await chooseOption(page, entries, 'Actividad', 'Montaje de soportes de catenaria rígida')
    await chooseOption(page, entries, 'Vía', RIGID_TRACK_NAME)
    const supports = entries.getByRole('combobox', {name: 'Perfil', exact: true})
    for (const support of RIGID_SUPPORTS) {
        await supports.click()
        await supports.fill(support.code)
        await page.getByRole('option', {name: support.code}).first().click()
    }
    await supports.press('Escape')
    await entries.getByRole('button', {name: 'Registrar'}).click()
    await expect(page.getByText('Registrado: 2 líneas')).toBeVisible()
    await expect(entries).toBeHidden()

    // Una actividad de la flexible no ofrece el tramo de rígida; la de las barras, sí.
    await page.getByRole('button', {name: 'Registrar avance'}).click()
    await chooseOption(page, entries, 'Actividad', 'Tendido de sustentador')
    await chooseOption(page, entries, 'Vía', RIGID_TRACK_NAME)
    const run = entries.getByRole('combobox', {name: 'Cantón', exact: true})
    await run.click()
    await expect(page.getByRole('option', {name: RIGID_RUN})).toHaveCount(0)
    await run.press('Escape')
    // La vía sigue elegida al cambiar de actividad: volver a elegirla la quitaría.
    await chooseOption(page, entries, 'Actividad', 'Montaje de barras de carril conductor')
    await chooseOption(page, entries, 'Cantón', RIGID_RUN)
    await entries.getByRole('textbox', {name: 'Metros'}).fill('400')
    await entries.getByRole('button', {name: 'Registrar'}).click()
    await expect(page.getByText('Registrado: 1 línea')).toBeVisible()
    await expect(entries).toBeHidden()

    // El feeder y el retorno de la misma vía: cada actividad, solo sobre el tramo de su sistema.
    await recordMetres(page, entries, {
        activity: 'Tendido de cable de feeder', track: RIGID_TRACK_NAME, run: FEEDER_RUN, notOffered: [RIGID_RUN, RETURN_RUN], metres: '400',
    })
    await recordMetres(page, entries, {
        activity: 'Tendido de cable de retorno', track: RIGID_TRACK_NAME, run: RETURN_RUN, notOffered: [RIGID_RUN, FEEDER_RUN], metres: '150',
    })
    // La tranviaria: el hilo de contacto se tiende en ella; el sustentador, no (no lo lleva).
    await page.getByRole('button', {name: 'Registrar avance'}).click()
    await chooseOption(page, entries, 'Actividad', 'Tendido de sustentador')
    await chooseOption(page, entries, 'Vía', TRAM_TRACK_NAME)
    const tramRun = entries.getByRole('combobox', {name: 'Cantón', exact: true})
    await tramRun.click()
    await expect(page.getByRole('option', {name: TRAM_RUN})).toHaveCount(0)
    await tramRun.press('Escape')
    await entries.getByRole('button', {name: 'Cancelar'}).click()
    await expect(entries).toBeHidden()
    await recordMetres(page, entries, {activity: 'Tendido de hilo de contacto', track: TRAM_TRACK_NAME, run: TRAM_RUN, metres: '300'})

    // Enviado, cuenta en el avance.
    await page.getByRole('button', {name: 'Enviar', exact: true}).click()
    await page.getByRole('dialog', {name: new RegExp(`^Enviar ${reportCode}`)}).getByRole('button', {name: 'Enviar', exact: true}).click()
    await expect(page.getByText(`Enviado el parte ${reportCode}`)).toBeVisible()

    // El mapa de la vía, por el panel y su tira: dos soportes colgados, sin ménsula, y su vano como una barra con tendido.
    await openFromMenu(page, 'Avance', 'Avance de la obra')
    await chooseOption(page, page, 'Paquete de ejecución', PACKAGE_NAME)
    await page.getByRole('link', {name: new RegExp(RIGID_TRACK_NAME)}).first().click()
    await expect(page).toHaveURL(new RegExp(`/produccion/vias/${created.rigidTrack.id}$`))
    await page.getByRole('link', {name: 'Ver en el mapa'}).click()
    const map = page.getByRole('img', {name: /^Mapa de producción de /})
    await expect(map).toBeVisible()
    await expect(map.locator('[data-kind="pole"][data-rigid="true"]')).toHaveCount(2)
    await expect(map.locator('[data-part="CANTILEVER"]')).toHaveCount(0)
    // Montados los dos; les queda la puesta a tierra, que es de todos los apoyos: ya no están pendientes.
    await expect(map.locator('[data-part="POLE"]:not([data-state="PENDING"])')).toHaveCount(2)
    const span = map.locator('[data-kind="span"]')
    await expect(span).toHaveCount(1)
    await expect(span).toHaveAttribute('data-system', 'RIGID')
    await expect(span).toHaveAttribute('data-state', 'IN_PROGRESS')
    await expect(map.locator('[data-kind="rigid-bar"]')).toHaveCount(1)
    // Sus tres tramos, cada uno en su carril; el feeder y el retorno no dan estado al vano, que sigue siendo de rígida.
    await expect(map.locator('[data-kind="wire-run"]')).toHaveCount(3)
    const runs = page.getByRole('table', {name: /^Cantones de /})
    await expect(runs.getByText('Catenaria rígida', {exact: true})).toBeVisible()
    await expect(runs.getByText('Feeder', {exact: true})).toBeVisible()
    await expect(runs.getByText('Retorno', {exact: true})).toBeVisible()
    // El feeder, tendido entero; las barras (faltan su hilo y su regulación) y el retorno (150 de 400 m), a medias.
    await expect(map.locator('[data-kind="wire-run"][data-state="DONE"]')).toHaveCount(1)
    await expect(map.locator('[data-kind="wire-run"][data-state="IN_PROGRESS"]')).toHaveCount(2)

    // Y el mismo mapa en el backoffice, sin volver a entrar.
    const [backoffice] = await Promise.all([
        context.waitForEvent('page'),
        page.getByRole('link', {name: 'Abrir en el backoffice'}).click(),
    ])
    expect(backoffice.url().startsWith(BACKOFFICE_URL)).toBe(true)
    const drawing = backoffice.locator(`#map-drawing-${created.rigidTrack.id} svg`)
    await expect(drawing).toBeVisible(FIRST_VISIT)
    await expect(drawing.locator('[data-kind="pole"][data-rigid="true"]')).toHaveCount(2)
    await expect(drawing.locator('[data-kind="rigid-bar"]')).toHaveCount(1)
    await expect(drawing.locator('[data-kind="span"]')).toHaveAttribute('data-system', 'RIGID')
    await expect(drawing.locator('[data-kind="wire-run"]')).toHaveCount(3)

    // La vía de tranvía: dos postes de siempre y su vano con el hilo de contacto, sin sustentador ni péndolas.
    await openFromMenu(page, 'Avance', 'Avance de la obra')
    await chooseOption(page, page, 'Paquete de ejecución', PACKAGE_NAME)
    await page.getByRole('link', {name: new RegExp(TRAM_TRACK_NAME)}).first().click()
    await expect(page).toHaveURL(new RegExp(`/produccion/vias/${created.tramTrack.id}$`))
    await page.getByRole('link', {name: 'Ver en el mapa'}).click()
    const tramMap = page.getByRole('img', {name: /^Mapa de producción de /})
    await expect(tramMap).toBeVisible()
    await expect(tramMap.locator('[data-kind="pole"]')).toHaveCount(2)
    await expect(tramMap.locator('[data-kind="pole"][data-rigid="true"]')).toHaveCount(0)
    const tramSpan = tramMap.locator('[data-kind="span"]')
    await expect(tramSpan).toHaveCount(1)
    await expect(tramSpan).toHaveAttribute('data-system', 'TRAMWAY')
    await expect(tramSpan).toHaveAttribute('data-state', 'IN_PROGRESS')
    await expect(tramSpan.locator('path')).toHaveCount(0)
    await expect(tramMap.locator('[data-kind="rigid-bar"]')).toHaveCount(0)
    await expect(page.getByRole('table', {name: /^Cantones de /}).getByText('Catenaria tranviaria', {exact: true})).toBeVisible()

    // Y en el backoffice.
    await backoffice.goto(`${BACKOFFICE_URL}/produccion/mapa?trackId=${created.tramTrack.id}`)
    const tramDrawing = backoffice.locator(`#map-drawing-${created.tramTrack.id} svg`)
    await expect(tramDrawing).toBeVisible(FIRST_VISIT)
    await expect(tramDrawing.locator('[data-kind="span"]')).toHaveAttribute('data-system', 'TRAMWAY')
    await expect(tramDrawing.locator('[data-kind="span"] path')).toHaveCount(0)
})

test('el panel de la obra dice cómo va el paquete, por su nombre, y lleva al mapa de su vía', async ({page, playwright}) => {
    test.setTimeout(90_000)
    const production = await apiAs(playwright, 'produccion.lector')
    try {
        const query = `executionPackageId=${created.package.id}`
        const dashboard = await production.get(`/api/production/progress/dashboard?${query}`).catch(() => null)
        // Un servicio anterior no tiene esta ruta: nada que recorrer.
        test.skip(dashboard === null, 'mto-production no tiene todavía el panel')
        // La misma cuenta que el avance de siempre.
        const summary = await production.get(`/api/production/progress?${query}`)
        expect([Number(dashboard.progress.ratio), dashboard.executionPackageName]).toEqual([Number(summary.ratio), PACKAGE_NAME])

        await page.goto(`/produccion/panel?${query}`)
        await signIn(page, 'produccion.lector')
        await expect(page.getByLabel('Resumen del panel')).toContainText(PACKAGE_NAME)
        await expect(page.getByRole('group', {name: 'Avance', exact: true})).toContainText(`${Math.round(Number(summary.ratio) * 100)} %`)
        await expect(page.getByRole('img', {name: /^Avance acumulado\./})).toBeVisible()
        const pdf = page.waitForEvent('download')
        await page.getByRole('button', {name: 'Descargar el panel en PDF'}).click()
        expect((await pdf).suggestedFilename()).toMatch(/^production-dashboard.*\.pdf$/)

        await page.getByRole('button', {name: new RegExp(`^Ver en el mapa ${TRACK_NAME}:`)}).click()
        await expect(page).toHaveURL(new RegExp(`/produccion/mapa\\?${query}&trackId=${created.track.id}$`))
        await expect(page.getByRole('heading', {name: 'Mapa de la obra', level: 2})).toBeVisible()
    } finally {
        await production.dispose()
    }
})

test('marcar avance a mano: un poste en su casilla, el resto al 100 %, y las dos marcas se deshacen', async ({page, playwright}) => {
    test.setTimeout(120_000)
    const production = await apiAs(playwright, 'produccion.responsable')
    const erection = async () => {
        const status = await production.get(`/api/production/progress/markings/status?executionPackageId=${created.package.id}&trackId=${created.tramTrack.id}`)
        const {done, manual, total} = status.activities.find((activity) => activity.code === 'POLE_ERECTION')
        return [Number(done), Number(manual), Number(total)]
    }
    try {
        // Un servicio anterior no tiene estas rutas: nada que recorrer.
        const available = await erection().then(() => true, () => false)
        test.skip(!available, 'mto-production no tiene todavía el avance puesto a mano')

        await page.goto(`/produccion/marcar?executionPackageId=${created.package.id}&trackId=${created.tramTrack.id}&view=elements`)
        await signIn(page, 'produccion.responsable')
        const [first, second] = TRAM_POLES.map((pole) => pole.code)
        await page.getByRole('button', {name: `Izado de poste en ${first}: pendiente`}).click()
        await expect(page.getByRole('button', {name: `Izado de poste en ${first}: puesto a mano`})).toBeVisible()
        expect(await erection()).toEqual([1, 1, 2])

        await page.getByRole('tab', {name: 'Por actividad'}).click()
        await page.getByRole('button', {name: 'Al 100 %: Izado de poste'}).click()
        const confirm = page.getByRole('dialog', {name: 'Marcar Izado de poste al 100 %'})
        await confirm.getByRole('button', {name: 'Marcar como hecho'}).click()
        await expect(page.getByText('Marcado como hecho: Izado de poste, 1 ud.')).toBeVisible()
        expect(await erection()).toEqual([2, 2, 2])
        await page.getByRole('tab', {name: 'Uno a uno'}).click()
        await expect(page.getByRole('button', {name: `Izado de poste en ${second}: puesto a mano`})).toBeVisible()

        // Lo marcado, lo más reciente primero: cada marca se deshace por separado.
        await page.getByRole('tab', {name: 'Lo marcado'}).click()
        const marks = page.getByRole('table', {name: 'Lo marcado a mano'})
        const undo = marks.getByRole('button', {name: /^Deshacer lo marcado el/})
        await expect(undo).toHaveCount(2)
        for (const left of [1, 0]) {
            await undo.first().click()
            await page.getByRole('dialog', {name: 'Deshacer lo marcado'}).getByRole('button', {name: 'Deshacer', exact: true}).click()
            await expect(undo).toHaveCount(left)
        }
        expect(await erection()).toEqual([0, 0, 2])
    } finally {
        await production.dispose()
    }
})
