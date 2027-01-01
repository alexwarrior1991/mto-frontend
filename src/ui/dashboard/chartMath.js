import {formatQuantity} from '../format.js'
import {monthText} from './period.js'

/** Las cuentas de las gráficas de los paneles: ninguna suma lo que ya suma el servicio, solo lo pasan a tamaños. */

/** El hueco entre dos trozos de un anillo, en grados. */
const DONUT_GAP = 2

/** Una fracción como porcentaje sin decimales, «48 %»; una raya si no hay de qué. */
export function percentText(ratio) {
    return ratio === null || ratio === undefined ? '—' : `${Math.round(Number(ratio) * 100)} %`
}

/** Un número con un decimal como mucho, «24.8», escrito como los demás de la aplicación; una raya si no hay. */
export function decimalText(value) {
    return value === null || value === undefined ? '—' : formatQuantity(Math.round(Number(value) * 10) / 10)
}

/** Una diferencia entre dos fracciones en puntos y con su signo, «+6.2», «-8»; una raya si no hay. */
export function pointsText(ratio, decimals = 0) {
    if (ratio === null || ratio === undefined) {
        return '—'
    }
    const factor = 10 ** decimals
    const points = Math.round(Number(ratio) * 100 * factor) / factor
    return `${points > 0 ? '+' : ''}${formatQuantity(points)}`
}

/** Un número entero con sus miles separados, «6.980». */
export function groupedText(value) {
    return String(Math.round(Number(value))).replace(/\B(?=(\d{3})+(?!\d))/g, '.')
}

/** «días», o «día» si es uno; nada si no hay cuántos. */
export function daysUnit(days) {
    return days === null || days === undefined ? null : Number(days) === 1 ? 'día' : 'días'
}

/** Los días que se tardó, «24.8 días»; una raya si no se resolvió ninguno. */
export function daysText(days) {
    return [decimalText(days), daysUnit(days)].filter(Boolean).join(' ')
}

/**
 * Los trozos de un anillo como trazos de su circunferencia (pathLength 360): dónde empieza cada uno y cuánto ocupa. Lo que
 * vale cero no ocupa nada, y uno solo da la vuelta entera.
 */
export function donutArcs(slices) {
    const total = slices.reduce((sum, slice) => sum + slice.value, 0)
    if (total === 0) {
        return []
    }
    const present = slices.filter((slice) => slice.value > 0)
    const gap = present.length > 1 ? DONUT_GAP : 0
    let start = 0
    return present.map((slice) => {
        const sweep = (slice.value / total) * 360
        const arc = {...slice, start: start + gap / 2, sweep: Math.max(0.5, sweep - gap)}
        start += sweep
        return arc
    })
}

/** El tope de un eje de recuentos: el primer número redondo que cabe, y sus líneas, de cero a él. */
export function countAxis(values, lines = 4) {
    const max = Math.max(1, ...values)
    const rough = max / lines
    const magnitude = 10 ** Math.floor(Math.log10(rough))
    const step = Math.max(1, [1, 2, 5, 10].map((factor) => factor * magnitude).find((candidate) => candidate >= rough))
    const top = Math.ceil(max / step) * step
    return {top, ticks: Array.from({length: Math.round(top / step) + 1}, (_, index) => index * step)}
}

/** Lo que ocupa cada trozo de una barra, en %, de la barra más larga; los vacíos no se pintan. */
export function barSegments(segments, max) {
    return max > 0 ? segments.filter((segment) => segment.value > 0).map((segment) => ({...segment, percent: (segment.value / max) * 100})) : []
}

export const totalOf = (segments) => segments.reduce((sum, segment) => sum + segment.value, 0)

/**
 * Lo que ocupa cada trozo de una barra que va de 0 a 100 %, uno detrás de otro, y dónde cae su marca; los vacíos no se pintan y
 * nada se sale.
 *
 * @param segments cada uno con su fracción, de 0 a 1, en `value`
 * @param mark la fracción que se marca, o null
 */
export function scaleSegments(segments, mark = null) {
    let start = 0
    const pieces = []
    for (const segment of segments) {
        const percent = Math.min(100 - start, Math.max(0, Number(segment.value) * 100))
        if (percent > 0) {
            pieces.push({...segment, start, percent})
            start += percent
        }
    }
    return {pieces, mark: mark === null || mark === undefined ? null : Math.min(100, Math.max(0, Number(mark) * 100))}
}

// ------------------------------------------------------------------------------------------------ la curva

/** El dibujo de la curva, en sus unidades: la tarjeta lo estira. */
export const CURVE = Object.freeze({width: 620, height: 214, left: 38, right: 12, top: 12, bottom: 24})
/** Los meses que caben escritos debajo sin pisarse. */
const MAX_MONTHS = 17
/** Los días que tiene que tener un mes en el periodo para que quepa su nombre. */
const MIN_MONTH_DAYS = 10
/** Lo que ocupa una cifra al lado de su punto: más cerca del borde, va al otro lado. */
const LABEL_ROOM = 92

