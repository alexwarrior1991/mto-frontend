import {Anchor, Badge, Button, Center, Group, Loader, Stack, Text, Title} from '@mantine/core'
import {IconChecks, IconRefresh} from '@tabler/icons-react'
import {useState} from 'react'
import {Link} from 'react-router'
import {PROGRESS_STATUS, WORK_SCOPE, WORK_STAGE} from '../../api/production/enums.js'
import {P} from '../../auth/permissions.js'
import {useSession} from '../../auth/sessionContext.js'
import DataTable from '../../ui/DataTable.jsx'
import {formatDate} from '../../ui/format.js'
import {useConfigurationNames} from '../infrastructure/useConfigurationNames.js'
import PackageFilter from './PackageFilter.jsx'
import ProgressBar from './ProgressBar.jsx'
import {markProgressPath, trackMapPath, trackProgressPath} from './productionRoutes.js'
import {activitiesByStage, countText, doneOfTotal, quantityText, ratioText} from './productionTexts.js'
import {useProgressByTrack, useProgressSummary} from './useProduction.js'

const STATUS_COLORS = Object.freeze({AHEAD: 'green', ON_TRACK: 'blue', BEHIND: 'red'})

function StatusBadge({status}) {
    if (!status) {
        return <Text size="sm" c="dimmed">Sin previsto</Text>
    }
    return <Badge variant="light" color={STATUS_COLORS[PROGRESS_STATUS.parse(status)] ?? 'gray'}>{PROGRESS_STATUS.label(status)}</Badge>
}

/**
 * produccion: cómo va la obra (el port de ProgressView). Por fase (cimentación, poste, ménsulas, tendido y
 * equipos) y, dentro de cada una, por actividad: cuánto hay que hacer, cuánto está
 * hecho y cuánto debería llevar hoy según su objetivo; el total, que pondera cada actividad por su peso; y
 * debajo, cada vía con su avance y el enlace a su tira. De un paquete, o de toda la obra.
 *
 * Todas las cifras son del servicio, que las calcula al pedirlas con los partes enviados y aprobados: aquí
 * no se suma nada. «Actualizar» las vuelve a pedir; no se sondea.
 */
