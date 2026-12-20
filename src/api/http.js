import {CORRELATION_HEADER, newCorrelationId} from './correlation.js'
import {parseJsonExact} from './decimals.js'
import {decodeErrorResponse, NetworkError, SessionExpiredError, TokenRejectedError, UnansweredError} from './errors.js'

/**
 * La unica puerta hacia la API. El navegador solo llama a /api de su mismo origen: en desarrollo lo
 * reenvia el proxy de Vite al gateway y en el contenedor, nginx. Nunca se llama a la URL del gateway.
 *
 * http.js no conoce OIDC: el token le llega con configureHttp, que llama bootstrap al arrancar (y cada
 * test, con un token falso). Asi esta capa sigue siendo JavaScript puro.
 */

const API_PREFIX = '/api/'

/**
 * El plazo de una llamada, de mandarla a acabar de leer su respuesta. 20 s, el read-timeout del backoffice
 * hacia el gateway: por encima de los 15 s que el gateway espera a un servicio, para que su 503 o su 504
 * (que dicen si la peticion llego a salir) lleguen antes. Si vence, la peticion salio y nadie ha contestado:
 * UnansweredError, que se dice como ese 504 («no se sabe si la operación se hizo»), no como la red caida.
 */
export const DEFAULT_TIMEOUT_MS = 20_000

/**
 * El plazo de lo que mueve un fichero (una descarga, la subida de una importacion de hasta 20 MB): con una
 * conexion lenta, 20 s no dan para pasarlo, y lo que tarda es el fichero, no el servicio. Dos minutos: un
 * limite contra lo que no acaba nunca, no una medida de lo que deberia tardar.
 */
export const FILE_TIMEOUT_MS = 120_000

let dependencies = {
    getAccessToken: async () => null,
    renewAccessToken: async () => null,
    onSessionExpired: () => {
    },
}

export function configureHttp(next) {
    dependencies = {...dependencies, ...next}
}

/**
 * Llama a la API con el token de la persona y un X-Correlation-Id nuevo.
 *
 * @param {string} path ruta publica, siempre bajo /api/ (por ejemplo /api/stock/materials)
 * @param {object} [options]
 * @param {string} [options.method] GET por defecto
 * @param {object} [options.query] parametros; un array repite la clave (sort=a,asc&sort=b,desc) y lo vacio no viaja
 * @param {*} [options.json] cuerpo que se manda como JSON (o con contentType, como merge-patch)
 * @param {BodyInit} [options.body] cuerpo tal cual (FormData para un multipart)
 * @param {string} [options.contentType] Content-Type del cuerpo JSON (application/merge-patch+json)
 * @param {'json'|'blob'|'text'|'none'} [options.responseType] json por defecto; blob devuelve {blob, headers}
 * @param {string} [options.prefer] la cabecera Prefer (respond-async, wait=5)
 * @param {boolean} [options.withStatus] devuelve {status, body}: un 202 y un 200 traen cuerpos distintos
 * @param {AbortSignal} [options.signal] cancela la llamada (React Query): sale su AbortError, que no es un fallo
 * @param {number|null} [options.timeoutMs] el plazo de cada intento, DEFAULT_TIMEOUT_MS por defecto; null o 0, sin plazo
 */
export async function apiFetch(path, options = {}) {
    const url = buildUrl(path, options.query)
    const method = (options.method ?? 'GET').toUpperCase()
    const operation = `${method} ${url.pathname}`

    const token = await tokenFrom(dependencies.getAccessToken, operation)
    if (!token) {
        throw sessionExpired(operation, null)
    }

    let attempt = await send(url, method, token, options)
    try {
        if (attempt.response.status === 401) {
            // El token ha caducado o el servicio lo rechaza: se renueva una vez y se repite la llamada,
            // con un X-Correlation-Id nuevo porque es otra llamada (y con su plazo entero).
            attempt.deadline.done()
            const renewed = await tokenFrom(dependencies.renewAccessToken, operation)
            if (!renewed) {
                throw sessionExpired(operation, attempt.correlationId)
            }
            attempt = await send(url, method, renewed, options)
            if (attempt.response.status === 401) {
                const {problem, body, correlationId} = await decodeErrorResponse(attempt.response, {
                    correlationId: attempt.correlationId,
                    operation,
                })
                throw new TokenRejectedError(401, {problem, body, correlationId, operation})
            }
        }

        if (!attempt.response.ok) {
            throw await decodeErrorResponse(attempt.response, {correlationId: attempt.correlationId, operation})
        }
        const current = attempt
        // El plazo tambien cubre leer el cuerpo. Si vence a mitad, o la respuesta se corta sin acabar, la
        // peticion ya se hizo y no se sabe con que resultado: no es la red caida de antes de salir.
        const cut = (cause) => {
            current.deadline.check(operation, current.correlationId, cause)
            if (options.signal?.aborted || cause?.name === 'AbortError') {
                return cause
            }
            return new UnansweredError(0, {correlationId: current.correlationId, operation, cause})
        }
        const body = await readBody(attempt.response, options.responseType ?? 'json', operation, cut)
        // Quien manda Prefer: respond-async necesita saber si le contestaron lo de siempre (200) o la operación (202).
        return options.withStatus ? {status: attempt.response.status, body} : body
    } catch (error) {
        // Tambien el cuerpo de un error: si el plazo vence mientras se lee, lo que falla es la lectura.
        attempt.deadline.check(operation, attempt.correlationId, error)
        throw error
    } finally {
        attempt.deadline.done()
    }
}

