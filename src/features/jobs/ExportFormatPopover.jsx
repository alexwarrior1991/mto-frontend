import {Badge, Button, Group, List, Popover, Table, Text} from '@mantine/core'
import {IconArrowsSort, IconInfoCircle, IconPointFilled} from '@tabler/icons-react'
import {useEffect, useId, useRef, useState} from 'react'
import {FORMAT_CLOSE_DELAY_MS, formatFacts} from './jobTexts.js'

// Pasar el ratón no es tocar: un dedo también dispara pointerover, y abriría y cerraría a la vez.
function isTouch(event) {
    return event.pointerType === 'touch' || event.pointerType === 'pen'
}

/**
 * Lo que contiene un formato de exportación, en un recuadro que se abre al pasar el ratón por su botón,
 * al llegar a él con el teclado y al tocarlo en una pantalla táctil (el port del Popover de JobsView).
 *
 * - Con el ratón, se abre al entrar y se cierra al salir, con un momento para pasar del botón al
 *   recuadro y leerlo o desplazarlo; pulsar el botón lo deja fijo hasta pulsarlo otra vez, pulsar fuera
 *   o Escape.
 * - Con el teclado, se abre al enfocar el botón y se cierra al salir de él o con Escape.
 * - Al tocarlo, se abre y se queda; se cierra tocando otra vez el botón o fuera.
 *
 * Va por encima de la pantalla (en un portal), así que no empuja ni pisa nada de la tarjeta: se coloca
 * debajo del botón, o encima si abajo no cabe, nunca más ancho que la pantalla menos un margen ni más
 * alto que lo que queda de ella, y lo que no cabe se desplaza dentro. Su tabla deja el ejemplo de cada
 * columna en una columna propia si hay sitio, y debajo del nombre si no (styles/app.css).
 */
export default function ExportFormatPopover({format}) {
    const [opened, setOpened] = useState(false)
    const [pinned, setPinned] = useState(false)
    const closeTimer = useRef(null)
    const titleId = useId()

    const cancelClose = () => clearTimeout(closeTimer.current)
    const open = () => {
        cancelClose()
        setOpened(true)
    }
    const close = () => {
        cancelClose()
        setOpened(false)
        setPinned(false)
    }
    const closeSoon = () => {
        if (pinned) {
            return
        }
        cancelClose()
        closeTimer.current = setTimeout(() => setOpened(false), FORMAT_CLOSE_DELAY_MS)
    }
    const hoverIn = (event) => {
        if (!isTouch(event)) {
            open()
        }
    }
    const hoverOut = (event) => {
        if (!isTouch(event)) {
            closeSoon()
        }
    }
    const stayOpen = (event) => {
        if (!isTouch(event)) {
            cancelClose()
        }
    }
    useEffect(() => () => clearTimeout(closeTimer.current), [])

    return (
        <Popover opened={opened} onChange={(next) => (next ? open() : close())} position="bottom-start" withArrow arrowSize={10}
                 shadow="lg" radius="md" offset={8} width="min(36rem, calc(100vw - 1.5rem))" zIndex={400}
                 middlewares={{flip: true, shift: {padding: 12}, size: {padding: 12}}} classNames={{arrow: 'mto-format-pop__arrow'}}>
            <Popover.Target>
                <Button variant="subtle" size="compact-sm" leftSection={<IconInfoCircle size={16}/>} className="mto-format-trigger"
                        aria-label={`Qué contiene el formato ${format.title}`}
                        onPointerEnter={hoverIn} onPointerLeave={hoverOut} onFocus={open} onBlur={closeSoon}
                        onKeyDown={(event) => {
                            if (event.key === 'Escape' && opened) {
                                event.stopPropagation()
                                close()
                            }
                        }}
                        onClick={() => {
                            if (opened && pinned) {
                                close()
                            } else {
                                setPinned(true)
                                open()
                            }
                        }}>
                    Qué contiene «{format.title}»
                </Button>
            </Popover.Target>
            <Popover.Dropdown p={0} className="mto-format-pop" aria-labelledby={titleId}
                              onPointerEnter={stayOpen} onPointerLeave={hoverOut}>
                <ExportFormatDetails format={format} titleId={titleId}/>
            </Popover.Dropdown>
        </Popover>
    )
}

