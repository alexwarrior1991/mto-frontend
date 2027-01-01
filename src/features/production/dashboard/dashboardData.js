import {namedPlace} from '../../infrastructure/placeNames.js'

/** Lo que el panel saca de la respuesta sin recalcular nada: los nombres que le faltan, qué se enseña primero y en qué orden. */

/** Los nombres que mto-production no tenga, completados una vez y al leer la respuesta (`namedPlace` dice por qué faltan). */
export function namedDashboard(dashboard, names) {
    const named = (rows) => rows.map((row) => namedPlace(row, names))
    return {...namedPlace(dashboard, names), byPackage: named(dashboard.byPackage), byTrack: named(dashboard.byTrack)}
}

/** Las que van por detrás de lo previsto, la peor primero. */
export function furthestBehind(activities) {
    return activities.filter((activity) => activity.situation === 'BEHIND')
        .sort((left, right) => Number(left.progress.gap) - Number(right.progress.gap))
}

/** La actividad con la que se abre «Hecho cada mes»: la más atrasada de las que llevan algo con fecha; si no, la primera que lo lleve. */
export function monthlyActivity(activities) {
    const dated = activities.filter((activity) => activity.months.some((month) => Number(month.done) > 0))
    return furthestBehind(dated)[0] ?? dated[0] ?? activities[0] ?? null
}

/** Si los meses pasan de un año, cada uno dice el suyo. */
export function spansYears(months) {
    return months.length > 0 && months[0].month.slice(0, 4) !== months.at(-1).month.slice(0, 4)
}
