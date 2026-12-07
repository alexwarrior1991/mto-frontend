import {Anchor, Button, Center, Group, Loader, MultiSelect, Stack, Switch, Text, Title} from '@mantine/core'
import {IconRefresh, IconStack2} from '@tabler/icons-react'
import {useQueryClient} from '@tanstack/react-query'
import {Link, useSearchParams} from 'react-router'
import {MAP_STATE, WIRE_SYSTEM, WORK_STAGE, wireSystemOf} from '../../api/production/enums.js'
import {formatKp} from '../../api/production/values.js'
import DataTable from '../../ui/DataTable.jsx'
import {errorMessage} from '../../ui/errors/messages.js'
import {ReferenceSelect} from '../infrastructure/ReferencePickers.jsx'
import {useConfigurationNames} from '../infrastructure/useConfigurationNames.js'
import PackageFilter from './PackageFilter.jsx'
import ProductionMap from './ProductionMap.jsx'
import {frameOf, pendingOfRun, STATE_COLORS} from './productionMap.js'
import ProgressBar from './ProgressBar.jsx'
import {trackProgressPath} from './productionRoutes.js'
import {countText, join, quantityText, ratioText} from './productionTexts.js'
import {productionKey, useProgressByTrack, useTrackMaps} from './useProduction.js'

const PACKAGE_PARAM = 'executionPackageId'
const TRACK_PARAM = 'trackId'
const STATION_PARAM = 'stationId'
/** `align=kp`: las vías, alineadas por su KP y a la misma escala, en vez de con los postes a distancia uniforme. */
const ALIGN_PARAM = 'align'
/** Cuántas vías se dibujan juntas como mucho: cada una es su petición y su dibujo. */
export const MAX_TRACKS = 6

/** Un id que llega en la URL: un entero que un número guarda exacto, o nada. */
function idOf(value) {
    return value !== null && value !== undefined && /^\d{1,15}$/.test(value) ? Number(value) : null
}

/** Las vías de la URL, «7,8»: sin repetir, en su orden y sin pasar del tope. */
function idsOf(value) {
    const ids = []
    for (const part of (value ?? '').split(',')) {
        const id = idOf(part.trim())
        if (id !== null && !ids.includes(id)) {
            ids.push(id)
        }
    }
    return ids.slice(0, MAX_TRACKS)
}

function Legend() {
    const entries = [['Hecho', STATE_COLORS.DONE], ['En curso', STATE_COLORS.IN_PROGRESS], ['Pendiente', STATE_COLORS.PENDING]]
    return (
        <Group gap="md" aria-label="Leyenda">
            {entries.map(([label, colors]) => (
                <Group key={label} gap={6}>
                    <span aria-hidden="true" style={{display: 'inline-block', width: 14, height: 14, borderRadius: 3, background: colors.fill,
                        border: `1.5px solid ${colors.stroke}`}}/>
                    <Text size="sm">{label}</Text>
                </Group>
            ))}
            <Group gap={6}>
                <span aria-hidden="true" style={{display: 'inline-block', width: 22, borderTop: `2px dashed ${STATE_COLORS.NONE.stroke}`}}/>
                <Text size="sm">Vano sin cantón</Text>
            </Group>
            <Text size="sm" c="dimmed">De cada poste: su macizo, su mástil y sus ménsulas, una a una. Pasa por encima para ver qué falta.</Text>
        </Group>
    )
}

/**
 * El mapa de una vía con lo suyo encima y debajo: su resumen, su avance y el de cada fase, el dibujo y sus
 * cantones. Cada vía pide su mapa por separado, así que una que falla no deja sin dibujo a las demás.
 */
