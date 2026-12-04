import {defineEnum} from '../enums.js'

/**
 * Los enumerados que se leen de mto-production, tolerantes: un valor nuevo se lee como «Desconocido», no
 * se ofrece y no abre nada. Los predicados de estado están copiados de las reglas del servicio
 * (ReportRules) solo para no ofrecer lo que va a fallar: la transición la decide él.
 */

export const REPORT_STATUS = defineEnum({DRAFT: 'Borrador', SUBMITTED: 'Enviado', APPROVED: 'Aprobado'})
export const WORK_SHIFT = defineEnum({DAY: 'Día', NIGHT: 'Noche'})
export const WORK_SCOPE = defineEnum({
    PROFILE: 'Perfil',
    CANTILEVER: 'Ménsula',
    WIRE_RUN: 'Cantón',
    DISCONNECTOR: 'Seccionador',
    SECTION_INSULATOR: 'Aislador de sección',
})
export const ELEMENT_TYPE = defineEnum({
    PROFILE: 'Perfil',
    CANTILEVER: 'Ménsula',
    DISCONNECTOR: 'Seccionador',
    SECTION_INSULATOR: 'Aislador de sección',
})
export const WORK_UNIT = defineEnum({UNIT: 'ud', METRE: 'm'})
export const WORK_APPLICABILITY = defineEnum({
    ALL: 'Todos',
    WITH_FOUNDATION: 'Con cimentación',
    WITH_ANCHORAGE: 'Con anclaje',
    WITH_PORTAL: 'Con pórtico',
})
export const PERSON_ROLE = defineEnum({LEADER: 'Jefe de equipo', LINEMAN: 'Lineman', REINFORCEMENT: 'Refuerzo'})
export const CELL_STATE = defineEnum({DONE: 'Hecho', DRAFT: 'En borrador', PENDING: 'Pendiente'})
export const PROGRESS_STATUS = defineEnum({AHEAD: 'Adelantada', ON_TRACK: 'En plazo', BEHIND: 'Atrasada'})

/** Solo un borrador se edita: sus datos, sus personas y sus líneas. */
export function isDraft(report) {
    return REPORT_STATUS.parse(report?.status) === 'DRAFT'
}

/** Se aprueba o se rechaza un parte enviado. */
export function isSubmitted(report) {
    return REPORT_STATUS.parse(report?.status) === 'SUBMITTED'
}

/** Si la actividad se mide en metros sobre un cantón; si no, en unidades sobre elementos. */
export function isMeasuredOnWireRuns(activity) {
    return WORK_SCOPE.parse(activity?.scope) === 'WIRE_RUN'
}
