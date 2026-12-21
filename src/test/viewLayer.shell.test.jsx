import {screen, waitFor, within} from '@testing-library/react'
import {http, HttpResponse} from 'msw'
import {describe, expect, it} from 'vitest'
import {ConflictError, UnavailableError} from '../api/errors.js'
import {buildMenu} from '../app/navigation.js'
import {PAGES} from '../app/pages.js'
import {ROUTES} from '../app/routeTable.js'
import {P} from '../auth/permissions.js'
import {notifyApiError} from '../ui/errors/notifyError.js'
import {installUncaughtErrorNotices} from '../ui/errors/uncaughtErrors.js'
import {renderRoute, TEST_CONFIG} from './render.jsx'
import {server} from './server.js'
import {loginAs, sessionWith} from './session.js'

/**
 * Las pantallas del marco: Inicio, el menu, lo que pasa sin permiso, el salto a la misma pantalla en
 * el backoffice y la sesion caducada. Con la tabla de rutas real y el gateway simulado.
 */

function menu() {
    return within(screen.getByRole('navigation', {name: 'Menú principal'}))
}

describe('Inicio: quien ha entrado y con que', () => {
    it('ensena la persona, las nueve audiencias, los permisos por cliente y los roles de realm como informativos', async () => {
        const session = sessionWith([P.CONFIG_READ, P.NOTIFICATION_INBOX], {
            username: 'config.lector',
            realmRoles: ['mto-viewer'],
            aud: ['mto-configuration-api', 'mto-stock-api', 'mto-maintenance-api', 'mto-users-api', 'mto-gateway-api', 'account'],
        })
        const {container} = renderRoute('/', {session})

        expect(await screen.findByRole('heading', {name: 'Inicio'})).toBeInTheDocument()
        expect(screen.getByText('config.lector', {selector: 'strong'})).toBeInTheDocument()
        expect(container.querySelector('[data-audience="mto-stock-api"]')).toHaveAttribute('data-present', 'true')
        expect(container.querySelector('[data-audience="mto-notification-api"]')).toHaveAttribute('data-present', 'false')
        expect(container.querySelector('[data-audience="mto-notification-api"]')).toHaveTextContent('(falta)')
        expect(container.querySelectorAll('[data-audience]')).toHaveLength(9)
        expect(container.querySelector('[data-audience="mto-resources-api"]')).toHaveAttribute('data-present', 'false')
        expect(container.querySelector('[data-audience="mto-field-api"]')).toHaveAttribute('data-present', 'false')
        expect(within(container.querySelector('[data-client="mto-resources-api"]')).getByText('ninguno')).toBeInTheDocument()
        expect(screen.getByText('account')).toBeInTheDocument()
        const configuration = container.querySelector('[data-client="mto-configuration-api"]')
        expect(within(configuration).getByText('config-read')).toBeInTheDocument()
        expect(within(container.querySelector('[data-client="mto-users-api"]')).getByText('ninguno')).toBeInTheDocument()
        expect(screen.getByText('mto-viewer')).toBeInTheDocument()
        expect(screen.getByText(/un rol de realm no concede ningún permiso/)).toBeInTheDocument()
        await waitFor(() => expect(document.title).toBe('Inicio · MTO'))
    })

    it('la cabecera ensena el entorno y la persona, y «Salir» sale', async () => {
        const {user, authActions} = renderRoute('/', {session: loginAs('config.lector')})

        expect(await screen.findByText('pruebas')).toBeInTheDocument()
        expect(screen.getAllByText('config.lector').length).toBeGreaterThan(0)
        await user.click(screen.getByRole('button', {name: 'Salir'}))
        expect(authActions.signOut).toHaveBeenCalledTimes(1)
    })
})

