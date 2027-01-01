import {Button, Group, Stack, Text, Title} from '@mantine/core'
import {DateInput} from '@mantine/dates'
import {IconSearch} from '@tabler/icons-react'
import {useState} from 'react'
import {useSearchParams} from 'react-router'
import {toLocalDateParam} from '../../api/dates.js'
import {teamLabel} from '../../api/production/values.js'
import DataTable from '../../ui/DataTable.jsx'
import {formatQuantity} from '../../ui/format.js'
import {DATE_FORMAT, parseTypedDate} from '../../ui/typedDates.js'
import {dayOf, idOf, numberOf} from '../../ui/urlParams.js'
import {useConfigurationNames} from '../infrastructure/useConfigurationNames.js'
import PackageFilter from './PackageFilter.jsx'
import {quantityText} from './productionTexts.js'
import {useTeamPerformance} from './useProduction.js'

/**
 * produccion/rendimientos: lo que rindió cada equipo en cada actividad entre dos fechas (el port de
 * PerformanceView). La cantidad, en cuántos días y con cuántas horas de persona, y lo que sale por día y
 * por hora de persona. Lo calcula el servicio con los partes enviados y aprobados; las horas de un parte
 * se reparten a partes iguales entre sus líneas. Se consulta al pulsar, con los filtros de ese momento; quien llega
 * desde el panel trae los suyos en la URL (?executionPackageId=8&from=…&to=…), ya consultados.
 */
export default function PerformancePage({title}) {
    const [params] = useSearchParams()
    return <Performance key={params.toString()} title={title} asked={queryFrom(params)}/>
}

/** Lo que pide la URL, o nada si no dice nada. */
function queryFrom(params) {
    const query = {executionPackageId: numberOf(idOf(params.get('executionPackageId'))), from: dayOf(params.get('from')), to: dayOf(params.get('to'))}
    return params.size === 0 ? null : query
}

function Performance({title, asked}) {
    const names = useConfigurationNames()
    const [packageId, setPackageId] = useState(asked?.executionPackageId ?? null)
    const [from, setFrom] = useState(asked?.from ?? null)
    const [to, setTo] = useState(asked?.to ?? null)
    const [error, setError] = useState(null)
    // La consulta que se pinta: la de la última vez que se pulsó «Consultar».
    const [query, setQuery] = useState(asked)
    const performance = useTeamPerformance(query)

    const consult = () => {
        if (from && to && toLocalDateParam(to) < toLocalDateParam(from)) {
            setError('La fecha final no puede ser anterior a la inicial')
            return
        }
        setError(null)
        setQuery({executionPackageId: packageId, from: toLocalDateParam(from) ?? null, to: toLocalDateParam(to) ?? null})
    }

    const columns = [
        {key: 'team', label: 'Equipo', render: (row) => teamLabel(row)},
        {key: 'activity', label: 'Actividad', render: (row) => row.activityName},
        {key: 'quantity', label: 'Hecho', render: (row) => quantityText(row.quantity, row.unit)},
        {key: 'days', label: 'Días', render: (row) => row.days},
        {key: 'perDay', label: 'Por día', render: (row) => quantityText(row.perDay, row.unit)},
        {key: 'hours', label: 'Horas de persona', render: (row) => formatQuantity(row.personHours)},
        {key: 'perHour', label: 'Por hora de persona', render: (row) => quantityText(row.perPersonHour, row.unit)},
    ]

    return (
        <Stack>
            <Title order={2}>{title}</Title>
            <Group align="flex-end" gap="sm">
                <PackageFilter names={names} value={packageId} onChange={setPackageId}/>
                <DateInput label="Desde" w={160} clearable valueFormat={DATE_FORMAT} dateParser={parseTypedDate} placeholder="DD/MM/AAAA"
                           value={from} onChange={setFrom}/>
                <DateInput label="Hasta" w={160} clearable valueFormat={DATE_FORMAT} dateParser={parseTypedDate} placeholder="DD/MM/AAAA"
                           value={to} onChange={setTo} error={error}/>
                <Button leftSection={<IconSearch size={16}/>} loading={performance.isFetching} onClick={consult}>Consultar</Button>
            </Group>
            {query === null
                ? <Text size="sm" c="dimmed">Elige las fechas y pulsa «Consultar». Los dos extremos cuentan.</Text>
                : (
                    <DataTable ariaLabel={title} columns={columns} rows={performance.data ?? []} loading={performance.isPending}
                               rowKey={(row) => `${row.teamId}-${row.activityCode}`}
                               emptyText={performance.isError ? 'No se ha podido calcular.' : 'Ningún parte enviado en esas fechas.'}
                               minWidth={1000}/>
                )}
        </Stack>
    )
}
