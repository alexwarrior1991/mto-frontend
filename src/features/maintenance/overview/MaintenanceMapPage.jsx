import {Button, Center, Group, Loader, SegmentedControl, Select, Stack, Text, Title} from '@mantine/core'
import {IconRefresh, IconSearch} from '@tabler/icons-react'
import {useMemo, useState} from 'react'
import {useSearchParams} from 'react-router'
import {downloadMaintenanceMap} from '../../../api/maintenance/overview.js'
import {Card} from '../../../ui/dashboard/charts.jsx'
import {Downloads} from '../../../ui/dashboard/controls.jsx'
import {periodText} from '../../../ui/dashboard/period.js'
import {errorMessage} from '../../../ui/errors/messages.js'
import {trackOfPackage} from '../../infrastructure/placeNames.js'
import {useConfigurationNames} from '../../infrastructure/useConfigurationNames.js'
import {countText} from '../maintenanceTexts.js'
import MaintenanceGeoMap from './MaintenanceGeoMap.jsx'
import {MapFilters, MapScope} from './MapFilters.jsx'
import './overview.css'
import {namedMap} from './overviewNames.js'
import {ALL_PACKAGES, GEO_VIEW, hasFilters, mapFilter, mapParams, readMapSelection, TRACKS_VIEW} from './overviewSelection.js'
import TrackRibbons from './TrackRibbons.jsx'
import TrackStretch from './TrackStretch.jsx'
import {firstPlaceOf, stretchAround} from './trackStretch.js'
import {useMaintenanceMap, useTrackDetail} from './useOverview.js'

/**
 * mantenimiento/mapa: el mantenimiento sobre las vías (el port de MaintenanceMapView). Arriba, una cinta por vía con el estado
 * de cada poste y sus defectos; abajo, un trozo dibujado como en el esquema de la vía. En «Cartográfico», lo mismo sobre el
 * mapa de verdad. Todo sale de GET /reports/map, y lo que se mira y lo que se busca viaja en la URL.
 *
 * Sin paquete en la URL se abre por el primero, y «Todos los paquetes» se elige.
 */
export default function MaintenanceMapPage({title, config}) {
    const [params, setParams] = useSearchParams()
    const names = useConfigurationNames({tracks: true, stations: true})
    const requested = readMapSelection(params)
    const opensAt = names.readsConfiguration ? names.packageOptions[0]?.value ?? null : ALL_PACKAGES
    const selection = {...requested, packageId: requested.packageId ?? (requested.trackIds.length > 0 ? ALL_PACKAGES : opensAt)}
    const filter = mapFilter(selection)
    const map = useMaintenanceMap(filter, selection.packageId !== null)
    const select = (change) => setParams(mapParams({...selection, ...change}), {flushSync: true})
    const data = useMemo(() => map.data && namedMap(map.data, names), [map.data, names])

    return (
        <Stack gap="md">
            <Group justify="space-between" align="flex-end">
                <div>
                    <Title order={2}>{title}</Title>
                    {data && <Text size="sm" c="dimmed" aria-label="Resumen del mapa">{summaryOf(data, selection)}</Text>}
                </div>
                <Group gap="xs">
                    <Downloads what="el mapa" disabled={!data} download={(format) => downloadMaintenanceMap(filter, format)}/>
                    <Button variant="default" leftSection={<IconRefresh size={16}/>} loading={map.isFetching} onClick={() => void map.refetch()}>Actualizar</Button>
                </Group>
            </Group>
            <Group align="flex-end" gap="sm">
                <SegmentedControl aria-label="Vista" value={selection.view} onChange={(view) => select({view})}
                                  data={[{value: TRACKS_VIEW, label: 'Vías'}, {value: GEO_VIEW, label: 'Cartográfico'}]}/>
                <MapScope names={names} selection={selection} onSelect={select}/>
            </Group>
            <MapFilters names={names} selection={selection} onSelect={select}/>
            {map.isError && !data && <Text role="alert">No se ha podido leer el mapa: {errorMessage(map.error)}</Text>}
            {!data && !map.isError && <Center py="xl"><Loader aria-label="Leyendo el mapa"/></Center>}
            {data && data.tracks.length === 0 && <Text>No hay nada que revisar aquí: los activos llegan de Infraestructura.</Text>}
            {data && data.tracks.length > 0 && (selection.view === GEO_VIEW
                ? <MaintenanceGeoMap map={data} filter={filter} names={names} tiles={config?.mapTiles ?? null}/>
                : <TracksView tracks={data.tracks} readsConfiguration={names.readsConfiguration}/>)}
        </Stack>
    )
}

