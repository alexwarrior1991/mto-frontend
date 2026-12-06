/**
 * Lo que exigen los formularios de producción antes de llamar: lo evidente. Las reglas (un parte por
 * equipo y turno, lo que aplica a cada elemento, los metros que caben en un cantón) las decide el servicio.
 */

export const WIRE_RUN_LENGTHS = Object.freeze({code: 40, notes: 500})
export const ACTIVITY_LENGTHS = Object.freeze({name: 150})
export const ENTRY_LENGTHS = Object.freeze({notes: 500})
export const REJECT_LENGTH = 500

const DECIMAL = /^[+-]?(\d+\.?\d*|\.\d+)$/

export function requiredText(message, length) {
    return (value) => {
        const text = typeof value === 'string' ? value.trim() : ''
        if (text === '') {
            return message
        }
        return length && text.length > length ? `Como mucho ${length} caracteres` : null
    }
}

export function maxLength(length) {
    return (value) => (typeof value === 'string' && value.trim().length > length ? `Como mucho ${length} caracteres` : null)
}

export function required(message) {
    return (value) => (value === null || value === undefined || value === '' ? message : null)
}

/**
 * Una cifra con su columna: `integers` enteros y `decimals` decimales, con signo si `signed`. Vacía vale
 * si no es obligatoria. Lo que no es un número es un error, no un null: Number('5,4') borraría la medida.
 */
export function figure({integers, decimals, signed = false, positive = false, requiredMessage = null}) {
    return (value) => {
        const text = value === null || value === undefined ? '' : String(value).trim()
        if (text === '') {
            return requiredMessage
        }
        if (!DECIMAL.test(text)) {
            return 'No es un número'
        }
        const [whole, fraction = ''] = text.replace(/^[+-]/, '').split('.')
        if (whole.replace(/^0+(?=\d)/, '').length > integers) {
            return `Como mucho ${integers} cifras enteras`
        }
        if (fraction.length > decimals) {
            return `Como mucho ${decimals} decimales`
        }
        const number = Number(text)
        if (!signed && number < 0) {
            return 'No puede ser negativo'
        }
        if (positive && number <= 0) {
            return 'Tiene que ser mayor que cero'
        }
        return null
    }
}

/** Un kp de una vía, en metros: con signo, 9 enteros y 3 decimales. */
export const kpFigure = (requiredMessage = null) => figure({integers: 9, decimals: 3, signed: true, requiredMessage})

/** Una cantidad de almacén: mayor que cero, 13 enteros y 6 decimales, la columna de mto-stock. */
export const stockQuantity = (requiredMessage = null) => figure({integers: 13, decimals: 6, positive: true, requiredMessage})

/** Unos metros: mayores que cero, 9 enteros y 3 decimales. */
export const metresFigure = (requiredMessage = null) => figure({integers: 9, decimals: 3, positive: true, requiredMessage})

/** Un KP de un tramo: con signo, 9 enteros y 3 decimales; vacío vale, porque el tramo es opcional. */
export const stretchKpFigure = figure({integers: 9, decimals: 3, signed: true})

const blank = (value) => value === null || value === undefined || String(value).trim() === ''

/**
 * Lo que se comprueba de un tramo antes de llamar: los dos KP o ninguno, y distintos. Que caiga dentro del cantón
 * lo dice el servicio. Devuelve el error de cada campo, o nulo.
 */
export function stretchErrors(fromKp, toKp) {
    const errors = {fromKp: stretchKpFigure(fromKp), toKp: stretchKpFigure(toKp)}
    if (!errors.fromKp && !errors.toKp && blank(fromKp) !== blank(toKp)) {
        errors[blank(fromKp) ? 'fromKp' : 'toKp'] = 'Con un KP va también el otro'
    }
    if (!errors.fromKp && !errors.toKp && !blank(fromKp) && Number(fromKp) === Number(toKp)) {
        errors.toKp = 'Tiene que ser otro KP'
    }
    return errors
}

/** Si el tramo está dicho entero y bien: entonces los metros pueden ir vacíos. */
export function hasStretch(fromKp, toKp) {
    const errors = stretchErrors(fromKp, toKp)
    return !blank(fromKp) && !blank(toKp) && !errors.fromKp && !errors.toKp
}

/** Las horas de una persona en un parte: de 0 a 24, con dos decimales. */
export function hoursFigure(value) {
    const problem = figure({integers: 2, decimals: 2, requiredMessage: 'Las horas son obligatorias'})(value)
    if (problem) {
        return problem
    }
    return Number(value) > 24 ? 'Como mucho 24 horas' : null
}

/** El fin no es anterior al inicio. */
export function notBefore(startField, message) {
    return (value, values) => {
        const start = values[startField]
        if (!value || !start) {
            return null
        }
        return String(value) < String(start) ? message : null
    }
}
