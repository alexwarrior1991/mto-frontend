import {Button, Group, Modal, Select, SimpleGrid, Stack, Textarea, TextInput} from '@mantine/core'
import {DateInput} from '@mantine/dates'
import {useForm} from '@mantine/form'
import {WORK_SHIFT} from '../../api/production/enums.js'
import {newReportRequest, reportPatch} from '../../api/production/reports.js'
import {teamLabel} from '../../api/production/values.js'
import {saveErrors} from '../../ui/errors/saveErrors.js'
import {notifySuccess} from '../../ui/notifySuccess.js'
import {DATE_FORMAT, parseTypedDate} from '../../ui/typedDates.js'
import {required} from './productionForms.js'
import {useSaveReport, useTeams} from './useProduction.js'

/**
 * El alta y la modificación de un parte diario. En el alta se eligen el equipo (uno activo de construcción)
 * y el paquete, que tiene que ser uno de los suyos: el desplegable solo ofrece esos. Después ni el equipo ni
 * el paquete cambian. El servicio copia la dotación del equipo; un parte repetido (mismo equipo, fecha y
 * turno) es su 409 RPT-001, con el diálogo abierto.
 */
export default function ReportEditorModal({report = null, names, onSaved, onClose}) {
    const creating = report === null
    const teams = useTeams({active: true})
    const form = useForm({
        mode: 'controlled',
        initialValues: {
            reportDate: report?.reportDate ?? null,
            shift: report?.shift ?? 'DAY',
            teamId: report?.teamId ?? null,
            executionPackageId: report ? String(report.executionPackageId) : null,
            notes: report?.notes ?? '',
            incidents: report?.incidents ?? '',
        },
        validate: {
            reportDate: required('La fecha es obligatoria'),
            shift: required('El turno es obligatorio'),
            teamId: creating ? required('El equipo es obligatorio') : null,
            executionPackageId: creating ? required('El paquete es obligatorio') : null,
        },
    })
    const team = (teams.data ?? []).find((candidate) => candidate.id === form.values.teamId) ?? null
    const packageOptions = (team?.executionPackageIds ?? []).map((id) => ({value: String(id), label: names.packageName(id)}))
    const chooseTeam = (teamId) => {
        const chosen = (teams.data ?? []).find((candidate) => candidate.id === teamId) ?? null
        const packages = chosen?.executionPackageIds ?? []
        // Con un solo paquete no hay nada que elegir; si el elegido deja de ser del equipo, se vacía.
        const kept = packages.map(String).includes(form.values.executionPackageId) ? form.values.executionPackageId : null
        form.setValues({teamId, executionPackageId: packages.length === 1 ? String(packages[0]) : kept})
    }
    const saving = useSaveReport()
    const save = form.onSubmit((values) => {
        const body = creating ? newReportRequest(values) : reportPatch(report, values)
        if (body === null) {
            onClose()
            return
        }
        saving.mutate({id: creating ? null : report.id, body}, {
            onSuccess: (saved) => {
                notifySuccess(`Guardado el parte ${saved?.code ?? ''}`.trim())
                onClose()
                onSaved?.(saved)
            },
            onError: saveErrors(form),
        })
    })

    return (
        <Modal opened onClose={onClose} closeOnClickOutside={false} size="lg" title={creating ? 'Nuevo parte diario' : `Modificar ${report.code}`}>
            <form onSubmit={save} noValidate>
                <Stack>
                    <SimpleGrid cols={{base: 1, sm: 2}}>
                        <DateInput label="Fecha" withAsterisk valueFormat={DATE_FORMAT} dateParser={parseTypedDate} placeholder="DD/MM/AAAA"
                                   {...form.getInputProps('reportDate')}/>
                        <Select label="Turno" withAsterisk allowDeselect={false} data={WORK_SHIFT.selectable()} {...form.getInputProps('shift')}/>
                        {creating ? (
                            <>
                                <Select label="Equipo" withAsterisk searchable nothingFoundMessage="Ningún equipo de construcción activo"
                                        data={(teams.data ?? []).map((candidate) => ({value: candidate.id, label: teamLabel(candidate)}))}
                                        {...form.getInputProps('teamId')} onChange={chooseTeam}/>
                                <Select label="Paquete de ejecución" withAsterisk disabled={team === null}
                                        description="Uno de los del equipo" data={packageOptions} {...form.getInputProps('executionPackageId')}/>
                            </>
                        ) : (
                            <>
                                <TextInput label="Equipo" readOnly value={teamLabel({code: report.teamCode, name: report.teamName})}/>
                                <TextInput label="Paquete de ejecución" readOnly value={names.packageName(report.executionPackageId)}/>
                            </>
                        )}
                    </SimpleGrid>
                    <Textarea label="Notas" rows={3} {...form.getInputProps('notes')}/>
                    <Textarea label="Incidencias" description="Lo que paró o retrasó el trabajo" rows={3} {...form.getInputProps('incidents')}/>
                    <Group justify="flex-end">
                        <Button variant="default" onClick={onClose}>Cancelar</Button>
                        <Button type="submit" loading={saving.isPending}>Guardar</Button>
                    </Group>
                </Stack>
            </form>
        </Modal>
    )
}
