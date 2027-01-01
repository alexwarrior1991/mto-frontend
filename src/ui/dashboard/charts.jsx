import {Tooltip} from '@mantine/core'
import {Link} from 'react-router'
import {FONT_FAMILY} from '../brand.js'
import {formatDate} from '../format.js'
import {barSegments, countAxis, CURVE, curveLayout, donutArcs, percentText, scaleSegments, totalOf} from './chartMath.js'
import './dashboard.css'

/**
 * Las gráficas de los paneles, en HTML, CSS y SVG, sin ninguna librería. Cada cifra que importa va escrita al lado de su marca, y
 * el detalle, al pasar por encima. El estilo está en dashboard.css, que el backoffice lleva igual.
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

/**
 * La muestra de un color: cuadrada, o redonda para una marca; hueca, para lo resuelto. De una curva, su línea, y de la marca de
 * una barra, la marca (`shape`).
 */
export function Swatch({color, round = false, hollow = false, shape = null}) {
    switch (shape) {
        case 'line': return <span className="mto-ov-swatch-line" aria-hidden="true" style={{color}}/>
        case 'dashed': return <span className="mto-ov-swatch-line" aria-hidden="true" data-dashed="true" style={{color}}/>
        case 'tick': return <span className="mto-ov-swatch-tick" aria-hidden="true" style={{background: color}}/>
        default: return <span className="mto-ov-swatch" aria-hidden="true" data-round={round || undefined}
                              style={hollow ? {border: `2px solid ${color}`, background: '#fff'} : {background: color}}/>
    }
}

/** Un anillo con el total dentro y, al lado, cada parte con su cifra y su porcentaje; con `linkOf`, su nombre lleva a lo suyo. */
export function DonutChart({slices, center, caption, label, linkOf = null}) {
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
                        <span>{linkOf ? <Link to={linkOf(slice)}>{slice.label}</Link> : slice.label}</span>
                        <span className="mto-ov-strong">{slice.value}</span>
                        <span>{total === 0 ? '—' : percentText(slice.value / total)}</span>
                    </li>
                ))}
            </ul>
        </div>
    )
}

/**
 * Barras horizontales, de uno o varios trozos. Todas a la misma escala: la de la más larga o, con `scaled`, de 0 a 100 %, con cada
 * trozo en tanto por uno y su marca (`mark`). Con `onPick`, cada fila es un botón que lleva a su detalle, salvo la que dice que
 * no (`fixed`).
 *
 * @param {Array<{key, label: string, value: string, segments: Array<{label: string, value: number, color: string}>, mark?: number|null,
 *     fixed?: boolean}>} rows
 */
export function BarList({rows, label, labelWidth = '8rem', valueWidth = null, scaled = false, onPick = null, pickLabel = null, empty = 'Nada'}) {
    if (rows.length === 0) {
        return <p className="mto-ov-hint">{empty}</p>
    }
    const max = scaled ? 1 : Math.max(...rows.map((row) => totalOf(row.segments)))
    return (
        <ul className="mto-ov-bars" aria-label={label} style={{'--mto-ov-label': labelWidth, '--mto-ov-value': valueWidth ?? undefined}}>
            {rows.map((row) => (
                <li key={row.key}>
                    <BarRow row={row} onPick={row.fixed ? null : onPick} pickLabel={pickLabel}>
                        {scaled ? <ScaledBar row={row}/> : <Bar row={row} max={max}/>}
                    </BarRow>
                </li>
            ))}
        </ul>
    )
}

function BarRow({row, onPick, pickLabel, children}) {
    const content = (
        <>
            <span className="mto-ov-bar-label" title={row.label}>{row.label}</span>
            {children}
            <span className="mto-ov-bar-value">{row.value}</span>
        </>
    )
    return onPick
        ? <button type="button" className="mto-ov-bar" aria-label={`${pickLabel} ${row.label}: ${row.value}`} onClick={() => onPick(row)}>{content}</button>
        : <div className="mto-ov-bar">{content}</div>
}

function Bar({row, max}) {
    return (
        <span className="mto-ov-bar-track">
            {barSegments(row.segments, max).map((segment) => (
                <Tooltip key={segment.label} label={`${row.label} · ${segment.label}: ${segment.value}`}>
                    <span className="mto-ov-bar-piece" data-piece={segment.label} style={{width: `${segment.percent}%`, background: segment.color}}/>
                </Tooltip>
            ))}
        </span>
    )
}

