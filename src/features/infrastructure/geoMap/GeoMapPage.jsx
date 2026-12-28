import {
    ActionIcon, Alert, Box, Button, Center, Group, Loader, MultiSelect, SegmentedControl, Select, Stack, Switch, Text, Title, Tooltip,
    UnstyledButton,
} from '@mantine/core'
import {IconDownload, IconFocusCentered, IconInfoCircle, IconMap2, IconRefresh} from '@tabler/icons-react'
import {useMutation, useQueryClient} from '@tanstack/react-query'
import {useCallback, useMemo, useRef, useState} from 'react'
import {Link, useNavigate, useSearchParams} from 'react-router'
import {downloadTracksMapKml} from '../../../api/configuration/masters.js'
import {MAP_STATE} from '../../../api/production/enums.js'
import {formatKp} from '../../../api/production/values.js'
import {P} from '../../../auth/permissions.js'
import {useSession} from '../../../auth/sessionContext.js'
import {errorMessage} from '../../../ui/errors/messages.js'
import {trackMapPath} from '../../links.js'
import {STATE_COLORS} from '../../production/productionMap.js'
import {ratioText} from '../../production/productionTexts.js'
import {productionKey} from '../../production/useProduction.js'
import {kindLabel} from '../accessPointKinds.js'
import ProfileSheetModal from '../ProfileSheetModal.jsx'
import {ReferenceSelect, ReferencesMultiSelect} from '../ReferencePickers.jsx'
import {useReferenceCatalog} from '../useMasters.js'
import GeoMap from './GeoMap.jsx'
import {buildGeoMapModel, COLOR_BY_PROGRESS, COLOR_BY_TRACK, PROGRESS_READY} from './geoMapModel.js'
import {useGeoMap, useTrackProgressMaps} from './useGeoMap.js'

const PACKAGE_PARAM = 'executionPackageId'
const TRACK_PARAM = 'trackId'
const COLOR_PARAM = 'color'

/** Por qué no se ofrece el KML: lo dice el botón, deshabilitado. */
export const NO_KML_HINT = 'Sin postes con coordenadas: no hay nada que descargar'

/** El mensaje de una selección sin ningún poste con coordenadas. */
export const NO_COORDINATES_NOTICE = 'Ningún poste de esta selección tiene coordenadas todavía. Se ponen en Infraestructura > Perfiles '
    + '(latitud y longitud) o al importar el maestro.'

/**
 * Los estados de obra con su nombre y su color: los del mapa de producción (MAP_STATE y el trazo de
 * STATE_COLORS). Lo que no casa con producción, o un vano sin cantón, va en gris.
 */
const PROGRESS_STATES = Object.freeze({
    DONE: {label: MAP_STATE.label('DONE'), color: STATE_COLORS.DONE.stroke},
    IN_PROGRESS: {label: MAP_STATE.label('IN_PROGRESS'), color: STATE_COLORS.IN_PROGRESS.stroke},
    PENDING: {label: MAP_STATE.label('PENDING'), color: STATE_COLORS.PENDING.stroke},
})
const NO_PROGRESS = Object.freeze({label: 'Sin datos de obra', color: STATE_COLORS.NONE.stroke, border: '#868e96'})

/** Un id que llega en la URL: un entero que un número guarda exacto, o nada. */
function idOf(value) {
    return value !== null && value !== undefined && /^\d{1,15}$/.test(value) ? Number(value) : null
}

/** Las vías de la URL, «7,8»: sin repetir y en su orden. */
function idsOf(value) {
    const ids = []
    for (const part of (value ?? '').split(',')) {
        const id = idOf(part.trim())
        if (id !== null && !ids.includes(id)) {
            ids.push(id)
        }
    }
    return ids
}

/**
 * infraestructura/mapa: el mapa cartográfico de la catenaria. Los postes que tienen coordenadas, unidos vía a
 * vía (el trayecto de la catenaria), de un paquete, de unas vías o de toda la obra, con un color por vía o con
 * el estado de obra de mto-production («Avance», solo con production-read). Lo que hay, en qué orden y dónde
 * se corta la línea lo dice mto-configuration (GET /tracks/map); cómo está cada poste y cada vano,
 * mto-production (el mapa de producción de cada vía, como mucho cuatro peticiones a la vez). Aquí solo se
 * dibuja: las cuentas, en geoMapModel.js, y el dibujo, en geoMapLeaflet.js.
 *
 * La selección viaja en la URL (`?executionPackageId=4&trackId=7,8&color=progress`), para que «Abrir en el
 * backoffice» lleve al mismo mapa. Cambiar de paquete olvida las vías elegidas. La lista de vías de la derecha
 * es lo que llega con el teclado: su fila encuadra la vía, pasar por ella (o enfocarla) la resalta, y «Buscar
 * un poste» lleva a uno y abre su popup, con su ficha y su mapa de producción.
 *
 * @param {object} props
 * @param {string} props.title
 * @param {{mapTiles?: {url: string|null, attribution: string|null}}} [props.config] la configuración del entorno
 */
