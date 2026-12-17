import {useId, useMemo} from 'react'
import {FONT_FAMILY} from '../../ui/brand.js'
import {
    ARM_LENGTH, armDirection, armTitle, BLOCK_LINE, BLOCK_Y, disconnectorDetail, disconnectorTitle, disconnectorY, insulatorTitle,
    LABEL_LINE, MARGIN, POLE_ROWS, POLE_TOP, poleTitle, schematicLayout, SPAN_RISE, spanLabel, textWidth, TITLE_Y, WIRE_DROP, WIRE_SAG,
    wirePoint,
} from './schematicLayout.js'

const SANS = FONT_FAMILY

/**
 * El halo blanco de un texto: lo que pasa por detrás (la catenaria, una línea de llamada) no lo tacha, como el
 * enmascarado de un rótulo en el plano.
 */
const HALO = Object.freeze({stroke: '#fff', strokeWidth: 3, paintOrder: 'stroke', strokeLinejoin: 'round'})

/** Los estilos del dibujo, los del backoffice, como atributos del SVG: no dependen de ninguna hoja. */
const STYLE = Object.freeze({
    track: {stroke: '#495057', strokeWidth: 3},
    pole: {fill: '#ced4da', stroke: '#495057', strokeWidth: 1.5},
    base: {fill: '#adb5bd', stroke: '#495057', strokeWidth: 1.5},
    messenger: {stroke: '#78909c', strokeWidth: 1.5},
    contact: {stroke: '#546e7a', strokeWidth: 2},
    dropper: {stroke: '#90a4ae', strokeWidth: 1},
    arm: {stroke: '#1565c0', strokeWidth: 2.5, fill: 'none', strokeLinecap: 'round'},
    wire: {fill: '#1565c0'},
    title: {...HALO, fontFamily: SANS, fontSize: 11, fontWeight: 600, fill: '#263238'},
    rows: {
        code: {...HALO, fontFamily: SANS, fontSize: 12, fontWeight: 600, fill: '#263238', textAnchor: 'middle'},
        kp: {...HALO, fontFamily: SANS, fontSize: 11, fill: '#37474f', textAnchor: 'middle'},
        poleType: {...HALO, fontFamily: SANS, fontSize: 10, fill: '#546e7a', textAnchor: 'middle'},
        status: {...HALO, fontFamily: SANS, fontSize: 10, fill: '#78909c', textAnchor: 'middle'},
        sectionings: {...HALO, fontFamily: SANS, fontSize: 10, fontWeight: 600, fill: '#2e7d32', textAnchor: 'middle'},
    },
    small: {...HALO, fontFamily: SANS, fontSize: 10, fill: '#546e7a'},
    span: {...HALO, fontFamily: SANS, fontSize: 10, fill: '#1e88e5', textAnchor: 'middle'},
    armLabel: {...HALO, fontFamily: SANS, fontSize: 10, fill: '#1565c0'},
    disconnector: {fill: '#f9a825', stroke: '#6d4c41', strokeWidth: 1.5},
    disconnectorLabel: {...HALO, fontFamily: SANS, fontSize: 10, fontWeight: 600, fill: '#6d4c41'},
    insulator: {fill: '#c62828'},
    leader: {stroke: '#c62828', strokeWidth: 1, strokeDasharray: '3 2', opacity: 0.7},
    insulatorLabel: {...HALO, fontFamily: SANS, fontSize: 10, fontWeight: 600, fill: '#c62828', textAnchor: 'middle'},
    insulatorDetail: {...HALO, fontFamily: SANS, fontSize: 10, fill: '#546e7a', textAnchor: 'middle'},
})

