import {Badge, Button, CloseButton, Group, Modal, Select, SimpleGrid, Stack, Switch, Text, Textarea, TextInput, Title, Tooltip} from '@mantine/core'
import {useForm} from '@mantine/form'
import {useDebouncedValue} from '@mantine/hooks'
import {IconHistory, IconPencil, IconPlus, IconTrash, IconWand} from '@tabler/icons-react'
import {useState} from 'react'
import {DEFAULT_WIRE_SYSTEM, WIRE_SYSTEM, wireSystemOf} from '../../api/production/enums.js'
import {formatKp} from '../../api/production/values.js'
import {newWireRunRequest, PROPOSAL_CATENARY_SYSTEMS, wireRunFromProposal, wireRunPatch, wireRunRevisionsPath} from '../../api/production/wireRuns.js'
import {P} from '../../auth/permissions.js'
import {useSession} from '../../auth/sessionContext.js'
import ConfirmModal from '../../ui/ConfirmModal.jsx'
import DataTable from '../../ui/DataTable.jsx'
import {saveErrors} from '../../ui/errors/saveErrors.js'
import {notifySuccess} from '../../ui/notifySuccess.js'
import RevisionsModal from '../../ui/RevisionsModal.jsx'
import RowActionButton from '../../ui/RowActionButton.jsx'
import ServerDataTable from '../../ui/ServerDataTable.jsx'
import TriStateFilter from '../../ui/TriStateFilter.jsx'
import {ReferenceSelect} from '../infrastructure/ReferencePickers.jsx'
import {useConfigurationNames} from '../infrastructure/useConfigurationNames.js'
import {kpFigure, maxLength, metresFigure, required, requiredText, WIRE_RUN_LENGTHS} from './productionForms.js'
import {countText, describeWireRun, quantityText} from './productionTexts.js'
import {useSaveWireRun, useWireRunAction, useWireRunList, useWireRunProposals, WIRE_RUNS_PAGE_SIZE} from './useProduction.js'

const SEARCH_DELAY_MS = 300

/**
 * produccion/cantones: los cantones, el tramo de hilo entre dos anclajes de una vía (el port de
 * WireRunsView). Sobre ellos se miden en metros el tendido, el pendolado y la regulación; cada uno dice su sistema
 * (flexible, tranviaria, rígida, feeder o retorno), y solo le aplican las actividades de ese sistema. Son de
 * mto-production: mto-configuration no los tiene. Paginados, buscados y filtrados en el servidor.
 *
 * Escribirlos pide production-supervise y production-write. «Proponer desde los anclajes» pide al
 * servicio los que saldrían de los perfiles con anclaje de una vía: no guarda nada, se revisan y se da de
 * alta cada uno. Borrar pide production-delete, y el que tiene avance no se borra (409 PRG-001): se
 * desactiva. Tienen historial.
 */
