import {Anchor, Button, Center, Group, Loader, Select, Stack, Text, Title} from '@mantine/core'
import {IconListDetails, IconRefresh} from '@tabler/icons-react'
import {Link, useSearchParams} from 'react-router'
import {MAP_STATE, WORK_STAGE} from '../../api/production/enums.js'
import {formatKp} from '../../api/production/values.js'
import DataTable from '../../ui/DataTable.jsx'
import {errorMessage} from '../../ui/errors/messages.js'
import {useConfigurationNames} from '../infrastructure/useConfigurationNames.js'
import PackageFilter from './PackageFilter.jsx'
import ProductionMap from './ProductionMap.jsx'
import {pendingOfRun, STATE_COLORS} from './productionMap.js'
import ProgressBar from './ProgressBar.jsx'
import {trackProgressPath} from './productionRoutes.js'
import {countText, join, quantityText, ratioText} from './productionTexts.js'
import {useProgressByTrack, useTrackMap} from './useProduction.js'

const PACKAGE_PARAM = 'executionPackageId'
const TRACK_PARAM = 'trackId'

/** Un id que llega en la URL: un entero, o nada. */
function idOf(value) {
    return value !== null && /^\d+$/.test(value) ? Number(value) : null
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
            <Text size="sm" c="dimmed">De cada poste: su macizo, su mástil y su ménsula. Pasa por encima para ver qué falta.</Text>
        </Group>
    )
}

/**
 * produccion/mapa: el mapa de producción (el port de ProductionMapView). Se elige un paquete y una de sus vías
 * (la primera, si no se dice otra) y se dibuja la vía con lo que lleva hecho: cada poste por partes, cada vano
 * con su tendido y cada cantón con su avance. El paquete y la vía viajan en la URL, para que el enlace lleve al
 * mismo mapa, también en el backoffice.
 *
 * Aquí no se calcula nada: qué vías hay y cuánto llevan lo da /progress/tracks, y el mapa, /tracks/{id}/map.
 * «Actualizar» lo vuelve a pedir; no se sondea.
 */
