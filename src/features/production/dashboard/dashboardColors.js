/**
 * Los colores del panel de producción, los mismos que los de sus informes (ReportTone de mto-production) y los del backoffice
 * (DashboardColors): un cambio aquí se lleva a los tres. Nunca van solos: cada uno lleva su nombre o su cifra al lado, y un texto
 * no lleva nunca el color de un dato.
 */

export const DONE_COLOR = '#17804a'
export const PLANNED_COLOR = '#9aaaa1'
/** Lo previsto en la curva, que es una línea fina: más oscuro, para que se lea. */
export const PLANNED_LINE_COLOR = '#7b8a82'
export const BEHIND_COLOR = '#e2510f'
/** Lo que falta: el fondo de la barra, y la marca de lo que debería llevar. */
export const PENDING_COLOR = '#e3eae6'
export const MARK_COLOR = '#263238'

export const SITUATION_COLORS = Object.freeze({
    FINISHED: DONE_COLOR, AHEAD: '#80cf9e', ON_TRACK: '#3b82c4', BEHIND: BEHIND_COLOR, NOT_DUE: '#c5cfc9', UNPLANNED: PLANNED_LINE_COLOR,
})

export const REPORT_COLORS = Object.freeze({APPROVED: DONE_COLOR, SUBMITTED: '#e8a400', DRAFT: '#c5cfc9'})

/** Lo que llega con un valor que esta aplicación no conoce. */
const UNKNOWN_COLOR = '#adb5bd'

export const situationColor = (situation) => SITUATION_COLORS[situation] ?? UNKNOWN_COLOR
