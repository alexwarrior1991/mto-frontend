import {CELL_STATE} from '../../api/production/enums.js'
import {formatKp} from '../../api/production/values.js'
import {formatDate} from '../../ui/format.js'
import {CELL, columnX, HEADER_HEIGHT, LABEL_WIDTH, rowY, STATE_COLORS, stripHeight, stripWidth} from './progressStrip.js'

/**
 * La tira de avance de un tipo de elemento en una vía, como SVG de React (nunca HTML de un dato): una
 * columna por elemento, en el orden físico que dio el servicio, y una fila por actividad. Verde, hecho;
 * naranja, registrado en un parte en borrador; gris, pendiente; sin celda, la actividad no le aplica. Cada
 * celda dice lo suyo en su título, y pulsar una hecha abre su parte.
 */
export default function ProgressStrip({label, elements, activities, onOpenReport}) {
    const width = stripWidth(elements.length)
    const height = stripHeight(activities.length)
    return (
        <div style={{overflowX: 'auto'}}>
            <svg role="img" aria-label={label} width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
                {activities.map((activity, row) => (
                    <text key={activity.code} x={LABEL_WIDTH - 8} y={rowY(row) + CELL - 5} textAnchor="end" fontSize="12"
                          fill="currentColor">
                        {activity.name}
                    </text>
                ))}
                {elements.map((element, column) => (
                    <g key={element.id} opacity={element.enabled ? 1 : 0.45}>
                        {column % 10 === 0 && (
                            <text x={columnX(column)} y={HEADER_HEIGHT - 5} fontSize="10" fill="currentColor">{formatKp(element.kp)}</text>
                        )}
                        {activities.map((activity, row) => {
                            const cell = element.cells?.[activity.code]
                            if (!cell) {
                                return null
                            }
                            const state = CELL_STATE.parse(cell.state)
                            const title = [element.code, activity.name, CELL_STATE.label(cell.state),
                                cell.reportCode ? `${cell.reportCode} (${formatDate(cell.reportDate)})` : null,
                                cell.markingId ? 'marcado a mano' : null,
                                element.enabled ? null : 'retirado en el origen'].filter(Boolean).join(' · ')
                            const opens = cell.reportId && onOpenReport
                            return (
                                <rect key={activity.code} x={columnX(column)} y={rowY(row)} width={CELL} height={CELL} rx="2"
                                      fill={STATE_COLORS[state] ?? STATE_COLORS.PENDING} style={opens ? {cursor: 'pointer'} : undefined}
                                      onClick={opens ? () => onOpenReport(cell.reportId) : undefined}>
                                    <title>{title}</title>
                                </rect>
                            )
                        })}
                    </g>
                ))}
            </svg>
        </div>
    )
}
