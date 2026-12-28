import {
    Button, Center, Checkbox, Group, Loader, MultiSelect, Pagination, Paper, SegmentedControl, Select, Stack, Table, Text, TextInput, UnstyledButton,
} from '@mantine/core'
import {IconChecks, IconEraser, IconHandFinger, IconNotebook} from '@tabler/icons-react'
import {useMemo, useState} from 'react'
import {Link} from 'react-router'
import {formatKp} from '../../api/production/values.js'
import {MAX_MARKED_ELEMENTS, MAX_MARKED_WIRE_RUNS, markingRequest} from '../../api/production/markings.js'
import ConfirmModal from '../../ui/ConfirmModal.jsx'
import {errorMessage} from '../../ui/errors/messages.js'
import {formatDate} from '../../ui/format.js'
import {notifySuccess, notifyWarning} from '../../ui/notifySuccess.js'
import {activitiesOf, between, bulkActivitiesOf, cellKind, KINDS, kindsOf, polesOf, resultText, rowKp, rowName, rowsOf, runCell} from './marking.js'
import {hasStretch, stretchErrors} from './productionForms.js'
import {reportPath} from './productionRoutes.js'
import {countText, doneOfTotal, quantityText} from './productionTexts.js'
import {useMarkingAction, useTrackProgress} from './useProduction.js'

export const ROWS_PER_PAGE = 50

const LEGEND = [
    ['PENDING', 'Falta: tócalo para marcarlo'], ['MANUAL', 'Puesto a mano: tócalo para quitarlo'], ['REPORT', 'De un parte: se cambia en su parte'],
    ['DRAFT', 'En un parte en borrador'],
]

/**
 * Marcar uno a uno en una vía: una fila por poste (o ménsula, seccionador, aislador o cantón) y una columna por
 * actividad. Tocar una casilla vacía la marca, y tocar una puesta a mano la quita; lo de un parte lleva a su parte y no
 * se cambia aquí. Donde una actividad no aplica no hay casilla: lo dice el servicio.
 *
 * Para varios de una vez se eligen las filas, una a una o «del poste tal al poste cual», y las actividades.
 */
export default function MarkOneByOne({packageId, trackIds, names, notes, loading, picked}) {
    const [chosen, setChosen] = useState(null)
    const trackId = trackIds.includes(chosen) ? chosen : trackIds[0] ?? null
    const progress = useTrackProgress(trackId)
    const data = progress.data

    if (trackId === null) {
        return loading ? <Center py="xl"><Loader aria-label="Leyendo las vías"/></Center>
            : <Text>Este paquete no tiene ninguna vía con algo que construir: republica los perfiles en Trabajos.</Text>
    }
    return (
        <Stack>
            {trackIds.length > 1 && (
                <Select label="Vía" w={{base: '100%', sm: 320}} searchable allowDeselect={false} value={String(trackId)}
                        data={trackIds.map((id) => ({value: String(id), label: names.trackName(id)}))} onChange={(next) => setChosen(Number(next))}/>
            )}
            {progress.isPending && <Center py="xl"><Loader aria-label="Leyendo la vía"/></Center>}
            {progress.isError && !data && (
                <Stack align="flex-start">
                    <Text>No se ha podido leer la vía: {errorMessage(progress.error)}</Text>
                    <Button loading={progress.isFetching} onClick={() => void progress.refetch()}>Reintentar</Button>
                </Stack>
            )}
            {data && <TrackMarks key={trackId} packageId={packageId} trackId={trackId} trackName={names.trackName(trackId)} progress={data}
                                 notes={notes} picked={picked}/>}
        </Stack>
    )
}

