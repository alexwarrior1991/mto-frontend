import {Alert, Anchor, Button, Center, Group, Loader, Paper, Stack, Text, Title} from '@mantine/core'
import {IconAlertTriangle, IconChecks, IconPointer} from '@tabler/icons-react'
import {useState} from 'react'
import {Link} from 'react-router'
import {WORK_STAGE} from '../../api/production/enums.js'
import {markingRequest} from '../../api/production/markings.js'
import {BRAND} from '../../ui/brand.js'
import ConfirmModal from '../../ui/ConfirmModal.jsx'
import {errorMessage} from '../../ui/errors/messages.js'
import {notifySuccess, notifyWarning} from '../../ui/notifySuccess.js'
import {draftText, groupsByStage, KINDS, pendingText, resultText} from './marking.js'
import ProgressBar from './ProgressBar.jsx'
import {WIRE_RUNS_PATH} from './productionRoutes.js'
import {countText, doneOfTotal, join, quantityText} from './productionTexts.js'
import {useCreateProposedWireRuns, useMarkingAction, useMarkingStatus} from './useProduction.js'

/**
 * Marcar por actividad: cada una con lo que lleva y lo que le falta en las vías elegidas, y «Al 100 %» para darla por
 * hecha en todas ellas; también una fase entera, o todo. Se confirma diciendo cuánto se marca y qué se deja como está
 * (lo de un parte en borrador). «Elegir postes» lleva al apartado uno a uno con esa actividad.
 *
 * Las cifras son del servicio. Una vía sin cantones no tiene nada que marcar en tendido: se dice, y se crean ahí mismo
 * los que propone el servicio.
 */
export default function MarkByActivity({packageId, trackIds, names, notes, onPick}) {
    const status = useMarkingStatus(packageId, trackIds)
    const marking = useMarkingAction()
    // Lo que se va a marcar, a falta de confirmarlo: {title, activities}.
    const [asking, setAsking] = useState(null)
    const activities = status.data?.activities ?? []
    const where = trackIds.length === 0 ? 'todas las vías del paquete' : trackIds.map((id) => names.trackName(id)).join(', ')

    const confirm = () => marking.mutate({
        action: 'mark',
        body: markingRequest({executionPackageId: packageId, trackIds, activityCodes: asking.activities.map((activity) => activity.code), notes}),
    }, {
        onSuccess: (result) => {
            const {done, message} = resultText(result, 'mark')
            done ? notifySuccess(message) : notifyWarning(message)
        },
        onSettled: () => setAsking(null),
    })

    if (status.isPending) {
        return <Center py="xl"><Loader aria-label="Leyendo el avance por actividad"/></Center>
    }
    if (status.isError && !status.data) {
        return (
            <Stack align="flex-start">
                <Text>No se ha podido leer el avance: {errorMessage(status.error)}</Text>
                <Button loading={status.isFetching} onClick={() => void status.refetch()}>Reintentar</Button>
            </Stack>
        )
    }

    const missing = (list) => list.filter((activity) => Number(activity.pending) > 0)
    const withoutRuns = status.data?.tracksWithoutWireRuns ?? []

    return (
        <Stack>
            {activities.length === 0 && <Text>No hay nada que construir ahí todavía: republica los perfiles en Trabajos.</Text>}
            {withoutRuns.length > 0 && <TracksWithoutWireRuns trackIds={withoutRuns} names={names}/>}
            {groupsByStage(activities).map((group) => {
                const label = WORK_STAGE.label(group.stage)
                const pending = missing(group.activities)
                return (
                    <Stack key={group.stage} gap="xs" role="region" aria-label={`Fase ${label}`}>
                        <Group justify="space-between">
                            <Title order={4}>{label}</Title>
                            {group.activities.length > 1 && (
                                <Button size="compact-sm" variant="light" leftSection={<IconChecks size={14}/>} disabled={pending.length === 0}
                                        aria-label={`Toda la fase al 100 %: ${label}`}
                                        onClick={() => setAsking({title: `toda la fase ${label}`, activities: pending})}>
                                    Toda la fase al 100 %
                                </Button>
                            )}
                        </Group>
                        <Paper withBorder className="mto-lines">
                            {group.activities.map((activity) => (
                                <ActivityLine key={activity.code} activity={activity} onPick={onPick}
                                              onMark={() => setAsking({title: activity.name, activities: [activity]})}/>
                            ))}
                        </Paper>
                    </Stack>
                )
            })}
            {missing(activities).length > 1 && (
                <Group justify="flex-end">
                    <Button variant="default" leftSection={<IconChecks size={16}/>}
                            onClick={() => setAsking({title: 'todo', activities: missing(activities)})}>
                        Todo al 100 %
                    </Button>
                </Group>
            )}
            {asking && (
                <ConfirmModal title={`Marcar ${asking.title} al 100 %`} confirmLabel="Marcar como hecho" confirmColor={BRAND}
                              loading={marking.isPending} onConfirm={confirm} onClose={() => setAsking(null)}>
                    Se marca como hecho lo que falta en {where}: {pendingText(asking.activities)}
                    {asking.activities.length > 1 ? ` en ${countText(asking.activities.length, 'actividad', 'actividades')}` : ''}.
                    {draftText(asking.activities) ? ` En partes en borrador hay ${draftText(asking.activities)}, que no se tocan.` : ''}
                    {' '}Cuenta en el avance desde ahora, y se puede deshacer en «Lo marcado».
                </ConfirmModal>
            )}
        </Stack>
    )
}