/** Las cintas de todas las vías y el trozo de una. Lo que se mira de cerca es de la pantalla: no viaja en la URL. */
function TracksView({tracks, readsConfiguration}) {
    const [focus, setFocus] = useState(null)
    const drawable = useMemo(() => tracks.filter((track) => track.poles.length > 0), [tracks])
    const track = tracks.find((candidate) => focus !== null && sameTrack(candidate, focus)) ?? defaultTrack(drawable) ?? tracks[0]
    const isFocused = focus !== null && sameTrack(track, focus)
    const position = isFocused && focus.position !== null ? focus.position : firstPlaceOf(track)
    const total = track.poles.length
    const stretch = useMemo(() => stretchAround(position, total), [position, total])
    const detail = useTrackDetail(track.trackId, readsConfiguration)
    const look = (next, at, assetId = null) => setFocus({executionPackageId: next.executionPackageId, trackId: next.trackId, position: at, assetId})
    return (
        <>
            <Card title="Vías" hint="Cada cinta es una vía, poste a poste; encima, sus defectos. Pulsa donde quieras para verlo de cerca."
                  actions={<PlaceSearch tracks={tracks} onFind={look}/>}>
                <TrackRibbons tracks={tracks} focus={{trackId: track.trackId, ...stretch}} onPick={look}/>
            </Card>
            <TrackStretch key={`${track.executionPackageId}/${track.trackId}`} track={track} schematic={detail.data} stretch={stretch} position={position}
                          selected={isFocused ? focus.assetId : null} onSelect={(assetId) => look(track, position, assetId)}
                          onMove={(next) => look(track, next, isFocused ? focus.assetId : null)}/>
        </>
    )
}

/** Un poste, un equipo o un defecto por su nombre: lleva el dibujo a su sitio y lo deja elegido. */
function PlaceSearch({tracks, onFind}) {
    const places = useMemo(() => placesOf(tracks), [tracks])
    return <Select aria-label="Buscar un poste o un defecto" placeholder="Buscar un poste o un defecto" w={280} searchable limit={30} value={null}
                   leftSection={<IconSearch size={16}/>} data={places.map(({value, label}) => ({value, label}))} nothingFoundMessage="Nada coincide"
                   onChange={(value) => {
                       const place = places.find((candidate) => candidate.value === value)
                       if (place) {
                           onFind(place.track, place.position, place.assetId)
                       }
                   }}/>
}

function placesOf(tracks) {
    return tracks.flatMap((track, trackIndex) => {
        const where = trackOfPackage(track)
        const place = (kind, id, name, position, assetId) => ({value: `${trackIndex}/${kind}/${id}`, label: `${name} · ${where}`, track, position: position ?? null, assetId})
        return [
            ...track.defects.map((defect) => place('defect', defect.id, defect.code, defect.position, defect.assetId)),
            ...track.poles.map((pole, index) => place('pole', pole.id, pole.name, index, pole.id)),
            ...track.equipment.map((item) => place('equipment', item.id, item.name, item.position, item.id)),
        ]
    })
}

const sameTrack = (one, other) => one.trackId === other.trackId && one.executionPackageId === other.executionPackageId

/** La que se dibuja al entrar: la primera con un defecto abierto de los que se buscan o, si no, la primera con algo que casa. */
function defaultTrack(tracks) {
    return tracks.find((track) => track.defects.some((defect) => defect.open && defect.matches))
        ?? tracks.find((track) => track.poles.some((pole) => pole.matches)) ?? tracks[0]
}

/** «120 de 480 activos · 12 defectos abiertos · 30 resueltos · del 01/01/2026 al 29/12/2026». */
function summaryOf(data, selection) {
    const {matching, total} = data
    const assets = hasFilters(selection) ? `${matching.assets} de ${countText(total.assets, 'activo', 'activos')}` : countText(total.assets, 'activo', 'activos')
    return [assets, countText(matching.checked, 'revisado', 'revisados'), countText(matching.openDefects, 'defecto abierto', 'defectos abiertos'),
        countText(matching.resolvedDefects, 'resuelto', 'resueltos'), periodText(data.from, data.to)].join(' · ')
}
