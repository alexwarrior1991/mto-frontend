import {useId, useMemo} from 'react'
import {FONT_FAMILY} from '../../ui/brand.js'
import {
    BADGE_R, BEAM_DEPTH, FONT, FOUNDATION_DEPTH, FOUNDATION_HALF, profileDrawing, RAIL_HALF, RIGID, STRUCTURE, VAULT_DEPTH,
} from './profileDrawing.js'

/**
 * Lo más que se encoge el dibujo para caber en su caja: por debajo, la letra de las cotas no se leería en un móvil, y
 * la caja se desplaza en horizontal.
 */
const MIN_SCALE = 0.85

/** El halo blanco de un texto, como en el esquema de vía: lo que pasa por detrás no lo tacha. */
const HALO = Object.freeze({stroke: '#fff', strokeWidth: 3, paintOrder: 'stroke', strokeLinejoin: 'round'})

const STYLE = Object.freeze({
    ballast: {fill: '#e7e2d9', stroke: '#a8a29e', strokeWidth: 1},
    sleeper: {fill: '#adb5bd'},
    rail: {fill: '#495057'},
    axis: {stroke: '#78909c', strokeWidth: 1, strokeDasharray: '10 3 2 3'},
    ground: {stroke: '#8d6e63', strokeWidth: 1.2},
    foundation: {fill: '#eceff1', stroke: '#546e7a', strokeWidth: 1.2},
    pole: {fill: '#90a4ae', stroke: '#37474f', strokeWidth: 1.2},
    wall: {stroke: '#546e7a', strokeWidth: 1.2},
    plate: {fill: '#78909c', stroke: '#37474f', strokeWidth: 1},
    structure: {fill: '#fff', stroke: '#546e7a', strokeWidth: 1.2, strokeLinejoin: 'round'},
    lattice: {fill: 'none', stroke: '#546e7a', strokeWidth: 1},
    rod: {stroke: '#546e7a', strokeWidth: 1.4, strokeLinecap: 'round'},
    bar: {fill: '#90a4ae', stroke: '#37474f', strokeWidth: 1},
    insulator: {stroke: '#6d4c41', strokeWidth: 2, strokeLinecap: 'round'},
    dim: {stroke: '#37474f', strokeWidth: 1},
    text: {...HALO, fontFamily: FONT_FAMILY, fontSize: FONT, fill: '#263238'},
    badge: {fontFamily: FONT_FAMILY, fontSize: 10, fontWeight: 700, fill: '#fff', textAnchor: 'middle'},
})

/** El trazo de una pieza de la ménsula: continuo si sus datos vienen, a trazos si se supone. */
function tube(color, assumed, width = 2) {
    return {stroke: color, strokeWidth: width, strokeLinecap: 'round', ...(assumed ? {strokeDasharray: '6 4'} : {})}
}

/**
 * El dibujo de la sección de un perfil (dónde va cada cosa lo decide profileDrawing, para que ningún texto pise a
 * otro): la vía, lo que sujeta la catenaria (un poste, un pendolón colgado de un pórtico o de la bóveda de un túnel,
 * un soporte de muro o el soporte de la catenaria rígida), cada ménsula con su color y sus cotas. Ocupa el ancho de su caja
 * y conserva la proporción, sin encogerse por debajo de MIN_SCALE. Cada pieza lleva su detalle en un <title>.
 *
 * Todo texto del servicio se pinta como texto de React, que lo escapa: nada se convierte en HTML.
 *
 * @param {object} profile el perfil con la forma de su detalle
 */
