# mto-frontend

Frontal web del dominio `MTO` (infraestructura ferroviaria de catenaria): una aplicación de página
única (SPA) en **React 19 + Vite 8 + Mantine 9**, en JavaScript, que **convive con el backoffice
Vaadin** (`mto-backoffice`): las mismas pantallas, las mismas rutas y las mismas reglas, y las dos
aplicaciones se usan indistintamente. Como el backoffice, es un **cliente**: sin base de datos y sin lógica de negocio. Lo que una
pantalla necesita y la API no da bien se arregla en el servicio, no aquí.

```
                     /  /assets  /config.json
Navegador ──────────────────────────────────▶ mto-frontend (:4200)
    │                                          Vite en desarrollo, nginx en la imagen
    │      /api/**  (mismo origen, Bearer)              │
    ├──────────────────────────────────────▶ mto-frontend ──▶ mto-gateway (:8090) ──▶ servicios
    │                                       (quita Origin)
    │      entrar, renovar y salir
    └──────────────────────────────────────▶ Keycloak (auth.mto.local:8082, realm mto, cliente mto-frontend)
```

El navegador entra por Keycloak con el cliente público `mto-frontend` (Authorization Code con PKCE),
guarda el token **solo en memoria** y llama a `/api` de su mismo origen; quien le sirve la
aplicación reenvía esas llamadas al gateway. Nunca llama a la URL del gateway, así que CORS no
interviene.

Noveno repositorio del dominio, hermano e independiente de [`mto-configuration`](../mto-configuration),
[`mto-users`](../mto-users), [`mto-stock`](../mto-stock), [`mto-maintenance`](../mto-maintenance),
[`mto-notification`](../mto-notification), [`mto-gateway`](../mto-gateway) y
[`mto-backoffice`](../mto-backoffice); la infraestructura local es de [`mto-platform`](../mto-platform).

## Estado: fase 11

- **Fase 0 · Cimientos**: entrada con Keycloak conservando la URL pedida, token en memoria renovado
  con el refresh token, el marco con el menú filtrado por permisos y **todas las rutas del
  backoffice** registradas, la pantalla de Inicio con el diagnóstico del token (audiencias y
  permisos) y una comprobación de cada servicio a través del gateway, los avisos de error con su
  «Referencia», la imagen con nginx, el CI y la integración con WebStorm.
- **Fase 1 · Catálogos**: los 17 catálogos de `mto-configuration` en una sola pantalla
  (`catalogos/:resource`).
  - Leer y filtrar, sin distinguir mayúsculas ni tildes, y ordenar.
  - Dar de alta, modificar con la versión leída y borrar con confirmación.
  - Activar y desactivar en lote, y el alta múltiple pegando líneas.
  - El tipo de cimentación, de pórtico o de cimentación de anclaje en los tres catálogos que lo
    exigen.
  - Necesita `mto-configuration` con la versión en el JSON de los catálogos.