/**
 * El dibujo de una vía, como el layout pero esquemático: una línea recta (la vía) y, sobre ella, un poste por
 * perfil en el orden del servicio, con su bloque encima (código, KP, tipo, estado y seccionamientos, cada uno en
 * su fila), sus ménsulas como brazos cortos (con el tipo, hacia el lado que da el signo de railPoleDistance) y cada
 * uno de sus seccionadores como un rombo, al otro lado: los de un mismo poste, uno encima de otro. Entre dos postes,
 * el vano. Los aisladores van sobre la vía, entre sus vecinos por KP, como una doble barra, y su rótulo debajo, en
 * una fila, unido a su marca. Dónde va cada cosa lo decide schematicLayout, para que ningún texto pise a otro.
 * Cada elemento lleva su detalle en un <title>, que el navegador enseña al pasar por encima.
 *
 * Todo texto del servicio se pinta como texto de React, que lo escapa: nada se convierte en HTML.
 *
 * @param {object} schematic la proyección normalizada (normalizeSchematic)
 */
export default function SchematicSvg({schematic}) {
    const {profiles, trackName} = schematic
    const layout = useMemo(() => schematicLayout(schematic), [schematic])
    const {xs, lineY, width, height, labelTop} = layout
    const patternId = useId()
    const lineStart = MARGIN / 3
    return (
        <svg xmlns="http://www.w3.org/2000/svg" width={width} height={height} viewBox={`0 0 ${width} ${height}`}
             role="img" aria-label={`Esquema de la vía ${trackName ?? ''}`.trim()}>
            {/* La vía: el carril y, debajo, el balasto con sus traviesas, como en el mapa de producción. */}
            <defs>
                <pattern id={patternId} width="14" height="7" patternUnits="userSpaceOnUse">
                    <rect width="14" height="7" fill="#dee2e6"/>
                    <rect x="4" width="6" height="7" fill="#adb5bd"/>
                </pattern>
            </defs>
            <rect x={lineStart} y={lineY + 2} width={width - 2 * lineStart} height={7} fill={`url(#${patternId})`}/>
            <line {...STYLE.track} x1={lineStart} y1={lineY} x2={width - lineStart} y2={lineY}/>
            {trackName && <text {...STYLE.title} x={8} y={TITLE_Y}>{trackName}</text>}
            {/* La catenaria, de poste a poste: el sustentador con su flecha, el hilo de contacto y sus péndolas. */}
            <g data-kind="catenary" fill="none">
                {profiles.slice(1).map((profile, index) => {
                    const from = wirePoint(profiles[index], xs[index])
                    const to = wirePoint(profile, xs[index + 1])
                    const middle = {x: (from.x + to.x) / 2, y: (from.y + to.y) / 2}
                    return (
                        <g key={`wire-${profile.id ?? index}`}>
                            <path {...STYLE.messenger} d={`M${from.x} ${from.y} Q${middle.x} ${middle.y + WIRE_SAG * 2} ${to.x} ${to.y}`}/>
                            <line {...STYLE.contact} x1={from.x} y1={from.y + WIRE_DROP} x2={to.x} y2={to.y + WIRE_DROP}/>
                            {[0.25, 0.5, 0.75].map((fraction) => {
                                const x = from.x + (to.x - from.x) * fraction
                                const y = from.y + (to.y - from.y) * fraction
                                return (
                                    <line key={fraction} {...STYLE.dropper} x1={x} y1={y + WIRE_SAG * 4 * fraction * (1 - fraction)} x2={x}
                                          y2={y + WIRE_DROP}/>
                                )
                            })}
                        </g>
                    )
                })}
            </g>
            {/* El vano de cada poste hasta el siguiente, entre los dos y sobre la vía. */}
            {profiles.slice(0, -1).map((profile, index) => {
                const span = spanLabel(profile)
                return span && (
                    <text key={`span-${profile.id ?? index}`} {...STYLE.span} data-kind="span" x={(xs[index] + xs[index + 1]) / 2}
                          y={lineY - SPAN_RISE}>{span}</text>
                )
            })}
            {profiles.map((profile, index) => <Pole key={`pole-${profile.id ?? index}`} profile={profile} x={xs[index]} lineY={lineY}/>)}
            {layout.insulators.map((placed, index) => (
                <Insulator key={`insulator-${placed.mark.id ?? index}`} placed={placed} lineY={lineY} labelTop={labelTop}/>
            ))}
        </svg>
    )
}

