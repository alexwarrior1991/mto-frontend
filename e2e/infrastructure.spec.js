import {expect, test} from '@playwright/test'
import process from 'node:process'
import {apiAs} from './api.js'
import {signIn} from './keycloak.js'

/**
 * El recorrido de la fase 2 contra la plataforma real, con un paquete, una estación y una vía de usar
 * y tirar: el alta de los tres con sus referencias, la vía buscada en su lista, su esquema y el borrado
 * de los tres, que es lógico. Necesita al menos una empresa en business-entities; la migración V19 de
 * mto-configuration siembra una.
 *
 * El esquema se mira dos veces. Primero vacío, y después con un perfil y su ménsula que
 * config.responsable pone por la API (el editor de perfiles es largo y lo prueban sus tests de vista).
 * Con el perfil se dibuja un poste, en la SPA y en el backoffice, con lo que devuelve el servicio: el
 * código, el estado, el KP y el tipo de la ménsula. Y en Perfiles, elegidos su paquete y su vía, sale con su KP en
 * km+m y abre su ficha, con su dibujo y sin anterior ni siguiente: es el único de su vía; la misma ficha, en el
 * backoffice.
 *
 * El perfil se borra al acabar. Su estado y su tipo de ménsula son entradas fijas de sus catálogos
 * (E2E-OK y E2E-PT): se crean la primera vez y se reutilizan después, porque el servicio no borra una
 * entrada que usa un perfil, aunque el perfil esté borrado.
 *
 * Aparte, un punto de acceso a la vía (el maestro de V28 de mto-configuration) se da de alta en pantalla
 * en una vía de usar y tirar que se pone por la API, sale en su lista en la SPA y en el backoffice, y se
 * borra; la vía y su paquete se quitan al acabar.
 *
 * Y una vía de usar y tirar con algo colgando (un perfil con su ménsula y un punto de acceso, puestos por
 * la API): «Borrar» no la borra y el aviso es el detalle del servicio, que dice qué cuelga; «Borrar la vía
 * entera», con su nombre escrito, se la lleva con todo lo suyo. Solo en la SPA: el backoffice lo prueban
 * sus tests de vista.
 *
 * Y el mapa cartográfico: una vía de usar y tirar con tres perfiles con sus coordenadas, puestos por la API,
 * se dibuja en Infraestructura > Mapa, elegido su paquete, y su lista dice «3 de 3 postes»; lo mismo en el
 * backoffice, en la misma ruta. Sus perfiles, su vía y su paquete se quitan al acabar. Si el
 * mto-configuration levantado es anterior al mapa (no tiene GET /tracks/map), el caso se salta.
 */

const SUFFIX = Date.now().toString(36).toUpperCase()
const BACKOFFICE_URL = process.env.E2E_BACKOFFICE_URL ?? 'http://localhost:8085'
// La primera visita al backoffice pasa por Keycloak y crea la sesión de Vaadin.
const FIRST_VISIT = {timeout: 60_000}
/** El perfil del esquema, con lo que el dibujo escribe de él. */
const PROFILE = {code: `E2E-P-${SUFFIX}`, kp: '12.345', status: 'E2E-OK', armType: 'E2E-PT'}
// El KP, como en el layout: kilómetro y metros.
const DRAWN = [PROFILE.code, PROFILE.status, '0+012.345', PROFILE.armType]

function menu(page) {
    return page.getByRole('navigation', {name: 'Menú principal'})
}

/** Cambia de maestro por el menú, sin recargar: el token vive en memoria. */
async function openMaster(page, title) {
    const link = menu(page).getByRole('link', {name: title, exact: true})
    if (!(await link.isVisible())) {
        await menu(page).getByRole('button', {name: 'Infraestructura'}).click()
    }
    await link.click()
    await expect(page.getByRole('heading', {name: title})).toBeVisible()
}

async function choose(page, dialog, label, option) {
    await dialog.getByRole('combobox', {name: label}).fill(option)
    await page.getByRole('option', {name: option, exact: true}).click()
}

