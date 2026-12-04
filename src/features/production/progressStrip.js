/**
 * Las cuentas puras de la tira de una vía: cada elemento es una columna, en el orden que dio el servicio,
 * y cada actividad una fila. Nada se ordena ni se interpreta aquí.
 */

export const CELL = 18
export const GAP = 2
export const LABEL_WIDTH = 230
export const HEADER_HEIGHT = 16

export const STATE_COLORS = Object.freeze({
    DONE: '#2f9e44',
    DRAFT: '#f08c00',
    PENDING: '#dee2e6',
})

export function columnX(index) {
    return LABEL_WIDTH + index * (CELL + GAP)
}

export function rowY(index) {
    return HEADER_HEIGHT + index * (CELL + GAP)
}

export function stripWidth(columns) {
    return LABEL_WIDTH + Math.max(columns, 1) * (CELL + GAP)
}

export function stripHeight(rows) {
    return HEADER_HEIGHT + Math.max(rows, 1) * (CELL + GAP)
}

/**
 * Las actividades que se miden sobre elementos de un tipo y los elementos de ese tipo de la vía: una tira
 * por tipo, porque un perfil y una ménsula no comparten actividades.
 */
export function stripOf(progress, type) {
    const elements = (progress?.elements ?? []).filter((element) => element.type === type)
    const activities = (progress?.activities ?? []).filter((activity) => activity.scope === type)
    return {elements, activities}
}

/** Los tipos de elemento que tienen algo que pintar en la vía, en el orden de la obra. */
export function stripTypes(progress) {
    return ['PROFILE', 'CANTILEVER', 'DISCONNECTOR', 'SECTION_INSULATOR'].filter((type) => {
        const {elements, activities} = stripOf(progress, type)
        return elements.length > 0 && activities.length > 0
    })
}
