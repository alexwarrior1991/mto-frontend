import {FONT_FAMILY} from '../../ui/brand.js'

/** El radio de una marca. */
export const PIN_RADIUS = 7.5

/**
 * Una marca que se puede pulsar sobre algo del esquema (un defecto en el mapa de mantenimiento): llena si sigue abierto y
 * hueca si ya se resolvió, con su signo o cuántos hay. Es un botón: llega también con el teclado.
 *
 * @param {{color: string, ink: string, open: boolean, matches: boolean, text: string, label: string, assetId}} pin
 */
export function SchematicPin({pin, x, y, onPick}) {
    const pick = () => onPick?.(pin.assetId, {x, y})
    return (
        <g data-kind="pin" data-open={pin.open} role="button" tabIndex={0} aria-label={pin.label} style={{cursor: 'pointer'}}
           opacity={pin.matches ? undefined : 0.3} onClick={pick}
           onKeyDown={(event) => {
               if (event.key === 'Enter' || event.key === ' ') {
                   event.preventDefault()
                   pick()
               }
           }}>
            <title>{pin.label}</title>
            <circle cx={x} cy={y} r={PIN_RADIUS} fill={pin.open ? pin.color : '#fff'} stroke={pin.open ? '#fff' : pin.color} strokeWidth={pin.open ? 1.5 : 2}/>
            <text x={x} y={y + 3.4} textAnchor="middle" fontFamily={FONT_FAMILY} fontSize={9.5} fontWeight={700}
                  fill={pin.open ? pin.ink : '#263238'}>{pin.text}</text>
        </g>
    )
}
