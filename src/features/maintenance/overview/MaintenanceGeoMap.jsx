import {Alert, Box, Button, Center, Group, Loader, Select, Stack, Text, UnstyledButton} from '@mantine/core'
import {IconFocusCentered, IconInfoCircle, IconRefresh} from '@tabler/icons-react'
import {useCallback, useMemo, useRef, useState} from 'react'
import {useNavigate} from 'react-router'
import {ASSET_TYPE, CHECK_STATE, DEFECT_SEVERITY} from '../../../api/maintenance/enums.js'
import {formatKp} from '../../../api/production/values.js'
import {errorMessage} from '../../../ui/errors/messages.js'
import {kindLabel} from '../../infrastructure/accessPointKinds.js'
import GeoMap from '../../infrastructure/geoMap/GeoMap.jsx'
import {NO_COORDINATES_NOTICE} from '../../infrastructure/geoMap/geoMapNotices.js'
import {maintenanceGeoOptions} from '../../infrastructure/geoMap/geoMapMaintenance.js'
import {buildGeoMapModel} from '../../infrastructure/geoMap/geoMapModel.js'
import {useGeoMap} from '../../infrastructure/geoMap/useGeoMap.js'
import ProfileSheetModal from '../../infrastructure/ProfileSheetModal.jsx'
import {defectPath} from '../maintenanceRoutes.js'
import {countText} from '../maintenanceTexts.js'
import {percentText} from '../../../ui/dashboard/chartMath.js'
import {SEVERITY_COLORS, SEVERITY_INKS, STATE_COLORS} from './overviewColors.js'
import {trackText} from '../../infrastructure/placeNames.js'

const OPTIONS = Object.freeze({
    states: labelled(STATE_COLORS, CHECK_STATE),
    severities: Object.fromEntries(Object.entries(labelled(SEVERITY_COLORS, DEFECT_SEVERITY)).map(([severity, entry]) => [severity, {...entry, ink: SEVERITY_INKS[severity]}])),
    kinds: Object.fromEntries(ASSET_TYPE.values.map((type) => [type, ASSET_TYPE.label(type)])),
    defectHref: defectPath,
})

/** Lo que queda de pantalla bajo los filtros, que aquí son más altos que en el mapa de Infraestructura. */
const MAP_HEIGHT = 'max(480px, calc(100dvh - 390px))'

/**
 * El mantenimiento sobre el mapa de verdad: el mapa cartográfico de Infraestructura (los postes con coordenadas de
 * mto-configuration, con el mismo núcleo de dibujo) con cada poste del color de su estado, sus equipos y sus defectos. La lista
 * de la derecha encuadra una vía y, como allí, es lo que llega con el teclado.
 *
 * @param {object} map lo que responde GET /reports/map
 * @param {{executionPackageId: number|null, trackIds: number[]}} filter de qué se dibuja: lo mismo se le pide a mto-configuration
 */
