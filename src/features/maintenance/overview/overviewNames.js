import {namedPlace} from '../../infrastructure/placeNames.js'

/**
 * Los nombres que le faltan a lo que responde mantenimiento, completados una vez y al leer la respuesta (`namedPlace` dice por
 * qué faltan).
 *
 * @param names lo que da useConfigurationNames
 */
export function namedDashboard(dashboard, names) {
    const named = (rows) => rows.map((row) => namedPlace(row, names))
    return {...dashboard, byPackage: named(dashboard.byPackage), byTrack: named(dashboard.byTrack), openTracks: named(dashboard.openTracks)}
}

export function namedMap(map, names) {
    return {...map, tracks: map.tracks.map((track) => ({
        ...namedPlace(track, names),
        stations: track.stations.map((station) => namedStation(station, names)),
    }))}
}

function namedStation(station, names) {
    if (station.name) {
        return station
    }
    const known = names.stationRow(station.stationId)
    return {...station, name: known?.name ?? null, fullName: known?.fullName ?? null}
}
