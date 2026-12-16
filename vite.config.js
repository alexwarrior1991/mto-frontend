import react from '@vitejs/plugin-react'
import {defineConfig, loadEnv} from 'vite'

// 4200 no es un puerto cualquiera: es el redirect URI y el web origin del cliente mto-frontend en el
// realm. strictPort hace que Vite falle en vez de saltar al 4201, donde Keycloak no dejaria entrar.
const PORT = 4200

/**
 * El navegador solo habla con su origen: /api llega al gateway a traves de este proxy, sin CORS.
 *
 * Se quita Origin, que el navegador manda en cada POST, PUT, PATCH o DELETE aunque sea a su mismo
 * origen: sin el, el gateway no ve una peticion CORS y la SPA no depende de su lista de origenes. A
 * los servicios no les llega en ningun caso, porque el gateway se lo quita. La API se autentica con
 * Bearer y no con cookies, asi que quitarlo no abre nada. nginx hace lo mismo en el contenedor.
 */
export function apiProxy(target) {
    return {
        target,
        changeOrigin: true,
        configure: (proxy) => {
            proxy.on('proxyReq', (proxyRequest) => proxyRequest.removeHeader('origin'))
            // Se registra antes que el de Vite, que solo escribe si nadie lo ha hecho ya.
            proxy.on('error', (error, _request, response) => gatewayFailed(response, error))
        },
    }
}

// Los fallos de conexion en los que la peticion seguro no salio hacia el gateway.
const NEVER_SENT = new Set(['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'EHOSTUNREACH', 'ENETUNREACH', 'EHOSTDOWN'])

/**
 * Lo mismo que responde nginx cuando el gateway entero no contesta, que la SPA ya sabe leer: si no se pudo
 * ni conectar, un 503 con Retry-After (reintentar es seguro); si la conexion se corto o se quedo muda con
 * la peticion ya mandada (o no se sabe), un 504 sin Retry-After: no se sabe si la operacion se hizo.
 */
export function gatewayFailed(response, error) {
    if (!response || typeof response.writeHead !== 'function' || response.headersSent) {
        return
    }
    if (NEVER_SENT.has(error?.code)) {
        response.writeHead(503, {'Content-Type': 'application/problem+json', 'Retry-After': '5'})
        response.end(JSON.stringify({
            title: 'Service Unavailable',
            status: 503,
            detail: 'El gateway no responde.',
            service: 'mto-gateway',
        }))
        return
    }
    response.writeHead(504, {'Content-Type': 'application/problem+json'})
    response.end(JSON.stringify({
        title: 'Gateway Timeout',
        status: 504,
        detail: 'El gateway no ha contestado. No se sabe si la operacion se hizo.',
        service: 'mto-gateway',
    }))
}

export default defineConfig(({mode}) => {
    // MTO_DEV_GATEWAY_URL y no MTO_GATEWAY_URL: esa la lee compose para el contenedor, y dentro del
    // contenedor localhost es el propio nginx.
    const env = loadEnv(mode, process.cwd(), 'MTO_')
    const proxy = {'/api': apiProxy(env.MTO_DEV_GATEWAY_URL || 'http://localhost:8090')}

    return {
        plugins: [react()],
        server: {host: 'localhost', port: PORT, strictPort: true, proxy},
        preview: {host: 'localhost', port: PORT, strictPort: true, proxy},
        build: {
            rolldownOptions: {
                output: {
                    // Las librerias van en sus propios ficheros: cambian mucho menos que la aplicacion y
                    // el navegador las conserva en cache de un despliegue a otro.
                    codeSplitting: {
                        groups: [
                            {name: 'react', test: /node_modules[\\/](react|react-dom|scheduler|react-router)[\\/]/, priority: 30},
                            {name: 'mantine', test: /node_modules[\\/](@mantine|@floating-ui|@tabler)[\\/]/, priority: 20},
                            {name: 'vendor', test: /node_modules[\\/]/, priority: 10},
                        ],
                    },
                },
            },
        },
        test: {
            environment: 'jsdom',
            environmentOptions: {jsdom: {url: `http://localhost:${PORT}/`}},
            setupFiles: ['./src/test/setup.js'],
            include: ['src/**/*.test.{js,jsx}'],
            css: false,
            restoreMocks: true,
            unstubGlobals: true,
            testTimeout: 15000,
        },
    }
})
