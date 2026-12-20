/**
 * La marca de la aplicacion: su letra y su verde. Lo usan el tema (app/theme.js) y los dibujos en SVG
 * (el esquema de una via, el mapa de produccion), que no heredan la letra del tema. El backoffice lleva
 * lo mismo (src/main/resources/META-INF/resources/styles.css), y el login de Keycloak tambien (el tema mto
 * de mto-platform, keycloak/themes/mto/login/resources/css/mto.css): un cambio aqui se lleva a los dos.
 */

/**
 * JetBrains Mono (OFL-1.1), servida por la propia aplicacion (@fontsource-variable/jetbrains-mono,
 * importada en main.jsx), porque la CSP solo admite fuentes del mismo origen. Detras, las monoespaciadas
 * del sistema por si no llegara.
 */
export const FONT_FAMILY = "'JetBrains Mono Variable', 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"

/**
 * El verde, de claro a oscuro. El 7 es el de los botones y los enlaces: con letra blanca encima, y como
 * letra sobre blanco, pasa de 4,5:1 (WCAG AA).
 */
export const BRAND_GREENS = Object.freeze([
    '#eaf7ef', '#d5efde', '#acdfbf', '#80cf9e', '#5bc183', '#41b571', '#2b9e5f', '#17804a', '#106b3d', '#0a5531',
])

/** El nombre del verde en el tema de Mantine: el color de lo que no tiene uno propio (confirmar, una barra de avance). */
export const BRAND = 'brand'