export default function MaintenanceGeoMap({map, filter, names, tiles}) {
    const navigate = useNavigate()
    const handle = useRef(null)
    const [sheet, setSheet] = useState(null)
    const {executionPackageId, trackIds} = filter
    const query = useGeoMap({executionPackageId, trackIds}, names.readsConfiguration)
    const model = useMemo(() => (query.data ? buildGeoMapModel(query.data, {
        ...maintenanceGeoOptions(map, query.data, OPTIONS), formatKp, formatRatio: percentText, accessPointKindLabel: kindLabel,
    }) : null), [query.data, map])
    const openSheet = useCallback((pole) => setSheet(pole.id), [])
    const follow = useCallback((href) => void navigate(href), [navigate])
    const openDefects = useMemo(() => new Map(map.tracks.map((track) => [track.trackId, track.figures.openDefects])), [map])

    if (!names.readsConfiguration) {
        return <Text role="alert">Las coordenadas de los postes son de Infraestructura, y no tienes permiso para leerla.</Text>
    }
    if (query.isError && !model) {
        return (
            <Stack align="flex-start" gap="xs">
                <Text role="alert">No se han podido leer las coordenadas de los postes: {errorMessage(query.error)}</Text>
                <Button leftSection={<IconRefresh size={16}/>} loading={query.isFetching} onClick={() => void query.refetch()}>Reintentar</Button>
            </Stack>
        )
    }
    if (!model) {
        return <Center py="xl"><Loader aria-label="Leyendo las coordenadas"/></Center>
    }
    if (model.empty) {
        return <Alert color="gray" variant="light" icon={<IconInfoCircle size={18}/>} title="Sin coordenadas">{NO_COORDINATES_NOTICE}</Alert>
    }
    const poles = model.tracks.flatMap((track) => track.poles).map((pole) => ({value: String(pole.id), label: pole.tooltip}))
    return (
        <div className="mto-geomap-layout" style={{'--mto-geomap-height': MAP_HEIGHT}}>
            <GeoMap ref={handle} model={model} tiles={tiles} fitKey={`${executionPackageId ?? ''}|${trackIds.join(',')}`} label="Mapa del mantenimiento"
                    onOpenSheet={openSheet} onFollowLink={follow}/>
            <Stack gap="xs" className="mto-geomap-aside" component="aside" aria-label="Vías del mapa">
                <Group justify="space-between" wrap="nowrap">
                    <Text size="sm" fw={600}>{model.summary}</Text>
                    <Button size="compact-sm" variant="default" flex="none" leftSection={<IconFocusCentered size={14}/>}
                            onClick={() => handle.current?.fitAll()}>Ajustar</Button>
                </Group>
                <Select aria-label="Buscar un poste" placeholder="Buscar un poste…" searchable clearable limit={40} data={poles} value={null}
                        nothingFoundMessage="Ningún poste situado coincide" onChange={(value) => value && handle.current?.openPole(Number(value))}/>
                <Box component="ul" className="mto-geomap-tracks" aria-label="Vías">
                    {model.tracks.map((track) => (
                        <TrackRow key={track.id} track={track} openDefects={openDefects.get(track.id) ?? 0} onFit={() => handle.current?.fitTrack(track.id)}
                                  onHighlight={(on) => handle.current?.highlightTrack(on ? track.id : null)}/>
                    ))}
                </Box>
            </Stack>
            {sheet !== null && <ProfileSheetModal profileId={sheet} references={names} onClose={() => setSheet(null)}/>}
        </div>
    )
}

/** Una vía en la lista: cuánto lleva revisado y sus defectos abiertos. Sin postes situados, atenuada y sin hacer nada. */
function TrackRow({track, openDefects, onFit, onHighlight}) {
    const body = (
        <>
            <span className="mto-geomap-track-swatch" aria-hidden="true" style={{background: track.hasCoordinates ? track.color : 'transparent'}}/>
            <span className="mto-geomap-track-text">
                <Text component="span" size="sm" fw={600} truncate>{trackText(track.id, track.name)}</Text>
                {track.executionPackageName && <Text component="span" size="xs" c="dimmed" truncate>{track.executionPackageName}</Text>}
                <Text component="span" size="xs" c={track.hasCoordinates ? undefined : 'dimmed'}>
                    {track.hasCoordinates ? countText(openDefects, 'defecto abierto', 'defectos abiertos') : track.countText}
                </Text>
            </span>
            {track.hasCoordinates && <Text component="span" size="sm" fw={600} className="mto-geomap-track-progress">{track.progressText}</Text>}
        </>
    )
    if (!track.hasCoordinates) {
        return <li className="mto-geomap-track" data-located="false">{body}</li>
    }
    return (
        <li className="mto-geomap-track" data-located="true">
            <UnstyledButton className="mto-geomap-track-button" title="Encuadrar esta vía en el mapa" onClick={onFit} onMouseEnter={() => onHighlight(true)}
                            onMouseLeave={() => onHighlight(false)} onFocus={() => onHighlight(true)} onBlur={() => onHighlight(false)}>
                {body}
            </UnstyledButton>
        </li>
    )
}

/** Unos colores con su nombre, que es lo que pide el núcleo del mapa. */
function labelled(colors, labels) {
    return Object.fromEntries(Object.entries(colors).map(([value, color]) => [value, {label: labels.label(value), color}]))
}
