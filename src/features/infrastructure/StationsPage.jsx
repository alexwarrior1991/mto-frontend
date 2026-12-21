import {Select} from '@mantine/core'
import {toId, toOption} from './formValues.js'
import {MASTERS} from './masterResources.js'
import MasterPage from './MasterPage.jsx'
import StationEditor from './StationEditor.jsx'
import {useReferenceCatalog} from './useMasters.js'

/**
 * infraestructura/estaciones: cada estación con su nombre completo (Modi'n Merkaz, mto-configuration
 * V34), su código (MOM) y el nombre de su paquete de ejecución, en ese orden de izquierda a derecha. Se filtran en el servicio por texto,
 * que mira también el nombre completo, y por paquete, que viaja por su id: las del EP6 y ninguna más.
 */
export default function StationsPage() {
    const references = useReferenceCatalog()
    const columns = [
        {key: 'fullName', label: 'Nombre', sortField: 'fullName', render: (row) => row.fullName ?? ''},
        {key: 'name', label: 'Código', sortField: 'name', render: (row) => row.name},
        {
            key: 'executionPackage', label: 'Paquete de ejecución', sortField: 'executionPackage.name',
            render: (row) => references.packageName(row.executionPackageId),
        },
    ]
    const filters = [{
        key: 'executionPackageId',
        render: (value, onChange) => (
            <Select label="Paquete" w={240} searchable clearable nothingFoundMessage="No hay ninguno"
                    data={references.packageOptions} value={toOption(value)} onChange={(option) => onChange(toId(option))}/>
        ),
    }]
    return (
        <MasterPage master={MASTERS.stations} columns={columns} filters={filters} references={references}
                    renderEditor={({row, onClose}) => <StationEditor row={row} references={references} onClose={onClose}/>}/>
    )
}
