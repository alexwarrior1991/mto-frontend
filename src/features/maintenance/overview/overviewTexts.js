import {formatDate} from '../../../ui/format.js'

/** Cómo se nombra lo del panel y el mapa: con su nombre (overviewNames.js completa los que falten), o con su id si no se sabe. */

export const packageText = (id, name) => name ?? (id === null || id === undefined ? 'Sin paquete' : `Paquete #${id}`)

export const trackText = (id, name) => name ?? (id === null || id === undefined ? 'Sin vía' : `Vía #${id}`)

/** «EP6 · TRACK 1». */
export function trackOfPackage({executionPackageId, executionPackageName, trackId, trackName}) {
    return `${packageText(executionPackageId, executionPackageName)} · ${trackText(trackId, trackName)}`
}

export const periodText = (from, to) => `del ${formatDate(from)} al ${formatDate(to)}`

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

/** «2026-03» como «mar», y con su año si el periodo pasa de uno. */
export function monthText(month, withYear = false) {
    const [year, number] = month.split('-')
    const name = MONTHS[Number(number) - 1] ?? month
    return withYear ? `${name} ${year.slice(2)}` : name
}
