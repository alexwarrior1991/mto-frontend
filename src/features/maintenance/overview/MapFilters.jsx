import {Button, Chip, Group, Input, Select, TextInput} from '@mantine/core'
import {IconFilterOff} from '@tabler/icons-react'
import {useState} from 'react'
import {ASSET_TYPE, CHECK_STATE, DEFECT_SEVERITY, DEFECT_SITUATION} from '../../../api/maintenance/enums.js'
import {formatKp} from '../../../api/production/values.js'
import {ReferenceSelect, ReferencesMultiSelect} from '../../infrastructure/ReferencePickers.jsx'
import {PeriodPicker} from '../../../ui/dashboard/controls.jsx'
import {ALL_PACKAGES, CHECKED_TYPES, hasFilters, kpOf, NO_FILTERS} from './overviewSelection.js'

const PLURALS = {PROFILE: 'Perfiles', DISCONNECTOR: 'Seccionadores', SECTION_INSULATOR: 'Aisladores de sección'}
const SEVERITIES = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW']

/** De qué se dibuja el mapa: el paquete, sus vías y el periodo. */
export function MapScope({names, selection, onSelect}) {
    const {packageId, trackIds} = selection
    const everything = packageId === ALL_PACKAGES
    const packageOptions = [{value: ALL_PACKAGES, label: 'Todos los paquetes'}, ...names.packageOptions]
    const tracks = everything || packageId === null ? names.trackOptions : names.trackOptionsIn(Number(packageId))
    return (
        <>
            <ReferenceSelect label="Paquete" w={220} options={packageOptions} value={packageId}
                             onChange={(next) => onSelect({packageId: next ?? ALL_PACKAGES, trackIds: [], stationId: null})}/>
            <ReferencesMultiSelect label="Vías" placeholder={trackIds.length === 0 ? 'Todas' : undefined} w={300} options={tracks} value={trackIds}
                                   onChange={(next) => onSelect({trackIds: next})}/>
            <PeriodPicker value={selection} onChange={onSelect}/>
        </>
    )
}

/** Lo que se busca en el mapa. Nada desaparece: lo que no casa se atenúa, y así se ve dónde cae lo que sí. */
export function MapFilters({names, selection, onSelect}) {
    const {packageId, stationId, types, states, severities, defects} = selection
    const stations = packageId === null || packageId === ALL_PACKAGES ? names.stationOptions : names.stationOptionsIn(Number(packageId))
    return (
        <Group align="flex-end" gap="md" role="group" aria-label="Buscar en el mapa">
            <ReferenceSelect label="Estación" placeholder="Todas" w={220} options={stations} value={stationId} onChange={(next) => onSelect({stationId: next})}/>
            <Chips label="Activos" options={CHECKED_TYPES.map((type) => [type, PLURALS[type] ?? ASSET_TYPE.label(type)])} value={types}
                   onChange={(next) => onSelect({types: next})}/>
            <Chips label="Estado" options={['CHECKED', 'IN_PROGRESS', 'PENDING'].map((state) => [state, CHECK_STATE.label(state)])} value={states}
                   onChange={(next) => onSelect({states: next})}/>
            <Select label="Defectos" placeholder="Con y sin defectos" clearable w={250} data={DEFECT_SITUATION.selectable()} value={defects}
                    onChange={(next) => onSelect({defects: next})}/>
            <Chips label="Gravedad" options={SEVERITIES.map((severity) => [severity, DEFECT_SEVERITY.label(severity)])} value={severities}
                   onChange={(next) => onSelect({severities: next})}/>
            <KpInput label="Desde KP" value={selection.fromKp} onChange={(next) => onSelect({fromKp: next})}/>
            <KpInput label="Hasta KP" value={selection.toKp} onChange={(next) => onSelect({toKp: next})}/>
            {hasFilters(selection) && (
                <Button variant="subtle" leftSection={<IconFilterOff size={16}/>} onClick={() => onSelect(NO_FILTERS)}>Quitar filtros</Button>
            )}
        </Group>
    )
}

/** Varios valores a un toque; ninguno es todos. */
function Chips({label, options, value, onChange}) {
    return (
        <Input.Wrapper label={label}>
            <Chip.Group multiple value={value} onChange={onChange}>
                <Group gap={6} mih={36} role="group" aria-label={label}>
                    {options.map(([option, text]) => <Chip key={option} value={option} size="xs" variant="light">{text}</Chip>)}
                </Group>
            </Chip.Group>
        </Input.Wrapper>
    )
}

/** Un kp, «17+525» o en metros: se busca al salir del campo o con Intro, y uno mal escrito se dice y no viaja. */
function KpInput({label, value, onChange}) {
    const [typed, setTyped] = useState(null)
    const text = typed ?? formatKp(value)
    const wrong = text.trim() !== '' && kpOf(text) === ''
    const commit = () => {
        if (typed !== null && !wrong) {
            onChange(kpOf(typed))
            setTyped(null)
        }
    }
    return <TextInput label={label} placeholder="17+525" w={120} value={text} error={wrong ? 'KP no válido' : null}
                      onChange={(event) => setTyped(event.currentTarget.value)} onBlur={commit}
                      onKeyDown={(event) => event.key === 'Enter' && commit()}/>
}
