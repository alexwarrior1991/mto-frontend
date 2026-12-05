import {Button, Group, Modal, Stack, Text, Title} from '@mantine/core'
import {DateInput} from '@mantine/dates'
import {useForm} from '@mantine/form'
import {IconCalendarPlus, IconPencil, IconTrash} from '@tabler/icons-react'
import {useState} from 'react'
import {WORK_SCOPE} from '../../api/production/enums.js'
import {P} from '../../auth/permissions.js'
import {useSession} from '../../auth/sessionContext.js'
import ConfirmModal from '../../ui/ConfirmModal.jsx'
import DataTable from '../../ui/DataTable.jsx'
import {saveErrors} from '../../ui/errors/saveErrors.js'
import {formatDate} from '../../ui/format.js'
import {notifySuccess} from '../../ui/notifySuccess.js'
import RowActionButton from '../../ui/RowActionButton.jsx'
import {DATE_FORMAT, parseTypedDate} from '../../ui/typedDates.js'
import {useConfigurationNames} from '../infrastructure/useConfigurationNames.js'
import PackageFilter from './PackageFilter.jsx'
import {notBefore, required} from './productionForms.js'
import {useActivities, useRemoveTarget, useSaveTarget, useTargets} from './useProduction.js'

/**
 * produccion/planificacion: lo previsto (el port de TargetsView). De un paquete, cuándo empieza y cuándo
 * acaba cada actividad; con eso el panel dice si va adelantada, en plazo o atrasada. Es simple a propósito:
 * lo previsto a una fecha es lineal entre las dos. Poner y cambiar un objetivo pide production-supervise y
 * production-write; quitarlo, production-delete. Una actividad sin objetivo no se compara con nada.
 */
export default function TargetsPage({title}) {
    const session = useSession()
    const canWrite = session.hasAll(P.PRODUCTION_SUPERVISE, P.PRODUCTION_WRITE)
    const canDelete = session.has(P.PRODUCTION_DELETE)
    const names = useConfigurationNames()
    const [packageId, setPackageId] = useState(null)
    const activities = useActivities()
    const targets = useTargets(packageId)
    const [editing, setEditing] = useState(null)
    const [removing, setRemoving] = useState(null)
    const remove = useRemoveTarget()

    const byActivity = new Map((targets.data ?? []).map((target) => [target.activityCode, target]))
    const rows = packageId === null ? [] : (activities.data ?? []).filter((activity) => activity.active)
        .map((activity) => ({activity, target: byActivity.get(activity.code) ?? null}))
    const columns = [
        {key: 'activity', label: 'Actividad', render: (row) => row.activity.name},
        {key: 'scope', label: 'Se mide sobre', render: (row) => WORK_SCOPE.label(row.activity.scope)},
        {key: 'start', label: 'Inicio previsto', render: (row) => formatDate(row.target?.plannedStart)},
        {key: 'end', label: 'Fin previsto', render: (row) => formatDate(row.target?.plannedEnd)},
        {key: 'state', label: '', render: (row) => (row.target ? '' : <Text size="sm" c="dimmed">Sin objetivo</Text>)},
    ]
    const actions = (row) => (
        <>
            {canWrite && (
                <RowActionButton label={`${row.target ? 'Cambiar' : 'Poner'} el objetivo de ${row.activity.name}`}
                                 tooltip={row.target ? 'Cambiar el objetivo' : 'Poner un objetivo'}
                                 icon={row.target ? IconPencil : IconCalendarPlus} onClick={() => setEditing(row)}/>
            )}
            {canDelete && row.target && (
                <RowActionButton label={`Quitar el objetivo de ${row.activity.name}`} tooltip="Quitar el objetivo" icon={IconTrash} color="red"
                                 onClick={() => setRemoving(row)}/>
            )}
        </>
    )
    const confirmRemove = () => {
        const row = removing
        remove.mutate({executionPackageId: packageId, activityCode: row.activity.code}, {
            onSuccess: () => notifySuccess(`Quitado el objetivo de ${row.activity.name}`),
            onSettled: () => setRemoving(null),
        })
    }

    return (
        <Stack>
            <Title order={2}>{title}</Title>
            <PackageFilter names={names} value={packageId} onChange={setPackageId} placeholder="Elige un paquete" withAsterisk/>
            {packageId === null
                ? <Text size="sm" c="dimmed">Los objetivos son de un paquete de ejecución: elige uno.</Text>
                : (
                    <DataTable ariaLabel={title} columns={columns} rows={rows} loading={targets.isPending || activities.isPending}
                               rowKey={(row) => row.activity.code}
                               emptyText={targets.isError ? 'No se han podido leer los objetivos.' : 'No hay actividades.'}
                               rowActions={canWrite || canDelete ? actions : null} minWidth={800}/>
                )}
            {editing && (
                <TargetModal packageId={packageId} packageName={names.packageName(packageId)} row={editing} onClose={() => setEditing(null)}/>
            )}
            {removing && (
                <ConfirmModal title={`Quitar el objetivo de ${removing.activity.name}`} confirmLabel="Quitar" cancelLabel="Volver"
                              loading={remove.isPending} onConfirm={confirmRemove} onClose={() => setRemoving(null)}>
                    La actividad se queda sin previsto en este paquete: el panel deja de decir si va adelantada o atrasada.
                </ConfirmModal>
            )}
        </Stack>
    )
}

/** El inicio y el fin previstos de una actividad en un paquete. El fin no es anterior al inicio. */
function TargetModal({packageId, packageName, row, onClose}) {
    const {activity, target} = row
    const form = useForm({
        mode: 'controlled',
        initialValues: {plannedStart: target?.plannedStart ?? null, plannedEnd: target?.plannedEnd ?? null},
        validate: {
            plannedStart: required('El inicio es obligatorio'),
            plannedEnd: (value, values) => required('El fin es obligatorio')(value)
                ?? notBefore('plannedStart', 'El fin no puede ser anterior al inicio')(value, values),
        },
    })
    const saving = useSaveTarget()
    const save = form.onSubmit((values) => {
        saving.mutate({executionPackageId: packageId, activityCode: activity.code, body: {...values, version: target?.version ?? null}}, {
            onSuccess: () => {
                notifySuccess(`Guardado el objetivo de ${activity.name}`)
                onClose()
            },
            onError: saveErrors(form),
        })
    })

    return (
        <Modal opened onClose={onClose} closeOnClickOutside={false} title={`Objetivo de ${activity.name}`}>
            <form onSubmit={save} noValidate>
                <Stack>
                    <Text size="sm">Paquete: {packageName}</Text>
                    <DateInput label="Inicio previsto" withAsterisk valueFormat={DATE_FORMAT} dateParser={parseTypedDate} placeholder="DD/MM/AAAA"
                               {...form.getInputProps('plannedStart')}/>
                    <DateInput label="Fin previsto" withAsterisk valueFormat={DATE_FORMAT} dateParser={parseTypedDate} placeholder="DD/MM/AAAA"
                               {...form.getInputProps('plannedEnd')}/>
                    <Group justify="flex-end">
                        <Button variant="default" onClick={onClose}>Cancelar</Button>
                        <Button type="submit" loading={saving.isPending}>Guardar</Button>
                    </Group>
                </Stack>
            </form>
        </Modal>
    )
}
