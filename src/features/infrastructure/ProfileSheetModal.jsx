import {
    ActionIcon, Badge, Box, Button, Center, Group, Loader, Modal, ScrollArea, SimpleGrid, Stack, Table, Text, Title, Tooltip,
} from '@mantine/core'
import {useHotkeys, useMediaQuery} from '@mantine/hooks'
import {IconChevronLeft, IconChevronRight} from '@tabler/icons-react'
import {useQuery, useQueryClient} from '@tanstack/react-query'
import {useState} from 'react'
import {profileSheet} from '../../api/configuration/masters.js'
import {ARM_COLORS, drawingLegend} from './profileDrawing.js'
import ProfileDrawing from './ProfileDrawing.jsx'
import {
    cantileverRows, measureFacts, neighbourText, positionText, profileFacts, profileSheetKey, sheetTitle,
} from './profileSheet.js'

/**
 * La ficha de un perfil (el port de ProfileSheetDialog del backoffice): su sección dibujada a escala con sus
 * cotas, sus datos, sus medidas y sus ménsulas. Con las flechas (o con ← y → del teclado) se pasa al perfil
 * anterior o al siguiente de su vía, en el orden físico: cada paso pide la ficha de ese perfil, y mientras llega
 * se sigue viendo la de antes; si no llega (un perfil que ya no existe), se avisa y se sigue viendo la de antes.
 * En el primero no hay anterior, y en el último, siguiente. En una pantalla estrecha ocupa la pantalla entera y el
 * dibujo va encima de los datos.
 *
 * @param {number} profileId el perfil con el que se abre
 * @param {object} references los nombres de las vías (useReferenceCatalog)
 */
export default function ProfileSheetModal({profileId, references, onClose}) {
    const narrow = useMediaQuery('(max-width: 48em)')
    const queryClient = useQueryClient()
    const [id, setId] = useState(profileId)
    const [moving, setMoving] = useState(false)
    // Al abrirse se lee siempre; la de un vecino, al pasar a él (go), y la que ya llegó no se vuelve a pedir.
    const sheet = useQuery({...sheetQuery(id), staleTime: 10_000, refetchOnMount: 'always'})
    const data = sheet.data
    const profile = data?.profile
    // Se pasa al vecino cuando su ficha ha llegado: si no llega, el aviso lo da la caché y se sigue viendo esta.
    const go = (neighbour) => {
        if (!neighbour || moving) {
            return
        }
        setMoving(true)
        queryClient.fetchQuery(sheetQuery(neighbour.id))
            .then(() => setId(neighbour.id), () => undefined)
            .finally(() => setMoving(false))
    }
    useHotkeys([
        ['ArrowLeft', () => go(data?.previous)],
        ['ArrowRight', () => go(data?.next)],
    ])

    return (
        <Modal opened onClose={onClose} size="min(96vw, 80rem)" fullScreen={narrow}
               title={profile ? sheetTitle(profile) : 'Ficha del perfil'}>
            {!data
                ? (
                    <Center mih={200}>
                        {sheet.isError ? <Text>No se ha podido leer la ficha del perfil.</Text> : <Loader aria-label="Leyendo la ficha"/>}
                    </Center>
                )
                : (
                    <Stack>
                        <Group justify="space-between" wrap="wrap" gap="xs">
                            <Text size="sm">
                                {[profile.trackId === null || profile.trackId === undefined ? null : `Vía ${references.trackName(profile.trackId)}`,
                                    positionText(data)].filter(Boolean).join(' · ')}
                            </Text>
                            <Group gap="xs" role="toolbar" aria-label="Perfiles de la vía">
                                <Neighbour direction="previous" neighbour={data.previous} disabled={moving} onClick={go}/>
                                <Text size="sm" miw="5rem" ta="center" aria-live="polite">{`${data.position} / ${data.count}`}</Text>
                                <Neighbour direction="next" neighbour={data.next} disabled={moving} onClick={go}/>
                            </Group>
                        </Group>
                        <SimpleGrid cols={{base: 1, md: 2}} spacing="lg" style={{opacity: moving ? 0.6 : 1}}>
                            <Stack gap="xs">
                                <ScrollArea type="auto" offsetScrollbars
                                            style={{border: '1px solid var(--mantine-color-gray-3)', borderRadius: 'var(--mantine-radius-sm)'}}>
                                    <Box bg="white" p="xs">
                                        <ProfileDrawing profile={profile}/>
                                    </Box>
                                </ScrollArea>
                                <Text size="xs" c="dimmed">{drawingLegend(profile)}</Text>
                            </Stack>
                            <Stack gap="md">
                                <Facts title="Datos del perfil" rows={profileFacts(profile, references)}/>
                                <Facts title="Medidas" rows={measureFacts(profile)}/>
                                <Cantilevers profile={profile}/>
                            </Stack>
                        </SimpleGrid>
                    </Stack>
                )}
            <Group justify="flex-end" mt="md">
                <Button variant="default" onClick={onClose}>Cerrar</Button>
            </Group>
        </Modal>
    )
}