async function deleteNamed(page, name, singular, done) {
    await page.getByRole('textbox', {name: 'Buscar'}).fill(name)
    await page.getByRole('button', {name: `Borrar ${name}`}).click()
    await page.getByRole('dialog', {name: `Borrar ${singular} ${name}`}).getByRole('button', {name: 'Borrar'}).click()
    await expect(page.getByText(`${done} ${name}`)).toBeVisible()
    await expect(page.getByRole('cell', {name, exact: true})).toHaveCount(0)
}

/** La entrada de un catálogo con ese código: la de una pasada anterior o, la primera vez, una nueva. */
async function catalogueEntry(api, catalogue, code, description) {
    const entries = await api.get(`/api/configuration/${catalogue}`)
    return entries.find((entry) => entry.code === code)
        ?? api.post(`/api/configuration/${catalogue}`, {code, description, enabled: true})
}

/** El perfil del esquema en la vía, con su ménsula: el estado y el tipo viajan por su código. */
async function createProfile(api, trackName, code = PROFILE.code, extra = {}) {
    const [track] = (await api.post('/api/configuration/tracks/filter?page=0&size=1', {searchText: trackName})).content
    if (!track) {
        throw new Error(`La vía ${trackName} no sale en su lista`)
    }
    const status = await catalogueEntry(api, 'profile-statuses', PROFILE.status, 'Estado de las pruebas e2e')
    const armType = await catalogueEntry(api, 'cantilever-types', PROFILE.armType, 'Ménsula de las pruebas e2e')
    const profile = await api.post('/api/configuration/profiles', {
        profileId: code, kp: PROFILE.kp, trackId: track.id,
        profileStatus: {id: status.id, code: status.code},
        cantilevers: [{cantileverType: {id: armType.id, code: armType.code}}],
        ...extra,
    })
    return {track, profile}
}