export default function ProductionMapPage({title}) {
    const [params, setParams] = useSearchParams()
    const names = useConfigurationNames({tracks: true})
    const packageId = idOf(params.get(PACKAGE_PARAM))
    const requested = idOf(params.get(TRACK_PARAM))
    const tracks = useProgressByTrack(packageId)
    const rows = tracks.data ?? []
    // Sin vía en la URL, la primera del paquete: el mapa nunca abre vacío si hay algo que enseñar.
    const trackId = requested ?? rows[0]?.trackId ?? null
    const map = useTrackMap(trackId)
    const data = map.data

    const choose = (nextPackage, nextTrack) => {
        const next = new URLSearchParams()
        if (nextPackage !== null) {
            next.set(PACKAGE_PARAM, String(nextPackage))
        }
        if (nextTrack !== null) {
            next.set(TRACK_PARAM, String(nextTrack))
        }
        setParams(next)
    }
    const options = rows.map((row) => ({value: String(row.trackId), label: `${names.trackName(row.trackId)} · ${ratioText(row.ratio)}`}))
    if (trackId !== null && !options.some((option) => option.value === String(trackId))) {
        options.unshift({value: String(trackId), label: names.trackName(trackId)})
    }
    const refresh = () => {
        void tracks.refetch()
        if (trackId !== null) {
            void map.refetch()
        }
    }

    const wireColumns = [
        {key: 'code', label: 'Cantón', render: (run) => run.code},
        {key: 'kp', label: 'KP', render: (run) => `${formatKp(run.startKp)} a ${formatKp(run.endKp)}`},
        {key: 'length', label: 'Longitud', render: (run) => quantityText(run.lengthM, 'METRE')},
        {key: 'progress', label: 'Avance', render: (run) => <ProgressBar ratio={run.ratio} label={`Avance del cantón ${run.code}`}/>},
        {key: 'state', label: 'Estado', render: (run) => MAP_STATE.label(run.state)},
        {key: 'pending', label: 'Falta', render: (run) => pendingOfRun(run).join(', ')},
    ]

    return (
        <Stack>
            <Title order={2}>{title}</Title>
            <Group align="flex-end" gap="sm">
                <PackageFilter names={names} value={packageId} onChange={(next) => choose(next, null)}/>
                <Select label="Vía" placeholder={tracks.isPending ? 'Cargando…' : 'Elige una vía'} w={320} searchable data={options}
                        value={trackId === null ? null : String(trackId)} nothingFoundMessage="Ninguna vía con algo que construir"
                        onChange={(next) => choose(packageId, next === null ? null : Number(next))}/>
                <Button variant="default" leftSection={<IconRefresh size={16}/>} loading={tracks.isFetching || map.isFetching} onClick={refresh}>
                    Actualizar
                </Button>
                {trackId !== null && (
                    <Button component={Link} to={trackProgressPath(trackId)} variant="default" leftSection={<IconListDetails size={16}/>}>
                        Detalle por actividad
                    </Button>
                )}
            </Group>
            {tracks.isError && rows.length === 0 && <Text role="alert">No se ha podido leer el avance por vía: {errorMessage(tracks.error)}</Text>}
            {trackId === null && !tracks.isPending && !tracks.isError && (
                <Text>Todavía no hay nada que construir{packageId === null ? '' : ' en este paquete'}: republica los perfiles en Trabajos.</Text>
            )}
            {trackId !== null && map.isPending && <Center py="xl"><Loader aria-label="Dibujando el mapa"/></Center>}
            {trackId !== null && map.isError && !data && (
                <Stack align="flex-start" gap="xs">
                    <Text role="alert">No se ha podido leer el mapa de la vía: {errorMessage(map.error)}</Text>
                    <Button leftSection={<IconRefresh size={16}/>} loading={map.isFetching} onClick={() => void map.refetch()}>Reintentar</Button>
                </Stack>
            )}
            {trackId !== null && data && (
                <>
                    <Text size="sm" aria-label="Resumen del mapa">
                        {join(names.trackName(trackId),
                            data.executionPackageId === null || data.executionPackageId === undefined ? null : `Paquete ${names.packageName(data.executionPackageId)}`,
                            countText((data.poles ?? []).length, 'poste', 'postes'), countText((data.spans ?? []).length, 'vano', 'vanos'),
                            countText((data.wireRuns ?? []).length, 'cantón', 'cantones'),
                            (data.devices ?? []).length > 0 ? countText(data.devices.length, 'equipo', 'equipos') : null)}
                    </Text>
                    <Group gap="lg" align="center">
                        <Text fw={600}>Avance de la vía</Text>
                        <ProgressBar ratio={data.ratio} label="Avance de la vía" w={320}/>
                    </Group>
                    <Group gap="xl" aria-label="Avance por fase">
                        {(data.stages ?? []).map((stage) => (
                            <Stack key={stage.stage} gap={2}>
                                <Text size="sm" fw={500}>{WORK_STAGE.label(stage.stage)}</Text>
                                <ProgressBar ratio={stage.ratio} label={`Avance de ${WORK_STAGE.label(stage.stage)}`} w={200}
                                             color={MAP_STATE.parse(stage.state) === 'DONE' ? 'green' : 'blue'}/>
                            </Stack>
                        ))}
                    </Group>
                    {(data.poles ?? []).length === 0
                        ? <Text>Esta vía no tiene postes que dibujar.</Text>
                        : (
                            <>
                                <Legend/>
                                <ProductionMap map={data} label={`Mapa de producción de ${names.trackName(trackId)}`}/>
                            </>
                        )}
                    <Title order={4}>Cantones</Title>
                    <DataTable ariaLabel="Cantones del mapa" columns={wireColumns} rows={data.wireRuns ?? []} rowKey={(run) => run.id}
                               emptyText="Esta vía no tiene cantones: se dan de alta en Producción > Cantones." minWidth={900}/>
                    <Text size="sm" c="dimmed">
                        Solo cuenta lo de un parte enviado o aprobado. El detalle, actividad por actividad, está en{' '}
                        <Anchor component={Link} to={trackProgressPath(trackId)} size="sm">la tira de la vía</Anchor>.
                    </Text>
                </>
            )}
        </Stack>
    )
}
