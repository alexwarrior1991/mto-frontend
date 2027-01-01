import {Select} from '@mantine/core'
import {useState} from 'react'
import {Link, useNavigate} from 'react-router'
import {ACTIVITY_SITUATION, WORK_STAGE} from '../../../api/production/enums.js'
import {teamLabel} from '../../../api/production/values.js'
import {groupedText, percentText} from '../../../ui/dashboard/chartMath.js'
import {BarList, Card, ColumnChart, CurveChart, DonutChart, Legend} from '../../../ui/dashboard/charts.jsx'
import {monthText} from '../../../ui/dashboard/period.js'
import {formatDate} from '../../../ui/format.js'
import {packageText, trackText} from '../../infrastructure/placeNames.js'
import {performancePath, reportsPath, TARGETS_PATH, trackMapPath} from '../productionRoutes.js'
import {countText, quantityText} from '../productionTexts.js'
import {BEHIND_COLOR, DONE_COLOR, MARK_COLOR, PENDING_COLOR, PLANNED_COLOR, PLANNED_LINE_COLOR, REPORT_COLORS, situationColor} from './dashboardColors.js'
import {furthestBehind, monthlyActivity, spansYears} from './dashboardData.js'

const CURVE_SERIES = {actual: {label: 'Real', color: DONE_COLOR}, planned: {label: 'Previsto', color: PLANNED_LINE_COLOR}}
const CURVE_LEGEND = [{...CURVE_SERIES.actual, shape: 'line'}, {...CURVE_SERIES.planned, shape: 'dashed'}]
const PROGRESS_LEGEND = [{label: 'Hecho', color: DONE_COLOR}, {label: 'Pendiente', color: PENDING_COLOR}, {label: 'Previsto', color: MARK_COLOR, shape: 'tick'}]
const BEHIND_LEGEND = [{label: 'Hecho', color: DONE_COLOR}, {label: 'Retraso', color: BEHIND_COLOR}]
/** Las actividades que caben en «Actividades más atrasadas»: las primeras, que son las peores. */
const WORST_ACTIVITIES = 8

/** Las gráficas del panel, cada una en su tarjeta. */
export default function DashboardCards({data, query, onSelect}) {
    const planned = data.progress.plannedRatio !== null
    return (
        <div className="mto-ov-grid">
            <Card className="mto-ov-wide" title="Avance acumulado: real y previsto"
                  hint={<>Lo previsto sale de <Link to={TARGETS_PATH}>Planificación</Link></>}>
                <Legend entries={CURVE_LEGEND}/>
                <CurveChart label="Avance acumulado" points={data.curve} asOf={data.asOf} series={CURVE_SERIES}/>
            </Card>
            <Card className="mto-ov-narrow" title="Avance por fase" hint={planned ? `La marca es lo que debería llevar a ${formatDate(data.asOf)}` : null}>
                <Legend entries={PROGRESS_LEGEND}/>
                <BarList scaled label="Avance por fase" labelWidth="6.5rem"
                         rows={data.byStage.map((row) => progressRow(row.stage, WORK_STAGE.label(row.stage), row.progress))}/>
            </Card>
            <PlacesCard data={data} onSelect={onSelect}/>
            <Card className="mto-ov-narrow" title="Actividades por situación">
                <DonutChart label="Actividades por situación" center={String(data.activities.length)} caption={data.activities.length === 1 ? 'actividad' : 'actividades'}
                            slices={data.situations.filter((row) => row.situation !== 'UNPLANNED' || row.activities > 0).map((row) => ({
                                label: ACTIVITY_SITUATION.label(row.situation), value: row.activities, color: situationColor(row.situation)}))}/>
            </Card>
            <MonthsCard activities={data.activities}/>
            <ReportsCard reports={data.reports} query={query}/>
            <Card className="mto-ov-half" title="Actividades más atrasadas" hint="Lo hecho y lo que le falta para lo previsto">
                <Legend entries={BEHIND_LEGEND}/>
                <BarList scaled label="Actividades más atrasadas" labelWidth="13rem" valueWidth="7.5rem" empty="Ninguna va por detrás de lo previsto"
                         rows={furthestBehind(data.activities).slice(0, WORST_ACTIVITIES).map(behindRow)}/>
            </Card>
            <TeamsCard data={data}/>
        </div>
    )
}

/** Por paquete mirando toda la obra, y por vía mirando un paquete o una vía. Un paquete lleva a sus vías, y una vía, a su mapa. */
function PlacesCard({data, onSelect}) {
    const navigate = useNavigate()
    const byPackage = data.executionPackageId === null && data.trackId === null
    const title = byPackage ? 'Avance por paquete' : 'Avance por vía'
    const rows = byPackage
        ? data.byPackage.map((row) => ({...progressRow(row.executionPackageId, packageText(row.executionPackageId, row.executionPackageName), row.progress),
            place: row, fixed: row.executionPackageId === null}))
        : data.byTrack.map((row) => ({...progressRow(row.trackId, trackText(row.trackId, row.trackName), row.progress), place: row, fixed: row.trackId === null}))
    const open = ({place}) => (byPackage ? onSelect({packageId: String(place.executionPackageId), trackId: null})
        : void navigate(trackMapPath(place.trackId, place.executionPackageId)))
    return (
        <Card className="mto-ov-wide" title={title} hint={byPackage ? 'Pulsa un paquete para ver sus vías' : 'Pulsa una vía para verla en el mapa de la obra'}>
            <Legend entries={PROGRESS_LEGEND}/>
            <BarList scaled label={title} labelWidth="11rem" rows={rows} onPick={open} pickLabel={byPackage ? 'Ver las vías de' : 'Ver en el mapa'}/>
        </Card>
    )
}

