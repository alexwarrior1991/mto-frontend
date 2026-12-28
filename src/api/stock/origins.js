import {defineEnum} from '../enums.js'

/**
 * El origen de una reserva o de un movimiento de mto-stock: de qué orden de mantenimiento o de qué parte
 * de producción viene. Llega como origin {type, id, code}, o null; un mto-stock anterior no manda la clave,
 * y es lo mismo que no tenerlo. Lo pone quien reserva o saca el material (mto-maintenance, mto-production);
 * la salida que consume una reserva hereda el suyo. Lo de antes no lo tiene: no se inventa.
 *
 * Aquí solo se dice a dónde lleva; si la persona puede abrirlo lo decide la pantalla con su sesión.
 */

/** De qué puede venir. Un tipo que esta versión no conoce se lee como desconocido: se enseña su código y no lleva a ningún sitio. */
export const ORIGIN_TYPE = defineEnum({
    MAINTENANCE_ORDER: 'Orden de mantenimiento',
    PRODUCTION_REPORT: 'Parte de producción',
})

/** El código del origen (MO-000012, PR-000003), que es lo que se enseña; sin origen, o sin código, nada. */
export function originCode(origin) {
    return typeof origin?.code === 'string' ? origin.code.trim() : ''
}

/**
 * A dónde lleva un origen: {kind, id}, con kind uno de ORIGIN_TYPE, o null si no lleva a ningún sitio
 * (sin origen, sin id o de un tipo que esta versión no conoce).
 */
export function originTarget(origin) {
    if (!origin || !ORIGIN_TYPE.isKnown(origin.type) || origin.id === null || origin.id === undefined || origin.id === '') {
        return null
    }
    return {kind: origin.type, id: String(origin.id)}
}
