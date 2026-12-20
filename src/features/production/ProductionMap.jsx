import {useId} from 'react'
import {MAP_STATE} from '../../api/production/enums.js'
import {formatKp} from '../../api/production/values.js'
import {FONT_FAMILY} from '../../ui/brand.js'
import {
    bandOf, CANTILEVER_STEP, cantileversOf, colorsOf, deviceSlots, deviceTitle, deviceX, dropperXs, geometryOf, labelledPoles, LANE_HEIGHT, MAST_OFFSET,
    messengerPath, poleTitle, segmentsOf, spanShape, spanTitle, STATE_COLORS, wireRunTitle,
} from './productionMap.js'
import {quantityText, ratioText, ratioValue} from './productionTexts.js'

const SANS = FONT_FAMILY
const TEXT = Object.freeze({
    code: {fontFamily: SANS, fontSize: 11, fontWeight: 600, fill: 'currentColor', textAnchor: 'middle'},
    kp: {fontFamily: FONT_FAMILY, fontSize: 10, fill: 'currentColor', opacity: 0.75, textAnchor: 'middle'},
    span: {fontFamily: SANS, fontSize: 9, fill: 'currentColor', opacity: 0.6, textAnchor: 'middle'},
    band: {fontFamily: SANS, fontSize: 11, fontWeight: 600, fill: '#212529', textAnchor: 'middle'},
    device: {fontFamily: SANS, fontSize: 9, fontWeight: 600, fill: 'currentColor', textAnchor: 'middle'},
    hint: {fontFamily: SANS, fontSize: 11, fill: 'currentColor', opacity: 0.6},
})

/**
 * El mapa de producción de una vía, como SVG de React (nunca HTML de un dato): la vía vista de lado, con un
 * poste por perfil a distancia uniforme y en el orden físico. De cada poste se pinta por separado su macizo, su
 * mástil y su ménsula, cada parte con el color de cómo está; entre poste y poste, el sustentador, el hilo de
 * contacto y sus péndolas con el color del tendido del cantón que cubre ese vano (a trazos si no lo cubre
 * ninguno); encima, cada cantón como una banda de su inicio a su fin, rellena por donde va lo tendido (`segments`); y los
 * seccionadores (rombos) y los aisladores (sobre el hilo de contacto) en su sitio.
 *
 * Todo lo que se pinta viene calculado de mto-production: aquí no se decide qué está hecho. Cada cosa dice lo
 * suyo en su título, que el navegador enseña al pasar por encima.
 */
export default function ProductionMap({map, label, frame = null}) {
    const patternId = useId()
    const geometry = geometryOf(map, frame)
    const {width, height, groundY} = geometry
    const poles = map.poles ?? []
    const devices = map.devices ?? []
    const slots = deviceSlots(devices)
    const poleXs = geometry.axis.poleXs
    const labelled = labelledPoles(poleXs)
    return (
        <div style={{overflowX: 'auto', border: '1px solid var(--mantine-color-default-border)', borderRadius: 8, padding: 8}}>
            <svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label={label} data-axis={geometry.axis.byKp ? 'kp' : 'uniform'} width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
                <defs>
                    <pattern id={patternId} width="14" height="7" patternUnits="userSpaceOnUse">
                        <rect width="14" height="7" fill="#dee2e6"/>
                        <rect x="4" width="6" height="7" fill="#adb5bd"/>
                    </pattern>
                </defs>
                <text {...TEXT.hint} x={8} y={14}>
                    {(map.wireRuns ?? []).length > 0 ? 'Cantones' : 'Sin cantones dados de alta en esta vía'}
                </text>
                {(map.wireRuns ?? []).map((run) => <WireRunBand key={run.id} run={run} geometry={geometry}/>)}
                <rect x={0} y={groundY + 2} width={width} height={7} fill={`url(#${patternId})`}/>
                <line x1={0} y1={groundY} x2={width} y2={groundY} stroke="#495057" strokeWidth={3}/>
                {(map.spans ?? []).map((span) => (
                    <Span key={span.index} span={span} from={poles[span.index]} to={poles[span.index + 1]} fromX={poleXs[span.index]}
                          toX={poleXs[span.index + 1]} geometry={geometry}/>
                ))}
                {poles.map((pole, index) => <Pole key={pole.id} pole={pole} x={poleXs[index]} labelled={labelled[index]} geometry={geometry}/>)}
                {devices.map((device, index) => (
                    <Device key={device.id} device={device} slot={slots[index]} x={deviceX(device, poles, geometry.axis)} geometry={geometry}/>
                ))}
            </svg>
        </div>
    )
}