export default function WireRunsPage({title}) {
    const session = useSession()
    const canWrite = session.hasAll(P.PRODUCTION_SUPERVISE, P.PRODUCTION_WRITE)
    const canDelete = session.has(P.PRODUCTION_DELETE)
    const names = useConfigurationNames({tracks: true})

    const [search, setSearch] = useState('')
    const [debouncedSearch] = useDebouncedValue(search, SEARCH_DELAY_MS)
    const [trackId, setTrackId] = useState(null)
    const [enabled, setEnabled] = useState(null)
    const [sort, setSort] = useState(null)
    const filters = {search: debouncedSearch.trim(), trackId: trackId === null ? null : Number(trackId), enabled}
    const listKey = JSON.stringify([filters, sort])
    const [paging, setPaging] = useState({key: listKey, page: 1})
    const page = paging.key === listKey ? paging.page : 1
    const list = useWireRunList({...filters, page, sort})
    const filtering = filters.search !== '' || trackId !== null || enabled !== null

    // null: cerrado; {run: null}: alta; {run}: modificación.
    const [editing, setEditing] = useState(null)
    const [proposing, setProposing] = useState(false)
    const [history, setHistory] = useState(null)
    const [deleting, setDeleting] = useState(null)
    const acting = useWireRunAction()
    const confirmDelete = () => {
        const run = deleting
        acting.mutate({action: 'delete', run}, {
            onSuccess: () => notifySuccess(`Borrado el cantón ${run.code}`),
            onSettled: () => setDeleting(null),
        })
    }

    const columns = [
        {key: 'code', label: 'Cantón', sortField: 'code', render: (run) => run.code},
        {key: 'track', label: 'Vía', sortField: 'trackId', render: (run) => names.trackName(run.trackId)},
        {key: 'system', label: 'Sistema', render: (run) => WIRE_SYSTEM.label(wireSystemOf(run))},
        {key: 'start', label: 'KP inicial', sortField: 'startKp', render: (run) => formatKp(run.startKp)},
        {key: 'end', label: 'KP final', sortField: 'endKp', render: (run) => formatKp(run.endKp)},
        {key: 'length', label: 'Longitud', sortField: 'lengthM', render: (run) => quantityText(run.lengthM, 'METRE')},
        {key: 'notes', label: 'Notas', render: (run) => run.notes ?? ''},
        {key: 'enabled', label: 'Estado', sortField: 'enabled', render: (run) => (
            <Badge variant="light" color={run.enabled ? 'green' : 'gray'}>{run.enabled ? 'Activo' : 'Desactivado'}</Badge>
        )},
    ]
    const actions = (run) => (
        <>
            <RowActionButton label={`Historial de ${run.code}`} tooltip="Historial" icon={IconHistory} onClick={() => setHistory(run)}/>
            {canWrite && <RowActionButton label={`Modificar ${run.code}`} tooltip="Modificar" icon={IconPencil} onClick={() => setEditing({run})}/>}
            {canDelete && (
                <RowActionButton label={`Borrar ${run.code}`} tooltip="Borrar" icon={IconTrash} color="red" onClick={() => setDeleting(run)}/>
            )}
        </>
    )

    return (
        <Stack>
            <Title order={2}>{title}</Title>
            <Group align="flex-end" gap="sm">
                <TextInput label="Buscar" placeholder="Código" w={220} value={search} onChange={(event) => setSearch(event.currentTarget.value)}
                           rightSection={search ? <CloseButton size="sm" aria-label="Borrar la búsqueda" onClick={() => setSearch('')}/> : null}/>
                <ReferenceSelect label="Vía" placeholder="Todas" w={300} options={names.trackOptions} value={trackId} onChange={setTrackId}/>
                <TriStateFilter label="Estado" labels={['Todos', 'Activos', 'Desactivados']} value={enabled} onChange={setEnabled}/>
            </Group>
            <Group justify="space-between" align="flex-end">
                <Text size="sm" c="dimmed" aria-live="polite">{list.data ? countText(list.data.totalElements, 'cantón', 'cantones') : ''}</Text>
                {canWrite && (
                    <Group gap="sm">
                        <Button variant="default" leftSection={<IconWand size={16}/>} onClick={() => setProposing(true)}>Proponer desde los anclajes</Button>
                        <Button leftSection={<IconPlus size={16}/>} onClick={() => setEditing({run: null})}>Nuevo cantón</Button>
                    </Group>
                )}
            </Group>
            <ServerDataTable ariaLabel={title} columns={columns} rows={list.data?.content ?? []} loading={list.isPending}
                             emptyText={list.isError ? 'No se ha podido leer la lista.' : (filtering ? 'Ningún cantón coincide con los filtros.'
                                 : 'No hay cantones.')}
                             sort={sort} onSortChange={setSort} page={page} pageSize={WIRE_RUNS_PAGE_SIZE}
                             totalElements={list.data?.totalElements ?? 0} onPageChange={(next) => setPaging({key: listKey, page: next})}
                             rowActions={actions} onRowDoubleClick={canWrite ? (run) => setEditing({run}) : null} minWidth={1000}/>
            {editing && <WireRunEditorModal run={editing.run} names={names} initialTrackId={trackId} onClose={() => setEditing(null)}/>}
            {proposing && <WireRunProposalsModal names={names} initialTrackId={trackId} onClose={() => setProposing(false)}/>}
            {history && (
                <RevisionsModal label={history.code} path={wireRunRevisionsPath(history.id)} describe={describeWireRun}
                                onClose={() => setHistory(null)}/>
            )}
            {deleting && (
                <ConfirmModal title={`Borrar el cantón ${deleting.code}`} confirmLabel="Borrar" cancelLabel="Volver" loading={acting.isPending}
                              onConfirm={confirmDelete} onClose={() => setDeleting(null)}>
                    Se borra de verdad. Si ya tiene avance registrado el servicio no lo borra: desactívalo desde «Modificar».
                </ConfirmModal>
            )}
        </Stack>
    )
}

/** Los sistemas que se ofrecen, y el leído aunque esta aplicación no lo conozca, para que vuelva como llegó. */
function systemOptions(run) {
    const options = WIRE_SYSTEM.selectable()
    const read = run ? wireSystemOf(run) : null
    return read && !WIRE_SYSTEM.isKnown(read) ? [...options, {value: read, label: read}] : options
}