describe('el menu: solo lo que la persona puede abrir, en el orden del backoffice', () => {
    it('config.responsable ve infraestructura, trabajos, la bandeja, el registro y los catalogos; ni usuarios ni almacen', async () => {
        renderRoute('/', {session: loginAs('config.responsable')})
        await screen.findByRole('heading', {name: 'Inicio'})

        expect(menu().getByRole('link', {name: 'Vías'})).toHaveAttribute('href', '/infraestructura/vias')
        expect(menu().getByRole('link', {name: 'Trabajos'})).toBeInTheDocument()
        expect(menu().getByRole('link', {name: 'Registro de actividad'})).toBeInTheDocument()
        expect(menu().getByRole('button', {name: 'Catálogos'})).toBeInTheDocument()
        expect(menu().queryByRole('button', {name: 'Usuarios'})).not.toBeInTheDocument()
        expect(menu().queryByRole('button', {name: 'Almacén'})).not.toBeInTheDocument()
        expect(menu().queryByRole('link', {name: 'Accesos'})).not.toBeInTheDocument()
        expect(buildMenu(loginAs('config.responsable')).map((item) => item.label))
            .toEqual(['Inicio', 'Infraestructura', 'Trabajos', 'Notificaciones', 'Registro de actividad', 'Catálogos'])
    })

    it('almacen.lector ve el almacen entero y nada de configuracion', () => {
        const items = buildMenu(loginAs('almacen.lector'))

        expect(items.map((item) => item.label)).toEqual(['Inicio', 'Almacén', 'Notificaciones'])
        expect(items[1].children.map((child) => child.label)).toEqual(['Existencias', 'Materiales', 'Almacenes', 'Proveedores',
            'Proyectos', 'Movimientos', 'Reservas', 'Conjuntos'])
    })

    it('un grupo con una sola entrada visible es esa entrada, como enlace y con el título de su pantalla; con dos, sigue siendo un grupo', async () => {
        // Sin su primera entrada, lo que se puede abrir sale igual (Actividad solo con Accesos).
        const plain = (session) => buildMenu(session).filter((item) => item.path !== '/').map((item) => [item.kind, item.label, item.path])
        expect(plain(sessionWith([P.NOTIFICATION_ACCESS_READ]))).toEqual([['link', 'Accesos', '/actividad/accesos']])
        expect(plain(sessionWith([P.NOTIFICATION_ACTIVITY_READ]))).toEqual([['link', 'Registro de actividad', '/actividad']])
        expect(plain(sessionWith([P.NOTIFICATION_INBOX]))).toEqual([['link', 'Notificaciones', '/notificaciones']])
        // Fuera de su grupo, «Administración» se llama como su pantalla.
        expect(plain(sessionWith([P.NOTIFICATION_ADMIN])))
            .toEqual([['link', 'Administración de notificaciones', '/notificaciones/administracion']])

        const two = buildMenu(sessionWith([P.NOTIFICATION_ACTIVITY_READ, P.NOTIFICATION_ACCESS_READ])).find((item) => item.key === 'actividad')
        expect(two.kind).toBe('group')
        expect(two.children.map((child) => child.path)).toEqual(['/actividad', '/actividad/accesos'])

        renderRoute('/', {session: sessionWith([P.NOTIFICATION_INBOX])})
        await screen.findByRole('heading', {name: 'Inicio'})
        expect(menu().getByRole('link', {name: 'Notificaciones'})).toHaveAttribute('href', '/notificaciones')
        expect(menu().queryByRole('button', {name: 'Notificaciones'})).not.toBeInTheDocument()
    })

    it('los diecisiete catalogos, solo con config-read', () => {
        const catalogues = buildMenu(loginAs('config.lector')).find((item) => item.key === 'catalogos')
        expect(catalogues.children).toHaveLength(17)
        expect(catalogues.children[0]).toMatchObject({path: '/catalogos/anchorages', label: 'Anclajes'})
        expect(buildMenu(loginAs('almacen.lector')).some((item) => item.key === 'catalogos')).toBe(false)
    })

})

