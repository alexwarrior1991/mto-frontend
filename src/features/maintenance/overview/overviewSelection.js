import {DEFECT_SEVERITY, DEFECT_SITUATION, CHECK_STATE} from '../../../api/maintenance/enums.js'
import {datesOf, periodParams, readPeriod} from './overviewPeriod.js'

/**
 * Lo que se mira en el panel y en el mapa, que viaja en la URL, igual en las dos aplicaciones: el enlace lleva a lo mismo, y
 * «Abrir en el backoffice» también. Los ids van como texto, como en los desplegables, y lo que no se entiende se ignora.
 */

export const DASHBOARD_PATH = '/mantenimiento/panel'
export const MAP_PATH = '/mantenimiento/mapa'

/** El paquete de «todos»: sin paquete en la URL, el mapa abre por el primero, que toda la obra a la vez es mucho dibujo. */
export const ALL_PACKAGES = 'all'

/** Los activos que se revisan. Un tramo de vía no: se revisan sus perfiles. */
export const CHECKED_TYPES = Object.freeze(['PROFILE', 'DISCONNECTOR', 'SECTION_INSULATOR'])

export const TRACKS_VIEW = 'tracks'
export const GEO_VIEW = 'geo'

const KP = /^-?\d{1,9}(\.\d{1,3})?$/

// ------------------------------------------------------------------------------------------------ el panel

export function readDashboardSelection(params) {
    return {packageId: idOf(params.get('executionPackageId')), trackId: idOf(params.get('trackId')), ...readPeriod(params)}
}

export function dashboardParams({packageId, trackId, ...period}) {
    return paramsOf({executionPackageId: packageId, trackId, ...periodParams(period)})
}

/** Lo que se pide al servicio. */
export function dashboardQuery({packageId, trackId, ...period}, today) {
    return {executionPackageId: numberOf(packageId), trackId: numberOf(trackId), ...datesOf(period, today)}
}

// ------------------------------------------------------------------------------------------------ el mapa

/** Un mapa sin buscar nada en él. */
export const NO_FILTERS = Object.freeze({stationId: null, types: [], states: [], severities: [], defects: null, fromKp: '', toKp: ''})

export function readMapSelection(params) {
    const executionPackage = params.get('executionPackageId')
    return {
        packageId: executionPackage === ALL_PACKAGES ? ALL_PACKAGES : idOf(executionPackage),
        trackIds: listOf(params.get('trackId')).map(idOf).filter((id) => id !== null),
        view: params.get('view') === GEO_VIEW ? GEO_VIEW : TRACKS_VIEW,
        stationId: idOf(params.get('stationId')),
        types: listOf(params.get('assetType')).filter((type) => CHECKED_TYPES.includes(type)),
        states: listOf(params.get('state')).filter((state) => CHECK_STATE.isKnown(state)),
        severities: listOf(params.get('severity')).filter((severity) => DEFECT_SEVERITY.isKnown(severity)),
        defects: DEFECT_SITUATION.isKnown(params.get('defects')) ? params.get('defects') : null,
        fromKp: kpOf(params.get('fromKp')),
        toKp: kpOf(params.get('toKp')),
        ...readPeriod(params),
    }
}

export function mapParams({packageId, trackIds, view, stationId, types, states, severities, defects, fromKp, toKp, ...period}) {
    return paramsOf({
        executionPackageId: packageId, trackId: trackIds.join(','), view: view === GEO_VIEW ? GEO_VIEW : null, stationId, assetType: types.join(','),
        state: states.join(','), severity: severities.join(','), defects, fromKp: kpOf(fromKp), toKp: kpOf(toKp), ...periodParams(period),
    })
}

/** Lo que se pide al servicio; un kp a medio escribir todavía no se busca. */
export function mapFilter({packageId, trackIds, stationId, types, states, severities, defects, fromKp, toKp, ...period}, today) {
    return {
        executionPackageId: packageId === ALL_PACKAGES ? null : numberOf(packageId), trackIds: trackIds.map(Number), stationId: numberOf(stationId),
        assetTypes: types, states, severities, defects, fromKp: kpOf(fromKp) || null, toKp: kpOf(toKp) || null, ...datesOf(period, today),
    }
}

/** Si se busca algo: entonces lo que no casa se atenúa. */
export function hasFilters({stationId, types, states, severities, defects, fromKp, toKp}) {
    return stationId !== null || defects !== null || types.length + states.length + severities.length > 0 || Boolean(kpOf(fromKp) || kpOf(toKp))
}

/** El mapa de una vía o de un paquete, para enlazarlo desde el panel con su mismo periodo. */
export function mapPath({packageId = null, trackId = null, ...rest}) {
    const params = mapParams({...NO_FILTERS, view: TRACKS_VIEW, ...rest, packageId, trackIds: trackId === null ? [] : [String(trackId)]})
    const search = params.toString()
    return search ? `${MAP_PATH}?${search}` : MAP_PATH
}

// ------------------------------------------------------------------------------------------------ lo común

function paramsOf(values) {
    const params = new URLSearchParams()
    for (const [key, value] of Object.entries(values)) {
        if (value !== null && value !== undefined && value !== '') {
            params.set(key, value)
        }
    }
    return params
}

function idOf(value) {
    return /^\d{1,15}$/.test(value ?? '') ? String(Number(value)) : null
}

const numberOf = (id) => (id === null ? null : Number(id))

const listOf = (value) => [...new Set((value ?? '').split(',').map((part) => part.trim()).filter(Boolean))]

/** Un kp como número con punto; nada si no lo es. Vale «17+525», como se lee en las pantallas. */
export function kpOf(value) {
    const text = String(value ?? '').trim().replace(',', '.')
    const chainage = /^(-?)(\d+)\+(\d{3}(?:\.\d+)?)$/.exec(text)
    const metres = chainage ? `${chainage[1]}${Number(chainage[2])}${chainage[3]}` : text
    return KP.test(metres) ? String(Number(metres)) : ''
}
