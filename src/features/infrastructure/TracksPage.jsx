import {Select} from '@mantine/core'
import {IconChartBar, IconTimeline, IconTrashX} from '@tabler/icons-react'
import {useQueryClient} from '@tanstack/react-query'
import {useState} from 'react'
import {useNavigate} from 'react-router'
import {trackSchematic} from '../../api/configuration/masters.js'
import {P} from '../../auth/permissions.js'
import {useSession} from '../../auth/sessionContext.js'
import {yesNo} from '../../ui/format.js'
import RowActionButton from '../../ui/RowActionButton.jsx'
import TriStateFilter from '../../ui/TriStateFilter.jsx'
import {trackProgressPath} from '../links.js'
import {toId, toOption} from './formValues.js'
import {MASTERS, nameOf} from './masterResources.js'
import MasterPage from './MasterPage.jsx'
import TrackEditor from './TrackEditor.jsx'
import TrackSchematicModal from './TrackSchematicModal.jsx'
import TrackWholeDeleteModal from './TrackWholeDeleteModal.jsx'
import {useReferenceCatalog} from './useMasters.js'

/**
 * infraestructura/vias: cada vía con su paquete, las estaciones que atraviesa y si está activa. Arriba,
 * sus filtros, todos en el servicio: el texto, el paquete y la estación (por su id: las del EP6 y
 * ninguna más; con un paquete elegido, la estación se elige entre las suyas, y cambiar de paquete la
 * conserva si el nuevo la tiene), el estado y si tiene perfiles. Cada fila ofrece su esquema, también
 * a quien solo lee: es una consulta. Con production-read ofrece además
 * «Avance», que lleva al avance de la obra en esa vía (produccion/vias/:trackId).
 *
 * «Borrar» no borra una vía de la que cuelga algo (409 BUS-002, con qué y cuánto). Para eso está, con
 * el mismo permiso (config-delete), «Borrar la vía entera», que se la lleva con todo lo suyo y tiene
 * su propia confirmación (TrackWholeDeleteModal).
 */
export default function TracksPage() {
    const references = useReferenceCatalog({stations: true})
    const queryClient = useQueryClient()
    const navigate = useNavigate()
    const seesProgress = useSession().has(P.PRODUCTION_READ)
    const [schematic, setSchematic] = useState(null)
    const [deletingWhole, setDeletingWhole] = useState(null)

    // Una llamada, y lo que se ve es lo que llegó en ella: la proyección ya viene ordenada y cacheada
    // en el servicio. Si falla, el aviso lo da queryClient.js y no se abre ninguna ventana.
    const openSchematic = async (row) => {
        try {
            setSchematic(await queryClient.fetchQuery({
                queryKey: ['configuration', 'tracks', row.id, 'schematic'],
                queryFn: ({signal}) => trackSchematic(row.id, {signal}),
                staleTime: 0,
            }))
        } catch {
            setSchematic(null)
        }
    }

    const columns = [
        {key: 'name', label: 'Nombre', sortField: 'name', render: (row) => row.name},
        {
            key: 'executionPackage', label: 'Paquete de ejecución', sortField: 'executionPackage.name',
            render: (row) => references.packageName(row.executionPackageId),
        },
        {
            key: 'stations', label: 'Estaciones',
            render: (row) => (row.stationIds ?? []).map((id) => references.stationName(id)).join(', '),
        },
        {key: 'enabled', label: 'Activa', sortField: 'enabled', render: (row) => yesNo(row.enabled)},
    ]
    const stationsOf = (packageId) => (packageId === null ? references.stationOptions : references.stationOptionsIn(packageId))
    const filters = [
        {
            key: 'executionPackageId',
            render: (value, onChange, values, setFilters) => (
                <Select label="Paquete" w={200} searchable clearable nothingFoundMessage="No hay ninguno"
                        data={references.packageOptions} value={toOption(value)}
                        onChange={(option) => {
                            // La estación elegida se queda si el paquete nuevo la sigue ofreciendo; si no, se vacía.
                            const packageId = toId(option)
                            const keeps = values.stationId === null
                                || stationsOf(packageId).some((station) => station.value === toOption(values.stationId))
                            setFilters(keeps ? {executionPackageId: packageId} : {executionPackageId: packageId, stationId: null})
                        }}/>
            ),
        },
        {
            key: 'stationId',
            render: (value, onChange, values) => (
                <Select label="Estación" w={220} searchable clearable nothingFoundMessage="No hay ninguna"
                        data={stationsOf(values.executionPackageId)} value={toOption(value)}
                        onChange={(option) => onChange(toId(option))}/>
            ),
        },
        {
            key: 'enabled',
            render: (value, onChange) => (
                <TriStateFilter label="Estado" labels={['Todas', 'Activas', 'Inactivas']} value={value} onChange={onChange}/>
            ),
        },
        {
            key: 'hasProfiles',
            render: (value, onChange) => (
                <TriStateFilter label="Perfiles" labels={['Todas', 'Con perfiles', 'Sin perfiles']} value={value} onChange={onChange}/>
            ),
        },
    ]

    return (
        <>
            <MasterPage master={MASTERS.tracks} columns={columns} filters={filters} references={references}
                        rowActions={(row) => (
                            <>
                                <RowActionButton label={`Esquema ${nameOf(row)}`} tooltip="Esquema" icon={IconTimeline}
                                                 onClick={() => void openSchematic(row)}/>
                                {seesProgress && (
                                    <RowActionButton label={`Avance ${nameOf(row)}`} tooltip="Avance de la obra" icon={IconChartBar}
                                                     onClick={() => navigate(trackProgressPath(row.id))}/>
                                )}
                            </>
                        )}
                        deleteActions={(row) => (
                            <RowActionButton label={`Borrar la vía entera ${nameOf(row)}`} tooltip="Borrar la vía entera"
                                             icon={IconTrashX} color="red" onClick={() => setDeletingWhole(row)}/>
                        )}
                        renderEditor={({row, onClose}) => <TrackEditor row={row} references={references} onClose={onClose}/>}/>
            {schematic && <TrackSchematicModal schematic={schematic} onClose={() => setSchematic(null)}/>}
            {deletingWhole && <TrackWholeDeleteModal track={deletingWhole} onClose={() => setDeletingWhole(null)}/>}
        </>
    )
}
