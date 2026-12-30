/**
 * El periodo del panel y del mapa. Uno de los de siempre viaja en la URL por su nombre (`period=LAST_YEAR`), para que el
 * enlace de «este mes» siga siendo el de este mes; uno a medida, con sus dos días (`from`, `to`). Sin nada, este año.
 */

export const THIS_YEAR = 'THIS_YEAR'
export const CUSTOM = 'CUSTOM'

export const PERIODS = Object.freeze([
    Object.freeze({value: THIS_YEAR, label: 'Este año'}),
    Object.freeze({value: 'THIS_MONTH', label: 'Este mes'}),
    Object.freeze({value: 'LAST_3_MONTHS', label: 'Últimos 3 meses'}),
    Object.freeze({value: 'LAST_12_MONTHS', label: 'Últimos 12 meses'}),
    Object.freeze({value: 'LAST_YEAR', label: 'El año pasado'}),
    Object.freeze({value: CUSTOM, label: 'A medida'}),
])

const DAY = /^\d{4}-\d{2}-\d{2}$/

/** Lo que dice la URL; un nombre que no se conoce o un día mal escrito es como no decirlo. */
export function readPeriod(params) {
    const from = dayOf(params.get('from'))
    const to = dayOf(params.get('to'))
    if (from !== null || to !== null) {
        return {period: CUSTOM, from, to}
    }
    const period = params.get('period')
    return {period: PERIODS.some((known) => known.value === period) ? period : THIS_YEAR, from: null, to: null}
}

/** Lo que viaja en la URL de un periodo. */
export function periodParams({period, from, to}) {
    if (period === CUSTOM) {
        return {from, to}
    }
    return period === THIS_YEAR ? {} : {period}
}

/** Sus dos días, YYYY-MM-DD, en la zona del navegador: es donde es hoy para quien mira. */
export function datesOf({period, from, to}, today = new Date()) {
    const year = today.getFullYear()
    const month = today.getMonth()
    const day = today.getDate()
    switch (period) {
        case CUSTOM: return {from, to}
        case 'THIS_MONTH': return {from: isoOf(year, month, 1), to: isoOf(year, month, day)}
        case 'LAST_3_MONTHS': return {from: isoOf(year, month - 3, day + 1), to: isoOf(year, month, day)}
        case 'LAST_12_MONTHS': return {from: isoOf(year - 1, month, day + 1), to: isoOf(year, month, day)}
        case 'LAST_YEAR': return {from: `${year - 1}-01-01`, to: `${year - 1}-12-31`}
        default: return {from: `${year}-01-01`, to: isoOf(year, month, day)}
    }
}

function isoOf(year, month, day) {
    const date = new Date(year, month, day)
    return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')
}

function dayOf(value) {
    return value !== null && DAY.test(value) ? value : null
}