test('un paquete, una estación y una vía de usar y tirar: alta, esquema vacío y con un poste, y borrado', async ({page, context, playwright}) => {
    // Con el salto al backoffice, que en su primera visita entra por Keycloak y crea su sesión.
    test.setTimeout(180_000)
    const packageName = `E2E-EP-${SUFFIX}`
    const stationName = `E2E-ST-${SUFFIX}`
    const trackName = `E2E-TR-${SUFFIX}`
    await page.goto('/infraestructura/paquetes')
    await signIn(page, 'config.responsable')
    await expect(page.getByRole('heading', {name: 'Paquetes de ejecución'})).toBeVisible()

    await page.getByRole('button', {name: 'Nuevo'}).click()
    const newPackage = page.getByRole('dialog', {name: 'Alta de paquete de ejecución'})
    await newPackage.getByRole('textbox', {name: 'Nombre'}).fill(packageName)
    await newPackage.getByRole('combobox', {name: 'Empresa'}).click()
    await page.getByRole('option').first().click()
    await newPackage.getByRole('textbox', {name: 'Longitud'}).fill('1000')
    await newPackage.getByRole('textbox', {name: 'Inicio'}).fill('01/01/2026')
    await newPackage.getByRole('textbox', {name: 'Fin'}).fill('31/12/2026')
    // El calendario de la fecha se queda abierto encima de los botones hasta salir del campo.
    await newPackage.getByRole('textbox', {name: 'Fin'}).press('Tab')
    await newPackage.getByRole('button', {name: 'Guardar'}).click()
    await expect(newPackage).toBeHidden()

    await openMaster(page, 'Estaciones')
    await page.getByRole('button', {name: 'Nuevo'}).click()
    const newStation = page.getByRole('dialog', {name: 'Alta de estación'})
    await newStation.getByRole('textbox', {name: 'Código'}).fill(stationName)
    await newStation.getByRole('textbox', {name: 'Nombre'}).fill(`Estación ${stationName}`)
    await choose(page, newStation, 'Paquete de ejecución', packageName)
    await newStation.getByRole('button', {name: 'Guardar'}).click()
    await expect(newStation).toBeHidden()
    // Elegido su paquete, la lista trae solo la suya, con su código y su nombre completo.
    await choose(page, page, 'Paquete', packageName)
    await expect(page.getByRole('table', {name: 'Estaciones'}).getByRole('row')).toHaveCount(2)
    await expect(page.getByRole('row').filter({hasText: stationName})).toContainText(`Estación ${stationName}`)

    await openMaster(page, 'Vías')
    await page.getByRole('button', {name: 'Nuevo'}).click()
    const newTrack = page.getByRole('dialog', {name: 'Alta de vía'})
    await newTrack.getByRole('textbox', {name: 'Nombre'}).fill(trackName)
    await choose(page, newTrack, 'Paquete de ejecución', packageName)
    await newTrack.getByRole('combobox', {name: 'Estaciones que atraviesa'}).fill(stationName)
    await page.getByRole('option', {name: `${stationName} (${packageName})`}).click()
    await newTrack.getByRole('button', {name: 'Guardar'}).click()
    await expect(newTrack).toBeHidden()

    // Sus filtros, en el servicio: su paquete, su estación (de las del paquete) y, todavía, sin perfiles.
    await choose(page, page, 'Paquete', packageName)
    await choose(page, page, 'Estación', `${stationName} (${packageName})`)
    await page.getByRole('combobox', {name: 'Perfiles'}).click()
    await page.getByRole('option', {name: 'Sin perfiles', exact: true}).click()
    await expect(page.getByRole('table', {name: 'Vías'}).getByRole('row')).toHaveCount(2)
    await expect(page.getByRole('cell', {name: trackName, exact: true})).toBeVisible()
    await page.getByRole('combobox', {name: 'Perfiles'}).click()
    await page.getByRole('option', {name: 'Todas', exact: true}).click()

    await page.getByRole('textbox', {name: 'Buscar'}).fill(trackName)
    await expect(page.getByRole('cell', {name: trackName, exact: true})).toBeVisible()
    await expect(page.getByRole('cell', {name: `${stationName} (${packageName})`})).toBeVisible()
    await page.getByRole('button', {name: `Esquema ${trackName}`}).click()
    const schematic = page.getByRole('dialog', {name: `Esquema · ${trackName} (${packageName})`})
    await expect(schematic.getByText('Esta vía no tiene perfiles: no hay nada que dibujar.')).toBeVisible()
    // La estación se nombra con su código y su nombre completo, como en la banda del dibujo.
    await expect(schematic).toContainText(`Estaciones: ${stationName} (Estación ${stationName})`)
    await schematic.getByRole('button', {name: 'Cerrar'}).last().click()
    await expect(schematic).toBeHidden()

    const api = await apiAs(playwright, 'config.responsable')
    let profile = null
    try {
        const created = await createProfile(api, trackName)
        profile = created.profile

        // La misma vía con su perfil: un poste, con su ménsula. El servicio vacía su caché del esquema
        // al guardar el perfil, así que lo que se ve ya es lo nuevo.
        await page.getByRole('button', {name: `Esquema ${trackName}`}).click()
        const drawn = page.getByRole('dialog', {name: `Esquema · ${trackName} (${packageName})`})
        await expect(drawn).toContainText(
            `1 perfil · 1 ménsula · 0 seccionadores · 0 aisladores · Estaciones: ${stationName} (Estación ${stationName})`)
        const drawing = drawn.getByRole('img', {name: `Esquema de la vía ${trackName}`})
        await expect(drawing.locator('[data-kind="pole"]')).toHaveCount(1)
        await expect(drawing.locator('[data-kind="arm"]')).toHaveCount(1)
        for (const text of DRAWN) {
            await expect(drawing.getByText(text, {exact: true})).toBeVisible()
        }
        await drawn.getByRole('button', {name: 'Cerrar'}).last().click()
        await expect(drawn).toBeHidden()

        // El backoffice dibuja el mismo poste. Se llega por «Abrir en el backoffice», a la misma
        // pantalla y sin volver a entrar; su botón de la fila lleva el id de la vía.
        const [backoffice] = await Promise.all([
            context.waitForEvent('page'),
            page.getByRole('link', {name: 'Abrir en el backoffice'}).click(),
        ])
        await expect(backoffice.getByRole('heading', {name: 'Vias', level: 2})).toBeVisible(FIRST_VISIT)
        expect(backoffice.url().startsWith(BACKOFFICE_URL)).toBe(true)
        // La búsqueda de la lista no tiene etiqueta, solo su texto de ayuda. El backoffice la aplica tras
        // una pausa y rehace los botones de las filas: un clic que sale antes de que llegue va a un botón
        // que el servidor ya ha quitado, y no abre nada. Por eso primero una búsqueda que no encuentra
        // nada y luego la de la vía: cuando la vía vuelve a salir, su botón es el de esa búsqueda.
        const search = backoffice.locator('input[placeholder="Buscar"]')
        await search.fill(`${trackName}-NADA`)
        await expect(backoffice.getByText('0 vias', {exact: true})).toBeVisible()
        await search.fill(trackName)
        await expect(backoffice.getByText('1 via', {exact: true})).toBeVisible()
        await backoffice.locator(`#schematic-${created.track.id}`).click()
        await expect(backoffice.locator('#schematic-summary')).toHaveText(
            `1 perfil · 1 mensula · 0 seccionadores · 0 aisladores · Estaciones: ${stationName} (Estación ${stationName})`)
        await expect(backoffice.locator(`#pole-${profile.id}`)).toHaveCount(1)
        for (const text of DRAWN) {
            await expect(backoffice.getByText(text, {exact: true})).toBeVisible()
        }
        await backoffice.close()

        // En Perfiles, por su paquete y su vía: el perfil con su KP en km+m, y su ficha, con su dibujo; es el único de su vía.
        await openMaster(page, 'Perfiles')
        await choose(page, page, 'Paquete', packageName)
        await choose(page, page, 'Vía', `${trackName} (${packageName})`)
        await expect(page.getByRole('table', {name: 'Perfiles'}).getByRole('row')).toHaveCount(2)
        await expect(page.getByRole('cell', {name: '0+012.345', exact: true})).toBeVisible()
        await page.getByRole('button', {name: `Ficha de ${PROFILE.code} (kp 0+012.345)`}).click()
        const sheet = page.getByRole('dialog', {name: `Perfil ${PROFILE.code} · KP 0+012.345`})
        await expect(sheet).toContainText('Perfil 1 de 1 de la vía')
        await expect(sheet.getByRole('img', {name: `Sección del perfil ${PROFILE.code}`})).toBeVisible()
        await expect(sheet.getByRole('button', {name: 'Perfil anterior'})).toBeDisabled()
        await expect(sheet.getByRole('button', {name: 'Perfil siguiente'})).toBeDisabled()
        await expect(sheet.getByRole('table', {name: 'Datos del perfil'})).toContainText(PROFILE.status)
        await expect(sheet.getByRole('table', {name: 'Ménsulas'})).toContainText(PROFILE.armType)
        await sheet.getByRole('button', {name: 'Cerrar'}).last().click()
        await expect(sheet).toBeHidden()

        // La misma ficha en el backoffice, desde su lista de perfiles (buscado por su código, que es único).
        const [profiles] = await Promise.all([
            context.waitForEvent('page'),
            page.getByRole('link', {name: 'Abrir en el backoffice'}).click(),
        ])
        await expect(profiles.getByRole('heading', {name: 'Perfiles', level: 2})).toBeVisible(FIRST_VISIT)
        const profileSearch = profiles.locator('input[placeholder="Buscar"]')
        await profileSearch.fill(`${PROFILE.code}-NADA`)
        await expect(profiles.getByText('0 perfiles', {exact: true})).toBeVisible()
        await profileSearch.fill(PROFILE.code)
        await expect(profiles.getByText('1 perfil', {exact: true})).toBeVisible()
        await expect(profiles.getByText('0+012.345', {exact: true})).toBeVisible()
        await profiles.locator(`#sheet-${profile.id}`).click()
        await expect(profiles.getByText(`Perfil ${PROFILE.code} · KP 0+012.345`, {exact: true})).toBeVisible()
        await expect(profiles.locator('#profile-sheet-position')).toHaveText('1 / 1')
        await expect(profiles.locator('#profile-sheet-previous')).toBeDisabled()
        await expect(profiles.locator('#profile-sheet-next')).toBeDisabled()
        await expect(profiles.locator('#profile-sheet-drawing svg')).toHaveAttribute('aria-label', `Seccion del perfil ${PROFILE.code}`)
        await expect(profiles.locator('#profile-sheet-cantilevers')).toContainText(PROFILE.armType)
        await profiles.close()
        await openMaster(page, 'Vías')
    } finally {
        if (profile) {
            await api.delete(`/api/configuration/profiles/${profile.id}`)
        }
        await api.dispose()
    }

    await deleteNamed(page, trackName, 'vía', 'Borrada')
    await openMaster(page, 'Estaciones')
    await deleteNamed(page, stationName, 'estación', 'Borrada')
    await openMaster(page, 'Paquetes de ejecución')
    await deleteNamed(page, packageName, 'paquete de ejecución', 'Borrado')
})