export default function ProfileDrawing({profile}) {
    const layout = useMemo(() => profileDrawing(profile), [profile])
    const hatch = useId()
    const {width, height, X, Y, k} = layout
    const pole = poleShape(layout)
    return (
        <svg xmlns="http://www.w3.org/2000/svg" width="100%" viewBox={`0 0 ${width} ${height}`}
             style={{display: 'block', minWidth: Math.round(width * MIN_SCALE), maxWidth: Math.round(width * 1.4), height: 'auto', margin: '0 auto'}}
             data-width={width} data-height={height}
             role="img" aria-label={`Sección del perfil ${profile?.profileId ?? ''}`.trim()}>
            <defs>
                <pattern id={hatch} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                    <line x1="0" y1="0" x2="0" y2="6" stroke="#90a4ae" strokeWidth="1.2"/>
                </pattern>
            </defs>

            <g data-kind="track">
                <title>Vía: los dos carriles, las traviesas y el balasto</title>
                <polygon {...STYLE.ballast} points={[
                    [X(-1700), Y(-330)], [X(1700), Y(-330)], [X(2600), Y(-800)], [X(-2600), Y(-800)],
                ].map((point) => point.join(',')).join(' ')}/>
                <rect {...STYLE.sleeper} x={X(-1300)} y={Y(-150)} width={2600 * k} height={180 * k}/>
                {[-RAIL_HALF, RAIL_HALF].map((x) => (
                    <rect key={x} {...STYLE.rail} x={X(x) - 35 * k} y={Y(0)} width={Math.max(2, 70 * k)} height={150 * k}/>
                ))}
            </g>
            <line {...STYLE.axis} x1={X(0)} y1={Y(-800)} x2={X(0)} y2={Y(layout.topY)}>
                <title>Eje de la vía</title>
            </line>

            {pole}

            {layout.arms.map((arm) => (arm.rigid
                ? <RigidSupport key={arm.index} arm={arm} X={X} Y={Y} k={k}/>
                : <Cantilever key={arm.index} arm={arm} X={X} Y={Y}/>))}

            {layout.dimensions.map((dim) => <Dimension key={dim.key} dim={dim}/>)}

            {layout.badges.map((badge) => (
                <g key={badge.index} data-kind="badge">
                    <title>{`Ménsula ${badge.index + 1}`}</title>
                    <circle cx={badge.x} cy={badge.y} r={BADGE_R} fill={badge.color}/>
                    <text {...STYLE.badge} x={badge.x} y={badge.y + 3.5}>{badge.index + 1}</text>
                </g>
            ))}
        </svg>
    )

    /** La bóveda de un túnel: una banda rayada sobre su intradós, de borde a borde del dibujo. */
    function vault() {
        const steps = 24
        const xs = Array.from({length: steps + 1}, (_, i) => layout.geoLeft + (i / steps) * (layout.geoRight - layout.geoLeft))
        const inner = xs.map((x) => `${X(x)},${Y(layout.vaultY(x))}`)
        const outer = [...xs].reverse().map((x) => `${X(x)},${Y(layout.vaultY(x) + VAULT_DEPTH)}`)
        return (
            <g data-kind="vault">
                <title>Bóveda del túnel</title>
                <polygon points={[...inner, ...outer].join(' ')} fill="#fff"/>
                <polygon points={[...inner, ...outer].join(' ')} fill={`url(#${hatch})`}/>
                <polyline {...STYLE.wall} fill="none" points={inner.join(' ')}/>
            </g>
        )
    }

    /** El dintel de un pórtico: una celosía, de borde a borde del dibujo. */
    function beam() {
        const left = X(layout.geoLeft)
        const right = X(layout.geoRight)
        const bottom = Y(layout.structureY)
        const top = Y(layout.structureY + BEAM_DEPTH)
        const bays = Math.max(4, Math.round((right - left) / Math.max(8, bottom - top)))
        const step = (right - left) / bays
        const zigzag = Array.from({length: bays + 1}, (_, i) => `${left + i * step},${i % 2 === 0 ? bottom : top}`)
        return (
            <g data-kind="beam">
                <title>Dintel del pórtico</title>
                <rect {...STYLE.structure} x={left} y={top} width={right - left} height={bottom - top}/>
                <polyline {...STYLE.lattice} points={zigzag.join(' ')}/>
            </g>
        )
    }

    /**
     * Lo que sujeta la catenaria: el poste (un mástil con su macizo), el pendolón que cuelga del dintel de un pórtico
     * o de la bóveda de un túnel, el muro con su soporte o, en catenaria rígida, solo la bóveda (el soporte va con cada
     * hilo).
     */
    function poleShape({structure, tunnel, gauge, supportHeight, baseY, hingeY, topY, foundationBottom, tube}) {
        const G = gauge.drawn
        const assumed = gauge.assumed || layout.railToBase.assumed || supportHeight.assumed
        if (structure === STRUCTURE.RIGID) {
            return (
                <g data-kind="support" data-support="rigid">
                    <title>Catenaria rígida: colgada de la bóveda, sin poste ni ménsula</title>
                    {vault()}
                </g>
            )
        }
        if (tube) {
            const overhead = structure === STRUCTURE.TUNNEL
            return (
                <g data-kind="support" data-support={overhead ? 'tunnel-drop' : 'portal-drop'}>
                    <title>{overhead ? 'Pendolón colgado de la bóveda del túnel' : 'Pendolón colgado del dintel del pórtico'}</title>
                    <rect {...STYLE.pole} x={X(tube.x1)} y={Y(tube.to)} width={Math.max(3, (tube.x2 - tube.x1) * k)}
                          height={Y(tube.from) - Y(tube.to)} strokeDasharray={assumed ? '5 3' : undefined}/>
                    {overhead ? vault() : beam()}
                    <rect {...STYLE.plate} x={X(tube.x1 - 120)} y={Y(tube.to) - 1} width={Math.max(5, (tube.x2 - tube.x1 + 240) * k)}
                          height={Math.max(3, 70 * k)}/>
                </g>
            )
        }
        if (tunnel) {
            return (
                <g data-kind="support" data-support="tunnel">
                    <title>Soporte atornillado a un muro, por encima del carril</title>
                    <rect x={X(-G - 400)} y={Y(topY)} width={400 * k} height={Y(foundationBottom) - Y(topY)} fill={`url(#${hatch})`}/>
                    <line {...STYLE.wall} x1={X(-G)} y1={Y(topY)} x2={X(-G)} y2={Y(foundationBottom)}/>
                    <rect {...STYLE.plate} x={X(-G)} y={Y(hingeY)} width={Math.max(3, 120 * k)}
                          height={Math.max(3, (hingeY - baseY) * k)} strokeDasharray={assumed ? '4 3' : undefined}/>
                </g>
            )
        }
        return (
            <g data-kind="support" data-support="mast">
                <title>Poste y su macizo</title>
                <line {...STYLE.ground} x1={X(-G - 900)} y1={Y(baseY)} x2={X(-1800)} y2={Y(baseY)}/>
                <rect {...STYLE.foundation} x={X(-G - 150 - FOUNDATION_HALF)} y={Y(baseY)} width={2 * FOUNDATION_HALF * k} height={FOUNDATION_DEPTH * k}/>
                <rect {...STYLE.pole} x={X(-G - 300)} y={Y(topY)} width={300 * k} height={Y(baseY) - Y(topY)}
                      strokeDasharray={assumed ? '5 3' : undefined}/>
            </g>
        )
    }
}