/** Lo hecho cada mes de una actividad: cada una va en su unidad, así que no se suman. */
function MonthsCard({activities}) {
    const [chosen, setChosen] = useState(null)
    const activity = activities.find((one) => one.code === chosen) ?? monthlyActivity(activities)
    const {months, unit} = activity
    const planned = months.some((month) => month.planned !== null)
    const series = [...(planned ? [{label: 'Previsto', color: PLANNED_COLOR}] : []), {label: 'Hecho', color: DONE_COLOR}]
    const withYear = spansYears(months)
    return (
        <Card className="mto-ov-wide" title="Hecho cada mes" hint={unit === 'METRE' ? 'En metros' : 'En unidades'} actions={(
            <Select aria-label="Actividad" w={270} allowDeselect={false} searchable nothingFoundMessage="Nada coincide" value={activity.code} onChange={setChosen}
                    data={activities.map((one) => ({value: one.code, label: one.name}))}/>
        )}>
            <Legend entries={series}/>
            {months.length === 0 ? <p className="mto-ov-hint">El periodo no ha empezado</p> : (
                <ColumnChart label={`${activity.name} por mes`} series={series} columns={months.map((month) => ({
                    label: monthText(month.month, withYear), values: [...(planned ? [month.planned ?? 0] : []), month.done].map((value) => Math.round(Number(value)))}))}/>
            )}
            {Number(activity.undated) > 0 && (
                <p className="mto-ov-hint">{quantityText(activity.undated, unit)} se marcaron a mano, sin decir qué día: cuentan en el avance y no salen aquí.</p>
            )}
        </Card>
    )
}

/** La lista de partes no sabe de vías: mirando una, los estados no se enlazan. */
function ReportsCard({reports, query}) {
    const linked = query.trackId === null
    return (
        <Card className="mto-ov-narrow" title="Partes del periodo" hint={linked ? 'Pulsa un estado para ver sus partes' : null}>
            <DonutChart label="Partes del periodo" center={groupedText(reports.total)} caption={reports.total === 1 ? 'parte' : 'partes'}
                        linkOf={linked ? (slice) => reportsPath({...query, status: slice.status}) : null} slices={[
                            {status: 'APPROVED', label: 'Aprobados', value: reports.approved, color: REPORT_COLORS.APPROVED},
                            {status: 'SUBMITTED', label: 'Por aprobar', value: reports.submitted, color: REPORT_COLORS.SUBMITTED},
                            {status: 'DRAFT', label: 'En borrador', value: reports.draft, color: REPORT_COLORS.DRAFT},
                        ]}/>
        </Card>
    )
}

/** Los rendimientos se piden con los días del panel, también los de toda la obra: así salen ya consultados. */
function TeamsCard({data}) {
    const navigate = useNavigate()
    return (
        <Card className="mto-ov-half" title="Equipos" hint="Horas de persona y partes. Pulsa uno para ver los rendimientos">
            <BarList label="Equipos" labelWidth="13rem" valueWidth="9rem" empty="Ningún parte enviado en el periodo" pickLabel="Ver los rendimientos de"
                     onPick={() => void navigate(performancePath(data))} rows={data.teams.map((team) => ({
                         key: team.teamId, label: teamLabel(team), value: `${groupedText(team.personHours)} h · ${countText(team.reports, 'parte', 'partes')}`,
                         segments: [{label: 'Horas', value: Number(team.personHours), color: DONE_COLOR}]}))}/>
        </Card>
    )
}

/** Una barra de 0 a 100 %: lo hecho y, con algo previsto, su marca. */
function progressRow(key, label, {ratio, plannedRatio}) {
    return {
        key: String(key), label, value: percentText(ratio), mark: plannedRatio, segments: [{label: 'Hecho', value: ratio ?? 0, color: DONE_COLOR}],
        detail: plannedRatio === null ? undefined : `${label}: ${percentText(ratio)} hecho, ${percentText(plannedRatio)} previsto`,
    }
}

function behindRow({code, name, progress: {ratio, plannedRatio, gap}}) {
    return {
        key: code, label: name, value: `${percentText(ratio)} de ${percentText(plannedRatio)}`, detail: `${name}: ${percentText(ratio)} hecho, ${percentText(plannedRatio)} previsto`,
        segments: [{label: 'Hecho', value: ratio, color: DONE_COLOR}, {label: 'Retraso', value: -Number(gap), color: BEHIND_COLOR}],
    }
}
