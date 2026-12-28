import {appliesToWireRun, WORK_STAGE, WORK_UNIT} from '../../api/production/enums.js'
import {formatKp} from '../../api/production/values.js'
import {formatQuantity} from '../../ui/format.js'
import {stripOf} from './progressStrip.js'
import {countText} from './productionTexts.js'

/**
 * Las cuentas puras de «Marcar avance»: qué se puede tocar en cada celda, qué filas caen entre dos postes y cómo se
 * dice lo que ha hecho el servicio. Qué aplica, qué falta y qué cuenta lo dice mto-production.
 */

/** Sobre qué se marca uno a uno, en el orden de la obra, con su nombre en plural y cómo se elige. */
export const KINDS = Object.freeze({
    PROFILE: {label: 'Postes', pick: 'Elegir postes', one: 'poste', many: 'postes', from: 'Del poste', to: 'al poste'},
    CANTILEVER: {label: 'Ménsulas', pick: 'Elegir ménsulas', one: 'ménsula', many: 'ménsulas', from: 'De la ménsula', to: 'a la ménsula'},
    DISCONNECTOR: {label: 'Seccionadores', pick: 'Elegir seccionadores', one: 'seccionador', many: 'seccionadores', from: 'Del seccionador', to: 'al seccionador'},
    SECTION_INSULATOR: {label: 'Aisladores', pick: 'Elegir aisladores', one: 'aislador', many: 'aisladores', from: 'Del aislador', to: 'al aislador'},
    WIRE_RUN: {label: 'Cantones', pick: 'Elegir cantones', one: 'cantón', many: 'cantones', from: 'Del cantón', to: 'al cantón'},
})

/** Lo que hay en la vía de cada cosa que se puede marcar: solo lo que tiene algo. */
export function kindsOf(progress) {
    return Object.keys(KINDS)
        .map((kind) => ({kind, count: rowsOf(progress, kind).length, activities: activitiesOf(progress, kind)}))
        .filter(({count, activities}) => count > 0 && activities.length > 0)
}

/** Las filas: los elementos activos de ese tipo, o los cantones activos, en el orden del servicio. */
export function rowsOf(progress, kind) {
    const rows = kind === 'WIRE_RUN' ? progress?.wireRuns ?? [] : stripOf(progress, kind).elements
    return rows.filter((row) => row.enabled !== false)
}

/** Las columnas: las actividades que se miden sobre eso y tienen algo que hacer en la vía. */
export function activitiesOf(progress, kind) {
    return (progress?.activities ?? []).filter((activity) => activity.scope === kind)
}

/**
 * Lo que se puede marcar de una vez sobre lo elegido. Un poste vale también para lo que cuelga de él: sus ménsulas y
 * sus seccionadores.
 */
export function bulkActivitiesOf(progress, kind) {
    const scopes = kind === 'PROFILE' ? ['PROFILE', 'CANTILEVER', 'DISCONNECTOR'] : [kind]
    return scopes.flatMap((scope) => activitiesOf(progress, scope))
}

/** Los postes de la vía por su id en mto-configuration, que es como los nombra lo que cuelga de ellos. */
export function polesOf(progress) {
    return new Map((progress?.elements ?? []).filter((element) => element.type === 'PROFILE').map((pole) => [pole.sourceEntityId, pole]))
}

/** El poste del que cuelga una ménsula o un seccionador, si es de esta vía. */
export function poleOf(poles, row) {
    return row.type === 'PROFILE' || row.parentSourceId === null || row.parentSourceId === undefined ? null : poles.get(row.parentSourceId) ?? null
}

/** Cómo se nombra una fila: lo que cuelga de un poste, con él, que el código de una ménsula se repite en cada uno. */
export function rowName(poles, row) {
    const pole = poleOf(poles, row)
    return pole ? `${row.code} · poste ${pole.code}` : row.code
}

/** Dónde está: el KP de un elemento, o los dos de un cantón. */
export function rowKp(kind, row) {
    if (kind === 'WIRE_RUN') {
        return `${formatKp(row.startKp)} a ${formatKp(row.endKp)}`
    }
    return row.kp === null || row.kp === undefined ? '' : formatKp(row.kp)
}

/**
 * Qué hay en la celda de un elemento: NONE (no le aplica), PENDING (se marca), MANUAL (se desmarca) o lo de un parte,
 * REPORT y DRAFT, que se cambia en su parte.
 */
