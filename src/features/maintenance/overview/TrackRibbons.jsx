import {CHECK_STATE} from '../../../api/maintenance/enums.js'
import {percentText} from '../../../ui/dashboard/chartMath.js'
import {stateColor} from './overviewColors.js'
import {trackOfPackage} from '../../infrastructure/placeNames.js'
import {pinsOf, poleAt, ribbonPercent, ribbonRuns} from './trackStretch.js'

const BAR_TOP = 18
const BAR_HEIGHT = 14
const PIN_Y = 8

/**
 * Todas las vías de un vistazo: una cinta por vía, un trozo por poste con el color de su estado, y encima sus defectos. Lo
 * que no casa con lo que se busca se atenúa. Pulsar una cinta lleva el dibujo de abajo a ese sitio, y la ventana dice cuál es.
 *
 * @param {object} focus la vía que se dibuja abajo y su trozo: {trackId, from, to}
 * @param {(track: object, position: number) => void} onPick
 */
export default function TrackRibbons({tracks, focus, onPick}) {
    return (
        <div className="mto-ov-ribbons" role="list" aria-label="Vías">
            {tracks.map((track) => <TrackRibbon key={`${track.executionPackageId}/${track.trackId}`} track={track}
                                                window={focus?.trackId === track.trackId ? focus : null} onPick={onPick}/>)}
        </div>
    )
}

function TrackRibbon({track, window, onPick}) {
    const name = trackOfPackage(track)
    const total = track.poles.length
    const pickAt = (event) => {
        const box = event.currentTarget.getBoundingClientRect()
        onPick(track, poleAt(box.width > 0 ? (event.clientX - box.left) / box.width : 0, total))
    }
    return (
        <div className="mto-ov-ribbon" role="listitem" data-selected={window !== null || undefined}>
            <button type="button" className="mto-ov-ribbon-name" title={name} aria-label={`Ver ${name}`} onClick={() => onPick(track, null)}>{name}</button>
            <div className="mto-ov-ribbon-bar">
                <svg role="img" aria-label={`${name}: ${percentText(track.ratio)} revisado, ${track.figures.openDefects} defectos abiertos`} onClick={pickAt}>
                    {ribbonRuns(track.poles).map((run) => (
                        <rect key={run.from} data-run={run.state} x={`${(run.from / total) * 100}%`} width={`${(run.count / total) * 100}%`} y={BAR_TOP} height={BAR_HEIGHT}
                              fill={stateColor(run.state)} opacity={run.matches ? undefined : 0.3}>
                            <title>{`${CHECK_STATE.label(run.state)}: ${run.count}`}</title>
                        </rect>
                    ))}
                    {window && <rect data-kind="window" x={`${(window.from / total) * 100}%`} width={`${((window.to - window.from) / total) * 100}%`} y={BAR_TOP - 3}
                                     height={BAR_HEIGHT + 6} rx={4} fill="none" stroke="#0a5531" strokeWidth={2}/>}
                    {pinsOf(track).map((pin) => (
                        <circle key={pin.key} data-kind="pin" cx={`${ribbonPercent(pin.position, total)}%`} cy={PIN_Y} r={4.5} fill={pin.open ? pin.color : '#fff'}
                                stroke={pin.color} strokeWidth={1.8} opacity={pin.matches ? undefined : 0.25}>
                            <title>{pin.label}</title>
                        </circle>
                    ))}
                </svg>
            </div>
            <span className="mto-ov-ribbon-note">{percentText(track.ratio)} · {track.figures.openDefects} abiertos</span>
        </div>
    )
}