/**
 * El alta y la modificación de un cantón. Dice su sistema (catenaria flexible, tranviaria o rígida, o un tramo de
 * feeder o de retorno), del que salen las actividades que le aplican; cambia mientras no tenga avance (409 PRG-001). Su vía no cambia después del alta. Sin longitud, el servicio
 * pone la distancia entre los dos kp; el kp final no es anterior al inicial. Un código repetido en la vía
 * es un 409 WRN-409 con el diálogo abierto.
 */
function WireRunEditorModal({run, names, initialTrackId, onClose}) {
    const creating = run === null
    const form = useForm({
        mode: 'controlled',
        initialValues: {
            code: run?.code ?? '',
            trackId: run ? String(run.trackId) : (initialTrackId ?? null),
            startKp: run?.startKp === null || run?.startKp === undefined ? '' : String(run.startKp),
            endKp: run?.endKp === null || run?.endKp === undefined ? '' : String(run.endKp),
            lengthM: run?.lengthM === null || run?.lengthM === undefined ? '' : String(run.lengthM),
            notes: run?.notes ?? '',
            enabled: run?.enabled !== false,
            system: run ? wireSystemOf(run) : DEFAULT_WIRE_SYSTEM,
        },
        validate: {
            code: requiredText('El código es obligatorio', WIRE_RUN_LENGTHS.code),
            trackId: creating ? required('La vía es obligatoria') : null,
            startKp: kpFigure('El kp inicial es obligatorio'),
            endKp: (value, values) => kpFigure('El kp final es obligatorio')(value)
                ?? (kpFigure()(values.startKp) === null && Number(value) < Number(values.startKp) ? 'No puede ser anterior al kp inicial' : null),
            lengthM: metresFigure(creating ? null : 'La longitud es obligatoria'),
            notes: maxLength(WIRE_RUN_LENGTHS.notes),
        },
    })
    const saving = useSaveWireRun()
    const save = form.onSubmit((values) => {
        const body = creating ? newWireRunRequest(values) : wireRunPatch(run, values)
        if (body === null) {
            onClose()
            return
        }
        saving.mutate({id: creating ? null : run.id, body}, {
            onSuccess: (saved) => {
                notifySuccess(`Guardado el cantón ${saved?.code ?? values.code}`)
                onClose()
            },
            onError: saveErrors(form),
        })
    })

    return (
        <Modal opened onClose={onClose} closeOnClickOutside={false} size="lg" title={creating ? 'Nuevo cantón' : `Modificar ${run.code}`}>
            <form onSubmit={save} noValidate>
                <Stack>
                    <SimpleGrid cols={{base: 1, sm: 2}}>
                        <TextInput label="Código" withAsterisk maxLength={WIRE_RUN_LENGTHS.code} description="Único en su vía"
                                   {...form.getInputProps('code')}/>
                        {creating
                            ? <ReferenceSelect label="Vía" withAsterisk options={names.trackOptions} {...form.getInputProps('trackId')}/>
                            : <TextInput label="Vía" readOnly value={names.trackName(run.trackId)} description="No cambia"/>}
                        <Select label="Sistema" allowDeselect={false} data={systemOptions(run)}
                                description={creating ? 'Lo que se tiende en él: de ello salen sus actividades'
                                    : 'Solo cambia mientras no tenga avance registrado'}
                                {...form.getInputProps('system')}/>
                        <TextInput label="KP inicial" withAsterisk description="En metros, como en Infraestructura" {...form.getInputProps('startKp')}/>
                        <TextInput label="KP final" withAsterisk {...form.getInputProps('endKp')}/>
                        <TextInput label="Longitud (m)" withAsterisk={!creating}
                                   description={creating ? 'Vacía, la distancia entre los dos kp' : 'Sobre ella se miden los metros registrados'}
                                   {...form.getInputProps('lengthM')}/>
                    </SimpleGrid>
                    <Textarea label="Notas" rows={2} maxLength={WIRE_RUN_LENGTHS.notes} {...form.getInputProps('notes')}/>
                    {!creating && (
                        <Switch label="Activo" description="Desactivado no se ofrece al registrar ni cuenta en el avance"
                                {...form.getInputProps('enabled', {type: 'checkbox'})}/>
                    )}
                    <Group justify="flex-end">
                        <Button variant="default" onClick={onClose}>Cancelar</Button>
                        <Button type="submit" loading={saving.isPending}>Guardar</Button>
                    </Group>
                </Stack>
            </form>
        </Modal>
    )
}

