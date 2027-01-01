import {Badge, Button, CloseButton, Group, Select, Stack, Text, TextInput, Title} from '@mantine/core'
import {DateInput} from '@mantine/dates'
import {useDebouncedValue} from '@mantine/hooks'
import {IconArrowRight, IconPlus} from '@tabler/icons-react'
import {useState} from 'react'
import {useNavigate, useSearchParams} from 'react-router'
import {REPORT_STATUS, WORK_SHIFT} from '../../api/production/enums.js'
import {teamLabel} from '../../api/production/values.js'
import {P} from '../../auth/permissions.js'
import {useSession} from '../../auth/sessionContext.js'
import {formatDate, formatQuantity} from '../../ui/format.js'
import RowActionButton from '../../ui/RowActionButton.jsx'
import ServerDataTable from '../../ui/ServerDataTable.jsx'
import {DATE_FORMAT, parseTypedDate} from '../../ui/typedDates.js'
import {dayOf, idOf, numberOf} from '../../ui/urlParams.js'
import {useConfigurationNames} from '../infrastructure/useConfigurationNames.js'
import PackageFilter from './PackageFilter.jsx'
import {reportPath} from './productionRoutes.js'
import {countText, reportStatusColor} from './productionTexts.js'
import ReportEditorModal from './ReportEditorModal.jsx'
import {REPORTS_PAGE_SIZE, useReportList, useTeams} from './useProduction.js'

const SEARCH_DELAY_MS = 300

/**
 * produccion/partes: los partes diarios (el port de DailyReportsView), paginados, filtrados y ordenados en
 * el servidor, el más reciente primero. Una fila se abre con doble clic o con su botón. «Nuevo parte» pide
 * production-write; que el equipo sea de quien escribe lo dice el servicio (403 SCP-403).
 *
 * El panel enlaza aquí con los filtros en la URL (?status=SUBMITTED&executionPackageId=8), que se aplican al entrar; lo que no se
 * conoce se ignora. Otra URL empieza de cero (key).
 */
export default function ReportsPage({title}) {
    const [params] = useSearchParams()
    return <ReportList key={params.toString()} title={title} initial={filtersFrom(params)}/>
}

function filtersFrom(params) {
    const status = params.get('status')
    return {
        packageId: numberOf(idOf(params.get('executionPackageId'))),
        status: REPORT_STATUS.isKnown(status) ? status : null,
        from: dayOf(params.get('from')),
        to: dayOf(params.get('to')),
    }
}

function ReportList({title, initial}) {
    const session = useSession()
    const canWrite = session.has(P.PRODUCTION_WRITE)
    const navigate = useNavigate()
    const names = useConfigurationNames()
    const teams = useTeams()

    const [search, setSearch] = useState('')
    const [debouncedSearch] = useDebouncedValue(search, SEARCH_DELAY_MS)
    const [teamId, setTeamId] = useState(null)
    const [packageId, setPackageId] = useState(initial.packageId)
    const [status, setStatus] = useState(initial.status)
    const [shift, setShift] = useState(null)
    const [from, setFrom] = useState(initial.from)
    const [to, setTo] = useState(initial.to)
    const [sort, setSort] = useState(null)
    const filters = {search: debouncedSearch.trim(), teamId, executionPackageId: packageId, status, shift, from, to}
    const listKey = JSON.stringify([filters, sort])
    const [paging, setPaging] = useState({key: listKey, page: 1})
    const page = paging.key === listKey ? paging.page : 1
    const list = useReportList({...filters, page, sort})
    const filtering = Object.values(filters).some((value) => value !== null && value !== '')
    const [creating, setCreating] = useState(false)

    const columns = [
        {key: 'code', label: 'Parte', sortField: 'code', render: (report) => report.code},
        {key: 'date', label: 'Fecha', sortField: 'reportDate', render: (report) => formatDate(report.reportDate)},
        {key: 'shift', label: 'Turno', sortField: 'shift', render: (report) => WORK_SHIFT.label(report.shift)},
        {key: 'team', label: 'Equipo', render: (report) => teamLabel({code: report.teamCode, name: report.teamName})},
        {key: 'package', label: 'Paquete', sortField: 'executionPackageId', render: (report) => names.packageName(report.executionPackageId)},
        {key: 'entries', label: 'Líneas', render: (report) => report.entries},
        {key: 'people', label: 'Personas', render: (report) => report.people},
        {key: 'hours', label: 'Horas', render: (report) => formatQuantity(report.personHours)},
        {key: 'status', label: 'Estado', sortField: 'status', render: (report) => (
            <Badge variant="light" color={reportStatusColor(report.status)}>{REPORT_STATUS.label(report.status)}</Badge>
        )},
    ]

    return (
        <Stack>
            <Title order={2}>{title}</Title>
            <Group align="flex-end" gap="sm">
                <TextInput label="Buscar" placeholder="Código" w={160} value={search} onChange={(event) => setSearch(event.currentTarget.value)}
                           rightSection={search ? <CloseButton size="sm" aria-label="Borrar la búsqueda" onClick={() => setSearch('')}/> : null}/>
                <Select label="Equipo" placeholder="Todos" w={240} clearable searchable value={teamId} onChange={setTeamId}
                        data={(teams.data ?? []).map((team) => ({value: team.id, label: teamLabel(team)}))}/>
                <PackageFilter names={names} value={packageId} onChange={setPackageId} placeholder="Todos" clearable/>
                <Select label="Estado" placeholder="Todos" w={150} clearable value={status} onChange={setStatus} data={REPORT_STATUS.selectable()}/>
                <Select label="Turno" placeholder="Todos" w={120} clearable value={shift} onChange={setShift} data={WORK_SHIFT.selectable()}/>
                <DateInput label="Desde" w={140} clearable valueFormat={DATE_FORMAT} dateParser={parseTypedDate} value={from} onChange={setFrom}/>
                <DateInput label="Hasta" w={140} clearable valueFormat={DATE_FORMAT} dateParser={parseTypedDate} value={to} onChange={setTo}/>
            </Group>
            <Group justify="space-between" align="flex-end">
                <Text size="sm" c="dimmed" aria-live="polite">{list.data ? countText(list.data.totalElements, 'parte', 'partes') : ''}</Text>
                {canWrite && <Button leftSection={<IconPlus size={16}/>} onClick={() => setCreating(true)}>Nuevo parte</Button>}
            </Group>
            <ServerDataTable ariaLabel={title} columns={columns} rows={list.data?.content ?? []} loading={list.isPending}
                             emptyText={list.isError ? 'No se ha podido leer la lista.' : (filtering ? 'Ningún parte coincide con los filtros.'
                                 : 'No hay partes diarios.')}
                             sort={sort} onSortChange={setSort} page={page} pageSize={REPORTS_PAGE_SIZE}
                             totalElements={list.data?.totalElements ?? 0} onPageChange={(next) => setPaging({key: listKey, page: next})}
                             rowActions={(report) => (
                                 <RowActionButton label={`Abrir ${report.code}`} tooltip="Abrir" icon={IconArrowRight}
                                                  onClick={() => navigate(reportPath(report.id))}/>
                             )}
                             onRowDoubleClick={(report) => navigate(reportPath(report.id))} minWidth={1100}/>
            {creating && (
                <ReportEditorModal names={names} onClose={() => setCreating(false)} onSaved={(saved) => saved?.id && navigate(reportPath(saved.id))}/>
            )}
        </Stack>
    )
}
