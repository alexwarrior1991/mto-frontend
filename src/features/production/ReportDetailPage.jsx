import {Alert, Badge, Button, Center, Group, Loader, Stack, Text, Title, Tooltip} from '@mantine/core'
import {
    IconArrowLeft,
    IconCheck,
    IconHistory,
    IconPencil,
    IconPackage,
    IconPlus,
    IconRefresh,
    IconReload,
    IconSend,
    IconTrash,
    IconTruck,
    IconUsers,
    IconX,
} from '@tabler/icons-react'
import {useState} from 'react'
import {Navigate, useNavigate, useParams} from 'react-router'
import {NotFoundError} from '../../api/errors.js'
import {
    ELEMENT_TYPE,
    isDraft,
    isRemovableMaterial,
    isSubmitted,
    isSyncableMaterial,
    MATERIAL_SYNC_STATUS,
    PERSON_ROLE,
    REPORT_STATUS,
    WORK_SHIFT,
} from '../../api/production/enums.js'
import {reportRevisionsPath, reportVehicleLabel, reportVehiclesOf} from '../../api/production/reports.js'
import {teamLabel} from '../../api/production/values.js'
import {P} from '../../auth/permissions.js'
import {useSession} from '../../auth/sessionContext.js'
import ConfirmModal from '../../ui/ConfirmModal.jsx'
import DataTable from '../../ui/DataTable.jsx'
import {errorMessage} from '../../ui/errors/messages.js'
import {formatDate, formatDateTime, formatQuantity, shortId} from '../../ui/format.js'
import {notifySuccess, notifyWarning} from '../../ui/notifySuccess.js'
import RevisionsModal from '../../ui/RevisionsModal.jsx'
import RowActionButton from '../../ui/RowActionButton.jsx'
import {useConfigurationNames} from '../infrastructure/useConfigurationNames.js'
import {useStockNames} from '../maintenance/useMaintenanceNames.js'
import {REPORTS_PATH} from './productionRoutes.js'
import {countText, describeReport, elementLabel, join, quantityText, reportLabel, reportStatusColor, stretchText} from './productionTexts.js'
import ReportEditorModal from './ReportEditorModal.jsx'
import {AddEntriesModal, AddMaterialModal, PeopleModal, RejectModal, VehiclesModal} from './ReportModals.jsx'
import {useFleet, useReport, useReportAction} from './useProduction.js'

/** El color de la salida de una línea de material: verde hecha, amarillo sin respuesta, rojo rechazada. */
function materialColor(status) {
    return {SYNCED: 'green', FAILED: 'yellow', REJECTED: 'red'}[status] ?? 'gray'
}

/** produccion/partes/:reportId: la ficha de un parte diario (el port de DailyReportDetailView), con key por id. */
export default function ReportDetailPage() {
    const {reportId} = useParams()
    return <ReportDetail key={reportId} reportId={reportId}/>
}

/**
 * La cabecera, quién trabajó y lo que se hizo. Solo un borrador se edita (production-write): sus datos, sus
 * personas y sus líneas, y se envía. Uno enviado se aprueba o se rechaza con su motivo, que lo devuelve a
 * borrador (production-supervise y production-write). Uno aprobado ya no cambia. Borrar un borrador pide
 * production-delete. Solo se ofrece lo que el estado admite; decide el servicio (409 RPT-001), y que el
 * parte sea del ámbito de quien escribe, también (403 SCP-403).
 *
 * Los vehículos con los que se trabajó se ven siempre y, en un borrador, se cambian enteros («Vehículos»),
 * salvo ante un servicio anterior, que no tiene su flota (404).
 *
 * El material gastado se apunta en el borrador (con stock-read, para buscarlo en el almacén) y sale de
 * mto-stock al enviar el parte: cada línea dice cómo fue su salida, y la que quedó sin respuesta o rechazada
 * se vuelve a pedir con «Sincronizar». Lo que ya salió no se quita.
 */
