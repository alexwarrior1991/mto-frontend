import {Button, Center, Group, Loader, SegmentedControl, Stack, Text, Title} from '@mantine/core'
import {IconMap2, IconRefresh} from '@tabler/icons-react'
import {useMemo} from 'react'
import {Link, useNavigate, useSearchParams} from 'react-router'
import {ASSET_TYPE, CHECK_STATE, DEFECT_AGE, DEFECT_SEVERITY} from '../../../api/maintenance/enums.js'
import {downloadDashboard} from '../../../api/maintenance/overview.js'
import {errorMessage} from '../../../ui/errors/messages.js'
import {ReferenceSelect} from '../../infrastructure/ReferencePickers.jsx'
import {useConfigurationNames} from '../../infrastructure/useConfigurationNames.js'
import {countText} from '../maintenanceTexts.js'
import {defectPath} from '../maintenanceRoutes.js'
import {BarList, Card, ColumnChart, DonutChart, Legend, Tile} from './charts.jsx'
import './overview.css'
import {ageColor, DETECTED_COLOR, RESOLVED_COLOR, severityColor, STATE_COLORS} from './overviewColors.js'
import {Downloads, PeriodPicker} from './OverviewControls.jsx'
import {daysText, daysUnit, decimalText, percentText} from './overviewCharts.js'
import {namedDashboard} from './overviewNames.js'
import {dashboardParams, dashboardQuery, mapPath, readDashboardSelection} from './overviewSelection.js'
import {monthText, packageText, periodText, trackOfPackage, trackText} from './overviewTexts.js'
import {useDashboard} from './useOverview.js'

const STATES = ['CHECKED', 'IN_PROGRESS', 'PENDING']
const STATE_LEGEND = STATES.map((state) => ({label: CHECK_STATE.label(state), color: STATE_COLORS[state]}))
const SEVERITIES = [['critical', 'CRITICAL'], ['high', 'HIGH'], ['medium', 'MEDIUM'], ['low', 'LOW']]
const SEVERITY_LEGEND = SEVERITIES.map(([, severity]) => ({label: DEFECT_SEVERITY.label(severity), color: severityColor(severity)}))
const MONTH_SERIES = [{label: 'Detectados', color: DETECTED_COLOR}, {label: 'Resueltos', color: RESOLVED_COLOR}]
const SOLVING_LEGEND = [{label: 'Resueltos', color: RESOLVED_COLOR}, {label: 'Abiertos', color: DETECTED_COLOR}]
/** Las vías que caben en «Vías con más defectos abiertos»: las primeras, que son las peores. */
const WORST_TRACKS = 10

/**
 * mantenimiento/panel: cómo va el mantenimiento de un periodo (el port de MaintenanceDashboardView), de toda la obra, de un
 * paquete o de una vía. Todas las cifras son de GET /reports/dashboard; aquí no se suma nada. Lo que se mira viaja en la URL,
 * y cada gráfica lleva a lo suyo: un paquete, a sus vías; una vía, a su mapa.
 */
export default function MaintenanceDashboardPage({title}) {
    const [params, setParams] = useSearchParams()
    const names = useConfigurationNames({tracks: true})
    const selection = readDashboardSelection(params)
    const query = dashboardQuery(selection)
    const dashboard = useDashboard(query)
    const data = useMemo(() => dashboard.data && namedDashboard(dashboard.data, names), [dashboard.data, names])
    const select = (change) => setParams(dashboardParams({...selection, ...change}), {flushSync: true})

    return (
        <Stack gap="md">
            <Group justify="space-between" align="flex-end">
                <div>
                    <Title order={2}>{title}</Title>
                    {data && <Text size="sm" c="dimmed">Lo revisado y los defectos {periodText(data.from, data.to)}</Text>}
                </div>
                <Group gap="xs">
                    <Downloads what="el panel" disabled={!data} download={(format) => downloadDashboard(query, format)}/>
                    <Button variant="default" leftSection={<IconRefresh size={16}/>} loading={dashboard.isFetching}
                            onClick={() => void dashboard.refetch()}>Actualizar</Button>
                </Group>
            </Group>
            <DashboardScope names={names} selection={selection} onSelect={select}/>
            {dashboard.isPending && <Center py="xl"><Loader aria-label="Leyendo el panel"/></Center>}
            {dashboard.isError && !data && <Text role="alert">No se ha podido leer el panel: {errorMessage(dashboard.error)}</Text>}
            {data && <Dashboard data={data} selection={selection} onSelect={select}/>}
        </Stack>
    )
}

