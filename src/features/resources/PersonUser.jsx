import {Anchor, Badge} from '@mantine/core'
import {Link} from 'react-router'
import {hasDisabledUser} from '../../api/resources/people.js'
import {P} from '../../auth/permissions.js'
import {useSession} from '../../auth/sessionContext.js'
import {userDetailPath} from '../users/userTexts.js'

/** Lo que se dice de una persona cuyo usuario está desactivado en Keycloak. */
export const DISABLED_USER_LABEL = 'Usuario desactivado'

/**
 * El usuario de Keycloak de una persona, en su lista y en su ficha: nada si no tiene; su nombre de
 * usuario, que con users-read y su id en Keycloak (keycloakUserId) enlaza a su ficha en Usuarios; y la
 * marca «Usuario desactivado» solo cuando el servicio lo dice (userEnabled false). Una respuesta de un
 * servicio anterior, sin esas claves, se ve como antes: el nombre a secas.
 */
export default function PersonUser({person}) {
    const session = useSession()
    if (!person?.username) {
        return null
    }
    const linked = session.has(P.USERS_READ) && Boolean(person.keycloakUserId)
    return (
        <span style={{display: 'inline-flex', alignItems: 'center', gap: 6}}>
            {linked
                ? <Anchor component={Link} to={userDetailPath(person.keycloakUserId)} size="sm">{person.username}</Anchor>
                : person.username}
            {hasDisabledUser(person) && <Badge component="span" variant="light" color="red" size="sm">{DISABLED_USER_LABEL}</Badge>}
        </span>
    )
}