/** Una actividad en su línea: lo que lleva y sus dos botones. Se parte en una pantalla estrecha, sin desplazarla. */
function ActivityLine({activity, onMark, onPick}) {
    const kind = KINDS[activity.scope]
    const some = (value, what) => (Number(value) > 0 ? `${quantityText(value, activity.unit)} ${what}` : null)
    const details = join(some(activity.manual, 'a mano'), some(activity.draft, 'en un parte en borrador'))
    return (
        <Group role="group" aria-label={activity.name} gap="sm" px="md" py="xs">
            <Stack gap={0} style={{flex: '1 1 15rem'}}>
                <Text size="sm" fw={600}>{activity.name}</Text>
                <Text size="xs" c="dimmed">{join(doneOfTotal(activity.done, activity.total, activity.unit), details)}</Text>
            </Stack>
            <ProgressBar ratio={activity.ratio} label={`Avance de ${activity.name}`}/>
            <Group gap="xs" wrap="nowrap">
                <Button size="xs" leftSection={<IconChecks size={14}/>} disabled={Number(activity.pending) <= 0}
                        aria-label={`Al 100 %: ${activity.name}`} onClick={onMark}>
                    Al 100 %
                </Button>
                {kind && (
                    <Button size="xs" w={190} variant="default" leftSection={<IconPointer size={14}/>} aria-label={`${kind.pick}: ${activity.name}`}
                            onClick={() => onPick(activity)}>
                        {kind.pick}
                    </Button>
                )}
            </Group>
        </Group>
    )
}

/** Las vías sin cantones: sin ellos no hay sobre qué medir el tendido. Se crean de una vez los que propone el servicio. */
function TracksWithoutWireRuns({trackIds, names}) {
    const creating = useCreateProposedWireRuns()
    // Lo que no salió: los que traen un aviso y las vías de las que no sale ninguno.
    const [left, setLeft] = useState(null)
    const create = () => creating.mutate(trackIds, {
        onSuccess: ({created, toReview, skipped}) => {
            if (created.length > 0) {
                notifySuccess(`Dados de alta ${countText(created.length, 'cantón', 'cantones')}. Ya se puede marcar su tendido.`)
            }
            setLeft({toReview, skipped})
        },
    })
    return (
        <Alert color="yellow" icon={<IconAlertTriangle size={18}/>} title={trackIds.length === 1 ? 'Una vía sin cantones' : `${trackIds.length} vías sin cantones`}>
            <Stack gap="xs" align="flex-start">
                <Text size="sm">
                    El tendido se mide sobre cantones, y {trackIds.map((id) => names.trackName(id)).join(', ')} no {trackIds.length === 1 ? 'tiene' : 'tienen'}
                    {' '}ninguno: hasta darlos de alta no se puede marcar. El servicio los propone desde los anclajes.
                </Text>
                {left?.toReview.length > 0 && (
                    <Text size="sm">
                        Por revisar, sin dar de alta: {left.toReview.map((run) => `${run.code} de ${names.trackName(run.trackId)} (${run.warning ?? 'ya hay uno con ese código'})`).join('; ')}.
                    </Text>
                )}
                {left?.skipped.length > 0 && (
                    <Text size="sm">De los anclajes de {left.skipped.map((id) => names.trackName(id)).join(', ')} no sale ninguno.</Text>
                )}
                <Group gap="sm">
                    <Button size="compact-sm" loading={creating.isPending} onClick={create}>Crear los cantones propuestos</Button>
                    <Anchor component={Link} to={WIRE_RUNS_PATH} size="sm">Darlos de alta en Cantones</Anchor>
                </Group>
            </Stack>
        </Alert>
    )
}
