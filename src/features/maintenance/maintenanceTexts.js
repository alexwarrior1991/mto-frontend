import {isAssetEnabled, isDisabledAtSource, isDisabledLocally} from '../../api/maintenance/assets.js'
import {teamVehiclesOf} from '../../api/maintenance/catalogs.js'
import {
    ASSET_TYPE,
    DEFECT_SEVERITY,
    DEFECT_STATUS,
    INSPECTION_KIND,
    INSPECTION_RESULT,
    ORDER_STATUS,
    POSSESSION,
    PRIORITY,
    SHIFT_STATUS,
} from '../../api/maintenance/enums.js'
import {formatDate, formatQuantity} from '../../ui/format.js'

/**
 * Los textos del módulo de mantenimiento: cómo se cuentan las filas, cómo se pintan un kp, un tramo y
 * un avance, qué se dice del estado de un activo y cómo se describe cada recurso en su historial (el
 * port de MaintenanceFormats y MaintenanceHistory).
 */

/**
 * Lo que hace el servicio con la persona vacía de una orden: la de un equipo de mto-resources va al
 * usuario de su jefe (y la que tenía al jefe del equipo anterior, al del nuevo). Aquí solo se dice.
 */
export const LEADER_HINT = 'Vacía: el jefe del equipo, si es de Recursos'

/** Lo que se dice de una línea con una petición al almacén sin respuesta. */
export const IN_DOUBT_HINT = 'El almacén no contestó: se reintenta sola cada 5 minutos, y hasta que conteste no cambian lo '
    + 'previsto, lo consumido ni el proyecto de almacén de la orden.'

export function countText(total, singular, plural) {
    return `${total} ${total === 1 ? singular : plural}`
}

/** Un kp sin ceros de relleno: el servicio lo guarda con tres decimales. */
export function kp(value) {
    return formatQuantity(value)
}

/** «12.1 - 13.45», o un solo kp si el tramo es un punto (un perfil, un seccionador). */
export function kpRange(start, end) {
    const hasStart = start !== null && start !== undefined
    const hasEnd = end !== null && end !== undefined
    if (!hasStart || !hasEnd || Number(start) === Number(end)) {
        return kp(hasStart ? start : end)
    }
    return `${kp(start)} - ${kp(end)}`
}

/** Tareas completadas sobre el total: «3/10»; sin tareas, nada. */
export function progress(completed, total) {
    return total ? `${completed ?? 0}/${total}` : ''
}

/** Si un activo admite trabajo y, si no, quién lo desactivó: mantenimiento, mto-configuration o los dos. */
export function assetState(asset) {
    if (isAssetEnabled(asset)) {
        return 'Activo'
    }
    if (isDisabledLocally(asset) && isDisabledAtSource(asset)) {
        return 'Desactivado aquí y en configuración'
    }
    if (isDisabledLocally(asset)) {
        return 'Desactivado aquí'
    }
    return isDisabledAtSource(asset) ? 'Desactivado en configuración' : 'Desactivado'
}

/** Cómo quedó una orden en una revisión de su historial. */
export function describeOrder(order) {
    return join(order.title, labelOf(order.status, ORDER_STATUS.label), labelOf(order.priority, (value) => `prioridad ${PRIORITY.label(value)}`),
        labelOf(order.plannedDate, (date) => `plan ${formatDate(date)}`), order.team?.code, order.assignedUser)
}

export function describeShift(shift) {
    return join(labelOf(shift.status, SHIFT_STATUS.label), formatDate(shift.shiftDate), shift.team?.code,
        labelOf(shift.possessionType, (value) => `ocupación ${POSSESSION.label(value)}`),
        labelOf(shift.netWorkMinutes, (minutes) => `${minutes} min netos`), shift.observations)
}

export function describeInspection(inspection) {
    return join(labelOf(inspection.inspectionKind, INSPECTION_KIND.label), formatDate(inspection.inspectionDate), inspection.inspector,
        labelOf(inspection.result, INSPECTION_RESULT.label))
}

export function describeDefect(defect) {
    return join(labelOf(defect.severity, DEFECT_SEVERITY.label), labelOf(defect.status, DEFECT_STATUS.label),
        labelOf(defect.repairPlannedDate, (date) => `reparar el ${formatDate(date)}`), defect.resolutionNotes, defect.discardReason)
}

export function describeAsset(asset) {
    const range = kpRange(asset.startKp, asset.endKp)
    return join(asset.name, range ? `KP ${range}` : null, assetState(asset).toLowerCase(),
        labelOf(asset.preventiveIntervalDays, (days) => `preventivo cada ${days} ${days === 1 ? 'día' : 'días'}`), asset.description)
}

function labelOf(value, label) {
    return value === null || value === undefined || value === '' ? null : label(value)
}

/** Las partes que hay, separadas por «·»; lo vacío no deja separadores sueltos. */
function join(...parts) {
    return parts.filter((part) => typeof part === 'string' ? part.trim() !== '' : part !== null && part !== undefined).join(' · ')
}

/** Lo que se dice al cerrar el diálogo de generar con la generación en marcha: no se pierde, sigue en el servicio. */
export const GENERATION_STILL_RUNNING = 'La generación sigue en el servicio: sus tareas aparecerán en la orden al terminar.'

/** Lo que se dice cuando el servicio ya no tiene la operación que se seguía (404: la purgó, o no existe). */
export const GENERATION_OPERATION_GONE = 'La operación ya no existe en el servicio; comprueba las tareas de la orden.'

/** Lo que va a pasar al guardar, dicho antes: la nueva nace activa y la activa de ahora pasa a anterior. */
export function templateVersionNotice(assetType, base, active) {
    const type = ASSET_TYPE.label(assetType)
    const start = base ? `Parte de los puntos de la versión ${base.version}. ` : `Es la primera versión de ${type}. `
    const effect = active
        ? `La nueva versión nace activa y la versión ${active.version}, la activa ahora, pasa a anterior. `
        : 'La nueva versión nace activa. '
    return `${start}${effect}Los puntos de una versión no se cambian después. Las inspecciones ya creadas no cambian.`
}

/** El origen de un equipo: el de mto-resources, o uno local de antes, que ya no admite trabajo nuevo. */
export const LOCAL_TEAM_LABEL = 'Local (ya no se usa)'

/**
 * Los vehículos de un equipo: sus códigos, con el principal marcado; de un servicio anterior, que no
 * los manda, el texto de siempre.
 */
export function teamVehiclesText(team) {
    const vehicles = teamVehiclesOf(team)
    if (Array.isArray(team?.vehicles) && vehicles.length === 0) {
        return ''
    }
    return vehicles.length === 0
        ? team.vehicle ?? ''
        : vehicles.map((vehicle) => (vehicle.main === true ? `${vehicle.code} (principal)` : vehicle.code)).join(', ')
}
