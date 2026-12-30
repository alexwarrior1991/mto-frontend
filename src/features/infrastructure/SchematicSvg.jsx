import {useId, useMemo} from 'react'
import {FONT_FAMILY} from '../../ui/brand.js'
import {SchematicPin} from './SchematicPin.jsx'
import {
    armTitle, DISCONNECTOR_FONT, disconnectorTitle, INSULATOR_HALF, insulatorTitle, LABEL_FONT, POLE_HALF, poleTitle, RAIL,
    schematicLayout, SPAN_FONT, STATION_FONT, stationTitle, textWidth, TITLE_Y,
} from './schematicLayout.js'

const SANS = FONT_FAMILY

/**
 * El halo blanco de un texto: lo que pasa por detrás (la catenaria, una línea de llamada) no lo tacha, como el
 * enmascarado de un rótulo en el plano.
 */
const HALO = Object.freeze({stroke: '#fff', strokeWidth: 3, paintOrder: 'stroke', strokeLinejoin: 'round'})

/** Los estilos del dibujo, los del backoffice, como atributos del SVG: no dependen de ninguna hoja. */
const STYLE = Object.freeze({
    rail: {stroke: '#495057', strokeWidth: 1.5},
    title: {...HALO, fontFamily: SANS, fontSize: 11, fontWeight: 600, fill: '#263238'},
    band: {fill: '#fce4ec', stroke: '#f48fb1', strokeWidth: 1, strokeDasharray: '4 3'},
    bracket: {stroke: '#ad1457', strokeWidth: 1.5, fill: 'none'},
    station: {...HALO, fontFamily: SANS, fontSize: STATION_FONT, fontWeight: 600, fill: '#ad1457', textAnchor: 'middle'},
    wire: {stroke: '#1565c0', strokeWidth: 1.8, fill: 'none', strokeLinejoin: 'round'},
    wireOther: {stroke: '#1565c0', strokeWidth: 1.4, fill: 'none', strokeDasharray: '5 3'},
    arm: {stroke: '#1565c0', strokeWidth: 1.5},
    armTip: {fill: '#fff', stroke: '#1565c0', strokeWidth: 1.5},
    foundation: {fill: '#eceff1', stroke: '#546e7a', strokeWidth: 1.5},
    mast: {fill: '#37474f'},
    rows: {
        code: {...HALO, fontFamily: SANS, fontSize: 12, fontWeight: 600, fill: '#263238', textAnchor: 'middle'},
        kp: {...HALO, fontFamily: SANS, fontSize: 11, fill: '#37474f', textAnchor: 'middle'},
        poleType: {...HALO, fontFamily: SANS, fontSize: 10, fill: '#546e7a', textAnchor: 'middle'},
        arms: {...HALO, fontFamily: SANS, fontSize: 10, fill: '#1565c0', textAnchor: 'middle'},
        heights: {...HALO, fontFamily: SANS, fontSize: 10, fill: '#1565c0', textAnchor: 'middle'},
        staggers: {...HALO, fontFamily: SANS, fontSize: 10, fill: '#1565c0', textAnchor: 'middle'},
        sectionings: {...HALO, fontFamily: SANS, fontSize: 10, fontWeight: 600, fill: '#2e7d32', textAnchor: 'middle'},
        status: {...HALO, fontFamily: SANS, fontSize: 10, fill: '#78909c', textAnchor: 'middle'},
        disconnector: {...HALO, fontFamily: SANS, fontSize: DISCONNECTOR_FONT, fontWeight: 600, fill: '#6d4c41', textAnchor: 'middle'},
    },
    span: {...HALO, fontFamily: SANS, fontSize: SPAN_FONT, fill: '#1e88e5', textAnchor: 'middle'},
    switchLine: {stroke: '#6d4c41', strokeWidth: 1.6, strokeLinecap: 'round'},
    switchPivot: {fill: '#f9a825', stroke: '#6d4c41', strokeWidth: 1.2},
    insulator: {fill: '#c62828'},
    branch: {stroke: '#1565c0', strokeWidth: 1.6, strokeLinecap: 'round'},
    branchMark: {stroke: '#c62828', strokeWidth: 2.4, strokeLinecap: 'round'},
    leader: {stroke: '#c62828', strokeWidth: 1, strokeDasharray: '3 2', opacity: 0.7},
    insulatorLabel: {...HALO, fontFamily: SANS, fontSize: LABEL_FONT, fontWeight: 600, fill: '#c62828', textAnchor: 'middle'},
    insulatorDetail: {...HALO, fontFamily: SANS, fontSize: LABEL_FONT, fill: '#546e7a', textAnchor: 'middle'},
})

