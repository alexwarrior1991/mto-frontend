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
    WITH_ANCHORAGE: 'Con macizo de anclaje',
    WITH_PORTAL: 'Con pórtico',
    WITH_TENSIONING: 'Donde se ancla la catenaria',
})
export const PERSON_ROLE = defineEnum({LEADER: 'Jefe de equipo', LINEMAN: 'Lineman', REINFORCEMENT: 'Refuerzo'})
/** Cómo fue la salida de almacén de una línea de material: pendiente hasta que el parte se envía. */
export const MATERIAL_SYNC_STATUS = defineEnum({PENDING: 'Pendiente', SYNCED: 'En el almacén', FAILED: 'Sin respuesta', REJECTED: 'Rechazada'})
export const CELL_STATE = defineEnum({DONE: 'Hecho', DRAFT: 'En borrador', PENDING: 'Pendiente'})
/** Las fases de la obra: lo que el mapa de producción pinta de un poste, de un cantón y de un equipo. */
export const WORK_STAGE = defineEnum({FOUNDATION: 'Cimentación', POLE: 'Poste', CANTILEVER: 'Ménsulas', WIRING: 'Tendido', EQUIPMENT: 'Equipos'})
/** Cómo está algo en el mapa: hecho del todo, empezado (algo cuenta, o está en un borrador) o sin empezar. */
export const MAP_STATE = defineEnum({DONE: 'Hecho', IN_PROGRESS: 'En curso', PENDING: 'Pendiente'})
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

/** Un parte cuyo material ya se pide al almacén: enviado o aprobado. Uno de un estado desconocido, no. */
export function sendsMaterials(report) {
    return report?.status === 'SUBMITTED' || report?.status === 'APPROVED'
}

/**
 * Una línea de material se quita de un borrador si seguro que no salió del almacén: la que aún no se pidió y la
 * que el almacén rechazó. La que se quedó sin respuesta no: su salida pudo llegar (el servicio responde 409).
 */
export function isRemovableMaterial(report, line) {
    return isDraft(report) && (line?.stockStatus === 'PENDING' || line?.stockStatus === 'REJECTED')
}

/** La salida se vuelve a pedir en un parte enviado o aprobado, para una línea que aún no la tiene. */
export function isSyncableMaterial(report, line) {
    return sendsMaterials(report) && MATERIAL_SYNC_STATUS.isKnown(line?.stockStatus) && line.stockStatus !== 'SYNCED'
}
