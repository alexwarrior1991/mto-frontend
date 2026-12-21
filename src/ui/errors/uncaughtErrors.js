import {ApiError} from '../../api/errors.js'
import {unexpectedMessage} from './messages.js'
import {notifyApiError, wasNotified} from './notifyError.js'

/**
 * Que ningún fallo deje la pantalla callada. Lo que lanza un botón o un formulario y nadie recoge (un error
 * al preparar una petición, como una fecha sin hora) y una promesa rechazada sin catch llegan al navegador
 * como fallos sin tratar: solo salían en la consola, y para la persona «no me deja». Aquí se avisan como
 * los de la API: uno de la API, con su texto y su referencia; cualquier otro, como «Error inesperado» con lo
 * que dice. El diálogo se queda como estaba, con lo escrito. Como el manejador de errores de la sesión del
 * backoffice.
 *
 * No se repite lo ya avisado (React Query y los formularios avisan los suyos: wasNotified), ni una
 * cancelación (AbortError, la de React Query), ni lo que no es un Error (el «Script error.» de otro origen,
 * el aviso del ResizeObserver). Devuelve cómo quitarlo.
 */
export function installUncaughtErrorNotices(target = window, {notify = notifyApiError} = {}) {
    const report = (error) => {
        if (!(error instanceof Error) || isCancellation(error) || wasNotified(error)) {
            return
        }
        if (error instanceof ApiError) {
            notify(error)
        } else {
            notify(error, {message: unexpectedMessage(error)})
        }
    }
    const onError = (event) => report(event.error)
    const onRejection = (event) => report(event.reason)
    target.addEventListener('error', onError)
    target.addEventListener('unhandledrejection', onRejection)
    return () => {
        target.removeEventListener('error', onError)
        target.removeEventListener('unhandledrejection', onRejection)
    }
}

function isCancellation(error) {
    return error.name === 'AbortError' || error.name === 'CancelledError'
}