/** Sobre su fondo, que es lo que falta: por eso el detalle es de la barra entera. */
function ScaledBar({row}) {
    const {pieces, mark} = scaleSegments(row.segments, row.mark)
    return (
        <Tooltip label={row.detail ?? `${row.label}: ${row.value}`}>
            <span className="mto-ov-scale">
                {pieces.map((piece) => (
                    <span key={piece.label} className="mto-ov-scale-piece" data-piece={piece.label}
                          style={{left: `${piece.start}%`, width: `${piece.percent}%`, background: piece.color}}/>
                ))}
                {mark !== null && <span className="mto-ov-scale-tick" data-mark={Math.round(mark)} style={{left: `${mark}%`}}/>}
            </span>
        </Tooltip>
    )
}

/** Lo que mide de ancho una columna, en px, y lo que ocupa cada cifra escrita encima: unos metros tienen cinco. */
const COLUMN_WIDTH = 18
const DIGIT_WIDTH = 7

/** Columnas agrupadas, una por serie y mes, con su eje; en una pantalla estrecha se desplazan. */
export function ColumnChart({columns, series, label}) {
    const {top, ticks} = countAxis(columns.flatMap((column) => column.values))
    const digits = String(top).length
    const columnWidth = Math.max(COLUMN_WIDTH, digits * DIGIT_WIDTH)
    const sizes = {
        '--mto-ov-min': `${(columns.length * (series.length * (columnWidth + 2) + 2)) / 16}rem`,
        '--mto-ov-axis': `${digits}ch`,
        '--mto-ov-column': `${columnWidth}px`,
    }
    return (
        <div className="mto-ov-scroll">
            <div className="mto-ov-columns" role="img" style={sizes}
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

/**
 * El avance acumulado: lo real, hasta el día que hay, y lo previsto, a trazos, con su cifra de ese día escrita. Sin nada previsto,
 * solo lo real.
 *
 * @param series los colores y los nombres de lo real (`actual`) y de lo previsto (`planned`)
 */
export function CurveChart({points, asOf, series, label}) {
    const layout = curveLayout(points, asOf)
    const detailOf = (point) => [formatDate(point.date), point.ratio === null ? null : `${series.actual.label} ${percentText(point.ratio)}`,
        point.plannedRatio === null ? null : `${series.planned.label} ${percentText(point.plannedRatio)}`].filter(Boolean).join(' · ')
    return (
        <div className="mto-ov-scroll">
            <svg className="mto-ov-curve" viewBox={`0 0 ${CURVE.width} ${CURVE.height}`} role="img" fontFamily={FONT_FAMILY}
                 aria-label={`${label}. ${points.map(detailOf).join('; ')}`}>
                {layout.lines.map(({ratio, y}) => (
                    <g key={ratio}>
                        <line x1={CURVE.left} x2={CURVE.width - CURVE.right} y1={y} y2={y} stroke={ratio === 0 ? '#c3cfc7' : '#edf2ef'}/>
                        <text x={CURVE.left - 6} y={y + 3} textAnchor="end" fontSize="9" fill="#5f6f67">{percentText(ratio)}</text>
                    </g>
                ))}
                {layout.months.map((month) => (
                    <text key={month.key} x={month.x} y={CURVE.height - 8} textAnchor="middle" fontSize="8.5" fill="#5f6f67">{month.label}</text>
                ))}
                {layout.today && <line x1={layout.today.x} x2={layout.today.x} y1={CURVE.top} y2={layout.base} stroke="#0a5531" strokeDasharray="2 3"/>}
                <path d={layout.area} fill={series.actual.color} opacity="0.1"/>
                <path data-curve="planned" d={layout.planned} fill="none" stroke={series.planned.color} strokeWidth="2" strokeDasharray="5 4"/>
                <path data-curve="actual" d={layout.actual} fill="none" stroke={series.actual.color} strokeWidth="2.6" strokeLinejoin="round"/>
                {layout.today?.marks.map((mark) => (
                    <g key={mark.key}>
                        <circle cx={layout.today.x} cy={mark.y} r="4.5" fill={series[mark.key].color} stroke="#fff" strokeWidth="2"/>
                        <text x={mark.label.x} y={mark.label.y} textAnchor={mark.label.anchor} fontSize="11" fontWeight="700" fill="#263238">
                            {series[mark.key].label} {percentText(mark.ratio)}
                        </text>
                    </g>
                ))}
                {layout.strips.map((strip) => (
                    <Tooltip key={strip.date} label={detailOf(strip)}>
                        <rect data-day={strip.date} x={strip.x} y={CURVE.top} width={strip.width} height={layout.base - CURVE.top} fill="transparent"/>
                    </Tooltip>
                ))}
            </svg>
        </div>
    )
}
