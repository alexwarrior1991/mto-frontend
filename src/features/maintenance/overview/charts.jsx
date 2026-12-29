import {Tooltip} from '@mantine/core'
import {FONT_FAMILY} from '../../../ui/brand.js'
import {barSegments, countAxis, donutArcs, percentText, totalOf} from './overviewCharts.js'

/**
 * Las gráficas del panel. Cada cifra que importa va escrita al lado de su marca, y el detalle, al pasar por encima. El estilo
 * está en overview.css, que el backoffice lleva igual.
 */

/** Una tarjeta con su título: una región con nombre. */
export function Card({title, hint = null, className = '', actions = null, children}) {
    return (
        <section className={`mto-ov-card ${className}`.trim()} aria-label={title}>
            <div className="mto-ov-heading">
                <div>
                    <h3 className="mto-ov-title">{title}</h3>
                    {hint && <p className="mto-ov-hint">{hint}</p>}
                </div>
                {actions}
            </div>
            {children}
        </section>
    )
}

/** Una cifra suelta: su nombre, su valor con su unidad y lo que la explica; con `ratio`, una barra debajo. */
export function Tile({label, value, unit = null, note = null, ratio = null, alert = false}) {
    return (
        <div className="mto-ov-card mto-ov-tile" role="group" aria-label={label}>
            <span className="mto-ov-tile-label">{label}</span>
            <span className="mto-ov-tile-value" data-alert={alert || undefined}>{value}{unit && <span className="mto-ov-unit"> {unit}</span>}</span>
            {note && <span className="mto-ov-tile-note">{note}</span>}
            {ratio !== null && <div className="mto-ov-meter" aria-hidden="true"><div style={{width: `${Math.round(Number(ratio) * 100)}%`}}/></div>}
        </div>
    )
}

export function Legend({entries, label = 'Leyenda'}) {
    return (
        <ul className="mto-ov-legend" aria-label={label}>
            {entries.map((entry) => (
                <li key={entry.label}>
                    <Swatch {...entry}/>
                    {entry.label}
                </li>
            ))}
        </ul>
    )
}

/** La muestra de un color: cuadrada, o redonda para una marca; hueca, para lo resuelto. */
export function Swatch({color, round = false, hollow = false}) {
    return <span className="mto-ov-swatch" aria-hidden="true" data-round={round || undefined}
                 style={hollow ? {border: `2px solid ${color}`, background: '#fff'} : {background: color}}/>
}

/** Un anillo con el total dentro y, al lado, cada parte con su cifra y su porcentaje. */
export function DonutChart({slices, center, caption, label}) {
    const total = totalOf(slices)
    return (
        <div className="mto-ov-donut">
            <svg viewBox="0 0 120 120" role="img" aria-label={`${label}: ${center} ${caption}`}>
                <circle cx="60" cy="60" r="46" fill="none" stroke="#edf2ef" strokeWidth="17"/>
                {donutArcs(slices).map((arc) => (
                    <Tooltip key={arc.label} label={`${arc.label}: ${arc.value} (${percentText(arc.value / total)})`}>
                        <circle data-slice={arc.label} cx="60" cy="60" r="46" fill="none" stroke={arc.color} strokeWidth="17" pathLength="360"
                                strokeDasharray={`${arc.sweep} ${360 - arc.sweep}`} strokeDashoffset={-arc.start} transform="rotate(-90 60 60)"/>
                    </Tooltip>
                ))}
                <text x="60" y="63" textAnchor="middle" fontFamily={FONT_FAMILY} fontSize="20" fontWeight="700" fill="#0a5531">{center}</text>
                <text x="60" y="76" textAnchor="middle" fontFamily={FONT_FAMILY} fontSize="8.5" fill="#5f6f67">{caption}</text>
            </svg>
            <ul className="mto-ov-donut-list" aria-label={label}>
                {slices.map((slice) => (
                    <li key={slice.label}>
                        <Swatch color={slice.color}/>
                        <span>{slice.label}</span>
                        <span className="mto-ov-strong">{slice.value}</span>
                        <span>{total === 0 ? '—' : percentText(slice.value / total)}</span>
                    </li>
                ))}
            </ul>
        </div>
    )
}

