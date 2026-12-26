#!/bin/sh
# Aborta el arranque del contenedor si falta su configuracion o no vale. Sin esto, nginx arrancaria
# con valores vacios y el fallo saldria en el navegador, lejos de su causa. Un .sh de
# /docker-entrypoint.d que termina con error para el contenedor.
set -eu

fail() {
    echo "mto-frontend: $*" >&2
    exit 1
}

# Lo que se vuelca en /config.json y en la CSP no puede romper ni el JSON ni la cabecera.
check_plain() {
    case "$2" in
        *\"* | *\\* | *\'*) fail "$1 no puede llevar comillas ni barras invertidas" ;;
    esac
}

# Una sola linea: grep y sed miran linea a linea, y con un salto bastaria una linea buena para colar las demas
# en la cabecera o en el JSON.
NEWLINE='
'
CARRIAGE_RETURN=$(printf '\r')
check_one_line() {
    case "$2" in
        *"$NEWLINE"* | *"$CARRIAGE_RETURN"*) fail "$1 no puede llevar saltos de linea" ;;
    esac
}

for name in MTO_OIDC_AUTHORITY MTO_OIDC_CLIENT_ID MTO_GATEWAY_URL; do
    eval "value=\${$name:-}"
    [ -n "$value" ] || fail "falta la variable $name"
    check_plain "$name" "$value"
    check_one_line "$name" "$value"
done

for name in MTO_ENVIRONMENT MTO_BACKOFFICE_URL MTO_MAP_TILES_URL MTO_MAP_TILES_ATTRIBUTION; do
    eval "value=\${$name:-}"
    check_plain "$name" "$value"
    check_one_line "$name" "$value"
done

case "$MTO_OIDC_AUTHORITY" in
    http://* | https://*) ;;
    *) fail "MTO_OIDC_AUTHORITY tiene que ser la URL http(s) del realm: $MTO_OIDC_AUTHORITY" ;;
esac

# Sin ruta: nginx pasa la URI tal cual (/api/...), y una ruta aqui la sustituiria.
echo "$MTO_GATEWAY_URL" | grep -Eq '^https?://[^/]+$' \
    || fail "MTO_GATEWAY_URL tiene que ser http(s)://host:puerto, sin ruta ni barra final: $MTO_GATEWAY_URL"

# Las teselas del mapa cartografico, opcionales: sin ellas el mapa se dibuja sobre un fondo liso y la CSP
# queda como estaba. Un solo host (sin {s}), porque su origen es lo unico que se anade a img-src
# (15-mto-map-tiles.envsh), y sin nada que nginx o la cabecera lean como suyo.
if [ -n "${MTO_MAP_TILES_URL:-}" ]; then
    echo "$MTO_MAP_TILES_URL" | grep -Eq '^https?://[A-Za-z0-9._-]+(:[0-9]+)?/[^[:space:];$]*$' \
        || fail "MTO_MAP_TILES_URL tiene que ser http(s)://host[:puerto]/ruta, sin espacios, ';' ni '\$': $MTO_MAP_TILES_URL"
    for piece in '{z}' '{x}' '{y}'; do
        case "$MTO_MAP_TILES_URL" in
            *"$piece"*) ;;
            *) fail "MTO_MAP_TILES_URL tiene que llevar {z}, {x} e {y}: $MTO_MAP_TILES_URL" ;;
        esac
    done
    case "$MTO_MAP_TILES_URL" in
        *'{s}'*) fail "MTO_MAP_TILES_URL no admite {s}: un solo host, el que entra en la CSP" ;;
    esac
    # Ningun otro hueco: Leaflet falla al pedir una tesela con uno que no sabe rellenar.
    case "$(echo "$MTO_MAP_TILES_URL" | sed -e 's/{z}//g' -e 's/{x}//g' -e 's/{y}//g')" in
        *'{'* | *'}'*) fail "MTO_MAP_TILES_URL solo admite los huecos {z}, {x} e {y}: $MTO_MAP_TILES_URL" ;;
    esac
fi
case "${MTO_MAP_TILES_ATTRIBUTION:-}" in
    *\$*) fail "MTO_MAP_TILES_ATTRIBUTION no puede llevar '\$'" ;;
esac
if [ -n "${MTO_MAP_TILES_ATTRIBUTION:-}" ] && [ -z "${MTO_MAP_TILES_URL:-}" ]; then
    fail "MTO_MAP_TILES_ATTRIBUTION no dice nada sin MTO_MAP_TILES_URL"
fi

# El entrypoint de nginx no falla si no puede escribir la configuracion: arrancaria con la de fabrica.
[ -w /etc/nginx/conf.d ] || fail "/etc/nginx/conf.d no se puede escribir: la configuracion no se generaria"