- **Fase 2 · Infraestructura**: los siete maestros de `mto-configuration` (`infraestructura/*`):
  paquetes de ejecución, estaciones, vías, perfiles, seccionadores, aisladores de sección y puntos de
  acceso a la vía.
  - Listas paginadas, buscadas, filtradas y ordenadas en el servicio, con los nombres de sus
    referencias.
  - Alta, modificación sobre la fila leída (con su versión) y borrado (lógico) con confirmación. Un
    perfil se lleva sus ménsulas y sus brazos, y un aislador, sus agujas; un maestro del que cuelga
    algo no se borra, y el aviso dice qué cuelga y cuánto (el 409 `BUS-002` del servicio).
  - «Borrar la vía entera», en Vías y con `config-delete`: la vía con sus perfiles, seccionadores,
    aisladores y accesos, tras escribir su nombre para confirmar. No se deshace.
  - Las ménsulas de un perfil, con su brazo de atirantado, y las agujas de un aislador.
  - El esquema de una vía, en una llamada.
  - Los seccionadores de un perfil (un poste puede llevar varios) se cambian desde el editor de cada
    seccionador; en el perfil se enseñan, pero no se cambian.
  - Las listas de seccionadores y aisladores necesitan `mto-configuration` con su arreglo
    (alexwarrior1991/mto-configuration#30): sin él, con datos, responden 500.
  - **Accesos a vía** (`infraestructura/accesos`): por donde un vehículo bivial sale de la carretera y
    se encarrila, con su vía, su estación, su KP, su tipo (acceso preparado, paso a nivel, base o
    cochera), su lado, si admite biviales, sus pesos máximos y sus coordenadas. Necesita
    `mto-configuration` con su `V28`; `mto-resources` lo recibe por evento y lo ofrece al registrar
    dónde está un vehículo.
  - **Mapa** (`infraestructura/mapa`): el mapa cartográfico de la catenaria. Dibuja las vías de un
    paquete (o de toda la obra, o las que se elijan) por las coordenadas de sus postes, que se ponen en
    el editor de cada perfil («Latitud» y «Longitud») o al importar el maestro: la línea de cada vía,
    sus postes y los accesos a vía, con un color por vía o, con `production-read`, con el estado de la
    obra de cada poste y de cada vano. La lista de la derecha dice cuántos postes de cada vía están
    situados, encuadra y resalta cada una y busca un poste; el popup de un poste abre su ficha y su
    mapa de producción. Necesita `mto-configuration` con `GET /tracks/map`. El fondo (unas teselas)
    es opcional y de cada entorno: `MTO_MAP_TILES_URL`, en *Desplegar*; en `npm run dev`, las de
    `public/config.json`.
- **Fase 3 · Trabajos**: los trabajos en segundo plano de `mto-configuration` (`trabajos`).
  - Exportar los perfiles de una vía, importar el maestro de perfiles o el catálogo de LOV (de
    verdad o en simulación) y republicar datos maestros (también los puntos de acceso, acotados por
    vía como los perfiles), cada uno tras su permiso.
  - El historial es el del servicio, paginado y filtrado por tipo y estado. Se vuelve a pedir cada
    dos segundos mientras haya algo en curso, y nunca con la pestaña oculta.
  - Un trabajo lanzado desde la pestaña avisa al terminar, también si no está en la página que se
    ve. Si el servicio no tiene hueco (429), se apunta como rechazado y dice cuándo reintentar.
  - El fichero de una exportación y el informe de una importación se descargan con el token. Los
    errores por elemento se piden al detalle del trabajo.
- **Fase 4 · Usuarios**: los usuarios, perfiles y roles de cliente del realm, a través de
  `mto-users` (`usuarios`, `usuarios/:userId`, `usuarios/perfiles` y `usuarios/roles`).
  - La lista se pide al servicio por páginas de 50 (`first` y `max`, con su total), buscada por
    texto o filtrada por un atributo exacto, que no van juntos. La API no ordena.
  - Alta (con contraseña temporal, acciones al entrar y atributos), modificación con solo lo que
    cambió, activar y desactivar, y borrar con confirmación.
  - La ficha de una persona, con sus perfiles, sus roles de cliente, sus sesiones (normales y
    offline) y sus credenciales en pestañas que piden sus datos la primera vez que se abren.
    Asignar y quitar pintan lo que devuelve el servicio.
  - La contraseña temporal, el correo de acciones y «Sacar a la persona»: desactivar, cerrar las
    sesiones y revocar las offline, en ese orden, parando en el primer fallo.
  - Los catálogos de perfiles y de roles, de solo lectura, con lo que concede cada perfil y quién
    tiene cada uno, paseados por páginas sin total.
- **Fase 5 · Almacén**: el inventario de `mto-stock` (`almacen` y `almacen/*`).
  - Los cinco catálogos (materiales, almacenes, proveedores, proyectos y conjuntos), paginados,
    buscados, filtrados y ordenados en el servicio. Un catálogo no se borra: se retira desmarcando
    «Activo». Un proyecto sincronizado desde `mto-configuration` no se modifica aquí.
  - Las existencias de un material, en un almacén o en todos, con las cifras del servicio, su libro
    y los materiales bajo mínimo.
  - El libro entero con sus filtros («Registrado por» es el nombre de usuario entero y exacto, con
    sus mayúsculas: lo compara el servicio), y las cuatro operaciones: entrada, salida, transferencia y
    ajuste (este último, con `stock-adjust`).
  - Las reservas: alta, modificación, la salida que las consume con referencia y notas, consumir,
    liberar y cancelar (con `stock-delete`), solo en las activas.
  - El proyecto de una reserva y el proveedor o el proyecto de un movimiento se ven con su código y su
    nombre («EP-8 - EP6»): el número de `EP-n` es el id interno del paquete, no su nombre.
  - El origen de cada reserva y de cada movimiento (columna «Origen»): la orden de mantenimiento
    (MO-000012) o el parte de producción (PR-000003) del que viene, con un enlace a su ficha para quien
    tiene `maintenance-read` o `production-read`, y solo su código para quien no. Reservas y
    Movimientos se filtran por ese código, entero y exacto. Lo anterior a esto no tiene origen, y un
    `mto-stock` que aún no lo manda se ve igual que antes.
  - Un conjunto con su lista de materiales entera y cuántos se pueden montar en un almacén.
  - El historial de cada fila de catálogo y de cada reserva.
  - Necesita `mto-stock` con su arreglo (alexwarrior1991/mto-stock#21): sin él, modificar la lista
    de un conjunto responde 500 y consumir una reserva no deja la salida en el libro.
- **Fase 6 · Mantenimiento**: el mantenimiento de la catenaria de `mto-maintenance` (`mantenimiento`
  y `mantenimiento/*`).
  - El **panel** (`mantenimiento/panel`): el avance de lo revisado y los defectos de un periodo, de toda la obra, de un
    paquete o de una vía, con sus gráficas; y el **mapa** (`mantenimiento/mapa`): cada vía con el estado de cada poste,
    seccionador y aislador y sus defectos por gravedad, dibujada con sus ménsulas o sobre el mapa cartográfico, con sus
    filtros. Los dos se descargan en PDF y en Excel.
  - Los activos, paginados y filtrados en el servicio: primero qué se busca (perfiles, aisladores,
    seccionadores o tramos), después su paquete y, entre lo suyo, su vía o su estación; lo elegido queda
    en la dirección de la página. Un tramo de vía se da de alta aquí; perfiles,
    seccionadores y aisladores llegan de `mto-configuration`, y de ellos solo se cambian la
    descripción y el intervalo del preventivo. El estado dice quién desactivó cada uno, y solo se
    reactiva lo que se desactivó aquí.
  - Las órdenes y su ficha, con los botones que admite su estado (planificar, asignar, iniciar,
    completar y cancelar) y las pestañas de tareas, materiales, defectos, inspecciones y estados.
    Una modificación es un merge-patch con lo que cambió y la versión leída.
  - Las líneas de material, que se reservan y se consumen en `mto-stock`: cada una ofrece lo que
    admiten su estado y su petición al almacén sin respuesta, y se sincroniza o se quita.
  - Los turnos, con sus tareas, sus perfiles y su parte (con las inspecciones registradas en él):
    iniciar y cerrar, asignar tareas de las órdenes de su vía y trabajarlas, con su checklist, los
    defectos encontrados y el material gastado. Un aislador que une dos vías se trabaja desde un turno
    de cualquiera de las dos.
  - Las inspecciones con su checklist y el defecto y la orden correctiva que generan, y los defectos
    con sus transiciones: vincular a una orden, resolver, cerrar y descartar.
  - Los informes de avance y mensual, en pantalla y como fichero (Excel o PDF), y los catálogos:
    equipos, tipos de tarea y plantillas de inspección.
  - Las **plantillas de inspección** se mantienen desde su pantalla (con `maintenance-supervise` y
    `maintenance-write`): una versión nueva de un tipo de activo con su lista de puntos, que nace
    activa; renombrar una versión, y activarla o desactivarla. Una versión nunca cambia sus puntos.
    Necesita `mto-maintenance` con su `V28`; contra uno anterior, la pantalla solo lee.
  - El historial de cada ficha y de cada activo, y los estados de una orden o un defecto.
  - Cancelar una orden, completarla con `force` y resolver, cerrar o descartar un defecto piden
    `maintenance-supervise` además de `maintenance-write`; desactivar un activo y quitar una línea de
    material, `maintenance-delete`.
  - Necesita `mto-maintenance` con su arreglo (alexwarrior1991/mto-maintenance#17): sin él, el
    historial de una orden, una tarea, una inspección o un defecto sobre un perfil, un seccionador o
    un aislador responde 500, y algunos errores salen como un 500 o un conflicto genérico en vez de
    decir lo que pasa.
- **Fase 7 · Notificaciones**: la bandeja y el registro de `mto-notification` (`notificaciones`,
  `actividad` y `actividad/accesos`).
  - La campana de la barra, con lo que queda sin leer (hasta «100+»), pedida al entrar y cada 30 s
    mientras la pantalla está abierta. Un fallo deja el número como estaba, sin aviso. Solo sale con
    `notification-inbox`, que llevan todos los perfiles del dominio.
  - La bandeja de cada persona, que abre con las no leídas y se filtra y ordena en el servicio. Abrir
    una la marca como leída y después sigue su enlace, con sus filtros; uno absoluto se abre en otra
    pestaña. «Marcar todas como leídas» llega hasta la más reciente que se ve.
  - El registro de actividad, con los filtros del servicio y los que llegan en la URL desde una
    notificación, sin los accesos. El detalle de una línea pide sus datos publicados, que la lista no
    trae.
  - Los accesos, con su permiso aparte (`notification-access-read`), por usuario, IP, tipo y
    resultado. Una IP a medio escribir no se pide.
  - Con alexwarrior1991/mto-notification#8, el servicio deja de consultar el DNS cuando le llega una
    IP mal escrita; esta pantalla no la manda.
- **Fase 8 · Convivencia**: cada ruta del backoffice tiene aquí su pantalla, y las dos aplicaciones
  se usan indistintamente.
  - `--profile all` de `mto-platform` levanta las dos: el backoffice en el 8085 y la SPA en el 4200.
  - «Abrir en el backoffice», el icono de la barra, abre la misma pantalla en el backoffice, con sus
    filtros de la URL y en otra pestaña. El backoffice tiene el mismo enlace hacia aquí.
  - El backoffice se pone al día con lo que esta aplicación hacía distinto en cada fase, para que las
    dos se comporten igual (en `mto-backoffice`).
  - Los correos de `mto-notification` siguen yendo al backoffice; como las rutas son las mismas,
    valdrían igual hacia aquí.
- **Fase 9 · Las diferencias, cerradas, y el e2e en el CI**: las dos aplicaciones se comportan igual
  también en lo que quedaba distinto.
  - Una fila se abre con doble clic o con su botón, y un clic no abre nada; los números se comprueban
    como en el backoffice, con la columna de cada servicio.
  - El e2e recorre las dos aplicaciones contra la plataforma entera, en el CI de `mto-frontend`,
    `mto-backoffice` y `mto-platform`, con `mto-platform/scripts/e2e.sh`.
- **Fase 10 · Recursos**: el personal, el organigrama y la flota de `mto-resources` (`recursos/*`), y
  mantenimiento adaptado a ellos, a la par con el backoffice.
  - Personal, organigrama (el árbol y la ficha de cada unidad, con la regla de 2 a 6 linemen de un
    equipo), modelos de vehículo, sitios de aparcamiento, vehículos con dónde está cada uno y su
    histórico, y el tablero de la flota por vía y kp.
  - Un equipo trabaja con sus vehículos (uno, el principal) y quien lo dirige tiene un usuario de Keycloak:
    el de una persona se busca en Usuarios, y su lista y su ficha dicen si está desactivado y enlazan a él.
  - Mantenimiento: los equipos son de `mto-resources` y solo se leen (se crean y se cambian en Recursos >
    Organigrama), un trabajo nuevo solo admite uno activo de allí, la persona de una orden se elige entre
    las de Recursos con usuario, un turno no se inicia sin su jefe y 2 linemen, el turno elige su dotación y sus
    vehículos allí y, al cerrarlo, dice dónde queda cada vehículo; generar las tareas de un EP grande
    sigue en el servicio si tarda (`Prefer: respond-async`) y el diálogo la sigue hasta su resultado.
  - Cualificaciones y caducidades: la ficha de una persona (`recursos/personal/:personId`) con sus
    cualificaciones, el catálogo de tipos de cualificación (`recursos/cualificaciones`), los
    instrumentos con su calibración (`recursos/instrumentos`), los documentos de cada vehículo y la
    habilitación que un modelo exige a su conductor; cada caducidad dice si está caducada, si caduca en
    30 días o menos o si está vigente. El turno elige también sus instrumentos, y la ficha y el parte
    los enseñan; lo caducado no entra en el turno, y eso lo dice `mto-maintenance`.
  - Los puntos de acceso a la vía: «Registrar dónde está» ofrece, con una vía elegida, el punto por el
    que entró el vehículo entre los activos de esa vía que conoce `mto-resources`, y la ubicación lo
    nombra. Si no le vale (no admite biviales, no es de esa vía, no es preparado para un modelo que lo
    exige o no aguanta su peso), lo dice el servicio con el diálogo abierto.
  - Disponibilidad, taller y puestos: la ficha de una persona lleva sus **ausencias** y la de un
    vehículo, su **taller** (reparaciones planificadas o abiertas ahora, que mandan en su estado), y
    mantenimiento no deja en un turno a quien está ausente ni el vehículo que está en el taller esas
    fechas. Un vehículo dice su **dispositivo GPS**, y sus posiciones de carretera se leen con el origen
    «GPS». **Puestos y perfiles** (`recursos/discrepancias`) dice dónde no casan el perfil de puesto de
    Keycloak y la categoría de cada persona. En mantenimiento, quien supervisa dice el **equipo que exige**
    cada tipo de tarea (plataforma aislada, puesta a tierra), y lo que queda fuera del ámbito de una
    persona (los EP de sus equipos) lo dice el servicio con su motivo.
- **Fase 11 · Historial de la configuración y administración de notificaciones**: a la par con el
  backoffice.
  - Cada fila de los siete maestros de Infraestructura y de los 17 catálogos ofrece su **historial**
    (el de `mto-configuration`, paginado y la más reciente primero): quién la cambió, cuándo, por qué
    camino y cómo quedó, con los nombres de sus referencias. Solo con `config-audit` y `config-read`
    juntos (`mto-auditor` y `mto-admin`). Desde el historial no se edita ni se restaura nada.
  - **Administración de notificaciones** (`notificaciones/administracion`, con `notification-admin`:
    `mto-notification-admin` y `mto-ops`), colgando de «Notificaciones» en el menú (quien solo lee su bandeja sigue viendo el enlace
    «Notificaciones» de siempre: un grupo con una sola entrada visible es esa entrada): cómo están las
    fuentes de `mto-notification`, sus colas de mensajes muertos (mirarlas y reprocesarlas), las
    entregas de correo (y reintentar las fallidas u omitidas), las reglas cargadas y los avisos
    manuales (un correo de prueba y un aviso general, que se confirma antes de enviarse).
- **Fase 12 · Producción**: el avance de la obra de `mto-production` (`produccion/*`), a la par con el
  backoffice: el panel por actividad, vía y paquete frente a lo previsto, el mapa de producción de una vía (sus postes por partes, sus vanos y sus cantones con lo que llevan hecho), la tira de una vía con el estado
  de cada poste, los partes diarios de los equipos de construcción (quién trabajó, con qué vehículos y qué se hizo, enviar,
  aprobar y rechazar), **marcar avance** a mano para lo que ya estaba hecho antes de usar la aplicación (una
  actividad o una fase al 100 %, o postes, ménsulas, equipos y cantones uno a uno; `produccion/marcar`, para quien
  aprueba los partes), los cantones con su propuesta desde los anclajes, la planificación por paquete y
  actividad, los rendimientos por equipo y el catálogo de actividades. Usuarios de desarrollo:
  `produccion.lector`, `produccion.encargado` y `produccion.responsable`.

| Fase | Contenido | Equivale en el backoffice |
|---|---|---|
| F1 | Catálogos (`catalogos/:resource`, los 17) | F1 |
| F2 | Infraestructura: los siete maestros (los puntos de acceso a la vía, los últimos), sus hijos y el esquema de vía | F2, F4 y F7 |
| F3 | Trabajos en segundo plano | F3 y F4 |
| F4 | Usuarios | F5 |
| F5 | Almacén | F6 |
| F6 | Mantenimiento: activos, órdenes con sus tareas y materiales, turnos, inspecciones, defectos, informes y catálogos | F8 |
| F7 | Notificaciones: la campana, la bandeja, la actividad y los accesos | F9 |
| F8 | Convivencia: las dos aplicaciones en la plataforma, el salto entre ellas y el backoffice al día | — |
| F9 | Las diferencias con el backoffice, cerradas, y el e2e de las dos aplicaciones en el CI | — |
| F10 | Recursos (personal, organigrama, flota y tablero) y mantenimiento adaptado a ellos; cualificaciones, documentos, instrumentos y sus caducidades; ausencias, taller, GPS, puestos y perfiles y el equipo exigido de un tipo de tarea | F10 |
| F11 | El historial de cada maestro y de cada catálogo de `mto-configuration`, y la administración de `mto-notification` | F6 |

## Probar en local

### Cómo encaja (para quien viene de Spring)

Con Vaadin la pantalla se calcula en el servidor. Con React el navegador se descarga la aplicación
(HTML y JavaScript) y la ejecuta él mismo; cuando necesita datos, llama a `/api` en su mismo sitio y
quien le sirve la aplicación reenvía la llamada al gateway:

- **en desarrollo** la sirve **Vite** (`npm run dev`), con recarga en caliente al guardar: el
  equivalente de `spring-boot:run` con devtools;
- **desplegada** la sirve **nginx** dentro de una imagen Docker: entrega los ficheros compilados
  (`dist/`, el equivalente del jar) y reenvía `/api` al gateway.

| Para | Maven (hermanos) | mto-frontend |
|---|---|---|
| Bajar dependencias | `./mvnw dependency:resolve` | `npm install` (o `npm ci`, exacto según el lock) |
| Arrancar en desarrollo | `./mvnw spring-boot:run` | `npm run dev` y abrir http://localhost:4200 |
| Tests, sin Docker ni Keycloak | `./mvnw test` | `npm test` |
| Un solo test | `-Dtest=Clase#metodo` | `npx vitest run -t "nombre del caso"` |
| Lint + tests + build | `./mvnw verify` | `npm run verify` |
| Empaquetar | `./mvnw package` (jar) | `npm run build` (carpeta `dist/`) |
| Comprobar el entorno local | — | `npm run doctor` |

### Requisitos (una sola vez)

- **Node 22** (LTS). El fichero `.nvmrc` dice la versión. Con nvm: `nvm install 22`. En Windows,
  el instalador oficial de Node 22 o nvm-windows (que no lee `.nvmrc` solo: `nvm install 22` y
  `nvm use 22`).
- **Docker**, para la plataforma (`mto-platform`).
- La línea **`127.0.0.1 auth.mto.local otel.mto.local`** en el fichero hosts, que ya tienes por la
  plataforma: `/etc/hosts` en Linux y macOS, `C:\Windows\System32\drivers\etc\hosts` en Windows
  (se edita como administrador).
- **El realm con el cambio de la fase 0** (el post-logout de `mto-frontend`): la primera vez,
  desde `mto-platform`, recrea Keycloak y vuelve a aplicar las parciales:

  ```bash
  docker compose up -d --force-recreate keycloak
  ./keycloak/apply-partials.sh
  ```

### Desde WebStorm

El repositorio trae configuraciones de ejecución compartidas en `.run/`: WebStorm las enseña solas
en la barra de arriba.

| Configuración | Qué hace |
|---|---|
| **Arrancar (dev)** | `npm run dev`. La URL sale en la consola, con un clic se abre |
| **Depurar en Chrome** | Abre http://localhost:4200 en Chrome enlazado al depurador: los breakpoints en los `.jsx` paran ahí |
| **Desarrollo + depurar** | Las dos anteriores de un solo clic (si Chrome se adelanta a Vite, recarga la página) |
| **Tests** / **Tests (vigilando)** | `npm test` / `npm run test:watch`. Además cada `it(...)` y cada `describe(...)` lleva su icono verde para lanzarlo solo, y el panel de resultados es como el de JUnit en IntelliJ |
| **Lint**, **Verify**, **Build**, **Doctor**, **E2E** | Los scripts de npm del mismo nombre |

La primera vez:

1. *File → Open* y la carpeta `mto-frontend`.
2. *Settings → Languages & Frameworks → Node.js*: elige Node 22.
3. WebStorm ofrece `npm install` en un aviso al abrir el proyecto; acéptalo.
4. *Settings → Languages & Frameworks → JavaScript → Code Quality Tools → ESLint*: «Automatic ESLint
   configuration» y, si quieres, «Run eslint --fix on save».
5. El formato viene de `.editorconfig` (con las claves `ij_javascript_*` de JetBrains): 4 espacios,
   sin punto y coma, comillas simples y `{x}` en los import. *Reformat Code* (Ctrl+Alt+L) deja el
   estilo del repositorio. La carpeta `.idea/` sigue fuera de git; `.run/` sí entra.
6. La plataforma se levanta desde la pestaña *Terminal* o con el plugin Docker de WebStorm, que
   enseña los contenedores y sus logs.

### Desde la terminal

Con la plataforma ya levantada:

```bash
npm install
npm run doctor
npm run dev
```

En PowerShell 5 (el de Windows por defecto) no existe `&&`: los comandos van en líneas separadas,
como arriba. `apply-partials.sh` de la plataforma se sigue lanzando desde Git Bash.

### Cuatro formas de probar

1. **Tests, sin nada levantado.** `npm test` simula el gateway con MSW (como `MockRestServiceServer`
   en el backoffice) y la sesión con un token falso que pasa por el mapeo real de permisos.
2. **Desarrollo contra tu plataforma** (el día a día). Desde `mto-platform`:

   ```bash
   docker compose --profile all up -d
   ./keycloak/apply-partials.sh
   docker compose stop frontend
   ```

   y desde `mto-frontend`, `npm run dev` (o *Arrancar (dev)* en WebStorm). Abre
   http://localhost:4200 y entra con `config.responsable` / `local`. Cada cambio en `src/` se ve al
   guardar. `--profile all` levanta también el contenedor de la SPA, en el 4200, que es el puerto de
   Vite: por eso se para antes. El backoffice queda en el 8085, con las mismas pantallas.
3. **La imagen, como en producción.** Con Vite parado, desde `mto-platform`:

   ```bash
   docker compose --profile frontend up -d --build frontend
   ```

   Sirve en http://localhost:4200 y es la forma de probar nginx, la CSP y la configuración por
   variables. También vale `docker compose up -d --build` desde este repositorio.
4. **De punta a punta en un navegador real.** Con la plataforma y la SPA levantadas, `npm run e2e`
   (Playwright) abre Chromium, entra por Keycloak y recorre lo que ya está hecho. La primera vez,
   `npx playwright install chromium` baja el navegador. En el CI lo corre el job `e2e` contra la
   plataforma entera, que levanta `mto-platform/scripts/e2e.sh` con la imagen de cada commit; con
   Docker, Node 22 y la plataforma parada, `../mto-platform/scripts/e2e.sh` hace lo mismo en local.

### Qué deberías ver

- Al abrir http://localhost:4200 vas al formulario de Keycloak y vuelves a la aplicación.
- **Inicio** dice con quién has entrado, las ocho audiencias del token con ✔ (si alguna sale ✘, ese
  servicio rechazará el token), tus permisos por cliente y tus roles de realm (solo informativos).
- **Comprobar servicios**, en Inicio: cada servicio que puedes leer responde a través del gateway.
- **Abrir en el backoffice**, el icono de la barra, abre la misma pantalla en el backoffice
  (http://localhost:8085), en otra pestaña y sin volver a pedir la contraseña. Desde el backoffice,
  «Abrir en mto-frontend» vuelve aquí.
- El **menú** cambia con la persona: `config.responsable` ve Infraestructura, Trabajos, la bandeja,
  el registro de actividad y los Catálogos; `usuarios.lector`, Usuarios; `almacen.lector`, el
  Almacén; `mantenimiento.lector`, Mantenimiento y, en lectura, Infraestructura, Catálogos, Trabajos
  y Almacén, de donde salen los nombres de vías, paquetes, almacenes y proyectos; `notificacion.lector`,
  la bandeja y el registro de actividad; `notificacion.auditor`, además, los Accesos, y
  `notificacion.responsable`, la Administración de notificaciones.
- Un enlace profundo (por ejemplo http://localhost:4200/actividad/accesos?username=x) sobrevive a
  la entrada: después de Keycloak vuelves a él.
- **Salir** cierra la sesión de Keycloak: volver a entrar pide la contraseña.
- **Catálogos** (con `config.responsable`):
  - Cualquiera de los 17 se lee, se filtra y se ordena.
  - «Nuevo», el lápiz y la papelera de cada fila dan de alta, modifican y borran. Las columnas
    «Modificado» y «Por» dicen quién la tocó.
  - Si otra persona ha guardado la misma entrada desde que la abriste, sale «Conflicto con otro
    cambio: recarga y vuelve a intentarlo» y el diálogo sigue abierto.
  - Una entrada que algún registro usa no se borra: hay que desactivarla.
  - Con `config.lector` no hay ningún botón de escritura.
  - El reloj de cada fila (con `config.responsable` o `config.auditor`) es su historial. Una entrada
    sembrada al crear la base no tiene ninguno y lo dice, sin error; una borrada solo guarda su id, y
    sus datos están en la revisión anterior.
- **Infraestructura** (con `config.responsable`):
  - Cada lista se pide al servicio por páginas de 50: «Buscar», los filtros y el orden de las
    columnas vuelven a pedirla.
  - Las referencias salen por su nombre («VIA 1 (EP4)»), y `#id` si no se conocen.
  - El reloj de cada fila (también con `config.auditor`, que no escribe) abre su historial: cada
    revisión dice cómo quedó la fila («VIA 1 · EP4 · estaciones: ATOCHA (EP4) · activa»).
  - En **Vías**, el icono de cada fila abre el **esquema** en planta, como el layout, también con
    `config.lector`: la vía con su hilo en zigzag y un poste por perfil debajo de ella, con sus
    ménsulas, sus seccionadores (los de un mismo poste, uno tras otro) y su bloque de datos, los
    aisladores entre sus vecinos por KP y la banda de cada estación con su nombre. El resumen cuenta los
    seccionadores, no los postes que los llevan. El detalle de cada elemento sale al pasar por encima.
    En un móvil ocupa la pantalla entera, y el dibujo se acerca, se aleja o se ajusta al ancho.
  - En **Perfiles**, arriba se elige el paquete y después una de sus vías, y los perfiles salen en el
    orden físico de la vía, con el KP como en el layout («17+525»). El botón de la ficha de cada fila
    (también con `config.lector`) abre el perfil dibujado a escala, en sección por el poste, con sus
    cotas (la distancia del eje al poste, la altura del soporte, la del hilo y la del sistema y el
    descentramiento de cada ménsula, en cm), sus datos y sus ménsulas; con las flechas, o con ← y →, se
    pasa al perfil anterior o al siguiente de la vía.
  - En **Perfiles**, las ménsulas (hasta tres) se añaden, modifican y quitan dentro del editor y se
    guardan con el perfil; en **Aisladores de sección**, igual con las agujas.
  - En **Seccionadores**, el perfil se busca escribiendo su identificador, y se puede quitar: los de
    los pórticos de subestación y los de puesta a tierra no están en un poste. El editor lleva
    además el estado normal y el accionamiento, y, sin poste, el KP y la vía del seccionador: elegir
    un poste vacía el KP, porque es el del perfil. La vía se queda: con poste es la que maniobra
    cuando no es la del poste (un haz de vías, en talleres y cocheras), vacía es la del poste, y la
    lista la enseña en «Vía propia». Uno que pone dos vías en paralelo (los de puente)
    lleva su «Vía conectada», con poste o sin él, que la lista enseña en su columna y el esquema en
    el detalle del seccionador. La estación también se puede quitar: uno en plena vía, en una zona
    neutra o en una subestación no es de ninguna. Sin estación, sin poste y sin vía propia, el
    servicio responde con un 400 que sale en el campo Estación.
  - En **Accesos a vía**, el editor comprueba antes de llamar cada cifra con su columna: el KP y los
    pesos no son negativos y llevan tres decimales como mucho, y la latitud y la longitud van juntas,
    en su rango y con seis decimales. Un nombre repetido en la misma vía lo dice el servicio con el
    diálogo abierto.
- **Trabajos** (con `config.responsable`):
  - «Exportar» con una vía sale como «Trabajo encolado» y como fila del historial. La fila avanza
    sola hasta «Terminado» y entonces ofrece «Descargar».
  - Importar `profile-master.xlsx` o `lov-master.xlsx` (están en `mto-configuration/data/`), mejor
    primero en «Simulación», deja un informe para descargar. «Errores» enseña los primeros fallos
    por fila.
  - Con `config.lector` solo se puede exportar. El catálogo de LOV pide además `lov-manage`.
  - Si el servicio ya no admite más trabajos a la vez, el nuevo sale «Rechazado», y el aviso dice
    cuándo volver a intentarlo.
  - «Republicar» ofrece también los puntos de acceso a la vía, con «Solo la vía» como los perfiles.
- **Usuarios** (con `usuarios.responsable`; `usuarios.gestor` lo puede todo menos borrar, y
  `usuarios.lector` solo leer):
  - «Buscar» y «Atributo clave:valor» piden la lista al servicio; escribir en uno deshabilita el
    otro. Un atributo solo se guarda y se encuentra si el realm admite atributos no gestionados, como
    el de `mto-platform`.
  - «Nuevo» da de alta con una contraseña temporal y lo que Keycloak pedirá al entrar.
  - La ficha (el nombre de cada fila) tiene sus botones según tus permisos y cuatro pestañas:
    perfiles y roles se asignan y se quitan, y las sesiones y las credenciales se cierran o se quitan.
  - «Acciones por correo» manda el enlace a través de Keycloak: en local el correo llega a Mailpit
    (http://localhost:8025). Cambiar la contraseña y configurar el segundo factor solo se ofrecen a quien
    tiene además `users-password-reset`, porque `mto-users` los rechaza sin él (403).
  - «Sacar a la persona» la desactiva, cierra sus sesiones y revoca las offline.
  - Sobre ti mismo (tu ficha es la del `sub` de tu token) no se ofrece desactivar, borrar ni «sacar a
    la persona», y tus perfiles y tus roles se leen: nadie cambia sus propios permisos, y `mto-users`
    lo rechazaría con 403 `USR-SELF-403`. Lo demás (tus datos, tu contraseña, tus sesiones, tus
    credenciales) sigue igual.
  - Las cuentas de servicio de los clientes (`service-account-…`, las que el servicio marca con
    `serviceAccount`) llevan la insignia «Cuenta de servicio» y solo se leen, en la lista y en su ficha:
    `mto-users` rechaza toda escritura sobre ellas con 403 `USR-SVC-403`, y también un alta con ese
    prefijo, que el formulario no deja salir.
  - **Perfiles de usuario** y **Roles de cliente** enseñan lo que concede cada perfil y quién tiene
    cada uno, solo por asignación directa.
- **Almacén** (con `almacen.responsable`; `almacen.operario` lo puede todo menos cancelar reservas y
  ajustar, y `almacen.lector` solo leer):
  - En **Existencias**, al elegir un material salen sus cifras (físico, reservado, disponible y
    mínimo), su libro y los botones de operar. Debajo, los materiales bajo mínimo, que siguen al
    almacén elegido; el ojo de cada fila elige ese material.
  - Una entrada sube el físico. Una salida sin disponible responde «No hay stock disponible
    suficiente» y deja el diálogo abierto para corregirla.
  - En **Reservas**, la lista empieza en las activas; elegir otra vez «Activa» las enseña todas. Solo
    una activa ofrece cambios. Consumirla deja una salida en el libro, y «Salida con esta reserva»
    hace lo mismo con referencia y notas.
  - En **Conjuntos**, la calculadora de cada fila dice cuántos se pueden montar en un almacén y qué
    componente lo limita. Volver a añadir un material a la lista cambia su cantidad.
  - El reloj de cada fila es su historial. Una fila que aún no tiene ninguno lo dice, sin error.
- **Mantenimiento** (con `mantenimiento.responsable`; `mantenimiento.tecnico` lo puede todo menos
  cancelar una orden, completarla con `force`, resolver, cerrar o descartar un defecto, desactivar un
  activo y quitar una línea de material, y `mantenimiento.lector` solo leer):
  - En **Activos**, elige arriba «Perfiles», «Aisladores de sección» o «Seccionadores», después el
    paquete y la vía (se activa al elegir el paquete). «Nuevo tramo» da de alta un tramo de una vía. Un perfil, un seccionador o un
    aislador llegado de `mto-configuration` solo deja cambiar la descripción y el intervalo del
    preventivo, y su estado dice quién lo desactivó.
  - En **Órdenes**, el icono de cada fila abre la ficha, que solo enseña los botones que admite su
    estado. Si otra persona la ha cambiado desde que la abriste, sale «Conflicto con otro cambio:
    recarga y vuelve a intentarlo» y el diálogo sigue abierto.
  - Planificar una orden reserva sus materiales en el almacén. En la pestaña **Materiales**, el
    estado de cada línea dice cómo va con el almacén, y su motivo sale al pasar por encima.
  - En **Turnos**, un turno en curso asigna tareas de las órdenes abiertas de su vía y las completa
    con su checklist, los defectos encontrados y el material gastado. Una tarea abierta se quita del
    turno («Quitar del turno», en su pestaña Tareas) y vuelve a su orden. Su **Parte** es el del servicio,
    con las inspecciones registradas en el turno debajo de las tareas.
  - «Generar tareas» de un preventivo crea una por perfil de su tramo y, añadiendo filas, también
    aisladores (RG-03 y RP-02, y RG-04 y RP-03 los que tienen agujas) y seccionadores (RP-07, y RP-06
    los de motor y RG-06 las autoválvulas) de otro tramo, de una vía, de una estación, de todo el EP o elegidos, siempre del EP de la orden. «Previsualizar» dice qué pasará con cada
    activo antes de crear nada: lo que ya está en la orden o en otra abierta, o es de otro EP, se salta.
  - Una **inspección** se puede dar de alta en el turno en que se hizo (uno en curso o cerrado de la vía
    de su activo), y sale en su parte. Si encontró algo ofrece crear el defecto y la orden correctiva,
    o abrirlos si ya existen.
  - En **Informes**, «Consultar» pinta el avance o el mes, y «Excel» y «PDF» descargan lo consultado,
    aunque después cambien los filtros.
  - «Historial» abre las revisiones de cada ficha; la pestaña **Estados**, las transiciones con su
    comentario.
- **Recursos** (con `recursos.responsable`; `recursos.gestor` lo puede todo menos desactivar y retirar,
  y `recursos.lector` solo leer):
  - En **Organigrama**, el botón «+» de una unidad da de alta otra debajo. Un equipo nace con su jefe y
    de 2 a 6 linemen; en su ficha, «Añadir lineman» se apaga con 6 y «Sale del equipo» con 2, y «Cambiar
    los linemen» los sustituye todos a la vez.
  - En **Modelos de vehículo**, el editor enseña las secciones de su movilidad: una bivial pide su
    equipo ferroviario (9A, 9B o 9C). En **Vehículos**, el editor pide lo que exige su modelo y «Registrar
    dónde está» ofrece solo lo que admite su movilidad. Con una vía elegida ofrece además su «Punto de
    acceso» (los de **Accesos a vía**, cuando han llegado a `mto-resources`); otra vía lo vacía, y la
    ficha lo nombra en «Dónde está» y en sus ubicaciones.
  - El **Tablero de la flota** ordena los vehículos por vía y kp; uno remolcado está donde su portador.
    «Actualizar» lo vuelve a pedir.
  - En **Personal**, «Abrir» (o un doble clic) lleva a la ficha de una persona, con su pestaña
    **Cualificaciones**: cada una dice si está caducada, si caduca en 30 días o menos o si está vigente, y
    «Añadir cualificación» ofrece los tipos que aún no tiene. Los tipos se mantienen en **Tipos de
    cualificación** (un permiso de conducir dice cuál), y el editor de un modelo elige la **habilitación
    del conductor**. La ficha de un vehículo tiene su pestaña **Documentos** (ITV, seguro…) y
    **Instrumentos** lista las pértigas, los detectores y los equipos de medida con su calibración,
    también los que caducan antes de una fecha.
  - En la ficha de una persona, **Ausencias** («Nueva ausencia»: la clase, desde y hasta, los dos
    incluidos). En la de un vehículo, **Taller**: «Nueva reparación» la planifica o la abre ahora; abierta,
    deja el vehículo «En reparación», y «Cerrar» lo devuelve a «Operativo». El editor del vehículo lleva su
    «Dispositivo GPS».
  - **Puestos y perfiles** compara el perfil de puesto de Keycloak con la categoría de cada persona, en
    cuatro secciones (y «Sin usuario activo», si el servicio la manda); si Keycloak no responde, lo dice ahí mismo con «Reintentar».
  - En mantenimiento, con `mantenimiento.responsable`: **Equipos** solo se lee (la fila de cada uno lleva al
    organigrama, donde se cambia, y dice sus vehículos); un **turno** de ese equipo copia su jefe, sus linemen y
    su vehículo, elige sus instrumentos, y «Cerrar» pregunta dónde queda cada vehículo, que después sale
    en su ficha en Recursos como dejado por el turno. Para iniciarlo, nada de la dotación, de sus
    vehículos ni de sus instrumentos puede estar caducado, y cada vehículo autopropulsado que exige una
    habilitación necesita a alguien distinto de la dotación que la tenga. Una persona ausente o un vehículo
    en el taller esa fecha tampoco entran. En **Tipos de tarea**, «Equipo» (con `maintenance-supervise`)
    dice el equipo que exige cada tipo. En **Plantillas de inspección**, arriba, la plantilla activa de
    cada tipo de activo, con «Nueva versión»: el diálogo parte de los puntos de la activa, que se
    añaden, se quitan y se suben o bajan, y «Crear y activar» la deja como la activa (la de antes pasa a
    «Anterior», y las inspecciones ya hechas no cambian). En cada versión, renombrar, y activar o
    desactivar con su confirmación: un tipo sin plantilla activa crea inspecciones sin checklist.
- **Notificaciones** (con `usuarios.responsable`, cuyo perfil recibe los avisos de las cuentas y lee el
  registro y los accesos; `notificacion.lector` lee la bandeja y el registro, y `notificacion.auditor`,
  además, los accesos):
  - La **campana** de la barra dice cuántas notificaciones te quedan sin leer y se actualiza sola cada
    30 s mientras la pantalla está abierta. Lleva a la bandeja.
  - Dar de alta a alguien en **Usuarios** te deja, en unos segundos, «Alta de usuario: …» en la bandeja,
    que abre con las no leídas («Recargar» la vuelve a pedir). La flecha de la fila, o un doble clic, la
    marca como leída y te lleva a la ficha de esa persona.
  - Una notificación que enlaza al **registro de actividad** lo abre con sus filtros puestos. La lupa
    de cada línea abre su detalle, con los datos que publicó el servicio.
  - En **Accesos** salen las entradas y los fallos de cada cuenta, que `mto-notification` lee de
    Keycloak cada 20 s. La IP se busca completa.
  - «Marcar todas como leídas» deja la bandeja y la campana sin nada pendiente.
  - Con `notificacion.responsable`, **Notificaciones > Administración**: cinco pestañas, que piden sus
    datos al abrirse y con «Actualizar». **Fuentes** dice cuántos mensajes de cada servicio hay en el
    inbox y hasta dónde ha leído el lector de Keycloak. **Mensajes muertos (DLQ)** lista la cola de cada
    fuente; donde hay mensajes, el ojo los enseña sin sacarlos (nunca su cuerpo) y la flecha los
    reprocesa, hasta 100 por pasada, y dice qué fue de cada uno. **Entregas** lista los correos, por
    estado, canal y notificación; una fallida o una omitida se reintenta. **Reglas** enseña las que el
    servicio tiene cargadas, de solo lectura. **Avisos manuales** manda un correo de prueba (que sale en
    Entregas y en Mailpit) o un aviso general a las audiencias que escribas (`PROFILE:mto-ops`,
    `USER:config.lector`…), por la bandeja, por correo o por los dos, después de confirmarlo.

### Usuarios de desarrollo

La contraseña de todos es `local` (los crea `apply-partials.sh` en `mto-platform`).

| usuario | perfil |
|---|---|
| `config.lector` / `.editor` / `.responsable` / `.auditor` / `.ops` | `mto-viewer` / `mto-editor` / `mto-admin` / `mto-auditor` / `mto-ops` |
| `almacen.lector` / `.operario` / `.responsable` | `mto-warehouse-viewer` / `mto-warehouse-operator` / `mto-warehouse-admin` |
| `mantenimiento.lector` / `.tecnico` / `.responsable` | `mto-maintenance-viewer` / `mto-maintenance-technician` / `mto-maintenance-manager` |
| `usuarios.lector` / `.gestor` / `.responsable` | `mto-users-viewer` / `mto-users-manager` / `mto-users-admin` |
| `notificacion.lector` / `.auditor` / `.responsable` | `mto-notification-viewer` / `mto-notification-auditor` / `mto-notification-admin` |
| `recursos.lector` / `.gestor` / `.responsable` | `mto-resources-viewer` / `mto-resources-manager` / `mto-resources-admin` |
| `equipo.operario` / `.jefe` / `.supervisor` / `.jefe-supervisores`, `mantenimiento.jefe`, `construccion.jefe`, `proyecto.jefe` | los perfiles de puesto `mto-position-*` |

### `npm run doctor`

Comprueba, antes de arrancar, la versión de Node, que `auth.mto.local` resuelve, que Keycloak
responde con el realm, que el cliente `mto-frontend` admite volver a `localhost:4200` al entrar **y
al salir**, que el gateway responde y que el 4200 está libre. Para cada fallo dice qué hacer.

### Problemas típicos

| Síntoma | Causa y arreglo |
|---|---|
| «No se puede contactar con Keycloak» | Falta la línea del fichero hosts, o Keycloak no ha arrancado (`npm run doctor`) |
| «Invalid redirect uri» al salir | El realm no tiene el cambio de la fase 0: `docker compose up -d --force-recreate keycloak` y `./keycloak/apply-partials.sh` en `mto-platform` |
| «Invalid parameter: redirect_uri» al entrar | La SPA no está en el 4200: Vite no salta de puerto (`strictPort`), así que algo más lo ocupa |
| «Port 4200 is already in use» | El contenedor `frontend`, que levanta `--profile all` (`docker compose stop frontend`), u otro `npm run dev` |
| Aviso «El servicio no está disponible ahora mismo» | Ese servicio, o el gateway, no está levantado; la «Referencia» del aviso se busca en `docker compose logs gateway` |
| Aviso «El servicio no acepta tu token» | Al token le falta la audiencia de ese servicio: míralo en Inicio |
| En un catálogo, «Modificado» y «Por» salen vacíos, o modificar una cimentación, un pórtico o una cimentación de anclaje falla | `mto-configuration` es anterior a la versión que publica la versión de los catálogos: `docker compose pull configuration && docker compose up -d configuration` en `mto-platform` |
| Modificar un conjunto responde «Error inesperado (500)», o una reserva consumida no sale en el libro | `mto-stock` es anterior a su arreglo (alexwarrior1991/mto-stock#21): `docker compose pull stock && docker compose up -d stock` en `mto-platform` |
| El historial de una orden, una tarea, una inspección o un defecto sobre un perfil, un seccionador o un aislador responde «Error inesperado (500)» | `mto-maintenance` es anterior a su arreglo (alexwarrior1991/mto-maintenance#17): `docker compose pull maintenance && docker compose up -d maintenance` en `mto-platform` |
| No sale la campana | Te falta `notification-inbox`, de `mto-notification-api`: míralo en los permisos de Inicio. Todos los perfiles del dominio lo llevan |
| Una acción no deja su notificación | Llega por RabbitMQ a `mto-notification`, que decide con sus reglas a quién avisa: `docker compose logs notification` en `mto-platform`. Un acceso tarda hasta 20 s más, porque se lee de Keycloak por sondeo |
| Al recargar la página hay un parpadeo | Es lo esperado: el token vive solo en memoria y recargar es volver a entrar por el SSO |

## Cómo funciona (mapa para quien viene del backoffice)

| Backoffice (Vaadin) | mto-frontend (React) |
|---|---|
| `client/**` (las interfaces `@HttpExchange`) y `client/error` | `src/api/`: un módulo por servicio, `http.js` y `errors.js` |
| `configuration/security` (roles del access token) | `src/auth/` |
| `ui/**/…View` | `src/features/<módulo>/`: `catalogues/` es `ui/lov`, `infrastructure/` es `ui/master`, `jobs/` es `ui/jobs`, `users/` es `ui/users`, `stock/` es `ui/stock`, `maintenance/` es `ui/maintenance` y `notifications/` es `ui/notification` |
| `MainLayout` y `@Menu` | `src/app/layout/` y `src/app/routeTable.js` |
| `@RolesAllowed` | `requires` en `routeTable.js` y `RequirePermission` (solo experiencia: manda el 403) |
| `SharedPolling` y `@Push` | `refetchInterval` de React Query, solo con la pantalla abierta y la pestaña visible |
| `InboxBell` (la campana, con `SharedPolling`) | `src/features/notifications/InboxBell.jsx`, con `refetchInterval` cada 30 s |
| `NotificationLinks` (a dónde lleva una notificación) | `src/api/notification/links.js` y `src/features/notifications/useFollowLink.js` |
| `EventDetailDialog` (una línea del registro entera) | `src/features/notifications/EventDetailModal.jsx` |
| `NotificationAdminView` y sus `Admin*Panel` | `src/features/notifications/NotificationAdminPage.jsx` y sus `Admin*Panel.jsx`, sobre `src/api/notification/admin.js` |
| `JobLog` (en la `VaadinSession`) | `src/features/jobs/sessionJobs.js` (en memoria, por pestaña) |
| `Downloads` y `DownloadHandler` | `src/api/download.js`: `fetch` con el Bearer y un `Blob` |
| `UiErrors` y `ServerValidation` | `src/ui/errors/` |
| `RevisionsDialog` (el historial de una fila) | `src/ui/RevisionsModal.jsx` |
| Los `ComboBox` perezosos (`StockPickers`, `MaintenancePickers`, `ResourcesPickers`, el perfil de un seccionador) | `src/ui/ServerSearchSelect.jsx` y `ServerSearchMultiSelect.jsx` |
| `MergePatch` y los `*Form.toPatch(original)` de mantenimiento | `src/api/mergePatch.js` (`buildMergePatch`) y el `*Patch` de cada módulo de `src/api/maintenance/` |
| `LazyPanel` (la pestaña que pide sus datos al abrirse) | `src/ui/LazyTabs.jsx` |
| `ViewLayerTest` (Karibu) | `src/test/viewLayer.*.test.jsx` (Testing Library + MSW) |

**React en diez líneas.** Una pantalla es un **componente**: una función que recibe datos (*props*)
y devuelve lo que se pinta, escrito en JSX (HTML dentro de JavaScript). Cuando cambian sus datos,
React la vuelve a pintar. Lo que una pantalla recuerda (un filtro, un diálogo abierto) es su
**estado** (`useState`). Los **hooks** son funciones que empiezan por `use` y se llaman siempre al
principio del componente: `useQuery` pide datos al servicio y los guarda en caché (React Query),
`useSession` dice quién ha entrado y qué puede hacer, `useSearchParams` lee y escribe la URL. Mantine
pone los componentes (tablas, formularios, diálogos) y React Router decide qué pantalla toca según
la URL.

**La sesión.** Sin persona dentro, la aplicación va a Keycloak llevando la URL pedida y vuelve a
ella (`/auth/callback`). El token vive en memoria; `src/auth/tokenSource.js` lo renueva con el
refresh token cuando una llamada lo necesita. Si la sesión de Keycloak ha caducado, sale el aviso
«La sesión ha caducado» con **Volver a entrar** (que conserva la URL), sin perder lo que haya en
pantalla. Si Keycloak no contesta al renovar (la red, un 5xx), no es una sesión caducada: se avisa
como cualquier fallo de red («No se ha podido contactar con el servidor…») y la siguiente llamada lo
vuelve a intentar.

**Los errores.** `src/api/errors.js` lee los cinco formatos de error del dominio y
`src/ui/errors/messages.js` los dice como el backoffice. Cada llamada lleva un `X-Correlation-Id`
nuevo: es la **Referencia** de los avisos, y con ella se encuentra la llamada en los logs del
gateway y del servicio.

Un 503 y un 504 del gateway no se dicen igual. El 503 es transitorio (la petición no llegó a salir:
«El servicio no está disponible ahora mismo. Inténtalo en N s.»). El 504 llega cuando la petición ya
había salido y el servicio no contestó en 15 s: pudo hacerla, así que el aviso es «El servicio no ha
contestado a tiempo. No se sabe si la operación se hizo: compruébalo antes de repetirla.», con su
referencia para buscarla.

Si quien no contesta es el gateway entero, el proxy de delante (nginx en la imagen, Vite en desarrollo)
hace la misma distinción: un 503 con `Retry-After` si la petición no llegó a salir (no se pudo conectar)
y un 504 sin él si salió y no hubo respuesta (ver *Desplegar*).

**El plazo de una llamada.** Ninguna llamada a la API espera sin límite: `apiFetch` da 20 s a cada una,
de mandarla a acabar de leer la respuesta, los mismos que el backoffice espera al gateway y por encima
de los 15 s que el gateway espera a un servicio, para que su 503 o su 504 lleguen antes. Las descargas
y la subida de una importación tienen dos minutos, porque lo que tarda es el fichero. Si el plazo vence
(o la respuesta se corta con el cuerpo a medias), la petición ya había salido y el servicio pudo hacerla:
no se dice como la red caída sino como el 504 del gateway, «El servicio no ha contestado a tiempo. No se
sabe si la operación se hizo: compruébalo antes de repetirla.», con su referencia (el `X-Correlation-Id`
que se mandó), y una consulta no se repite sola. «No se ha podido contactar con el servidor. Comprueba la
conexión y vuelve a intentarlo.» queda para lo que no llegó a salir (sin red, conexión rechazada, o
Keycloak que no contesta al renovar el token), que una consulta sí reintenta una vez. Una llamada que
cancela la propia pantalla (al salir de ella) no es un fallo y no se avisa.

## Desplegar

Lo que se despliega es **una imagen**, `ghcr.io/alexwarrior1991/mto-frontend`, que el CI publica al
fusionar en `master`, igual que en los hermanos. La misma imagen vale para todos los entornos: su
configuración llega por variables y nginx la sirve en `/config.json`.

| Variable | Valor |
|---|---|
| `MTO_OIDC_AUTHORITY` | El realm, tal como lo ve el navegador (el `iss` de los tokens). Obligatoria |
| `MTO_GATEWAY_URL` | El gateway visto desde el contenedor, `http(s)://host:puerto` sin ruta. Obligatoria |
| `MTO_OIDC_CLIENT_ID` | `mto-frontend` (por defecto) |
| `MTO_ENVIRONMENT` | La etiqueta del entorno en la cabecera (vacía en producción) |
| `MTO_BACKOFFICE_URL` | El backoffice, tal como lo ve el navegador: «Abrir en el backoffice», en la barra, lleva a la misma pantalla allí. Vacía, la barra no lo ofrece |
| `MTO_MAP_TILES_URL` | Las teselas de fondo del mapa cartográfico (Infraestructura > Mapa): una URL XYZ `http(s)://host[:puerto]/…{z}/{x}/{y}…`, de **un solo host** (sin `{s}` ni otro hueco que `{z}`, `{x}` e `{y}`). Opcional: vacía, el mapa se dibuja sobre un fondo liso. Con ella, la CSP admite las imágenes de ese origen (`img-src`) y de ningún otro |
| `MTO_MAP_TILES_ATTRIBUTION` | La atribución que exige el proveedor de esas teselas, como texto («© OpenStreetMap contributors»); se enseña en una esquina del mapa. Opcional, y solo con `MTO_MAP_TILES_URL` |

Sin las dos obligatorias, o con un valor que no vale, el contenedor no arranca y dice por qué. En el
realm de ese entorno, el cliente `mto-frontend` necesita la URL pública de la SPA como *redirect
URI*, como *web origin* y como *post-logout redirect URI*. Delante hace falta **HTTPS**: fuera de
`localhost` el navegador no da `crypto.subtle` y sin él no hay PKCE. El gateway no cambia.

La imagen sirve la SPA en el 8080 con nginx sin privilegios, reenvía `/api/` al gateway quitando
`Origin` y las cookies, deja subir hasta 20 MB (las importaciones de `mto-configuration`), pone una
CSP que solo deja ejecutar lo propio y llamar al origen y al realm, y responde él mismo, en
`problem+json`, si el gateway entero no contesta (lo que conteste el gateway pasa tal cual):

| Qué pasa | nginx por dentro | Responde |
|---|---|---|
| No se puede conectar: conexión rechazada, sin ruta, el nombre no se resuelve | 502 | **503** con `Retry-After: 5` |
| La conexión no se establece en 5 s (`proxy_connect_timeout`) | 504 | **503** con `Retry-After: 5` |
| La petición se mandó y el gateway no contesta en 30 s (`proxy_read_timeout`) | 504 | **504** sin `Retry-After` |
| La petición se mandó (entera o en parte) y el gateway cierra o corta la conexión | 502 | **504** sin `Retry-After` |

El 503 es «no salió, reintenta»; el 504, «no se sabe si la operación se hizo», que la SPA dice como el
504 del gateway. No se decide por el código de nginx, que mezcla los casos, sino por si llegó a mandar
algún byte al gateway (`$upstream_bytes_sent`); lo ambiguo, como una subida cortada a medias, cae del
lado del 504, el que no invita a repetir.

Arranca igual con el UID aleatorio del grupo 0 que asigna OpenShift (SCC `restricted-v2`): la base
`nginx-unprivileged` deja escribir al grupo 0 en `/etc/nginx/conf.d`, donde se genera la
configuración al arrancar, en `/var/cache/nginx` y en `/tmp`, y el script de comprobación se instala
legible y ejecutable por cualquiera. La prueba de humo del CI corre la imagen con
`--user 1000680000:0` para que no se rompa sin verlo. Una réplica no guarda nada (el token vive en el
navegador), así que la ruta no necesita afinidad de sesión.

## Pruebas

| Fichero | Qué cubre |
|---|---|
| `src/test/clientLayer.test.js` | `src/api` contra el gateway simulado: Bearer y correlación, la query, los cinco formatos de error, el 401 con renovación, la paginación, los enumerados, merge-patch, fechas, descargas, los textos de los avisos y, por servicio, sus contratos (los catálogos: rutas y cuerpos, la versión leída, el tipo por su id y los dos 409; los maestros: el `/filter` con su página, su orden y su cuerpo limpio, la fila leída con los hijos a `null`, `{id, code}` y `{}`, el punto de acceso con sus cifras como números, el esquema y las empresas, la vía borrada entera con `cascade=true` y el 409 de lo que cuelga con su detalle y sus `dependents`, y el historial de un maestro y de una entrada de catálogo, con una revisión sin fila, el borrado que solo trae el id y su 404 y su 403; los trabajos: las importaciones multipart con `dryRun`, la exportación y el republicado sin barra final (también los puntos de acceso, por vía), la lista sin `sort`, el detalle por familia, el fichero por familia e id con el 410, el 429 con el trabajo rechazado, qué está terminado y qué se descarga, y lo desconocido; los usuarios: la búsqueda con `first`/`max` y su total, el atributo repetido y codificado, lo que se rechaza antes de llamar, el alta y el `PUT` parcial con solo lo cambiado, el `PATCH` de activo, la contraseña y el correo, las sesiones y las credenciales, los roles con el `DELETE` con cuerpo, los perfiles con el `PUT` sin cuerpo, los catálogos y sus miembros sin total, «sacar a la persona» en su orden y parando en el primer fallo, un id con «:» codificado, y sobre quién no se actúa: la cuenta de servicio que dice el servicio, uno mismo por el `sub` y los 403 `USR-SVC-403` y `USR-SELF-403`; el almacén: los catálogos con su búsqueda, su estado, el `Pageable` y el orden siempre con el id para desempatar, el alta sin `active` y la modificación con él, el proyecto sincronizado, las cifras, bajo mínimo y el libro de un material, el libro entero con sus filtros, las cuatro operaciones con lo vacío fuera y la fecha en UTC, la vida de una reserva, el origen de una reserva y de un movimiento (el filtro `originCode` y a dónde lleva), el conjunto con su lista y su disponibilidad, el historial con su 404, lo desconocido y el JSON de error de `mto-stock`; el mantenimiento: las listas con su orden y el id para desempatar, lo desconocido, su JSON de error, el merge-patch con lo cambiado, lo vaciado y la versión (los conjuntos sin orden, lo que admite cada estado y el proyecto de almacén sin `stock-read`), los activos, los catálogos y los equipos enteros, el ciclo de una orden con el cuerpo de cada transición, las tareas (y generarlas: la petición de siempre o una selección por fila, y la previsualización), los turnos (también de varias vías a la vez), trabajar una tarea, las inspecciones y los defectos con lo que generan, las líneas de material con su petición en duda y el almacén caído o diciendo que no, los informes en JSON y como fichero, y el historial con su 404; las notificaciones: la bandeja con sus filtros y su orden, que desempata por la fecha, el contador acotado, las marcas como `POST` sin cuerpo y el `NTF-404`, el registro con todos sus filtros, sin los accesos (que se rechazan antes de llamar) y con `includeSuperseded` solo cuando es verdadero, el detalle con su `payload`, los accesos con la IP comprobada antes de llamar, lo desconocido, el `REQ-400` de un `sort` y a dónde lleva un enlace, y la administración: las reglas y las fuentes como las da el servicio, las entregas con sus filtros, su desempate y su reintento, las colas de mensajes muertos contadas, miradas y reprocesadas con sus errores tipados, el correo de prueba y el aviso general con sus cuerpos y sus rechazos, y la regla de una audiencia; la dotación de un turno, sus aparcamientos al cerrarlo, sacar una tarea del turno, la generación con `Prefer: respond-async` y su operación, el equipo de un tipo de tarea, y las plantillas de inspección con su `lockVersion` (nunca `version`), el cuerpo de una versión nueva y su `TPL-404`; y los recursos: las personas con sus cualificaciones y ausencias, el organigrama con sus linemen, los modelos, los sitios, los vehículos con sus ubicaciones (el punto de acceso de la vía, como lista o como página), sus documentos y su taller, el tablero, los instrumentos y puestos y perfiles) |
| `src/test/securityLayer.test.js` | `src/auth`: los permisos solo de los seis clientes, un rol de realm que no abre nada, el catálogo comparado con el realm, el token solo en memoria, la renovación de un solo vuelo y la URL de vuelta |
| `src/test/viewLayer.*.test.jsx` | Las pantallas con la tabla de rutas real, un fichero por módulo: el marco (Inicio, el menú, sin permiso, el salto al backoffice, las sondas, la sesión caducada), los catálogos (los casos de `ViewLayerTest` del backoffice, el tipo de los tres que lo exigen y el historial de una entrada) y la infraestructura (las listas en el servicio, los editores con la fila leída, las ménsulas y las agujas, vaciar una referencia, el perfil de un seccionador, los puntos de acceso con sus cifras comprobadas antes de llamar, el esquema de una vía y el historial de una fila: solo con `config-audit` y `config-read`, paginado en el servicio, con la línea de cada maestro y su 404 sin aviso) y los trabajos (lanzar y seguir hasta la descarga y los errores, la simulación, el 429, el trabajo fuera de la página, la lista en el servicio, lo desconocido, los permisos, la pestaña oculta, el fallo del sondeo, los 20 MB y el 410), con el reloj falso, y los usuarios (los casos de `ViewLayerTest` del backoffice: la lista en el servicio con la exclusión entre búsqueda y atributo, el editor con solo lo cambiado, la ficha con sus pestañas perezosas y cada botón tras su permiso, perfiles y roles pintando la respuesta, la contraseña con el KC-400 de verdad, el correo con su 502, las sesiones, las credenciales, «sacar a la persona», los catálogos con sus miembros, y la fila y la ficha de una cuenta de servicio y de uno mismo, que no ofrecen lo que el servicio rechaza), y el almacén (los casos de `ViewLayerTest` del backoffice: los catálogos en el servicio, la lectura sin controles, el alta sin estado y la modificación con él, los errores por campo, el proyecto sincronizado y el editor de materiales; las cifras y el libro de un material y los bajo mínimo; el libro entero filtrado; la entrada, la salida sin stock, la transferencia y el ajuste con su permiso; las reservas con lo que admite cada una; el proyecto y el proveedor con su código y su nombre; el origen de una reserva y de un movimiento, con permiso, sin él, sin origen y de un tipo desconocido, y su filtro; los conjuntos con su lista y su disponibilidad; el historial y su 404. Y lo que el backoffice no hacía: un código repetido sin pedir recargar, los filtros con lo retirado, el error sobre la lista de materiales bajo ella y consumir dejando viejo el libro), y el mantenimiento (los casos de `ViewLayerTest` del backoffice: el menú y lo que el perfil lee de los otros módulos, los activos con su origen y quién los desactivó, los catálogos, las órdenes con lo que admite su estado, el merge-patch con el `CON-001` y el diálogo abierto, las tareas, las líneas de material con su petición en duda, los turnos con sus tareas asignadas y trabajadas (también la de un aislador desde un turno de su otra vía) y su parte con las inspecciones, las inspecciones con su turno y los defectos con lo que generan, los informes con sus descargas y el historial de cada ficha; y la dotación de un turno con sus aparcamientos, sacar una tarea del turno, la generación seguida en el servicio (también si la primera pregunta falla, y sin cerrar el diálogo a mitad) el equipo de un tipo de tarea con lo desconocido, y las plantillas de inspección: la activa de cada tipo, quién las mantiene, la versión nueva con lo que se comprueba antes de llamar y los errores del servicio en su fila, y renombrar, activar y desactivar con la lista releída), y los recursos (`viewLayer.resources`: el menú y sus permisos, el personal con su ficha, sus cualificaciones y sus ausencias, el organigrama con la regla de 2 a 6, los modelos por secciones, los vehículos con dónde están, el punto de acceso de la vía y su `TAP-404` en su campo, lo que el tipo de ubicación esconde, sus documentos y su taller, el tablero, los instrumentos y puestos y perfiles, también un fallo al actualizarlo), y las notificaciones (los casos de `ViewLayerTest` del backoffice: la campana con su número, tras su permiso, refrescada cada 30 s y con un fallo que deja el número; el menú con cada pantalla tras su permiso; la bandeja que abre con las no leídas, filtra y ordena en el servicio, marca al abrir y sigue el enlace con sus filtros, «marcar todas» y el `NTF-404`; el registro con sus filtros y los de la URL, sin los accesos, y el detalle con su `payload`; los accesos desde el enlace de una regla. Y lo que el backoffice no hacía: el detalle que pide los datos publicados, ninguna línea del registro para una notificación de un acceso, un enlace absoluto en otra pestaña y otro esquema descartado, y una IP a medio escribir sin pedir. Y la administración: el menú solo con su rol de cliente, cada pestaña pidiendo lo suyo al abrirse, las fuentes, las colas con mirar y reprocesar solo donde hay mensajes, las entregas en el servicio con el reintento y la lista releída, las reglas con su filtro local, el correo de prueba y el aviso general con su confirmación y sus rechazos) |
| `src/test/app.test.js` | Licencias libres, las rutas del backoffice y los enlaces de `mto-notification`, la configuración, nginx y el proxy de Vite sin `Origin`, las configuraciones de WebStorm |
| `e2e/*.spec.js` | Playwright contra la plataforma real (en local con `npm run e2e`; en el CI, en el job `e2e`): la entrada y el marco, un catálogo de punta a punta con entradas de usar y tirar, un paquete, una estación y una vía de usar y tirar con su esquema, vacío y con un poste dibujado en las dos aplicaciones (un perfil y su ménsula puestos por la API), un punto de acceso de usar y tirar dado de alta en pantalla en su vía y visto en la lista de las dos aplicaciones, una vía con un perfil y un punto de acceso que «Borrar» no borra (el aviso dice qué cuelga) y «Borrar la vía entera» se lleva con todo lo suyo, una exportación hasta su descarga y la simulación del catálogo de LOV, una persona de usar y tirar de su alta a su borrado (con su atributo, un perfil, un rol, la contraseña temporal, el correo en Mailpit y «sacar a la persona») y los dos catálogos de usuarios, y un almacén, un proyecto, un material y un conjunto de usar y tirar (una entrada, una reserva consumida que sale en el libro, un ajuste que deja el material bajo mínimo, la disponibilidad antes y después de modificar la lista, el historial y la retirada de todo), y un tramo de usar y tirar con una orden de principio a fin (planificada e iniciada, su tarea trabajada en un turno con posesión total que se inicia y se cierra, y completada con sus estados y su historial), el informe de avance de su vía descargado, el tramo desactivado al final y el mantenimiento en lectura, y un alta y una baja de usuario que avisan en la bandeja (la campana, cada una abierta y marcada siguiendo su enlace hasta la ficha y hasta el registro con sus filtros, el detalle con sus datos publicados, los accesos de la propia cuenta y «marcar todas») y el registro sin los accesos, y la convivencia con el backoffice (la misma pantalla allí, con su filtro y sin volver a entrar, y de vuelta), y en recursos un vehículo bivial puesto en vía por el punto de acceso de su vía, que llega a `mto-resources` por evento y su ficha nombra. `e2e/api.js` pone por la API lo que una prueba necesita y no recorre en pantalla, como la vía del recorrido de mantenimiento o el perfil del esquema: así valen en una plataforma recién levantada |

## Puertos

| Puerto | Qué |
|---|---|
| 4200 | La SPA: `npm run dev` **o** el contenedor, nunca los dos. Es el *redirect URI* del cliente en el realm |
| 8090 | El gateway, al que Vite reenvía `/api` en desarrollo |
| 8082 | Keycloak (`auth.mto.local`) |
| 8085 | El backoffice, mientras conviva |
