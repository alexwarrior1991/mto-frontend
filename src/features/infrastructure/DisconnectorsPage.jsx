import {Select} from '@mantine/core'
import {yesNo} from '../../ui/format.js'
import TriStateFilter from '../../ui/TriStateFilter.jsx'
import DisconnectorEditor from './DisconnectorEditor.jsx'
import {codeOf, toId, toOption} from './formValues.js'
import {MASTERS} from './masterResources.js'
import MasterPage from './MasterPage.jsx'
import {disconnectorProfileLabel} from './references.js'
import {useReferenceCatalog} from './useMasters.js'

/**
 * infraestructura/seccionadores: cada seccionador con su estación, su función y el perfil del que
 * cuelga. El perfil sale de la propia fila (profileCode y profileKp), porque la lista no va perfil por
 * perfil. Las vías se cargan para nombrar la conectada de uno que pone dos en paralelo y para el
 * editor, donde uno sin poste elige la suya. «Paquete» filtra en el servicio por su id: los de sus estaciones, los de
 * los postes de sus vías y los que dicen como suya una de sus vías.
 */
export default function DisconnectorsPage() {
    const references = useReferenceCatalog({stations: true, tracks: true})
    const columns = [
        {key: 'name', label: 'Nombre', sortField: 'name', render: (row) => row.name},
        {key: 'station', label: 'Estación', sortField: 'station.name', render: (row) => references.stationName(row.stationId)},
        {
            key: 'function', label: 'Función', sortField: 'disconnectorFunction.code',
            render: (row) => codeOf(row.disconnectorFunction),
        },
        {key: 'profile', label: 'Perfil', sortField: 'profile.profileId', render: (row) => disconnectorProfileLabel(row)},
        {key: 'onLoad', label: 'En carga', sortField: 'onLoad', render: (row) => yesNo(row.onLoad)},
        // La suya sin poste; con poste, la que maniobra si no es la del poste, y vacía si es esa.
        {key: 'track', label: 'Vía propia', render: (row) => references.trackName(row.trackId)},
        {key: 'connectedTrack', label: 'Vía conectada', render: (row) => references.trackName(row.connectedTrackId)},
    ]
    const filters = [
        {
            key: 'executionPackageId',
            render: (value, onChange) => (
                <Select label="Paquete" w={240} searchable clearable nothingFoundMessage="No hay ninguno"
                        data={references.packageOptions} value={toOption(value)} onChange={(option) => onChange(toId(option))}/>
            ),
        },
        {
            key: 'onLoad',
            render: (value, onChange) => (
                <TriStateFilter label="Carga" labels={['Todos', 'En carga', 'Sin carga']} value={value} onChange={onChange}/>
            ),
        },
    ]
    return (
        <MasterPage master={MASTERS.disconnectors} columns={columns} filters={filters} references={references}
                    renderEditor={({row, onClose}) => <DisconnectorEditor row={row} references={references} onClose={onClose}/>}/>
    )
}