function WireRunBand({run, geometry}) {
    const band = bandOf(run, geometry.axis)
    if (!band) {
        return null
    }
    const colors = colorsOf(run.state)
    const filled = band.width * ratioValue(run.ratio) / 100
    // Por dónde va lo tendido, si el servicio lo dice; si no, desde el inicio por su avance.
    const segments = segmentsOf(run, band, geometry.axis)
    return (
        <g data-kind="wire-run" data-id={run.id} data-state={run.state ?? ''} opacity={run.enabled === false ? 0.45 : 1}>
            <title>{wireRunTitle(run)}</title>
            <line x1={band.x} y1={band.y + LANE_HEIGHT} x2={band.x} y2={geometry.messengerY} stroke={colors.stroke} strokeWidth={1}
                  strokeDasharray="2 3"/>
            <line x1={band.x + band.width} y1={band.y + LANE_HEIGHT} x2={band.x + band.width} y2={geometry.messengerY} stroke={colors.stroke}
                  strokeWidth={1} strokeDasharray="2 3"/>
            <rect x={band.x} y={band.y} width={band.width} height={LANE_HEIGHT} rx={6} fill="#f1f3f5" stroke={colors.stroke} strokeWidth={1.5}/>
            {segments === null
                ? filled > 0 && <rect x={band.x} y={band.y} width={filled} height={LANE_HEIGHT} rx={6} fill={colors.fill}/>
                : segments.map((segment) => (
                    <rect key={segment.x} data-kind="wire-run-segment" data-state={segment.state ?? ''} data-assumed={segment.assumed ? 'true' : 'false'}
                          x={segment.x} y={band.y + 1} width={segment.width} height={LANE_HEIGHT - 2} fill={colorsOf(segment.state).fill}
                          opacity={segment.assumed ? 0.55 : 1}/>
                ))}
            <text {...TEXT.band} x={band.x + band.width / 2} y={band.y + 15}>
                {band.width < 96 ? run.code : `${run.code} · ${ratioText(run.ratio)}`}
            </text>
        </g>
    )
}

function Span({span, from, to, fromX, toX, geometry}) {
    if (fromX === undefined || toX === undefined) {
        return null
    }
    const none = MAP_STATE.parse(span.state) === null
    const colors = colorsOf(span.state)
    const dash = none ? '5 5' : undefined
    // La catenaria como es: la rígida es una barra, la tranviaria no lleva sustentador ni péndolas.
    const shape = spanShape(span)
    return (
        <g data-kind="span" data-index={span.index} data-state={span.state ?? ''} data-system={span.system ?? ''}>
            <title>{spanTitle(span, from, to)}</title>
            {shape === 'FLEXIBLE' && (
                <path d={messengerPath(fromX, toX, geometry.messengerY)} fill="none" stroke={colors.stroke} strokeWidth={2} strokeDasharray={dash}/>
            )}
            {shape === 'RIGID' ? (
                <rect data-kind="rigid-bar" x={Math.min(fromX, toX)} y={geometry.contactY - 5} width={Math.abs(toX - fromX)} height={7} rx={1.5}
                      fill={colors.fill === 'none' ? STATE_COLORS.PENDING.fill : colors.fill} stroke={colors.stroke} strokeWidth={1.5}/>
            ) : (
                <line x1={fromX} y1={geometry.contactY} x2={toX} y2={geometry.contactY} stroke={colors.stroke} strokeWidth={2.5}
                      strokeDasharray={dash}/>
            )}
            {!none && shape === 'FLEXIBLE' && dropperXs(fromX, toX).map((dropper) => (
                <line key={dropper.x} x1={dropper.x} y1={geometry.messengerY + dropper.drop} x2={dropper.x} y2={geometry.contactY}
                      stroke={colors.stroke} strokeWidth={1}/>
            ))}
            {/* Un rectángulo que no se ve, para que todo el vano diga su título y no solo sus hilos. */}
            <rect x={fromX} y={geometry.messengerY} width={toX - fromX} height={geometry.contactY - geometry.messengerY} fill="transparent"/>
            {span.lengthM !== null && span.lengthM !== undefined && Math.abs(toX - fromX) >= 44 && (
                <text {...TEXT.span} x={(fromX + toX) / 2} y={geometry.groundY + 62}>{quantityText(span.lengthM, 'METRE')}</text>
            )}
        </g>
    )
}

