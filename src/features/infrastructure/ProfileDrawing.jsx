import {useId, useMemo} from 'react'
import {FONT_FAMILY} from '../../ui/brand.js'
import {BADGE_R, FONT, FOUNDATION_DEPTH, FOUNDATION_HALF, profileDrawing, RAIL_HALF} from './profileDrawing.js'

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
 * otro): la vía, el poste o el soporte de túnel, cada ménsula con su color y sus cotas. Ocupa el ancho de su caja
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

            {layout.arms.map((arm) => <Cantilever key={arm.index} arm={arm} X={X} Y={Y}/>)}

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

    /** El poste (un mástil con su macizo) o, con la base por encima del carril, el muro con su soporte. */
    function poleShape({tunnel, gauge, supportHeight, baseY, hingeY, topY, foundationBottom}) {
        const G = gauge.drawn
        const assumed = gauge.assumed || layout.railToBase.assumed || supportHeight.assumed
        if (tunnel) {
            return (
                <g data-kind="support" data-support="tunnel">
                    <title>Soporte de túnel o de muro, por encima del carril</title>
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
