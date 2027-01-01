import {Button, Group, Select} from '@mantine/core'
import {DateInput} from '@mantine/dates'
import {IconFileSpreadsheet, IconFileTypePdf} from '@tabler/icons-react'
import {useMutation} from '@tanstack/react-query'
import {DATE_FORMAT, parseTypedDate} from '../typedDates.js'
import {CUSTOM, datesOf, PERIODS, WHOLE} from './period.js'

/**
 * El periodo: uno de los que ofrece el panel, o dos días a medida, que parten de los del que había. El de toda la obra no dice los
 * suyos: son los que enseña la respuesta (`shown`).
 */
export function PeriodPicker({value, onChange, periods = PERIODS, shown = null}) {
    const start = () => (value.period === WHOLE ? {from: shown?.from ?? null, to: shown?.to ?? null} : datesOf(value))
    const choose = (period) => onChange(period === CUSTOM ? {period, ...start()} : {period, from: null, to: null})
    return (
        <>
            <Select label="Periodo" w={190} allowDeselect={false} data={periods.map(({value: period, label}) => ({value: period, label}))}
                    value={value.period} onChange={choose}/>
            {value.period === CUSTOM && (
                <>
                    <DateInput label="Desde" w={150} valueFormat={DATE_FORMAT} dateParser={parseTypedDate} placeholder="DD/MM/AAAA"
                               maxDate={value.to ?? undefined} value={value.from} onChange={(from) => onChange({...value, from})}/>
                    <DateInput label="Hasta" w={150} valueFormat={DATE_FORMAT} dateParser={parseTypedDate} placeholder="DD/MM/AAAA"
                               minDate={value.from ?? undefined} value={value.to} onChange={(to) => onChange({...value, to})}/>
                </>
            )}
        </>
    )
}

const FORMATS = [
    {format: 'pdf', label: 'PDF', Icon: IconFileTypePdf},
    {format: 'xlsx', label: 'Excel', Icon: IconFileSpreadsheet},
]

/** Lo que se ve, en PDF para imprimir o en Excel con sus gráficas; los dos, en inglés, como los demás informes. */
export function Downloads({what, download, disabled = false}) {
    const saving = useMutation({mutationFn: download})
    return (
        <Group gap="xs" wrap="nowrap">
            {FORMATS.map(({format, label, Icon}) => (
                <Button key={format} variant="default" leftSection={<Icon size={16}/>} disabled={disabled || saving.isPending}
                        loading={saving.isPending && saving.variables === format} aria-label={`Descargar ${what} en ${label}`}
                        onClick={() => saving.mutate(format)}>
                    {label}
                </Button>
            ))}
        </Group>
    )
}
