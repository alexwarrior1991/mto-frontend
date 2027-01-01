import {idOf, numberOf, paramsOf} from '../urlParams.js'
import {datesOf, PERIODS, periodParams, readPeriod} from './period.js'

/**
 * Lo que se mira en un panel (todo, un paquete o una vía, y su periodo), que viaja en la URL, igual en las dos aplicaciones: el
 * enlace lleva a lo mismo, y «Abrir en el backoffice» también.
 *
 * @param periods los periodos que ofrece ese panel; el primero es el que se mira sin decir ninguno
 */
export function readDashboardSelection(params, periods = PERIODS) {
    return {packageId: idOf(params.get('executionPackageId')), trackId: idOf(params.get('trackId')), ...readPeriod(params, periods)}
}

export function dashboardParams({packageId, trackId, ...period}, periods = PERIODS) {
    return paramsOf({executionPackageId: packageId, trackId, ...periodParams(period, periods)})
}

/** Lo que se pide al servicio. */
export function dashboardQuery({packageId, trackId, ...period}, today) {
    return {executionPackageId: numberOf(packageId), trackId: numberOf(trackId), ...datesOf(period, today)}
}