function Pole({pole, x, labelled, geometry}) {
    const {poleTop, messengerY, contactY, groundY} = geometry
    const mast = x - MAST_OFFSET
    const foundation = pole.parts?.FOUNDATION
    const cantilevers = cantileversOf(pole)
    const mastColors = colorsOf(pole.parts?.POLE?.state)
    if (pole.rigid) {
        // Un soporte de catenaria rígida cuelga del techo del túnel: ni poste ni ménsula.
        const fill = mastColors.fill === 'none' ? STATE_COLORS.PENDING.fill : mastColors.fill
        return (
            <g data-kind="pole" data-rigid="true" data-id={pole.id} data-state={pole.state ?? ''} opacity={pole.enabled === false ? 0.45 : 1}>
                <title>{poleTitle(pole)}</title>
                <rect x={x - 16} y={poleTop - 4} width={32} height={5} rx={1} fill="#adb5bd"/>
                <rect data-part="POLE" data-state={pole.parts?.POLE?.state ?? ''} x={x - 3} y={poleTop + 1} width={6} height={contactY - poleTop - 6}
                      rx={1} fill={fill} stroke={mastColors.stroke} strokeWidth={1.5}/>
                {labelled && <text {...TEXT.code} x={x} y={groundY + 30}>{pole.code}</text>}
                {labelled && pole.kp !== null && pole.kp !== undefined && <text {...TEXT.kp} x={x} y={groundY + 44}>{formatKp(pole.kp)}</text>}
            </g>
        )
    }
    return (
        <g data-kind="pole" data-id={pole.id} data-state={pole.state ?? ''} opacity={pole.enabled === false ? 0.45 : 1}>
            <title>{poleTitle(pole)}</title>
            {pole.anchorage && (
                <g data-kind="anchorage">
                    <line x1={mast} y1={poleTop + 6} x2={mast - 22} y2={groundY} stroke="#868e96" strokeWidth={1.5}/>
                    <rect x={mast - 27} y={groundY - 1} width={10} height={8} rx={1.5} fill="#868e96"/>
                </g>
            )}
            {foundation && (
                <rect data-part="FOUNDATION" data-state={foundation.state} x={mast - 10} y={groundY - 2} width={20} height={15} rx={2}
                      fill={colorsOf(foundation.state).fill} stroke={colorsOf(foundation.state).stroke} strokeWidth={1.5}/>
            )}
            <rect data-part="POLE" data-state={pole.parts?.POLE?.state ?? ''} x={mast - 3} y={poleTop} width={6} height={groundY - poleTop - 2} rx={1}
                  fill={mastColors.fill === 'none' ? STATE_COLORS.PENDING.fill : mastColors.fill}
                  stroke={mastColors.stroke} strokeWidth={1.5}/>
            {pole.portal && (
                <rect data-kind="portal" x={mast - 6} y={poleTop - 7} width={MAST_OFFSET + 22} height={5} rx={1}
                      fill={mastColors.fill === 'none' ? STATE_COLORS.PENDING.fill : mastColors.fill} stroke={mastColors.stroke} strokeWidth={1.5}/>
            )}
            {cantilevers.map((cantilever, index) => {
                // Las de un mismo poste, una detrás de otra a lo largo de la vía: la primera en su eje.
                const tip = x + index * CANTILEVER_STEP
                const state = cantilever.part?.state ?? null
                return (
                    <g key={cantilever.id} data-part="CANTILEVER" data-state={state ?? ''} fill="none" stroke={colorsOf(state).stroke}
                       strokeWidth={2.5} strokeLinecap="round" opacity={cantilever.enabled ? 1 : 0.45}>
                        <path d={`M${mast} ${messengerY + 4} L${tip + 3} ${messengerY}`}/>
                        <path d={`M${mast} ${contactY + 8} L${tip - 1} ${messengerY + 1}`}/>
                        <path d={`M${mast} ${contactY} L${tip + 3} ${contactY}`}/>
                        {index > 0 && <circle cx={tip} cy={messengerY} r={2} fill="#495057" stroke="none"/>}
                        {index > 0 && <circle cx={tip} cy={contactY} r={2} fill="#495057" stroke="none"/>}
                    </g>
                )
            })}
            {cantilevers.length > 1 && (
                <text data-kind="cantilever-count" {...TEXT.device} textAnchor="start" x={x + (cantilevers.length - 1) * CANTILEVER_STEP + 7}
                      y={messengerY - 7}>
                    {`×${cantilevers.length}`}
                </text>
            )}
            <circle cx={x} cy={messengerY} r={2.5} fill="#495057"/>
            <circle cx={x} cy={contactY} r={2.5} fill="#495057"/>
            {labelled && <text {...TEXT.code} x={x - MAST_OFFSET / 2} y={groundY + 30}>{pole.code}</text>}
            {labelled && pole.kp !== null && pole.kp !== undefined && <text {...TEXT.kp} x={x - MAST_OFFSET / 2} y={groundY + 44}>{formatKp(pole.kp)}</text>}
        </g>
    )
}