export default function GeoMapPage({title, config}) {
    const [params, setParams] = useSearchParams()
    const navigate = useNavigate()
    const queryClient = useQueryClient()
    const session = useSession()
    const readsProduction = session.has(P.PRODUCTION_READ)
    const references = useReferenceCatalog({tracks: true})
    const map = useRef(null)
    const [showAccessPoints, setShowAccessPoints] = useState(true)
    const [sheet, setSheet] = useState(null)

    const packageId = idOf(params.get(PACKAGE_PARAM))
    const trackParam = params.get(TRACK_PARAM) ?? ''
    const trackIds = useMemo(() => idsOf(trackParam), [trackParam])
    const colorBy = readsProduction && params.get(COLOR_PARAM) === COLOR_BY_PROGRESS ? COLOR_BY_PROGRESS : COLOR_BY_TRACK
    const byProgress = colorBy === COLOR_BY_PROGRESS

    const query = useGeoMap({executionPackageId: packageId, trackIds})
    const response = query.data
    // Por avance, el mapa de producción de cada vía con algún poste situado.
    const locatedTrackIds = useMemo(() => (response?.tracks ?? [])
        .filter((track) => (track.poles ?? []).length > 0).map((track) => track.id), [response])
    const progress = useTrackProgressMaps(locatedTrackIds, byProgress)

    const model = useMemo(() => (response ? buildGeoMapModel(response, {
        colorBy,
        progress,
        states: PROGRESS_STATES,
        noState: NO_PROGRESS,
        formatKp,
        formatRatio: ratioText,
        accessPointKindLabel: kindLabel,
        productionMapHref: readsProduction ? trackMapPath : () => null,
    }) : null), [response, colorBy, progress, readsProduction])

    const choose = ({nextPackage = packageId, nextTracks = trackIds, nextColor = colorBy}) => {
        const next = new URLSearchParams()
        if (nextPackage !== null) {
            next.set(PACKAGE_PARAM, String(nextPackage))
        }
        if (nextTracks.length > 0) {
            next.set(TRACK_PARAM, nextTracks.join(','))
        }
        if (nextColor === COLOR_BY_PROGRESS) {
            next.set(COLOR_PARAM, COLOR_BY_PROGRESS)
        }
        setParams(next)
    }
    const refresh = () => {
        void query.refetch()
        if (byProgress) {
            void queryClient.invalidateQueries({queryKey: productionKey('progress', 'map')})
        }
    }
    // El KML de lo que se ve: la selección leída. Sin ningún poste con coordenadas no hay nada que descargar.
    const kml = useMutation({mutationFn: () => downloadTracksMapKml({executionPackageId: packageId, trackIds})})
    const nothingLocated = !response || (response.located ?? 0) === 0
    const openSheet = useCallback((pole) => setSheet(pole.id), [])
    const openProductionMap = useCallback((pole) => navigate(pole.popup.productionMapHref), [navigate])

    const trackOptions = packageId === null ? references.trackOptions : references.trackOptionsIn(packageId)
    const poleOptions = useMemo(() => (model?.tracks ?? []).flatMap((track) => track.poles)
        .map((pole) => ({value: String(pole.id), label: pole.tooltip})), [model])
    const fitKey = `${packageId ?? ''}|${trackIds.join(',')}`

    return (
        <Stack gap="md">
            <Title order={2}>{title}</Title>
            <Group align="flex-end" gap="sm">
                <ReferenceSelect label="Paquete" placeholder="Toda la obra" w={220} options={references.packageOptions}
                                 value={packageId === null ? null : String(packageId)}
                                 onChange={(next) => choose({nextPackage: next === null || next === '' ? null : Number(next), nextTracks: []})}/>
                <ReferencesMultiSelect label="Vías" placeholder={trackIds.length === 0 ? 'Todas' : undefined} w={260} options={trackOptions}
                                       value={trackIds.map(String)} onChange={(next) => choose({nextTracks: next.map(Number)})}/>
                {readsProduction && (
                    <Stack gap={3}>
                        <Text size="sm" fw={500} id="geo-map-color">Color</Text>
                        <SegmentedControl aria-labelledby="geo-map-color" value={colorBy}
                                          data={[{value: COLOR_BY_TRACK, label: 'Por vía'}, {value: COLOR_BY_PROGRESS, label: 'Avance'}]}
                                          onChange={(next) => choose({nextColor: next})}/>
                    </Stack>
                )}
                <Switch label="Accesos a vía" checked={showAccessPoints} mb={8}
                        onChange={(event) => setShowAccessPoints(event.currentTarget.checked)}/>
                <Button variant="default" leftSection={<IconFocusCentered size={16}/>} disabled={!model || model.empty}
                        onClick={() => map.current?.fitAll()}>
                    Ajustar
                </Button>
                <Button variant="default" leftSection={<IconRefresh size={16}/>} loading={query.isFetching} onClick={refresh}>
                    Actualizar
                </Button>
                <Tooltip label={NO_KML_HINT} disabled={!response || !nothingLocated}>
                    <Button variant="default" leftSection={<IconDownload size={16}/>} disabled={nothingLocated}
                            loading={kml.isPending} onClick={() => kml.mutate()}>
                        Descargar KML
                    </Button>
                </Tooltip>
            </Group>

            {query.isPending && <Center py="xl"><Loader aria-label="Leyendo el mapa"/></Center>}
            {query.isError && !model && (
                <Stack align="flex-start" gap="xs">
                    <Text role="alert">No se ha podido leer el mapa: {errorMessage(query.error)}</Text>
                    <Button leftSection={<IconRefresh size={16}/>} loading={query.isFetching} onClick={() => void query.refetch()}>
                        Reintentar
                    </Button>
                </Stack>
            )}
            {model && (
                <div className="mto-geomap-layout">
                    {model.empty
                        ? (
                            <Alert className="mto-geomap-empty" color="gray" variant="light" icon={<IconInfoCircle size={18}/>}
                                   title="Sin coordenadas">
                                {NO_COORDINATES_NOTICE}
                            </Alert>
                        )
                        : (
                            <GeoMap ref={map} model={model} tiles={config?.mapTiles ?? null} showAccessPoints={showAccessPoints} fitKey={fitKey}
                                    label="Mapa de la catenaria" onOpenSheet={openSheet} onOpenProductionMap={openProductionMap}/>
                        )}
                    <Stack gap="xs" className="mto-geomap-aside" component="aside" aria-label="Vías del mapa">
                        <Text size="sm" fw={600} aria-label="Resumen del mapa">{model.summary}</Text>
                        {!model.empty && (
                            <Select aria-label="Buscar un poste" placeholder="Buscar un poste…" searchable clearable limit={40} data={poleOptions}
                                    value={null} nothingFoundMessage="Ningún poste situado coincide"
                                    onChange={(value) => value && map.current?.openPole(Number(value))}/>
                        )}
                        <Box component="ul" className="mto-geomap-tracks" aria-label="Vías">
                            {model.tracks.map((track) => (
                                <TrackRow key={track.id} track={track} byProgress={byProgress}
                                          onFit={() => map.current?.fitTrack(track.id)}
                                          onHighlight={(on) => map.current?.highlightTrack(on ? track.id : null)}/>
                            ))}
                        </Box>
                        {model.tracks.length === 0 && <Text size="sm" c="dimmed">Ninguna vía de esta selección tiene perfiles.</Text>}
                    </Stack>
                </div>
            )}
            {sheet !== null && <ProfileSheetModal profileId={sheet} references={references} onClose={() => setSheet(null)}/>}
        </Stack>
    )
}

