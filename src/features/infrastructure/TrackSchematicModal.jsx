import {Box, Button, Group, Modal, ScrollArea, Stack, Text} from '@mantine/core'
import {useMediaQuery} from '@mantine/hooks'
import {useMemo, useState} from 'react'
import SchematicSvg from './SchematicSvg.jsx'
import {LEGEND, normalizeSchematic, schematicSummary, schematicTitle, ZOOMS} from './schematicLayout.js'

/**
 * La ventana con el esquema de una vía (el port de TrackSchematicDialog): la vía y su paquete en el título, un
 * resumen con los recuentos y las estaciones, y el dibujo con desplazamiento en las dos direcciones, porque una vía
 * de 600 perfiles mide 600 pasos. En una pantalla estrecha ocupa la pantalla entera. El dibujo se ve a su tamaño
 * real, más pequeño o más grande, o ajustado al ancho de la ventana para verlo entero. Recibe la proyección que
 * devolvió el servicio y no vuelve a pedir nada. Una vía sin perfiles lo dice en vez de dibujar una línea vacía.
 */
export default function TrackSchematicModal({schematic, onClose}) {
    const normalized = useMemo(() => normalizeSchematic(schematic), [schematic])
    const narrow = useMediaQuery('(max-width: 48em)')
    const [zoom, setZoom] = useState(1)
    const index = zoom === 'fit' ? -1 : ZOOMS.indexOf(zoom)
    const step = (direction) => setZoom(ZOOMS[Math.min(ZOOMS.length - 1, Math.max(0, (index < 0 ? 2 : index) + direction))])
    return (
        <Modal opened onClose={onClose} size="min(96vw, 110rem)" fullScreen={narrow} title={schematicTitle(normalized)}>
            <Stack>
                <Text size="sm">{schematicSummary(normalized)}</Text>
                {normalized.profiles.length === 0
                    ? <Text>Esta vía no tiene perfiles: no hay nada que dibujar.</Text>
                    : (
                        <>
                            <Group gap="xs" wrap="wrap" role="toolbar" aria-label="Escala del esquema">
                                <Button size="xs" variant={zoom === 'fit' ? 'filled' : 'default'} aria-pressed={zoom === 'fit'}
                                        onClick={() => setZoom('fit')}>Ajustar al ancho</Button>
                                <Button size="xs" variant="default" aria-label="Alejar" disabled={index === 0}
                                        onClick={() => step(-1)}>−</Button>
                                <Text size="sm" miw="3.5rem" ta="center" aria-live="polite">
                                    {zoom === 'fit' ? 'Ajustado' : `${Math.round(zoom * 100)} %`}
                                </Text>
                                <Button size="xs" variant="default" aria-label="Acercar" disabled={index === ZOOMS.length - 1}
                                        onClick={() => step(1)}>+</Button>
                                <Button size="xs" variant="default" disabled={zoom === 1} onClick={() => setZoom(1)}>Tamaño real</Button>
                            </Group>
                            <ScrollArea type="auto" offsetScrollbars mah={narrow ? undefined : '70vh'}>
                                <Box bg="white" w={zoom === 'fit' ? '100%' : 'fit-content'}>
                                    <SchematicSvg schematic={normalized} zoom={zoom}/>
                                </Box>
                            </ScrollArea>
                            <Text size="xs" c="dimmed">{LEGEND}</Text>
                        </>
                    )}
                <Group justify="flex-end">
                    <Button variant="default" onClick={onClose}>Cerrar</Button>
                </Group>
            </Stack>
        </Modal>
    )
}
