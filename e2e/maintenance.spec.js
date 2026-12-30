import {expect, test} from '@playwright/test'
import {apiAs, catalogueEntry, createRealmUser, deleteRealmUsers} from './api.js'
import {signIn} from './keycloak.js'

/**
 * El recorrido de la fase 6 contra la plataforma real, con mantenimiento.responsable y datos de usar y
 * tirar:
 *
 * - el alta de un tramo de vía en una vía de usar y tirar, que config.responsable crea por la API
 *   antes de empezar (una plataforma recién levantada no trae ninguna) y borra al acabar;
 * - una orden correctiva sobre él, planificada e iniciada, con una tarea;
 * - un turno con posesión total en esa vía, de un equipo de mto-resources de usar y tirar (un turno no se
 *   inicia sin su jefe y 2 linemen: el equipo llega a mantenimiento por evento, con su jefe con usuario, sus
 *   linemen y su vehículo, y el turno los copia): se inicia, se le asigna la tarea, que se inicia y se
 *   completa en él, y se cierra;
 * - la orden completada, con sus estados y su historial;
 * - el informe de avance de la vía, consultado y descargado;
 * - y el tramo desactivado al final.
 *
 * Aparte, el panel y el mapa de esa vía, con un poste de usar y tirar puesto por la API: el paquete y la vía salen por su
 * nombre en las dos aplicaciones, y también en lo que responde mantenimiento, que es lo que se imprime en el PDF y en el Excel.
 *
 * La orden y el turno se quedan, terminados: en mto-maintenance no se borran. El equipo, sus personas y su
 * vehículo se desactivan o se retiran al acabar, y el usuario de su jefe (de usar y tirar, que nunca entra: el
 * ámbito por EP de mantenimiento limita a la persona del token) se borra. Y mantenimiento.lector, que lo ve
 * todo sin poder cambiar nada.
 */

const SUFFIX = Date.now().toString(36).toUpperCase()
const SECTION = {code: `E2E-TS-${SUFFIX}`, name: `Tramo e2e ${SUFFIX}`}
const SECTION_LABEL = `${SECTION.code} - ${SECTION.name}`
const TITLE = `Revisión e2e ${SUFFIX}`
const PACKAGE_NAME = `E2E-EP-${SUFFIX}`
const STATION_NAME = `E2E-ST-${SUFFIX}`
const TRACK_NAME = `E2E-TR-${SUFFIX}`
/** La vía como la nombra mantenimiento: con su paquete. */
const TRACK = `${TRACK_NAME} (${PACKAGE_NAME})`
/** El equipo del turno, de mto-resources: código E2E, nunca A ni B. Sus códigos, cortos (el sufijo entero no cabe). */
const SHORT = SUFFIX.slice(-6)
const MAINTENANCE_DEPARTMENT = '0195b000-0000-7000-8000-000000000002'
const TEAM = {code: `E2E-Q${SHORT}`, name: `Brigada e2e ${SHORT}`}

// La primera visita al backoffice pasa por Keycloak y crea la sesión de Vaadin.
const FIRST_VISIT = {timeout: 60_000}

/** Por el menú y no con goto: recargar la página es volver a entrar por el SSO. */
async function openFromMenu(page, name) {
    const menu = page.getByRole('navigation', {name: 'Menú principal'})
    const link = menu.getByRole('link', {name, exact: true})
    if (!(await link.isVisible())) {
        await menu.getByRole('button', {name: 'Mantenimiento'}).click()
    }
    await link.click()
    await expect(page.getByRole('heading', {name, level: 2})).toBeVisible()
}

/** Un desplegable con sus opciones ya cargadas: «Vía» a secas no es «Tipo de vía». */
async function chooseOption(page, container, label, option) {
    await container.getByRole('combobox', {name: label, exact: true}).click()
    await page.getByRole('option', {name: option, exact: true}).click()
}

/** El código de la ficha abierta, que es lo primero de su título: «MO-000123 · …». */
async function codeOfHeading(page, pattern) {
    const heading = page.getByRole('heading', {level: 2, name: pattern})
    await expect(heading).toBeVisible()
    return (await heading.textContent()).split(' · ')[0]
}