test('un punto de acceso de usar y tirar: alta en pantalla en su vía, en la lista de las dos aplicaciones, y borrado', async ({page, context, playwright}) => {
    test.setTimeout(180_000)
    const packageName = `E2E-AEP-${SUFFIX}`
    const trackName = `E2E-ATR-${SUFFIX}`
    const accessName = `E2E-AP-${SUFFIX}`
    const api = await apiAs(playwright, 'config.responsable')
    const created = {}
    try {
        const [company] = await api.get('/api/configuration/business-entities')
        created.package = await api.post('/api/configuration/execution-packages', {
            name: packageName, companyId: company.id, length: 1000, startDate: '2026-01-01', endDate: '2026-12-31', initialPackage: false,
            enabled: true, tracks: null, stations: null,
        })
        created.track = await api.post('/api/configuration/tracks', {
            name: trackName, executionPackageId: created.package.id, stationIds: [], enabled: true, profiles: null,
        })

        await page.goto('/infraestructura/accesos')
        await signIn(page, 'config.responsable')
        await expect(page.getByRole('heading', {name: 'Accesos a vía'})).toBeVisible()
        await page.getByRole('button', {name: 'Nuevo'}).click()
        const editor = page.getByRole('dialog', {name: 'Alta de acceso a vía'})
        await editor.getByRole('textbox', {name: 'Nombre'}).fill(accessName)
        await choose(page, editor, 'Vía', `${trackName} (${packageName})`)
        // Tipo y lado no se escriben: se elige su opción.
        await editor.getByRole('combobox', {name: 'Tipo'}).click()
        await page.getByRole('option', {name: 'Acceso preparado', exact: true}).click()
        await editor.getByRole('combobox', {name: 'Lado'}).click()
        await page.getByRole('option', {name: 'Izquierda', exact: true}).click()
        await editor.getByRole('textbox', {name: 'KP (m)'}).fill('900.1')
        await editor.getByRole('button', {name: 'Guardar'}).click()
        await expect(editor).toBeHidden()

        // Se encuentra eligiendo su paquete y una de sus vías, y su KP va en km+m.
        await choose(page, page, 'Paquete', packageName)
        await choose(page, page, 'Vía', `${trackName} (${packageName})`)
        await expect(page.getByRole('table', {name: 'Accesos a vía'}).getByRole('row')).toHaveCount(2)
        const row = page.getByRole('row').filter({hasText: accessName})
        await expect(row).toContainText(`${trackName} (${packageName})`)
        await expect(row).toContainText('Acceso preparado')
        await expect(row.getByRole('cell', {name: '0+900.1', exact: true})).toBeVisible()

        // El mismo punto en la lista del backoffice, a la que lleva «Abrir en el backoffice».
        const [backoffice] = await Promise.all([
            context.waitForEvent('page'),
            page.getByRole('link', {name: 'Abrir en el backoffice'}).click(),
        ])
        const search = backoffice.locator('input[placeholder="Buscar"]')
        await expect(search).toBeVisible(FIRST_VISIT)
        expect(backoffice.url().startsWith(BACKOFFICE_URL)).toBe(true)
        await search.fill(accessName)
        await expect(backoffice.getByText(accessName, {exact: true})).toBeVisible()
        await expect(backoffice.getByText('0+900.1', {exact: true})).toBeVisible()
        await backoffice.close()

        await deleteNamed(page, accessName, 'acceso a vía', 'Borrado')
    } finally {
        for (const [path, entry] of [['tracks', created.track], ['execution-packages', created.package]]) {
            if (entry) {
                await api.delete(`/api/configuration/${path}/${entry.id}`).catch(() => undefined)
            }
        }
        await api.dispose()
    }
})