describe('rutas: las mismas que el backoffice', () => {
    it('sin permiso se dice cual falta y la URL no se toca (el menu no es la seguridad)', async () => {
        const {router} = renderRoute('/actividad/accesos?username=config.lector', {session: loginAs('config.responsable')})

        expect(await screen.findByText('No tienes permiso para abrir esta pantalla')).toBeInTheDocument()
        expect(screen.getByText('notification-access-read')).toBeInTheDocument()
        expect(router.state.location.pathname).toBe('/actividad/accesos')
        expect(router.state.location.search).toBe('?username=config.lector')
    })

    it('cada ruta tiene su pantalla', () => {
        expect(ROUTES.filter((route) => !PAGES[route.page]).map((route) => route.path)).toEqual([])
    })

    it('un catalogo lleva su titulo y ya no esta pendiente, y uno que no existe no existe', async () => {
        server.use(http.get('/api/configuration/pole-types', () => HttpResponse.json([])))
        const first = renderRoute('/catalogos/pole-types', {session: loginAs('config.lector')})
        expect(await screen.findByRole('heading', {name: 'Tipos de poste'})).toBeInTheDocument()
        expect(await screen.findByText('El catálogo está vacío.')).toBeInTheDocument()
        expect(screen.queryByText(/Llega en la fase/)).not.toBeInTheDocument()
        await waitFor(() => expect(document.title).toBe('Tipos de poste · MTO'))
        first.unmount()

        renderRoute('/catalogos/no-existe', {session: loginAs('config.lector')})
        expect(await screen.findByRole('heading', {name: 'Esta pantalla no existe'})).toBeInTheDocument()
    })

    it('una ruta que no existe lo dice y ofrece volver al inicio', async () => {
        renderRoute('/esto/no/existe', {session: loginAs('config.lector')})

        expect(await screen.findByRole('heading', {name: 'Esta pantalla no existe'})).toBeInTheDocument()
        expect(screen.getByRole('link', {name: 'Volver al inicio'})).toHaveAttribute('href', '/')
    })
})

describe('el backoffice: las mismas pantallas, a un clic', () => {
    it('la barra abre la misma pantalla en el backoffice, con su query y en otra pestaña', async () => {
        const {user, router} = renderRoute('/actividad/accesos?username=config.lector', {session: loginAs('config.responsable')})

        const link = await screen.findByRole('link', {name: 'Abrir en el backoffice'})
        expect(link).toHaveAttribute('href', 'http://backoffice.test/actividad/accesos?username=config.lector')
        expect(link).toHaveAttribute('target', '_blank')
        expect(link.getAttribute('rel')).toContain('noopener')

        // Sigue a la pantalla en la que se está, no a la de entrada.
        await user.click(menu().getByRole('link', {name: 'Inicio'}))
        await waitFor(() => expect(router.state.location.pathname).toBe('/'))
        expect(screen.getByRole('link', {name: 'Abrir en el backoffice'})).toHaveAttribute('href', 'http://backoffice.test/')
    })

    it('sin la dirección del backoffice en la configuración, la barra no lo ofrece', async () => {
        renderRoute('/', {session: loginAs('config.lector'), config: {...TEST_CONFIG, backofficeUrl: null}})

        expect(await screen.findByRole('heading', {name: 'Inicio'})).toBeInTheDocument()
        expect(screen.queryByRole('link', {name: 'Abrir en el backoffice'})).not.toBeInTheDocument()
    })
})

