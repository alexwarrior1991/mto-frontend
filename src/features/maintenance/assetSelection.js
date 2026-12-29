/**
 * Qué activos se buscan: el tipo, el paquete, la vía y la estación, que viajan en la URL
 * (?type=PROFILE&executionPackageId=4&trackId=7) para volver a lo mismo desde una orden y para que «Abrir en el
 * backoffice» lleve a la misma lista. Los ids van como texto, como en los desplegables.
 */

/** Los tipos, en el orden en que se ofrecen, con cómo se cuentan y un nombre de ejemplo. type null es todos. */
export const ASSET_KINDS = Object.freeze([
    {type: null, label: 'Todos', one: 'activo', many: 'activos', example: '12-2.27, HSA-NS5…'},
    {type: 'PROFILE', label: 'Perfiles', one: 'perfil', many: 'perfiles', example: '12-2.27'},
    {type: 'SECTION_INSULATOR', label: 'Aisladores de sección', one: 'aislador', many: 'aisladores', example: 'SI W31-W41'},
    {type: 'DISCONNECTOR', label: 'Seccionadores', one: 'seccionador', many: 'seccionadores', example: 'HSA-NS5'},
    {type: 'TRACK_SECTION', label: 'Tramos de vía', one: 'tramo', many: 'tramos', example: 'Tramo norte'},
])

export const assetKindOf = (type) => ASSET_KINDS.find((kind) => kind.type === type) ?? ASSET_KINDS[0]

/** Un perfil no lleva estación en mto-maintenance: filtrar por ella no daría ninguno. */
export const hasStation = (type) => type !== 'PROFILE'

const PARAMS = {type: 'type', packageId: 'executionPackageId', trackId: 'trackId', stationId: 'stationId'}

/** Lo que dice la URL; lo que no se entiende se ignora. */
export function readAssetSelection(params) {
    const idOf = (name) => (/^\d{1,15}$/.test(params.get(name) ?? '') ? String(Number(params.get(name))) : null)
    const type = params.get(PARAMS.type)
    return withoutUselessStation({
        type: type !== null && ASSET_KINDS.some((kind) => kind.type === type) ? type : null,
        packageId: idOf(PARAMS.packageId), trackId: idOf(PARAMS.trackId), stationId: idOf(PARAMS.stationId),
    })
}

/** La URL de una selección: lo que no se elige no viaja. */
export function assetSelectionParams(selection) {
    const params = new URLSearchParams()
    for (const [key, value] of Object.entries(withoutUselessStation(selection))) {
        if (value !== null) {
            params.set(PARAMS[key], value)
        }
    }
    return params
}

const withoutUselessStation = (selection) => (hasStation(selection.type) ? selection : {...selection, stationId: null})
