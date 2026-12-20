import {MutationCache, QueryCache, QueryClient} from '@tanstack/react-query'
import {NetworkError, NotFoundError} from '../api/errors.js'
import {notifyApiError} from '../ui/errors/notifyError.js'

/**
 * El cliente de React Query: la cache de lo leido y el sitio unico donde un fallo se convierte en
 * aviso. Una consulta o una mutacion que trata ella misma su error lo dice con meta.notifyError=false:
 * la campana (un fallo deja el numero como estaba) o un formulario (los errores van a sus campos).
 *
 * Una ficha que no existe («No existe el usuario …») lo dice con meta.notFoundMessage: un 404 de esa
 * consulta se avisa con ese texto, una sola vez, y la pantalla vuelve a su lista.
 *
 * Una consulta para la que un 404 es una respuesta y no un fallo lo dice con meta.silentNotFound: el
 * historial de una fila sin revisiones, que se pinta como «sin historial todavía». Los demás fallos de
 * esa consulta se avisan igual.
 */
export function createQueryClient({notify = notifyApiError} = {}) {
    const report = (error, meta) => {
        if (meta?.notifyError === false || (meta?.silentNotFound && error instanceof NotFoundError)) {
            return
        }
        if (meta?.notFoundMessage && error instanceof NotFoundError) {
            notify(error, {message: meta.notFoundMessage})
            return
        }
        notify(error)
    }
    return new QueryClient({
        queryCache: new QueryCache({onError: (error, query) => report(error, query.meta)}),
        mutationCache: new MutationCache({
            onError: (error, _variables, _onMutateResult, mutation) => report(error, mutation.meta),
        }),
        defaultOptions: {
            queries: {
                // Solo se reintenta lo que no llego a salir (NetworkError); un 4xx o un 5xx ya es una respuesta.
                // Un plazo vencido (UnansweredError) tampoco: repetir una lectura seria seguro, pero quien
                // no contesto en 20 s (mas que los 15 s del gateway) rara vez contesta a la segunda, y el
                // aviso llegaria a los 40 s. Se avisa a la primera y la pantalla ofrece volver a pedirlo.
                retry: (failureCount, error) => error instanceof NetworkError && failureCount < 1,
                refetchOnWindowFocus: false,
                staleTime: 30_000,
            },
            mutations: {retry: false},
        },
    })
}
