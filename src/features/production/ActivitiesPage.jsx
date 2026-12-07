import {Badge, Button, Group, Modal, NumberInput, Stack, Switch, Text, TextInput, Title} from '@mantine/core'
import {useForm} from '@mantine/form'
import {IconHistory, IconPencil} from '@tabler/icons-react'
import {useState} from 'react'
import {activityPatch, activityRevisionsPath} from '../../api/production/catalogue.js'
import {WIRE_SYSTEM, WORK_APPLICABILITY, WORK_SCOPE, WORK_STAGE, WORK_UNIT} from '../../api/production/enums.js'
import {P} from '../../auth/permissions.js'
import {useSession} from '../../auth/sessionContext.js'
import DataTable from '../../ui/DataTable.jsx'
import {saveErrors} from '../../ui/errors/saveErrors.js'
import {formatQuantity} from '../../ui/format.js'
import {notifySuccess} from '../../ui/notifySuccess.js'
import RevisionsModal from '../../ui/RevisionsModal.jsx'
import RowActionButton from '../../ui/RowActionButton.jsx'
import {ACTIVITY_LENGTHS, figure, requiredText} from './productionForms.js'
import {describeActivity} from './productionTexts.js'
import {useActivities, useSaveActivity} from './useProduction.js'

/** A qué aplica: una de tendido, a sus sistemas (catenaria flexible, rígida…); las demás, a lo que dice su aplicabilidad. */
function appliesToText(activity) {
    const systems = activity.wireSystems ?? []
    return systems.length > 0 ? systems.map((system) => WIRE_SYSTEM.label(system)).join(', ') : WORK_APPLICABILITY.label(activity.applicability)
}

/**
 * produccion/actividades: el catálogo de actividades de la obra, en su orden habitual de montaje (el port
 * de ActivitiesView). Llega entero. Quien supervisa (production-supervise y production-write) cambia de
 * cada una su nombre, su orden, su peso en el avance total y si está activa; su código, su fase, sobre qué se mide
 * y a qué aplica no cambian nunca, porque lo ya registrado se mide con ellos. Tiene historial.
 */
export default function ActivitiesPage({title}) {
    const session = useSession()
    const canWrite = session.hasAll(P.PRODUCTION_SUPERVISE, P.PRODUCTION_WRITE)
    const activities = useActivities()
    const [editing, setEditing] = useState(null)
    const [history, setHistory] = useState(null)

    const columns = [
        {key: 'order', label: 'Orden', width: 70, render: (activity) => activity.sortOrder},
        {key: 'name', label: 'Actividad', render: (activity) => activity.name},
        {key: 'code', label: 'Código', render: (activity) => activity.code},
        {key: 'stage', label: 'Fase', render: (activity) => WORK_STAGE.label(activity.stage)},
        {key: 'scope', label: 'Se mide sobre', render: (activity) => WORK_SCOPE.label(activity.scope)},
        {key: 'unit', label: 'Unidad', render: (activity) => WORK_UNIT.label(activity.unit)},
        {key: 'applies', label: 'Aplica a', render: (activity) => appliesToText(activity)},
        {key: 'weight', label: 'Peso', render: (activity) => formatQuantity(activity.weight)},
        {key: 'active', label: 'Estado', render: (activity) => (
            <Badge variant="light" color={activity.active ? 'green' : 'gray'}>{activity.active ? 'Activa' : 'Inactiva'}</Badge>
        )},
    ]
    const actions = (activity) => (
        <>
            <RowActionButton label={`Historial de ${activity.name}`} tooltip="Historial" icon={IconHistory} onClick={() => setHistory(activity)}/>
            {canWrite && (
                <RowActionButton label={`Modificar ${activity.name}`} tooltip="Modificar" icon={IconPencil} onClick={() => setEditing(activity)}/>
            )}
        </>
    )

    return (
        <Stack>
            <Title order={2}>{title}</Title>
            <Text size="sm" c="dimmed">
                El orden es el habitual de montaje y es orientativo: registrar una actividad sin la anterior avisa, no bloquea. El peso es lo
                que cuenta cada actividad en el avance total.
            </Text>
            <DataTable ariaLabel={title} columns={columns} rows={activities.data ?? []} loading={activities.isPending}
                       emptyText={activities.isError ? 'No se ha podido leer el catálogo.' : 'No hay actividades.'} rowActions={actions}
                       minWidth={1000}/>
            {editing && <ActivityEditorModal activity={editing} onClose={() => setEditing(null)}/>}
            {history && (
                <RevisionsModal label={history.name} path={activityRevisionsPath(history.code)} describe={describeActivity}
                                onClose={() => setHistory(null)}/>
            )}
        </Stack>
    )
}

/** Lo único que cambia de una actividad. Merge-patch con la versión leída; sin cambios, se cierra sin llamar. */
function ActivityEditorModal({activity, onClose}) {
    const form = useForm({
        mode: 'controlled',
        initialValues: {
            name: activity.name ?? '',
            sortOrder: activity.sortOrder ?? '',
            weight: activity.weight === null || activity.weight === undefined ? '' : String(activity.weight),
            active: activity.active === true,
        },
        validate: {
            name: requiredText('El nombre es obligatorio', ACTIVITY_LENGTHS.name),
            sortOrder: (value) => (value === '' || value === null || !Number.isInteger(Number(value)) ? 'El orden es un número entero' : null),
            weight: figure({integers: 4, decimals: 2, requiredMessage: 'El peso es obligatorio'}),
        },
    })
    const saving = useSaveActivity()
    const save = form.onSubmit((values) => {
        const patch = activityPatch(activity, values)
        if (patch === null) {
            onClose()
            return
        }
        saving.mutate({code: activity.code, patch}, {
            onSuccess: (saved) => {
                notifySuccess(`Guardada ${saved?.name ?? activity.name}`)
                onClose()
            },
            onError: saveErrors(form),
        })
    })

    return (
        <Modal opened onClose={onClose} closeOnClickOutside={false} title={`Modificar ${activity.name}`}>
            <form onSubmit={save} noValidate>
                <Stack>
                    <TextInput label="Nombre" withAsterisk maxLength={ACTIVITY_LENGTHS.name} {...form.getInputProps('name')}/>
                    <NumberInput label="Orden" withAsterisk allowDecimal={false} clampBehavior="none" {...form.getInputProps('sortOrder')}/>
                    <TextInput label="Peso" withAsterisk description="Lo que cuenta en el avance total; 0 la deja fuera"
                               {...form.getInputProps('weight')}/>
                    <Switch label="Activa" description="Inactiva no se ofrece al registrar ni cuenta en el avance"
                            {...form.getInputProps('active', {type: 'checkbox'})}/>
                    <Group justify="flex-end">
                        <Button variant="default" onClick={onClose}>Cancelar</Button>
                        <Button type="submit" loading={saving.isPending}>Guardar</Button>
                    </Group>
                </Stack>
            </form>
        </Modal>
    )
}
