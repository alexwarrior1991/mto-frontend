import {MultiSelect, Select, TextInput} from '@mantine/core'
import {assetSummaryOf, searchAssets} from '../../api/maintenance/assets.js'
import {isAssignableTeam} from '../../api/maintenance/catalogs.js'
import {assetLabel, taskTypeLabel, teamLabel} from '../../api/maintenance/values.js'
import {searchPeople} from '../../api/resources/people.js'
import {personLabel} from '../../api/resources/values.js'
import {P} from '../../auth/permissions.js'
import {useSession} from '../../auth/sessionContext.js'
import ServerSearchMultiSelect from '../../ui/ServerSearchMultiSelect.jsx'
import ServerSearchSelect from '../../ui/ServerSearchSelect.jsx'
import {maintenanceKey} from './useMaintenance.js'

/**
 * Los desplegables de mantenimiento (el port de MaintenancePickers):
 * - los activos son miles y se buscan en el servidor mientras se escribe, por su nombre de campo y
 *   solo los activos (el servicio rechaza trabajo sobre uno desactivado, 409 AST-001);
 * - equipos y tipos de tarea son pocos y vienen enteros de su catálogo;
 * - vías, estaciones y paquetes, de los nombres de mto-configuration.
 * Lo que ya tiene el campo se ve aunque ya no se ofrezca: el equipo retirado de una orden, un tipo de
 * tarea dado de baja o la vía que no se sabe nombrar (#id).
 */

const RESULTS = 50
// Las personas se filtran aquí por su usuario (el servicio no lo filtra): se piden más, como en el backoffice.
const PEOPLE_RESULTS = 200

const NO_FILTERS = Object.freeze({})

/**
 * Un activo buscado en el servidor. El valor es su resumen ({id, code, name, type, trackId…}).
 *
 * @param {string|null} [type] solo los de ese tipo; null, cualquiera
 * @param {object} [filters] además, {executionPackageId, trackId, stationId}: lo de una orden, que es de un solo EP
 */
export function AssetPicker({type = null, filters = NO_FILTERS, value, onChange, placeholder = 'Escribe su nombre: 12-2.27, HSA-NS5…', ...props}) {
    const search = async (text, {signal}) => {
        const page = await searchAssets({...filters, type, enabled: true, name: text, size: RESULTS, sort: null}, {signal})
        return page.content.map(toAssetOption)
    }
    return (
        <ServerSearchSelect {...props} queryKey={maintenanceKey('picker', 'assets', type, filters)} search={search}
                            current={value ? toAssetOption(value) : null} value={value?.id ?? null}
                            onChange={(_id, option) => onChange(option?.entry ?? null)} searchWhenEmpty clearable
                            placeholder={placeholder}/>
    )
}

/**
 * Varios activos de un tipo, buscados en el servidor entre los activos (los seccionadores que se abren
 * en un turno, los que se eligen al generar). El valor son sus ids; current, los resúmenes que ya tenía
 * el campo, para nombrarlos; filters, como en AssetPicker.
 */
export function AssetsMultiPicker({type, filters = NO_FILTERS, current = [], value, onChange, placeholder = 'Escribe su nombre: HSA-NS5…', ...props}) {
    const search = async (text, {signal}) => {
        const page = await searchAssets({...filters, type, enabled: true, name: text, size: RESULTS, sort: null}, {signal})
        return page.content.map(toAssetOption)
    }
    return (
        <ServerSearchMultiSelect {...props} queryKey={maintenanceKey('picker', 'assets', type, 'multi', filters)} search={search}
                                 current={(current ?? []).map(toAssetOption)} value={value ?? []} onChange={(ids) => onChange(ids)}
                                 searchWhenEmpty clearable placeholder={placeholder}/>
    )
}

function toAssetOption(asset) {
    return {value: asset.id, label: assetLabel(asset), entry: assetSummaryOf(asset)}
}

/**
 * Un equipo para un trabajo: se ofrecen los activos que vienen de mto-resources (con otro, el servicio
 * responde 409 TEA-001), y el que ya tenía el campo aunque ya no se ofrezca (retirado, o local de antes).
 *
 * @param {Array} teams todos los equipos del catálogo
 * @param {object|null} [current] el equipo que ya tenía el campo ({id, code, name}), para nombrarlo
 */
export function TeamSelect({teams, current = null, value, onChange, ...props}) {
    const options = (teams ?? []).filter(isAssignableTeam).map((team) => ({value: team.id, label: teamLabel(team)}))
    const data = current && !options.some((option) => option.value === current.id)
        ? [{value: current.id, label: `${teamLabel(current)} (ya no se ofrece)`}, ...options]
        : options
    return <Select {...props} data={data} value={value ?? null} onChange={onChange} clearable searchable nothingFoundMessage="Ningún equipo"/>
}

/**
 * Varios tipos de tarea, por su código. Los que ya tenía el campo y ya no están en el catálogo se ven,
 * con su código.
 */
export function TaskTypesSelect({types, value, onChange, ...props}) {
    const options = (types ?? []).map((type) => ({value: type.code, label: taskTypeLabel(type)}))
    const missing = (value ?? []).filter((code) => !options.some((option) => option.value === code)).map((code) => ({value: code, label: code}))
    return <MultiSelect {...props} data={[...missing, ...options]} value={value ?? []} onChange={onChange} searchable clearable
                        nothingFoundMessage="Ningún tipo de tarea"/>
}

/** La persona de una orden o de una tarea como opción: su valor es su nombre de usuario. */
function assignedUserOption(person) {
    return {value: person.username, label: `${personLabel(person)} (${person.username})`}
}

/**
 * A quién se le puede asignar: tiene usuario y el servicio no dice que esté desactivado en Keycloak
 * (userEnabled: false). Quien no lo dice (null, o un servicio anterior, sin la clave) se ofrece.
 */
function canBeAssigned(person) {
    return String(person.username ?? '').trim() !== '' && person.userEnabled !== false
}

async function searchPeopleWithUser(text, {signal}) {
    const page = await searchPeople({search: text, active: true, size: PEOPLE_RESULTS}, {signal})
    return page.content.filter(canBeAssigned).map(assignedUserOption)
}

/**
 * La persona a la que se asigna una orden o una tarea: su nombre de usuario. Con resources-read se elige
 * entre las personas activas de Recursos que tienen usuario y no lo tienen desactivado (otra cosa sería el
 * 400 VAL-001 del servicio); lo que ya tenía el campo se ve y se conserva aunque no se encuentre. Sin
 * resources-read, el texto de siempre.
 *
 * @param {string} value el nombre de usuario, o '' sin nadie
 * @param {Function} onChange (nombre de usuario | '')
 */
export function AssignedUserField({value, onChange, maxLength, ...props}) {
    const session = useSession()
    if (!session.has(P.RESOURCES_READ)) {
        return <TextInput {...props} maxLength={maxLength} value={value ?? ''} onChange={(event) => onChange(event.currentTarget.value)}/>
    }
    const username = String(value ?? '').trim()
    return (
        <ServerSearchSelect {...props} queryKey={maintenanceKey('picker', 'assigned-user')} search={searchPeopleWithUser}
                            current={username ? {value: username, label: username} : null} value={username || null}
                            onChange={(next) => onChange(next ?? '')} searchWhenEmpty clearable
                            clearButtonProps={{'aria-label': 'Quitar la persona'}} placeholder="Escribe su nombre o su código"/>
    )
}