function TrackMapSection({trackId, names, map, frame}) {
    const data = map.data
    const trackName = names.trackName(trackId)
    const wireColumns = [
        {key: 'code', label: 'Cantón', render: (run) => run.code},
        {key: 'system', label: 'Sistema', render: (run) => WIRE_SYSTEM.label(wireSystemOf(run))},
        {key: 'kp', label: 'KP', render: (run) => `${formatKp(run.startKp)} a ${formatKp(run.endKp)}`},
        {key: 'length', label: 'Longitud', render: (run) => quantityText(run.lengthM, 'METRE')},
        {key: 'progress', label: 'Avance', render: (run) => <ProgressBar ratio={run.ratio} label={`Avance del cantón ${run.code}`}/>},
        {key: 'state', label: 'Estado', render: (run) => MAP_STATE.label(run.state)},
        {key: 'pending', label: 'Falta', render: (run) => pendingOfRun(run).join(', ')},
    ]
    return (
        <Stack gap="sm" component="section" aria-label={`Mapa de ${trackName}`}>
            <Group gap="md" align="center">
                <Title order={3}>{trackName}</Title>
                <Anchor component={Link} to={trackProgressPath(trackId)} size="sm" aria-label={`Detalle por actividad de ${trackName}`}>
                    Detalle por actividad
                </Anchor>
            </Group>
            {map.isPending && <Center py="xl"><Loader aria-label={`Dibujando el mapa de ${trackName}`}/></Center>}
            {map.isError && !data && (
                <Stack align="flex-start" gap="xs">
                    <Text>No se ha podido leer el mapa de la vía: {errorMessage(map.error)}</Text>
                    <Button leftSection={<IconRefresh size={16}/>} loading={map.isFetching} onClick={() => void map.refetch()}
                            aria-label={`Reintentar el mapa de ${trackName}`}>
                        Reintentar
                    </Button>
                </Stack>
            )}
            {data && (
                <>
                    <Text size="sm" aria-label={`Resumen del mapa de ${trackName}`}>
                        {join(data.executionPackageId === null || data.executionPackageId === undefined ? null : `Paquete ${names.packageName(data.executionPackageId)}`,
                            countText((data.poles ?? []).length, 'poste', 'postes'), countText((data.spans ?? []).length, 'vano', 'vanos'),
                            countText((data.wireRuns ?? []).length, 'cantón', 'cantones'),
                            (data.devices ?? []).length > 0 ? countText(data.devices.length, 'equipo', 'equipos') : null)}
                    </Text>
                    <Group gap="xl" align="flex-end" aria-label={`Avance por fase de ${trackName}`}>
                        <Stack gap={2}>
                            <Text size="sm" fw={600}>Avance de la vía</Text>
                            <ProgressBar ratio={data.ratio} label={`Avance de ${trackName}`} w={240}/>
                        </Stack>
                        {(data.stages ?? []).map((stage) => (
                            <Stack key={stage.stage} gap={2}>
                                <Text size="sm" fw={500}>{WORK_STAGE.label(stage.stage)}</Text>
                                <ProgressBar ratio={stage.ratio} label={`Avance de ${WORK_STAGE.label(stage.stage)} en ${trackName}`} w={180}/>
                            </Stack>
                        ))}
                    </Group>
                    {(data.poles ?? []).length === 0 && (data.wireRuns ?? []).length === 0
                        ? <Text>Esta vía no tiene postes ni cantones que dibujar.</Text>
                        : <ProductionMap map={data} frame={frame} label={`Mapa de producción de ${trackName}`}/>}
                    <DataTable ariaLabel={`Cantones de ${trackName}`} columns={wireColumns} rows={data.wireRuns ?? []} rowKey={(run) => run.id}
                               emptyText="Esta vía no tiene cantones: se dan de alta en Producción > Cantones." minWidth={900}/>
                </>
            )}
        </Stack>
    )
}

/**
 * produccion/mapa: el mapa de producción (el port de ProductionMapView). Se elige un paquete y una o varias de
 * sus vías (la primera, si no se dice otra) y se dibuja cada una con lo que lleva hecho, una debajo de otra y a
 * la misma escala: las vías contiguas de una estación o de una doble vía se ven juntas. Con una estación elegida
 * se dibujan todas las suyas, y «Alinear por KP» las pone a escala y con el mismo origen. El paquete, la estación,
 * las vías y la alineación viajan en la URL (`?executionPackageId=4&stationId=2&trackId=7,8&align=kp`), para que el
 * enlace lleve al mismo mapa, también en el backoffice.
 *
 * Aquí no se calcula nada: qué vías hay y cuánto llevan lo da /progress/tracks, y cada mapa, /tracks/{id}/map.
 * «Actualizar» los vuelve a pedir; no se sondea.
 */