/** De qué se mira el panel: todo, un paquete o una vía. Pasar a uno elige el primero, y desde ahí se cambia. */
function DashboardScope({names, selection, onSelect}) {
    const {packageId, trackId} = selection
    const scope = trackId !== null ? 'track' : packageId !== null ? 'package' : 'all'
    const tracks = packageId === null ? names.trackOptions : names.trackOptionsIn(Number(packageId))
    const choose = (next) => {
        const chosen = next === 'all' ? null : packageId ?? names.packageOptions[0]?.value ?? null
        const ofChosen = chosen === null ? [] : names.trackOptionsIn(Number(chosen))
        onSelect({packageId: chosen, trackId: next === 'track' ? trackId ?? ofChosen[0]?.value ?? null : null})
    }
    return (
        <Group align="flex-end" gap="sm">
            <SegmentedControl aria-label="Ámbito" value={scope} onChange={choose}
                              data={[{value: 'all', label: 'Global'}, {value: 'package', label: 'Por paquete'}, {value: 'track', label: 'Por vía'}]}/>
            {scope !== 'all' && (
                <ReferenceSelect label="Paquete" placeholder="Todos" w={220} options={names.packageOptions} value={packageId}
                                 onChange={(next) => onSelect({packageId: next, trackId: scope === 'track' && next !== null
                                     ? names.trackOptionsIn(Number(next))[0]?.value ?? null : null})}/>
            )}
            {scope === 'track' && (
                <ReferenceSelect label="Vía" placeholder="Todas las del paquete" w={240} options={tracks} value={trackId}
                                 onChange={(next) => onSelect({trackId: next})}/>
            )}
            <PeriodPicker value={selection} onChange={onSelect}/>
        </Group>
    )
}

