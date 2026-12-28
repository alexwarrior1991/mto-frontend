import {Group, Loader, Pagination, Table, Text, UnstyledButton, VisuallyHidden} from '@mantine/core'
import {IconChevronDown, IconChevronUp, IconSelector} from '@tabler/icons-react'
import {useEffect} from 'react'

const CONTROL_LABELS = Object.freeze({
    first: 'Primera página',
    previous: 'Página anterior',
    next: 'Página siguiente',
    last: 'Última página',
})

/**
 * Una lista paginada en el servidor: el port del Grid con setItems(fetch, count) del backoffice. La
 * tabla no pide nada: pinta la página que le dan y avisa de lo que la persona elige (página y orden)
 * para que la pantalla la vuelva a pedir. La página empieza en 1.
 *
 * El orden es de una sola columna y da la vuelta ascendente → descendente → sin orden. Sin orden, la
 * pantalla no manda sort y ordena el servicio.
 *
 * Una página que ya no existe (se quitó la última fila de la última, o la lista encogió entre medias)
 * no se queda vacía: si el servicio dice que hay filas y la página pedida cae después de la última, la
 * tabla pide la última que existe con onPageChange, y la pantalla la vuelve a pedir.
 *
 * @param {Array<{key: string, label: string, sortField?: string, render: Function, width?: number}>} columns
 * @param {{field: string, direction: 'asc'|'desc'}|null} sort
 * @param {Function|null} [rowActions] fila → acciones; con ella la columna de acciones existe siempre
 * @param {number|null} [actionsPerLine] cuántos botones de fila caben en una línea; los demás bajan a la siguiente. Sin él,
 *     todos en una: con muchos botones y muchas columnas, la tabla no cabe y los últimos quedan fuera de la pantalla
 * @param {boolean} [stickyActions] la columna de acciones, fija a la derecha: con muchas columnas la tabla se desplaza
 *     en horizontal, y los botones de cada fila se ven sin desplazarla (los maestros, como MasterView del backoffice)
 */
export default function ServerDataTable({
    ariaLabel, columns, rows, loading = false, emptyText, sort, onSortChange,
    page, pageSize, totalElements, onPageChange, rowActions = null, onRowDoubleClick = null,
    rowKey = (row) => row.id, minWidth = 720, stickyActions = false, actionsPerLine = null,
}) {
    const totalPages = Math.max(1, Math.ceil((totalElements ?? 0) / pageSize))
    const columnCount = columns.length + (rowActions ? 1 : 0)
    const changeSort = (field) => onSortChange(nextSort(sort, field))
    const actionsClass = stickyActions ? 'mto-sticky-actions' : undefined
    // Solo con una respuesta que diga que hay filas: sin datos (cargando, o un fallo) no se sabe cuántas páginas hay.
    const outOfRange = !loading && rows.length === 0 && (totalElements ?? 0) > 0 && page > totalPages
    useEffect(() => {
        if (outOfRange) {
            onPageChange(totalPages)
        }
    }, [outOfRange, totalPages, onPageChange])

    return (
        <>
            <Table.ScrollContainer minWidth={minWidth}>
                <Table striped highlightOnHover withTableBorder verticalSpacing="xs" aria-label={ariaLabel} aria-busy={loading}>
                    <Table.Thead>
                        <Table.Tr>
                            {columns.map((column) => (column.sortField
                                ? <SortableHeader key={column.key} column={column} sort={sort} onSort={changeSort}/>
                                : <Table.Th key={column.key} w={column.width}>{column.label}</Table.Th>))}
                            {rowActions && <Table.Th w={1} className={actionsClass}><VisuallyHidden>Acciones</VisuallyHidden></Table.Th>}
                        </Table.Tr>
                    </Table.Thead>
                    <Table.Tbody>
                        {rows.length === 0 && (
                            <Table.Tr>
                                <Table.Td colSpan={columnCount}>
                                    {loading
                                        ? <Group gap="xs"><Loader size="xs"/><Text size="sm">Cargando…</Text></Group>
                                        : <Text size="sm" c="dimmed">{emptyText}</Text>}
                                </Table.Td>
                            </Table.Tr>
                        )}
                        {rows.map((row) => (
                            <Table.Tr key={rowKey(row)} onDoubleClick={onRowDoubleClick ? () => onRowDoubleClick(row) : undefined}>
                                {columns.map((column) => <Table.Td key={column.key}>{column.render(row)}</Table.Td>)}
                                {rowActions && (
                                    <Table.Td className={actionsClass}>
                                        {actionsPerLine
                                            ? <div style={actionsGrid(actionsPerLine)}>{rowActions(row)}</div>
                                            : <Group gap={4} wrap="nowrap">{rowActions(row)}</Group>}
                                    </Table.Td>
                                )}
                            </Table.Tr>
                        ))}
                    </Table.Tbody>
                </Table>
            </Table.ScrollContainer>
            {totalPages > 1 && (
                <Group justify="flex-end">
                    <Pagination total={totalPages} value={Math.min(page, totalPages)} onChange={onPageChange} withEdges
                                getControlProps={(control) => ({'aria-label': CONTROL_LABELS[control]})}
                                getItemProps={(item) => ({'aria-label': `Página ${item}`})}/>
                </Group>
            )}
        </>
    )
}

/** Los botones de una fila en líneas de como mucho tantos: una rejilla, para que una fila con uno solo no reserve el ancho de todos. */
function actionsGrid(perLine) {
    return {display: 'grid', gridTemplateColumns: `repeat(${perLine}, max-content)`, gap: 4, alignItems: 'center'}
}

/** El orden siguiente al pulsar una columna: ascendente, descendente y sin orden. */
function nextSort(sort, field) {
    if (sort?.field !== field) {
        return {field, direction: 'asc'}
    }
    return sort.direction === 'asc' ? {field, direction: 'desc'} : null
}

function SortableHeader({column, sort, onSort}) {
    const active = sort?.field === column.sortField
    const ascending = sort?.direction === 'asc'
    const Icon = !active ? IconSelector : ascending ? IconChevronUp : IconChevronDown
    return (
        <Table.Th w={column.width} aria-sort={active ? (ascending ? 'ascending' : 'descending') : 'none'}>
            <UnstyledButton onClick={() => onSort(column.sortField)}>
                <Group gap={4} wrap="nowrap">
                    <Text size="sm" fw={700}>{column.label}</Text>
                    <Icon size={14} aria-hidden/>
                </Group>
            </UnstyledButton>
        </Table.Th>
    )
}
