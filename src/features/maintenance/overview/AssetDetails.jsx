import {Link} from 'react-router'
import {ASSET_TYPE, CHECK_STATE, DEFECT_SEVERITY, DEFECT_STATUS} from '../../../api/maintenance/enums.js'
import {formatKp} from '../../../api/production/values.js'
import {formatDate} from '../../../ui/format.js'
import {defectPath, orderPath} from '../maintenanceRoutes.js'
import {countText} from '../maintenanceTexts.js'
import {severityColor} from './overviewColors.js'

/** Lo que se sabe de lo pulsado en el mapa: cómo va, cuándo se revisó y cuándo toca, y sus defectos, cada uno con su enlace. */
export default function AssetDetails({asset}) {
    const facts = [
        ['Estado', asset.state ? CHECK_STATE.label(asset.state) : null],
        ['KP', formatKp(asset.kp)],
        ['Ménsulas', asset.cantilevers],
        ['Última revisión', formatDate(asset.lastCheckedOn) || (asset.state ? 'Nunca' : null)],
        ['Próxima', formatDate(asset.dueOn)],
    ].filter(([, value]) => value !== null && value !== undefined && value !== '')
    return (
        <section className="mto-ov-details" aria-label={`${ASSET_TYPE.label(asset.type)} ${asset.name}`}>
            <div>
                <h4>{ASSET_TYPE.label(asset.type)} {asset.name}</h4>
                <dl>{facts.map(([label, value]) => [<dt key={`${label}-label`}>{label}</dt>, <dd key={label}>{value}</dd>])}</dl>
            </div>
            {asset.defects.length === 0
                ? <p className="mto-ov-hint">Sin defectos en el periodo.</p>
                : <ul className="mto-ov-defects">{asset.defects.map((defect) => <Defect key={defect.id} defect={defect}/>)}</ul>}
        </section>
    )
}

export function SeverityBadge({severity, open}) {
    const color = severityColor(severity)
    return <span className="mto-ov-badge" style={{borderColor: color, color: '#263238', background: open ? `${color}26` : '#fff'}}>{DEFECT_SEVERITY.label(severity)}</span>
}

function Defect({defect}) {
    return (
        <li className="mto-ov-defect">
            <div className="mto-ov-defect-head">
                <b>{defect.code}</b>
                <SeverityBadge severity={defect.severity} open={defect.open}/>
                <span>{DEFECT_STATUS.label(defect.status)}</span>
            </div>
            <p>{defect.description}</p>
            <p>{defect.open ? `Abierto el ${formatDate(day(defect.detectedAt))}, hace ${countText(defect.days, 'día', 'días')}`
                : `Resuelto el ${formatDate(day(defect.resolvedAt))}, en ${countText(defect.days, 'día', 'días')}`}
            {defect.repairPlannedDate && defect.open ? ` · reparar el ${formatDate(defect.repairPlannedDate)}` : ''}</p>
            <div className="mto-ov-defect-head">
                <Link to={defectPath(defect.id)} aria-label={`Abrir el defecto ${defect.code}`}>Abrir defecto</Link>
                {defect.orderId && <Link to={orderPath(defect.orderId)}>Orden {defect.orderCode}</Link>}
            </div>
        </li>
    )
}

/** El día de un instante en la zona del navegador, como los demás de la aplicación. */
function day(instant) {
    const date = new Date(instant)
    return Number.isNaN(date.getTime()) ? null
        : [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')
}
