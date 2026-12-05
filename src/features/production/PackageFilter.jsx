import {ReferenceSelect} from '../infrastructure/ReferencePickers.jsx'

/**
 * El paquete de ejecución (EP) por el que se mira el avance. Sus nombres son de mto-configuration: sin
 * config-read la lista está vacía y el elegido se ve como #id. Vacío es toda la obra.
 */
export default function PackageFilter({names, value, onChange, label = 'Paquete de ejecución', placeholder = 'Toda la obra', ...props}) {
    return (
        <ReferenceSelect label={label} placeholder={placeholder} w={280} options={names.packageOptions}
                         value={value === null || value === undefined ? null : String(value)}
                         onChange={(next) => onChange(next === null || next === '' ? null : Number(next))} {...props}/>
    )
}
