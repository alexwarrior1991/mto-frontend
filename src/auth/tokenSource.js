import {ErrorResponse} from 'oidc-client-ts'

/**
 * El token que usa http.js, y su renovacion.
 *
 * - Si al token le quedan menos de diez segundos, se renueva antes de llamar.
 * - Se renueva solo con el refresh token (grant refresh_token). Sin refresh token no se intenta
 *   nada: oidc-client-ts probaria con un iframe, que aqui no puede funcionar.
 * - La renovacion es de un solo vuelo: si varias llamadas la piden a la vez (una pantalla que carga
 *   tres listas justo cuando caduca el token), comparten la misma.
 * - Si Keycloak dice que no (la sesion SSO ha caducado o se ha cerrado: invalid_grant), devuelve null
 *   y http.js abre el aviso de sesion caducada.
 * - Si Keycloak no contesta o contesta otra cosa (la red, un plazo vencido, un 5xx), no es una sesion caducada: el fallo
 *   sale tal cual, http.js lo tipa como NetworkError («no se ha podido contactar») y la siguiente
 *   llamada lo vuelve a intentar con el mismo refresh token. Como en el backoffice.
 */

const MIN_REMAINING_SECONDS = 10

/**
 * Keycloak ha contestado que ese refresh token ya no vale: lo unico que es una sesion caducada.
 *
 * Solo invalid_grant, como en el backoffice. oidc-client-ts lanza ErrorResponse con cualquier
 * respuesta que traiga `error`, tambien un 500 con unknown_error o server_error, o un 401
 * invalid_client de una configuracion rota: nada de eso dice que la sesion haya caducado.
 */
function keycloakSaidNo(error) {
    return error instanceof ErrorResponse && error.error === 'invalid_grant'
}

export function createTokenSource(userManager) {
    let inFlight = null

    function renew() {
        if (!inFlight) {
            inFlight = refresh()
                .catch((error) => {
                    if (keycloakSaidNo(error)) {
                        return null
                    }
                    throw error
                })
                .finally(() => {
                    inFlight = null
                })
        }
        return inFlight
    }

    async function refresh() {
        const user = await userManager.getUser()
        if (!user?.refresh_token) {
            return null
        }
        const renewed = await userManager.signinSilent()
        return renewed?.access_token ?? null
    }

    async function get() {
        const user = await userManager.getUser()
        if (!user?.access_token) {
            return null
        }
        if (typeof user.expires_in === 'number' && user.expires_in < MIN_REMAINING_SECONDS) {
            return renew()
        }
        return user.access_token
    }

    return {get, renew}
}
