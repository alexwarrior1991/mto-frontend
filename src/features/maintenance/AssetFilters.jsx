import {Button, CloseButton, Group, SegmentedControl, Stack, TextInput} from '@mantine/core'
import {DateInput} from '@mantine/dates'
import {IconFilterOff} from '@tabler/icons-react'
import TriStateFilter from '../../ui/TriStateFilter.jsx'
import {DATE_FORMAT, parseTypedDate} from '../../ui/typedDates.js'
import {ReferenceSelect} from '../infrastructure/ReferencePickers.jsx'
import {ASSET_KINDS, assetKindOf, hasStation} from './assetSelection.js'

const PACKAGE_FIRST = 'Elige antes el paquete'

/**
 * Los filtros de los activos, en el orden en que se busca uno: qué es (a un toque), de qué paquete, y entre lo de ese
 * paquete, su vía o su estación. Hasta que no se elige el paquete la vía no se ofrece: «TRACK 1» existe en casi todos.
 * Un perfil no es de una estación (una vía larga cruza varias), así que con ellos ese filtro no sale.
 *
 * selection es {type, packageId, trackId, stationId}, que viaja en la URL; details, {name, enabled, dueBy}.
 */
export default function AssetFilters({names, selection, onSelect, details, onDetails, onClear}) {
    const {type, packageId, trackId, stationId} = selection
    const trackOptions = packageId === null ? names.trackOptions : names.trackOptionsIn(Number(packageId))
    const stationOptions = packageId === null ? names.stationOptions : names.stationOptionsIn(Number(packageId))
    const offers = (options, id) => options.some((option) => option.value === id)

    const choosePackage = (next) => onSelect({
        packageId: next,
        // La vía y la estación elegidas se quedan si el paquete nuevo las tiene; si no, se vacían.
        trackId: next !== null && offers(names.trackOptionsIn(Number(next)), trackId) ? trackId : null,
        stationId: next !== null && offers(names.stationOptionsIn(Number(next)), stationId) ? stationId : null,
    })

    return (
        <Stack gap="sm">
            <SegmentedControl aria-label="Tipo" value={type ?? ''} onChange={(value) => onSelect({type: value || null})}
                              data={ASSET_KINDS.map((kind) => ({value: kind.type ?? '', label: kind.label}))}
                              style={{alignSelf: 'flex-start', maxWidth: '100%', overflowX: 'auto'}}/>
            <Group align="flex-end" gap="sm">
                <ReferenceSelect label="Paquete" placeholder="Todos" w={220} options={names.packageOptions} value={packageId}
                                 onChange={choosePackage}/>
                <ReferenceSelect label="Vía" placeholder={packageId === null ? PACKAGE_FIRST : 'Todas las del paquete'} w={240}
                                 disabled={packageId === null && trackId === null} options={trackOptions} value={trackId}
                                 onChange={(value) => onSelect({trackId: value})}/>
                {hasStation(type) && (
                    <ReferenceSelect label="Estación" placeholder={packageId === null ? PACKAGE_FIRST : 'Todas las del paquete'} w={240}
                                     disabled={packageId === null && stationId === null} options={stationOptions} value={stationId}
                                     onChange={(value) => onSelect({stationId: value})}/>
                )}
                <TextInput label="Nombre" placeholder={assetKindOf(type).example} w={200} value={details.name}
                           onChange={(event) => onDetails({name: event.currentTarget.value})}
                           rightSection={details.name
                               ? <CloseButton size="sm" aria-label="Borrar el nombre" onClick={() => onDetails({name: ''})}/> : null}/>
                <TriStateFilter label="Estado" labels={['Todos', 'Activos', 'Desactivados']} value={details.enabled}
                                onChange={(enabled) => onDetails({enabled})}/>
                <DateInput label="Preventivo vence hasta" clearable w={190} valueFormat={DATE_FORMAT} dateParser={parseTypedDate}
                           placeholder="DD/MM/AAAA" value={details.dueBy} onChange={(dueBy) => onDetails({dueBy})}/>
                {onClear && (
                    <Button variant="subtle" leftSection={<IconFilterOff size={16}/>} onClick={onClear}>Quitar filtros</Button>
                )}
            </Group>
        </Stack>
    )
}