function TrackMarks({packageId, trackId, trackName, progress, notes, picked}) {
    const [kind, setKind] = useState(picked?.kind ?? 'PROFILE')
    const kinds = kindsOf(progress)
    const active = kinds.find((candidate) => candidate.kind === kind)?.kind ?? kinds[0]?.kind ?? null
    if (active === null) {
        return <Text>En {trackName} no hay nada que marcar.</Text>
    }
    return (
        <Stack>
            <SegmentedControl value={active} onChange={setKind} aria-label="Qué se marca" style={{alignSelf: 'flex-start', maxWidth: '100%', overflowX: 'auto'}}
                              data={kinds.map((candidate) => ({value: candidate.kind, label: `${KINDS[candidate.kind].label} (${candidate.count})`}))}/>
            {kind !== active && <Text size="sm" c="dimmed">En {trackName} no hay {KINDS[kind].many} que marcar.</Text>}
            {/* Con otra cosa que marcar, la selección empieza de cero. */}
            <Marks key={active} kind={active} packageId={packageId} trackId={trackId} trackName={trackName} progress={progress} notes={notes}
                   pickedCode={picked?.code ?? null}/>
        </Stack>
    )
}

function Marks({kind, packageId, trackId, trackName, progress, notes, pickedCode}) {
    const marking = useMarkingAction()
    const [search, setSearch] = useState('')
    const [page, setPage] = useState(1)
    const [selected, setSelected] = useState(() => new Set())
    // Las casillas que se están guardando: se pueden tocar varias seguidas sin esperar.
    const [saving, setSaving] = useState(() => new Set())

    const onRuns = kind === 'WIRE_RUN'
    const words = KINDS[kind]
    const poles = useMemo(() => polesOf(progress), [progress])
    const rows = useMemo(() => rowsOf(progress, kind), [progress, kind])
    const activities = useMemo(() => activitiesOf(progress, kind), [progress, kind])
    const wanted = search.trim().toLowerCase()
    const shown = wanted === '' ? rows : rows.filter((row) => rowName(poles, row).toLowerCase().includes(wanted))
    const pages = Math.max(1, Math.ceil(shown.length / ROWS_PER_PAGE))
    const current = Math.min(page, pages)
    const visible = shown.slice((current - 1) * ROWS_PER_PAGE, current * ROWS_PER_PAGE)

    const selection = (ids) => (onRuns ? {wireRunIds: ids} : {elementIds: ids})
    /** Tocar una casilla. Lo que se ve cambiar es la propia casilla; solo se avisa si no ha cambiado nada. */
    const touch = async (row, activity, action) => {
        const key = `${row.id}:${activity.code}`
        setSaving((now) => new Set(now).add(key))
        try {
            const result = await marking.mutateAsync({
                action, body: markingRequest({executionPackageId: packageId, trackIds: [trackId], activityCodes: [activity.code], ...selection([row.id]), notes}),
            })
            const {done, message} = resultText(result, action)
            if (!done) {
                notifyWarning(message)
            }
        } catch {
            // Ya se ha avisado, y la vía se ha releído.
        } finally {
            setSaving((now) => {
                const next = new Set(now)
                next.delete(key)
                return next
            })
        }
    }
    const toggle = (ids, on) => setSelected((now) => {
        const next = new Set(now)
        ids.forEach((id) => (on ? next.add(id) : next.delete(id)))
        return next
    })
    const chosenShown = shown.filter((row) => selected.has(row.id)).length

    return (
        <Stack>
            <Group align="flex-end" gap="sm">
                <TextInput label={`Buscar ${words.one}`} placeholder="Su código" value={search} w={{base: '100%', sm: 220}} onChange={(event) => {
                    setSearch(event.currentTarget.value)
                    setPage(1)
                }}/>
                <RangePicker kind={kind} rows={rows} poles={poles} onSelect={(ids) => toggle(ids, true)}/>
            </Group>
            <Group gap="md" aria-label="Leyenda">
                {LEGEND.filter(([mark]) => !onRuns || mark !== 'DRAFT').map(([mark, label]) => (
                    <Group key={mark} gap={6} wrap="nowrap">
                        <span className="mto-mark mto-mark--legend" data-mark={mark} aria-hidden="true"><MarkIcon mark={mark} size={12}/></span>
                        <Text size="xs">{label}</Text>
                    </Group>
                ))}
            </Group>
            <Table.ScrollContainer minWidth={280 + activities.length * 110} maxHeight="70vh">
                <Table withTableBorder stickyHeader highlightOnHover verticalSpacing={4} className="mto-marks" aria-label={`${words.label} de ${trackName}`}>
                    <Table.Thead>
                        <Table.Tr>
                            <Table.Th className="mto-marks__row">
                                <Checkbox label={words.label} aria-label={`Elegir ${wanted === '' ? 'todo' : 'lo encontrado'}: ${words.many}`}
                                          checked={shown.length > 0 && chosenShown === shown.length} indeterminate={chosenShown > 0 && chosenShown < shown.length}
                                          onChange={(event) => toggle(shown.map((row) => row.id), event.currentTarget.checked)}/>
                            </Table.Th>
                            {activities.map((activity) => <Table.Th key={activity.code} className="mto-marks__activity">{activity.name}</Table.Th>)}
                        </Table.Tr>
                    </Table.Thead>
                    <Table.Tbody>
                        {visible.length === 0 && (
                            <Table.Tr><Table.Td colSpan={activities.length + 1}><Text size="sm" c="dimmed">Nada con ese código en esta vía.</Text></Table.Td></Table.Tr>
                        )}
                        {visible.map((row) => {
                            const name = rowName(poles, row)
                            return (
                                <Table.Tr key={row.id} data-selected={selected.has(row.id) || undefined}>
                                    <Table.Th scope="row" className="mto-marks__row">
                                        <Checkbox label={name} description={rowKp(kind, row)} aria-label={`Elegir ${name}`} checked={selected.has(row.id)}
                                                  onChange={(event) => toggle([row.id], event.currentTarget.checked)}/>
                                    </Table.Th>
                                    {activities.map((activity) => {
                                        const props = {name, activity, busy: saving.has(`${row.id}:${activity.code}`), onTouch: (action) => void touch(row, activity, action)}
                                        return (
                                            <Table.Td key={activity.code} ta="center">
                                                {onRuns ? <RunMark run={row} {...props}/> : <ElementMark cell={row.cells?.[activity.code]} {...props}/>}
                                            </Table.Td>
                                        )
                                    })}
                                </Table.Tr>
                            )
                        })}
                    </Table.Tbody>
                </Table>
            </Table.ScrollContainer>
            {pages > 1 && (
                <Group justify="space-between">
                    <Text size="sm" c="dimmed">{countText(shown.length, words.one, words.many)}</Text>
                    <Pagination total={pages} value={current} onChange={setPage} aria-label={`Páginas de ${words.many}`}/>
                </Group>
            )}
            <BulkMarks kind={kind} packageId={packageId} trackId={trackId} activities={bulkActivitiesOf(progress, kind)} selected={selected}
                       onClear={() => setSelected(new Set())} notes={notes} pickedCode={pickedCode}/>
        </Stack>
    )
}