export default function ProgressPage({title}) {
    const session = useSession()
    const names = useConfigurationNames({tracks: true})
    const [packageId, setPackageId] = useState(null)
    const summary = useProgressSummary(packageId)
    const tracks = useProgressByTrack(packageId)
    const data = summary.data
    // Las actividades, agrupadas por su fase si el servicio las dice; si no, en una lista, como antes.
    const groups = activitiesByStage(data)
    const refresh = () => {
        void summary.refetch()
        void tracks.refetch()
    }

    const activityColumns = [
        {key: 'activity', label: 'Actividad', render: (row) => row.activityName},
        {key: 'scope', label: 'Se mide sobre', render: (row) => WORK_SCOPE.label(row.scope)},
        {key: 'done', label: 'Hecho', render: (row) => doneOfTotal(row.done, row.total, row.unit)},
        {key: 'pending', label: 'Pendiente', render: (row) => quantityText(row.pending, row.unit)},
        {key: 'progress', label: 'Avance', render: (row) => (
            <ProgressBar ratio={row.ratio} plannedRatio={row.plannedRatio} label={`Avance de ${row.activityName}`}
                         color={STATUS_COLORS[PROGRESS_STATUS.parse(row.status)] ?? 'blue'}/>
        )},
        {key: 'planned', label: 'Previsto hoy', render: (row) => (row.plannedRatio === null || row.plannedRatio === undefined ? '' : ratioText(row.plannedRatio))},
        {key: 'dates', label: 'Plazo', render: (row) => (row.plannedStart ? `${formatDate(row.plannedStart)} – ${formatDate(row.plannedEnd)}` : '')},
        {key: 'status', label: 'Estado', render: (row) => <StatusBadge status={row.status}/>},
    ]
    const trackColumns = [
        {key: 'track', label: 'Vía', render: (row) => (
            <Anchor component={Link} to={trackProgressPath(row.trackId)} size="sm">{names.trackName(row.trackId)}</Anchor>
        )},
        {key: 'package', label: 'Paquete', render: (row) => (row.executionPackageId === null ? '' : names.packageName(row.executionPackageId))},
        {key: 'progress', label: 'Avance', render: (row) => <ProgressBar ratio={row.ratio} label={`Avance de la vía ${names.trackName(row.trackId)}`}/>},
        {key: 'map', label: 'Mapa', render: (row) => (
            <Anchor component={Link} to={trackMapPath(row.trackId, row.executionPackageId)} size="sm"
                    aria-label={`Mapa de ${names.trackName(row.trackId)}`}>Ver mapa</Anchor>
        )},
    ]

    return (
        <Stack>
            <Title order={2}>{title}</Title>
            <Group align="flex-end" gap="sm">
                <PackageFilter names={names} value={packageId} onChange={setPackageId}/>
                <Button variant="default" leftSection={<IconRefresh size={16}/>} loading={summary.isFetching || tracks.isFetching} onClick={refresh}>
                    Actualizar
                </Button>
                {session.hasAll(P.PRODUCTION_SUPERVISE, P.PRODUCTION_WRITE) && (
                    <Button component={Link} to={markProgressPath(packageId)} variant="default" leftSection={<IconChecks size={16}/>}>
                        Marcar avance
                    </Button>
                )}
            </Group>
            {summary.isPending && <Center py="xl"><Loader aria-label="Calculando el avance"/></Center>}
            {summary.isError && !data && <Text role="alert">No se ha podido calcular el avance.</Text>}
            {data && (
                <>
                    <Group gap="lg" align="center" aria-label="Avance total">
                        <Text fw={600}>Avance total</Text>
                        <ProgressBar ratio={data.ratio} plannedRatio={data.plannedRatio} label="Avance total" w={320}
                                     color={STATUS_COLORS[PROGRESS_STATUS.parse(data.status)] ?? 'blue'}/>
                        <StatusBadge status={data.status}/>
                        <Text size="sm" c="dimmed">
                            {data.plannedRatio === null || data.plannedRatio === undefined ? '' : `Previsto a ${formatDate(data.asOf)}: ${ratioText(data.plannedRatio)}`}
                        </Text>
                    </Group>
                    {groups === null ? (
                        <>
                            <Title order={4}>Por actividad</Title>
                            <DataTable ariaLabel="Avance por actividad" columns={activityColumns} rows={data.activities ?? []}
                                       rowKey={(row) => row.activityCode} emptyText="No hay actividades." minWidth={1100}/>
                        </>
                    ) : (
                        <>
                            <Title order={4}>Por fase</Title>
                            {groups.length === 0 && <Text size="sm" c="dimmed">No hay actividades.</Text>}
                            {groups.map((group) => {
                                const name = WORK_STAGE.label(group.stage)
                                return (
                                    <Stack key={group.stage} gap="xs" role="region" aria-label={`Fase ${name}`}>
                                        <Group gap="lg" align="center">
                                            <Text fw={600} w={110}>{name}</Text>
                                            {group.progress ? (
                                                <>
                                                    <ProgressBar ratio={group.progress.ratio} plannedRatio={group.progress.plannedRatio}
                                                                 label={`Avance de la fase ${name}`} w={260}
                                                                 color={STATUS_COLORS[PROGRESS_STATUS.parse(group.progress.status)] ?? 'blue'}/>
                                                    <StatusBadge status={group.progress.status}/>
                                                </>
                                            ) : <Text size="sm" c="dimmed">Nada que hacer</Text>}
                                            <Text size="sm" c="dimmed">{countText(group.activities.length, 'actividad', 'actividades')}</Text>
                                        </Group>
                                        <DataTable ariaLabel={`Avance de ${name} por actividad`} columns={activityColumns} rows={group.activities}
                                                   rowKey={(row) => row.activityCode} emptyText="No hay actividades." minWidth={1100}/>
                                    </Stack>
                                )
                            })}
                        </>
                    )}
                </>
            )}
            <Title order={4}>Por vía</Title>
            <DataTable ariaLabel="Avance por vía" columns={trackColumns} rows={tracks.data ?? []} loading={tracks.isPending}
                       rowKey={(row) => row.trackId}
                       emptyText={tracks.isError ? 'No se ha podido leer el avance por vía.' : 'Todavía no hay nada que construir: republica los perfiles en Trabajos.'}
                       minWidth={800}/>
        </Stack>
    )
}
