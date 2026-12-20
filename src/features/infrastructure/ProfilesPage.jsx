import {Select} from '@mantine/core'
import {IconFileDescription} from '@tabler/icons-react'
import {useState} from 'react'
import {formatKp} from '../../api/production/values.js'
import {formatQuantity} from '../../ui/format.js'
import RowActionButton from '../../ui/RowActionButton.jsx'
import {useCatalogue} from '../catalogues/useCatalogue.js'
import {describeEntry, sortRows} from '../catalogues/catalogueRows.js'
import {codeOf, toId, toOption} from './formValues.js'
import {MASTERS} from './masterResources.js'
import MasterPage from './MasterPage.jsx'
import ProfileEditor from './ProfileEditor.jsx'
import ProfileSheetModal from './ProfileSheetModal.jsx'
import {codesText} from './profileSheet.js'
import {profileLabel} from './references.js'
import {useReferenceCatalog} from './useMasters.js'

/**
 * infraestructura/perfiles: los perfiles (miles), filtrados en el servidor. Arriba se elige el paquete, después
 * una de sus vías (cambiar de paquete la conserva si el nuevo la tiene y la vacía si no) y el estado; los dos
 * primeros viajan por su id. Sin un orden elegido salen en el orden físico de cada vía, el del servicio, que
 * también desempata cuando se ordena por una columna. Cada fila dice lo principal de su perfil, con el KP en km+m
 * («17+525»), y ofrece su ficha, también a quien solo lee: el perfil dibujado con sus datos, y de ahí al anterior
 * y al siguiente de la vía (ProfileSheetModal).
 */
export default function ProfilesPage() {
    const references = useReferenceCatalog({tracks: true})
    const statuses = useCatalogue('profile-statuses')
    const statusOptions = sortRows(Array.isArray(statuses.data) ? statuses.data : [])
        .map((entry) => ({value: entry.code, label: describeEntry(entry)}))
    const [sheet, setSheet] = useState(null)

    const columns = [
        {key: 'profileId', label: 'Identificador', sortField: 'profileId', render: (row) => row.profileId},
        {key: 'kp', label: 'KP', sortField: 'kp', render: (row) => formatKp(row.kp)},
        {key: 'track', label: 'Vía', sortField: 'track.name', render: (row) => references.trackName(row.trackId)},
        {key: 'poleType', label: 'Tipo de poste', sortField: 'poleType.code', render: (row) => codeOf(row.poleType)},
        {
            key: 'cantilevers', label: 'Ménsulas',
            render: (row) => codesText((row.cantilevers ?? []).map((cantilever) => cantilever.cantileverType)),
        },
        {key: 'sectionings', label: 'Seccionamientos', render: (row) => codesText(row.sectionings)},
        {key: 'span', label: 'Vano (m)', render: (row) => formatQuantity(row.span)},
        {key: 'profileStatus', label: 'Estado', sortField: 'profileStatus.code', render: (row) => codeOf(row.profileStatus)},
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
            key: 'profileStatusCode',
            render: (value, onChange) => (
                <Select label="Estado" w={180} clearable data={statusOptions} value={value} onChange={onChange}/>
            ),
        },
    ]

    return (
        <>
            <MasterPage master={MASTERS.profiles} columns={columns} filters={filters} references={references} labelOf={profileLabel}
                        rowActions={(row) => (
                            <RowActionButton label={`Ficha de ${profileLabel(row)}`} tooltip="Ficha del perfil" icon={IconFileDescription}
                                             onClick={() => setSheet(row.id)}/>
                        )}
                        renderEditor={({row, onClose}) => <ProfileEditor row={row} references={references} onClose={onClose}/>}/>
            {sheet !== null && <ProfileSheetModal profileId={sheet} references={references} onClose={() => setSheet(null)}/>}
        </>
    )
}
