import {Select} from '@mantine/core'
import {formatKp} from '../../api/production/values.js'
import {yesNo} from '../../ui/format.js'
import TriStateFilter from '../../ui/TriStateFilter.jsx'
import {ACCESS_POINT_KINDS, kindLabel, sideLabel} from './accessPointKinds.js'
import {toId, toOption} from './formValues.js'
import {MASTERS} from './masterResources.js'
import MasterPage from './MasterPage.jsx'
import TrackAccessPointEditor from './TrackAccessPointEditor.jsx'
import {useReferenceCatalog} from './useMasters.js'

/**
 * infraestructura/accesos: los puntos de acceso a la vía (mto-configuration V28), por donde un vehículo
 * bivial sale de la carretera y se encarrila: su vía, su estación, su KP, el tipo, el lado y si admite
 * biviales. Se filtran en el servicio por texto, por paquete, por vía, por tipo y por estado, como en
 * perfiles: arriba se elige el paquete y después una de sus vías (cambiar de paquete la conserva si el
 * nuevo la tiene y la vacía si no); los dos viajan por su id. Sin un orden elegido salen vía a vía y por
 * KP, el orden del servicio, que también desempata cuando se ordena por una columna; el KP va en km+m
 * («110+176»). Cada cambio se publica y mto-resources lo ofrece al registrar dónde está un vehículo.
 */
export default function TrackAccessPointsPage() {
    const references = useReferenceCatalog({stations: true, tracks: true})
    const columns = [
        {key: 'name', label: 'Nombre', sortField: 'name', render: (row) => row.name},
        {key: 'track', label: 'Vía', sortField: 'track.name', render: (row) => references.trackName(row.trackId)},
        {key: 'station', label: 'Estación', sortField: 'station.name', render: (row) => references.stationName(row.stationId)},
        {key: 'kp', label: 'KP', sortField: 'kp', render: (row) => formatKp(row.kp)},
        {key: 'kind', label: 'Tipo', sortField: 'kind', render: (row) => kindLabel(row.kind)},
        {key: 'side', label: 'Lado', sortField: 'side', render: (row) => sideLabel(row.side)},
        {key: 'roadRailAccess', label: 'Biviales', sortField: 'roadRailAccess', render: (row) => yesNo(row.roadRailAccess)},
        {key: 'enabled', label: 'Activo', sortField: 'enabled', render: (row) => yesNo(row.enabled)},
    ]
    const tracksOf = (packageId) => (packageId === null ? references.trackOptions : references.trackOptionsIn(packageId))
    const filters = [
        {
            key: 'executionPackageId',
            render: (value, onChange, values, setFilters) => (
                <Select label="Paquete" w={200} searchable clearable nothingFoundMessage="No hay ninguno"
                        data={references.packageOptions} value={toOption(value)}
                        onChange={(option) => {
                            // La vía elegida se queda si el paquete nuevo la sigue ofreciendo; si no, se vacía.
                            const packageId = toId(option)
                            const keeps = values.trackId === null
                                || tracksOf(packageId).some((track) => track.value === toOption(values.trackId))
                            setFilters(keeps ? {executionPackageId: packageId} : {executionPackageId: packageId, trackId: null})
                        }}/>
            ),
        },
        {
            key: 'trackId',
            render: (value, onChange, values) => (
                <Select label="Vía" w={260} searchable clearable nothingFoundMessage="No hay ninguna"
                        data={tracksOf(values.executionPackageId)} value={toOption(value)} onChange={(option) => onChange(toId(option))}/>
            ),
        },
        {
            key: 'kind',
            render: (value, onChange) => (
                <Select label="Tipo" w={180} clearable data={ACCESS_POINT_KINDS} value={value} onChange={onChange}/>
            ),
        },
        {
            key: 'enabled',
            render: (value, onChange) => (
                <TriStateFilter label="Estado" labels={['Todos', 'Activos', 'Inactivos']} value={value} onChange={onChange}/>
            ),
        },
    ]
    return (
        <MasterPage master={MASTERS.trackAccessPoints} columns={columns} filters={filters} references={references}
                    renderEditor={({row, onClose}) => <TrackAccessPointEditor row={row} references={references} onClose={onClose}/>}/>
    )
}
