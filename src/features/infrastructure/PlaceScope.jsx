import {Group, SegmentedControl} from '@mantine/core'
import {ReferenceSelect} from './ReferencePickers.jsx'

const SCOPES = [{value: 'all', label: 'Global'}, {value: 'package', label: 'Por paquete'}, {value: 'track', label: 'Por vía'}]

/**
 * De qué se mira un panel: todo, un paquete o una vía. Pasar a uno elige el primero, y desde ahí se cambia; lo demás que se
 * elija (el periodo) va detrás.
 *
 * @param selection lo elegido, con los ids como texto: `packageId` y `trackId`
 */
export default function PlaceScope({names, selection, onSelect, children}) {
    const {packageId, trackId} = selection
    const scope = trackId !== null ? 'track' : packageId !== null ? 'package' : 'all'
    const tracks = packageId === null ? names.trackOptions : names.trackOptionsIn(Number(packageId))
    const firstTrackOf = (id) => (id === null ? null : names.trackOptionsIn(Number(id))[0]?.value ?? null)
    const choose = (next) => {
        const chosen = next === 'all' ? null : packageId ?? names.packageOptions[0]?.value ?? null
        onSelect({packageId: chosen, trackId: next === 'track' ? trackId ?? firstTrackOf(chosen) : null})
    }
    return (
        <Group align="flex-end" gap="sm">
            <SegmentedControl aria-label="Ámbito" value={scope} onChange={choose} data={SCOPES}/>
            {scope !== 'all' && (
                <ReferenceSelect label="Paquete" placeholder="Todos" w={220} options={names.packageOptions} value={packageId}
                                 onChange={(next) => onSelect({packageId: next, trackId: scope === 'track' ? firstTrackOf(next) : null})}/>
            )}
            {scope === 'track' && (
                <ReferenceSelect label="Vía" placeholder="Todas las del paquete" w={240} options={tracks} value={trackId}
                                 onChange={(next) => onSelect({trackId: next})}/>
            )}
            {children}
        </Group>
    )
}