/** Una ménsula: el tubo, el tirante, el tubo de atirantado, su péndola, el brazo y los dos hilos. */
function Cantilever({arm, X, Y}) {
    const {color, cantilever} = arm
    const assumed = arm.cw.assumed || arm.system.assumed
    const line = (a, b, style) => <line {...style} x1={X(a.x)} y1={Y(a.y)} x2={X(b.x)} y2={Y(b.y)}/>
    const type = cantilever.cantileverType?.code
    const steadyArmType = cantilever.steadyArm?.steadyArmType?.code
    return (
        <g data-kind="cantilever" data-index={arm.index}>
            <title>{[`Ménsula ${arm.index + 1}`, type].filter(Boolean).join(' · ')}</title>
            {line(arm.hinge, arm.bracketEnd, tube(color, assumed, 2.4))}
            {line(arm.upperHinge, arm.stayEnd, tube(color, assumed, 1.6))}
            {line(arm.registration.from, arm.registration.to, tube(color, assumed || arm.stagger.assumed, 2))}
            {arm.dropper && (
                <line {...tube(color, assumed, 1.2)} x1={X(arm.dropper.x)} y1={Y(arm.dropper.from)} x2={X(arm.dropper.x)} y2={Y(arm.dropper.to)}/>
            )}
            <g data-kind="steady-arm">
                <title>{arm.withSteadyArm
                    ? ['Brazo de atirantado', steadyArmType, cantilever.steadyArm?.length ? `${cantilever.steadyArm.length} mm` : null]
                        .filter(Boolean).join(' · ')
                    : 'Sin brazo de atirantado'}</title>
                {line(arm.root, arm.contact, tube(color, arm.withSteadyArm && arm.length?.assumed, 2.4))}
            </g>
            {[arm.hinge, arm.upperHinge, {x: arm.registration.from.x, y: arm.registration.from.y}].map((point, i) => (
                <circle key={i} cx={X(point.x)} cy={Y(point.y)} r={2.5} fill="#fff" stroke={color} strokeWidth={1.4}/>
            ))}
            <g data-kind="messenger">
                <title>Sustentador</title>
                <circle cx={X(arm.messenger.x)} cy={Y(arm.messenger.y)} r={4.5} fill={color}/>
            </g>
            <g data-kind="contact-wire">
                <title>Hilo de contacto</title>
                <circle cx={X(arm.contact.x)} cy={Y(arm.contact.y)} r={4} fill="#fff" stroke={color} strokeWidth={2}/>
            </g>
        </g>
    )
}