describe('Inicio: comprobar los servicios a traves del gateway', () => {
    it('solo se ofrece lo que la persona puede leer, y una respuesta se ve como «Responde»', async () => {
        server.use(http.get('/api/configuration/profile-statuses', () => HttpResponse.json([])))
        const {user, container} = renderRoute('/', {session: loginAs('config.lector')})
        await screen.findByRole('heading', {name: 'Comprobar servicios'})

        const configuration = container.querySelector('[data-service="mto-configuration"]')
        expect(within(container.querySelector('[data-service="mto-users"]')).getByText('Sin permiso')).toBeInTheDocument()
        await user.click(within(configuration).getByRole('button', {name: 'Comprobar'}))

        expect(await within(configuration).findByText('Responde')).toBeInTheDocument()
    })

    it('un fallo se ve en la fila y en el aviso, con su referencia', async () => {
        server.use(http.get('/api/notifications/inbox/unread-count', () => HttpResponse.json(
            {title: 'Service Unavailable', status: 503, service: 'mto-notification', correlationId: 'corr-probe'},
            {status: 503, headers: {'Content-Type': 'application/problem+json', 'Retry-After': '30'}},
        )))
        const {user, container} = renderRoute('/', {session: loginAs('config.lector')})
        await screen.findByRole('heading', {name: 'Comprobar servicios'})

        const notification = container.querySelector('[data-service="mto-notification"]')
        await user.click(within(notification).getByRole('button', {name: 'Comprobar'}))

        expect(await within(notification).findByText('El servicio no está disponible ahora mismo. Inténtalo en 30 s.')).toBeInTheDocument()
        await waitFor(() => expect(screen.getAllByText('Referencia: corr-probe')).toHaveLength(2))
    })

    it('si el token ya no se puede renovar, se avisa de que la sesion ha caducado y se ofrece volver a entrar', async () => {
        server.use(http.get('/api/configuration/profile-statuses', () => new HttpResponse(null, {status: 401})))
        const {user, container, authActions} = renderRoute('/', {session: loginAs('config.lector'), renewedToken: null})
        await screen.findByRole('heading', {name: 'Comprobar servicios'})

        const configuration = container.querySelector('[data-service="mto-configuration"]')
        await user.click(within(configuration).getByRole('button', {name: 'Comprobar'}))

        expect(await screen.findByText('La sesión ha caducado')).toBeInTheDocument()
        await user.click(screen.getByRole('button', {name: 'Volver a entrar'}))
        expect(authActions.signIn).toHaveBeenCalledTimes(1)
    })
})

describe('un fallo que nadie trató se dice en la pantalla, no solo en la consola', () => {
    /** Un fallo sin tratar como lo cuenta el navegador: un ErrorEvent, o el rechazo de una promesa sin catch. */
    const uncaught = (target, error) => target.dispatchEvent(new ErrorEvent('error', {error}))
    const unhandled = (target, reason) => target.dispatchEvent(Object.assign(new Event('unhandledrejection'), {reason}))

    it('uno al preparar una petición sale como «Error inesperado» con lo que dice; uno de la API, con su referencia', async () => {
        renderRoute('/', {session: loginAs('config.lector')})
        await screen.findByRole('heading', {name: 'Comprobar servicios'})
        const target = new EventTarget()
        const uninstall = installUncaughtErrorNotices(target)

        uncaught(target, new Error('Fecha y hora no válidas: 2026-12-23'))
        expect(await screen.findByText('Error inesperado: Fecha y hora no válidas: 2026-12-23')).toBeInTheDocument()

        unhandled(target, new UnavailableError(503, {correlationId: 'corr-uncaught', retryAfterSeconds: 5}))
        expect(await screen.findByText('Referencia: corr-uncaught')).toBeInTheDocument()
        uninstall()
    })

    it('lo ya avisado, una cancelación y lo que no es un Error no se avisan otra vez', () => {
        const target = new EventTarget()
        const calls = []
        const uninstall = installUncaughtErrorNotices(target, {notify: (...args) => calls.push(args)})
        const conflict = new ConflictError(409, {correlationId: 'corr-dup'})
        notifyApiError(conflict)

        unhandled(target, conflict)
        unhandled(target, new DOMException('Cancelada', 'AbortError'))
        uncaught(target, null)
        unhandled(target, 'texto suelto')
        expect(calls).toEqual([])

        const failure = new TypeError('x is undefined')
        uncaught(target, failure)
        expect(calls).toEqual([[failure, {message: 'Error inesperado: x is undefined'}]])
        uninstall()
        uncaught(target, new Error('ya no escucha'))
        expect(calls).toHaveLength(1)
    })
})
