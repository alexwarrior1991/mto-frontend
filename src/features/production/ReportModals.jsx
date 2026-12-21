import {ActionIcon, Alert, Button, Group, Modal, MultiSelect, Select, Stack, Table, Text, Textarea, TextInput} from '@mantine/core'
import {useForm} from '@mantine/form'
import {IconTrash} from '@tabler/icons-react'
import {useState} from 'react'
import {appliesToWireRun, isMeasuredOnWireRuns, PERSON_ROLE, WIRE_SYSTEM, WORK_SCOPE, wireSystemOf} from '../../api/production/enums.js'
import {
    elementEntriesRequest, materialRequest, MAX_REPORT_VEHICLES, peopleRequest, reportVehicleLabel, reportVehiclesOf, wireRunEntryRequest,
} from '../../api/production/reports.js'
import {notifyApiError} from '../../ui/errors/notifyError.js'
import {saveErrors} from '../../ui/errors/saveErrors.js'
import {notifySuccess, notifyWarning} from '../../ui/notifySuccess.js'
import {ReferenceSelect} from '../infrastructure/ReferencePickers.jsx'
import StockPicker from '../stock/StockPicker.jsx'
import {ENTRY_LENGTHS, hasStretch, hoursFigure, maxLength, metresFigure, REJECT_LENGTH, required, requiredText, stockQuantity, stretchErrors} from './productionForms.js'
import {countText, elementLabel, join, quantityText} from './productionTexts.js'
import {formatKp} from '../../api/production/values.js'
import {useActivities, useAddEntries, useAddMaterial, useElementsOfTrack, useRejectReport, useReplacePeople, useReplaceVehicles, useTeams, useWireRunsOfTrack} from './useProduction.js'

/**
 * Registrar avance en un borrador: una actividad, una vía del paquete del parte y, según sobre qué se mide,
 * varios elementos de una vez (una unidad cada uno) o unos metros sobre un cantón. Solo se ofrece lo activo
 * de esa vía y de ese paquete. Que el elemento ya esté hecho, que no le aplique la actividad o que los
 * metros pasen de la longitud del cantón lo dice el servicio (409 PRG-001 o 400), con el diálogo abierto.
 * Una actividad registrada sin su anterior se guarda y se avisa.
 */