/**
 * El dibujo de una vía en planta, como el layout pero esquemático (dónde va cada cosa lo decide schematicLayout,
 * para que ningún texto pise a otro): la vía en horizontal con sus dos carriles, el hilo de contacto en zigzag, y
 * cada poste a su lado, con sus ménsulas hasta el hilo, sus seccionadores y su bloque hacia fuera. Entre dos postes,
 * el vano; sobre la vía, los aisladores, con su rótulo al otro lado; y cada estación, una banda en su tramo con su
 * nombre arriba. Cada elemento lleva su detalle en un <title>, que el navegador enseña al pasar por encima.
 *
 * Todo texto del servicio se pinta como texto de React, que lo escapa: nada se convierte en HTML.
 *
 * Un módulo puede contar encima lo suyo (el mapa de mantenimiento, cómo va cada cosa y qué defectos tiene) con `overlay`:
 * el dibujo es el mismo, y cada cosa toma su color, se atenúa o lleva una marca que se puede pulsar.
 *
 * @param {object} schematic la proyección normalizada (normalizeSchematic)
 * @param {number|'fit'} zoom la escala, o 'fit' para que ocupe el ancho de su caja
 * @param {object} [overlay]
 * @param {(kind: 'pole'|'disconnector'|'insulator', id) => {color, faded, selected, pin, assetId}|null} overlay.lookOf
 * @param {Array<object>} overlay.loosePins las marcas de lo que no se dibuja, con su puesto entre los postes (`index`)
 * @param {number} [labelRoom] el sitio que se deja a los lados del rótulo de cada aislador para su marca
 * @param {(assetId, at: {x: number, y: number}) => void} [onPick] al pulsar algo, con su sitio en el dibujo
 */
export default function SchematicSvg({schematic, zoom = 1, overlay = null, labelRoom = 0, onPick = null}) {
    const {trackName} = schematic
    const layout = useMemo(() => schematicLayout(schematic, {labelRoom}), [schematic, labelRoom])
    const {width, height, trackY} = layout
    const patternId = useId()
    const size = zoom === 'fit'
        ? {width: '100%', style: {display: 'block', height: 'auto'}}
        : {width: Math.round(width * zoom), height: Math.round(height * zoom)}
    return (
        <svg xmlns="http://www.w3.org/2000/svg" {...size} viewBox={`0 0 ${width} ${height}`} data-width={width}
             role={overlay ? 'group' : 'img'} aria-label={`Esquema de la vía ${trackName ?? ''}`.trim()}>
            <defs>
                {/* Las traviesas, entre carril y carril. */}
                <pattern id={patternId} width="8" height={2 * RAIL + 6} patternUnits="userSpaceOnUse">
                    <rect x="2" width="3" height={2 * RAIL + 6} fill="#ced4da"/>
                </pattern>
            </defs>
            {trackName && <text {...STYLE.title} x={8} y={TITLE_Y}>{trackName}</text>}
            {layout.stations.map((station, index) => <StationZone key={`station-${index}`} station={station} layout={layout}/>)}
            <g data-kind="track">
                <rect x={8} y={trackY - RAIL - 3} width={width - 16} height={2 * RAIL + 6} fill={`url(#${patternId})`}/>
                <line {...STYLE.rail} x1={8} y1={trackY - RAIL} x2={width - 8} y2={trackY - RAIL}/>
                <line {...STYLE.rail} x1={8} y1={trackY + RAIL} x2={width - 8} y2={trackY + RAIL}/>
            </g>
            {layout.wires.map((wire, index) => (
                <polyline key={`wire-${index}`} {...(wire.main ? STYLE.wire : STYLE.wireOther)} data-kind="wire"
                          points={wire.points.map(([x, y]) => `${x},${y}`).join(' ')}/>
            ))}
            {layout.spans.map((span, index) => (
                <text key={`span-${index}`} {...STYLE.span} data-kind="span" x={span.x} y={span.y}>{span.text}</text>
            ))}
            {layout.poles.map((pole, index) => <Pole key={`pole-${pole.profile.id ?? index}`} pole={pole} overlay={overlay} onPick={onPick}/>)}
            {layout.insulators.map((placed, index) => (
                <Insulator key={`insulator-${placed.mark.id ?? index}`} placed={placed} trackY={trackY}
                           look={overlay?.lookOf('insulator', placed.mark.id)} onPick={onPick}/>
            ))}
            {(overlay?.loosePins ?? []).map((pin) => (
                <SchematicPin key={pin.key} pin={pin} x={xOfIndex(layout.xs, pin.index)} y={trackY} onPick={onPick}/>
            ))}
        </svg>
    )
}

