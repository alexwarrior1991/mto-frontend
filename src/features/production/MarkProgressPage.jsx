import {Button, Group, MultiSelect, Stack, Text, TextInput, Title} from '@mantine/core'
import {IconRefresh} from '@tabler/icons-react'
import {useQueryClient} from '@tanstack/react-query'
import {useState} from 'react'
import {useSearchParams} from 'react-router'
import LazyTabs from '../../ui/LazyTabs.jsx'
import {useConfigurationNames} from '../infrastructure/useConfigurationNames.js'
import MarkByActivity from './MarkByActivity.jsx'
import MarkingHistory from './MarkingHistory.jsx'
import MarkOneByOne from './MarkOneByOne.jsx'
import PackageFilter from './PackageFilter.jsx'
import {ENTRY_LENGTHS} from './productionForms.js'
import {ratioText} from './productionTexts.js'
import {productionKey, useProgressByTrack} from './useProduction.js'

const PACKAGE_PARAM = 'executionPackageId'
const TRACK_PARAM = 'trackId'
const VIEW_PARAM = 'view'
const VIEWS = ['activities', 'elements', 'history']

const idOf = (value) => (/^\d{1,15}$/.test(value ?? '') ? Number(value) : null)
const idsOf = (value) => [...new Set((value ?? '').split(',').map((part) => idOf(part.trim())).filter((id) => id !== null))]

/**
 * produccion/marcar: poner a mano el avance de lo que ya estaba hecho antes de usar la aplicación, sin parte diario
 * (el port de MarkProgressView). Se elige el paquete y una, varias o todas sus vías, y se marca de dos formas: por
 * actividad, al 100 % (MarkByActivity), o uno a uno, tocando postes, ménsulas, equipos o cantones sueltos
 * (MarkOneByOne). Todo lo marcado queda en «Lo marcado», con quién y cuándo, y se deshace.
 *
 * Es de quien aprueba los partes (production-supervise y production-write): aquí no hay nadie detrás que lo revise.
 * El paquete, las vías y el apartado viajan en la URL, como en el mapa, para que el enlace lleve a lo mismo también
 * en el backoffice.
 */
export default function MarkProgressPage({title}) {
    const [params, setParams] = useSearchParams()
    const queryClient = useQueryClient()
    const names = useConfigurationNames({tracks: true})
    const packageId = idOf(params.get(PACKAGE_PARAM))
    const trackIds = idsOf(params.get(TRACK_PARAM))
    const view = VIEWS.includes(params.get(VIEW_PARAM)) ? params.get(VIEW_PARAM) : VIEWS[0]
    const [notes, setNotes] = useState('')
    // La actividad con la que se llegó al apartado uno a uno desde «Elegir postes».
    const [picked, setPicked] = useState(null)
    const tracks = useProgressByTrack(packageId, null, {enabled: packageId !== null})
    const rows = packageId === null ? [] : tracks.data ?? []

    const choose = ({nextPackage = packageId, nextTracks = trackIds, nextView = view}) => {
        const next = new URLSearchParams()
        if (nextPackage !== null) {
            next.set(PACKAGE_PARAM, String(nextPackage))
        }
        if (nextTracks.length > 0) {
            next.set(TRACK_PARAM, nextTracks.join(','))
        }
        if (nextView !== VIEWS[0]) {
            next.set(VIEW_PARAM, nextView)
        }
        setParams(next, {replace: true})
    }
    const options = rows.map((row) => ({value: String(row.trackId), label: `${names.trackName(row.trackId)} · ${ratioText(row.ratio)}`}))
    for (const id of trackIds) {
        if (!options.some((option) => option.value === String(id))) {
            options.push({value: String(id), label: names.trackName(id)})
        }
    }
    const shared = {packageId, names, notes}

    return (
        <Stack>
            <Title order={2}>{title}</Title>
            <Text size="sm" c="dimmed">
                Para lo que ya estaba hecho antes de usar la aplicación. Lo que se haga desde ahora se registra en los partes diarios.
            </Text>
            <Group align="flex-end" gap="sm">
                <PackageFilter names={names} value={packageId} withAsterisk placeholder="Elige un paquete"
                               onChange={(next) => choose({nextPackage: next, nextTracks: []})}/>
                <MultiSelect label="Vías" w={{base: '100%', sm: 420}} searchable clearable data={options} value={trackIds.map(String)}
                             disabled={packageId === null} placeholder={trackIds.length === 0 ? 'Todas las del paquete' : undefined}
                             nothingFoundMessage="Ninguna vía con algo que construir" onChange={(next) => choose({nextTracks: next.map(Number)})}/>
                <TextInput label="Nota" placeholder="Por ejemplo: hecho antes de 2026" w={{base: '100%', sm: 320}} maxLength={ENTRY_LENGTHS.notes}
                           value={notes} onChange={(event) => setNotes(event.currentTarget.value)}/>
                <Button variant="default" leftSection={<IconRefresh size={16}/>} disabled={packageId === null}
                        onClick={() => void queryClient.invalidateQueries({queryKey: productionKey()})}>
                    Actualizar
                </Button>
            </Group>
            {packageId === null
                ? <Text>Elige el paquete de ejecución de lo que quieres marcar.</Text>
                : (
                    <LazyTabs key={packageId} value={view} onChange={(nextView) => choose({nextView})} tabs={[
                        {value: 'activities', label: 'Por actividad', render: () => (
                            <MarkByActivity {...shared} trackIds={trackIds} onPick={(activity) => {
                                setPicked((last) => ({kind: activity.scope, code: activity.code, turn: (last?.turn ?? 0) + 1}))
                                choose({nextView: 'elements'})
                            }}/>
                        )},
                        {value: 'elements', label: 'Uno a uno', render: () => (
                            <MarkOneByOne key={picked?.turn ?? 0} {...shared} trackIds={trackIds.length > 0 ? trackIds : rows.map((row) => row.trackId)}
                                          loading={tracks.isPending} picked={picked}/>
                        )},
                        {value: 'history', label: 'Lo marcado', render: () => <MarkingHistory packageId={packageId} names={names}/>},
                    ]}/>
                )}
        </Stack>
    )
}
