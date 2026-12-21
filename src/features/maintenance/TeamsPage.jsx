import {Group, Stack, Text, Title} from '@mantine/core'
import {IconSitemap, IconTrain} from '@tabler/icons-react'
import {useNavigate} from 'react-router'
import {isActiveTeam, isSynchronizedTeam, teamsByCode, teamVehiclesOf} from '../../api/maintenance/catalogs.js'
import {personLabel} from '../../api/resources/values.js'
import {P} from '../../auth/permissions.js'
import {useSession} from '../../auth/sessionContext.js'
import DataTable from '../../ui/DataTable.jsx'
import RowActionButton from '../../ui/RowActionButton.jsx'
import {useConfigurationNames} from '../infrastructure/useConfigurationNames.js'
import {unitPath, vehiclePath} from '../resources/resourcesRoutes.js'
import {countText, LOCAL_TEAM_LABEL, teamVehiclesText} from './maintenanceTexts.js'
import {useTeams} from './useMaintenance.js'

/**
 * Los equipos de mantenimiento (el port de TeamsView), sin paginar porque son pocos. Se leen: un equipo
 * se crea y se cambia en Recursos > Organigrama (aquí, POST y PUT son siempre 409 TEA-001), y llega con
 * su jefe, su supervisor, sus linemen y sus vehículos. Su fila lleva a su unidad del organigrama y a su
 * vehículo principal (con resources-read). Uno local, de antes, se ve como «Local (ya no se usa)». Los
 * paquetes en los que trabaja cada uno son ids de mto-configuration, nombrados con config-read.
 */
export default function TeamsPage({title}) {
    const session = useSession()
    const readsResources = session.has(P.RESOURCES_READ)
    const navigate = useNavigate()
    const names = useConfigurationNames()
    const teams = useTeams()
    const rows = teamsByCode(teams.data)

    const columns = [
        {key: 'code', label: 'Código', render: (team) => team.code},
        {key: 'name', label: 'Nombre', render: (team) => team.name},
        {key: 'origin', label: 'Origen', render: (team) => (isSynchronizedTeam(team) ? 'mto-resources' : LOCAL_TEAM_LABEL)},
        {key: 'leader', label: 'Jefe', render: (team) => personLabel(team.leader)},
        {key: 'supervisor', label: 'Supervisor', render: (team) => personLabel(team.supervisor)},
        {key: 'members', label: 'Linemen', render: (team) => (isSynchronizedTeam(team) ? String((team.members ?? []).length) : '')},
        {key: 'baseName', label: 'Base', render: (team) => team.baseName ?? ''},
        {key: 'vehicle', label: 'Vehículos', render: teamVehiclesText},
        {
            key: 'packages', label: 'Paquetes',
            render: (team) => [...(team.executionPackageIds ?? [])].sort((left, right) => left - right).map(names.packageName).join(', '),
        },
        {key: 'active', label: 'Estado', render: (team) => (isActiveTeam(team) ? 'Activo' : 'Retirado')},
    ]
    // Se cambia en mto-resources: aquí se ofrece ir allí, si se puede leer.
    const actions = (team) => {
        if (!isSynchronizedTeam(team)) {
            return null
        }
        const mainVehicleId = teamVehiclesOf(team).find((vehicle) => vehicle.main === true)?.id ?? team.defaultVehicleId
        return (
            <>
                {team.sourceEntityId && (
                    <RowActionButton label={`Abrir ${team.code} en el organigrama`} tooltip="Abrir en el organigrama" icon={IconSitemap}
                                     onClick={() => navigate(unitPath(team.sourceEntityId))}/>
                )}
                {mainVehicleId && (
                    <RowActionButton label={`Abrir el vehículo de ${team.code}`} tooltip="Abrir su vehículo" icon={IconTrain}
                                     onClick={() => navigate(vehiclePath(mainVehicleId))}/>
                )}
            </>
        )
    }

    return (
        <Stack>
            <Title order={2}>{title}</Title>
            <Group justify="space-between" align="flex-end">
                <Text size="sm" c="dimmed" aria-live="polite">{teams.data ? countText(rows.length, 'equipo', 'equipos') : ''}</Text>
            </Group>
            <DataTable ariaLabel={title} columns={columns} rows={rows} loading={teams.isPending}
                       emptyText={teams.isError ? 'No se ha podido leer la lista.' : 'No hay equipos.'}
                       rowActions={readsResources ? actions : null} minWidth={1100}/>
        </Stack>
    )
}