/** Dónde cae un puesto del eje entre los postes dibujados: el de uno, o entre dos. */
function xOfIndex(xs, index) {
    const at = Math.max(0, Math.min(xs.length - 1, index))
    const from = Math.floor(at)
    return xs[from] + (at - from) * ((xs[from + 1] ?? xs[from]) - xs[from])
}

/** Lo que atenúa algo que no casa con lo que se busca. */
const FADED = 0.3

/** Una estación: su banda sobre la vía, de un KP a otro, y su nombre arriba, con su llave. */
function StationZone({station, layout}) {
    const {x1, x2, bracketY} = station
    return (
        <g data-kind="station">
            <title>{stationTitle(station.zone)}</title>
            <rect {...STYLE.band} x={x1} y={layout.band.y1} width={x2 - x1} height={layout.band.y2 - layout.band.y1}/>
            <path {...STYLE.bracket} d={`M${x1} ${bracketY + 6} L${x1} ${bracketY} L${x2} ${bracketY} L${x2} ${bracketY + 6}`}/>
            <text {...STYLE.station} x={station.labelX} y={station.labelY}>{station.text}</text>
        </g>
    )
}

function Pole({pole, overlay, onPick}) {
    const {profile, x, poleY, side} = pole
    const look = overlay?.lookOf('pole', profile.id)
    return (
        <g data-kind="pole" data-id={profile.id} data-side={side} data-faded={look?.faded || undefined}>
            <g {...pickable(look, onPick, {x, y: poleY})}>
                <title>{poleTitle(profile)}</title>
                {pole.arms.map(({arm, x: armX, fromY, wireY}, index) => (
                    <g key={`arm-${arm.id ?? index}`} data-kind="arm" data-id={arm.id}>
                        <title>{armTitle(arm)}</title>
                        <line {...STYLE.arm} x1={armX} y1={fromY} x2={armX} y2={wireY}/>
                        <circle {...STYLE.armTip} cx={armX} cy={wireY} r={2.5}/>
                    </g>
                ))}
                {/* El poste: su macizo y, dentro, el mástil. */}
                <rect {...STYLE.foundation} {...(look ? {fill: look.color, 'data-state-color': look.color} : {})} x={x - POLE_HALF}
                      y={poleY - POLE_HALF} width={2 * POLE_HALF} height={2 * POLE_HALF}/>
                <rect {...STYLE.mast} x={x - 3} y={poleY - 3} width={6} height={6}/>
                {look?.selected && <Selection x={x} y={poleY} half={POLE_HALF + 4}/>}
                {/* Su bloque, hacia fuera: cada dato en su fila, alineada con la de los demás postes de su lado. */}
                {pole.rows.map((row, index) => (
                    <text key={`${row.key}-${index}`} {...STYLE.rows[row.key]} data-row={row.key} x={x} y={row.y}>{row.text}</text>
                ))}
            </g>
            {pole.disconnectors.map(({disconnector, y}, index) => (
                <Disconnector key={`disconnector-${disconnector.id ?? index}`} disconnector={disconnector} x={x} y={y}
                              look={overlay?.lookOf('disconnector', disconnector.id)} onPick={onPick}/>
            ))}
            {look?.pin && <SchematicPin pin={look.pin} x={x + POLE_HALF + PIN_REACH} y={poleY - 1} onPick={onPick}/>}
        </g>
    )
}

/** Lo que lleva el grupo de algo que se puede pulsar: se atenúa si no casa, y al pulsarlo dice qué es y dónde está. */
function pickable(look, onPick, at, opacity = undefined) {
    return {
        opacity: look?.faded ? FADED : opacity,
        ...(look && onPick ? {onClick: () => onPick(look.assetId, at), style: {cursor: 'pointer'}} : {}),
    }
}

/** El cerco de lo que se está mirando. */
function Selection({x, y, half}) {
    return <rect data-kind="selection" x={x - half} y={y - half} width={2 * half} height={2 * half} rx={3} fill="none" stroke="#0a5531" strokeWidth={2}/>
}

