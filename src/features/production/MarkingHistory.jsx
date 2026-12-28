import {Badge, Stack, Text} from '@mantine/core'
import {IconArrowBackUp} from '@tabler/icons-react'
import {useState} from 'react'
import ConfirmModal from '../../ui/ConfirmModal.jsx'
import {formatDateTime} from '../../ui/format.js'
import {notifySuccess} from '../../ui/notifySuccess.js'
import RowActionButton from '../../ui/RowActionButton.jsx'
import ServerDataTable from '../../ui/ServerDataTable.jsx'
import {join, quantityText} from './productionTexts.js'
import {MARKINGS_PAGE_SIZE, useMarkingAction, useMarkings} from './useProduction.js'

const NAMES_SHOWN = 4

/** Los primeros nombres y cuántos más hay: una marca de un paquete entero toca decenas de vías. */
function some(names) {
    return names.length <= NAMES_SHOWN ? names.join(', ') : `${names.slice(0, NAMES_SHOWN).join(', ')} y ${names.length - NAMES_SHOWN} más`
}

const amount = (elements, metres) => join(elements > 0 ? quantityText(elements, 'UNIT') : null, Number(metres) > 0 ? quantityText(metres, 'METRE') : null) || '0'

/** Lo marcado a mano en un paquete, lo más reciente primero, con quién y cuándo; cada marca se deshace entera. */
export default function MarkingHistory({packageId, names}) {
    const [page, setPage] = useState(1)
    const list = useMarkings(packageId, page)
    const acting = useMarkingAction()
    const [undoing, setUndoing] = useState(null)
    const undo = () => acting.mutate({action: 'undo', id: undoing.id}, {
        onSuccess: () => notifySuccess('Deshecho: vuelve a estar pendiente'),
        onSettled: () => setUndoing(null),
    })
    const what = (marking) => some(marking.activities.map((activity) => activity.name))

    const columns = [
        {key: 'when', label: 'Cuándo', render: (marking) => formatDateTime(marking.markedAt)},
        {key: 'who', label: 'Quién', render: (marking) => marking.markedBy},
        {key: 'tracks', label: 'Vías', render: (marking) => some(marking.trackIds.map((id) => names.trackName(id)))},
        {key: 'activities', label: 'Actividades', render: what},
        {key: 'amount', label: 'Marcado', render: (marking) => amount(marking.elements, marking.metres)},
        {key: 'left', label: 'Sigue puesto', render: (marking) => amount(marking.remainingElements, marking.remainingMetres)},
        {key: 'notes', label: 'Nota', render: (marking) => marking.notes ?? ''},
        {key: 'state', label: '', render: (marking) => (marking.undoneAt
            ? <Badge variant="light" color="gray" tt="none">{`Deshecho por ${marking.undoneBy}`}</Badge> : null)},
    ]
    return (
        <Stack>
            <Text size="sm" c="dimmed">Deshacer quita del avance lo que siga puesto de esa marca. Lo de los partes diarios no se toca.</Text>
            <ServerDataTable ariaLabel="Lo marcado a mano" columns={columns} rows={list.data?.content ?? []} loading={list.isPending}
                             emptyText={list.isError ? 'No se ha podido leer la lista.' : 'Todavía no se ha marcado nada a mano en este paquete.'}
                             sort={null} onSortChange={() => {}} page={page} pageSize={MARKINGS_PAGE_SIZE}
                             totalElements={list.data?.totalElements ?? 0} onPageChange={setPage} minWidth={1100}
                             rowActions={(marking) => (marking.undoneAt ? null : (
                                 <RowActionButton label={`Deshacer lo marcado el ${formatDateTime(marking.markedAt)}`} tooltip="Deshacer" icon={IconArrowBackUp}
                                                  color="red" onClick={() => setUndoing(marking)}/>
                             ))}/>
            {undoing && (
                <ConfirmModal title="Deshacer lo marcado" confirmLabel="Deshacer" cancelLabel="Volver" loading={acting.isPending}
                              onConfirm={undo} onClose={() => setUndoing(null)}>
                    Vuelve a quedar pendiente lo que siga puesto de {what(undoing)}: {amount(undoing.remainingElements, undoing.remainingMetres)}. La marca sigue
                    en la lista, con quién la deshizo.
                </ConfirmModal>
            )}
        </Stack>
    )
}