function MarkIcon({mark, size = 16}) {
    if (mark === 'PENDING') {
        return null
    }
    return mark === 'MANUAL' ? <IconHandFinger size={size}/> : <IconNotebook size={size}/>
}

/** La casilla de un poste, una ménsula o un equipo. */
function ElementMark({cell, name, activity, busy, onTouch}) {
    const mark = cellKind(cell)
    const what = `${activity.name} en ${name}`
    if (mark === 'NONE') {
        return null
    }
    if (busy) {
        return <span className="mto-mark" data-mark={mark}><Loader size={14} aria-label={`Guardando ${what}`}/></span>
    }
    if (mark === 'REPORT' || mark === 'DRAFT') {
        const label = `${what}: ${mark === 'DRAFT' ? 'en un borrador' : 'hecho'}, parte ${cell.reportCode}`
        return (
            <Link to={reportPath(cell.reportId)} className="mto-mark" data-mark={mark} aria-label={label}
                  title={`${cell.reportCode} (${formatDate(cell.reportDate)}): se cambia en su parte`}>
                <MarkIcon mark={mark}/>
            </Link>
        )
    }
    const manual = mark === 'MANUAL'
    return (
        <UnstyledButton className="mto-mark" data-mark={mark} aria-pressed={manual} aria-label={`${what}: ${manual ? 'puesto a mano' : 'pendiente'}`}
                        title={manual ? 'Puesto a mano: tócalo para quitarlo' : 'Tócalo para marcarlo como hecho'} onClick={() => onTouch(manual ? 'clear' : 'mark')}>
            <MarkIcon mark={mark}/>
        </UnstyledButton>
    )
}