/** Lo que se separa del borde de su elemento el centro de una marca. */
const PIN_REACH = 10

/** Un seccionador, como en la leyenda del layout: un interruptor con su cuchilla abierta. */
function Disconnector({disconnector, x, y, look, onPick}) {
    return (
        <g data-kind="disconnector" data-id={disconnector.id}>
            <g {...pickable(look, onPick, {x, y})}>
                <title>{disconnectorTitle(disconnector)}</title>
                <line {...STYLE.switchLine} x1={x - 12} y1={y} x2={x - 6} y2={y}/>
                <line {...STYLE.switchLine} x1={x - 5} y1={y} x2={x + 6} y2={y - 6}/>
                <line {...STYLE.switchLine} x1={x + 7} y1={y - 4} x2={x + 7} y2={y + 2}/>
                <line {...STYLE.switchLine} x1={x + 7} y1={y} x2={x + 12} y2={y}/>
                <circle {...STYLE.switchPivot} cx={x - 5} cy={y} r={2.2}/>
                {look && <StateDot x={x - 19} y={y} color={look.color}/>}
                {look?.selected && <Selection x={x} y={y - 1} half={9}/>}
            </g>
            {look?.pin && <SchematicPin pin={look.pin} x={x + 12 + PIN_REACH} y={y} onPick={onPick}/>}
        </g>
    )
}

/**
 * Un aislador y su rótulo al otro lado, unido a la marca por una línea de llamada. El que es en vía, la doble barra que
 * corta la vía en su KP; el de conexión de vías, la rama que sale de la vía hacia la otra, con los dos trazos del
 * aislador cortándola. El que no es de esta vía por su KP ni por sus agujas va detrás del último poste, más tenue y con
 * la rama a trazos, y su rótulo lo dice.
 */
function Insulator({placed, trackY, look, onPick}) {
    const {mark, x, labelX, lines, leader, branch, outside} = placed
    const nameHalf = textWidth(lines[0].text, LABEL_FONT) / 2
    const nameY = lines[0].y - LABEL_FONT * 0.35
    return (
        <g data-kind="insulator" data-id={mark.id} data-shape={branch ? 'branch' : 'in-track'} data-placement={outside ? 'outside' : 'on-track'}>
            <g {...pickable(look, onPick, {x: labelX, y: nameY}, outside ? 0.6 : undefined)}>
                <title>{insulatorTitle(mark)}</title>
                {branch ? (
                    <>
                        <line {...STYLE.branch} data-kind="branch" x1={branch.x1} y1={branch.y1} x2={branch.x2} y2={branch.y2}
                              strokeDasharray={outside ? '4 3' : undefined}/>
                        {branch.strokes.map((stroke, index) => (
                            <line key={index} {...STYLE.branchMark} data-kind="branch-mark" x1={stroke.x1} y1={stroke.y1} x2={stroke.x2}
                                  y2={stroke.y2}/>
                        ))}
                    </>
                ) : (
                    <>
                        <rect fill="#fff" x={x - 6} y={trackY - 5} width={12} height={10}/>
                        <rect {...STYLE.insulator} x={x - 5} y={trackY - INSULATOR_HALF} width={3} height={2 * INSULATOR_HALF}/>
                        <rect {...STYLE.insulator} x={x + 2} y={trackY - INSULATOR_HALF} width={3} height={2 * INSULATOR_HALF}/>
                    </>
                )}
                <line {...STYLE.leader} data-kind="leader" x1={leader.x1} y1={leader.y1} x2={leader.x2} y2={leader.y2}/>
                {lines.map((line, index) => (
                    <text key={index} {...(line.name ? STYLE.insulatorLabel : STYLE.insulatorDetail)} x={labelX}
                          y={line.y} fontStyle={line.outside ? 'italic' : undefined}>{line.text}</text>
                ))}
                {look && <StateDot x={labelX - nameHalf - 9} y={nameY} color={look.color}/>}
            </g>
            {look?.pin && <SchematicPin pin={look.pin} x={labelX + nameHalf + PIN_REACH} y={nameY} onPick={onPick}/>}
        </g>
    )
}

/** Cómo va un seccionador o un aislador: un punto de su color, porque ellos ya tienen el suyo. */
function StateDot({x, y, color}) {
    return <circle data-kind="state" data-state-color={color} cx={x} cy={y} r={4.5} fill={color} stroke="#fff" strokeWidth={1}/>
}