test.describe('con su propia vía', () => {
    const created = {people: [], users: []}

    // Mantenimiento solo guarda el id de la vía: la crea config.responsable, con su paquete y su
    // estación, y se borra al acabar (en mto-configuration el borrado es lógico).
    test.beforeAll(async ({playwright}) => {
        const api = await apiAs(playwright, 'config.responsable')
        try {
            const [company] = await api.get('/api/configuration/business-entities')
            created.package = await api.post('/api/configuration/execution-packages', {
                name: PACKAGE_NAME, companyId: company.id, length: 1000, startDate: '2026-01-01', endDate: '2026-12-31',
                initialPackage: false, enabled: true, tracks: null, stations: null,
            })
            created.station = await api.post('/api/configuration/stations', {
                name: STATION_NAME, executionPackageId: created.package.id, tracks: null, disconnectors: null, sectionInsulators: null,
            })
            created.track = await api.post('/api/configuration/tracks', {
                name: TRACK_NAME, executionPackageId: created.package.id, stationIds: [created.station.id], enabled: true, profiles: null,
            })
        } finally {
            await api.dispose()
        }

        // El equipo del turno: su jefe con un usuario que existe en Keycloak, 2 linemen y su vehículo.
        const users = await apiAs(playwright, 'usuarios.responsable')
        try {
            created.users.push(await createRealmUser(users, `e2e.mnt.jefe.${SHORT}`, {firstName: 'Jefe', lastName: `E2E ${SHORT}`}))
        } finally {
            await users.dispose()
        }
        const resources = await apiAs(playwright, 'recursos.responsable')
        try {
            const person = async (firstName, category, username = null) => {
                const saved = await resources.post('/api/resources/people', {firstName, lastName: `E2E ${SHORT}`, category, employer: 'OWN',
                    ...(username ? {username} : {})})
                created.people.push(saved)
                return saved
            }
            const leader = await person('Jefe', 'TEAM_LEADER', created.users[0].username)
            const linemen = [await person('Uno', 'WORKER'), await person('Dos', 'WORKER')]
            // El jefe conduce el vehículo: un modelo bivial autopropulsado exige RR-OPERATOR (la semilla de mto-resources)
            // y, sin nadie habilitado en la dotación, mantenimiento no deja iniciar el turno (409 SHF-001).
            const operator = (await resources.get('/api/resources/qualification-types?search=RR-OPERATOR&size=5')).content
                .find((type) => type.code === 'RR-OPERATOR')
            await resources.post(`/api/resources/people/${leader.id}/qualifications`, {qualificationTypeId: operator.id, reference: `E2E-${SHORT}`})
            created.vehicleType = await resources.post('/api/resources/vehicle-types', {
                code: `E2E-QM${SHORT}`, name: `Modelo de la brigada ${SHORT}`, mobility: 'ROAD_RAIL', category: 'ROAD_RAIL_TRUCK',
                railGearType: 'RAIL_WHEEL_DRIVE', selfPropelled: true,
            })
            created.vehicle = await resources.post('/api/resources/vehicles', {
                code: `E2E-QV${SHORT}`, name: `Camión de la brigada ${SHORT}`, typeId: created.vehicleType.id, registrationPlate: `E2E-${SHORT}-Q`,
            })
            // vehicleIds es del mto-resources de ahora (uno anterior lo ignora y se queda con defaultVehicleId).
            created.team = await resources.post('/api/resources/units', {
                ...TEAM, kind: 'TEAM', discipline: 'MAINTENANCE', parentId: MAINTENANCE_DEPARTMENT, headPersonId: leader.id,
                memberPersonIds: linemen.map((lineman) => lineman.id), executionPackageIds: [created.package.id],
                vehicleIds: [created.vehicle.id], defaultVehicleId: created.vehicle.id,
            })
        } finally {
            await resources.dispose()
        }
        // El equipo llega a mantenimiento por evento: se espera a que esté sincronizado.
        const maintenance = await apiAs(playwright, 'mantenimiento.responsable')
        try {
            await expect.poll(async () => (await maintenance.get('/api/maintenance/teams'))
                .find((team) => team.code === TEAM.code)?.synchronizedFromResources ?? false, {timeout: 60_000}).toBe(true)
        } finally {
            await maintenance.dispose()
        }
    })

    test.afterAll(async ({playwright}) => {
        // Primero el equipo, que suelta a sus linemen y a su vehículo; después el vehículo, su modelo y las personas.
        const resources = await apiAs(playwright, 'recursos.responsable')
        try {
            if (created.team) {
                await resources.delete(`/api/resources/units/${created.team.id}`).catch(() => undefined)
            }
            if (created.vehicle) {
                await resources.delete(`/api/resources/vehicles/${created.vehicle.id}`).catch(() => undefined)
            }
            if (created.vehicleType) {
                const current = await resources.get(`/api/resources/vehicle-types/${created.vehicleType.id}`).catch(() => null)
                if (current) {
                    await resources.patch(`/api/resources/vehicle-types/${current.id}`, {active: false, version: current.version})
                        .catch(() => undefined)
                }
            }
            for (const person of created.people) {
                await resources.delete(`/api/resources/people/${person.id}`).catch(() => undefined)
            }
        } finally {
            await resources.dispose()
        }
        await deleteRealmUsers(playwright, created.users)
        const api = await apiAs(playwright, 'config.responsable')
        try {
            for (const [path, entry] of [['tracks', created.track], ['stations', created.station], ['execution-packages', created.package]]) {
                if (entry) {
                    await api.delete(`/api/configuration/${path}/${entry.id}`)
                }
            }
        } finally {
            await api.dispose()
        }
    })

    test('una orden de principio a fin: el tramo, la tarea trabajada en un turno, el informe y el tramo desactivado', async ({page}) => {
        await page.goto('/mantenimiento/activos')
        await signIn(page, 'mantenimiento.responsable')
        await expect(page.getByRole('heading', {name: 'Activos', level: 2})).toBeVisible()

        await page.getByRole('button', {name: 'Nuevo tramo'}).click()
        const sectionEditor = page.getByRole('dialog', {name: 'Nuevo tramo de vía'})
        await sectionEditor.getByRole('textbox', {name: 'Código'}).fill(SECTION.code)
        await sectionEditor.getByRole('textbox', {name: 'Nombre'}).fill(SECTION.name)
        await chooseOption(page, sectionEditor, 'Vía', TRACK)
        const track = TRACK
        await sectionEditor.getByRole('textbox', {name: 'Kp inicial'}).fill('900.1')
        await sectionEditor.getByRole('textbox', {name: 'Kp final'}).fill('900.2')
        await sectionEditor.getByRole('button', {name: 'Guardar'}).click()
        await expect(page.getByText(`Guardado ${SECTION_LABEL}`)).toBeVisible()

        await openFromMenu(page, 'Órdenes')
        await page.getByRole('button', {name: 'Nueva orden'}).click()
        const orderEditor = page.getByRole('dialog', {name: 'Nueva orden'})
        await orderEditor.getByRole('combobox', {name: 'Activo'}).fill(SECTION.name)
        await page.getByRole('option', {name: SECTION_LABEL}).click()
        await chooseOption(page, orderEditor, 'Tipo', 'Correctiva')
        await orderEditor.getByRole('textbox', {name: 'Título'}).fill(TITLE)
        await orderEditor.getByRole('button', {name: 'Guardar'}).click()
        const order = await codeOfHeading(page, `· ${TITLE}`)

        // Cada transición es su diálogo, y la ficha pinta lo que devuelve el servicio.
        await page.getByRole('button', {name: 'Planificar'}).click()
        await page.getByRole('dialog', {name: `Planificar ${order}`}).getByRole('button', {name: 'Planificar'}).click()
        await expect(page.getByText(`${order}: planificada`)).toBeVisible()
        await page.getByRole('button', {name: 'Iniciar'}).click()
        await page.getByRole('dialog', {name: `Iniciar ${order}`}).getByRole('button', {name: 'Iniciar'}).click()
        await expect(page.getByText(`${order}: en curso`)).toBeVisible()
        await expect(page.getByLabel('Estado de la orden')).toHaveText('En curso')

        await page.getByRole('button', {name: 'Añadir tarea'}).click()
        const taskEditor = page.getByRole('dialog', {name: `Nueva tarea en ${order}`})
        await taskEditor.getByRole('textbox', {name: 'Descripción'}).fill('Revisar el tramo e2e')
        await taskEditor.getByRole('button', {name: 'Guardar'}).click()
        await expect(page.getByText(`Tarea 1 añadida a ${order}`)).toBeVisible()

        // Con posesión total el turno admite cualquier tipo de tarea, también los que pone el servicio.
        await openFromMenu(page, 'Turnos')
        await page.getByRole('button', {name: 'Nuevo turno'}).click()
        const shiftEditor = page.getByRole('dialog', {name: 'Nuevo turno'})
        await chooseOption(page, shiftEditor, 'Posesión', 'Total')
        await shiftEditor.getByRole('combobox', {name: 'Vías'}).click()
        await page.getByRole('option', {name: track, exact: true}).click()
        await page.keyboard.press('Escape')
        // La dotación y el vehículo no se dicen: los copia el servicio del equipo. Sin ellos el turno no se inicia.
        await chooseOption(page, shiftEditor, 'Equipo', `${TEAM.code} - ${TEAM.name}`)
        await shiftEditor.getByRole('textbox', {name: 'Personal'}).fill('Brigada e2e')
        await shiftEditor.getByRole('button', {name: 'Guardar'}).click()
        const shift = await codeOfHeading(page, /^SH-\d+ · /)
        await expect(page.getByLabel('Dotación del turno')).toContainText('Linemen (2)')

        await page.getByRole('button', {name: 'Iniciar'}).click()
        await page.getByRole('dialog', {name: `Iniciar ${shift}`}).getByRole('button', {name: 'Iniciar'}).click()
        await expect(page.getByText(`${shift}: en curso`)).toBeVisible()

        await page.getByRole('button', {name: 'Asignar tareas'}).click()
        const assigning = page.getByRole('dialog', {name: `Asignar tareas a ${shift}`})
        await assigning.getByRole('combobox', {name: 'Orden'}).click()
        await page.getByRole('option', {name: `${order} · ${TITLE}`}).click()
        await assigning.getByRole('checkbox', {name: 'Elegir la tarea 1'}).check()
        await assigning.getByRole('button', {name: 'Asignar', exact: true}).click()
        await expect(page.getByText('Asignadas: 1.')).toBeVisible()
        await assigning.getByRole('button', {name: 'Cerrar'}).last().click()

        const task = `la tarea 1 de ${order}`
        await page.getByRole('button', {name: `Iniciar ${task}`}).click()
        await expect(page.getByText('Tarea 1 iniciada')).toBeVisible()
        await page.getByRole('button', {name: `Completar ${task}`}).click()
        const completing = page.getByRole('dialog', {name: new RegExp(`^Completar ${task}`)})
        await completing.getByRole('textbox', {name: 'Notas', exact: true}).fill('Sin incidencias')
        await completing.getByRole('button', {name: 'Completar'}).click()
        await expect(page.getByText('Tarea 1 completada')).toBeVisible()

        await page.getByRole('button', {name: 'Cerrar', exact: true}).click()
        const closing = page.getByRole('dialog', {name: `Cerrar ${shift}`})
        await closing.getByRole('textbox', {name: 'Minutos netos de trabajo'}).fill('120')
        // Dónde queda el vehículo del equipo: en la vía del turno.
        const parking = closing.getByRole('group', {name: `Dónde queda ${created.vehicle.code}`})
        await chooseOption(page, parking, 'Vía', track)
        await parking.getByRole('textbox', {name: 'KP'}).fill('900.15')
        await closing.getByRole('button', {name: 'Cerrar'}).last().click()
        await expect(page.getByText(`${shift}: cerrado`)).toBeVisible()
        // El parte del turno: la tarea, con sus notas como trabajos hechos.
        await page.getByRole('tab', {name: 'Parte'}).click()
        const report = page.getByRole('table', {name: `Parte de ${shift}`})
        await expect(report.getByRole('row').filter({hasText: order}).filter({hasText: 'Sin incidencias'})).toBeVisible()
        await page.getByRole('tab', {name: 'Tareas'}).click()

        await page.getByRole('button', {name: `Abrir la orden de ${task}`}).click()
        await expect(page.getByRole('heading', {level: 2, name: `${order} · ${TITLE}`})).toBeVisible()
        await expect(page.getByText('Tareas: 1 de 1 completadas')).toBeVisible()
        await page.getByRole('button', {name: 'Completar', exact: true}).click()
        const finishing = page.getByRole('dialog', {name: `Completar ${order}`})
        await finishing.getByRole('textbox', {name: 'Notas de cierre'}).fill('Revisión e2e terminada')
        await finishing.getByRole('button', {name: 'Completar'}).click()
        await expect(page.getByText(`${order}: completada`)).toBeVisible()

        // Los estados son las transiciones con su comentario; el historial, las revisiones de Envers.
        await page.getByRole('tab', {name: 'Estados'}).click()
        const states = page.getByRole('table', {name: `Estados de ${order}`})
        for (const status of ['Borrador', 'Planificada', 'En curso', 'Completada']) {
            await expect(states.getByRole('cell', {name: status, exact: true}).first()).toBeVisible()
        }
        await page.getByRole('button', {name: 'Historial', exact: true}).click()
        const history = page.getByRole('dialog', {name: `Historial de ${order}`})
        await expect(history.getByRole('table').getByText('Alta', {exact: true})).toBeVisible()
        await history.getByRole('button', {name: 'Cerrar'}).last().click()

        // El informe se descarga a través de la aplicación, con el token: lo que se consultó.
        await openFromMenu(page, 'Informes')
        await chooseOption(page, page, 'Vía', track)
        await page.getByRole('button', {name: 'Consultar'}).click()
        await expect(page.getByLabel('Resumen del avance')).toBeVisible()
        const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', {name: 'Excel'}).click()])
        expect(file.suggestedFilename()).toMatch(/\.xlsx$/)

        await openFromMenu(page, 'Activos')
        await page.getByRole('textbox', {name: 'Nombre'}).fill(SECTION.name)
        await page.getByRole('button', {name: `Desactivar ${SECTION_LABEL}`}).click()
        await page.getByRole('dialog', {name: `Desactivar ${SECTION_LABEL}`}).getByRole('button', {name: 'Desactivar'}).click()
        await expect(page.getByText(`Desactivado ${SECTION_LABEL}`)).toBeVisible()
    })

    test('el panel y el mapa dicen el paquete y la vía por su nombre, en las dos aplicaciones', async ({page, context, playwright}) => {
        test.setTimeout(150_000)
        const named = `${PACKAGE_NAME} · ${TRACK_NAME}`
        const configuration = await apiAs(playwright, 'config.responsable')
        const maintenance = await apiAs(playwright, 'mantenimiento.lector')
        let profile = null
        try {
            const status = await catalogueEntry(configuration, 'profile-statuses', 'E2E-OK', 'Estado de las pruebas e2e')
            profile = await configuration.post('/api/configuration/profiles', {
                profileId: `E2E-M-${SUFFIX}`, kp: '100.000', trackId: created.track.id, profileStatus: {id: status.id, code: status.code},
            })
            // El poste y los nombres llegan a mantenimiento por evento, cada uno por el suyo.
            await expect.poll(async () => (await maintenance.get(`/api/maintenance/reports/map?trackId=${created.track.id}`)).tracks
                .map((track) => [track.executionPackageName, track.trackName, track.poles.length]), {timeout: 60_000})
                .toEqual([[PACKAGE_NAME, TRACK_NAME, 1]])

            await page.goto(`/mantenimiento/mapa?executionPackageId=${created.package.id}`)
            await signIn(page, 'mantenimiento.lector')
            await expect(page.getByRole('heading', {name: 'Mapa de mantenimiento', level: 2})).toBeVisible()
            await expect(page.getByRole('list', {name: 'Vías'}).getByRole('button', {name: `Ver ${named}`})).toBeVisible()
            await expect(page.getByRole('heading', {name: named, level: 3})).toBeVisible()

            await page.goto(`/mantenimiento/panel?executionPackageId=${created.package.id}`)
            await expect(page.getByRole('list', {name: 'Avance por vía'})).toContainText(TRACK_NAME)

            const [backoffice] = await Promise.all([
                context.waitForEvent('page'),
                page.getByRole('link', {name: 'Abrir en el backoffice'}).click(),
            ])
            await expect(backoffice.getByRole('region', {name: 'Avance por via'})).toContainText(TRACK_NAME, FIRST_VISIT)
            await backoffice.close()
        } finally {
            if (profile) {
                await configuration.delete(`/api/configuration/profiles/${profile.id}`).catch(() => undefined)
            }
            await maintenance.dispose()
            await configuration.dispose()
        }
    })
})

test('quien solo lee el mantenimiento lo ve todo sin poder cambiar nada', async ({page}) => {
    await page.goto('/mantenimiento')
    await signIn(page, 'mantenimiento.lector')
    await expect(page.getByRole('heading', {name: 'Órdenes', level: 2})).toBeVisible()
    await expect(page.getByRole('button', {name: 'Nueva orden'})).toHaveCount(0)

    await openFromMenu(page, 'Activos')
    await expect(page.getByRole('button', {name: 'Nuevo tramo'})).toHaveCount(0)
    await expect(page.getByRole('button', {name: /^(Modificar|Desactivar|Reactivar) /})).toHaveCount(0)
    await openFromMenu(page, 'Turnos')
    await expect(page.getByRole('button', {name: 'Nuevo turno'})).toHaveCount(0)
    await openFromMenu(page, 'Inspecciones')
    await expect(page.getByRole('button', {name: 'Nueva inspección'})).toHaveCount(0)
    await openFromMenu(page, 'Defectos')
    await expect(page.getByRole('button', {name: 'Nuevo defecto'})).toHaveCount(0)
    await openFromMenu(page, 'Equipos')
    await expect(page.getByRole('button', {name: 'Nuevo equipo'})).toHaveCount(0)
})
