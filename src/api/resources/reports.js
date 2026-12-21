import {apiFetch} from '../http.js'
import {resourcesPath} from './values.js'

/**
 * El informe de mto-resources que compara el perfil de puesto de Keycloak (mto-position-*, lo que alguien
 * puede hacer) con la categoría de cada persona (el puesto que ocupa). Lo calcula el servicio al pedirlo,
 * leyendo Keycloak con su cuenta de servicio de solo lectura; si no puede, 503 KCK-503. Dice, no arregla:
 * un suplente puede llevar otro perfil a propósito.
 */
export function positionDiscrepancies({signal} = {}) {
    return apiFetch(resourcesPath('reports', 'position-discrepancies'), {signal})
}

/** Las cuatro listas del informe, en el orden en que se enseñan, con su título. */
export const DISCREPANCY_SECTIONS = Object.freeze([
    {key: 'wrongProfile', title: 'Con otro perfil'},
    {key: 'severalProfiles', title: 'Con varios perfiles'},
    {key: 'withoutProfile', title: 'Sin perfil de puesto'},
    {key: 'withoutRecord', title: 'Con perfil y sin ficha'},
])

/**
 * La quinta lista, de otra forma: las personas activas cuyo usuario no existe en el realm o está
 * desactivado allí (withoutActiveUser [{personId, personCode, fullName, username, category,
 * keycloakUserId, reason}]). Un servicio anterior no manda la clave, y entonces la sección no se enseña.
 */
export const WITHOUT_ACTIVE_USER = Object.freeze({key: 'withoutActiveUser', title: 'Sin usuario activo'})

const REASONS = Object.freeze({USER_NOT_FOUND: 'El usuario no existe', USER_DISABLED: 'Usuario desactivado'})

/** Por qué una persona no tiene usuario activo; un motivo que el servicio estrene se enseña tal cual. */
export function withoutUserReason(reason) {
    return REASONS[reason] ?? String(reason ?? '')
}

/** Las filas de la quinta sección, o null si el informe no la trae (un servicio anterior). */
export function withoutActiveUserOf(report) {
    return Array.isArray(report?.withoutActiveUser) ? report.withoutActiveUser : null
}
