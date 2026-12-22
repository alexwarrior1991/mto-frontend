/**
 * Lo que hace un editor de mantenimiento cuando el servicio dice que no: el de todos los editores
 * (ui/errors/saveErrors.js), que nació aquí y ahora comparte recursos.
 */
export {saveErrors} from '../../ui/errors/saveErrors.js'

import {ValidationError} from '../../api/errors.js'
import {saveErrors as sharedSaveErrors} from '../../ui/errors/saveErrors.js'

const ASSIGNED_USER_PREFIX = 'assignedUser:'

/**
 * Como saveErrors, y además el 400 VAL-001 de la persona de una orden o de una tarea: mto-maintenance lo
 * manda sin errores por campo, con un detalle que empieza por «assignedUser:» (no es el usuario de nadie
 * activo de Recursos, o ese usuario está desactivado en Keycloak). Va a su campo, con el diálogo abierto.
 */
export function assignedUserSaveErrors(form) {
    const fallback = sharedSaveErrors(form)
    return (error) => {
        const detail = error instanceof ValidationError && error.code === 'VAL-001' && !error.hasFieldErrors
            ? String(error.problem?.detail ?? '').trim()
            : ''
        if (detail.startsWith(ASSIGNED_USER_PREFIX)) {
            form.setFieldError('assignedUser', detail.slice(ASSIGNED_USER_PREFIX.length).trim() || 'No es el usuario de nadie activo de Recursos')
            return
        }
        fallback(error)
    }
}