function Device({device, slot, x: at, geometry}) {
    if (at === null || at === undefined) {
        return null
    }
    const colors = colorsOf(device.part?.state)
    const fill = colors.fill === 'none' ? STATE_COLORS.PENDING.fill : colors.fill
    const common = {'data-kind': 'device', 'data-type': device.type, 'data-id': device.id, 'data-state': device.part?.state ?? '',
        opacity: device.enabled === false ? 0.45 : 1}
    if (device.type === 'SECTION_INSULATOR') {
        const x = at + slot * 14
        return (
            <g {...common}>
                <title>{deviceTitle(device)}</title>
                <rect x={x - 5} y={geometry.contactY - 7} width={10} height={14} rx={2} fill={fill} stroke={colors.stroke} strokeWidth={1.5}/>
                <text {...TEXT.device} x={x} y={geometry.contactY + 19}>{device.code}</text>
            </g>
        )
    }
    // Un seccionador: un rombo encima de la catenaria, sobre su poste o donde cae su kp.
    const x = at + (device.poleId ? 12 : 0)
    const y = geometry.poleTop - 14 - slot * 26
    return (
        <g {...common}>
            <title>{deviceTitle(device)}</title>
            <line x1={x} y1={y + 7} x2={x} y2={geometry.messengerY} stroke={colors.stroke} strokeWidth={1}/>
            <path d={`M${x} ${y - 7} L${x + 7} ${y} L${x} ${y + 7} L${x - 7} ${y} Z`} fill={fill} stroke={colors.stroke} strokeWidth={1.5}/>
            <text {...TEXT.device} x={x} y={y - 10}>{device.code}</text>
        </g>
    )
}