export default function ProductionMapPage({title}) {
    const [params, setParams] = useSearchParams()
    const queryClient = useQueryClient()
    const names = useConfigurationNames({tracks: true, stations: true})
    const packageId = idOf(params.get(PACKAGE_PARAM))
    const stationId = idOf(params.get(STATION_PARAM))
    const byKp = params.get(ALIGN_PARAM) === 'kp'
    const requested = idsOf(params.get(TRACK_PARAM))
    const tracks = useProgressByTrack(packageId, stationId)
    const rows = tracks.data ?? []
    // Sin vías en la URL: la primera del paquete, o todas las de la estación, que es para lo que se elige.
    const trackIds = requested.length > 0 ? requested : rows.slice(0, stationId === null ? 1 : MAX_TRACKS).map((row) => row.trackId)
    const maps = useTrackMaps(trackIds)
    const loaded = maps.map((map) => map.data).filter(Boolean)
    // Alineadas por KP comparten marco: el mismo origen y la misma escala, con lo que se haya leído hasta ahora.
    const frame = byKp ? frameOf(loaded) : null

    const choose = ({nextPackage = packageId, nextStation = stationId, nextTracks = requested, nextByKp = byKp}) => {
        const next = new URLSearchParams()
        if (nextPackage !== null) {
            next.set(PACKAGE_PARAM, String(nextPackage))
        }
        if (nextStation !== null) {
            next.set(STATION_PARAM, String(nextStation))
        }
        if (nextTracks.length > 0) {
            next.set(TRACK_PARAM, nextTracks.join(','))
        }
        if (nextByKp) {
            next.set(ALIGN_PARAM, 'kp')
        }
        setParams(next)
    }
    const options = rows.map((row) => ({value: String(row.trackId), label: `${names.trackName(row.trackId)} · ${ratioText(row.ratio)}`}))
    for (const id of trackIds) {
        if (!options.some((option) => option.value === String(id))) {
            options.push({value: String(id), label: names.trackName(id)})
        }
    }
    const stationOptions = packageId === null ? names.stationOptions : names.stationOptionsIn(packageId)
    const refresh = () => {
        void tracks.refetch()
        void queryClient.invalidateQueries({queryKey: productionKey('progress', 'map')})
    }

    return (
        <Stack>
            <Title order={2}>{title}</Title>
            <Group align="flex-end" gap="sm">
                <PackageFilter names={names} value={packageId} onChange={(next) => choose({nextPackage: next, nextStation: null, nextTracks: []})}/>
                <ReferenceSelect label="Estación" placeholder="Todas" w={240} options={stationOptions}
                                 value={stationId === null ? null : String(stationId)}
                                 onChange={(next) => choose({nextStation: next === null || next === '' ? null : Number(next), nextTracks: []})}/>
                <MultiSelect label="Vías" placeholder={tracks.isPending ? 'Cargando…' : trackIds.length === 0 ? 'Elige una o varias vías' : undefined}
                             description={`Hasta ${MAX_TRACKS}, una debajo de otra`} w={420} searchable data={options} maxValues={MAX_TRACKS}
                             value={trackIds.map(String)} nothingFoundMessage="Ninguna vía con algo que construir"
                             onChange={(next) => choose({nextTracks: next.map(Number)})}/>
                {rows.length > 1 && (
                    <Button variant="default" leftSection={<IconStack2 size={16}/>}
                            onClick={() => choose({nextTracks: rows.slice(0, MAX_TRACKS).map((row) => row.trackId)})}>
                        {stationId !== null ? 'Todas las de la estación' : packageId === null ? 'Ver todas juntas' : 'Todas las del paquete'}
                    </Button>
                )}
                <Button variant="default" leftSection={<IconRefresh size={16}/>} loading={tracks.isFetching} onClick={refresh}>
                    Actualizar
                </Button>
                <Switch label="Alinear por KP" description="A escala, para comparar vías" checked={byKp}
                        onChange={(event) => choose({nextByKp: event.currentTarget.checked})}/>
            </Group>
            {tracks.isError && rows.length === 0 && <Text role="alert">No se ha podido leer el avance por vía: {errorMessage(tracks.error)}</Text>}
            {trackIds.length === 0 && !tracks.isPending && !tracks.isError && (
                <Text>
                    Todavía no hay nada que construir{stationId !== null ? ' en esta estación' : packageId === null ? '' : ' en este paquete'}:
                    {' '}republica los perfiles en Trabajos.
                </Text>
            )}
            {trackIds.length > 0 && <Legend/>}
            {trackIds.map((trackId, index) => <TrackMapSection key={trackId} trackId={trackId} names={names} map={maps[index]} frame={frame}/>)}
            {trackIds.length > 0 && (
                <Text size="sm" c="dimmed">
                    Solo cuenta lo de un parte enviado o aprobado. El detalle, actividad por actividad, está en la tira de cada vía.
                </Text>
            )}
        </Stack>
    )
}
