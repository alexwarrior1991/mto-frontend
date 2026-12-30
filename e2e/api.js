import process from 'node:process'

/**
 * Lo que una prueba necesita y no recorre en pantalla, puesto por la API y quitado al acabar: lo que su
 * usuario no puede crear (la vía del recorrido de mantenimiento) o lo que ya prueban los tests de vista
 * (el perfil del esquema de una vía). Así la prueba vale en una plataforma recién levantada, que no trae
 * datos de infraestructura (en el CI, la de cada pasada).
 *
 * - El token se pide por password grant con un usuario de desarrollo: el cliente mto-frontend lo
 *   admite en el realm local (mto-realm-local.json), nunca en el de referencia. Se pide desde Node y a
 *   localhost, sin depender del fichero hosts: el `iss` lo fija el --hostname de Keycloak, así que el
 *   token es el mismo que recibe el navegador.
 * - Las llamadas van a /api por el origen de la SPA (nginx y el gateway), como las haría ella.
 */

const BASE_URL = process.env.E2E_BASE_URL ?? 'http://localhost:4200'
const KEYCLOAK_URL = process.env.E2E_KEYCLOAK_URL ?? 'http://localhost:8082'
const PASSWORD = process.env.E2E_PASSWORD ?? 'local'

/**
 * Un cliente de /api con el token de un usuario de desarrollo. Cada llamada que no sale bien lanza
 * con su estado y su cuerpo. Se cierra con dispose().
 *
 * @param {object} playwright el fixture `playwright`, que también tienen beforeAll y afterAll
 * @param {string} username
 */
export async function apiAs(playwright, username) {
    const keycloak = await playwright.request.newContext()
    let token
    try {
        const response = await keycloak.post(`${KEYCLOAK_URL}/realms/mto/protocol/openid-connect/token`, {
            form: {grant_type: 'password', client_id: 'mto-frontend', username, password: PASSWORD},
        })
        if (!response.ok()) {
            throw new Error(`Keycloak no da token a ${username}: ${response.status()} ${await response.text()}`)
        }
        token = (await response.json()).access_token
    } finally {
        await keycloak.dispose()
    }

    const api = await playwright.request.newContext({baseURL: BASE_URL, extraHTTPHeaders: {Authorization: `Bearer ${token}`}})
    const call = async (method, path, data, contentType = null) => {
        const response = await api.fetch(path, {method, data, headers: contentType ? {'Content-Type': contentType} : undefined})
        const text = await response.text()
        if (!response.ok()) {
            throw new Error(`${method} ${path}: ${response.status()} ${text}`)
        }
        return text ? JSON.parse(text) : null
    }
    return {
        get: (path) => call('GET', path),
        post: (path, data) => call('POST', path, data),
        // Los catálogos de mto-stock se modifican enteros: así se retira lo que no se puede borrar.
        put: (path, data) => call('PUT', path, data),
        // Las modificaciones de mto-maintenance y mto-resources son merge-patch, con la versión leída.
        patch: (path, data) => call('PATCH', path, data, 'application/merge-patch+json'),
        delete: (path) => call('DELETE', path),
        dispose: () => api.dispose(),
    }
}

/**
 * La entrada de un catálogo de mto-configuration con ese código: la de una pasada anterior o, la primera vez, una nueva. No se
 * borra al acabar: el servicio no quita una entrada que usa un perfil, aunque el perfil esté borrado.
 */
export async function catalogueEntry(api, catalogue, code, description) {
    const entries = await api.get(`/api/configuration/${catalogue}`)
    return entries.find((entry) => entry.code === code)
        ?? api.post(`/api/configuration/${catalogue}`, {code, description, enabled: true})
}

/**
 * Un usuario de usar y tirar en Keycloak, dado de alta por mto-users (usuarios.responsable): el de una persona de
 * mto-resources que dirige una unidad, que tiene que tener un usuario que exista en el realm. Nunca entra en
 * ninguna aplicación, así que el ámbito por EP de mantenimiento y de producción, que limita a la persona del
 * token, no le toca. El nombre va en minúsculas (Keycloak los guarda así) y nunca empieza por service-account-.
 *
 * @param {object} users el cliente de apiAs(playwright, 'usuarios.responsable')
 * @returns {Promise<{id: string, username: string}>}
 */
export function createRealmUser(users, username, {firstName = 'E2E', lastName = 'E2E'} = {}) {
    return users.post('/api/users', {username: username.toLowerCase(), firstName, lastName, enabled: true, emailVerified: false})
}

/** Borra los usuarios de usar y tirar; el que ya no esté no es un fallo. */
export async function deleteRealmUsers(playwright, users) {
    if (users.length === 0) {
        return
    }
    const api = await apiAs(playwright, 'usuarios.responsable')
    try {
        for (const user of users) {
            if (user?.id) {
                await api.delete(`/api/users/${encodeURIComponent(user.id)}`).catch(() => undefined)
            }
        }
    } finally {
        await api.dispose()
    }
}
