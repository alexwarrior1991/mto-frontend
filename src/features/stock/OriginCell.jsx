import {Anchor, Text} from '@mantine/core'
import {Link} from 'react-router'
import {originCode, originTarget} from '../../api/stock/origins.js'
import {P} from '../../auth/permissions.js'
import {useSession} from '../../auth/sessionContext.js'
import {orderPath, productionReportPath} from '../links.js'

/** A dónde lleva cada tipo de origen y qué permiso pide leer su ficha: los de mto-maintenance y mto-production. */
const TARGETS = Object.freeze({
    MAINTENANCE_ORDER: Object.freeze({permission: P.MAINTENANCE_READ, path: orderPath}),
    PRODUCTION_REPORT: Object.freeze({permission: P.PRODUCTION_READ, path: productionReportPath}),
})

/**
 * La celda «Origen» de una reserva o de un movimiento: el código de la orden de mantenimiento o del parte
 * de producción del que viene, como enlace a su ficha si la persona puede leerla (maintenance-read o
 * production-read). Sin ese permiso, o de un tipo que esta versión no conoce, el código como texto; sin
 * origen (también de un mto-stock anterior, que no manda la clave), nada. El código no parte la línea.
 */
export default function OriginCell({origin}) {
    const session = useSession()
    const code = originCode(origin)
    if (code === '') {
        return null
    }
    const target = originTarget(origin)
    const known = target ? TARGETS[target.kind] : null
    if (!known || !session.has(known.permission)) {
        return <Text span inherit style={{whiteSpace: 'nowrap'}}>{code}</Text>
    }
    return <Anchor component={Link} to={known.path(target.id)} inherit style={{whiteSpace: 'nowrap'}}>{code}</Anchor>
}