/** El detalle de un formato: su cabecera, cómo es el fichero, sus columnas en orden, su ejemplo y sus notas. */
function ExportFormatDetails({format, titleId}) {
    const facts = formatFacts(format)
    return (
        <>
            <header className="mto-format-pop__head">
                <Group justify="space-between" align="flex-start" gap="xs" wrap="nowrap">
                    <div>
                        <Text className="mto-format-pop__eyebrow">Formato de exportación</Text>
                        <Text component="h4" className="mto-format-pop__title" id={titleId}>{format.title}</Text>
                    </div>
                    {format.defaultFormat && <Badge variant="white" size="sm" tt="none" className="mto-format-pop__default">Por defecto</Badge>}
                </Group>
                {format.summary && <Text className="mto-format-pop__summary">{format.summary}</Text>}
            </header>
            <div className="mto-format-pop__body">
                {facts.length > 0 && (
                    <Group gap={6} aria-label="Cómo es el fichero" role="list">
                        {facts.map((fact) => (
                            <Badge key={fact} role="listitem" variant="light" size="md" radius="sm" tt="none" className="mto-format-pop__fact">
                                {fact}
                            </Badge>
                        ))}
                    </Group>
                )}

                {format.columns.length > 0 && (
                    <section className="mto-format-pop__section">
                        <Text component="h5" className="mto-format-pop__label">
                            {format.columns.length === 1 ? '1 columna' : `${format.columns.length} columnas`}, en el orden del fichero
                        </Text>
                        <div className="mto-format-pop__table-wrap">
                            <Table className="mto-format-pop__table" verticalSpacing={6} horizontalSpacing="xs"
                                   aria-label={`Columnas del formato ${format.title}`}>
                                <Table.Thead>
                                    <Table.Tr>
                                        <Table.Th className="mto-format-pop__index">#</Table.Th>
                                        <Table.Th>Columna</Table.Th>
                                        <Table.Th>Qué es</Table.Th>
                                        <Table.Th className="mto-format-pop__example-col">Ejemplo</Table.Th>
                                    </Table.Tr>
                                </Table.Thead>
                                <Table.Tbody>
                                    {format.columns.map((column, index) => (
                                        <Table.Tr key={column.name}>
                                            <Table.Td className="mto-format-pop__index">{index + 1}</Table.Td>
                                            <Table.Td>
                                                <code className="mto-format-pop__column">{column.name}</code>
                                                {column.example && (
                                                    <span className="mto-format-pop__example-inline">p. ej. {column.example}</span>
                                                )}
                                            </Table.Td>
                                            <Table.Td className="mto-format-pop__description">{column.description || '—'}</Table.Td>
                                            <Table.Td className="mto-format-pop__example-col">
                                                {column.example ? <span className="mto-format-pop__example">{column.example}</span> : '—'}
                                            </Table.Td>
                                        </Table.Tr>
                                    ))}
                                </Table.Tbody>
                            </Table>
                        </div>
                    </section>
                )}

                {format.rowOrder && (
                    <Group gap={6} wrap="nowrap" align="flex-start" className="mto-format-pop__order">
                        <IconArrowsSort size={16} aria-hidden="true"/>
                        <Text size="xs">{format.rowOrder}</Text>
                    </Group>
                )}

                {format.sample && (
                    <section className="mto-format-pop__section">
                        <Text component="h5" className="mto-format-pop__label">Así empieza el fichero</Text>
                        <pre className="mto-format-pop__sample" tabIndex={0} aria-label={`Ejemplo del formato ${format.title}`}>{format.sample}</pre>
                    </section>
                )}

                {format.notes.length > 0 && (
                    <List size="xs" spacing={4} className="mto-format-pop__notes"
                          icon={<IconPointFilled size={12} className="mto-format-pop__bullet" aria-hidden="true"/>}>
                        {format.notes.map((note) => <List.Item key={note}>{note}</List.Item>)}
                    </List>
                )}
            </div>
        </>
    )
}
