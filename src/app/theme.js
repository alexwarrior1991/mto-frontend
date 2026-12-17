import {AppShell, Badge, createTheme, Modal, NavLink, Title} from '@mantine/core'
import {BRAND, BRAND_GREENS, FONT_FAMILY} from '../ui/brand.js'

/**
 * El tema de Mantine y los textos por defecto en castellano. Cada fase anade aqui los de sus componentes.
 * El estilo es verde y blanco con JetBrains Mono (ui/brand.js); la barra, el menu y el fondo, en
 * styles/app.css.
 */
export const theme = createTheme({
    colors: {[BRAND]: [...BRAND_GREENS]},
    primaryColor: BRAND,
    primaryShade: 7,
    fontFamily: FONT_FAMILY,
    fontFamilyMonospace: FONT_FAMILY,
    // Una monoespaciada ocupa mas que una de palo seco: un punto menos en cada tamano.
    fontSizes: {xs: '0.6875rem', sm: '0.8125rem', md: '0.875rem', lg: '1rem', xl: '1.125rem'},
    headings: {fontFamily: FONT_FAMILY, fontWeight: '700'},
    defaultRadius: 'md',
    radius: {xs: '4px', sm: '6px', md: '8px', lg: '12px', xl: '16px'},
    shadows: {
        xs: '0 1px 2px rgba(10, 85, 49, 0.06)',
        sm: '0 1px 3px rgba(10, 85, 49, 0.08), 0 1px 2px rgba(10, 85, 49, 0.05)',
        md: '0 4px 12px rgba(10, 85, 49, 0.08)',
        lg: '0 8px 24px rgba(10, 85, 49, 0.10)',
        xl: '0 16px 40px rgba(10, 85, 49, 0.12)',
    },
    components: {
        Modal: Modal.extend({defaultProps: {closeButtonProps: {'aria-label': 'Cerrar'}}, classNames: {title: 'mto-modal-title'}}),
        // La barra, el menu y el fondo de las pantallas: styles/app.css.
        AppShell: AppShell.extend({classNames: {header: 'mto-header', navbar: 'mto-navbar', main: 'mto-main'}}),
        NavLink: NavLink.extend({classNames: {root: 'mto-nav-link'}}),
        Title: Title.extend({classNames: {root: 'mto-title'}}),
        // Un estado en una tabla no se corta: la columna se ensancha lo que haga falta.
        Badge: Badge.extend({classNames: {root: 'mto-badge'}}),
    },
})

/** Las fechas de @mantine/dates en castellano y con la semana empezando en lunes. */
export const DATES_SETTINGS = Object.freeze({locale: 'es', firstDayOfWeek: 1, weekendDays: [0, 6]})