/**
 * La casilla de un cantón: sus metros. Tocarla marca lo que le falta; si ya está entero y algo se puso a mano, lo quita.
 * Uno entero de partes diarios no se toca aquí.
 */
function RunMark({run, name, activity, busy, onTouch}) {
    const cell = runCell(run, activity)
    if (cell === null) {
        return null
    }
    const text = doneOfTotal(cell.done, cell.length, activity.unit)
    const what = `${activity.name} en ${name}: ${text}`
    if (busy) {
        return <span className="mto-mark mto-mark--run"><Loader size={14} aria-label={`Guardando ${what}`}/></span>
    }
    const mark = cell.missing > 0 ? 'PENDING' : cell.manual > 0 ? 'MANUAL' : cell.done >= cell.length ? 'REPORT' : 'DRAFT'
    const details = [cell.manual > 0 ? `${quantityText(cell.manual, activity.unit)} a mano` : null, cell.draft > 0 ? `${quantityText(cell.draft, activity.unit)} en borrador` : null]
        .filter(Boolean).join(', ')
    const content = <><span>{text}</span>{details && <span className="mto-mark__detail">{details}</span>}</>
    if (mark === 'REPORT' || mark === 'DRAFT') {
        return <span className="mto-mark mto-mark--run" data-mark={mark} title="De partes diarios: se cambia en su parte">{content}</span>
    }
    const manual = mark === 'MANUAL'
    return (
        <UnstyledButton className="mto-mark mto-mark--run" data-mark={mark} aria-label={`${what}. ${manual ? 'Quitar lo puesto a mano' : 'Marcar lo que falta'}`}
                        title={manual ? 'Tócalo para quitar lo puesto a mano' : `Tócalo para marcar lo que falta: ${quantityText(cell.missing, activity.unit)}`}
                        onClick={() => onTouch(manual ? 'clear' : 'mark')}>
            {content}
        </UnstyledButton>
    )
}

/** Elegir las filas que van de una a otra, las dos incluidas y en cualquier sentido, en el orden de la vía. */
function RangePicker({kind, rows, poles, onSelect}) {
    const [ends, setEnds] = useState({from: null, to: null})
    const options = useMemo(() => rows.map((row) => ({value: row.id, label: `${rowName(poles, row)} (${rowKp(kind, row)})`})), [rows, poles, kind])
    const range = between(rows, ends.from, ends.to)
    const end = {placeholder: 'Escribe su código', searchable: true, clearable: true, data: options, limit: 100, nothingFoundMessage: 'Nada coincide', w: {base: '100%', sm: 240}}
    return (
        <>
            <Select {...end} label={KINDS[kind].from} value={ends.from} onChange={(from) => setEnds((now) => ({...now, from}))}/>
            <Select {...end} label={KINDS[kind].to} value={ends.to} onChange={(to) => setEnds((now) => ({...now, to}))}/>
            <Button variant="default" disabled={range.length === 0} onClick={() => {
                onSelect(range.map((row) => row.id))
                setEnds({from: null, to: null})
            }}>
                {range.length === 0 ? 'Elegir' : `Elegir ${range.length}`}
            </Button>
        </>
    )
}

/**
 * Varios de una vez: lo elegido en la tabla y las actividades. Un poste vale también para sus ménsulas y sus
 * seccionadores. En los cantones se puede decir además entre qué KP, y entonces no hace falta elegir ninguno: es lo
 * que cae en ese tramo. La barra se queda a la vista debajo de la tabla (styles/app.css).
 */