test('una vía con algo colgando no se borra, y «Borrar la vía entera» se la lleva con su perfil y su punto de acceso', async ({page, playwright}) => {
    test.setTimeout(120_000)
    const packageName = `E2E-WEP-${SUFFIX}`
    const trackName = `E2E-WTR-${SUFFIX}`
    const api = await apiAs(playwright, 'config.responsable')
    const created = {}
    // Lo que ya se borró responde 404: la limpieza no falla por eso.
    const remove = (path, entry) => (entry ? api.delete(`/api/configuration/${path}/${entry.id}`).catch(() => undefined) : undefined)
    try {
        const [company] = await api.get('/api/configuration/business-entities')
        created.package = await api.post('/api/configuration/execution-packages', {
            name: packageName, companyId: company.id, length: 1000, startDate: '2026-01-01', endDate: '2026-12-31', initialPackage: false,
            enabled: true, tracks: null, stations: null,
        })
        created.track = await api.post('/api/configuration/tracks', {
            name: trackName, executionPackageId: created.package.id, stationIds: [], enabled: true, profiles: null,
        })
        created.profile = (await createProfile(api, trackName, `E2E-WP-${SUFFIX}`)).profile
        created.accessPoint = await api.post('/api/configuration/track-access-points', {
            name: `E2E-WAP-${SUFFIX}`, trackId: created.track.id, kp: 900.1, kind: 'PREPARED_ACCESS', side: 'LEFT',
            roadRailAccess: true, enabled: true,
        })

        await page.goto('/infraestructura/vias')
        await signIn(page, 'config.responsable')
        await expect(page.getByRole('heading', {name: 'Vías'})).toBeVisible()
        await page.getByRole('textbox', {name: 'Buscar'}).fill(trackName)
        const cell = page.getByRole('cell', {name: trackName, exact: true})
        await expect(cell).toBeVisible()

        // El borrado normal: el servicio no borra nada y dice qué cuelga y cuánto.
        await page.getByRole('button', {name: `Borrar ${trackName}`, exact: true}).click()
        const confirm = page.getByRole('dialog', {name: `Borrar vía ${trackName}`})
        await expect(confirm).toContainText('para borrarla con todo lo suyo está «Borrar la vía entera»')
        await confirm.getByRole('button', {name: 'Borrar', exact: true}).click()
        await expect(page.getByText(/No se puede borrar la vía: tiene 1 perfil y 1 punto de acceso\./)).toBeVisible()
        await expect(confirm).toBeHidden()
        await expect(cell).toBeVisible()

        // La vía entera: el botón no se activa hasta escribir su nombre.
        await page.getByRole('button', {name: `Borrar la vía entera ${trackName}`, exact: true}).click()
        const whole = page.getByRole('dialog', {name: `Borrar la vía entera ${trackName}`})
        await expect(whole).toContainText('No se puede deshacer.')
        const button = whole.getByRole('button', {name: 'Borrar la vía entera', exact: true})
        await expect(button).toBeDisabled()
        await whole.getByRole('textbox', {name: 'Escribe el nombre de la vía para confirmar'}).fill(trackName)
        await expect(button).toBeEnabled()
        await button.click()
        await expect(page.getByText(`Borrada la vía entera ${trackName}`)).toBeVisible()
        await expect(whole).toBeHidden()
        await expect(cell).toHaveCount(0)

        // Lo suyo se fue con ella: ni el perfil ni el punto de acceso se pueden leer ya.
        for (const [path, entry] of [['tracks', created.track], ['profiles', created.profile], ['track-access-points', created.accessPoint]]) {
            await expect(api.get(`/api/configuration/${path}/${entry.id}`)).rejects.toThrow(/: 404 /)
        }
    } finally {
        // En el orden que el servicio acepta, por si la prueba se quedó a medias.
        await remove('profiles', created.profile)
        await remove('track-access-points', created.accessPoint)
        await remove('tracks', created.track)
        await remove('execution-packages', created.package)
        await api.dispose()
    }
})