function Pole({profile, x, lineY}) {
    const direction = armDirection(profile)
    return (
        <g data-kind="pole" data-id={profile.id}>
            <title>{poleTitle(profile)}</title>
            {/* El poste, como en el mapa de producción: su macizo a ras de vía y su mástil encima. */}
            <rect {...STYLE.base} x={x - 10} y={lineY - 2} width={20} height={13} rx={2}/>
            <rect {...STYLE.pole} x={x - 3} y={POLE_TOP} width={6} height={lineY - POLE_TOP - 2} rx={1}/>
            {profile.cantilevers.map((arm, index) => {
                const y = POLE_TOP + 8 + index * 16
                const tip = x + direction * ARM_LENGTH
                return (
                    <g key={`arm-${arm.id ?? index}`} data-kind="arm" data-id={arm.id}>
                        <title>{armTitle(arm)}</title>
                        <path {...STYLE.arm} d={`M${x} ${y} L${tip} ${y + 10}`}/>
                        <circle {...STYLE.wire} cx={tip} cy={y + 10} r={2.5}/>
                        {arm.type && (
                            <>
                                {/* Un fondo blanco, como el enmascarado del plano: la catenaria pasa por la altura del tipo. */}
                                <rect fill="#fff" x={direction < 0 ? tip - 5 - textWidth(arm.type, 10) : tip + 3} y={y + 4}
                                      width={textWidth(arm.type, 10) + 2} height={12}/>
                                <text {...STYLE.armLabel} x={tip + direction * 4} y={y + 13} textAnchor={direction < 0 ? 'end' : 'start'}>
                                    {arm.type}
                                </text>
                            </>
                        )}
                    </g>
                )
            })}
            {/* Su bloque, encima: cada dato en su fila, alineada con la de los demás postes. */}
            {POLE_ROWS.map((row, index) => {
                const text = row.text(profile)
                return text && (
                    <text key={row.key} {...STYLE.rows[row.key]} data-row={row.key} x={x} y={BLOCK_Y + index * BLOCK_LINE}>{text}</text>
                )
            })}
            {profile.disconnectors.map((disconnector, index) => (
                <Disconnector key={`disconnector-${disconnector.id ?? index}`} disconnector={disconnector} x={x - direction * 16}
                              y={disconnectorY(index, lineY)} direction={direction}/>
            ))}
        </g>
    )
}

function Disconnector({disconnector, x, y, direction}) {
    const anchor = direction < 0 ? 'start' : 'end'
    const detail = disconnectorDetail(disconnector)
    return (
        <g data-kind="disconnector" data-id={disconnector.id}>
            <title>{disconnectorTitle(disconnector)}</title>
            <path {...STYLE.disconnector} d={`M${x} ${y - 8} L${x + 8} ${y} L${x} ${y + 8} L${x - 8} ${y} Z`}/>
            <text {...STYLE.disconnectorLabel} x={x - direction * 12} y={y + 4} textAnchor={anchor}>{disconnector.name}</text>
            {detail && <text {...STYLE.small} x={x - direction * 12} y={y + 16} textAnchor={anchor}>{detail}</text>}
        </g>
    )
}

/** Un aislador: la doble barra que corta la vía en su KP y, debajo, su rótulo, unido a la marca por una línea de llamada. */
function Insulator({placed, lineY, labelTop}) {
    const {mark, x, labelX, lines} = placed
    return (
        <g data-kind="insulator" data-id={mark.id}>
            <title>{insulatorTitle(mark)}</title>
            <rect fill="#fff" x={x - 6} y={lineY - 3} width={12} height={6}/>
            <rect {...STYLE.insulator} x={x - 6} y={lineY - 8} width={3} height={16}/>
            <rect {...STYLE.insulator} x={x + 3} y={lineY - 8} width={3} height={16}/>
            <line {...STYLE.leader} data-kind="leader" x1={x} y1={lineY + 10} x2={labelX} y2={labelTop - 2}/>
            {lines.map((line, index) => (
                <text key={index} {...(line.name ? STYLE.insulatorLabel : STYLE.insulatorDetail)} x={labelX}
                      y={labelTop + 10 + index * LABEL_LINE}>{line.text}</text>
            ))}
        </g>
    )
}