function BulkMarks({kind, packageId, trackId, activities, selected, onClear, notes, pickedCode}) {
    const marking = useMarkingAction()
    const onRuns = kind === 'WIRE_RUN'
    const words = KINDS[kind]
    const [codes, setCodes] = useState(() => (activities.some((activity) => activity.code === pickedCode) ? [pickedCode] : []))
    const [stretch, setStretch] = useState({fromKp: '', toKp: ''})
    const [clearing, setClearing] = useState(false)

    const errors = onRuns ? stretchErrors(stretch.fromKp, stretch.toKp) : {}
    const withStretch = onRuns && hasStretch(stretch.fromKp, stretch.toKp)
    const most = onRuns ? MAX_MARKED_WIRE_RUNS : MAX_MARKED_ELEMENTS
    const tooMany = selected.size > most
    const ready = codes.length > 0 && !errors.fromKp && !errors.toKp && !tooMany
    const setKp = (field) => (event) => {
        const value = event.currentTarget.value
        setStretch((now) => ({...now, [field]: value}))
    }

    const run = (action) => marking.mutate({
        action,
        body: markingRequest({
            executionPackageId: packageId, trackIds: [trackId], activityCodes: codes, notes,
            ...(onRuns ? {wireRunIds: [...selected]} : {elementIds: [...selected]}),
            ...(withStretch && action === 'mark' ? stretch : {}),
        }),
    }, {
        onSuccess: (result) => {
            const {done, message} = resultText(result, action)
            done ? notifySuccess(message) : notifyWarning(message)
            if (done) {
                onClear()
            }
        },
        onSettled: () => setClearing(false),
    })

    return (
        <Paper withBorder shadow="md" p="sm" className="mto-marks-bar" role="group" aria-label={`Marcar varios ${words.many}`}>
            <Group gap="sm" mb={4}>
                <Text size="sm" fw={600} role="status">
                    {selected.size > 0 ? `${countText(selected.size, words.one, words.many)} en la selección` : `Para varios a la vez, elige ${words.many} en la tabla`}
                </Text>
                {selected.size > 0 && <Button variant="subtle" size="compact-xs" onClick={onClear}>Quitar la selección</Button>}
                {tooMany && <Text size="sm" c="red" role="alert">Como mucho {most} de una vez: elige menos, o usa «Al 100 %».</Text>}
            </Group>
            <Group align="flex-start" gap="sm">
                {onRuns && (
                    <>
                        <TextInput aria-label="Desde KP" placeholder="Desde KP, en metros" inputMode="decimal" w={{base: '100%', sm: 200}} value={stretch.fromKp}
                                   error={errors.fromKp} onChange={setKp('fromKp')}/>
                        <TextInput aria-label="Hasta KP" placeholder="Hasta KP" inputMode="decimal" w={{base: '100%', sm: 200}} value={stretch.toKp}
                                   error={errors.toKp} onChange={setKp('toKp')}/>
                    </>
                )}
                <MultiSelect aria-label="Actividades" searchable clearable placeholder={codes.length === 0 ? 'Qué actividades' : undefined} style={{flex: '1 1 16rem'}}
                             data={activities.map((activity) => ({value: activity.code, label: activity.name}))} value={codes} onChange={setCodes}
                             nothingFoundMessage="Nada coincide"/>
                <Button leftSection={<IconChecks size={16}/>} loading={marking.isPending && !clearing} disabled={!ready || (selected.size === 0 && !withStretch)}
                        onClick={() => run('mark')}>
                    Marcar como hecho
                </Button>
                <Button variant="default" leftSection={<IconEraser size={16}/>} disabled={!ready || selected.size === 0 || marking.isPending}
                        onClick={() => setClearing(true)}>
                    Desmarcar
                </Button>
            </Group>
            {onRuns && (
                <Text size="xs" c="dimmed" mt={4}>
                    {withStretch ? `Se marca de ${formatKp(stretch.fromKp)} a ${formatKp(stretch.toKp)}${selected.size > 0 ? ', dentro de lo elegido' : ', en los cantones que caen ahí'}.`
                        : 'Sin KP, el cantón entero. Con los dos, solo ese tramo, y no hace falta elegir ninguno.'}
                </Text>
            )}
            {clearing && (
                <ConfirmModal title={`Desmarcar ${countText(selected.size, words.one, words.many)}`} confirmLabel="Desmarcar" cancelLabel="Volver"
                              loading={marking.isPending} onConfirm={() => run('clear')} onClose={() => setClearing(false)}>
                    Vuelve a quedar pendiente lo que se puso a mano en {countText(codes.length, 'actividad', 'actividades')} de lo elegido
                    {onRuns ? ', cada cantón entero' : ''}. Lo de los partes diarios no se toca.
                </ConfirmModal>
            )}
        </Paper>
    )
}
