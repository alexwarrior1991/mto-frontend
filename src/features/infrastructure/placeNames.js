/** Cómo se nombran un paquete y una vía en los paneles y en el mapa de mantenimiento: por su nombre, o con su id si no se sabe. */

export const packageText = (id, name) => name ?? (id === null || id === undefined ? 'Sin paquete' : `Paquete #${id}`)

export const trackText = (id, name) => name ?? (id === null || id === undefined ? 'Sin vía' : `Vía #${id}`)

/** «EP6 · TRACK 1». */
export function trackOfPackage({executionPackageId, executionPackageName, trackId, trackName}) {
    return `${packageText(executionPackageId, executionPackageName)} · ${trackText(trackId, trackName)}`
}

/**
 * Los nombres que le faltan a algo que dice de qué paquete y de qué vía es, con sus cuatro claves. Los servicios guardan los de
 * mto-configuration, pero de lo que ya existía solo los tienen desde que se republican, y mientras tanto los dan a null. La
 * pantalla ya los conoce, por sus desplegables: se completan al leer la respuesta, para que nada de lo que se dibuja tenga que
 * saberlo. Lo que tampoco se sabe aquí (sin config-read, o un maestro borrado) se queda a null, y se dice con su id.
 *
 * @param names lo que da useConfigurationNames
 */
export function namedPlace(row, names) {
    return {
        ...row,
        executionPackageName: row.executionPackageName ?? names.packageRow(row.executionPackageId)?.name ?? null,
        trackName: row.trackName ?? names.trackRow(row.trackId)?.name ?? null,
    }
}