test('el mapa cartográfico: una vía con tres postes con coordenadas se dibuja en las dos aplicaciones', async ({page, context, playwright}) => {
    test.setTimeout(120_000)
    const packageName = `E2E-GEP-${SUFFIX}`
    const trackName = `E2E-GTR-${SUFFIX}`
    const api = await apiAs(playwright, 'config.responsable')
    const created = {profiles: []}
    const remove = (path, entry) => (entry ? api.delete(`/api/configuration/${path}/${entry.id}`).catch(() => undefined) : undefined)
    try {
        // Un servicio anterior al mapa no tiene esta ruta: nada que recorrer.
        const available = await api.get('/api/configuration/tracks/map?trackId=0').then(() => true, () => false)
        test.skip(!available, 'mto-configuration no tiene todavía GET /tracks/map')

        const [company] = await api.get('/api/configuration/business-entities')
        created.package = await api.post('/api/configuration/execution-packages', {
            name: packageName, companyId: company.id, length: 1000, startDate: '2026-01-01', endDate: '2026-12-31', initialPackage: false,
            enabled: true, tracks: null, stations: null,
        })
        created.track = await api.post('/api/configuration/tracks', {
            name: trackName, executionPackageId: created.package.id, stationIds: [], enabled: true, profiles: null,
        })
        // Tres postes seguidos, a unos 45 m uno de otro.
        const poles = [['100.000', 41.1608, -8.6285], ['145.000', 41.1604, -8.6284], ['190.000', 41.16, -8.6283]]
        for (const [index, [kp, latitude, longitude]] of poles.entries()) {
            created.profiles.push((await createProfile(api, trackName, `E2E-G${index + 1}-${SUFFIX}`, {kp, latitude, longitude})).profile)
        }
        // El servicio las guarda y las devuelve como números.
        expect(created.profiles[0]).toMatchObject({latitude: 41.1608, longitude: -8.6285})

        await page.goto(`/infraestructura/mapa?executionPackageId=${created.package.id}`)
        await signIn(page, 'config.responsable')
        await expect(page.getByRole('heading', {name: 'Mapa', exact: true})).toBeVisible()
        await expect(page.getByRole('region', {name: 'Mapa de la catenaria'})).toBeVisible()
        const tracks = page.getByRole('list', {name: 'Vías'})
        await expect(tracks.getByRole('listitem')).toHaveCount(1)
        await expect(tracks.getByRole('listitem')).toContainText(trackName)
        await expect(tracks.getByRole('listitem')).toContainText('3 de 3 postes')
        await expect(page.getByLabel('Resumen del mapa')).toHaveText('1 vía · 3 de 3 postes situados')
        // La línea de la vía está dibujada, y su fila la encuadra.
        await expect(page.locator('.mto-geomap path.mto-geomap-line')).toHaveCount(1)
        await tracks.getByRole('button').click()
        // Un poste se busca desde la lista y abre su ficha, con sus coordenadas.
        await page.getByRole('combobox', {name: 'Buscar un poste'}).click()
        await page.getByRole('option', {name: new RegExp(`^E2E-G2-${SUFFIX}`)}).click()
        await page.getByRole('region', {name: 'Mapa de la catenaria'}).getByRole('button', {name: 'Ficha', exact: true}).click()
        const sheet = page.getByRole('dialog', {name: new RegExp(`^Perfil E2E-G2-${SUFFIX}`)})
        await expect(sheet).toContainText('41.160400, -8.628400')
        await sheet.getByRole('button', {name: 'Cerrar'}).last().click()

        // El mismo mapa en el backoffice, en la misma ruta y con su paquete.
        const [backoffice] = await Promise.all([
            context.waitForEvent('page'),
            page.getByRole('link', {name: 'Abrir en el backoffice'}).click(),
        ])
        await expect(backoffice.getByRole('region', {name: 'Mapa de la catenaria'})).toBeVisible(FIRST_VISIT)
        expect(backoffice.url().startsWith(`${BACKOFFICE_URL}/infraestructura/mapa`)).toBe(true)
        expect(backoffice.url()).toContain(`executionPackageId=${created.package.id}`)
        await expect(backoffice.getByText(trackName, {exact: true}).first()).toBeVisible()
        await expect(backoffice.getByText('3 de 3 postes', {exact: true})).toBeVisible()
        await backoffice.close()
    } finally {
        for (const profile of created.profiles) {
            await remove('profiles', profile)
        }
        await remove('tracks', created.track)
        await remove('execution-packages', created.package)
        await api.dispose()
    }
})
