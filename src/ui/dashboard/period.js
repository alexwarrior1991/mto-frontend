import {formatDate} from '../format.js'
import {dayOf} from '../urlParams.js'

/**
 * El periodo de un panel. Uno de los de siempre viaja en la URL por su nombre (`period=LAST_YEAR`), para que el enlace de
 * «este mes» siga siendo el de este mes; uno a medida, con sus dos días (`from`, `to`). Sin nada, el primero de los que ofrece
 * la pantalla: este año en mantenimiento, y toda la obra en producción.
 */

export const THIS_YEAR = 'THIS_YEAR'
export const CUSTOM = 'CUSTOM'
/** Sin días: los pone el servicio, del primero al último de la obra. */
export const WHOLE = 'WHOLE'

export const PERIODS = Object.freeze([
    Object.freeze({value: THIS_YEAR, label: 'Este año'}),
    Object.freeze({value: 'THIS_MONTH', label: 'Este mes'}),
    Object.freeze({value: 'LAST_3_MONTHS', label: 'Últimos 3 meses'}),
    Object.freeze({value: 'LAST_12_MONTHS', label: 'Últimos 12 meses'}),
    Object.freeze({value: 'LAST_YEAR', label: 'El año pasado'}),
    Object.freeze({value: CUSTOM, label: 'A medida'}),
])

/** Los de una obra, que se mira entera si no se dice otra cosa. */
export const WORKS_PERIODS = Object.freeze([Object.freeze({value: WHOLE, label: 'Toda la obra'}), ...PERIODS])

/** Lo que dice la URL; un nombre que no se conoce o un día mal escrito es como no decirlo. */
export function readPeriod(params, periods = PERIODS) {
    const from = dayOf(params.get('from'))
    const to = dayOf(params.get('to'))
    if (from !== null || to !== null) {
        return {period: CUSTOM, from, to}
    }
    const period = params.get('period')
    return {period: periods.some((known) => known.value === period) ? period : periods[0].value, from: null, to: null}
}

/** Lo que viaja en la URL de un periodo. */
export function periodParams({period, from, to}, periods = PERIODS) {
    if (period === CUSTOM) {
        return {from, to}
    }
    return period === periods[0].value ? {} : {period}
}

/** Sus dos días, YYYY-MM-DD, en la zona del navegador: es donde es hoy para quien mira. */
export function datesOf({period, from, to}, today = new Date()) {
    const year = today.getFullYear()
    const month = today.getMonth()
    const day = today.getDate()
    switch (period) {
        case CUSTOM: return {from, to}
        case WHOLE: return {from: null, to: null}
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

export const periodText = (from, to) => `del ${formatDate(from)} al ${formatDate(to)}`

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

/** «2026-03» como «mar», y con su año si el periodo pasa de uno. */
export function monthText(month, withYear = false) {
    const [year, number] = month.split('-')
    const name = MONTHS[Number(number) - 1] ?? month
    return withYear ? `${name} ${year.slice(2)}` : name
}

/** «jul 2027»: el mes de un día; una raya si no hay día. */
export function monthOfDay(day) {
    const [year, number] = (day ?? '').split('-')
    return number ? `${MONTHS[Number(number) - 1]} ${year}` : '—'
}