export function AddEntriesModal({report, names, onClose}) {
    const activities = useActivities()
    const form = useForm({
        mode: 'controlled',
        initialValues: {activityCode: null, trackId: null, elementIds: [], wireRunId: null, quantity: '', fromKp: '', toKp: '', notes: ''},
        validate: {
            activityCode: required('La actividad es obligatoria'),
            trackId: required('La vía es obligatoria'),
            elementIds: (value, values) => (onWireRuns(values) || value.length > 0 ? null : 'Elige al menos uno'),
            wireRunId: (value, values) => (onWireRuns(values) ? required('El cantón es obligatorio')(value) : null),
            // Con el tramo dicho, los metros pueden ir vacíos: son su distancia, y los pone el servicio.
            quantity: (value, values) => (onWireRuns(values)
                ? metresFigure(hasStretch(values.fromKp, values.toKp) ? null : 'Los metros son obligatorios, o el tramo entre dos KP')(value)
                : null),
            fromKp: (value, values) => (onWireRuns(values) ? stretchErrors(values.fromKp, values.toKp).fromKp : null),
            toKp: (value, values) => (onWireRuns(values) ? stretchErrors(values.fromKp, values.toKp).toKp : null),
            notes: maxLength(ENTRY_LENGTHS.notes),
        },
    })
    const offered = (activities.data ?? []).filter((candidate) => candidate.active)
    const activity = offered.find((candidate) => candidate.code === form.values.activityCode) ?? null
    function onWireRuns(values) {
        return isMeasuredOnWireRuns(offered.find((candidate) => candidate.code === values.activityCode))
    }
    const metres = isMeasuredOnWireRuns(activity)
    const trackId = form.values.trackId
    const elements = useElementsOfTrack({
        trackId: metres ? null : trackId, type: metres ? null : activity?.scope, executionPackageId: report.executionPackageId,
    })
    const wireRuns = useWireRunsOfTrack(metres ? trackId : null)
    // Solo los tramos del sistema de la actividad: el sustentador no se tiende en uno de rígida.
    const offeredRuns = (wireRuns.data?.content ?? []).filter((run) => appliesToWireRun(activity, run))
    const wireRun = offeredRuns.find((run) => run.id === form.values.wireRunId) ?? null
    // Otra actividad u otra vía son otros elementos: lo elegido se vacía.
    const change = (field) => (value) => form.setValues({[field]: value, elementIds: [], wireRunId: null})

    const saving = useAddEntries()
    const save = form.onSubmit((values) => {
        const body = metres
            ? wireRunEntryRequest(values.activityCode, values.wireRunId, values.quantity, values.notes, values.fromKp, values.toKp)
            : elementEntriesRequest(values.activityCode, values.elementIds, values.notes)
        saving.mutate({id: report.id, body}, {
            onSuccess: (created) => {
                const lines = Array.isArray(created) ? created : []
                const warnings = [...new Set(lines.map((line) => line.warning).filter(Boolean))]
                notifySuccess(`Registrado: ${countText(lines.length, 'línea', 'líneas')}`)
                warnings.forEach((warning) => notifyWarning(warning))
                onClose()
            },
            onError: saveErrors(form),
        })
    })

    return (
        <Modal opened onClose={onClose} closeOnClickOutside={false} size="lg" title={`Registrar avance en ${report.code}`}>
            <form onSubmit={save} noValidate>
                <Stack>
                    <Select label="Actividad" withAsterisk searchable
                            data={offered.map((candidate) => ({value: candidate.code, label: candidate.name}))}
                            description={activity ? `Se mide sobre: ${WORK_SCOPE.label(activity.scope)}` : null}
                            {...form.getInputProps('activityCode')} onChange={change('activityCode')}/>
                    <ReferenceSelect label="Vía" withAsterisk description="Del paquete del parte"
                                     options={names.trackOptionsIn(report.executionPackageId)}
                                     {...form.getInputProps('trackId')} onChange={change('trackId')}/>
                    {activity && trackId && !metres && (
                        <MultiSelect label={WORK_SCOPE.label(activity.scope)} withAsterisk searchable hidePickedOptions maxDropdownHeight={260}
                                     nothingFoundMessage={elements.isPending ? 'Cargando…' : 'Nada de ese tipo en la vía'}
                                     description="Uno o varios: una unidad cada uno"
                                     data={(elements.data?.content ?? []).map((element) => ({value: element.id, label: elementLabel(element)}))}
                                     {...form.getInputProps('elementIds')}/>
                    )}
                    {activity && trackId && metres && (
                        <>
                            <Select label="Cantón" withAsterisk searchable
                                    nothingFoundMessage={wireRuns.isPending ? 'Cargando…' : 'Esa vía no tiene cantones activos a los que aplique'}
                                    data={offeredRuns.map((run) => ({value: run.id, label: run.code}))}
                                    description={wireRun
                                        ? `${WIRE_SYSTEM.label(wireSystemOf(wireRun))} · Longitud: ${quantityText(wireRun.lengthM, 'METRE')}` : null}
                                    {...form.getInputProps('wireRunId')}/>
                            <Group grow align="flex-start">
                                <TextInput label="Desde KP" description={wireRun ? `El cantón empieza en ${formatKp(wireRun.startKp)}` : 'En metros'}
                                           {...form.getInputProps('fromKp')}/>
                                <TextInput label="Hasta KP" description={wireRun ? `y acaba en ${formatKp(wireRun.endKp)}` : 'En metros'}
                                           {...form.getInputProps('toKp')}/>
                            </Group>
                            <TextInput label="Metros" description="Los de este parte. Con el tramo entre dos KP pueden ir vacíos: son su distancia"
                                       {...form.getInputProps('quantity')}/>
                        </>
                    )}
                    <Textarea label="Notas" rows={2} maxLength={ENTRY_LENGTHS.notes} {...form.getInputProps('notes')}/>
                    <Group justify="flex-end">
                        <Button variant="default" onClick={onClose}>Cancelar</Button>
                        <Button type="submit" loading={saving.isPending}>Registrar</Button>
                    </Group>
                </Stack>
            </form>
        </Modal>
    )
}

/**
 * Quién trabajó: la lista entera, que sustituye a la anterior. Se quita al ausente, se ajustan las horas (de
 * 0 a 24) y se añade un refuerzo, alguien de otro equipo de construcción. No puede quedar vacía.
 */
