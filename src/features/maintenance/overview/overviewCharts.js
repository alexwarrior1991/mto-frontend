import {formatQuantity} from '../../../ui/format.js'

/** Las cuentas de las gráficas del panel: ninguna suma lo que ya suma el servicio, solo la pasan a tamaños. */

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
