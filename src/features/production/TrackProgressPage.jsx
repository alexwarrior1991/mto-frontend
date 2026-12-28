import {Anchor, Button, Center, Group, Loader, Stack, Text, Title} from '@mantine/core'
import {IconArrowLeft, IconChecks, IconMap2, IconRefresh} from '@tabler/icons-react'
import {Link, useNavigate, useParams} from 'react-router'
import {ELEMENT_TYPE} from '../../api/production/enums.js'
import {formatKp} from '../../api/production/values.js'
import {P} from '../../auth/permissions.js'
import {useSession} from '../../auth/sessionContext.js'
import DataTable from '../../ui/DataTable.jsx'
import {errorMessage} from '../../ui/errors/messages.js'
import {formatDate} from '../../ui/format.js'
import {useConfigurationNames} from '../infrastructure/useConfigurationNames.js'
import ProgressBar from './ProgressBar.jsx'
import ProgressStrip from './ProgressStrip.jsx'
import {reportsOf, STATE_COLORS, stripOf, stripTypes} from './progressStrip.js'
import {markProgressPath, PROGRESS_PATH, reportPath, trackMapPath} from './productionRoutes.js'
import {countText, doneOfTotal, join, quantityText} from './productionTexts.js'
import {useTrackProgress} from './useProduction.js'

/** produccion/vias/:trackId: la tira de avance de una vía (el port de TrackProgressView), con key por vía. */
export default function TrackProgressPage() {
    const {trackId} = useParams()
    return <TrackProgress key={trackId} trackId={trackId}/>
}

function Legend() {
    const entries = [['Hecho', STATE_COLORS.DONE], ['En un parte en borrador', STATE_COLORS.DRAFT], ['Pendiente', STATE_COLORS.PENDING]]
    return (
        <Group gap="md" aria-label="Leyenda">
            {entries.map(([label, color]) => (
                <Group key={label} gap={6}>
                    <span aria-hidden="true" style={{display: 'inline-block', width: 14, height: 14, borderRadius: 2, background: color}}/>
                    <Text size="sm">{label}</Text>
                </Group>
            ))}
            <Text size="sm" c="dimmed">Sin celda: la actividad no le aplica</Text>
        </Group>
    )
}

/**
 * Los elementos de la vía en el orden físico que da el servicio, con el estado de cada actividad, y sus
 * cantones con los metros de cada una. Una tira por tipo de elemento (perfiles, ménsulas, seccionadores,
 * aisladores). Aquí no se calcula nada: lo que hay, lo que cuenta y lo que aplica lo dice mto-production.
 */