/**
 * El soporte de catenaria rígida de un hilo: las dos varillas que cuelgan de la bóveda, el travesaño, el aislador y
 * el carril conductor, con el hilo de contacto en su boca. Sin sustentador.
 */
function RigidSupport({arm, X, Y, k}) {
    const {color, cantilever} = arm
    const assumed = arm.cw.assumed
    const dash = assumed ? {strokeDasharray: '5 3'} : {}
    const type = cantilever.cantileverType?.code
    const railWidth = Math.max(7, RIGID.railWidth * k)
    const x = X(arm.contact.x)
    const insulatorTop = Y(arm.bar.y)
    const insulatorBottom = Y(arm.railTop)
    const discs = [0.25, 0.5, 0.75].map((t) => insulatorTop + t * (insulatorBottom - insulatorTop))
    return (
        <g data-kind="rigid-support" data-index={arm.index}>
            <title>{[`Soporte de catenaria rígida ${arm.index + 1}`, type].filter(Boolean).join(' · ')}</title>
            {arm.rods.map((rod) => (
                <line key={rod.x} {...STYLE.rod} {...dash} x1={X(rod.x)} y1={Y(rod.to)} x2={X(rod.x)} y2={Y(rod.from)}/>
            ))}
            <rect {...STYLE.bar} {...dash} x={X(arm.bar.x1)} y={Y(arm.bar.y + RIGID.barDepth)} width={(arm.bar.x2 - arm.bar.x1) * k}
                  height={Math.max(3, RIGID.barDepth * k)}/>
            <g data-kind="insulator">
                <title>Aislador</title>
                <line {...STYLE.insulator} strokeWidth={1.4} x1={x} y1={insulatorTop} x2={x} y2={insulatorBottom}/>
                {discs.map((y) => <line key={y} {...STYLE.insulator} x1={x - 6} y1={y} x2={x + 6} y2={y}/>)}
            </g>
            <g data-kind="conductor-rail">
                <title>Carril conductor</title>
                <rect x={x - railWidth / 2} y={insulatorBottom} width={railWidth} height={Math.max(11, RIGID.railHeight * k)}
                      fill={color} fillOpacity={assumed ? 0.35 : 0.9} stroke={color} strokeWidth={1} {...dash}/>
            </g>
            <g data-kind="contact-wire">
                <title>Hilo de contacto</title>
                <circle cx={x} cy={Y(arm.contact.y)} r={3.5} fill="#fff" stroke={color} strokeWidth={2}/>
            </g>
        </g>
    )
}

/** Una cota: su línea con dos topes y su texto. */
function Dimension({dim}) {
    const color = dim.color ?? '#37474f'
    const style = {...STYLE.dim, stroke: color}
    const label = dim.label
    return (
        <g data-kind="dimension" data-dim={dim.key}>
            <title>{`${dim.title}: ${dim.text}`}</title>
            {dim.extensions.map((line, i) => (
                <line key={i} stroke={color} strokeWidth={0.6} strokeDasharray="2 3" opacity={0.7}
                      x1={line.x1} y1={line.y1} x2={line.x2} y2={line.y2}/>
            ))}
            {dim.orientation === 'vertical'
                ? (
                    <>
                        <line {...style} x1={dim.x} y1={dim.y1} x2={dim.x} y2={dim.y2}/>
                        <line {...style} x1={dim.x - 4} y1={dim.y1} x2={dim.x + 4} y2={dim.y1}/>
                        <line {...style} x1={dim.x - 4} y1={dim.y2} x2={dim.x + 4} y2={dim.y2}/>
                    </>
                )
                : (
                    <>
                        <line {...style} x1={dim.x1} y1={dim.y} x2={dim.x2} y2={dim.y}/>
                        <line {...style} x1={dim.x1} y1={dim.y - 4} x2={dim.x1} y2={dim.y + 4}/>
                        <line {...style} x1={dim.x2} y1={dim.y - 4} x2={dim.x2} y2={dim.y + 4}/>
                    </>
                )}
            <text {...STYLE.text} fill={color} x={label.x} y={label.y} textAnchor={label.anchor}>{label.text}</text>
        </g>
    )
}