/** La ficha de un perfil, pedida siempre al servicio (staleTime 0); un 404 se avisa con su texto. */
function sheetQuery(id) {
    return {
        queryKey: profileSheetKey(id),
        queryFn: ({signal}) => profileSheet(id, {signal}),
        staleTime: 0,
        meta: {notFoundMessage: 'Ese perfil ya no existe.'},
    }
}

function Neighbour({direction, neighbour, disabled, onClick}) {
    const previous = direction === 'previous'
    const label = previous ? 'Perfil anterior' : 'Perfil siguiente'
    const tooltip = neighbour ? `${label}: ${neighbourText(neighbour)}` : (previous ? 'Es el primero de la vía' : 'Es el último de la vía')
    return (
        <Tooltip label={tooltip} withArrow>
            <ActionIcon variant="default" size="lg" aria-label={neighbour ? `${label}: ${neighbourText(neighbour)}` : label}
                        disabled={!neighbour || disabled} onClick={() => onClick(neighbour)}>
                {previous ? <IconChevronLeft size={18}/> : <IconChevronRight size={18}/>}
            </ActionIcon>
        </Tooltip>
    )
}

function Facts({title, rows}) {
    return (
        <Stack gap={4}>
            <Title order={4}>{title}</Title>
            <Table aria-label={title} withRowBorders striped="odd" verticalSpacing={4} fz="sm">
                <Table.Tbody>
                    {rows.map((row) => (
                        <Table.Tr key={row.label}>
                            <Table.Th scope="row" w="45%" fw={500}>{row.label}</Table.Th>
                            <Table.Td>{row.value}</Table.Td>
                        </Table.Tr>
                    ))}
                </Table.Tbody>
            </Table>
        </Stack>
    )
}

function Cantilevers({profile}) {
    const rows = cantileverRows(profile)
    return (
        <Stack gap={4}>
            <Title order={4}>Ménsulas</Title>
            {rows.length === 0
                ? <Text size="sm">Este perfil no tiene ménsulas.</Text>
                : (
                    <ScrollArea type="auto" offsetScrollbars>
                        <Table aria-label="Ménsulas" withRowBorders verticalSpacing={4} fz="sm" miw={640}>
                            <Table.Thead>
                                <Table.Tr>
                                    <Table.Th>Nº</Table.Th>
                                    <Table.Th>Tipo</Table.Th>
                                    <Table.Th>Altura hilo</Table.Th>
                                    <Table.Th>Altura sistema</Table.Th>
                                    <Table.Th>Elevación</Table.Th>
                                    <Table.Th>Viento</Table.Th>
                                    <Table.Th>Descentr.</Table.Th>
                                    <Table.Th>Ángulo</Table.Th>
                                    <Table.Th>Brazo</Table.Th>
                                </Table.Tr>
                            </Table.Thead>
                            <Table.Tbody>
                                {rows.map((row) => (
                                    <Table.Tr key={row.index}>
                                        <Table.Td>
                                            <Badge circle color={ARM_COLORS[row.index % ARM_COLORS.length]}>
                                                {row.index + 1}
                                            </Badge>
                                        </Table.Td>
                                        <Table.Td>{row.type}</Table.Td>
                                        <Table.Td>{row.cwHeight}</Table.Td>
                                        <Table.Td>{row.systemHeight}</Table.Td>
                                        <Table.Td>{row.elevation}</Table.Td>
                                        <Table.Td>{row.wind}</Table.Td>
                                        <Table.Td>{row.stagger}</Table.Td>
                                        <Table.Td>{row.angle}</Table.Td>
                                        <Table.Td>{row.steadyArm}</Table.Td>
                                    </Table.Tr>
                                ))}
                            </Table.Tbody>
                        </Table>
                    </ScrollArea>
                )}
        </Stack>
    )
}