function TrackProgress({trackId}) {
    const navigate = useNavigate()
    const session = useSession()
    const names = useConfigurationNames({tracks: true})
    const progress = useTrackProgress(trackId)
    const data = progress.data
    const trackName = names.trackName(Number(trackId))

    const back = (
        <Button variant="default" leftSection={<IconArrowLeft size={16}/>} onClick={() => navigate(PROGRESS_PATH)}>Volver al avance</Button>
    )
    if (progress.isError && !data) {
        return (
            <Stack align="flex-start">
                <Text>No se ha podido leer el avance de la vía: {errorMessage(progress.error)}</Text>
                <Group>
                    {back}
                    <Button leftSection={<IconRefresh size={16}/>} loading={progress.isFetching} onClick={() => void progress.refetch()}>Reintentar</Button>
                </Group>
            </Stack>
        )
    }
    if (!data) {
        return <Center py="xl"><Loader aria-label="Cargando el avance de la vía"/></Center>
    }

    const wireActivities = (data.activities ?? []).filter((activity) => activity.scope === 'WIRE_RUN')
    const activityColumns = [
        {key: 'activity', label: 'Actividad', render: (row) => row.name},
        {key: 'done', label: 'Hecho', render: (row) => doneOfTotal(row.done, row.total, row.unit)},
        {key: 'progress', label: 'Avance', render: (row) => <ProgressBar ratio={row.ratio} label={`Avance de ${row.name}`}/>},
    ]
    const wireColumns = [
        {key: 'code', label: 'Cantón', render: (run) => run.code},
        {key: 'kp', label: 'KP', render: (run) => `${formatKp(run.startKp)} a ${formatKp(run.endKp)}`},
        {key: 'length', label: 'Longitud', render: (run) => quantityText(run.lengthM, 'METRE')},
        ...wireActivities.map((activity) => ({
            key: activity.code,
            label: activity.name,
            render: (run) => {
                const metres = run.metres?.[activity.code]
                if (!metres) {
                    return ''
                }
                const draft = Number(metres.draft) > 0 ? ` (+${quantityText(metres.draft, 'METRE')} en borrador)` : ''
                return `${quantityText(metres.done, 'METRE')}${draft}`
            },
        })),
    ]
    const types = stripTypes(data)
    const reports = reportsOf(data)

    return (
        <Stack>
            <Title order={2}>Avance de {trackName}</Title>
            <Text size="sm" aria-label="Resumen de la vía">
                {join(data.executionPackageId === null || data.executionPackageId === undefined ? null : `Paquete ${names.packageName(data.executionPackageId)}`,
                    countText((data.elements ?? []).length, 'elemento', 'elementos'), countText((data.wireRuns ?? []).length, 'cantón', 'cantones'))}
            </Text>
            <Group gap="sm">
                {back}
                <Button variant="default" leftSection={<IconRefresh size={16}/>} loading={progress.isFetching} onClick={() => void progress.refetch()}>
                    Actualizar
                </Button>
                <Button component={Link} to={trackMapPath(trackId, data.executionPackageId)} variant="default" leftSection={<IconMap2 size={16}/>}>
                    Ver en el mapa
                </Button>
                {session.hasAll(P.PRODUCTION_SUPERVISE, P.PRODUCTION_WRITE) && (
                    <Button component={Link} to={markProgressPath(data.executionPackageId, trackId, 'elements')} variant="default"
                            leftSection={<IconChecks size={16}/>}>
                        Marcar avance
                    </Button>
                )}
            </Group>
            <Group gap="lg" align="center">
                <Text fw={600}>Avance de la vía</Text>
                <ProgressBar ratio={data.ratio} label="Avance de la vía" w={320}/>
            </Group>
            <DataTable ariaLabel="Avance de la vía por actividad" columns={activityColumns} rows={data.activities ?? []}
                       rowKey={(row) => row.code} emptyText="No hay nada que construir en esta vía." minWidth={700}/>
            {types.length > 0 && <Legend/>}
            {types.map((type) => {
                const {elements, activities} = stripOf(data, type)
                const heading = `${ELEMENT_TYPE.label(type)}: ${elements.length}`
                return (
                    <Stack key={type} gap="xs">
                        <Title order={4}>{heading}</Title>
                        <ProgressStrip label={`Tira de avance: ${ELEMENT_TYPE.label(type)}`} elements={elements} activities={activities}
                                       onOpenReport={(reportId) => navigate(reportPath(reportId))}/>
                    </Stack>
                )
            })}
            {reports.length > 0 && (
                <Stack gap="xs">
                    <Title order={4}>Partes con avance en sus elementos</Title>
                    <Group component="nav" gap="md" aria-label="Partes con avance en esta vía">
                        {reports.map((report) => (
                            <Anchor key={report.id} component={Link} to={reportPath(report.id)} size="sm">
                                {join(report.code, formatDate(report.date))}
                            </Anchor>
                        ))}
                    </Group>
                </Stack>
            )}
            <Title order={4}>Cantones</Title>
            <DataTable ariaLabel="Cantones de la vía" columns={wireColumns} rows={data.wireRuns ?? []}
                       emptyText="Esta vía no tiene cantones: se dan de alta en Producción > Cantones." minWidth={900}/>
        </Stack>
    )
}
