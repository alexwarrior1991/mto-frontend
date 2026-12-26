import {disconnectorsOf} from '../../api/configuration/masters.js'
import {formatKp} from '../../api/production/values.js'
import {formatQuantity} from '../../ui/format.js'

/**
 * Lo que dice la ficha de un perfil (el port de ProfileSheetDialog del backoffice), fuera del dibujo: su título,
 * dónde está en su vía y sus datos, en las unidades del maestro (README_API.md §4 bis de mto-configuration). Lo
 * que no viene se dice con una raya.
 */

export const NONE = '—'

/** Una entrada de catálogo: su código y, si dice algo más, su descripción. */
export function entryText(entry) {
    if (!entry?.code) {
        return NONE
    }
    return entry.description && entry.description !== entry.code ? `${entry.code} · ${entry.description}` : entry.code
}

/** La clave de la ficha de un perfil en la caché de React Query. */
export function profileSheetKey(id) {
    return ['configuration', 'profiles', id, 'sheet']
}

/** Los códigos de varias entradas de catálogo, «EMT-1, EMT-2»; ninguna es el texto vacío. */
export function codesText(entries) {
    return (entries ?? []).map((entry) => entry?.code).filter(Boolean).join(', ')
}

/** Varias entradas de catálogo, por código; ninguna es la raya. */
export function entriesText(entries) {
    return codesText(entries) || NONE
}

/** Una medida con su unidad, sin ceros de más; sin valor, la raya. */
export function measureOrNone(value, unit) {
    const text = formatQuantity(value)
    return text === '' ? NONE : `${text} ${unit}`
}

/** «Perfil 17-1.20 · KP 17+525». */
export function sheetTitle(profile) {
    const kp = formatKp(profile?.kp)
    return [`Perfil ${profile?.profileId ?? `#${profile?.id ?? ''}`}`, kp ? `KP ${kp}` : null].filter(Boolean).join(' · ')
}

/** «Perfil 42 de 312 de la vía». */
export function positionText(sheet) {
    return `Perfil ${sheet.position} de ${sheet.count} de la vía`
}

/** El vecino en el botón: «17-1.19 (kp 17+473.5)». */
export function neighbourText(neighbour) {
    if (!neighbour) {
        return ''
    }
    const kp = formatKp(neighbour.kp)
    return kp ? `${neighbour.profileId} (kp ${kp})` : String(neighbour.profileId ?? `#${neighbour.id}`)
}

/** Los datos del perfil, en el orden de su editor. */
export function profileFacts(profile, references) {
    return [
        ['Identificador', profile.profileId ?? NONE],
        ['KP', formatKp(profile.kp) || NONE],
        ['Vía', profile.trackId === null || profile.trackId === undefined ? NONE : references.trackName(profile.trackId)],
        ['Orden en la vía', profile.orderInTrack ?? NONE],
        ['Estado', entryText(profile.profileStatus)],
        ['Tipo de poste', entryText(profile.poleType)],
        ['Tipo de soporte', entryText(profile.supportType)],
        ['Cimentación', entryText(profile.foundation)],
        ['Cimentación de anclaje', entryText(profile.anchorageFoundation)],
        ['Pórtico', entryText(profile.portal)],
        ['Soporte de retorno', entryText(profile.returnSupport)],
        ['Configuración de montaje', entryText(profile.assemblyConfiguration)],
        ['Seccionamientos', entriesText(profile.sectionings)],
        ['Anclajes', entriesText(profile.anchorages)],
        ['Aparatos de seccionamiento y alimentación', entriesText(profile.sectioningFeedings)],
        ['Seccionadores en el poste', disconnectorsText(profile)],
        ['Coordenadas', coordinatesText(profile)],
    ].map(([label, value]) => ({label, value: String(value)}))
}

/** «41.160812, -8.628512»: la latitud y la longitud del poste con seis decimales; sin las dos, la raya. */
export function coordinatesText(profile) {
    const latitude = coordinateOf(profile?.latitude)
    const longitude = coordinateOf(profile?.longitude)
    return latitude === null || longitude === null ? NONE : `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`
}

function coordinateOf(value) {
    if (value === null || value === undefined || value === '') {
        return null
    }
    const number = Number(value)
    return Number.isFinite(number) ? number : null
}

/** Las medidas del perfil, con sus unidades. */
export function measureFacts(profile) {
    return [
        ['Vano hasta el siguiente', measureOrNone(profile.span, 'm')],
        ['Distancia del eje de la vía al poste', measureOrNone(profile.poleGaugeLocation, 'mm')],
        ['Desnivel del carril a la base del soporte', measureOrNone(profile.railPoleDistance, 'mm')],
        ['Altura del soporte de la ménsula', measureOrNone(profile.heightCantileverSupport, 'mm')],
    ].map(([label, value]) => ({label, value}))
}

/** Una fila por ménsula: su número, su tipo, sus medidas y su brazo. */
export function cantileverRows(profile) {
    return (profile.cantilevers ?? []).slice(0, 3).map((cantilever, index) => ({
        index,
        type: entryText(cantilever.cantileverType),
        cwHeight: measureOrNone(cantilever.cwHeight, 'm'),
        systemHeight: measureOrNone(cantilever.catenaryHeight, 'm'),
        elevation: measureOrNone(cantilever.cwElevation, 'm'),
        wind: measureOrNone(cantilever.windDeflection, 'm'),
        stagger: measureOrNone(cantilever.stagger, 'cm'),
        angle: measureOrNone(cantilever.armAngle, '°'),
        steadyArm: cantilever.steadyArm
            ? [cantilever.steadyArm.steadyArmType?.code, measureOrNone(cantilever.steadyArm.length, 'mm')]
                .filter((part) => part && part !== NONE).join(' · ') || 'Sí'
            : 'Sin brazo',
    }))
}

function disconnectorsText(profile) {
    const names = disconnectorsOf(profile).map((disconnector) => disconnector?.name).filter(Boolean)
    return names.length === 0 ? 'Ninguno' : names.join(', ')
}