/**
 * Una vía en la lista: su muestra de color, su nombre, su paquete, cuántos postes tiene situados y, por avance,
 * su porcentaje. Pulsarla encuadra la vía; pasar por ella o enfocarla la resalta. La que no tiene ningún poste
 * situado va atenuada y no hace nada.
 */
function TrackRow({track, byProgress, onFit, onHighlight}) {
    // El porcentaje va a la derecha; mientras llega, o si no hay datos de obra, se dice debajo.
    const ready = track.progressStatus === PROGRESS_READY && track.progressText !== NO_PROGRESS.label
    const body = (
        <>
            <span className="mto-geomap-track-swatch" aria-hidden="true" style={{background: track.hasCoordinates ? track.color : 'transparent'}}/>
            <span className="mto-geomap-track-text">
                <Text component="span" size="sm" fw={600} truncate>{track.name}</Text>
                {track.executionPackageName && <Text component="span" size="xs" c="dimmed" truncate>{track.executionPackageName}</Text>}
                <Text component="span" size="xs" c={track.hasCoordinates ? undefined : 'dimmed'}>{track.countText}</Text>
                {byProgress && track.progressText && !ready && <Text component="span" size="xs" c="dimmed">{track.progressText}</Text>}
            </span>
            {byProgress && track.progressText && ready && (
                <Text component="span" size="sm" fw={600} className="mto-geomap-track-progress">{track.progressText}</Text>
            )}
        </>
    )
    if (!track.hasCoordinates) {
        return <li className="mto-geomap-track" data-located="false">{body}</li>
    }
    return (
        <li className="mto-geomap-track" data-located="true">
            <UnstyledButton className="mto-geomap-track-button" title="Encuadrar esta vía en el mapa" onClick={onFit}
                            onMouseEnter={() => onHighlight(true)} onMouseLeave={() => onHighlight(false)}
                            onFocus={() => onHighlight(true)} onBlur={() => onHighlight(false)}>
                {body}
            </UnstyledButton>
            {track.productionMapHref && (
                <Tooltip label="Mapa de producción" withArrow>
                    <ActionIcon component={Link} to={track.productionMapHref} variant="subtle" size="md"
                                aria-label={`Mapa de producción de ${track.name}`}>
                        <IconMap2 size={16}/>
                    </ActionIcon>
                </Tooltip>
            )}
        </li>
    )
}
