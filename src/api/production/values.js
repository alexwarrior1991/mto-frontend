import {prefixOf} from '../services.js'

/**
 * Lo que comparten los módulos de mto-production: su prefijo y cómo se nombra un equipo y un elemento.
 */

export function productionPath(...segments) {
    return [prefixOf('mto-production'), ...segments.map((segment) => encodeURIComponent(segment))].join('/')
}

/** «C-01 · Construcción 1», o solo el código si el nombre no dice más. */
export function teamLabel(team) {
    if (!team) {
        return ''
    }
    const code = team.code ?? team.teamCode ?? ''
    const name = typeof (team.name ?? team.teamName) === 'string' ? (team.name ?? team.teamName).trim() : ''
    return name && name !== code ? `${code} · ${name}` : code
}

/** Cómo se dice un kp, que viaja en metros: «68+205». Lo que no es un número se enseña tal cual. */
export function formatKp(kp) {
    if (kp === null || kp === undefined || kp === '') {
        return ''
    }
    const metres = Number(kp)
    if (!Number.isFinite(metres)) {
        return String(kp)
    }
    const sign = metres < 0 ? '-' : ''
    const absolute = Math.abs(metres)
    const kilometres = Math.trunc(absolute / 1000)
    const rest = Math.round((absolute - kilometres * 1000) * 1000) / 1000
    const [whole, decimals] = String(rest).split('.')
    return `${sign}${kilometres}+${whole.padStart(3, '0')}${decimals ? `.${decimals}` : ''}`
}
