import {ActionIcon, Button, Group, Text} from '@mantine/core'
import {IconChevronLeft, IconChevronRight} from '@tabler/icons-react'
import {useEffect, useMemo, useRef, useState} from 'react'
import {CHECK_STATE, DEFECT_SEVERITY} from '../../../api/maintenance/enums.js'
import {formatKp} from '../../../api/production/values.js'
import SchematicSvg from '../../infrastructure/SchematicSvg.jsx'
import {ZOOMS} from '../../infrastructure/schematicLayout.js'
import {countText} from '../maintenanceTexts.js'
import AssetDetails from './AssetDetails.jsx'
import {Card, Legend} from '../../../ui/dashboard/charts.jsx'
import {severityColor, STATE_COLORS} from './overviewColors.js'
import {trackOfPackage} from '../../infrastructure/placeNames.js'
import {assetOf, INSULATOR_ROOM, pinsOf, STRETCH_POLES, stretchOverlay, stretchSchematic, unplacedOf} from './trackStretch.js'

const LEGEND = [
    ...Object.entries(STATE_COLORS).map(([state, color]) => ({label: CHECK_STATE.label(state), color})),
    ...['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'].map((severity) => ({label: DEFECT_SEVERITY.label(severity), color: severityColor(severity), round: true})),
    {label: 'Resuelto', color: '#5f6f67', round: true, hollow: true},
]

/**
 * El trozo de una vía dibujado como en su esquema (sus postes con sus ménsulas hasta el hilo, sus seccionadores, sus aisladores
 * y sus estaciones), con cada cosa del color de su estado y sus defectos encima. Debajo, lo que se sabe de lo que se pulse.
 *
 * @param {object} track la vía de mto-maintenance
 * @param {object|undefined} schematic su esquema en mto-configuration; sin él el dibujo es más sencillo
 * @param {{from: number, to: number}} stretch los postes que se dibujan
 * @param {number} position lo que se mira: si el dibujo no cabe, se abre por ahí
 * @param {(position: number) => void} onMove lleva el dibujo a otro sitio de la vía
 */
export default function TrackStretch({track, schematic, stretch, position, selected, onSelect, onMove}) {
    const [zoom, setZoom] = useState(1)
    const scroller = useRef(null)
    const total = track.poles.length
    const drawing = useMemo(() => stretchSchematic(track, schematic, stretch), [track, schematic, stretch])
    const pins = useMemo(() => pinsOf(track), [track])
    const overlay = useMemo(() => stretchOverlay(track, stretch, {pins, selected}), [track, stretch, pins, selected])
    useEffect(() => {
        const box = scroller.current
        if (box) {
            box.scrollLeft = ((position - stretch.from + 0.5) / (stretch.to - stretch.from)) * box.scrollWidth - box.clientWidth / 2
        }
    }, [position, stretch, zoom])
    const asset = selected ? assetOf(track, selected) : null
    const unplaced = unplacedOf(track)
    const step = STRETCH_POLES - 2
    const zoomIndex = ZOOMS.indexOf(zoom)
    const first = track.poles[stretch.from]
    const last = track.poles[stretch.to - 1]
    return (
        <Card title={trackOfPackage(track)} hint={total === 0 ? 'Esta vía no tiene postes' : `Postes ${stretch.from + 1} a ${stretch.to} de ${total} · KP ${formatKp(first.kp)} a ${formatKp(last.kp)}`}
              actions={(
                  <Group gap="xs" role="toolbar" aria-label="Moverse por la vía">
                      <ActionIcon variant="default" size="lg" aria-label="Tramo anterior" disabled={stretch.from === 0}
                                  onClick={() => onMove(middleOf(stretch) - step)}><IconChevronLeft size={18}/></ActionIcon>
                      <ActionIcon variant="default" size="lg" aria-label="Tramo siguiente" disabled={stretch.to >= total}
                                  onClick={() => onMove(middleOf(stretch) + step)}><IconChevronRight size={18}/></ActionIcon>
                      <Button size="compact-md" variant="default" aria-label="Alejar" disabled={zoomIndex === 0} onClick={() => setZoom(ZOOMS[zoomIndex - 1])}>−</Button>
                      <Text size="sm" miw="3.5rem" ta="center" aria-live="polite">{Math.round(zoom * 100)} %</Text>
                      <Button size="compact-md" variant="default" aria-label="Acercar" disabled={zoomIndex === ZOOMS.length - 1}
                              onClick={() => setZoom(ZOOMS[zoomIndex + 1])}>+</Button>
                  </Group>
              )}>
            <Legend entries={LEGEND}/>
            {total > 0 && (
                <div ref={scroller} className="mto-ov-stretch">
                    <SchematicSvg schematic={drawing} zoom={zoom} overlay={overlay} labelRoom={INSULATOR_ROOM} onPick={onSelect}/>
                </div>
            )}
            {unplaced.length > 0 && (
                <Group gap="xs">
                    <Text size="sm" c="dimmed">{countText(unplaced.length, 'equipo de esta vía no se sabe', 'equipos de esta vía no se sabe')} dónde va:</Text>
                    {unplaced.map((item) => <Button key={item.id} size="compact-sm" variant="light" onClick={() => onSelect(item.id)}>{item.name}</Button>)}
                </Group>
            )}
            {asset ? <AssetDetails asset={asset}/> : <Text size="sm" c="dimmed">Pulsa un poste, un seccionador, un aislador o una marca para ver lo suyo.</Text>}
        </Card>
    )
}

const middleOf = ({from, to}) => Math.floor((from + to) / 2)
