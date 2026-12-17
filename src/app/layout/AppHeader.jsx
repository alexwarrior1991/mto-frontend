import {ActionIcon, Anchor, Badge, Burger, Button, Group, Text, Tooltip} from '@mantine/core'
import {IconExternalLink, IconLogout} from '@tabler/icons-react'
import {Link, useLocation} from 'react-router'
import {P} from '../../auth/permissions.js'
import {useAuthActions, useSession} from '../../auth/sessionContext.js'
import InboxBell from '../../features/notifications/InboxBell.jsx'
import {useRuntimeConfig} from '../runtimeConfigContext.js'

/** La letra de la barra, que es verde oscuro (styles/app.css): blanca, y algo apagada lo secundario. */
const ON_BAR = '#ffffff'
const ON_BAR_DIMMED = 'rgba(255, 255, 255, 0.78)'

/**
 * La barra de arriba: la aplicación, el entorno, la misma pantalla en el backoffice (si el entorno lo
 * dice), la campana de la bandeja (solo con notification-inbox), quién ha entrado y salir.
 */
export default function AppHeader({menuOpened, onToggleMenu}) {
    const session = useSession()
    const {signOut} = useAuthActions()
    const {environment, backofficeUrl} = useRuntimeConfig()

    return (
        <Group h="100%" px="md" justify="space-between" wrap="nowrap">
            <Group gap="sm" wrap="nowrap">
                <Burger opened={menuOpened} onClick={onToggleMenu} hiddenFrom="sm" size="sm" color={ON_BAR} aria-label="Abrir el menú"/>
                <Anchor component={Link} to="/" c={ON_BAR} underline="never">
                    <Group gap={10} wrap="nowrap">
                        <BrandMark/>
                        <Text span fw={800} size="lg" lts="0.08em">MTO</Text>
                    </Group>
                </Anchor>
                {environment && <Badge variant="white" color="orange">{environment}</Badge>}
            </Group>
            <Group gap="sm" wrap="nowrap">
                {backofficeUrl && <BackofficeLink backofficeUrl={backofficeUrl}/>}
                {session.has(P.NOTIFICATION_INBOX) && <InboxBell color={ON_BAR}/>}
                <Text size="sm" c={ON_BAR_DIMMED} visibleFrom="xs">{session.username}</Text>
                <Button variant="subtle" color={ON_BAR} leftSection={<IconLogout size={16}/>} onClick={() => signOut()}>Salir</Button>
            </Group>
        </Group>
    )
}

/**
 * La misma pantalla en el backoffice, que tiene las mismas rutas: las dos aplicaciones se usan
 * indistintamente. Va con su query (los filtros que la ruta lleva en la URL) y se abre en otra pestaña,
 * para no perder lo que haya en esta; el backoffice entra por el SSO de Keycloak.
 */
function BackofficeLink({backofficeUrl}) {
    const {pathname, search} = useLocation()
    return (
        <Tooltip label="Abrir en el backoffice" withArrow>
            <ActionIcon component="a" href={`${backofficeUrl}${pathname}${search}`} target="_blank" rel="noopener noreferrer"
                        variant="subtle" color={ON_BAR} size="lg" aria-label="Abrir en el backoffice">
                <IconExternalLink size={20}/>
            </ActionIcon>
        </Tooltip>
    )
}

/** La marca: el poste con su ménsula y la catenaria, como el favicon. Es decorativa: el enlace se llama «MTO». */
function BrandMark() {
    return (
        <span className="mto-brand-mark" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2.4"
                 strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 9h24M9 9v18M23 9v18M9 13l7 4 7-4"/>
            </svg>
        </span>
    )
}
