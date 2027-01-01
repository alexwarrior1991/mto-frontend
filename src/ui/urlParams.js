/**
 * Lo que una pantalla lleva en la URL: los ids como texto, como en los desplegables, y una lista, separada por comas. Lo que no
 * se entiende se lee como si no estuviera.
 */

/** Solo lo que dice algo. */
export function paramsOf(values) {
    const params = new URLSearchParams()
    for (const [key, value] of Object.entries(values)) {
        if (value !== null && value !== undefined && value !== '') {
            params.set(key, value)
        }
    }
    return params
}

/** «/produccion/panel?executionPackageId=8»: una ruta con su query, o a secas. */
export function pathWith(path, values) {
    const search = paramsOf(values).toString()
    return search ? `${path}?${search}` : path
}

export function idOf(value) {
    return /^\d{1,15}$/.test(value ?? '') ? String(Number(value)) : null
}

export const numberOf = (id) => (id === null || id === undefined ? null : Number(id))

export const listOf = (value) => [...new Set((value ?? '').split(',').map((part) => part.trim()).filter(Boolean))]

/** Un día, YYYY-MM-DD. */
export function dayOf(value) {
    return /^\d{4}-\d{2}-\d{2}$/.test(value ?? '') ? value : null
}