function Dashboard({data, selection, onSelect}) {
    const navigate = useNavigate()
    const {progress, defects} = data
    const byPackage = selection.packageId === null && selection.trackId === null
    const period = {period: selection.period, from: selection.from, to: selection.to}
    const toMap = (row) => void navigate(mapPath({packageId: idOf(row.packageId), trackId: idOf(row.trackId), ...period}))
    const months = data.byMonth
    const manyYears = months.length > 0 && months[0].month.slice(0, 4) !== months.at(-1).month.slice(0, 4)
    const worst = data.openTracks.slice(0, WORST_TRACKS)
    return (
        <>
            <div className="mto-ov-tiles">
                <Tile label="Avance" value={percentText(progress.ratio)} ratio={progress.ratio ?? 0} note={`${progress.checked} de ${countText(progress.total, 'activo', 'activos')}`}/>
                <Tile label="Km revisados" value={decimalText(progress.coveredKm)} unit="km" note={`de ${decimalText(progress.totalKm)} km`}/>
                <Tile label="Defectos abiertos" value={defects.open} note={`${defects.openAtStart} al empezar · ${defects.beingRepaired} en reparación`}/>
                <CriticalTile data={data}/>
                <Tile label="Defectos resueltos" value={percentText(defects.resolvedRatio)} ratio={defects.resolvedRatio ?? 0}
                      note={`${defects.resolved} de ${defects.resolved + defects.open} en el periodo`}/>
                <Tile label="Tiempo en resolver" value={decimalText(defects.averageResolutionDays)} unit={daysUnit(defects.averageResolutionDays)}
                      note={`Críticos: ${daysText(defects.averageCriticalResolutionDays)}`}/>
            </div>
            <div className="mto-ov-grid">
                <Card className="mto-ov-wide" title={byPackage ? 'Avance por paquete' : 'Avance por vía'}
                      hint={byPackage ? 'Pulsa un paquete para ver sus vías' : 'Pulsa una vía para verla en el mapa'}>
                    <Legend entries={STATE_LEGEND}/>
                    <BarList label={byPackage ? 'Avance por paquete' : 'Avance por vía'} pickLabel={byPackage ? 'Ver las vías de' : 'Ver en el mapa'}
                             rows={(byPackage ? data.byPackage : data.byTrack).map((group) => ({
                                 key: `${group.executionPackageId}/${group.trackId}`, packageId: group.executionPackageId, trackId: group.trackId,
                                 label: byPackage ? packageText(group.executionPackageId, group.executionPackageName) : trackText(group.trackId, group.trackName),
                                 value: percentText(group.progress.ratio), segments: stateSegments(group.progress),
                             }))} empty="No hay nada que revisar aquí"
                             onPick={(row) => (byPackage && row.packageId !== null ? onSelect({packageId: idOf(row.packageId), trackId: null}) : toMap(row))}/>
                </Card>
                <Card className="mto-ov-narrow" title="Avance por tipo de activo">
                    <DonutChart label="Activos por estado" center={percentText(progress.ratio)} caption="revisado"
                                slices={STATES.map((state) => ({label: CHECK_STATE.label(state), value: progress[FIGURE_OF[state]], color: STATE_COLORS[state]}))}/>
                    <BarList label="Avance por tipo de activo" labelWidth="10rem" rows={data.byType.map((row) => ({
                        key: row.assetType, label: ASSET_TYPE.label(row.assetType), value: percentText(row.progress.ratio), segments: stateSegments(row.progress)}))}/>
                </Card>
                <Card className="mto-ov-wide" title="Defectos detectados y resueltos por mes">
                    <Legend entries={MONTH_SERIES}/>
                    <ColumnChart label="Defectos por mes" series={MONTH_SERIES} columns={months.map((month) => ({
                        label: monthText(month.month, manyYears), values: [month.detected, month.resolved]}))}/>
                </Card>
                <Card className="mto-ov-narrow" title="Defectos abiertos por gravedad">
                    <DonutChart label="Defectos abiertos por gravedad" center={String(defects.open)} caption={defects.open === 1 ? 'abierto' : 'abiertos'}
                                slices={data.bySeverity.map((row) => ({label: DEFECT_SEVERITY.label(row.severity), value: row.open, color: severityColor(row.severity)}))}/>
                </Card>
                <Card className="mto-ov-third" title="Vías con más defectos abiertos" hint="Pulsa una para verla en el mapa"
                      actions={<Button component={Link} to={mapPath({packageId: selection.packageId, trackId: selection.trackId, ...period, defects: 'OPEN'})}
                                       size="compact-sm" variant="light" leftSection={<IconMap2 size={14}/>}>Mapa</Button>}>
                    <Legend entries={SEVERITY_LEGEND}/>
                    <BarList label="Vías con más defectos abiertos" labelWidth="9rem" pickLabel="Ver en el mapa" onPick={toMap} empty="No queda ningún defecto abierto"
                             rows={worst.map((track) => ({
                                 key: `${track.executionPackageId}/${track.trackId}`, packageId: track.executionPackageId, trackId: track.trackId,
                                 label: trackOfPackage(track), value: String(track.open),
                                 segments: SEVERITIES.map(([field, severity]) => ({label: DEFECT_SEVERITY.label(severity), value: track[field], color: severityColor(severity)})),
                             }))}/>
                </Card>
                <Card className="mto-ov-third" title="Abiertos y resueltos por gravedad">
                    <Legend entries={SOLVING_LEGEND}/>
                    <BarList label="Abiertos y resueltos por gravedad" labelWidth="4.5rem" rows={data.bySeverity.map((row) => ({
                        key: row.severity, label: DEFECT_SEVERITY.label(row.severity), value: `${row.resolved}/${row.resolved + row.open}`,
                        segments: [{...SOLVING_LEGEND[0], value: row.resolved}, {...SOLVING_LEGEND[1], value: row.open}]}))}/>
                </Card>
                <Card className="mto-ov-third" title="Antigüedad de los abiertos">
                    <BarList label="Antigüedad de los abiertos" rows={data.byAge.map((row) => ({key: row.age, label: DEFECT_AGE.label(row.age), value: String(row.open),
                        segments: [{label: 'Abiertos', value: row.open, color: ageColor(row.age)}]}))}/>
                </Card>
            </div>
        </>
    )
}

/** Los críticos abiertos, con el que más tiempo lleva, que es un enlace. */
function CriticalTile({data}) {
    const critical = data.bySeverity.find((row) => row.severity === 'CRITICAL')?.open ?? 0
    const oldest = data.defects.oldestCritical
    return <Tile label="Críticos abiertos" value={critical} alert={critical > 0} note={oldest
        ? <>El más antiguo, <Link to={defectPath(oldest.id)}>{oldest.code}</Link>: {countText(oldest.days, 'día', 'días')}</> : 'Ninguno'}/>
}

/** Cómo se llama en las cifras del servicio cada estado. */
const FIGURE_OF = Object.freeze({CHECKED: 'checked', IN_PROGRESS: 'inProgress', PENDING: 'pending'})

const stateSegments = (figures) => STATES.map((state) => ({label: CHECK_STATE.label(state), value: figures[FIGURE_OF[state]], color: STATE_COLORS[state]}))

const idOf = (id) => (id === null || id === undefined ? null : String(id))