/**
 * El plazo de un intento y la cancelacion de quien llama, en una sola señal para fetch. Son dos cosas
 * distintas al terminar: si vence el plazo, nadie contesto (UnansweredError, que se avisa); si cancela quien
 * llama (React Query, al desmontarse la pantalla o cambiar la consulta), sale su AbortError, que no se avisa.
 */
function startDeadline(options) {
    const controller = new AbortController()
    const timeoutMs = options.timeoutMs === undefined ? DEFAULT_TIMEOUT_MS : options.timeoutMs
    const outer = options.signal
    let timedOut = false
    const forward = () => controller.abort(outer.reason)
    const timer = timeoutMs > 0
        ? setTimeout(() => {
            timedOut = true
            controller.abort(new DOMException(`Sin respuesta en ${timeoutMs} ms`, 'TimeoutError'))
        }, timeoutMs)
        : null
    if (outer?.aborted) {
        forward()
    } else {
        outer?.addEventListener('abort', forward, {once: true})
    }
    return {
        signal: controller.signal,
        /** Si el plazo vencio, lanza el UnansweredError de esta llamada, con la referencia que se mando. */
        check(operation, correlationId, cause) {
            if (timedOut && !outer?.aborted) {
                throw new UnansweredError(0, {correlationId, operation, cause})
            }
        },
        done() {
            clearTimeout(timer)
            outer?.removeEventListener('abort', forward)
        },
    }
}

/** La URL de una llamada: solo rutas /api/ del mismo origen, con la query ya codificada. */
export function buildUrl(path, query) {
    if (typeof path !== 'string' || !path.startsWith(API_PREFIX)) {
        throw new Error(`Solo se llama a la API del mismo origen (/api/...): ${path}`)
    }
    const url = new URL(path, window.location.origin)
    for (const [key, value] of Object.entries(query ?? {})) {
        for (const item of Array.isArray(value) ? value : [value]) {
            if (item === undefined || item === null || item === '') {
                continue
            }
            if (item instanceof Date) {
                throw new Error(`Una fecha viaja como texto ISO (api/dates.js), no como Date: ${key}`)
            }
            url.searchParams.append(key, String(item))
        }
    }
    return url
}

async function send(url, method, token, options) {
    const correlationId = newCorrelationId()
    const headers = new Headers({
        Authorization: `Bearer ${token}`,
        [CORRELATION_HEADER]: correlationId,
        Accept: acceptFor(options.responseType ?? 'json'),
    })
    if (options.prefer) {
        // RFC 7240: respond-async y wait=N, que mto-maintenance atiende al generar tareas. El gateway lo reenvía.
        headers.set('Prefer', options.prefer)
    }
    let body = options.body
    if (options.json !== undefined) {
        headers.set('Content-Type', options.contentType ?? 'application/json')
        body = JSON.stringify(options.json)
    } else if (options.contentType) {
        headers.set('Content-Type', options.contentType)
    }
    const operation = `${method} ${url.pathname}`
    const deadline = startDeadline(options)
    try {
        const response = await fetch(url, {
            method,
            headers,
            body,
            signal: deadline.signal,
            credentials: 'omit',
            cache: 'no-store',
        })
        return {response, correlationId, deadline}
    } catch (error) {
        deadline.done()
        // El plazo vencido no es la red caida: la peticion se mando y pudo llegar. No se sabe si se hizo.
        deadline.check(operation, correlationId, error)
        if (options.signal?.aborted || error?.name === 'AbortError') {
            throw error
        }
        // fetch falla antes del plazo y sin respuesta: no hay red, no se resuelve el nombre o el servidor de
        // esta aplicacion rechaza la conexion. No llego a salir, y vale reintentar.
        throw new NetworkError(0, {correlationId, operation, cause: error})
    }
}

/**
 * El token, o null si no hay sesion con la que pedirlo. Si pedirlo falla (Keycloak no contesta al
 * renovar), no es una sesion caducada: es no haber podido contactar, y vale reintentar.
 */
async function tokenFrom(source, operation) {
    try {
        return await source()
    } catch (error) {
        throw new NetworkError(0, {operation, cause: error})
    }
}

function sessionExpired(operation, correlationId) {
    dependencies.onSessionExpired()
    return new SessionExpiredError(401, {operation, correlationId})
}

function acceptFor(responseType) {
    if (responseType === 'json') {
        return 'application/json, application/problem+json'
    }
    if (responseType === 'text') {
        return 'text/plain, */*'
    }
    return '*/*'
}

async function readBody(response, responseType, operation, cut) {
    if (responseType === 'none') {
        return null
    }
    const received = async (read) => {
        try {
            return await read()
        } catch (cause) {
            throw cut(cause)
        }
    }
    if (responseType === 'blob') {
        return {blob: await received(() => response.blob()), headers: response.headers}
    }
    const text = await received(() => response.text())
    if (responseType === 'text') {
        return text
    }
    if (!text.trim()) {
        // 202 y 204 sin cuerpo.
        return null
    }
    try {
        // Un decimal de 19 cifras (una cantidad) no cabe en un Number: llega como su texto exacto.
        return parseJsonExact(text)
    } catch (error) {
        throw new Error(`${operation}: la respuesta no es JSON`, {cause: error})
    }
}