/**
 * Los cantones que saldrían de los anclajes de una vía. Los calcula el servicio siguiendo el diseño del OCS y
 * no guarda nada; cada uno se da de alta con su botón. Sin código de anclaje cuentan los de la catenaria
 * (sustentador e hilo de contacto, que son los que delimitan un cantón); con uno (AnFW, por ejemplo), los
 * perfiles que lo llevan. Uno que el diseño no admite tal cual (más de 1.400 m) se propone igual, marcado
 * «Revisar» con el motivo del servicio.
 */
function WireRunProposalsModal({names, initialTrackId, onClose}) {
    const [trackId, setTrackId] = useState(initialTrackId ?? null)
    const [anchorageCode, setAnchorageCode] = useState('')
    const [debouncedCode] = useDebouncedValue(anchorageCode, SEARCH_DELAY_MS)
    const [system, setSystem] = useState(DEFAULT_WIRE_SYSTEM)
    // Sin código de anclaje se propone la catenaria: flexible o tranviaria (la rígida la dicen sus soportes).
    const coded = anchorageCode.trim() !== ''
    const systems = WIRE_SYSTEM.selectable().filter((option) => coded || PROPOSAL_CATENARY_SYSTEMS.includes(option.value))
    const asked = systems.some((option) => option.value === system) ? system : DEFAULT_WIRE_SYSTEM
    const proposals = useWireRunProposals(trackId, debouncedCode.trim(), asked)
    const acting = useWireRunAction()
    const create = (proposal) => acting.mutate({action: 'create', body: wireRunFromProposal(proposal)},
        {onSuccess: () => notifySuccess(`Dado de alta el cantón ${proposal.code}`)})

    const columns = [
        {key: 'code', label: 'Cantón', render: (proposal) => proposal.code},
        {key: 'system', label: 'Sistema', render: (proposal) => WIRE_SYSTEM.label(wireSystemOf(proposal))},
        {key: 'from', label: 'Desde', render: (proposal) => `${proposal.startProfile} (kp ${formatKp(proposal.startKp)})`},
        {key: 'to', label: 'Hasta', render: (proposal) => `${proposal.endProfile} (kp ${formatKp(proposal.endKp)})`},
        {key: 'length', label: 'Longitud', render: (proposal) => quantityText(proposal.lengthM, 'METRE')},
        {key: 'exists', label: '', render: (proposal) => (
            <Group gap="xs" wrap="nowrap">
                {proposal.exists && <Badge variant="light" color="gray">Ya existe</Badge>}
                {proposal.warning && (
                    <Tooltip label={proposal.warning} multiline maw={360} withArrow>
                        <Badge variant="light" color="yellow">Revisar</Badge>
                    </Tooltip>
                )}
            </Group>
        )},
    ]

    return (
        <Modal opened onClose={onClose} closeOnClickOutside={false} size="xl" title="Proponer cantones desde los anclajes">
            <Stack>
                <Group align="flex-end" gap="sm">
                    <ReferenceSelect label="Vía" withAsterisk w={320} options={names.trackOptions} value={trackId} onChange={setTrackId}/>
                    <TextInput label="Código de anclaje" placeholder="Los de la catenaria" w={220} description="Otro, por ejemplo AnFW" value={anchorageCode}
                               onChange={(event) => setAnchorageCode(event.currentTarget.value)}/>
                    <Select label="Sistema" allowDeselect={false} w={240} data={systems} value={asked} onChange={setSystem}
                            description={coded ? 'El de los tramos propuestos' : 'El de los tramos con poste; la rígida la dicen sus soportes'}/>
                </Group>
                {trackId === null
                    ? <Text size="sm" c="dimmed">Elige una vía.</Text>
                    : (
                        <DataTable ariaLabel="Cantones propuestos" columns={columns} rows={proposals.data ?? []} loading={proposals.isPending}
                                   rowKey={(proposal) => proposal.code}
                                   emptyText={proposals.isError ? 'No se ha podido calcular la propuesta.'
                                       : 'Esa vía no tiene dos perfiles con anclaje entre los que proponer un cantón.'}
                                   rowActions={(proposal) => (proposal.exists ? null : (
                                       <RowActionButton label={`Dar de alta ${proposal.code}`} tooltip="Dar de alta" icon={IconPlus}
                                                        onClick={() => create(proposal)}/>
                                   ))} minWidth={760}/>
                    )}
                <Text size="sm" c="dimmed">
                    Dos cantones consecutivos se solapan: cada uno va del primer anclaje de un solape al segundo del siguiente. En las
                    estaciones no se proponen: dalos de alta a mano. La longitud es la distancia entre los dos kp: corrígela con la del
                    hilo si no coincide.
                </Text>
                <Group justify="flex-end">
                    <Button variant="default" onClick={onClose}>Cerrar</Button>
                </Group>
            </Stack>
        </Modal>
    )
}
