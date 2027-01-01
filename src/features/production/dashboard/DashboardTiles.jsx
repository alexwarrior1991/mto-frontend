import {Link} from 'react-router'
import {PROGRESS_STATUS} from '../../../api/production/enums.js'
import {groupedText, percentText, pointsText} from '../../../ui/dashboard/chartMath.js'
import {Tile} from '../../../ui/dashboard/charts.jsx'
import {monthOfDay} from '../../../ui/dashboard/period.js'
import {reportsPath, TARGETS_PATH} from '../productionRoutes.js'
import {countText} from '../productionTexts.js'

/** Las seis cifras del panel. */
export default function DashboardTiles({data, query}) {
    const {progress, pace, reports, teams} = data
    return (
        <div className="mto-ov-tiles">
            <Tile label="Avance" value={percentText(progress.ratio)} ratio={progress.ratio ?? 0}
                  note={progress.plannedRatio === null ? 'Sin nada previsto' : `Previsto: ${percentText(progress.plannedRatio)}`}/>
            <Tile label="Frente a lo previsto" value={pointsText(progress.gap)} unit={progress.gap === null ? null : 'puntos'} alert={progress.status === 'BEHIND'}
                  note={progress.gap === null ? <Link to={TARGETS_PATH}>Poner fechas en Planificación</Link> : PROGRESS_STATUS.label(progress.status)}/>
            <Tile label="Ritmo" value={pointsText(pace?.ratioPerMonth, 1)} unit={pace ? 'puntos' : null}
                  note={pace ? `al mes, últimos ${countText(pace.days, 'día', 'días')}` : 'Sin partes todavía'}/>
            <Tile label="Fin previsto" value={monthOfDay(data.plannedEnd)} note={paceEnd(data)}/>
            <Tile label="Partes por aprobar" value={reports.submitted} note={<PendingReports reports={reports} query={query}/>}/>
            <Tile label="Horas trabajadas" value={groupedText(reports.personHours)} unit="h" note={countText(teams.length, 'equipo', 'equipos')}/>
        </div>
    )
}

/** Cuándo acabaría a este ritmo: una regla de tres del servicio, que no siempre tiene respuesta. */
function paceEnd({progress, pace}) {
    if (Number(progress.ratio) >= 1) {
        return 'Terminada'
    }
    return pace?.expectedEnd ? `A este ritmo, ${monthOfDay(pace.expectedEnd)}` : 'A este ritmo, sin fecha'
}

/** La lista de partes no sabe de vías: mirando una, no se enlaza. */
function PendingReports({reports, query}) {
    const total = `de ${groupedText(reports.total)}`
    return reports.submitted === 0 || query.trackId !== null ? total
        : <>{total} · <Link to={reportsPath({...query, status: 'SUBMITTED'})}>Verlos</Link></>
}