export function PeopleModal({report, onClose}) {
    const teams = useTeams({active: true})
    const [rows, setRows] = useState(() => (report.people ?? []).map((person) => ({...person, hours: String(person.hours ?? '')})))
    const [error, setError] = useState(null)
    const present = new Set(rows.map((row) => row.personId))
    const candidates = new Map()
    for (const team of teams.data ?? []) {
        for (const person of team.crew ?? []) {
            if (!present.has(person.personId) && !candidates.has(person.personId)) {
                candidates.set(person.personId, {...person, team})
            }
        }
    }
    const roleOf = (candidate) => {
        if (candidate.team.id !== report.teamId) {
            return 'REINFORCEMENT'
        }
        return candidate.team.leader?.personId === candidate.personId ? 'LEADER' : 'LINEMAN'
    }
    const add = (personId) => {
        const candidate = candidates.get(personId)
        if (candidate) {
            setRows([...rows, {personId, code: candidate.code, fullName: candidate.fullName, role: roleOf(candidate), hours: '8'}])
        }
    }
    const setHours = (personId, hours) => setRows(rows.map((row) => (row.personId === personId ? {...row, hours} : row)))
    const problems = new Map(rows.map((row) => [row.personId, hoursFigure(row.hours)]))

    const saving = useReplacePeople()
    const save = () => {
        if (rows.length === 0) {
            setError('Un parte tiene al menos una persona.')
            return
        }
        if ([...problems.values()].some(Boolean)) {
            return
        }
        setError(null)
        saving.mutate({id: report.id, people: peopleRequest(rows)}, {
            onSuccess: () => {
                notifySuccess(`Guardado quién trabajó en ${report.code}`)
                onClose()
            },
            onError: (failure) => notifyApiError(failure),
        })
    }

    return (
        <Modal opened onClose={onClose} closeOnClickOutside={false} size="lg" title={`Quién trabajó en ${report.code}`}>
            <Stack>
                <Table aria-label="Personas del parte" withTableBorder verticalSpacing="xs">
                    <Table.Thead>
                        <Table.Tr><Table.Th>Persona</Table.Th><Table.Th>Como</Table.Th><Table.Th w={120}>Horas</Table.Th><Table.Th w={1}/></Table.Tr>
                    </Table.Thead>
                    <Table.Tbody>
                        {rows.map((row) => (
                            <Table.Tr key={row.personId}>
                                <Table.Td>{join(row.code, row.fullName)}</Table.Td>
                                <Table.Td>{PERSON_ROLE.label(row.role)}</Table.Td>
                                <Table.Td>
                                    <TextInput aria-label={`Horas de ${row.fullName}`} value={row.hours} error={problems.get(row.personId)}
                                               onChange={(event) => setHours(row.personId, event.currentTarget.value)}/>
                                </Table.Td>
                                <Table.Td>
                                    <ActionIcon variant="subtle" color="red" aria-label={`Quitar a ${row.fullName}`}
                                                onClick={() => setRows(rows.filter((other) => other.personId !== row.personId))}>
                                        <IconTrash size={16}/>
                                    </ActionIcon>
                                </Table.Td>
                            </Table.Tr>
                        ))}
                    </Table.Tbody>
                </Table>
                <Select label="Añadir a alguien" placeholder="De este equipo o un refuerzo de otro" searchable value={null} onChange={add}
                        nothingFoundMessage="Nadie más en los equipos de construcción"
                        data={[...candidates.values()].map((candidate) => ({
                            value: candidate.personId, label: join(candidate.code, candidate.fullName, candidate.team.code),
                        }))}/>
                {error && <Alert color="red" role="alert">{error}</Alert>}
                <Group justify="flex-end">
                    <Button variant="default" onClick={onClose}>Cancelar</Button>
                    <Button loading={saving.isPending} onClick={save}>Guardar</Button>
                </Group>
            </Stack>
        </Modal>
    )
}

/**
 * Los vehículos con los que se trabajó: la lista entera, que sustituye a la anterior y puede quedar vacía
 * (20 como mucho, comprobado antes de llamar). Se eligen entre la flota activa; los que ya tiene el parte
 * se ven aunque ya no estén en ella. Lo que el servicio no admite (uno retirado, un parte que ya no es
 * borrador) se dice con el diálogo abierto.
 *
 * @param {Array} fleet la flota activa, ya leída por la ficha
 */
