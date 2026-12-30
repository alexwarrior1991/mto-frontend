/**
 * Los nombres que le faltan a lo que responde mantenimiento. mto-maintenance guarda los de los paquetes, las vías y las
 * estaciones de mto-configuration, pero de lo que ya existía solo los tiene desde que se republican, y mientras tanto los da a
 * null. La pantalla ya los conoce, por sus desplegables: aquí se completan, una vez y al leer la respuesta, para que nada de lo
 * que se dibuja tenga que saberlo. Lo que tampoco se sabe aquí (sin config-read, o un maestro borrado) se queda a null, y se
 * dice con su id.
 *
 * @param names lo que da useConfigurationNames
 */
export function namedDashboard(dashboard, names) {
    const named = (rows) => rows.map((row) => namedTrack(row, names))
    return {...dashboard, byPackage: named(dashboard.byPackage), byTrack: named(dashboard.byTrack), openTracks: named(dashboard.openTracks)}
}

export function namedMap(map, names) {
    return {...map, tracks: map.tracks.map((track) => ({
        ...namedTrack(track, names),
        stations: track.stations.map((station) => namedStation(station, names)),
    }))}
}

/** Todo lo que dice de qué paquete y de qué vía es, con las mismas cuatro claves. */
function namedTrack(row, names) {
    return {
        ...row,
        executionPackageName: row.executionPackageName ?? names.packageRow(row.executionPackageId)?.name ?? null,
        trackName: row.trackName ?? names.trackRow(row.trackId)?.name ?? null,
    }
}

function namedStation(station, names) {
    if (station.name) {
        return station
    }
    const known = names.stationRow(station.stationId)
    return {...station, name: known?.name ?? null, fullName: known?.fullName ?? null}
}
