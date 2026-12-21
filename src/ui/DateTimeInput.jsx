import {Group, Input} from '@mantine/core'
import {DateInput, TimePicker} from '@mantine/dates'
import {DATE_FORMAT, joinDateTime, parseTypedDate, splitDateTime} from './typedDates.js'

/**
 * Un campo de fecha y hora: el día, que se escribe (DD/MM/AAAA) o se elige en el calendario, y al lado la
 * hora, que se escribe o se elige en su desplegable de horas y minutos. Como el selector del backoffice.
 * Guarda un solo valor (joinDateTime): las dos partes, o ninguna («Vacío: ahora»), o la que se rellenó,
 * que el formulario rechaza con incompleteDateTime. Cada casilla se nombra con la etiqueta del campo.
 */
export default function DateTimeInput({label, description, error, withAsterisk, value, onChange, ...rest}) {
    const {date, time} = splitDateTime(value)
    return (
        <Input.Wrapper label={label} description={description} error={error} withAsterisk={withAsterisk} labelElement="div"
                       {...rest}>
            <Group gap="xs" wrap="nowrap" align="flex-start">
                <DateInput aria-label={`${label}: día`} flex={1} miw={0} clearable valueFormat={DATE_FORMAT}
                           dateParser={parseTypedDate} placeholder="DD/MM/AAAA" error={Boolean(error)} value={date}
                           onChange={(next) => onChange?.(joinDateTime(next, time))}/>
                <TimePicker withDropdown clearable minutesStep={5} w={120} hoursInputLabel={`${label}: horas`}
                            minutesInputLabel={`${label}: minutos`} error={Boolean(error)} value={time}
                            onChange={(next) => onChange?.(joinDateTime(date, next))}/>
            </Group>
        </Input.Wrapper>
    )
}