/**
 * Barras horizontales, de uno o varios trozos: todas a la misma escala, la de la más larga. Con `onPick`, cada fila es un
 * botón que lleva a su detalle.
 *
 * @param {Array<{key, label: string, value: string, segments: Array<{label: string, value: number, color: string}>}>} rows
 */
export function BarList({rows, label, labelWidth = '8rem', onPick = null, pickLabel = null, empty = 'Nada'}) {
    if (rows.length === 0) {
        return <p className="mto-ov-hint">{empty}</p>
    }
    const max = Math.max(...rows.map((row) => totalOf(row.segments)))
    return (
        <ul className="mto-ov-bars" aria-label={label} style={{'--mto-ov-label': labelWidth}}>
            {rows.map((row) => (
                <li key={row.key}>
                    <BarRow row={row} max={max} onPick={onPick} pickLabel={pickLabel}/>
                </li>
            ))}
        </ul>
    )
}

function BarRow({row, max, onPick, pickLabel}) {
    const content = (
        <>
            <span className="mto-ov-bar-label" title={row.label}>{row.label}</span>
            <span className="mto-ov-bar-track">
                {barSegments(row.segments, max).map((segment) => (
                    <Tooltip key={segment.label} label={`${row.label} · ${segment.label}: ${segment.value}`}>
                        <span className="mto-ov-bar-piece" data-piece={segment.label} style={{width: `${segment.percent}%`, background: segment.color}}/>
                    </Tooltip>
                ))}
            </span>
            <span className="mto-ov-bar-value">{row.value}</span>
        </>
    )
    return onPick
        ? <button type="button" className="mto-ov-bar" aria-label={`${pickLabel} ${row.label}: ${row.value}`} onClick={() => onPick(row)}>{content}</button>
        : <div className="mto-ov-bar">{content}</div>
}

/** Columnas agrupadas, una pareja por mes, con su eje; en una pantalla estrecha se desplazan. */
export function ColumnChart({columns, series, label}) {
    const {top, ticks} = countAxis(columns.flatMap((column) => column.values))
    return (
        <div className="mto-ov-scroll">
            <div className="mto-ov-columns" role="img" style={{'--mto-ov-min': `${columns.length * 2.6}rem`}}
                 aria-label={`${label}. ${columns.map((column) => `${column.label}: ${series.map((one, index) => `${column.values[index]} ${one.label.toLowerCase()}`).join(', ')}`).join('; ')}`}>
                <div className="mto-ov-axis">
                    {ticks.map((tick) => <span key={tick} style={{bottom: `${(tick / top) * 100}%`}}>{tick}</span>)}
                </div>
                <div className="mto-ov-plot">
                    {ticks.slice(1).map((tick) => <div key={tick} className="mto-ov-gridline" style={{bottom: `${(tick / top) * 100}%`}}/>)}
                    {columns.map((column) => (
                        <div key={column.label} className="mto-ov-column">
                            {series.map((one, index) => (
                                <Tooltip key={one.label} label={`${column.title ?? column.label} · ${one.label}: ${column.values[index]}`}>
                                    <div className="mto-ov-column-bar" data-column={`${column.label} ${one.label}`}
                                         style={{height: `${(column.values[index] / top) * 100}%`, background: one.color}}>
                                        {column.values[index] > 0 && <span>{column.values[index]}</span>}
                                    </div>
                                </Tooltip>
                            ))}
                        </div>
                    ))}
                </div>
                <div className="mto-ov-months">{columns.map((column) => <span key={column.label}>{column.label}</span>)}</div>
            </div>
        </div>
    )
}