function ReportDetail({reportId}) {
    const session = useSession()
    const canWrite = session.has(P.PRODUCTION_WRITE)
    const canSupervise = session.hasAll(P.PRODUCTION_SUPERVISE, P.PRODUCTION_WRITE)
    const canDelete = session.has(P.PRODUCTION_DELETE)
    const navigate = useNavigate()
    const names = useConfigurationNames({tracks: true})
    const report = useReport(reportId)
    // Los almacenes solo se guardan como id: su nombre se pide a mto-stock (sin stock-read, #id).
    const warehouses = useStockNames('warehouses', (report.data?.materials ?? []).map((line) => line.warehouseId))
    // La flota solo hace falta para cambiar los vehículos de un borrador.
    const fleet = useFleet({enabled: canWrite && isDraft(report.data)})
    const acting = useReportAction()
    // El diálogo abierto: 'edit', 'people', 'vehicles', 'entries', 'submit', 'approve', 'reject', 'delete', 'history' o {removeEntry}.
    const [dialog, setDialog] = useState(null)
    const close = () => setDialog(null)

    if (report.error instanceof NotFoundError) {
        return <Navigate to={REPORTS_PATH} replace/>
    }
    if (report.isError && !report.data) {
        return (
            <Stack align="flex-start">
                <Text>No se ha podido leer el parte: {errorMessage(report.error)}</Text>
                <Group>
                    <Button variant="default" leftSection={<IconArrowLeft size={16}/>} onClick={() => navigate(REPORTS_PATH)}>Volver a la lista</Button>
                    <Button leftSection={<IconRefresh size={16}/>} loading={report.isFetching} onClick={() => void report.refetch()}>Reintentar</Button>
                </Group>
            </Stack>
        )
    }
    if (!report.data) {
        return <Center py="xl"><Loader aria-label="Cargando el parte"/></Center>
    }

    const current = report.data
    const draft = isDraft(current)
    const editable = draft && canWrite
    const people = current.people ?? []
    const entries = current.entries ?? []
    const materials = current.materials ?? []
    const vehicles = reportVehiclesOf(current)
    // Un servicio anterior no tiene la flota (404) ni la ruta de los vehículos: no se ofrece cambiarlos.
    const offersVehicles = editable && !(fleet.error instanceof NotFoundError)
    const act = (action, done, extra = {}) => acting.mutate({action, id: current.id, ...extra}, {
        onSuccess: (result) => {
            if (action === 'syncMaterial' && result?.stockStatus !== 'SYNCED') {
                // El servicio responde 200 también cuando el almacén no hizo la salida: lo dice la línea que devuelve.
                notifyWarning(['El almacén no ha hecho la salida', MATERIAL_SYNC_STATUS.label(result?.stockStatus), result?.stockError]
                    .filter(Boolean).join(': '))
                return
            }
            notifySuccess(done)
            if (action === 'delete') {
                navigate(REPORTS_PATH)
            }
        },
        onSettled: close,
    })

    const peopleColumns = [
        {key: 'name', label: 'Persona', render: (person) => join(person.code, person.fullName)},
        {key: 'role', label: 'Como', render: (person) => PERSON_ROLE.label(person.role)},
        {key: 'hours', label: 'Horas', render: (person) => formatQuantity(person.hours)},
    ]
    const entryColumns = [
        {key: 'activity', label: 'Actividad', render: (entry) => entry.activityName},
        {key: 'on', label: 'Sobre', render: (entry) => (entry.element
            ? `${ELEMENT_TYPE.label(entry.element.type)} ${elementLabel(entry.element)}${entry.element.enabled === false ? ' (retirado)' : ''}`
            : join(`Cantón ${entry.wireRun?.code ?? ''}`, stretchText(entry)))},
        {key: 'track', label: 'Vía', render: (entry) => names.trackName((entry.element ?? entry.wireRun)?.trackId)},
        {key: 'quantity', label: 'Cantidad', render: (entry) => quantityText(entry.quantity, entry.unit)},
        {key: 'notes', label: 'Notas', render: (entry) => entry.notes ?? ''},
    ]

    const materialColumns = [
        {key: 'material', label: 'Material', render: (line) => join(line.materialCode, line.materialName) || shortId(line.materialId)},
        {key: 'warehouse', label: 'Almacén', render: (line) => warehouses.label(line.warehouseId)},
        {key: 'quantity', label: 'Cantidad', render: (line) => `${formatQuantity(line.quantity)} ${line.unitOfMeasure ?? ''}`.trim()},
        {key: 'notes', label: 'Notas', render: (line) => line.notes ?? ''},
        {key: 'status', label: 'Almacén: salida', render: (line) => (
            <Tooltip label={line.stockError ?? ''} disabled={!line.stockError} multiline maw={360} withArrow>
                <Badge variant="light" color={materialColor(line.stockStatus)}>{MATERIAL_SYNC_STATUS.label(line.stockStatus)}</Badge>
            </Tooltip>
        )},
    ]
    const materialActions = (line) => (
        <>
            {canWrite && isSyncableMaterial(current, line) && (
                <RowActionButton label={`Sincronizar ${line.materialCode ?? 'el material'}`} tooltip="Volver a pedir la salida al almacén"
                                 icon={IconReload} onClick={() => act('syncMaterial', 'Material sacado del almacén', {lineId: line.id})}/>
            )}
            {canWrite && isRemovableMaterial(current, line) && (
                <RowActionButton label={`Quitar ${line.materialCode ?? 'el material'}`} tooltip="Quitar" icon={IconTrash} color="red"
                                 onClick={() => act('removeMaterial', 'Material quitado', {lineId: line.id})}/>
            )}
        </>
    )

    return (
        <Stack>
            <Group gap="sm" align="center">
                <Title order={2}>{current.code}</Title>
                <Badge aria-label="Estado del parte" variant="light" color={reportStatusColor(current.status)}>
                    {REPORT_STATUS.label(current.status)}
                </Badge>
            </Group>
            <Stack gap={2} aria-label="Resumen del parte">
                <Text size="sm">
                    {[`Fecha: ${formatDate(current.reportDate)}`, `Turno: ${WORK_SHIFT.label(current.shift)}`,
                        `Equipo: ${teamLabel({code: current.teamCode, name: current.teamName})}`,
                        `Paquete: ${names.packageName(current.executionPackageId)}`,
                        `Horas-persona: ${formatQuantity(current.personHours)}`].join(' · ')}
                </Text>
                {[['Notas', current.notes], ['Incidencias', current.incidents]].filter(([, text]) => text?.trim()).map(([label, text]) => (
                    <Text key={label} size="sm">{`${label}: ${text}`}</Text>
                ))}
                {current.submittedAt && <Text size="sm" c="dimmed">{`Enviado por ${current.submittedBy} el ${formatDateTime(current.submittedAt)}`}</Text>}
                {current.approvedAt && <Text size="sm" c="dimmed">{`Aprobado por ${current.approvedBy} el ${formatDateTime(current.approvedAt)}`}</Text>}
            </Stack>
            {draft && current.rejectionReason && (
                <Alert color="yellow" title={`Rechazado por ${current.rejectedBy ?? '-'} el ${formatDateTime(current.rejectedAt)}`}>
                    {current.rejectionReason}
                </Alert>
            )}
            <Group gap="sm">
                {editable && <Button variant="default" leftSection={<IconPencil size={16}/>} onClick={() => setDialog('edit')}>Modificar</Button>}
                {editable && <Button leftSection={<IconSend size={16}/>} onClick={() => setDialog('submit')}>Enviar</Button>}
                {isSubmitted(current) && canSupervise && (
                    <>
                        <Button color="green" leftSection={<IconCheck size={16}/>} onClick={() => setDialog('approve')}>Aprobar</Button>
                        <Button variant="default" leftSection={<IconX size={16}/>} onClick={() => setDialog('reject')}>Rechazar</Button>
                    </>
                )}
                <Button variant="default" leftSection={<IconHistory size={16}/>} onClick={() => setDialog('history')}>Historial</Button>
                {draft && canDelete && (
                    <Button variant="default" color="red" leftSection={<IconTrash size={16}/>} onClick={() => setDialog('delete')}>Borrar</Button>
                )}
            </Group>

            <Group justify="space-between" align="flex-end" mt="md">
                <Title order={3}>Avance registrado</Title>
                <Group gap="sm">
                    <Text size="sm" c="dimmed">{countText(entries.length, 'línea', 'líneas')}</Text>
                    {editable && <Button size="xs" leftSection={<IconPlus size={14}/>} onClick={() => setDialog('entries')}>Registrar avance</Button>}
                </Group>
            </Group>
            <DataTable ariaLabel="Avance registrado" columns={entryColumns} rows={entries}
                       emptyText="Este parte no tiene avance registrado todavía." minWidth={800}
                       rowActions={editable ? (entry) => (
                           <RowActionButton label={`Quitar ${entry.activityName} de ${(entry.element ?? entry.wireRun)?.code ?? ''}`}
                                            tooltip="Quitar" icon={IconTrash} color="red" onClick={() => setDialog({removeEntry: entry})}/>
                       ) : null}/>

            <Group justify="space-between" align="flex-end" mt="md">
                <Title order={3}>Material gastado</Title>
                <Group gap="sm">
                    <Text size="sm" c="dimmed">{countText(materials.length, 'línea', 'líneas')}</Text>
                    {editable && session.has(P.STOCK_READ) && (
                        <Button size="xs" variant="default" leftSection={<IconPackage size={14}/>} onClick={() => setDialog('material')}>
                            Apuntar material
                        </Button>
                    )}
                </Group>
            </Group>
            <DataTable ariaLabel="Material gastado" columns={materialColumns} rows={materials}
                       emptyText="Este parte no tiene material apuntado." minWidth={800}
                       rowActions={canWrite ? materialActions : null}/>
            {draft && materials.length > 0 && (
                <Text size="sm" c="dimmed">El material sale del almacén cuando el parte se envía.</Text>
            )}

            <Group justify="space-between" align="flex-end" mt="md">
                <Title order={3}>Quién trabajó</Title>
                <Group gap="sm">
                    <Text size="sm" c="dimmed">{countText(people.length, 'persona', 'personas')}</Text>
                    {editable && (
                        <Button size="xs" variant="default" leftSection={<IconUsers size={14}/>} onClick={() => setDialog('people')}>Cambiar</Button>
                    )}
                </Group>
            </Group>
            <DataTable ariaLabel="Quién trabajó" columns={peopleColumns} rows={people} rowKey={(person) => person.personId}
                       emptyText="Este parte no tiene personas." minWidth={480}/>

            <Group justify="space-between" align="flex-end" mt="md">
                <Title order={3}>Vehículos</Title>
                <Group gap="sm">
                    <Text size="sm" c="dimmed">{countText(vehicles.length, 'vehículo', 'vehículos')}</Text>
                    {offersVehicles && (
                        <Button size="xs" variant="default" leftSection={<IconTruck size={14}/>} onClick={() => setDialog('vehicles')}>
                            Vehículos
                        </Button>
                    )}
                </Group>
            </Group>
            <Text size="sm" aria-label="Vehículos del parte">
                {vehicles.length === 0 ? 'Este parte no tiene vehículos.' : vehicles.map(reportVehicleLabel).join(', ')}
            </Text>

            {dialog === 'edit' && <ReportEditorModal report={current} names={names} onClose={close}/>}
            {dialog === 'people' && <PeopleModal report={current} onClose={close}/>}
            {dialog === 'vehicles' && <VehiclesModal report={current} fleet={fleet.data} onClose={close}/>}
            {dialog === 'entries' && <AddEntriesModal report={current} names={names} onClose={close}/>}
            {dialog === 'reject' && <RejectModal report={current} onClose={close}/>}
            {dialog === 'material' && <AddMaterialModal report={current} onClose={close}/>}
            {dialog === 'history' && (
                <RevisionsModal label={current.code} path={reportRevisionsPath(current.id)} describe={describeReport} onClose={close}/>
            )}
            {dialog === 'submit' && (
                <ConfirmModal title={`Enviar ${reportLabel(current)}`} confirmLabel="Enviar" cancelLabel="Volver" loading={acting.isPending}
                              onConfirm={() => act('submit', `Enviado el parte ${current.code}`)} onClose={close}>
                    Desde que se envía, lo registrado cuenta en el avance y el parte deja de poder cambiarse, salvo que se rechace.
                </ConfirmModal>
            )}
            {dialog === 'approve' && (
                <ConfirmModal title={`Aprobar ${reportLabel(current)}`} confirmLabel="Aprobar" cancelLabel="Volver" loading={acting.isPending}
                              onConfirm={() => act('approve', `Aprobado el parte ${current.code}`)} onClose={close}>
                    Un parte aprobado ya no cambia.
                </ConfirmModal>
            )}
            {dialog === 'delete' && (
                <ConfirmModal title={`Borrar ${reportLabel(current)}`} confirmLabel="Borrar" cancelLabel="Volver" loading={acting.isPending}
                              onConfirm={() => act('delete', `Borrado el parte ${current.code}`)} onClose={close}>
                    Se borra el borrador con sus personas y sus líneas; lo que tenía registrado vuelve a estar pendiente.
                </ConfirmModal>
            )}
            {dialog?.removeEntry && (
                <ConfirmModal title="Quitar la línea" confirmLabel="Quitar" cancelLabel="Volver" loading={acting.isPending}
                              onConfirm={() => act('removeEntry', 'Línea quitada', {entryId: dialog.removeEntry.id})} onClose={close}>
                    {`${dialog.removeEntry.activityName} sobre ${(dialog.removeEntry.element ?? dialog.removeEntry.wireRun)?.code ?? ''} `
                        + 'deja de estar registrado y se puede volver a registrar.'}
                </ConfirmModal>
            )}
        </Stack>
    )
}
