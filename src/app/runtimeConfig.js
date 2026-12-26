/**
 * La configuracion de cada entorno se lee al arrancar de /config.json. En el contenedor la genera
 * nginx desde sus variables de entorno; en desarrollo es public/config.json. Asi una misma imagen
 * sirve para todos los entornos y nada del entorno queda dentro del bundle.
 *
 * La base de la API no se configura: es siempre /api del mismo origen.
 */
export async function loadRuntimeConfig(fetchImpl = fetch) {
    const response = await fetchImpl('/config.json', {cache: 'no-store'})
    if (!response.ok) {
        throw new Error(`/config.json ha respondido ${response.status}`)
    }
    return validateRuntimeConfig(await response.json())
}

export function validateRuntimeConfig(raw) {
    const authority = raw?.oidc?.authority
    const clientId = raw?.oidc?.clientId
    if (!isHttpUrl(authority)) {
        throw new Error('config.json: oidc.authority tiene que ser la URL http(s) del realm de Keycloak')
    }
    if (typeof clientId !== 'string' || !clientId.trim()) {
        throw new Error('config.json: falta oidc.clientId')
    }
    return Object.freeze({
        oidc: Object.freeze({authority: authority.trim().replace(/\/+$/, ''), clientId: clientId.trim()}),
        environment: typeof raw.environment === 'string' ? raw.environment.trim() : '',
        // La raiz del backoffice, para «Abrir en el backoffice» de la barra; sin ella, la barra no lo ofrece.
        backofficeUrl: isHttpUrl(raw.backofficeUrl) ? raw.backofficeUrl.trim().replace(/\/+$/, '') : null,
        // Las teselas del mapa cartografico (infraestructura/mapa): una URL XYZ de un solo host, con {z}, {x} e
        // {y}, y su atribucion. Sin URL, o con una que no vale, el mapa se dibuja sin fondo.
        mapTiles: mapTilesOf(raw),
    })
}

function mapTilesOf(raw) {
    const url = isTilesUrl(raw.mapTilesUrl) ? raw.mapTilesUrl.trim() : null
    const attribution = typeof raw.mapTilesAttribution === 'string' ? raw.mapTilesAttribution.trim() : ''
    return Object.freeze({url, attribution: url && attribution ? attribution : null})
}

/** Una URL http(s) con sus tres huecos y ninguno más, ni {s}: la CSP solo admite su origen. */
function isTilesUrl(value) {
    return isHttpUrl(value)
        && ['{z}', '{x}', '{y}'].every((slot) => value.includes(slot))
        // Ningún otro hueco: Leaflet falla al pedir una tesela con uno que no sabe rellenar.
        && !/[{}]/.test(value.replace(/\{[zxy]\}/g, ''))
        // Los tres en la ruta, nunca en el host: el origen que entra en la CSP es uno.
        && !/[{}]/.test(value.trim().split('/')[2] ?? '')
}

function isHttpUrl(value) {
    if (typeof value !== 'string' || !value.trim()) {
        return false
    }
    try {
        const url = new URL(value.trim())
        return url.protocol === 'http:' || url.protocol === 'https:'
    } catch {
        return false
    }
}