export function cellKind(cell) {
    if (!cell) {
        return 'NONE'
    }
    if (cell.state === 'PENDING') {
        return 'PENDING'
    }
    if (cell.markingId) {
        return 'MANUAL'
    }
    return cell.state === 'DRAFT' ? 'DRAFT' : 'REPORT'
}

/**
 * Lo de una actividad en un cantón: los metros hechos, los de un borrador, los puestos a mano y los que faltan. Nulo si
 * no le aplica a su sistema.
 */
export function runCell(run, activity) {
    const metres = run?.metres?.[activity.code]
    if (!metres || !appliesToWireRun(activity, run)) {
        return null
    }
    const done = Number(metres.done ?? 0)
    const draft = Number(metres.draft ?? 0)
    const length = Number(run.lengthM ?? 0)
    // Al milímetro, que es lo que guarda el servicio: una resta de decimales deja cola.
    const missing = Math.max(0, Math.round((length - done - draft) * 1000) / 1000)
    return {done, draft, manual: Number(metres.manual ?? 0), length, missing}
}

/** Las filas de una a otra, las dos incluidas y en cualquier sentido. Con una sola dicha, esa. */
export function between(rows, fromId, toId) {
    const from = rows.findIndex((row) => row.id === fromId)
    const to = rows.findIndex((row) => row.id === toId)
    if (from < 0 && to < 0) {
        return []
    }
    const first = from < 0 ? to : from
    const last = to < 0 ? from : to
    return rows.slice(Math.min(first, last), Math.max(first, last) + 1)
}

/** Las actividades por fase, en el orden de la obra; una fase que esta aplicación no conoce, al final. */
export function groupsByStage(activities) {
    const order = [...WORK_STAGE.values, ...new Set(activities.map((activity) => activity.stage).filter((stage) => !WORK_STAGE.isKnown(stage)))]
    return order.map((stage) => ({stage, activities: activities.filter((activity) => activity.stage === stage)}))
        .filter((group) => group.activities.length > 0)
}

const total = (lines, field, unit) => lines.filter((line) => line.unit === unit)
    .reduce((sum, line) => sum + Number(line[field] ?? 0), 0)

/** «340 ud y 6300 m» de un campo de las líneas; vacío si no hay nada. */
function amount(lines, field) {
    return ['UNIT', 'METRE'].map((unit) => ({unit, value: Math.round(total(lines, field, unit) * 1000) / 1000}))
        .filter(({value}) => value > 0)
        .map(({unit, value}) => `${formatQuantity(value)} ${WORK_UNIT.label(unit)}`).join(' y ')
}

/** Lo que falta de unas actividades, tal como lo da el servicio: «72 ud y 6300 m». */
export function pendingText(activities) {
    return amount(activities, 'pending')
}

export function draftText(activities) {
    return amount(activities, 'draft')
}

/**
 * Cómo se dice lo que hizo marcar o desmarcar: {done, message}. `done` es falso si no cambió nada, con el porqué: ya
 * estaba, o es de un parte.
 */
export function resultText(result, action) {
    const lines = result?.lines ?? []
    const changed = amount(lines, 'changed')
    const draft = amount(lines, 'draft')
    const already = amount(lines, 'alreadyDone')
    const activities = lines.filter((line) => Number(line.changed) > 0)
    if (!changed) {
        if (action === 'clear') {
            return {done: false, message: already || draft ? 'No se ha desmarcado nada: es de un parte diario, y se cambia en su parte.'
                : 'No había nada marcado a mano ahí.'}
        }
        return {done: false, message: draft ? 'No había nada que marcar: lo que falta está en un parte en borrador.'
            : already ? 'No había nada que marcar: ya estaba hecho.' : 'No había nada que marcar: esa actividad no aplica ahí.'}
    }
    const what = activities.length === 1 ? `${activities[0].activityName}, ${changed}` : `${changed} en ${countText(activities.length, 'actividad', 'actividades')}`
    const kept = action === 'clear'
        ? (already || draft ? ' Lo de un parte diario sigue como estaba.' : '')
        : (draft ? ` En un parte en borrador hay ${draft}, que no se tocan.` : '')
    return {done: true, message: `${action === 'clear' ? 'Desmarcado' : 'Marcado como hecho'}: ${what}.${kept}`}
}
