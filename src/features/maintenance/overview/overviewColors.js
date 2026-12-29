/**
 * Los colores del panel y del mapa de mantenimiento, los mismos que los de sus informes (ReportTone de mto-maintenance) y los
 * del backoffice (OverviewColors): un cambio aquí se lleva a los tres. Pasan la prueba de daltonismo entre vecinos, y nunca
 * van solos: cada uno lleva su nombre o su cifra al lado. Un texto no lleva nunca el color de un dato.
 */

export const STATE_COLORS = Object.freeze({CHECKED: '#17804a', IN_PROGRESS: '#80cf9e', PENDING: '#c5cfc9'})

export const SEVERITY_COLORS = Object.freeze({CRITICAL: '#93164a', HIGH: '#e2510f', MEDIUM: '#e8a400', LOW: '#3b82c4'})

/** Lo que se lee encima de cada gravedad: el ámbar no admite letra blanca. */
export const SEVERITY_INKS = Object.freeze({CRITICAL: '#ffffff', HIGH: '#ffffff', MEDIUM: '#2f2300', LOW: '#ffffff'})

export const AGE_COLORS = Object.freeze({
    UNDER_ONE_WEEK: '#f6c3a6', UNDER_ONE_MONTH: '#f09a6c', UNDER_THREE_MONTHS: '#e2510f', OVER_THREE_MONTHS: '#a83605',
})

export const DETECTED_COLOR = '#9aaaa1'
export const RESOLVED_COLOR = '#17804a'

/** Lo que llega con un valor que esta aplicación no conoce. */
export const UNKNOWN_COLOR = '#adb5bd'

export const stateColor = (state) => STATE_COLORS[state] ?? UNKNOWN_COLOR
export const severityColor = (severity) => SEVERITY_COLORS[severity] ?? UNKNOWN_COLOR
export const severityInk = (severity) => SEVERITY_INKS[severity] ?? '#ffffff'
export const ageColor = (age) => AGE_COLORS[age] ?? UNKNOWN_COLOR