export function VehiclesModal({report, fleet, onClose}) {
    const current = reportVehiclesOf(report)
    const [chosen, setChosen] = useState(() => current.map((vehicle) => vehicle.vehicleId))
    const [error, setError] = useState(null)
    const options = (fleet ?? []).map((vehicle) => ({value: vehicle.id, label: reportVehicleLabel(vehicle)}))
    const missing = current.filter((vehicle) => !options.some((option) => option.value === vehicle.vehicleId))
        .map((vehicle) => ({value: vehicle.vehicleId, label: reportVehicleLabel(vehicle)}))

    const saving = useReplaceVehicles()
    const save = () => {
        if (chosen.length > MAX_REPORT_VEHICLES) {
            setError(`Un parte lleva ${MAX_REPORT_VEHICLES} vehículos como mucho.`)
            return
        }
        setError(null)
        saving.mutate({id: report.id, vehicleIds: chosen}, {
            onSuccess: () => {
                notifySuccess(`Guardados los vehículos de ${report.code}`)
                onClose()
            },
            onError: (failure) => notifyApiError(failure),
        })
    }

    return (
        <Modal opened onClose={onClose} closeOnClickOutside={false} size="lg" title={`Vehículos de ${report.code}`}>
            <Stack>
                <MultiSelect label="Vehículos" description="Con los que se trabajó; vacío, ninguno" searchable clearable
                             data={[...missing, ...options]} value={chosen} error={error}
                             onChange={(values) => {
                                 setChosen(values)
                                 setError(null)
                             }}
                             nothingFoundMessage="Ningún vehículo activo más" placeholder="Escribe su código"/>
                <Group justify="flex-end">
                    <Button variant="default" onClick={onClose}>Cancelar</Button>
                    <Button loading={saving.isPending} onClick={save}>Guardar</Button>
                </Group>
            </Stack>
        </Modal>
    )
}

/** Rechazar un parte enviado: con su motivo, obligatorio, vuelve a borrador para que el equipo lo corrija. */
export function RejectModal({report, onClose}) {
    const form = useForm({
        mode: 'controlled',
        initialValues: {reason: ''},
        validate: {reason: requiredText('El motivo es obligatorio', REJECT_LENGTH)},
    })
    const saving = useRejectReport()
    const save = form.onSubmit((values) => saving.mutate({id: report.id, reason: values.reason}, {
        onSuccess: () => {
            notifySuccess(`Rechazado el parte ${report.code}`)
            onClose()
        },
        onError: saveErrors(form),
    }))
    return (
        <Modal opened onClose={onClose} closeOnClickOutside={false} title={`Rechazar ${report.code}`}>
            <form onSubmit={save} noValidate>
                <Stack>
                    <Text size="sm">El parte vuelve a borrador y lo que tenía registrado deja de contar en el avance hasta que se envíe otra vez.</Text>
                    <Textarea label="Motivo" withAsterisk rows={3} maxLength={REJECT_LENGTH} {...form.getInputProps('reason')}/>
                    <Group justify="flex-end">
                        <Button variant="default" onClick={onClose}>Volver</Button>
                        <Button type="submit" color="red" loading={saving.isPending}>Rechazar</Button>
                    </Group>
                </Stack>
            </form>
        </Modal>
    )
}

/**
 * Apuntar en un borrador el material gastado: un material y un almacén de mto-stock, buscados allí, y
 * cuánto (mayor que cero, 13 enteros y 6 decimales). Nada sale del almacén hasta que el parte se envía.
 */
export function AddMaterialModal({report, onClose}) {
    const form = useForm({
        mode: 'controlled',
        initialValues: {materialId: null, warehouseId: null, quantity: '', notes: ''},
        validate: {
            materialId: required('El material es obligatorio'),
            warehouseId: required('El almacén es obligatorio'),
            quantity: stockQuantity('La cantidad es obligatoria'),
            notes: maxLength(ENTRY_LENGTHS.notes),
        },
    })
    const saving = useAddMaterial()
    const save = form.onSubmit((values) => saving.mutate({id: report.id, body: materialRequest(values)}, {
        onSuccess: () => {
            notifySuccess('Material apuntado')
            onClose()
        },
        onError: saveErrors(form),
    }))
    return (
        <Modal opened onClose={onClose} closeOnClickOutside={false} title={`Material gastado en ${report.code}`}>
            <form onSubmit={save} noValidate>
                <Stack>
                    <StockPicker catalogue="materials" label="Material" withAsterisk {...form.getInputProps('materialId')}/>
                    <StockPicker catalogue="warehouses" label="Almacén" withAsterisk {...form.getInputProps('warehouseId')}/>
                    <TextInput label="Cantidad" withAsterisk
                               description={form.values.materialId?.unitOfMeasure ? `En ${form.values.materialId.unitOfMeasure}` : null}
                               {...form.getInputProps('quantity')}/>
                    <Textarea label="Notas" rows={2} maxLength={ENTRY_LENGTHS.notes} {...form.getInputProps('notes')}/>
                    <Text size="sm" c="dimmed">Sale del almacén cuando el parte se envía, contra el proyecto de su paquete.</Text>
                    <Group justify="flex-end">
                        <Button variant="default" onClick={onClose}>Cancelar</Button>
                        <Button type="submit" loading={saving.isPending}>Apuntar</Button>
                    </Group>
                </Stack>
            </form>
        </Modal>
    )
}
