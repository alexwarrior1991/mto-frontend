import {formatKp} from '../../api/production/values.js'
import {REPORT_STATUS, WIRE_SYSTEM, WORK_SHIFT, WORK_STAGE, WORK_UNIT} from '../../api/production/enums.js'
import {formatDate, formatPercent, formatQuantity} from '../../ui/format.js'

/** Lo que dicen las pantallas de producción: recuentos, cantidades con su unidad y las líneas del historial. */

export function countText(count, singular, plural) {
    return `${count} ${count === 1 ? singular : plural}`
}

export function join(...parts) {
    return parts.filter((part) => part !== null && part !== undefined && part !== '').join(' · ')
}

/** «184 ud», «1.225,5 m»: una cantidad con la unidad de su actividad. */
export function quantityText(quantity, unit) {
    if (quantity === null || quantity === undefined || quantity === '') {
        return ''
    }
    return `${formatQuantity(quantity)} ${WORK_UNIT.label(unit)}`
}

/** «92 de 184 ud»: lo hecho sobre el total. */
export function doneOfTotal(done, total, unit) {
    return `${formatQuantity(done)} de ${quantityText(total, unit)}`
}

/** El porcentaje de una fracción del servicio; una raya si no hay nada que hacer. */
export function ratioText(ratio) {
    return ratio === null || ratio === undefined ? '—' : formatPercent(ratio)
}

/** De 0 a 100, para una barra; 0 si no hay fracción. */
export function ratioValue(ratio) {
    const number = Number(ratio)
    return Number.isFinite(number) ? Math.max(0, Math.min(100, number * 100)) : 0
}

/** «PR-000042 · 03/12/2026 · Noche»: cómo se nombra un parte en un título y en una confirmación. */
export function reportLabel(report) {
    return join(report?.code, formatDate(report?.reportDate), WORK_SHIFT.label(report?.shift))
}

/** «KP 68+000 a 68+640»: entre qué KP se tendió una línea de un cantón; vacío si no lo dijo. */
export function stretchText(entry) {
    return entry?.fromKp === null || entry?.fromKp === undefined || entry?.toKp === null || entry?.toKp === undefined
        ? ''
        : `KP ${formatKp(entry.fromKp)} a ${formatKp(entry.toKp)}`
}

/** Dónde está un elemento: su código y su kp. */
export function elementLabel(element) {
    return element?.kp === null || element?.kp === undefined ? (element?.code ?? '') : `${element.code} (kp ${formatKp(element.kp)})`
}

/** Cómo quedó un parte en una revisión de su historial. */
export function describeReport(report) {
    return join(report.code, formatDate(report.reportDate), WORK_SHIFT.label(report.shift), REPORT_STATUS.label(report.status),
        report.rejectionReason ? `Rechazado: ${report.rejectionReason}` : null)
}

export function describeWireRun(run) {
    return join(run.code, run.system ? WIRE_SYSTEM.label(run.system) : null, `kp ${formatKp(run.startKp)} a ${formatKp(run.endKp)}`,
        quantityText(run.lengthM, 'METRE'),
        run.enabled === false ? 'Desactivado' : null)
}

export function describeActivity(activity) {
    return join(activity.name, `orden ${activity.sortOrder}`, `peso ${formatQuantity(activity.weight)}`,
        activity.active === false ? 'Inactiva' : null)
}

/** El color del estado de un parte: gris en borrador, azul enviado, verde aprobado. */
export function reportStatusColor(status) {
    return {DRAFT: 'gray', SUBMITTED: 'blue', APPROVED: 'green'}[status] ?? 'gray'
}

/**
 * Las actividades del panel agrupadas por su fase, en el orden de la obra: cada grupo con el avance de su fase
 * tal como lo da el servicio (`stages`; nulo si la fase no tiene nada que hacer). Una fase que esta aplicación no
 * conoce va al final. Nulo de un servicio anterior, que no dice fases: el panel se queda entonces en una lista.
 */
export function activitiesByStage(summary) {
    const activities = summary?.activities ?? []
    if (!Array.isArray(summary?.stages) || activities.some((activity) => !activity.stage)) {
        return null
    }
    const order = [...WORK_STAGE.values, ...new Set(activities.map((activity) => activity.stage).filter((stage) => !WORK_STAGE.isKnown(stage)))]
    return order
        .map((stage) => ({
            stage,
            progress: summary.stages.find((row) => row.stage === stage) ?? null,
            activities: activities.filter((activity) => activity.stage === stage),
        }))
        .filter((group) => group.activities.length > 0)
}