const DAY_MS = 86_400_000
const dayNumber = (day) => Date.parse(`${day}T00:00:00Z`) / DAY_MS

/**
 * La curva del avance, pasada a su dibujo: cada día en su sitio, no uno por punto, porque no están a la misma distancia.
 *
 * @param {Array<{date: string, ratio: number|null, plannedRatio: number|null}>} points del primero al último
 * @param {string} asOf hasta qué día hay real; de él salen las dos cifras escritas
 */
export function curveLayout(points, asOf) {
    const first = dayNumber(points[0].date)
    const span = Math.max(1, dayNumber(points.at(-1).date) - first)
    const plotWidth = CURVE.width - CURVE.left - CURVE.right
    const plotHeight = CURVE.height - CURVE.top - CURVE.bottom
    const xOf = (day) => round(CURVE.left + ((dayNumber(day) - first) / span) * plotWidth)
    const yOf = (ratio) => round(CURVE.top + (1 - Math.min(1, Math.max(0, Number(ratio)))) * plotHeight)
    const pathOf = (key) => points.filter((point) => hasValue(point[key]))
        .map((point, index) => `${index === 0 ? 'M' : 'L'}${xOf(point.date)} ${yOf(point[key])}`).join(' ')
    const base = yOf(0)
    const actual = pathOf('ratio')
    const reached = points.filter((point) => hasValue(point.ratio))
    return {
        actual,
        planned: pathOf('plannedRatio'),
        area: reached.length > 1 ? `${actual} L${xOf(reached.at(-1).date)} ${base} L${xOf(reached[0].date)} ${base} Z` : '',
        lines: [0, 0.25, 0.5, 0.75, 1].map((ratio) => ({ratio, y: yOf(ratio)})),
        months: monthMarks(points[0].date, points.at(-1).date).map((mark) => ({...mark, x: xOf(mark.day)})),
        today: todayOf(points.find((point) => point.date === asOf), {xOf, yOf, base}),
        strips: points.map((point, index) => {
            const from = index === 0 ? CURVE.left : (xOf(points[index - 1].date) + xOf(point.date)) / 2
            const to = index === points.length - 1 ? CURVE.width - CURVE.right : (xOf(point.date) + xOf(points[index + 1].date)) / 2
            return {...point, x: round(from), width: round(to - from)}
        }),
        base,
    }
}

/** Las dos cifras de ese día: la de arriba, hacia dentro y por encima de su punto; la de abajo, por debajo. Así no pisan las curvas. */
function todayOf(point, {xOf, yOf, base}) {
    if (!point) {
        return null
    }
    const x = xOf(point.date)
    const marks = [
        {key: 'actual', ratio: point.ratio},
        {key: 'planned', ratio: point.plannedRatio},
    ].filter((mark) => hasValue(mark.ratio)).map((mark) => ({...mark, y: yOf(mark.ratio)}))
    const top = Math.min(...marks.map((mark) => mark.y))
    const upper = marks.find((mark) => mark.y === top)
    return {x, marks: marks.map((mark) => ({...mark, label: mark === upper
        ? {x: x < LABEL_ROOM ? x + 9 : x - 9, y: Math.max(CURVE.top + 8, mark.y - 7), anchor: x < LABEL_ROOM ? 'start' : 'end'}
        : lowerLabel(x, mark.y, base)}))}
}

/** Cerca del borde va a la izquierda, debajo de la curva y no encima. */
function lowerLabel(x, y, base) {
    return x > CURVE.width - LABEL_ROOM
        ? {x: x - 9, y: Math.min(base - 4, y + 20), anchor: 'end'}
        : {x: x + 9, y: Math.min(base - 4, y + 13), anchor: 'start'}
}

/** Los meses del periodo, cada uno en el centro de sus días, con su año en el primero y en cada enero; si son muchos, uno de cada varios. */
function monthMarks(from, to) {
    const marks = []
    for (let [year, month] = from.split('-').map(Number); ; month += 1) {
        const start = Math.max(Date.UTC(year, month - 1, 1) / DAY_MS, dayNumber(from))
        const end = Math.min(Date.UTC(year, month, 0) / DAY_MS, dayNumber(to))
        if (start > dayNumber(to)) {
            break
        }
        marks.push({key: isoDay(start).slice(0, 7), day: isoDay((start + end) / 2), days: end - start + 1})
    }
    const readable = marks.length === 1 ? marks : marks.filter((mark) => mark.days >= MIN_MONTH_DAYS)
    const every = Math.ceil(readable.length / MAX_MONTHS)
    return readable.filter((_, index) => index % every === 0)
        .map(({key, day}, index) => ({key, day, label: monthText(key, index === 0 || key.endsWith('-01') || every > 1)}))
}

const isoDay = (number) => new Date(Math.floor(number) * DAY_MS).toISOString().slice(0, 10)
const hasValue = (value) => value !== null && value !== undefined
const round = (value) => Math.round(value * 10) / 10
