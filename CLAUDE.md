# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Proyecto

`mto-frontend`: frontal web del dominio `MTO` (infraestructura ferroviaria de catenaria). SPA en
**React 19 + Vite 8 + Mantine 9**, en **JavaScript** (sin TypeScript), que **convive con
`mto-backoffice`** (Vaadin): las mismas pantallas, las mismas rutas y las mismas reglas, y las dos
aplicaciones se usan indistintamente. Es un
**cliente**: sin base de datos y sin lógica de negocio. Lo que una pantalla necesita y la API no da
bien se arregla en el servicio (`mto-configuration`, `mto-users`, `mto-stock`, `mto-maintenance`,
`mto-notification`, `mto-resources` o `mto-production`), no aquí. `README.md` es la referencia funcional y operativa (probar en local,
WebStorm, desplegar).

⚠️ **Las dos aplicaciones hacen lo mismo.** `mto-backoffice` fue la especificación funcional al
portar cada fase: su `CLAUDE.md` («Reglas que no se rompen») y su código (`client/**`, `ui/**`)
dicen qué hace cada pantalla. Desde la fase 8 se mantienen a la par: un cambio de comportamiento en
una (una regla, un fallo arreglado, una llamada distinta) se lleva a la otra en el mismo cambio; los
textos no tienen que coincidir. Los servicios y `mto-gateway` son **repos hermanos
independientes**; la infraestructura local (Keycloak, el gateway, los servicios) la levanta
`mto-platform`. El cliente `mto-frontend` del realm vive en el realm base de `mto-platform`
(`keycloak/mto-realm.json` y `mto-realm-local.json`, con la misma edición en los dos), no en este
repositorio.

⚠️ Solo licencias libres (MIT, Apache-2.0, BSD…, y OFL-1.1 para las fuentes). Nada con versión de pago
(MUI X Pro, AG Grid Enterprise, Highcharts…); `src/test/app.test.js` recorre el lock y falla si aparece.

Documentación y comentarios en castellano, código en inglés, commits en castellano. Estilo: el de
`.editorconfig` (4 espacios, sin punto y coma, comillas simples, `{x}` sin espacios), que es el que
aplica WebStorm, el IDE del equipo.

## Comandos

```bash
npm install
npm run dev                           # http://localhost:4200, proxy de /api al gateway (8090)
npm test                              # todo en Node: ni Docker, ni Keycloak, ni gateway
npx vitest run src/test/clientLayer.test.js        # un fichero
npx vitest run -t "un 401 renueva el token"         # un caso
npm run lint
npm run verify                        # lint + tests + build, lo que hace el CI
npm run doctor                        # comprueba el entorno local y dice qué falta
npm run e2e                           # Playwright contra la plataforma levantada; en el CI, el job e2e
```

Entorno local: `cd ../mto-platform && docker compose --profile all up -d && ./keycloak/apply-partials.sh`
(con `127.0.0.1 auth.mto.local otel.mto.local` en el fichero hosts). `--profile all` levanta las dos
aplicaciones, el backoffice en el 8085 y esta en el 4200: para `npm run dev`, antes
`docker compose stop frontend`. Puerto **4200** fijo (`strictPort`): es el redirect URI del cliente
en el realm, y lo comparten Vite y el contenedor, nunca a la vez. Node 22 (`.nvmrc`); `jsdom` va
fijado a la 29 porque la 30 exige Node 22.22.2. Todo lo que se ejecuta en local es npm o Node
(también `scripts/doctor.mjs`): funciona igual en Windows desde WebStorm, con las configuraciones
compartidas de `.run/`.

## Arquitectura

Bajo `src/`, por capas que vigila ESLint (`no-restricted-imports` por carpeta):

- `api/` — **JavaScript puro**, ni React ni Mantine. `http.js` (`apiFetch`: la única puerta hacia la
  API, solo rutas `/api/` del mismo origen, Bearer, `X-Correlation-Id` nuevo por llamada, 401 →
  renovar y repetir una vez, un plazo por llamada, `DEFAULT_TIMEOUT_MS`, 20 s, y `FILE_TIMEOUT_MS`, dos
  minutos, para lo que mueve un fichero; el token le llega con `configureHttp`), `errors.js` (los cinco formatos
  de error y la jerarquía `ApiError`: `ValidationError` 400/422, `SessionExpiredError` y
  `TokenRejectedError` 401, `ForbiddenError`, `NotFoundError`, `ConflictError`,
  `TooManyRequestsError` 429 con el cuerpo, `UnavailableError` 502/503/504, `NetworkError`, lo que no llegó a salir, y `UnansweredError`, lo que salió y
  se quedó sin respuesta),
  `correlation.js`, `paging.js` (las tres formas de paginar, y `toPageParams` y `toOffsetParams`, de
  la página de la pantalla a la del servicio; `sortWithTieBreak`, el orden con su desempate: el id
  en `mto-stock`, `mto-maintenance` y `mto-resources`, la fecha o la secuencia en `mto-notification`), `enums.js`
  (`defineEnum`: enumerados tolerantes), `mergePatch.js` (`buildMergePatch`, con `setFields` para
  las listas que el servicio guarda como conjunto), `bodies.js` (cómo viaja un cuerpo en cualquier
  servicio: `textOrNull`, `withoutNulls`, `numberOrNull`, `decimalOrNull`, `idOrNull`), `decimals.js` (los
  decimales cifra a cifra: `parseJsonExact`, con el que `http.js` lee las respuestas, `exactDecimal` y
  `sameDecimal`), `dates.js` (también
  `localDateTimeToInstant`, una fecha y hora escritas como Instant, y `instantToLocalDateTime`, el
  camino de vuelta), `revisions.js` (el historial de una fila: `REVISION_OPERATION` tolerante y
  `listRevisions`, sin `sort`; lo comparten almacén, mantenimiento, recursos y `mto-configuration`), `download.js` (fetch + Blob),
  `services.js` (**los servicios del dominio en un solo sitio**: prefijo, cliente de Keycloak,
  roles, sonda; de aquí salen el catálogo de permisos, las audiencias esperadas y las sondas;
  `AUDIENCE_ONLY`, la audiencia de `mto-field`, que el token lleva aunque aquí no tenga pantallas),
  `probes.js` y un módulo por servicio (`configuration/`, y en cada fase `users/`, `stock/`…):
  `configuration/lovResources.js` (los 17 catálogos, y en tres el tipo que exigen: `parent`) y
  `configuration/lovs.js` (sus endpoints y cómo viaja una entrada: `newLovEntry`, `changedLovEntry`,
  `lovEntryWithEnabled`; y `lovRevisionsPath`, el historial de una entrada) y `configuration/masters.js`
  (los siete maestros: `filterMasters`, el CRUD, `trackSchematic`, `tracksMap`, el mapa cartográfico, `listBusinessEntities`,
  `masterRevisionsPath`, el historial de una fila, y cómo viaja uno: `masterBody`, `MASTER_CHILDREN`,
  `lovRef`, `CLEARED_LOV_REF`) y `configuration/jobs.js` (los trabajos en segundo plano: `JOB_TYPE`
  y `JOB_STATUS` tolerantes, `JOB_FAMILIES` y `familyOf`, `isTerminal`, `isDownloadable`,
  `hasErrorReport`, los lanzadores `importProfiles`, `importLovs`, `exportProfiles` y `republish`,
  `listJobs`, `getJob` por familia, `downloadJobFile` y `rejectedJobOf`, el trabajo de un 429;
  `downloadImportTemplate`, la plantilla de cada importación, y `exportFormats`, lo que contiene cada
  formato de exportación).
  `users/` es `mto-users`: `users/users.js` (el port de `UsersClient`, de sus DTO y de `TakeOut`: la
  búsqueda `searchUsers` con `first`/`max`, que rechaza antes de llamar lo que el servicio rechazaría;
  el alta, la modificación, `setUserEnabled`, el borrado, la contraseña, el correo de acciones, las
  sesiones normales y offline y las credenciales; cómo viaja uno, `newUserRequest` y
  `changedUserRequest`, que devuelve `null` si no cambió nada; `REQUIRED_ACTION` y las etiquetas que
  dejan tal cual lo desconocido; `takeOut`, los tres pasos en su orden; y sobre quién no se actúa:
  `isServiceAccount`, `isSelf`, `isReservedUsername` y `targetLimits`, lo que no se ofrece sobre un
  usuario), `users/roles.js` (los
  clientes, sus roles y sus miembros, los roles de una persona, añadir con `PUT {roles}` y quitar con
  un `DELETE` con el mismo cuerpo) y `users/profiles.js` (el catálogo, lo que concede un perfil, sus
  miembros, los de una persona, asignar con un `PUT` sin cuerpo y quitar).
  `stock/` es `mto-stock`: `stock/values.js` (`stockPath`, el port de `StockLabels` con
  `codeAndName` y `referenceLabel`, `summaryOf`, y cómo viaja una cantidad, `toQuantity`;
  `textOrNull` y `withoutNulls` vienen de `bodies.js`), `stock/catalogues.js` (los cinco catálogos:
  `searchCatalogue` con `search`, `active` y el `Pageable`, el alta y la modificación,
  `isSynchronizedProject`, la disponibilidad de un conjunto, y los cuerpos `catalogueEntryBody`,
  `materialBody` y `assemblyBody`: el alta sin `active` y la modificación con él),
  `stock/inventory.js` (las cifras de un material y los bajo mínimo), `stock/movements.js`
  (`MOVEMENT_TYPE` tolerante, `ADJUSTMENT_DIRECTIONS`, el libro entero y el de un material, las
  cuatro altas y sus peticiones), `stock/origins.js` (de dónde viene una reserva o un movimiento:
  `ORIGIN_TYPE` tolerante, `originCode` y `originTarget`, a dónde lleva) y `stock/reservations.js` (`RESERVATION_STATUS` tolerante,
  `isActiveReservation`, la lista, el alta, la modificación sin material, cancelar con un `DELETE`
  que devuelve la reserva, y liberar y consumir con `POST` sin cuerpo).
  `maintenance/` es `mto-maintenance`:
  - `maintenance/values.js` (`maintenancePath` y los nombres: `assetLabel`, `teamLabel`,
    `taskTypeLabel`, `materialLabel`) y `maintenance/enums.js` (los enumerados tolerantes, y los
    predicados de estado copiados de las máquinas del servicio: `canPlanOrder`, `canStartShift`,
    `isPendingDefect`…);
  - `maintenance/assets.js` (la búsqueda, el alta de un tramo, `assetPatch`, desactivar con `DELETE`
    y reactivar; quién lo desactivó, `isDisabledAtSource` e `isDisabledLocally`, y `canReactivate`) y
    `maintenance/catalogs.js` (los equipos, que solo se leen, con sus vehículos, `teamVehiclesOf`, y cuál admite trabajo nuevo, `isAssignableTeam`, los tipos de tarea y el equipo que
    exige cada uno, `taskTypeEquipmentPatch`, y las plantillas de inspección: `createInspectionTemplate` y
    `patchInspectionTemplate`, cómo viaja una versión nueva, `templateRequest`, sus parches con
    `lockVersion`, `templateRenamePatch` y `templateActivePatch`, y lo que se ofrece: `activeTemplateOf`,
    `baseTemplateOf`, `templatesAreWritable` e `isWritableTemplate`);
  - `maintenance/orders.js` (las órdenes, sus transiciones con su cuerpo, `transitionRequest`, y sus
    estados; `orderPatch`, con lo que admite su estado), `maintenance/tasks.js` (las tareas de una
    orden, generarlas, iniciarlas y completarlas, `completeRequest`, y su checklist) y
    `maintenance/materials.js` (las líneas de material y lo que admite cada una: `isEditableLine`,
    `isRemovableLine`, `syncActionOf`, `fixedPlanned`, `fixedConsumed`);
  - `maintenance/shifts.js` (los turnos, también de varias vías a la vez, iniciarlos, cerrarlos y
    cancelarlos, sus tareas y perfiles, asignar una tarea y sacarla (`unassignTaskFromShift`), y
    `tracksOf`, las vías de un activo: la suya y la conectada de uno que une dos),
    `maintenance/inspections.js` (las inspecciones, un punto de su checklist, y
    el defecto y la orden correctiva que generan), `maintenance/defects.js` (los defectos y sus
    transiciones: vincular a una orden, resolver, cerrar y descartar) y `maintenance/reports.js` (el
    parte de un turno, el avance y el mes, en JSON y como fichero);
  - `maintenance/overview.js` (el panel y el mapa de mantenimiento, `getDashboard` y `getMaintenanceMap`, y sus ficheros), con
    `CHECK_STATE`, `DEFECT_AGE` y `DEFECT_SITUATION` en `enums.js`;
  - `maintenance/operations.js` (las operaciones de fondo que deja un `Prefer: respond-async`:
    `GENERATION_PREFER`, `getOperation` por su id, `OPERATION_STATUS` tolerante, `isFinishedOperation` y
    `operationError`, su error como el de la llamada síncrona; `startTaskGeneration`, en `tasks.js`,
    devuelve `{result}` o `{operation}`).
  `notification/` es `mto-notification`: `notification/values.js` (`notificationPath`, y quién y
  sobre qué: `actorText` y `subjectText`), `notification/enums.js` (`ACTIVITY_CATEGORY`,
  `ACTIVITY_SEVERITY`, `ACTOR_KIND` y `ACCESS_OUTCOME`, tolerantes, y `activityCategories`, las del
  registro, sin los accesos), `notification/inbox.js` (la bandeja, el contador, marcar una o todas y
  `unreadCountText`, con «100+»), `notification/activity.js` (el registro, el detalle de una línea con
  su `payload` y los accesos; `searchActivity` rechaza antes de llamar la categoría `ACCESS`, y
  `searchAccess`, una IP que no es un literal, `isIpLiteral`), `notification/links.js`
  (`notificationTarget`: a dónde lleva el enlace de una notificación) y `notification/admin.js` (la
  administración, `/admin/**`: `sourcesStatus`, `loadedRules`, `searchDeliveries` con su desempate y
  `retryDelivery`, `deadLetterQueues`, `peekDeadLetters` y `reprocessDeadLetters`, `sendTestEmail` y
  `sendBroadcast`; lo copiado del servicio para no ofrecer lo que va a fallar, `canRetryDelivery` y
  `hasMessages`; y lo que se comprueba antes de llamar: `emailProblem`, `linkProblem`, `audienceProblem`,
  `audiencesProblem`, `isUuid`, y cómo viaja un aviso, `broadcastRequest`; sus enumerados tolerantes,
  en `enums.js`: `DELIVERY_STATUS`, `DELIVERY_SCOPE`, `INBOX_MESSAGE_STATUS`, `SOURCE_CURSOR_KIND`,
  `REPROCESS_OUTCOME` y `REPROCESS_STOP`; `AUDIENCE_KINDS` y `BROADCAST_CHANNELS` solo viajan en
  peticiones).
  `resources/` es `mto-resources`: `resources/values.js` (`resourcesPath`, `personLabel`, `unitLabel`, y
  cómo está una caducidad, `expiryState`, con `EXPIRY_WARNING_DAYS`, 30),
  `resources/enums.js` (las categorías con su rango, `categoriesAtLeast`, los niveles de unidad y a qué
  pueden colgar, `headCategories`, `LINEMAN_CATEGORIES` y la regla de 2 a 6, la movilidad con sus
  categorías, los tipos de ubicación que admite cada una, `recordableKinds`, y `QUALIFICATION_KIND`,
  `VEHICLE_DOCUMENT_KIND`, `INSTRUMENT_KIND`, `ACCESS_POINT_KIND`, `ABSENCE_KIND`, `REPAIR_KIND` y
  `REPAIR_STATUS`, todos tolerantes),
  `resources/people.js`, `resources/units.js` (el árbol, una unidad, sus hijas y sus linemen,
  `newUnitRequest` y `unitPatch`, con los vehículos de un equipo y cuál es el principal, `vehiclesOf`; y de un servicio anterior, su vehículo por defecto), `resources/fleet.js` (modelos
  con sus cifras por sección, `VEHICLE_TYPE_FIGURES`, y la habilitación de su conductor, sitios de
  aparcamiento, y `listTrackAccessPoints`, los puntos de acceso a la vía que guarda de
  `mto-configuration`), `resources/vehicles.js` (los vehículos, sus ubicaciones, `locationFields` y
  `locationRequest`, con `accessPointId`, y `accessPointText`, el punto de una ubicación: el de
  `trackAccessPoint`, o el texto libre de `accessPoint`; el tablero, `fleetPositions`, por vía y kp con el vehículo para desempatar, y
  `whereOf`, y sus documentos con caducidad, `offeredDocumentKinds`; también su dispositivo GPS,
  `telematicsDeviceId`), `resources/qualifications.js` (el
  catálogo de tipos de cualificación, `takesDrivingLicence`, y las de cada persona,
  `offeredQualificationTypes`), `resources/instruments.js` (los instrumentos con su calibración, y su
  historial), `resources/absences.js` (las ausencias de una persona, `absencePatch` y `absenceDays`),
  `resources/repairs.js` (el taller de un vehículo: sus reparaciones, cada transición su `POST`,
  `repairActions`, lo que admite cada estado, y `repairPatch`, lo que su estado deja cambiar) y
  `resources/reports.js` (el informe de puestos y perfiles, `positionDiscrepancies`, y sus cuatro
  secciones, `DISCREPANCY_SECTIONS`).
- `auth/` — OIDC con `oidc-client-ts` + `react-oidc-context`. `userManager.js` (token en memoria,
  PKCE, sin renovación automática), `tokenSource.js` (el token para `http.js` y su renovación con el
  refresh token, de un solo vuelo), `returnTo.js` (las rutas `/auth/callback` y `/auth/logged-out`,
  y la URL de vuelta saneada), `claims.js`, `permissions.js` (`ROLE_CATALOG`, `P`,
  `permissionsFrom`), `session.js` (`buildSession` desde el access token, con `userId`, su `sub`), `sessionContext.js`
  (`useSession`, `useAuthActions`), `SessionProvider.jsx`, `AuthGate.jsx` (nada se pinta sin persona
  dentro), `RequirePermission.jsx`, `sessionExpired.js` y `SessionExpiredModal.jsx`.
- `app/` — la composición: `AppProviders.jsx` (Mantine → configuración → OIDC → `AuthGate` → React
  Query → sesión → router), `runtimeConfig.js` (`/config.json`), `queryClient.js` (el aviso de error
  global), `theme.js` (el tema de Mantine: el verde de la marca como `primaryColor`, JetBrains Mono, las
  esquinas y las sombras, y las clases de la barra, el menú y los títulos, que pinta `src/styles/app.css`),
  **`routeTable.js`** (todas las rutas del backoffice, con su título, sus
  permisos y su entrada de menú), `pages.js` (la pantalla de cada ruta: todas tienen la suya),
  `routes.js`, `router.js`, `RouteScreen.jsx`, `navigation.js` (el menú: un grupo con una sola entrada
  visible es esa entrada, como enlace), `layout/` (`RootLayout`,
  `AppHeader` con «Abrir en el backoffice» y la campana, `MainMenu`) y `pages/` (Inicio con el
  diagnóstico y las sondas, sin permiso, no existe, error de ruta, error fatal).
- `ui/` — lo compartido, que no conoce los módulos: `brand.js` (la marca: `FONT_FAMILY`, `BRAND_GREENS` y
  `BRAND`, el nombre del verde en el tema; la usan el tema y los dibujos en SVG, que no heredan la letra),
  `errors/` (`messages.js`, la tabla de `UiErrors`;
  `notifyError.js`; `serverValidation.js`, el port de `ServerValidation`; `saveErrors.js`, lo que hace un
  editor cuando el servicio dice que no: cada error en su campo y el diálogo abierto; `ErrorNotice.jsx`;
  `uncaughtErrors.js`, el aviso de los fallos que nadie trató),
  `format.js` (también `shortId`, el `#id` de lo que no se sabe nombrar), `usePageTitle.js`, `FullPageMessage.jsx`, `ForbiddenNotice.jsx`, `notifySuccess.js`
  (el aviso verde de tres segundos), `ConfirmModal.jsx` (confirmar lo que no se deshace),
  `ServerDataTable.jsx` (la lista paginada en el servidor: orden de una columna asc → desc → sin
  orden, `Pagination` y acciones por fila, en una línea o, con `actionsPerLine`, de tantas en tantas; si la página pedida ya no existe, vuelve a la última que hay; con
  `stickyActions`, la de los maestros, la columna de acciones va fija a la derecha, como en el backoffice), `DataTable.jsx` (una lista que ya está entera en la
  pantalla, sin paginar), `RowActionButton.jsx` (una acción de fila con su nombre completo,
  «Modificar VIA 1»), `TriStateFilter.jsx` (todo, sí o no; «todo» no viaja), `LazyTabs.jsx` (el port
  de `LazyPanel`: pestañas que piden sus datos la primera vez que se abren y no al reelegirlas),
  `OffsetPager.jsx` (anteriores y siguientes para una lista sin total), `ServerSearchSelect.jsx` (un
  desplegable que busca en el servidor mientras se escribe y conserva lo elegido: el perfil de un
  seccionador y los desplegables del almacén), `RevisionsModal.jsx` (el port de `RevisionsDialog`: el
  historial de una fila; `whenMissing`, lo que dice de una revisión sin fila, que solo dan los
  historiales de `mto-configuration`), `ServerSearchMultiSelect.jsx` (varios elegidos buscando en el servidor:
  los seccionadores que abre un turno), `TreeTable.jsx` (un árbol con columnas, `role="treegrid"`: el
  organigrama, porque `Tree` de Mantine no tiene columnas), `typedDates.js` (las fechas escritas en un
  `DateInput`, y el valor de un campo de fecha y hora: `joinDateTime`, `splitDateTime` e `incompleteDateTime`)
  y `DateTimeInput.jsx` (el campo de fecha y hora: el día y la hora en dos casillas). `notifySuccess.js` trae además `notifyWarning`, el aviso amarillo
  de diez segundos (lo que se hizo a medias, como unas tareas asignadas y otras rechazadas). `urlParams.js` (lo que una
  pantalla lleva en la URL: `idOf`, `listOf`, `dayOf`, `paramsOf` y `pathWith`) y `dashboard/`, **lo que comparten los dos
  paneles**, el de mantenimiento y el de producción: `charts.jsx` (las tarjetas, las cifras, el anillo, las barras, las
  columnas y la curva), sus cuentas puras, `chartMath.js`; `period.js` (los periodos, `PERIODS`, y los de una obra,
  `WORKS_PERIODS`, que empiezan por «Toda la obra»), `selection.js` (lo que se mira, en la URL y en la llamada),
  `controls.jsx` (`PeriodPicker` y `Downloads`) y `dashboard.css`, que el backoffice copia tal cual. Cada fase añade aquí lo
  que comparte.
- `features/<módulo>/` — las pantallas de cada fase (`catalogues`, `infrastructure`, `jobs`, `users`,
  `stock`, `maintenance`, `notifications`, `resources`). No llaman a `fetch`: usan `api/`. `catalogues/`
  es el port de `ui/lov`:
  - `CataloguePage`, con `key` por recurso para que cambiar de catálogo empiece de cero;
  - `CatalogueTable`, `CatalogueEditorModal` (`@mantine/form`) y `CatalogueBulkCreateModal`;
  - `bulkLines.js` (el parser del alta múltiple), `catalogueRows.js` (filtrar, ordenar y contar, y
    `describeRevision`, cómo quedó una entrada en una revisión de su historial) y
    `useCatalogue.js` (la clave `['configuration', 'lovs', recurso]` y las escrituras que releen).

  `infrastructure/` es el port de `ui/master`:
  - `MasterPage` (el port de `MasterView`): la lista de un maestro con su búsqueda, sus filtros, sus
    columnas, «Modificado» y la columna de acciones siempre presente, con el historial de cada fila
    (`masterHistory.js`, el port de `MasterHistory`: la línea de cada maestro en una revisión); una página por maestro
    (`ExecutionPackagesPage`, `StationsPage`, `TracksPage`, `ProfilesPage`, `DisconnectorsPage`,
    `SectionInsulatorsPage`, `TrackAccessPointsPage`) pone columnas, filtros y editor;
  - `MasterEditorModal` (el marco de cada editor) y un editor por maestro sobre `@mantine/form`, con
    las propiedades llamadas como los campos del servicio;
  - `ChildrenTable` (los hijos que el editor gestiona), `CantileverModal`, `SwitchModal` y
    `ProfilePicker` (un perfil buscado en el servidor);
  - `TrackSchematicModal` (a pantalla completa en un móvil, con su escala), `SchematicSvg` y `schematicLayout.js` (las
    cuentas puras del dibujo en planta: a qué lado va cada poste y dónde va cada rótulo para que ningún texto pise a otro);
  - `ProfileSheetModal` (la ficha de un perfil, con sus flechas a los vecinos de su vía), `ProfileDrawing` y
    `profileDrawing.js` (las cuentas puras de su sección a escala y de sus cotas) y `profileSheet.js` (lo que dice la
    ficha fuera del dibujo);
  - `geoMap/`, el mapa cartográfico de la catenaria (`infraestructura/mapa`): `geoMapModel.js` (las cuentas puras: de
    la respuesta del servicio y del avance al modelo de dibujo, plano y sin importar nada), `geoMapLeaflet.js` (el
    núcleo del dibujo sobre Leaflet, sin React ni Mantine: `createGeoMap(contenedor, opciones)`), `geoMapMaintenance.js` (el
    mantenimiento sobre ese mapa) y `geoMap.css`, los
    cuatro copiables tal cual a un proyecto sin React (el backoffice los copia); y encima, `GeoMap.jsx` (monta el núcleo
    en una `ref`), `GeoMapPage.jsx` (los controles, la lista de vías y las consultas) y `useGeoMap.js` (la clave
    `['configuration', 'tracks', 'map', selección]` y el avance de cada vía, de cuatro en cuatro);
  - `masterResources.js`, `references.js` (nombres de las referencias y `#id`), `formValues.js` (de
    DTO a formulario y vuelta, `optionalDecimal`, una cifra con su columna, y `COORDINATES_VALIDATION`, la latitud y
    la longitud de un perfil y de un punto de acceso), `useMasters.js` (listas,
    escrituras y referencias), `useCatalogues.js` (varios catálogos para los desplegables, con la caché
    de `catalogues/`) y los enumerados de cada maestro, que vuelven como se leyeron
    (`installationTypes.js`, `disconnectorStates.js`, `accessPointKinds.js`);
  - `PlaceScope.jsx` (de qué se mira un panel: todo, un paquete o una vía) y `placeNames.js` (cómo se nombran un paquete y
    una vía, y `namedPlace`, los nombres que le falten a la respuesta de un servicio), que usan los dos paneles;
  - `useConfigurationNames.js` y `ReferencePickers.jsx` (`ReferenceSelect`, `ReferencesMultiSelect`):
    los nombres y los desplegables de las vías, estaciones y paquetes de `mto-configuration`, que
    mantenimiento y recursos solo guardan como id.

  `jobs/` es el port de `ui/jobs`:
  - `JobsPage` (el port de `JobsView`): los lanzadores que permite la sesión y el historial;
  - `LauncherCard` (el marco, una región con nombre) y `ExportCard` (con `ExportFormatPopover`, lo que
    contiene el formato elegido), `ImportCard` (las dos importaciones, con su plantilla, `FileInput` y
    el tope de 20 MB) y `RepublishCard`;
  - `JobHistory` (la lista del servicio con sus filtros, «Descargar» y «Errores») y `JobErrorsModal`;
  - `sessionJobs.js` (el port de `JobLog`: los trabajos de la pestaña con su etiqueta y su último
    estado, en memoria, leídos con `useSyncExternalStore`), `useJobs.js` (`useJobList`, la vuelta de
    seguimiento con su sondeo y el aviso al terminar, `useLaunchJob`, el 202 y el 429, y
    `useExportFormats`) y `jobTexts.js` (etiquetas, progreso y recuentos, y las etiquetas de un formato).

  `users/` es el port de `ui/users`:
  - `UsersPage` (el port de `UsersView`): la lista paginada en el servidor, con la búsqueda, el
    atributo y el estado, y sus acciones por fila; `UserEditorModal`, el alta y la modificación;
  - `UserDetailPage` (el port de `UserDetailView`, con `key` por id): la cabecera, los botones por
    permiso, `ResetPasswordModal`, `ActionsEmailModal` y las cuatro pestañas en `LazyTabs`
    (`UserProfilesPanel`, `UserRolesPanel`, `UserSessionsPanel` y `UserCredentialsPanel`);
  - `UserProfilesPage` y `ClientRolesPage`, los dos catálogos de solo lectura con su filtro local, y
    `MembersSection`, los miembros de un perfil o de un rol con `OffsetPager`;
  - `useUsers.js` (las claves `['users', …]`, las consultas, las escrituras y `listFilter`, lo que
    pide la lista), `userForms.js` (lo que exigen los formularios y los valores de partida),
    `userAttributes.js` (el port de `UserAttributes`: `clave=valor` por línea) y `userTexts.js`
    (textos, recuentos, la ruta de una ficha y las filas de los roles).

  `stock/` es el port de `ui/stock`:
  - `StockCataloguePage` (el port de `StockCatalogueView`): la lista de un catálogo con su búsqueda,
    su estado y su orden, y sus acciones por fila (modificar, las del catálogo y el historial); una
    página por catálogo (`MaterialsPage`, `WarehousesPage`, `SuppliersPage`, `ProjectsPage`,
    `AssembliesPage`) pone columnas y editor;
  - `CatalogueEditorFrame` (el marco de cada editor), `CatalogueEntryModal` (almacenes, proveedores y
    proyectos), `MaterialEditorModal` y `AssemblyEditorModal` con `BomEditor`, la lista de materiales;
    `AssemblyAvailabilityModal`, la disponibilidad por almacén;
  - `StockPage` (Existencias: las cifras y el libro de un material y los bajo mínimo),
    `MovementsPage` (el libro entero con sus filtros) y `ReservationsPage` con `ReservationModal`;
  - `MovementModal` (las cuatro operaciones, y la salida con reserva), `StockOperations` (sus botones
    por permiso), `MovementsTable` (las columnas del libro), `OriginCell` (el origen de una reserva o de un
    movimiento: enlace a su orden o a su parte, o su código) y `StockPicker` (una referencia del almacén
    sobre `ServerSearchSelect`);
  - `useStock.js` (las claves `['stock', …]`, las consultas y las escrituras con lo que releen),
    `stockForms.js` (lo que exigen los formularios) y `stockTexts.js` (nombres, recuentos, las líneas
    del historial y los avisos).

  `maintenance/` es el port de `ui/maintenance`:
  - `OrdersPage` (la entrada «Órdenes» y el nodo del grupo) y `OrderDetailPage` (la ficha, con `key`
    por id): los botones que admite su estado (`OrderTransitionModal`, un `kind` por transición, y
    `ReasonModal` para cancelar), `OrderEditorModal` y las pestañas en `LazyTabs`: `OrderTasksPanel`
    (con `TaskEditorModal` y `GenerateTasksModal`), `OrderMaterialsPanel` (con `MaterialUsageModal`),
    `OrderDefectsPanel`, `OrderInspectionsPanel` y los estados en `StatusHistoryTable`;
  - `AssetsPage`, con `AssetFilters`, `assetSelection.js` (lo que se busca y viaja en la URL), `AssetEditorModal` y
    `AssetOrdersModal`;
  - `ShiftsPage` y `ShiftDetailPage`, con `ShiftEditorModal`, `ShiftTransitionModal`,
    `AssignTasksModal`, `ShiftTasksPanel`, `ShiftProfilesPanel` y `ShiftReportPanel` (el parte);
    `CompleteTaskModal` (completar una tarea con sus defectos en línea y el material gastado) y
    `CheckItemsModal` (el checklist de una tarea o de una inspección);
  - `InspectionsPage` e `InspectionDetailPage` (`InspectionEditorModal` e `InspectionOutcomeModals`:
    el defecto y la orden correctiva que genera), y `DefectsPage` y `DefectDetailPage`
    (`DefectEditorModal` y `DefectTransitionModals`);
  - `ReportsPage` (el avance y el mes, con sus descargas) y los catálogos: `TeamsPage` (de solo
    lectura), `TaskTypesPage` (con `TaskEquipmentModal`, el equipo que exige un tipo) e
    `InspectionTemplatesPage` (con `InspectionTemplateVersionModal`, la versión nueva con su lista de
    puntos, e `InspectionTemplateRenameModal`);
  - `overview/`, el panel y el mapa (el port de `ui/maintenance/overview`): `MaintenanceDashboardPage`, sobre `ui/dashboard/`;
    `MaintenanceMapPage` con `MapFilters`, `TrackRibbons` (la cinta de cada
    vía), `TrackStretch` (el trozo dibujado con el `SchematicSvg` de Infraestructura) y `AssetDetails`, y `MaintenanceGeoMap`
    (el cartográfico, con el núcleo de `geoMap/`); las cuentas del mapa, `trackStretch.js`; lo que el mapa lleva en la URL,
    `overviewSelection.js`; los nombres que le falten a la respuesta, `overviewNames.js`; los colores,
    `overviewColors.js`, y `overview.css`, la hoja del mapa, que el backoffice copia tal cual;
  - `MaintenancePickers.jsx` (los activos buscados en el servidor, los equipos, los tipos de tarea y la persona
    de una orden, `AssignedUserField`),
    `useMaintenance.js` (las claves `['maintenance', …]`,
    las consultas y las escrituras con lo que releen), `useMaintenanceNames.js` (el port de
    `MaintenanceNames`: los almacenes y proyectos de `mto-stock`; los de `mto-configuration` salen de
    `infrastructure/useConfigurationNames.js`), `maintenanceForms.js` (lo que exigen los formularios), `maintenanceErrors.js`
    (`saveErrors`: el error del servicio en su campo, con el diálogo abierto), `maintenanceRoutes.js`
    y `maintenanceTexts.js` (kp, avance, el estado de un activo, recuentos y las líneas del
    historial).

  `notifications/` es el port de `ui/notification`:
  - `InboxBell` (la campana de la barra, que `AppHeader` pone solo con `notification-inbox`) y
    `NotificationsPage` (la bandeja: abre con las no leídas, marca al abrir y sigue el enlace con
    `useFollowLink`);
  - `ActivityPage` (el registro, que toma de la URL sus filtros de partida y lleva `key` por la URL) y
    `AccessPage` (los accesos, con la IP comprobada antes de pedir);
  - `EventDetailModal.jsx`: `ActivityEventModal`, que pide la línea con su `payload`, y
    `AccessEventModal`, con la fila, porque la lista de accesos sí lo trae;
  - `NotificationAdminPage` (el port de `NotificationAdminView`, `notificaciones/administracion`), con
    sus cinco pestañas en `LazyTabs`: `AdminSourcesPanel`, `AdminDeadLettersPanel` (con
    `DeadLetterPeekModal` y `DeadLetterReprocessModal`), `AdminDeliveriesPanel`, `AdminRulesPanel` y
    `AdminBroadcastsPanel` (con `TestEmailModal` y `BroadcastModal`); `adminTexts.js`, lo que dice cada
    una (el resumen de las fuentes, el de una pasada de reproceso, el freno de una regla, la
    confirmación de un aviso);
  - `useNotifications.js` (las claves `['notifications', …]`, el contador cada 30 s sin aviso de
    error, y marcar, que relee la bandeja y el contador sin esperarlos; y las de la administración,
    `['notifications', 'admin', …]`, con lo que relee cada escritura), `notificationRoutes.js` y
    `notificationTexts.js` (recuentos, el nombre de la campana, los campos de una línea y su
    `payload` clave a clave).

  `production/` (api) es `mto-production`: `production/values.js` (`productionPath`, `teamLabel`, `formatKp`),
  `production/dashboard.js` (el panel de la obra, y su fichero), `production/enums.js` (`REPORT_STATUS`, `WORK_SHIFT`, `WORK_SCOPE`, `ELEMENT_TYPE`, `WORK_UNIT`,
  `WORK_APPLICABILITY`, `PERSON_ROLE`, `CELL_STATE`, `PROGRESS_STATUS` y `ACTIVITY_SITUATION`, tolerantes, y `isDraft`, `isSubmitted` e
  `isMeasuredOnWireRuns`), `production/progress.js` (el resumen, las vías, la tira de una vía, su mapa, `trackMap`, y los
  rendimientos), `production/markings.js` (el avance puesto a mano: cómo está en unas vías, marcar, desmarcar, lo marcado y
  deshacerlo; `markingRequest`), `production/reports.js` (los partes: la lista con su desempate, el alta, `reportPatch`, sus
  personas enteras, sus vehículos enteros, `replaceVehicles`, sus líneas, `elementEntriesRequest` y `wireRunEntryRequest`, su material, `materialRequest`, y
  enviar, aprobar y rechazar),
  `production/wireRuns.js` (los cantones y su propuesta desde los anclajes) y `production/catalogue.js` (las
  actividades por su código, los objetivos por paquete y actividad, y los equipos, los elementos y la flota, `listFleet`, de lectura).

  `resources/` es el port de `ui/resources`:
  - `PeoplePage` (con `?unitId=`), `PersonEditorModal` y `PersonUser` (el usuario de una persona, en su lista y en su ficha); `PersonDetailPage` (la ficha, con `key` por id)
    con `PersonQualificationsPanel` y `QualificationModal`, y `PersonAbsencesPanel` y `AbsenceModal`;
  - `QualificationTypesPage` y `QualificationTypeEditorModal` (el catálogo de tipos de cualificación), e
    `InstrumentsPage` e `InstrumentEditorModal`; `ExpiryBadge`, cómo está una caducidad en una celda;
  - `OrganizationPage` (el árbol en `TreeTable`) y `UnitDetailPage` (la ficha, con `key` por id), con
    `UnitEditorModal`, `ChildUnitsPanel`, `TeamMembersPanel`, `TeamMembersModal` y `MemberModals`;
  - `VehicleTypesPage` y `VehicleTypeEditorModal` (por secciones según la movilidad),
    `ParkingSitesPage` y `ParkingSiteEditorModal`;
  - `VehiclesPage`, `VehicleEditorModal`, `VehicleDetailPage` con `VehicleLocationsPanel`, `LocationModal`,
    `VehicleDocumentsPanel` y `VehicleDocumentModal`, y `VehicleRepairsPanel` y `RepairModal` (el taller), y
    `FleetBoardPage`, el tablero;
  - `PositionDiscrepanciesPage`, puestos y perfiles (`recursos/discrepancias`);
  - `ResourcesPickers.jsx` (`PersonSelect`, `PeopleMultiSelect`, `VehiclesMultiSelect` e
    `InstrumentsMultiSelect`, que usan también los turnos de mantenimiento), `useResources.js` (las claves
    `['resources', …]`), `resourcesForms.js`, `resourcesTexts.js` (también `expiryText`) y
    `resourcesRoutes.js`.

  `production/` es el port de `ui/production`:
  - `ProgressPage` (el panel: el total ponderado, una barra por actividad con lo previsto, y las vías),
    `ProductionMapPage` con `ProductionMap` y `productionMap.js` (el mapa de una vía: SVG de React con sus cuentas
    puras), `TrackProgressPage` con `ProgressStrip` y `progressStrip.js` (la tira de una vía: SVG de React con sus
    cuentas puras) y `PerformancePage` (rendimientos por equipo);
  - `MarkProgressPage` (marcar avance a mano, `produccion/marcar`) con `MarkByActivity`, `MarkOneByOne` y
    `MarkingHistory`, y `marking.js`, sus cuentas puras;
  - `ReportsPage` y `ReportEditorModal`, y `ReportDetailPage` (la ficha, con `key` por id) con
    `ReportModals.jsx`: `AddEntriesModal`, `AddMaterialModal`, `PeopleModal`, `VehiclesModal` y `RejectModal`;
  - `WireRunsPage` (con su editor y la propuesta desde los anclajes), `TargetsPage` (la planificación) y
    `ActivitiesPage` (el catálogo);
  - `dashboard/`, el panel de la obra: `ProductionDashboardPage` con `DashboardTiles` y `DashboardCards`, lo que saca de la
    respuesta sin calcular nada, `dashboardData.js`, y sus colores, `dashboardColors.js`;
  - `PackageFilter`, `ProgressBar`, `useProduction.js` (las claves `['production', …]`), `productionForms.js`,
    `productionTexts.js` y `productionRoutes.js`.

  Entre módulos: mantenimiento usa lo de recursos (sus desplegables, sus consultas, sus textos y sus
  rutas: un turno lleva su dotación) y recursos no usa nada de mantenimiento. Lo que comparten los dos
  vive fuera de ambos: los nombres y desplegables de `mto-configuration` en `infrastructure/`, el
  `#id` en `ui/format.js`, y la ruta de un turno, que recursos enlaza desde una ubicación, en
  `features/links.js` (`maintenanceRoutes.js` la reexporta), como la del avance de una vía, que Infraestructura
  enlaza desde su lista de vías (`productionRoutes.js` la reexporta), y la de una orden de mantenimiento y la de
  un parte de producción, que almacén enlaza desde el origen de una reserva o de un movimiento (`orderPath`,
  `productionReportPath`; cada módulo reexporta la suya). Producción usa los nombres de
  `infrastructure/`, el `StockPicker` de almacén y `useStockNames` de mantenimiento (el material de un parte). El mapa
  cartográfico de Infraestructura usa de producción los colores y los nombres de sus estados (`productionMap.js`), su
  clave de consulta y `trackMap`. Las pantallas no importan `app/`: la configuración del entorno le llega a cada una
  en su prop `config`, que pone `RouteScreen`.
- `main.jsx` — el arranque: `/config.json`, el `UserManager`, `configureHttp` y el render.

Fuera de `src/`: `docker/` (las plantillas de nginx y el script que comprueba las variables al
arrancar), `Dockerfile`, `compose.yaml` (solo la aplicación, en la red de `mto-platform`),
`scripts/doctor.mjs`, `e2e/` (Playwright), `.run/` (WebStorm) y `.github/workflows/ci.yml`.

### Reglas que no se rompen

- **El token vive solo en memoria y solo sale hacia `/api` del mismo origen y hacia Keycloak.**
  `InMemoryWebStorage` como `userStore`; en `sessionStorage` solo el state y el `code_verifier` de
  PKCE. ESLint prohíbe `localStorage` y `sessionStorage` fuera de `auth/userManager.js`. Recargar la
  página es volver a entrar por el SSO (un rebote breve); cada pestaña tiene su token.
- **Se renueva solo con el refresh token, bajo demanda.** `automaticSilentRenew` está apagado:
  `tokenSource` renueva cuando a un token le quedan menos de 10 s o cuando un servicio responde 401,
  una vez, y en un solo vuelo. Sin refresh token no se intenta nada, porque `oidc-client-ts` probaría
  con un iframe (`silent_redirect_uri` toma por defecto `redirect_uri`) y entre `localhost:4200` y
  `auth.mto.local` las cookies de terceros están bloqueadas. Así, además, la inactividad de la
  sesión SSO de Keycloak cuenta de verdad.
- **Keycloak que no contesta al renovar no es una sesión caducada**, como en el backoffice. Solo lo es
  que Keycloak diga que el refresh token ya no vale (un `ErrorResponse` de `oidc-client-ts` con
  `invalid_grant`, y solo ese): `tokenSource` devuelve `null` y sale el aviso de sesión caducada. Si no
  contesta o contesta otra cosa (la red, su plazo, un 5xx con el error que sea, `invalid_client`), el fallo sale de `tokenSource`,
  `http.js` lo tipa como `NetworkError` («No se ha podido contactar con el servidor…») y la siguiente
  llamada lo vuelve a intentar con el mismo refresh token: mandar a la persona a un login que tampoco
  contesta le haría perder lo que tuviera escrito.
- **`/api` va por el mismo origen y el proxy quita `Origin`** (Vite en desarrollo, nginx en la
  imagen). Nunca se llama a la URL del gateway. El gateway es la única autoridad CORS (a los
  servicios no les reenvía `Origin`), y sin `Origin` tampoco él ve una petición CORS: la SPA no
  depende de su lista de orígenes y una misma imagen vale para cualquier dominio. Es seguro porque
  la API se autentica con Bearer y no con cookies (nginx quita también las cookies).
- **Los permisos son roles de cliente de los siete clientes de API**, leídos del **access token**
  (`resource_access`), y solo los del catálogo de cada cliente. Un rol de realm nunca concede nada,
  aunque se llame como un permiso; los nombres no se repiten entre clientes. `securityLayer.test.js`
  compara `ROLE_CATALOG` con los roles de cliente del realm (`fixtures/realm-client-roles.json`).
- **Un grupo del menú con una sola entrada visible se pinta como enlace, no como desplegable**
  (`buildMenu`), con el título de su pantalla: quien solo lee su bandeja ve «Notificaciones», y quien
  solo lee el registro, «Registro de actividad», como en el backoffice, donde el nodo del grupo es la
  propia pantalla. Con dos o más entradas visibles el grupo sigue siendo un grupo.
- **El menú y `RequirePermission` no son la seguridad.** Esconden lo que la persona no puede abrir;
  manda el 403 de cada servicio, que se notifica. Los botones siguen los permisos del servicio con
  `session.hasAll(...)`.
- **Las rutas son exactamente las del backoffice**, porque `mto-notification` enlaza a ellas
  (`/mantenimiento/ordenes/{id}`, `/actividad?category=…`) y el correo las hace absolutas. Todas
  están en `routeTable.js` desde la fase 0; `app.test.js` las compara con las del backoffice y con
  los enlaces de `notification-rules.yml` (`fixtures/`). Las literales ganan a las de parámetro
  (`usuarios/perfiles` a `usuarios/:userId`). Cada ruta tiene su pantalla (`viewLayer.shell` lo
  vigila).
- **«Abrir en el backoffice» lleva a la misma pantalla allí** (`AppHeader`): la ruta en la que se
  está, con su query, sobre `backofficeUrl` de `/config.json` (`MTO_BACKOFFICE_URL`), en otra pestaña
  con `noopener`. Sin `backofficeUrl` la barra no lo ofrece. El backoffice tiene el mismo enlace
  hacia aquí («Abrir en mto-frontend»), y las dos entran por el SSO de Keycloak.
- **La URL pedida sobrevive a la entrada.** Viaja en el `state` de OIDC y `restoreReturnTo` la
  restaura saneada (`safeReturnTo`: solo rutas de esta aplicación). El router se crea después, así
  que nunca ve `?code=…&state=…`.
- **Cada llamada lleva un `X-Correlation-Id` nuevo** (UUID). Es la «Referencia» de los avisos de
  error: `traceId` si lo trae el cuerpo, si no su `correlationId`, si no la cabecera de la
  respuesta, si no el id que se mandó.
- **Los errores se tipan en `api/errors.js`**, no en las pantallas, y se dicen en
  `ui/errors/messages.js` con la tabla de `UiErrors` del backoffice (`CON-001` pide recargar y
  `BUS-002` —que, con `dependents`, es un maestro del que cuelga algo y se dice con el detalle del
  servicio—, `USR-409` y el código repetido de un catálogo del almacén, `MAT-409`, `WH-409`,
  `SUP-409`, `PRJ-409` o `ASM-409`, o de recursos, `QTY-409` o `INT-409`, no; tampoco `QUA-001` ni
  `VDO-409`, lo que una persona o un vehículo ya tienen; los 409 de estado de mantenimiento no piden recargar; un 422
  sin errores por campo es una regla de negocio; `NTF-404` y `ACT-404` dicen que esa notificación o
  esa línea ya no existen, y `TAP-404`, que ese punto de acceso ya no está o aún no ha llegado a
  Recursos; `ABS-001` y `REP-001` tampoco piden recargar; el 403 `SCP-403` de mantenimiento no es «sin
  permiso»: es «fuera de tu ámbito», con el detalle del servicio, que dice el EP; y el 503 `KCK-503`,
  Keycloak que Recursos no puede leer ahora; y los 403 `USR-SVC-403` y `USR-SELF-403` de `mto-users`
  tampoco son «sin permiso»: una cuenta de servicio no se modifica desde aquí, y nadie cambia sus
  propios permisos ni se saca a sí mismo). **Un 504 no es un 503**: el 503 del gateway es transitorio
  (la petición no llegó a salir: «El servicio no está disponible ahora mismo. Inténtalo en N s.»), y su
  504 (el mismo cuerpo, con `service` y `correlationId`, sin `Retry-After`) es que salió y el servicio no
  contestó en sus 15 s, así que pudo hacerla: se dice «El servicio no ha contestado a tiempo. No se sabe
  si la operación se hizo: compruébalo antes de repetirla.» (`OUTCOME_UNKNOWN`), con su referencia y sin
  invitar a reintentar, como en el backoffice. Un cuerpo HTML nunca se enseña. Un fallo se avisa en un solo sitio, el
  `onError` de `queryClient.js`; quien lo trata él mismo lo dice con `meta: {notifyError: false}`
  (los formularios, que llevan los errores a sus campos con `applyServerErrors` y dejan el diálogo
  abierto; la campana, cuyo fallo no avisa).
- **Ningún fallo deja la pantalla callada.** Lo que nadie trata (un error al preparar una petición en un
  formulario, una promesa sin `catch`) llega al navegador como un fallo sin tratar, y antes solo salía en la
  consola: para la persona, «no me deja». `ui/errors/uncaughtErrors.js`, instalado en `main.jsx`, lo avisa en
  rojo como los de la API: uno de la API, con su texto y su referencia; cualquier otro, «Error inesperado»
  con lo que dice (`unexpectedMessage`). No repite lo ya avisado (`notifyApiError` lo apunta,
  `wasNotified`), ni una cancelación, ni lo que no es un `Error`. El diálogo se queda como estaba. Es el
  `UnexpectedErrorHandler` del backoffice, el manejador de errores de cada sesión de Vaadin.
- **Ninguna llamada espera sin plazo, y un plazo vencido no es la red caída: la petición salió y no se
  sabe si se hizo.** `apiFetch` da a
  cada intento 20 s (`DEFAULT_TIMEOUT_MS`, el `read-timeout` del backoffice hacia el gateway: por encima
  de los 15 s del gateway hacia los servicios, para que su 503 o su 504 lleguen antes), de mandarlo a
  acabar de leer el cuerpo. Una descarga (`download.js`) y la subida de una importación
  llevan `FILE_TIMEOUT_MS` (dos minutos): lo que tarda es el fichero. `timeoutMs: null` es sin plazo, y
  nadie lo usa. Sin respuesta hay dos casos, como en el backoffice, y no se dicen igual:
  - **No llegó a salir**, `NetworkError` (el `UnreachableApiException` de allí): `fetch` falla antes del
    plazo y sin respuesta (sin red, nombre sin resolver, conexión rechazada), o Keycloak no contesta al
    renovar el token. «No se ha podido contactar con el servidor. Comprueba la conexión y vuelve a
    intentarlo.», y las consultas lo reintentan una vez.
  - **Salió y no hubo respuesta**, `UnansweredError` (el `UnansweredApiException` de allí): vence el plazo
    (el de 20 s o el de ficheros, también leyendo el cuerpo) o la respuesta se corta con el cuerpo a
    medias. El servicio pudo hacerla: se dice como el 504 del gateway (`OUTCOME_UNKNOWN`), con la
    referencia que se mandó y sin invitar a reintentar. Un navegador no distingue un plazo de conexión
    del de lectura: lo que agota el plazo cae de este lado.
  - **Una consulta cuyo plazo venció no se reintenta sola** (`queryClient.js` solo reintenta
    `NetworkError`): repetir una lectura sería seguro, pero quien no contestó en 20 s rara vez contesta a
    la segunda, y el aviso llegaría a los 40 s. Las mutaciones no se reintentan nunca.

  La señal de quien llama se respeta y es otra cosa: una cancelación (React Query) sale
  como su `AbortError`, que no es un `ApiError` y no se avisa. La renovación del token tiene el plazo de
  `oidc-client-ts`, aparte; tras un 401 el segundo intento estrena plazo.
- **Si el gateway entero no contesta, el proxy dice si la petición llegó a salir, como el gateway con
  sus servicios** (`docker/nginx/default.conf.template`, `@gateway_failed`; `gatewayFailed` en
  `vite.config.js`). Solo los fallos propios del proxy: lo que conteste el gateway pasa tal cual. nginx no
  decide por su código (su 504 es también el plazo de conexión, y su 502, un gateway que cierra a mitad)
  sino por `$upstream_bytes_sent`: sin un byte mandado (conexión rechazada o sin ruta, nombre sin
  resolver, plazo de conexión) es el 503 con `Retry-After: 5`, que invita a reintentar; con algo mandado
  y sin respuesta (el `proxy_read_timeout`, el gateway que cierra o corta) es un 504 sin `Retry-After`,
  con el cuerpo del gateway (`service`), que la SPA dice con `OUTCOME_UNKNOWN`. Lo ambiguo (una subida
  cortada a medias) cae del lado del 504. La referencia es el id que mandó la SPA. El `map` lleva el
  vacío aparte: no prueba sus expresiones regulares con un valor vacío.
- **Una sesión caducada no deja un diálogo muerto ni redirige sola**: sale `SessionExpiredModal`
  con «Volver a entrar» (que conserva la URL) y «Cerrar» (para copiar lo que haya sin guardar).
- **Ningún dato se convierte en HTML.** ESLint prohíbe `dangerouslySetInnerHTML`, `innerHTML`,
  `insertAdjacentHTML` y `document.write`. El esquema de vía es SVG de React y el `payload` de la
  actividad, texto. Un enlace que llega de un servicio: si es interno empieza por una sola `/`; si es
  `http(s)` se abre en otra pestaña con `noopener`; cualquier otro esquema se descarta.
- **El estilo es uno en las dos aplicaciones: verde y blanco, con JetBrains Mono.** La barra, verde oscuro
  con la letra blanca y su raya verde clara, va a todo lo ancho; el menú, blanco, y lo elegido, verde claro
  con su raya a la izquierda; el fondo, casi blanco, y los títulos, verde oscuro. La letra (OFL-1.1) se sirve
  desde la aplicación (`@fontsource-variable/jetbrains-mono`, importada en `main.jsx`): la CSP solo admite
  fuentes del mismo origen, y `app.test.js` vigila que ninguna hoja pida nada fuera. El verde y la letra
  viven en `ui/brand.js` y nada más: lo que no tiene color propio (confirmar algo que no se borra, una barra
  de avance) usa `BRAND`, y los estados siguen con el suyo. El backoffice lleva los mismos valores en su
  `styles.css`, y la página de login de Keycloak, en el tema `mto` de `mto-platform`
  (`keycloak/themes/mto/login/resources/css/mto.css`): un cambio aquí se lleva a los dos.
- **Una fila se abre con doble clic o con su botón; un clic no abre nada**, como en el backoffice:
  el clic sirve para seleccionar o copiar, y el botón de la fila, con su nombre completo, es lo que
  llega con el teclado. En los catálogos y los maestros, el doble clic abre el editor si se puede
  modificar. Las pestañas Defectos e Inspecciones de una orden solo llevan el botón, y los miembros de
  un perfil o de un rol, el usuario como enlace. Lo que es elegir y no abrir (los catálogos de perfiles
  y de roles, las plantillas, los bajo mínimo) sigue con su clic.
- **Los números se comprueban como en el backoffice, con la columna del servicio**: las cantidades de
  almacén y de mantenimiento, 13 enteros y 6 decimales; un kp de mantenimiento y una medida de
  checklist, con signo, 9 enteros y 3 decimales; las medidas de infraestructura, enteras o no negativas
  según su columna, y el KP de un perfil (y el propio de un seccionador sin poste), con signo y 14
  caracteres como mucho: un poste de antes del origen de la kilometración va en negativo. Valen
  también `+5`, `5.` y `.5`, que el campo numérico del backoffice admite y son el mismo número. Lo
  que no es un número no viaja: `Number('5,4')` es `NaN`, que JSON convierte en `null`, y borraría la
  medida guardada. Un
  `NumberInput` con mínimo no lo impone al salir del campo (`clampBehavior="none"`): un 0 en el
  intervalo del preventivo es un error, no un 1.
- **Una cantidad no pasa por coma flotante** (`api/decimals.js`). Es `numeric(19,6)`, 19 cifras, y un
  número de JavaScript guarda 15: `1234567890123.123456` pasado por `Number` es `1234567890123.1235`.
  - Al leer, `http.js` usa `parseJsonExact`: un número cuyo literal no cabe exacto llega como su texto,
    tal como lo escribió el servicio, y los demás como el número de siempre. Lo lee del `context.source`
    del reviver de `JSON.parse`; un navegador que no lo tiene lee como antes.
  - Al mandar, las cantidades de almacén y de las líneas y materiales de mantenimiento van con
    `decimalOrNull` (`toQuantity`): número JSON si cabe exacto y, si no, texto, que Jackson convierte en
    `BigDecimal` cifra a cifra (y que, en un merge-patch de `mto-maintenance`, es lo único que llega
    exacto: allí un número pasa por `double`). Lo que no es un decimal es un error, no un `null`.
  - En un merge-patch los números se comparan cifra a cifra (`sameDecimal`).
  - Un kp, una medida o unas coordenadas (12 cifras como mucho) caben y siguen con `numberOrNull`.
- **Los enumerados que se leen de un servicio toleran lo desconocido** (`defineEnum`): `UNKNOWN`
  («Desconocido») no se ofrece en los desplegables y no abre nada. El dato leído no se reescribe:
  un valor que nadie tocó vuelve al servicio tal cual.
- **Las fechas viajan en la query como texto ISO** (LocalDate `YYYY-MM-DD`, YearMonth `YYYY-MM`,
  Instant en UTC); `http.js` rechaza un `Date`. Un filtro por días cubre los dos extremos enteros.
- **Una fecha y hora son dos casillas, el día y la hora** (`ui/DateTimeInput.jsx`), como el selector del
  backoffice: el día se escribe (DD/MM/AAAA) o se elige en su calendario, y la hora se escribe o se elige en
  su desplegable de horas y minutos (`TimePicker`). Las ocho de la aplicación (un movimiento y una reserva del
  almacén, un defecto, un turno y su inicio, su fin y su corte de tensión, una ubicación). Vacías las dos, el
  servicio pone ahora; con una sola, el formulario lo dice en el campo («Falta la hora», «Falta el día»,
  `incompleteDateTime`) y no llama, como el «Falta el dia o la hora» del backoffice. Antes era una sola
  casilla con calendario y sin selector de hora, y el día elegido en el calendario se guardaba sin hora: el
  envío fallaba sin aviso («Fecha y hora no válidas»).
- **Los ficheros se descargan con `fetch` y un `Blob`, con el Bearer** (`api/download.js`). Nunca un
  `<a href>` a `/api` (no llevaría el token), ni el `Location` ni el `downloadUrl` de un servicio
  (son rutas internas).
- **Las formas de modificar son las del servicio**, y cada fase porta la suya: catálogos con el
  `versionNumber` leído; maestros editados sobre una copia y devueltos enteros, con las colecciones
  hijas a `null` salvo que se toquen; usuarios con un `PUT` parcial (`null` no toca, `''` vacía);
  mantenimiento con `PATCH` merge-patch y la `version` leída (`buildMergePatch`).
- **Una entrada de catálogo se modifica entera, con la versión leída.**
  - El `PUT` de `mto-configuration` sustituye la entrada, así que viaja la fila leída con lo cambiado
    encima (`changedLovEntry`): `drawingNumber`, el tipo y lo desconocido vuelven tal cual.
  - El `versionNumber` es el bloqueo optimista: si otra persona guardó antes, 409 `CON-001`, el
    diálogo sigue abierto con lo escrito y el aviso pide recargar. En un lote, una sola fila vieja
    rechaza el lote entero.
  - El alta solo lleva lo escrito. Tres catálogos exigen su tipo (`parent` en `lovResources.js`), que
    viaja como `{id}`.
  - El borrado es físico, y una entrada en uso no se borra (409 `BUS-002`): la confirmación lo dice.
  - La pantalla no compara versiones ni reimplementa reglas. El catálogo llega entero, así que
    filtrar (sin mayúsculas ni tildes) y ordenar son locales.
- **Un maestro se edita sobre la fila leída y se devuelve entero** (`masterBody`).
  - Viaja la fila de la lista (sin pedir el detalle) con lo cambiado encima: el `versionNumber` y lo
    que la pantalla no conoce vuelven tal cual, y una versión vieja es 409 `CON-001` con el diálogo
    abierto.
  - Una colección de hijos que el editor no toca viaja a `null` («de esta no digo nada»), y la que
    toca va entera, porque el hijo que falta se borra.
  - Una referencia a catálogo viaja como `{id, code}`, porque el servicio la resuelve por código. Si
    no se toca, vuelve la leída; si se vacía una opcional del perfil, viaja `{}` (`null` es «no la
    toques»).
  - Los seccionadores de un perfil (un poste admite varios: `disconnectors`, en el orden del servicio, y
    de un servicio anterior solo `disconnector`, que se lee como una lista de uno, `disconnectorsOf`) se
    enseñan pero no se cambian desde el perfil, y viajan como se leyeron: no son hijos del perfil
    (`MASTER_CHILDREN`), el servicio los ignora al escribirlo, y el vínculo es de cada seccionador y se
    cambia en su editor (su `profileId`, opcional: los de los pórticos de subestación y los de puesta a
    tierra no están en un poste). El esquema de vía dibuja los de un poste uno tras otro hacia fuera, y su
    resumen cuenta seccionadores, no postes. Uno sin poste lleva su
    propio `kp` (texto, comprobado y recortado como el del perfil) y su `trackId`; con poste el KP es
    el del perfil, así que elegirlo lo vacía y viaja a `null`, como en el backoffice. La vía no: con
    poste, `trackId` es la que maniobra cuando no es la del poste (en un haz de vías, en talleres y
    cocheras, cuelga a veces del poste de una y aísla otra, o une dos que no son la del poste), y
    vacía es la del poste; elegir un poste no la vacía, y la lista la enseña en «Vía propia». Uno
    que pone dos vías en paralelo lleva además su `connectedTrackId`, la otra, con poste o sin él;
    que no sea la suya lo dice el servicio, en ese campo. Su `stationId` es opcional (uno en plena vía, en una zona
    neutra o en una subestación no es de ninguna); que sin estación esté en un poste o con su vía
    propia lo dice el servicio, con un 400 sobre la estación.
  - Una estación tiene su código (`name`: MOM, el que nombran las vías, los seccionadores y el maestro) y
    su nombre completo (`fullName`, `V34` de `mto-configuration`: Modi'n Merkaz, opcional; vacío viaja a
    `null`). Su lista (`StationsPage`) los enseña de izquierda a derecha en «Nombre» y «Código», ordenables,
    y su búsqueda mira los dos. «Paquete», junto a «Recargar», filtra en el servicio por el id del paquete
    (`executionPackageId`): las del EP6 y ninguna más (por su nombre sería «contiene», y el EP1 traería
    las del EP11). Los desplegables de las demás pantallas siguen nombrando la estación por su código.
  - **Las vías se filtran arriba, todo en el servicio** (`TracksPage`): el texto, «Paquete»
    (`executionPackageId`), «Estación» (`stationId`; con un paquete elegido, entre las suyas, y cambiar de
    paquete la conserva si el nuevo la tiene y la vacía si no), «Estado» (`enabled`) y «Perfiles»
    (`hasProfiles`: con alguno sin borrar, o sin ninguno). Lo que no se elige no viaja. `MasterPage` le da a
    cada filtro los valores de todos y cómo cambiar varios a la vez (`render(valor, cambiar, valores,
    cambiarVarios)`), para que uno acote a otro.
  - **Los seccionadores y los aisladores de sección se eligen por paquete** (`DisconnectorsPage`,
    `SectionInsulatorsPage`): «Paquete», el primer filtro, viaja como `executionPackageId` y filtra en el servicio,
    que decide qué es del paquete (un seccionador, por su estación, la vía de su poste o su vía propia; un aislador,
    por su estación o su vía, no por la conectada). Solo salen los suyos; lo demás de cada lista sigue igual.
  - **Los perfiles se eligen por paquete y por vía, y cada uno abre su ficha** (`ProfilesPage`). Arriba,
    «Paquete» (`executionPackageId`), «Vía» (`trackId`; con un paquete elegido, entre las suyas, y cambiar de
    paquete la conserva si el nuevo la tiene y la vacía si no) y «Estado», todo en el servicio. Sin orden
    elegido la lista sale en el **orden físico** de cada vía, el del servicio (`orderInTrack`, `kp`, `id`), que
    también desempata un orden pedido. Cada fila dice lo principal: identificador, KP en km+m («17+525»,
    `formatKp`; también en el nombre de un perfil, `profileLabel`), vía, tipo de poste, los tipos de sus ménsulas,
    sus seccionamientos, el vano y el estado, y ofrece «Ficha de …» también a quien solo lee.
  - **La ficha de un perfil es la de `GET /profiles/{id}/sheet`** (`ProfileSheetModal`): el perfil con la forma
    de su detalle, su puesto en el orden físico de su vía y su anterior y su siguiente. Las flechas (y ← y → del
    teclado, `useHotkeys`) piden la ficha del vecino (`fetchQuery`) y pasan a él cuando llega: mientras tanto, y si no
    llega (un vecino que ya no existe: «Ese perfil ya no existe.»), se sigue viendo la de antes, como en el backoffice;
    en el primero no hay anterior y en el último, siguiente. Enseña su sección dibujada (`ProfileDrawing`), sus datos con sus
    catálogos, sus medidas y una fila por ménsula. Un 404 se avisa («Ese perfil ya no existe.») y lo dice la
    ventana. En un móvil ocupa la pantalla entera, el dibujo va encima de los datos y no se encoge por debajo de
    lo que se lee: se desplaza.
  - **La sección de un perfil es a escala y con las unidades del maestro** (`profileDrawing.js`, README_API.md
    §4 bis de `mto-configuration`): la vía (carriles a 1.435), el poste con su cara a `poleGaugeLocation` mm del
    eje, su base `railPoleDistance` mm por debajo del carril (un mástil, con su macizo) o, con el desnivel
    negativo, por encima (un soporte de túnel o de muro), y la ménsula a `heightCantileverSupport` mm de la base;
    cada ménsula (hasta tres, cada una con su color y su número) con su tubo, su tirante, su tubo de atirantado y
    su brazo hasta el hilo, a `cwHeight` m, con el sustentador `catenaryHeight` m más arriba y el descentramiento
    (`stagger`, **en cm**) respecto al eje: negativo hacia el poste (atirantada, el brazo sale del lado del poste)
    y positivo hacia el otro (empujada, el tubo pasa el hilo y el brazo vuelve). Las cotas van en columnas (las
    del poste a la izquierda, una por ménsula a la derecha) y en filas abajo (la distancia al poste y cada
    descentramiento), así que ningún texto pisa a otro (lo comprueba una prueba con tres ménsulas, un túnel, lo
    que falta y lo que se sale). Lo que el perfil no trae se dibuja con un valor típico, a trazos y sin cota; lo
    que se sale de lo razonable, en el tope y con su valor de verdad en la cota. El maestro no dice a qué lado
    está el poste: se dibuja a la izquierda.
  - **Qué sujeta la catenaria decide qué se dibuja** (`supportStructure`, `STRUCTURE`): lo dice el tipo de soporte
    (`supportType.code`) y, si no, el de poste (`poleType.code`, donde a veces se apunta el soporte). Un **poste**
    (`MAST`), con su macizo, es lo de siempre. Un **pendolón de pórtico** (`PORTAL`: `S1`, `S2`, `S3` y sus variantes,
    `C-272`…`C-275`, `SF-2PR`, `Beam Support`, `S-1T-B1`, `CANOPY`) es un tubo que cuelga del dintel, una celosía de
    lado a lado; un **pendolón de túnel** (`TUNNEL`: `S1T`, `S2T`, `S3T`), el mismo tubo colgado de la bóveda, una
    banda rayada (`vaultY`); un **soporte de muro** (`WALL`: `S-1T-W/H/R/L`, `S-2T-…`, o sin código y con la base por
    encima del carril), el muro con su placa. La **catenaria rígida** (`RIGID`: `OCR SUPPORT`, o todas sus ménsulas de
    tipo `OCR`) no lleva poste, ménsula ni sustentador: de la bóveda cuelgan dos varillas, el travesaño, el aislador
    y el carril conductor con el hilo en su boca (`rigidGeometry`, `RigidSupport`), y sus cotas son solo la altura de
    cada hilo y su descentramiento. Lo que no es un poste y no trae medidas se dibuja con las típicas de lo suyo
    (`TYPICAL_HANGING`, `TYPICAL_WALL`), y la leyenda de la ficha es la de su estructura (`drawingLegend`). Un código
    nuevo de soporte se añade a `structureOfCode`, aquí, en el backoffice y en `mto-mobile`.
  - **El esquema de una vía es en planta, como el layout, y no pisa ningún texto** (`schematicLayout.js`,
    `SchematicSvg`). La catenaria vista desde arriba: la vía en horizontal con sus dos carriles y el hilo de
    contacto en zigzag (lo que se aparta en cada ménsula sale de su `stagger`, en cm, `staggerOffset`: 3 cm por
    px, hasta 12, hacia el poste el negativo; la segunda ménsula de dos postes seguidos, otro hilo a trazos, como
    en un solape). Los postes van debajo de la vía (`sideOf`): el maestro no dice a qué lado está cada uno, y
    `railPoleDistance` es un desnivel, no un lado; el reparto sabe ponerlos a los dos (`schematicLayout(…,
    {sideOf})`). Cada poste, con sus ménsulas hasta el hilo y, hacia fuera, sus seccionadores (el interruptor de la leyenda, uno tras otro)
    y su bloque, con el código junto a la vía como en el layout y cada dato en su fila (`POLE_ROWS`: código, KP en
    km+m como `formatKp`, tipo, ménsulas, la altura del hilo de cada una en m, «Alt. 5.3 / 5.25 m», y su
    descentramiento en cm con signo, «Desc. +20 / -20 cm» (`heightsLabel`, `staggersLabel`), seccionamientos y estado;
    detrás, una fila por seccionador), alineada
    con la de los demás postes de su lado. Dos postes del mismo lado se separan hasta que caben sus bloques fila
    a fila (aunque haya otro del otro lado entre ellos); a los dos lados no se estorban. Entre dos postes, en
    azul, el vano («(52.5)», `spanLabel`), en una fila junto a la vía del lado de los postes. Un KP va a su vano
    entre sus vecinos, y de los que lo contienen, al más corto (`insulatorSlot`): en una vía con la kilometración
    reiniciada (la TRACK 1 del EP11 salta del 17+967 al -0+077.96) el salto lo contiene casi todo y se lo comía. Un
    tramo de más de `JUMP_SPAN` (1.000 m) entre dos postes no es un vano y no contiene nada; lo que no cae en un vano
    es de la vía a `NEAR_END` (500 m) como mucho del primer poste o del último (antes o después), y si no, `outside`:
    no es de esta vía. Las mismas cuentas que `TrackSchematicService.TrackLine` de mto-configuration. Un aislador está
    en su KP si es de esta vía y, si tiene agujas en ella, a `SWITCH_REACH` (300 m) como mucho de una
    (`insulatorPlace`); si no, el de conexión de vías, en su aguja de esta vía; y si tampoco (en una vía de estación con
    su kilometración propia, su KP y su aguja pueden ser los de la vía principal), detrás del último poste, más tenue,
    con la rama a trazos y «Fuera de esta vía · KP …» en su rótulo. Lo de antes del primer poste, lo de después del
    último y lo de fuera se reparte en su sitio, cada uno bajo su rótulo, y no se apila. El
    aislador en vía (`IN_TRACK`, o sin tipo) es una doble barra sobre la vía en su KP; el de conexión de vías (lo que
    no es `IN_TRACK`, `isBranch`) es una rama azul que sale de la vía en su aguja de esta vía y sube en diagonal hacia
    la otra (`insulatorBranch`: de aguja a aguja, `BRANCH_RISE`), con el aislador, dos trazos rojos, cortándola en su
    KP; los dos de una diagonal doble se cruzan sin caer uno encima del otro. Su rótulo va al otro lado (el de menos
    postes), por encima de las ramas, una
    línea por dato, dentro de su vano y lo más cerca de su marca sin pisar al de al lado (`spreadLabels`), con su
    línea de llamada; el vano crece hasta que caben. Cada estación que el servicio sitúa (`stationZones`, con su
    tramo de KP: de lo primero a lo último de lo suyo a lo largo de la vía, solo con lo que cae en su kilometración)
    es una banda rosa sobre la vía, con su nombre («NET · Netanya») arriba, en filas que no se
    pisan; la que no se sitúa, y las de un servicio anterior, solo salen en el resumen. La letra es
    monoespaciada, así que el ancho de un texto sale de sus caracteres (`textWidth`), y todo texto lleva un
    halo. Una prueba dibuja una vía apretada, con sus estaciones, y comprueba que no se
    tocan las cajas de sus textos ni las de los postes y los seccionadores. La ventana ocupa la pantalla entera
    en un móvil, y el dibujo se ve a su tamaño real, de la mitad al doble («Alejar», «Acercar», «Tamaño real»)
    o ajustado al ancho, con desplazamiento en las dos direcciones.
  - **Un perfil dice dónde está su poste** (`latitude` y `longitude`, opcionales, en grados decimales WGS 84): en su
    editor, «Latitud» y «Longitud», con las comprobaciones y los mensajes del punto de acceso
    (`COORDINATES_VALIDATION`: `numeric(9,6)`, ±90 y ±180, seis decimales, las dos o ninguna, y el error en la que
    falta, «Con la latitud va también la longitud»), y viajan como números JSON, vaciadas a `null` y, sin tocar, como
    se leyeron. Su ficha las dice en «Coordenadas» («41.160812, -8.628512», `coordinatesText`), o una raya.
  - Un punto de acceso a la vía (`infraestructura/accesos`, `V28`) es un maestro más, sin hijos: su vía
    es obligatoria y su estación no; su tipo (`PREPARED_ACCESS`, `LEVEL_CROSSING`, `DEPOT`) y su lado
    (`LEFT`, `RIGHT`, `BOTH`) vuelven como se leyeron, también uno que esta pantalla no conoce. Sus
    cifras viajan como números JSON, como el KP de un aislador, y se comprueban antes de llamar con su
    columna (`optionalDecimal`): el KP (`numeric(12,3)`) y los pesos (`numeric(8,3)`) no son
    negativos, con tres decimales como mucho, y la latitud y la longitud (`numeric(9,6)`, ±90 y ±180,
    seis decimales) van juntas, y el error cae en la que falta, como el 400 del servicio. Un nombre
    repetido en su vía es el 409 `BUS-002`, con el diálogo abierto. Se republica acotado por vía,
    como los perfiles. Su lista (`TrackAccessPointsPage`) **se elige por paquete y por vía, como los
    perfiles**: arriba, «Paquete» (`executionPackageId`), «Vía» (`trackId`; con un paquete elegido,
    entre las suyas, y cambiar de paquete la conserva si el nuevo la tiene y la vacía si no), «Tipo» y
    «Estado», todo en el servicio. Sin orden elegido salen vía a vía y por KP, el orden del servicio,
    que también desempata un orden pedido; el KP va en km+m («110+176», `formatKp`).
  - Borrar es lógico, y la confirmación de cada maestro dice lo que pasa (`deleteWarning`, con
    `goesWith` y `blockedBy` de `masterResources.js`): un perfil se lleva sus ménsulas y los brazos de
    ellas, y un aislador, sus agujas; y un maestro del que cuelga algo vivo (un paquete con vías o
    estaciones, una estación con vías enlazadas, seccionadores, aisladores o accesos, una vía con
    perfiles, seccionadores, aisladores o accesos, un perfil con seccionadores en su poste) no se borra:
    el servicio responde 409 `BUS-002` sin escribir nada, con `dependents [{type, count}]`
    (`problem.dependents`) y un `detail` que dice qué cuelga y cuánto. Ese `BUS-002` con `dependents`
    se avisa con el detalle del servicio, tal cual y sin pedir recargar, y la confirmación se cierra;
    sin `dependents` (un valor repetido, una entrada de catálogo en uso) sigue el texto de siempre.
    Vale igual para un hijo quitado dentro del `PUT` de su padre.
  - **Una vía se borra entera con «Borrar la vía entera»** (`TracksPage`, `TrackWholeDeleteModal`;
    `deleteWholeTrack`: `DELETE /tracks/{id}?cascade=true`), una acción de fila detrás de «Borrar» y
    con su mismo permiso (`config-delete`; `deleteActions` de `MasterPage`). Su confirmación dice qué
    se lleva (la vía, sus perfiles con sus ménsulas y sus brazos, sus seccionadores, sus aisladores con
    sus agujas y sus accesos a vía), que no se deshace y que puede tardar, y su botón no se activa
    hasta escribir el nombre de la vía; mientras corre, carga y el diálogo no se cierra. Al acabar
    bien se avisa («Borrada la vía entera …») y se releen las listas. Si algo de otra vía la usa, el
    servicio no borra nada (409 `BUS-002`, con su detalle); cualquier fallo cierra la confirmación,
    se avisa como siempre y relee la lista, porque de una respuesta que no llegó (el gateway corta a
    los 15 s) no se sabe si el servicio terminó. El borrado normal no cambia: sin parámetro.
  - Las listas se paginan en el
    servicio (`POST /filter`, 50 por página); paquetes, estaciones y vías se cargan enteros (1000
    filas) solo para nombrar las referencias.
- **El mapa cartográfico dibuja lo que da el servicio, y aquí solo se pinta** (`infraestructura/mapa`, «Mapa» en
  Infraestructura detrás de «Accesos a vía», con `config-read`; el port es `GeoMapView` del backoffice, que copia
  `geoMapModel.js`, `geoMapLeaflet.js` y `geoMap.css`).
  - `GET /tracks/map` (`tracksMap`) da, de la selección, cada vía con sus postes situados en su orden físico, sus
    totales (`profiles`, `located`) y los accesos a vía con coordenadas. La selección viaja en la URL
    (`?executionPackageId=4&trackId=7,8&color=progress`; `color` solo si es el avance) y en la llamada (`trackId`
    repetido); sin paquete es toda la obra, sin vías son todas, y cambiar de paquete olvida las vías. «Actualizar» lo
    vuelve a pedir, sin sondeo; si no llega, se dice en su sitio con «Reintentar».
  - **Nada se calcula aquí**: la línea de una vía une cada poste con el anterior solo si el servicio lo dice
    (`joinsPrevious`: él decide dónde se corta, por un salto de la kilometración o por postes sin situar entre medias);
    los recuentos («118 de 120 postes», «12 vías · 873 de 2.400 postes situados») son los suyos. El modelo
    (`buildGeoMapModel`) es plano y pasa por JSON: los colores, los tramos, el texto de cada tooltip y las filas de
    cada popup ya compuestos; el formato del KP, los nombres de los estados y los enlaces le llegan por parámetro.
  - «Por vía», un color por vía en el orden de la respuesta (`TRACK_PALETTE`, en ciclo; una sin postes situados
    conserva el suyo). «Avance» existe solo con `production-read` (sin él, `color=progress` no hace nada): pide el
    mapa de producción de cada vía con algún poste situado (`trackMap`, cuatro a la vez como mucho,
    `limitConcurrency`; la misma clave que el mapa de producción, sin reintento y sin aviso), y cada poste toma el
    estado del de producción con su mismo código, y cada tramo, el del vano cuyos dos postes son esos códigos. Los
    colores y los nombres son los del mapa de producción (`STATE_COLORS`, el trazo; `MAP_STATE`). Lo que no casa, o
    un vano sin cantón, va en gris a trazos y el poste hueco, «Sin datos de obra»; mientras llega, todo en gris; la
    vía que falla se queda en gris y lo dice su fila, sin aviso aparte. El porcentaje de la fila es el `ratio` del
    servicio.
  - El dibujo (`createGeoMap`): cada línea con su borde blanco debajo; los postes, círculos (`circleMarker`, nunca
    un marcador con imagen), ocultos por debajo del zoom 14, de radio 3 hasta el 16 y 5 desde el 17, con su código al
    lado desde el 18 donde no pise a otro ni a un poste (`labelSpot`), y uno desactivado con el relleno al 35 %; los
    accesos a vía, rombos, que se quitan con su interruptor; la leyenda abajo a la izquierda y la escala métrica
    abajo a la derecha. El popup de un poste da «Ficha» (la `ProfileSheetModal` de siempre, por su id) y, con
    `production-read`, «Mapa de producción» (`produccion/mapa` con su paquete y su vía). **Ningún dato pasa por
    HTML**: los tooltips, los popups, las etiquetas y la leyenda son nodos con `textContent`, y la atribución de las
    teselas se escapa.
  - La lista de vías hace con el teclado lo que el ratón hace en el mapa: cada fila encuadra su vía y, enfocada o
    con el ratón encima, la resalta; «Buscar un poste» abre el popup de uno, con el foco en «Ficha»; «Ajustar»
    encuadra todo. Las vías sin ningún poste situado van al final, atenuadas, con «Sin coordenadas». El mapa es una
    `region`, «Mapa de la catenaria». Sin ningún poste situado no hay mapa sino un aviso que dice dónde se ponen las
    coordenadas (`NO_COORDINATES_NOTICE`).
  - **«Descargar KML» baja el mapa que se ve, para Google Earth** (`downloadTracksMapKml`:
    `GET /tracks/map/kml` con la misma selección, con el token y un `Blob`, como cualquier fichero; el nombre lo pone
    el servicio, `catenaria-<paquete>.kml`). El fichero lo hace `mto-configuration` (una carpeta por vía con su línea
    y un punto por poste con su ficha, y los accesos), así que las dos aplicaciones bajan lo mismo. Solo lleva postes
    con coordenadas: mientras no hay mapa, o si la selección no tiene ninguno situado (`located` a 0), el botón no se
    puede pulsar y dice por qué (`NO_KML_HINT`). Un fallo se avisa como cualquier otro.
  - **Las teselas de fondo son del entorno, y opcionales** (`mapTilesUrl` y `mapTilesAttribution` de `/config.json`;
    `MTO_MAP_TILES_URL` y `MTO_MAP_TILES_ATTRIBUTION` en la imagen): una URL XYZ de un solo host (con `{z}`, `{x}` e
    `{y}` y ningún otro hueco, ni `{s}`; sin saltos de línea). Sin ella, o con una que no vale, el mapa se dibuja sobre un fondo liso y no pide nada fuera de
    su origen. La CSP de nginx añade a `img-src` el origen de esa URL y nada más (`15-mto-map-tiles.envsh`, que el
    entrypoint de nginx carga entre la comprobación y las plantillas); sin teselas queda como estaba. Cada tesela se pide
    con `referrerPolicy: 'strict-origin-when-cross-origin'` (solo el origen, sin ruta ni query), porque la página manda
    `Referrer-Policy: no-referrer` y OpenStreetMap, o un proveedor con la clave restringida por dominio, contesta 403 a
    quien no dice de dónde viene; lo demás de la página sigue sin decirlo.
- **El error de un maestro llega con la ruta de su campo, y ninguno se pierde.** `mto-configuration`
  dice el `field` de cada error de un 400 `VAL-000` como ruta desde la raíz del cuerpo (también el
  `BUS-001` de una referencia a catálogo informada que no existe), y `applyServerErrors` lo lleva al
  primer sitio que case, igual que `ServerValidation.applyWithPaths` del backoffice:
  - el campo del formulario (`poleType` marca su desplegable; `parkings[0].kp` de un turno, su fila);
  - el campo de la lista, si es un elemento de una lista de valores (`sectionings[1]`);
  - la tabla de hijos del editor (`childErrors` de `MasterEditorModal`: las ménsulas de un perfil, las
    agujas de un aislador), debajo de ella, con su fila y el campo **tal como lo nombra el servicio**,
    sin traducir la ruta: «Fila 2 · cantileverType: …», «Fila 1 · steadyArm.steadyArmType: …». Se
    borra al tocar la lista o al volver a guardar;
  - lo demás, un aviso con su ruta delante (`disconnectors[0].connectedTrackId: …`), con el diálogo
    abierto. Un lote rechazado (`[1].code` en el alta múltiple de un catálogo) se avisa igual:
    «Datos no válidos: [1].code …».
- **Las listas de `mto-stock` llevan siempre su orden, y el id para desempatar** (`sortWithTieBreak`):
  el servicio no tiene orden por defecto y un `sort` desconocido es un 500. Viaja el de la columna
  elegida o el de la pantalla (`code,asc` en catálogos, bajo mínimo y desplegables; `occurredAt,desc`
  en el libro; `reservedAt,desc` en reservas), y siempre `id,asc` al final: sin él, dos filas iguales
  en la columna (los dos apuntes de una transferencia) podrían salir en dos páginas o en ninguna. Solo
  atributos de la entidad; lo que el servicio calcula (la cantidad con signo) no se ordena.
- **En el almacén, lo vacío no viaja** (`textOrNull` y `withoutNulls`): una referencia externa en
  blanco es un 500 de `mto-stock`. Una fecha y hora vacías tampoco: el servicio pone ahora.
- **Un catálogo del almacén no se borra: se retira.** El alta no lleva `active` (nace activo) y la
  modificación lo lleva siempre, porque su `PUT` es completo; desmarcar «Activo» es retirar. Un
  proyecto sincronizado desde `mto-configuration` no ofrece modificar (el servicio responde 422
  `PRJ-001`); se enseña su origen. Un código repetido es `X-409` y no pide recargar.
- **Las cifras del almacén son del servicio.** Físico, reservado, disponible y «bajo mínimo» vienen de
  `GET /materials/{id}/stock`; aquí no se suma ni se resta. Nada del almacén se da por fresco, y tras
  cada escritura se relee lo que ha podido cambiar con ella (`useStock.js`): un movimiento, las
  cifras, los libros, bajo mínimo y la disponibilidad; una reserva, las reservas, las cifras, bajo
  mínimo y la disponibilidad, y además los libros si se consume, porque deja una salida. Lo que el
  diálogo exige es lo evidente (material, almacén, una cantidad positiva, otro almacén de destino);
  que haya disponible lo dice el servicio (409 `STK-001`), con el diálogo abierto.
- **Solo una reserva activa cambia, y cada cambio es su llamada.** Modificar (`PUT`, sin el
  material), liberar y consumir (`POST` sin cuerpo) y cancelar (`DELETE`, con `stock-delete`) se
  confirman y no se funden; una reserva no activa, también una de un estado desconocido, solo ofrece
  su historial. «Salida con esta reserva» es la salida con `reservationId`: material, almacén y
  cantidad van fijos porque el servicio exige que coincidan, y el proyecto viene de la reserva porque
  el servicio no lo copia.
- **Un proyecto y un proveedor se nombran con su código y su nombre, «EP-8 - EP6»** (`referenceLabel`, el
  formato de todo el almacén; no hay otro): la columna «Proyecto» de Reservas, «Proveedor / proyecto» de los
  movimientos (el libro entero y el de un material) y los textos que nombran una reserva, que son sus botones,
  sus confirmaciones y su historial (`reservationLabel`: «la reserva de MAT-001 para EP-8 - EP6»;
  `describeReservation`: «5 m de MAT-001 en WH-000 para EP-8 - EP6 · Activa»). El código solo confunde: el
  número de `EP-n` es el id interno del paquete (EP-8 es el paquete «EP6»), y no se cambia, porque
  `mto-maintenance` busca el proyecto por él. Sin nombre, el código; sin proyecto, nada (ni «para»). Un nombre
  largo parte la línea dentro de su celda: la tabla no ensancha y los botones de la fila quedan donde estaban.
- **Una reserva y un movimiento dicen de dónde vienen, y llevan a su ficha a quien puede leerla.** `mto-stock`
  manda `origin {type, id, code}` (o `null`) en cada reserva, también en su historial, y en cada movimiento: la
  orden de mantenimiento (`MAINTENANCE_ORDER`, MO-000012) o el parte de producción (`PRODUCTION_REPORT`,
  PR-000003) que lo pidió; la salida que consume una reserva hereda el suyo. Como en el backoffice:
  - Columna «Origen» en Reservas (detrás de «Proyecto»), en Movimientos y en el libro de un material (detrás de
    «Proveedor / proyecto»; `MovementsTable`), con `OriginCell`: el código, como enlace a
    `/mantenimiento/ordenes/{id}` con `maintenance-read` o a `/produccion/partes/{id}` con `production-read`
    (`originTarget` dice a dónde, en `api/`, y la pantalla, si se puede, con `session.has`). Sin ese permiso, el
    código como texto. Un tipo que esta versión no conoce (`ORIGIN_TYPE`, tolerante), su código como texto, sin
    enlace y sin romper la lista. Sin origen, la celda vacía.
  - Un `mto-stock` anterior no manda la clave: es lo mismo que no tener origen. Lo de antes tampoco lo tiene (no
    se inventa), y un movimiento sigue enseñando su «Referencia» (`externalReference`).
  - Filtro «Origen» en Reservas y en Movimientos (el libro de un material no lo ofrece): el parámetro
    `originCode` de `mto-stock`, el código entero y exacto, distinguiendo mayúsculas; la ayuda del campo lo dice
    («El código entero y exacto, con sus mayúsculas (p. ej. MO-000012)»). Viaja recortado (en blanco no viaja)
    tras la pausa al escribir, como «Registrado por».
  - El historial de una reserva dice su origen al final de su línea (`describeReservation`: «… · Activa · origen
    MO-000012»). Aquí no se pone ni se cambia: lo ponen `mto-maintenance` y `mto-production` al reservar o sacar
    el material, y el `PUT` de una reserva no lo lleva.
  - Los botones de una fila de Reservas van de tres en tres (`actionsPerLine` de `ServerDataTable`): con la
    columna nueva y sus seis en una línea, la tabla no cabía a 1280 px y los últimos quedaban fuera de la pantalla.
- **Un conjunto no tiene stock.** Su lista de materiales va entera en el alta y en la modificación,
  no puede ir vacía (se rechaza antes de llamar) y no repite material: añadir uno que ya está
  sustituye su cantidad. Cuántos se montan lo calcula el servicio por almacén
  (`/assemblies/{id}/availability`), sin almacén no se pide, y se ofrece también a quien solo lee.
- **El historial de una fila es el del servicio**: paginado, la más reciente primero, sin `sort`. Sin
  revisiones el servicio responde 404, que es «sin historial todavía» y no se avisa
  (`meta.silentNotFound`).
- **El historial de un maestro y de un catálogo es el de `mto-configuration`, y pide dos permisos.**
  `GET /{recurso}/{id}/revisions` (los siete maestros y los 17 catálogos; `masterRevisionsPath`,
  `lovRevisionsPath`), en el mismo `RevisionsModal`, sin pedir nada más.
  - El botón «Historial de …» de cada fila se ofrece solo con `config-audit` **y** `config-read`
    (`session.hasAll`): con uno solo el servicio responde 403. En un maestro va detrás de sus acciones
    propias (el esquema de una vía) y antes de borrar; en un catálogo, entre modificar y borrar, y la
    columna de acciones existe si hay algo que ofrecer (escribir, borrar o auditar).
  - «Cómo quedó» la pone `MASTER_HISTORY` por maestro y `describeRevision` para una entrada: sus campos
    principales y los nombres de sus referencias como en su lista (`#id` lo que ya no está), sin
    separadores sueltos por lo que falta. Los nombres son los de hoy, también para el servicio. Las
    cifras se pintan como llegan, sin redondear.
  - Una fila sin revisiones (sembrada por una migración) es el 404 `NOT-001`: «sin historial todavía»,
    sin aviso. Una revisión sin fila (`entity: null`) dice «Sin datos de la fila en esta revisión»
    («de la entrada», en un catálogo: `whenMissing`), y el borrado de una entrada de catálogo, que es
    físico y solo guarda el id, «Borrada del catálogo: sus datos están en la revisión anterior».
  - `source` es la cadena leída (`HTTP` o `SYSTEM`); `userId`, `requestMethod` y `requestUri` no se
    leen. La `entity` de una revisión no es un cuerpo para un `PUT` (`versionNumber` llega a `null`):
    desde el historial no se edita nada.
- **El usuario del libro se escribe entero y exacto, y se compara en el servicio.** «Registrado por»
  (`MovementsPage`; el libro de un material en Existencias no lo ofrece) es el parámetro `user` de
  `mto-stock`: el nombre de usuario de `audit.createdBy` (`almacen.operario`,
  `service-account-mto-maintenance-svc`, `system`), comparado entero y distinguiendo mayúsculas. Un
  trozo u otras mayúsculas dan una página vacía, no un error, y la ayuda del campo lo dice. Aquí no se
  comprueba contra nada: viaja recortado (en blanco no viaja) tras la pausa al escribir, como los
  tipos y los orígenes del registro de actividad.
- **Un desplegable del almacén busca en el servidor** (`StockPicker` sobre `ServerSearchSelect`): en
  un diálogo solo ofrece lo activo, porque el servicio rechaza lo retirado; en un filtro y en
  Existencias, también lo retirado, marcado como tal, para encontrar lo de antes.
- **Las listas de `mto-maintenance` también llevan su orden y el id para desempatar**
  (`sortWithTieBreak`): allí un `sort` desconocido es un 400 `REQ-400`, y sin desempate dos turnos del
  mismo día o dos perfiles en el mismo kp podrían salir en dos páginas. Lo que el servicio calcula (el
  próximo preventivo, el avance) no se ordena. Las listas anidadas (tareas, líneas de material,
  equipos, tipos de tarea) llegan enteras.
- **Una modificación de mantenimiento es un `PATCH` merge-patch con la versión leída**
  (`buildMergePatch`, desde el `*Patch` de cada módulo):
  - lo que cambió viaja con su valor, lo vaciado a `null` y lo demás no viaja; sin cambios no se
    llama;
  - las listas que el servicio guarda como conjunto (las vías y los seccionadores de un turno, los
    tipos de una tarea) se comparan sin orden;
  - una versión vieja es 409 `CON-001`, con el diálogo abierto y el aviso de recargar;
  - qué se puede vaciar lo decide el servicio; lo obligatorio no sale vacío;
  - fuera de borrador una orden solo cambia la descripción, la prioridad y las notas de cierre, y sin
    `stock-read` su proyecto de almacén ni se enseña ni viaja;
- **En mantenimiento, una transición solo se ofrece en su estado de origen, y la decide el
  servicio.** Los predicados de `maintenance/enums.js` están copiados de sus máquinas de estado solo
  para no ofrecer lo que va a fallar; si el estado cambió entre medias, el 409 `TRN-001` se avisa con
  el diálogo abierto. Cada transición es su llamada, con su cuerpo, y no se funden. Cancelar una
  orden, completarla con `force` y resolver, cerrar o descartar un defecto piden
  `maintenance-supervise` **y** `maintenance-write` (`hasAll`); `force` ni se ve sin ellos. Tras
  guardar, la ficha pinta lo que devuelve el servicio y relee lo que ha podido cambiar. Asignar (y el
  editor de la orden) sin persona deja que el servicio ponga al jefe de un equipo de Recursos: aquí solo
  se dice en el campo (`LEADER_HINT`).
- **Un activo sincronizado es de `mto-configuration`, pero su desactivación también es de
  mantenimiento.** De un perfil, un seccionador o un aislador solo se cambian la descripción y el
  intervalo del preventivo. `enabledAtSource` y `disabledLocally` son dos voces y el estado dice
  quién lo desactivó. Cualquier activo se desactiva aquí (`DELETE`, con `maintenance-delete` y
  confirmación), y solo se reactiva lo que se desactivó aquí con el origen activo (`canReactivate`).
- **Un activo se busca por su tipo, su paquete y su vía, en ese orden** (`AssetFilters`, `assetSelection.js`), todo en el
  servicio. Arriba, el tipo a un toque (todos, perfiles, aisladores de sección, seccionadores y tramos de vía; un tipo de
  activo nuevo se añade a `ASSET_KINDS`); después «Paquete» y, entre lo de ese paquete, «Vía» y «Estación», que hasta
  elegirlo no se pueden usar («Elige antes el paquete»: «TRACK 1» existe en casi todos). Cambiar de paquete las conserva si
  el nuevo las tiene y las vacía si no. Un perfil no lleva estación en `mto-maintenance`, así que con ellos ese filtro no
  sale ni viaja. Las cuatro cosas viajan en la URL (`?type=PROFILE&executionPackageId=4&trackId=7`), para volver a lo mismo
  desde una orden y al saltar al backoffice; lo demás (nombre, estado, preventivo) no. «Quitar filtros» sale solo si hay
  alguno. Una vía trae también lo que la une con otra (un aislador entre dos vías sale en las dos): lo decide el servicio
  (`trackId` de `GET /assets`).
- **Los nombres de otros servicios se piden a su servicio** (`useConfigurationNames.js` y `useMaintenanceNames.js`): vías,
  estaciones y paquetes a `mto-configuration`, almacenes y proyectos a `mto-stock`, con el token de
  la persona. Sin `config-read` o sin `stock-read` no se llama (respondería 403) y se pinta `#id`. Un
  desplegable nunca lee como vacía una referencia que no sabe nombrar, porque la mandaría a vaciar.
- **Una línea de material se quita, no se cancela, y lo que viaja en una petición en duda no
  cambia.** Lo que admite cada línea sale de su estado y de `stockRequestInDoubt`
  (`maintenance/materials.js`):
  - sincronizar reintenta una `FAILED` o `REJECTED` (con el motivo en el tooltip) y comprueba una
    `RESERVED` con la orden abierta;
  - lo previsto de una reservada y las cantidades de una en duda no se cambian;
  - una línea con una salida en duda, o con una petición desconocida, no se quita;
  - fuera de borrador, el editor de la orden deja el proyecto de almacén de solo lectura si alguna
    línea está en duda.
- **Un informe se ve en pantalla y su fichero se descarga con el token** (`download.js`): los
  botones salen tras consultar y descargan esa consulta, aunque luego cambien los filtros. El avance
  llega como fracción y solo se pinta como porcentaje; aquí no se suma nada. El parte de un turno
  trae debajo de las tareas las inspecciones registradas en él, con su recuento del servicio, y
  guardar una inspección lo relee.
- **El panel de mantenimiento pinta las cifras de `mto-maintenance`, y aquí no se suma nada** (`mantenimiento/panel`, «Panel»,
  con `maintenance-read`; `GET /reports/dashboard`).
  - Se mira toda la obra, un paquete o una vía («Global», «Por paquete», «Por vía»: pasar a uno elige el primero) en un
    periodo: por defecto este año, uno de los de siempre o dos días a medida. Lo elegido viaja en la URL
    (`?executionPackageId=4&trackId=7&period=LAST_YEAR`, o `from` y `to`), igual en las dos aplicaciones: uno con nombre viaja por
    su nombre, para que el enlace de «este mes» siga siendo el de este mes, y sus días se calculan en la zona del navegador.
  - Seis cifras (avance, km revisados, defectos abiertos, críticos abiertos con el más antiguo, defectos resueltos y tiempo en
    resolver) y siete gráficas: el avance por paquete o por vía, por tipo de activo, los defectos por mes, por gravedad y por
    antigüedad, y las vías con más abiertos. Un paquete lleva a sus vías y una vía, a su mapa, con el mismo periodo.
  - Las gráficas son HTML, CSS y SVG de React, sin ninguna librería: cada cifra va escrita al lado de su marca, el detalle al
    pasar por encima, y los colores (`overviewColors.js`: los de sus informes en `mto-maintenance` y los del backoffice)
    distinguen a quien no distingue los colores y **nunca van solos ni son el color de un texto**.
- **El mapa de mantenimiento dibuja cada vía con lo que tiene revisado y sus defectos** (`mantenimiento/mapa`, «Mapa»;
  `GET /reports/map`). Dónde va cada cosa (`position`, sobre los postes de su vía en su orden) lo dice el servicio.
  - Arriba, una cinta por vía, un trozo por poste del color de su estado y encima sus defectos: llenos los abiertos y huecos los
    resueltos, del color de su gravedad. Pulsar una lleva allí el dibujo de abajo.
  - Abajo, un trozo de doce postes **con el dibujo del esquema de vía**: sus ménsulas, su hilo, sus seccionadores, sus aisladores
    y sus estaciones. Es el mismo `SchematicSvg`, con su `overlay`: qué color lleva cada cosa, si se atenúa y su marca. El
    esquema se pide a `mto-configuration` (con `config-read`); sin él, o si falla, el dibujo sale igual con lo que sabe
    mantenimiento, sin aviso. Se abre por el defecto abierto más grave de los que casan. Pulsar algo cuenta debajo cómo va, cuándo
    se revisó, cuándo toca y sus defectos con sus enlaces. Lo que no se sabe dónde va se dice aparte.
  - **Los filtros no quitan nada**: estación, tipo de activo, estado, defectos, gravedad y KP viajan al servicio y en la URL, y lo
    que no casa (`matches: false`) se atenúa. Sin paquete en la URL se abre por el primero; «Todos los paquetes» se elige
    (`executionPackageId=all`).
  - «Cartográfico» (`view=geo`) pinta lo mismo sobre el mapa de Infraestructura: `geoMap/geoMapMaintenance.js` pasa la respuesta a
    las opciones de `buildGeoMapModel`, con los equipos y los defectos como marcas (`marks`). Es parte del núcleo: el backoffice
    lo copia tal cual, como los otros tres ficheros.
  - Los dos se descargan en PDF, para imprimir, y en Excel, con sus gráficas, tal como se ven (la misma consulta con `format`); el
    fichero lo hace `mto-maintenance` y va en inglés, como los demás informes.
  - **Un paquete, una vía y una estación se dicen siempre por su nombre** (`overviewNames.js`: `namedDashboard` y `namedMap`). Los
    da mantenimiento, que los guarda de `mto-configuration`; el que no tenga (`null`), se completa al leer la respuesta con los
    que la pantalla ya pide para sus desplegables (`packageRow`, `trackRow` y `stationRow` del catálogo de referencias: el nombre a
    secas, sin el paquete detrás), y solo lo que tampoco se sabe así (sin `config-read`, o un maestro borrado) se dice con su id.
    Nada de lo que se dibuja lo pregunta. Los ficheros solo llevan los nombres que guarda mantenimiento: una instalación de antes
    los recibe, con el orden de los postes, republicando «Todo» una vez.
- **Una tarea abierta se quita del turno y vuelve a su orden** (`ShiftTasksPanel`, «Quitar del
  turno»: `POST /shifts/{id}/tasks/{taskId}/unassign`, con `maintenance-write` como asignar). Se ofrece
  con el turno planificado o en curso (`isOpenShift`), sin confirmación porque se deshace asignándola
  otra vez; una terminada o cancelada se queda, porque es lo que se hizo en el turno. Es lo que pide el
  409 `SHF-001` de quitarle una vía o pasarlo a parcial con una tarea que dejaría de caber.
- **Un activo que une dos vías se trabaja desde un turno de cualquiera** (`connectedTrackId`, en el
  resumen que trae una tarea): completar desde la orden ofrece los turnos en curso de las dos, en una
  sola búsqueda con `trackId` repetido (`tracksOf`), y el alta de una inspección, los trabajados (en
  curso o cerrados, `recordsInspections`) de las dos. Que el turno le vale lo dice el servicio (409
  `SHF-001`).
- **Una orden preventiva es de un solo EP y genera en varias de sus vías** (`GenerateTasksModal`, el
  port de `GenerateTasksDialog`). Cada fila es un tipo de activo (perfiles, aisladores, seccionadores)
  en un sitio: el tramo de la orden, otro tramo, una vía con KP opcionales, una estación, todo el EP o
  activos elegidos, con sus propios tipos si se quiere. Los desplegables solo ofrecen lo del EP de la
  orden (`trackOptionsIn`/`stationOptionsIn`, y los activos filtrados por `executionPackageId`), porque
  lo de otro EP va en otra orden; sin EP solo cabe el tramo de la orden. Si todo es el tramo de la orden
  sin tipos propios viaja la petición de siempre (`{}` o `assetTypes`); si no, `selections`
  (`generateRequest`). «Previsualizar» manda `dryRun` y pinta lo que diría el servicio de cada activo
  (`GENERATION_OUTCOME`, tolerante); cualquier cambio la borra. Qué se salta (ya en la orden, en otra
  orden abierta, de otro EP, sin tipo de tarea) y los tipos por defecto (RG-03 y RP-02 en un aislador,
  y RG-04 y RP-03 si tiene agujas; RP-07 en un seccionador, y RP-06 con motor, `driveType`, y RG-06 en
  una autoválvula, `disconnectorFunction`) los decide el servicio. Se
  ofrece en una orden en borrador o planificada sobre un tramo o con EP: una sobre un aislador o un
  seccionador también genera.
- **Solo se sondea con la pantalla abierta** (`refetchInterval` de React Query con
  `refetchIntervalInBackground: false`): los trabajos en curso cada 2 s, la campana cada 30 s, y una
  generación de tareas que sigue en el servicio cada 2 s mientras su diálogo esté abierto.
- **Personal, organigrama y flota son de `mto-resources`, y sus reglas las decide el servicio.** Lo que
  se copia aquí (`resources/enums.js`) es solo para no ofrecer lo que va a fallar: un equipo nace con su
  jefe y de 2 a 6 linemen, comprobado antes de llamar; «Añadir lineman» se apaga con 6 y «Sale del
  equipo» con 2; cambiar varios a la vez es la lista entera (`PUT /members`); el padre de una unidad es
  de un nivel estrictamente superior y de la misma disciplina, y su jefe, de las categorías que admite
  el nivel; un modelo enseña las secciones de su movilidad y quitar una capacidad vacía sus cifras; un
  vehículo pide lo que exige su modelo; «Registrar dónde está» ofrece solo lo que admite su movilidad.
  Lo demás es su 409 `UNI-001` o `VEH-001`, con el diálogo abierto.
- **El usuario de una persona es uno de Keycloak, y lo comprueba `mto-resources`.** Con `users-read`, el editor
  lo busca en `mto-users` (`searchUsers`; su usuario y su nombre, sin las cuentas de servicio, y el leído se ve
  aunque no se encuentre); sin él, el texto de siempre. Uno que no existe o que es una cuenta de servicio es el
  400 `PER-001`, que cae en su campo con el diálogo abierto; Keycloak caído, el 503 `KCK-503`. La lista y la
  ficha (`PersonUser`) no dicen nada de quien no tiene usuario, marcan «Usuario desactivado» solo si el servicio
  lo dice (`userEnabled: false`) y, con `users-read` y su `keycloakUserId`, enlazan a `usuarios/{id}`. Al revés,
  la ficha de un usuario, con `resources-read`, enlaza a la persona que lo tiene (`usePersonOfUser`: la búsqueda
  de personas por `search`, y de lo que devuelve, quien tiene exactamente ese usuario). Un servicio anterior no
  manda esas claves: el usuario a secas.
- **Un equipo trabaja con sus vehículos, y uno es el principal** (`vehicleIds` y `defaultVehicleId`;
  `UnitEditorModal`). Un equipo nuevo elige al menos uno entre los activos y disponibles, comprobado antes de
  llamar, y el primero elegido es el principal mientras no se diga otro. Al modificar, el conjunto se compara
  sin orden y solo viaja si cambió, y el principal nunca viaja a `null` (sería un 400): si se quita, pasa al
  primero que queda. La ficha los lista con el principal marcado y el enlace a cada uno. Un equipo leído sin
  `vehicles` (un servicio anterior) sigue con su «Vehículo por defecto» de siempre. Que un vehículo ya trabaje
  con otro equipo, o que el jefe no tenga usuario (el campo lo avisa), es el 409 `UNI-001`, con el diálogo abierto.
- **El punto de acceso de una ubicación es uno de los de su vía, y si vale lo dice `mto-resources`.**
  «Registrar dónde está», donde va una vía (en vía, o aparcado de uno que no es de solo carretera) y con
  una elegida, ofrece «Punto de acceso», opcional, entre los activos de esa vía que guarda
  `mto-resources` (`GET /track-access-points?trackId=&enabled=true`, `useTrackAccessPoints`, sin aviso
  si falla: lo dice el desplegable); cambiar de vía lo vacía y sin vía no viaja (`accessPointId` en
  `locationRequest`). El EP acota las vías que se ofrecen: al cambiarlo, la vía elegida se queda si sigue
  entre ellas y, si no, se vacía con su punto de acceso; nunca viaja una vía que el desplegable no ofrece. El texto libre de una bivial («Acceso (texto)», `accessPoint`) sigue aparte. Que
  admita biviales, que sea de esa vía, que sea preparado si el modelo lo exige o que aguante su peso es
  el 409 `VEH-001`, y uno que ya no está o aún no ha llegado, el 404 `TAP-404`, que relee la lista; los
  dos con el diálogo abierto. La ubicación (su historial, la posición de un vehículo y el tablero) lo
  trae en `trackAccessPoint` (`{id, name, kind}` o `null`) y lo nombra (`accessPointText`): su nombre, o
  `#id` sin él; sin punto, el texto libre de `accessPoint`. Se modifica con merge-patch y la
  versión leída, nada se borra (`DELETE` desactiva o retira, con `resources-delete`) y reactivar es un
  `PATCH active=true`. El tablero se lee por vía y kp (`whereOf`: un remolcado está donde su portador)
  y se vuelve a pedir con «Actualizar», sin sondeo.
- **Las cualificaciones y las caducidades son de `mto-resources`, y lo caducado lo decide el
  servicio.** Una persona tiene cada tipo de cualificación una vez y un vehículo cada tipo de documento:
  el alta solo ofrece los tipos activos que aún no tiene (`offeredQualificationTypes`,
  `offeredDocumentKinds`), el tipo no cambia después y renovar es cambiar su caducidad; lo demás es el 409
  `QUA-001` o `VDO-409`, con el diálogo abierto. Cómo está una caducidad (`expiryState`, `expiryText`):
  «Caducada» («Caducado» un documento), «Caduca en N días» si faltan 30 o menos, «Vigente», o «No caduca»
  / «Sin calibración» sin fecha; si la respuesta trae `expired` (o `calibrationExpired`), manda ella. Lo
  evidente se comprueba antes de llamar: una caducidad no es anterior a la expedición o a la
  calibración, un documento siempre la lleva y el permiso de conducir de un tipo solo existe (y se
  exige) en uno de clase `DRIVING_LICENCE`; pasar a otra clase lo vacía. Las cualificaciones se
  escriben con `resources-write` y los documentos y los instrumentos con `resources-fleet-write`;
  quitarlas, quitarlos y retirar piden `resources-delete` y confirmación. Los tipos de cualificación son
  un catálogo sin historial; los instrumentos tienen el suyo. La lista de Personal abre la ficha de una
  persona (doble clic o «Abrir»), que es adonde lleva el aviso de una cualificación que caduca; el de un
  documento lleva a la ficha del vehículo y el de una calibración, a los instrumentos. Un modelo dice la
  habilitación que exige a su conductor: en el alta, vacía no viaja y el servicio pone la de su
  movilidad y su permiso; al modificar, vaciarla viaja a `null`; la leída se ve aunque se haya retirado.
- **Las ausencias de una persona y el taller de un vehículo son de `mto-resources`, y mantenimiento solo
  recibe sus fechas.** La ficha de una persona lleva «Ausencias» (`PersonAbsencesPanel`): su clase, desde y
  hasta (los dos incluidos) y cuántos días; el alta y la modificación con `resources-write` (merge-patch con
  la versión leída), quitarla con `resources-delete` y confirmación, y una de una clase desconocida no
  ofrece nada. Lo evidente (la clase, las dos fechas, un fin no anterior al inicio) se comprueba antes de
  llamar; un solape es el 409 `ABS-001`, con el diálogo abierto. La ficha de un vehículo lleva «Taller»
  (`VehicleRepairsPanel`), con `resources-fleet-write`: una reparación nace planificada (dice desde cuándo)
  o «Abierta ahora»; cada fila ofrece lo que admite su estado (`repairActions`: planificada, abrir,
  modificar y cancelar; abierta, cerrar, modificar y cancelar; cerrada o cancelada, modificar; una
  desconocida, nada), y abrir, cerrar y cancelar se confirman diciendo su efecto en el vehículo (una que
  inmoviliza, abierta, lo deja «En reparación»; cerrar o cancelar la última lo devuelve a «Operativo»). Al
  modificar, las fechas previstas solo cambian planificada o abierta y si inmoviliza, solo planificada
  (`repairPatch`); lo demás es el 409 `REP-001`. Guardar o mover una reparación relee todo lo de recursos,
  también la cabecera del vehículo. Que una persona ausente o un vehículo en el taller no entren en un turno
  de esas fechas lo dice mantenimiento con su 409 `SHF-001`.
- **El dispositivo GPS de un vehículo es un campo más del vehículo** («Dispositivo GPS»,
  `telematicsDeviceId`, letras, cifras y `.:-_`, 64 como mucho, comprobado antes de llamar; vaciarlo viaja a
  `null`). Por él llegan sus posiciones de carretera, que se leen con el origen «GPS». Mandarlas es de la
  cuenta de servicio de la pasarela (`resources-telematics-write`, que ningún perfil lleva y que aquí no
  abre nada).
- **El avance de la obra es de `mto-production`, y aquí no se calcula nada.** `produccion/*`, con
  `production-read`; el grupo «Producción» del menú.
  - **El panel** (`produccion`) pinta lo que da el servicio: el total ponderado, cada actividad con lo hecho
    de lo aplicable, lo previsto a hoy y si va adelantada, en plazo o atrasada, y cada vía con su enlace. Las
    actividades van **agrupadas por fase** (cimentación, poste, ménsulas, tendido, equipos; `activitiesByStage`), en
    el orden de la obra y cada fase con su avance, su previsto y su estado tal como los da el servicio (`stages`);
    una fase sin nada que hacer lo dice, y una que no se conoce va al final. De un servicio anterior, que no dice
    fases, una sola lista, como antes. El catálogo de actividades enseña la fase de cada una (`stage`), que no cambia. Solo
    cuenta lo de partes enviados o aprobados. Con un paquete elegido viaja `executionPackageId`; «Actualizar»
    lo vuelve a pedir, sin sondeo.
  - **El panel de la obra** (`produccion/panel`, «Panel» en el menú; el port de `ProductionDashboardView`) dice cómo va, para
    verlo de un vistazo, sobre todo por paquete (`GET /progress/dashboard`; `features/production/dashboard/`). La pantalla
    «Avance», con sus tablas, es otra.
    - Se mira toda la obra, un paquete o una vía, entera (por defecto, y entonces no viaja ningún día) o en un periodo, con
      las piezas y la URL del de mantenimiento (`?executionPackageId=4&trackId=7&period=LAST_3_MONTHS`, o `from` y `to`).
      «A medida» desde «Toda la obra» parte de los días que dice la respuesta.
    - Seis cifras (avance, puntos frente a lo previsto, ritmo, fin previsto y cuándo acabaría a ese ritmo, partes por aprobar
      y horas) y ocho gráficas: la curva de lo real y lo previsto, el avance por fase y por paquete o por vía con la marca de
      lo previsto, las actividades por situación (`ACTIVITY_SITUATION`) y las más atrasadas, lo hecho cada mes de la actividad
      que se elija, los partes y los equipos. Un paquete lleva a sus vías, una vía a su mapa, los partes a su lista
      (`?status=SUBMITTED&executionPackageId=…`; mirando una vía no, que la lista no sabe de vías) y un equipo a
      Rendimientos, ya consultado (las dos pantallas toman al entrar los filtros de la URL).
    - Todo va a la fecha de `asOf`, que se dice: el último día del periodo, u hoy si acaba después. Aquí no se suma ni se
      promedia nada. Lo marcado a mano no dice qué día se hizo (`undated`): cuenta en el avance y no sale en ningún mes, y la
      tarjeta lo dice. Sin fechas en Planificación no hay previsto, y se enlaza allí.
    - Los nombres que el servicio no tenga se completan como en el de mantenimiento (`namedPlace`), y los colores
      (`dashboardColors.js`) son los de sus informes (`ReportTone` de `mto-production`) y los del backoffice. Se descarga en
      PDF y en Excel, que hace `mto-production` en inglés.
  - **El mapa de producción** (`produccion/mapa`, «Mapa» en el menú; el port de `ProductionMapView`) dibuja una
    vía con lo que lleva hecho, tal como la da `GET /tracks/{id}/map`: la vía de lado, un poste por perfil a
    distancia uniforme y en el orden del servicio, y de cada uno su macizo, su mástil y su ménsula con el color de
    su parte (`parts.FOUNDATION`, `POLE`, `CANTILEVER`; lo que no le aplica no se pinta); entre postes, la
    catenaria con el color del tendido de su vano (`spans`; a trazos y sin péndolas si no lo cubre ningún cantón);
    encima, cada cantón como una banda de `startPosition` a `endPosition` en su `lane`, pintada por donde va lo tendido (sus `segments`, cada trozo con su estado y más tenue el que nadie dijo dónde, `assumed`; de un servicio anterior, que no los da, rellena hasta su `ratio`; `segmentsOf`); y
    los seccionadores y aisladores en su `position`. El poste `i` está en la posición `i` del eje, y toda posición
    es del servicio: `productionMap.js` solo la pasa a píxeles (`xOf`) y dice cada cosa en su `<title>`. Un estado
    o una fase que esta aplicación no conoce se pinta como «sin nada», no rompe el dibujo. El paquete y la vía
    viajan en la URL (`?executionPackageId=4&trackId=7,8`, `trackMapPath`), como en el backoffice; sin vía se dibuja
    la primera de `/progress/tracks`, y cambiar de paquete las olvida. **Se dibujan varias vías juntas** (hasta
    `MAX_TRACKS`, 6; «Vías» es un `MultiSelect`, y «Todas las del paquete» las pone todas), una debajo de otra y a la
    misma escala, para ver las contiguas de una estación o de una doble vía: cada una es su sección, con su
    petición (`useTrackMap`), su resumen, su avance por fase, su dibujo y sus cantones, y una que falla no deja sin
    dibujo a las demás. **Las ménsulas de un poste se pintan una a una** (`cantileverParts`, `cantileversOf`): una
    doble o una triple, una detrás de otra con el color de cada una y su «×2» o «×3»; de un servicio anterior, que
    solo da la suma, una sola. **Con una estación elegida se dibujan todas sus vías** (`stationId`, que viaja a
    `/progress/tracks`; el desplegable solo ofrece las del paquete), y **«Alinear por KP»** (`align=kp`) las pone a
    escala y con el mismo origen: el marco común (`frameOf` / `ProductionMapDrawing.Frame.of`) sale de los KP de
    todas las vías leídas, con el vano más habitual a la distancia de siempre, y entonces cada cosa va en su KP y
    un poste demasiado pegado al anterior no lleva su código debajo. Una vía sin postes pero con cantones se dibuja
    siempre así, por los KP de sus cantones. Es lo único que se calcula aquí: de un KP a un píxel. «Actualizar» lo vuelve a pedir, sin sondeo;
    un mapa que no llega se dice en su sitio con «Reintentar». La tira de una vía («Ver en el mapa») y el avance
    por vía («Ver mapa») lo enlazan.
  - **La tira de una vía** (`produccion/vias/:trackId`) dibuja los elementos en el orden físico del servicio,
    una tira por tipo y una fila por actividad: hecho, en un borrador o pendiente; sin celda, la actividad no
    le aplica. Una celda con parte lo abre, y debajo de las tiras salen los
    partes de sus celdas como enlaces (lo que llega con el teclado). Debajo, los cantones con sus metros. Infraestructura > Vías ofrece
    «Avance» en cada fila a quien tiene `production-read`.
  - **Lo que ya estaba hecho antes de la aplicación se marca a mano, sin parte** (`produccion/marcar`, «Marcar avance»;
    el port de `MarkProgressView`), con `production-supervise` **y** `production-write` (también para ver la pantalla:
    no hay nadie detrás que lo revise). El paquete, las vías (ninguna es todas las del paquete) y el apartado viajan en
    la URL (`?executionPackageId=4&trackId=7,8&view=elements`; `view=history`, lo marcado). Tres apartados en
    `LazyTabs`:
    - **Por actividad** (`GET /progress/markings/status`): cada una con lo que lleva, lo puesto a mano y lo de un
      borrador, y «Al 100 %», también de una fase entera o de todo; se confirma diciendo cuánto se marca y qué no se
      toca. Sin selección, el cuerpo no lleva `elementIds` ni `wireRunIds`: es todo lo que falta. Las vías sin
      cantones (`tracksWithoutWireRuns`) se dicen, y ahí mismo se crean los que propone el servicio
      (`POST /wire-runs/proposals`); los dudosos se quedan por revisar en Cantones.
    - **Uno a uno**, de una vía (`GET /tracks/{id}/progress`): una fila por poste, ménsula, seccionador, aislador o
      cantón y una casilla por actividad que le aplique (`cellKind`, `runCell`). Tocar una vacía la marca y tocar una
      puesta a mano (`markingId`) la quita, sin confirmación, porque se deshace tocándola; lo de un parte lleva a su
      parte y no se cambia aquí. Para varios, se eligen filas (una a una, o «del poste tal al poste cual») y
      actividades en la barra de debajo; un poste vale también para sus ménsulas y sus seccionadores
      (`bulkActivitiesOf`), y en los cantones se puede decir un tramo entre dos KP sin elegir ninguno. Desmarcar varios
      se confirma. Las filas se paginan aquí (50), porque la vía llega entera.
    - **Lo marcado** (`GET /progress/markings`, sin `sort`: ordena el servicio): quién, cuándo, qué y cuánto sigue
      puesto; «Deshacer» quita lo que siga puesto de esa marca.
    Qué aplica, qué falta y qué cuenta lo dice el servicio, que solo rellena lo que falta y solo quita lo puesto a
    mano: repetir no hace nada. Si no ha cambiado nada se avisa en amarillo con su porqué (`resultText`). La tira de una
    vía dice «marcado a mano» en esas celdas.
  - **Un parte** es de un equipo de construcción (de `mto-resources`), una fecha y un turno, y de un paquete
    de los del equipo: el alta solo ofrece esos. Solo un borrador se edita (`production-write`): sus datos
    (merge-patch con la versión), quién trabajó (la lista entera, horas de 0 a 24, nunca vacía) y sus líneas.
    Se envía con confirmación; uno enviado se aprueba o se rechaza con su motivo, que lo devuelve a borrador
    (`production-supervise` **y** `production-write`); borrar un borrador pide `production-delete`. Lo que el
    estado no admite es el 409 `RPT-001`, y un parte de un equipo ajeno, el 403 `SCP-403`, que no es «sin
    permiso».
  - **Los vehículos de un parte** (`vehicles [{vehicleId, code, name}]`; sin la clave, ninguno) se ven siempre,
    con su código y su nombre, o `#código` sin él. En un borrador, con `production-write`, «Vehículos» abre su
    diálogo (`VehiclesModal`): se eligen entre la flota activa de `mto-production` (`GET /vehicles?active=true`),
    viaja la lista entera (`PUT /daily-reports/{id}/vehicles`), que puede ir vacía y lleva 20 como mucho
    (comprobado antes de llamar), y la ficha pinta el parte que devuelve el servicio; un rechazo se dice con el
    diálogo abierto. Si la flota responde 404 (un servicio anterior), el botón no se ofrece.
  - **Registrar avance** elige una actividad activa y una vía del paquete del parte, y según sobre qué se
    mide, varios elementos de una vez (una unidad cada uno; se ofrecen todos los de la vía, pedidos página a página) o
    unos metros de un cantón (mayores que cero, 9 enteros y 3 decimales). Sobre un cantón se puede decir además
    **entre qué KP se tendió** («Desde KP» y «Hasta KP», `fromKp`/`toKp`, opcionales): los dos o ninguno, con signo y
    distintos (`stretchErrors`), y con el tramo dicho los metros pueden ir vacíos, que los pone el servicio (son su
    distancia). Que caiga dentro del cantón lo dice el servicio (409 `PRG-001`). La línea lo enseña («Cantón C-01 · KP
    … a …»), y con ello el mapa pinta cada vano con lo que de verdad tiene tendido. Que ya esté hecho, que no le aplique o que pase de la longitud lo dice el servicio
    (409 `PRG-001`), con el diálogo abierto. El orden de montaje avisa y no bloquea: la línea se guarda y su
    `warning` se dice en un aviso amarillo. Quitar una línea es `production-write`.
  - **El material gastado** se apunta en el borrador (`AddMaterialModal`, con `stock-read` para buscar el
    material y el almacén en `mto-stock`; la cantidad, mayor que cero, 13 enteros y 6 decimales, sin pasar por
    coma flotante) y **sale del almacén al enviar el parte**. Cada línea dice cómo fue su salida
    (`MATERIAL_SYNC_STATUS`: pendiente, en el almacén, sin respuesta o rechazada, con el motivo del almacén en
    el tooltip). Una que seguro no salió (pendiente o rechazada; la que se quedó sin respuesta no, porque pudo salir) se quita
    de un borrador (`isRemovableMaterial`), y una que aún no ha salido se vuelve a pedir
    con «Sincronizar» en un parte enviado o aprobado (`isSyncableMaterial`), las dos con `production-write`; lo
    que ya salió no ofrece nada. El almacén se nombra pidiéndolo a `mto-stock` (`useStockNames`); sin
    `stock-read`, `#id`. Si al sincronizar el almacén sigue sin
    hacer la salida (el servicio responde 200 igual), se avisa en amarillo con su motivo, no como hecho. El envío del
    parte nunca falla por su material.
  - **Cada tramo de tendido dice su sistema, y cada actividad de tendido, a cuáles aplica** (`WIRE_SYSTEM`: catenaria
    flexible, tranviaria o rígida, feeder o retorno; `system` de un tramo y `wireSystems` de una actividad). Sirve
    para una obra de metro, donde la rígida no lleva sustentador ni péndolas y el feeder y el retorno van por tramos
    propios. El editor de un cantón lo elige («Sistema»): en el alta viaja si no es el de siempre (flexible, que pone
    el servicio) y al modificar, solo si es otro; con avance registrado el servicio no lo cambia (409 `PRG-001`).
    «Registrar avance» ofrece solo los tramos del sistema de la actividad (`appliesToWireRun`), y el catálogo dice en
    «Aplica a» los sistemas de una actividad de tendido. Un tramo o una actividad que no lo dicen (un servicio
    anterior) son los de siempre: flexible, y vale para todos. El mapa dibuja cada vano como es (`spanShape`: la
    rígida, una barra; la tranviaria, solo el hilo de contacto) y un soporte de rígida (`pole.rigid`) colgado del
    techo, sin poste ni ménsula. Qué aplica a qué lo decide el servicio.
  - **Cantones, planificación y actividades** se escriben con `production-supervise` **y** `production-write`
    (borrar un cantón y quitar un objetivo, con `production-delete`). Un cantón no cambia de vía; sin longitud
    el servicio pone la distancia entre sus kp. La propuesta desde los anclajes la calcula el servicio con el
    diseño del OCS (los anclajes de la catenaria, los solapes, el máximo de 1.400 m) y no guarda nada: cada uno
    se da de alta con su botón, y el que trae `warning` se marca «Revisar» con su motivo. Cada propuesto dice su
    sistema (`system`; sin él, flexible) y se da de alta con él (`wireRunFromProposal`): los tramos de rígida los
    saca el servicio de sus soportes, de solape a solape, y lo que va con poste es del «Sistema» que se elija en el
    diálogo, que viaja como `system` (`proposalSystem`: flexible, el de siempre, no viaja; sin código de anclaje solo
    se ofrecen flexible y tranviaria, que es lo que el servicio admite; con él, todos). Un objetivo es de un paquete y una actividad, con su fin no anterior a su inicio.
    De una actividad solo cambian su nombre, su orden, su peso y si está activa.
- **Puestos y perfiles se calcula en `mto-resources` al pedirlo** (`recursos/discrepancias`, con
  `resources-read`): dónde no casan el perfil de puesto de Keycloak y la categoría de la ficha, en cuatro
  secciones («Con otro perfil», «Con varios perfiles», «Sin perfil de puesto», «Con perfil y sin ficha»),
  cada persona con el enlace a su ficha y «Nada» en una sección vacía. Si el servicio manda
  `withoutActiveUser`, una quinta, «Sin usuario activo», con su motivo («El usuario no existe», «Usuario
  desactivado», o tal cual uno que no se conoce); sin la clave (un servicio anterior), no sale. Si Keycloak no responde (503
  `KCK-503`), se dice en la pantalla con «Reintentar» y sin aviso aparte; «Actualizar» lo vuelve a pedir.
  Dice, no arregla.
- **Las plantillas de inspección se mantienen desde su pantalla, y una versión nunca cambia sus
  puntos** (`mantenimiento/plantillas`, el port de `InspectionTemplatesView`). Una plantilla está
  versionada por tipo de activo, con una activa por tipo como mucho; una inspección copia los puntos de
  la activa al crearse, y las ya creadas no cambian.
  - Quien lee (`maintenance-read`) ve la activa de cada tipo de activo (los cuatro, tengan versiones o
    no; «Sin plantilla activa»), todas las versiones con quién creó cada una, y los puntos de la que
    elija; al abrir, los de la primera activa.
  - Escribir pide `maintenance-supervise` **y** `maintenance-write` (`session.hasAll`), **y que el
    servicio deje**: si alguna versión leída llega sin `lockVersion` (un `mto-maintenance` anterior, que
    no tiene `POST` ni `PATCH`), no se ofrece nada a nadie (`templatesAreWritable`); una lista vacía
    cuenta como escribible. Una versión de un tipo de activo desconocido se lee y no ofrece nada.
  - **`version` es el número de la versión, no el bloqueo.** El bloqueo es `lockVersion`, que viaja
    dentro del parche; `version` no se manda nunca (el `PATCH` lo rechaza con 400 `VAL-001`). Por eso
    estos parches no salen de `buildMergePatch`, que pone `version`.
  - «Nueva versión» (`POST`, JSON) lleva la lista **entera** de puntos en el orden de la pantalla (añadir,
    quitar, subir y bajar; 100 como mucho), sin `orderIndex`, `id` ni `version`, y lo vacío no viaja.
    Parte de la activa del tipo (sin ella, de su versión más alta; sin ninguna, vacía) o de la versión de
    su fila. `replacesVersion` es siempre el número de la **activa del tipo tal como se leyó**, y no viaja
    si no hay. Nace activa y la activa pasa a anterior: lo dice el aviso del diálogo, sin un segundo
    «¿seguro?» («Crear y activar»). Tras crearla, la lista se relee y queda elegida.
  - Antes de llamar (`templateVersionErrors`): el nombre, al menos un punto, y de cada punto su código
    (con la forma del servicio y sin repetir: se marca el repetido, no el primero; no se pasa a
    mayúsculas solo), su texto, y un mínimo y un máximo que sean medidas (con signo, 9 enteros y 3
    decimales, como las de un checklist) y no estén al revés.
  - Los errores del servicio, con el diálogo abierto: `name` en el nombre; `items[i].campo` en el campo
    de la fila `i` (`requiresMeasure`, en su texto); `items` e `items[i]` bajo la lista («Fila 2: …»); lo
    demás, un aviso con su ruta. Un 400 `VAL-001` sin campos y un 409 `CON-001` se avisan sin releer.
  - Renombrar (`PATCH` merge-patch, `{name, lockVersion}`; el mismo nombre se cierra sin llamar) deja el
    diálogo abierto ante un `CON-001` o un `TPL-404`. Activar y desactivar (`{active, lockVersion}`) se
    confirman diciendo qué pasa (la activa pasa a anterior; el tipo se queda sin plantilla y sus
    inspecciones nuevas, sin checklist) y **releen la lista salga bien o no**, porque la confirmación ya
    está cerrada. El 404 `TPL-404` dice que esa versión no existe y pide recargar la lista.
  - Nada se borra, los puntos de una versión no se editan y no hay historial: las versiones lo son.
- **El equipo que exige un tipo de tarea lo cambia quien supervisa** (`TaskTypesPage`, columna «Equipo
  exigido» y su botón «Equipo de …», con `maintenance-supervise` **y** `maintenance-write`):
  `PATCH /task-types/{code}` merge-patch con la versión leída, el equipo como conjunto, quitarlo todo
  viaja a `null` y lo que esta aplicación no conoce se conserva (`taskTypeEquipmentPatch`); una versión
  vieja es el 409 `CON-001` con el diálogo abierto. Que una tarea de ese tipo entre en un turno que no lo
  lleva es el 409 `SHF-001` del servicio.
- **Los equipos de mantenimiento se leen: se crean y se cambian en Recursos > Organigrama.** `TeamsPage` no
  tiene alta ni editor (el `POST` y el `PUT` del servicio son siempre 409 `TEA-001`, que se dice así): la lista
  de cada equipo con sus vehículos (`vehicles [{id, code, main}]`, el principal marcado; sin la clave, el texto
  de siempre), y su fila lleva a su unidad y a su vehículo principal (con `resources-read`). Uno local, de
  antes, se ve como «Local (ya no se usa)». Los desplegables de equipo de un trabajo (una orden, asignarla, un
  turno, la orden correctiva de una inspección; `TeamSelect`) ofrecen solo los activos de `mto-resources`
  (`isAssignableTeam`), y el que ya tenía el campo se ve aunque ya no se ofrezca.
- **La persona de una orden y la de una tarea son el usuario de alguien activo de Recursos**
  (`AssignedUserField`, en el editor de la orden, al asignarla y en el editor de una tarea): con
  `resources-read` se elige entre las personas activas con usuario y viaja su usuario; quien tiene el usuario
  desactivado en Keycloak (`userEnabled: false`) no se ofrece, y quien no lo dice, sí; lo leído se ve y se
  conserva aunque no se encuentre; sin `resources-read`, el texto de siempre. Si no lo es, o su usuario está
  desactivado, el 400 `VAL-001` del servicio, cuyo detalle empieza por `assignedUser:`, cae en su campo con el
  diálogo abierto (`assignedUserSaveErrors`). En una tarea, vacía es nadie: el jefe del equipo solo lo pone
  el servicio en una orden.
- **Un turno no se inicia sin su jefe y 2 linemen** (`hasCrewToStart`): «Iniciar» no se puede pulsar y la ficha
  dice por qué («El turno necesita su jefe y de 2 a 6 linemen»); si aun así llega, el 409 `SHF-001` de siempre.
- **La dotación, los vehículos y los instrumentos de un turno son de `mto-resources`.** Con
  `resources-read` se eligen allí (el jefe, cualquiera menos un operario; el supervisor, de supervisor
  para arriba; los linemen, operarios o jefes de equipo; los vehículos, disponibles; los instrumentos,
  activos, y uno con la calibración caducada hoy se ofrece marcado, porque cuenta la fecha del turno);
  en el alta lo vacío no viaja y la dotación y los vehículos los copia el servicio del equipo; al
  modificar, linemen, vehículos e instrumentos son conjuntos y quitarlos todos viaja a `null`. Sin
  `resources-read` se leen (`crewText`) y no viajan. Lo demás es el 409 `SHF-001` del servicio (también
  nada caducado a la fecha del turno y, al iniciar, un conductor habilitado distinto por vehículo
  autopropulsado), y `CRW-404`/`FLT-404`/`MSI-404` lo que aún no ha llegado por evento. La ficha enseña
  los instrumentos con su calibración, y el parte, los suyos (`instruments`, o los del turno que trae).
  Cerrar dice dónde queda cada vehículo (un
  sitio que alcanza por su movilidad, una vía y su kp, o un texto): solo viaja lo rellenado
  (`parkingsRequest`), lo evidente se dice en su fila antes de llamar (`parkingRowError`) y un error del
  servicio sobre `parkings[i]` cae en la fila de la que salió.
- **Generar tareas de verdad va con `Prefer: respond-async, wait=5`** (`startTaskGeneration`, con
  `apiFetch({prefer, withStatus})`). Un 200 es lo de siempre; un 202 trae la operación, que el diálogo
  sigue (`useFollowGeneration`) por su id, nunca por su `Location`: al terminar bien dice lo mismo que la
  llamada síncrona y relee las tareas; si falla, su error (`operationError`; `OPS-410` es una abandonada)
  con el diálogo abierto; cerrarlo deja de seguirla y avisa de que continúa en el servicio. Mientras la
  sigue, «Añadir qué generar», «Previsualizar» y «Generar» quedan deshabilitados, como en el backoffice. Si
  la operación ya no existe (404: el servicio la purgó), deja de preguntar, lo dice una vez, relee las
  tareas y el diálogo sigue abierto y utilizable; cualquier otro fallo al preguntar se reintenta. El 429
  `OPS-429` dice cuándo reintentar. La previsualización sigue siendo síncrona.
- **La campana y la bandeja son de la persona, y a quién va cada aviso lo decide el servicio con el
  token.** Aquí no se filtra por nadie ni se cuenta nada.
  - La campana sale solo con `notification-inbox` (un rol de realm no la da). Pide el contador al
    entrar y cada 30 s, y un fallo deja el número como estaba sin avisar (`meta: {notifyError:
    false}`): cada 30 s y en cada pantalla, un aviso sería ruido. El número es el del servicio,
    acotado (`capped` → «100+»).
  - La bandeja abre con las no leídas (`unread=true`), porque el servicio no ordena por el estado de
    lectura. Abrir una (la flecha o un doble clic) la marca **antes** de seguir su enlace; una leída
    no se vuelve a marcar, y un 404 `NTF-404` (ya no es tuya) se avisa y no abre nada. Marcar relee
    la bandeja y la campana sin esperarlas.
  - «Marcar todas como leídas» es `POST /inbox/read-all`, que llega hasta la más reciente visible, no
    hasta ahora.
  - El enlace es una ruta de esta aplicación que ponen las reglas del servicio; `notificationTarget`
    aplica la regla de los enlaces de arriba. El registro y los accesos toman al entrar los filtros
    que llegan en la URL (`/actividad?category=…`, `/actividad/accesos?username=…`) e ignoran lo que
    no conocen.
- **Los accesos tienen su permiso aparte, y el registro nunca los enseña.** `actividad/accesos` pide
  `notification-access-read`, que no viene con `notification-activity-read` ni al revés, porque un
  acceso lleva usuario e IP.
  - El registro no ofrece `ACCESS` como categoría, y `searchActivity` la rechaza antes de llamar (el
    servicio responde 400). La línea del registro de una notificación de un acceso no se ofrece: sería
    un 404 `ACT-404`.
  - Una IP se busca completa: `searchAccess` rechaza la que no es un literal IPv4 o IPv6, y la
    pantalla no pide nada mientras se escribe.
  - Los tipos, los orígenes y los sujetos se escriben enteros y se comparan en el servicio: el
    catálogo de tipos es suyo y aquí no se copia. Lo fundido solo viaja como `includeSuperseded=true`
    cuando se pide.
- **El detalle de una línea del registro se pide a su línea**: la lista no trae el `payload` y
  `GET /activity/{id}` sí; el de un acceso viene en su fila. Se enseña tal cual, clave a clave,
  ordenado y como texto: aquí no se interpreta nada.
- **Las listas de `mto-notification` desempatan con lo que el servicio deja ordenar**: la bandeja y las
  entregas de la administración por `createdAt,desc`, porque no admiten el id, y el registro y los
  accesos por `seq,desc`. Un `sort` desconocido es un 400 `REQ-400`.
- **La administración de notificaciones es la de `mto-notification`, y lo que admite cada cosa lo dice
  el servicio.** `notificaciones/administracion`, con `notification-admin` (un rol de realm no la abre;
  la llevan `mto-notification-admin` y `mto-ops`). En el menú cuelga de «Notificaciones», el grupo de la
  bandeja; quien solo tiene una de las dos ve esa, como enlace suelto. Cinco pestañas en `LazyTabs`: cada una pide sus datos la primera vez que se abre y con su
  «Actualizar», sin sondeo; al entrar solo se piden las fuentes.
  - **Fuentes** (`GET /admin/sources`): el inbox por fuente y estado, el lector de Keycloak (hasta dónde
    leyó, quién lo tiene arrendado, su último error), las ráfagas abiertas y las entregas por estado. Las
    cifras son del servicio; un estado de entrega nuevo se enseña con su clave, detrás de los conocidos.
    Un fallo se avisa y deja el resumen y las tablas vacíos.
  - **Mensajes muertos (DLQ)** (`GET /admin/dead-letters`): `messages: null` es «Sin cola en el broker»,
    y `enabled: false`, RabbitMQ apagado en el despliegue, que se dice sin tabla ni acciones. «Mirar» y
    «Reprocesar» se ofrecen solo donde hay mensajes (`hasMessages`): sin cola sería el 409 `SRC-409`.
    «Mirar» pide los primeros 20 (`?max=20`) y enseña lo que hay, nunca el cuerpo; si falla, se avisa y no
    se abre nada, y al cerrar no se relee nada. «Reprocesar» (`POST …/reprocess?max=`, sin cuerpo) dice en
    su diálogo qué va a pasar, pide de 1 a 100 (20 de partida; fuera de rango o vacío no se llama), enseña
    en el mismo diálogo el resultado (pedidos, sacados, procesados, duplicados, fallidos, cuántos quedan,
    por qué paró y qué fue de cada mensaje) y relee las colas; un error se dice con el diálogo abierto, sin
    releer. Nada lo repite solo.
  - **Entregas** (`GET /admin/deliveries`): paginadas (50), filtradas (estado, canal escrito entero y
    notificación por su id) y ordenadas en el servicio; lo que no se filtra no viaja. Un id de
    notificación a medias no pide nada: el campo se marca y la lista sigue con el último filtro bien
    formado (`isUuid`). «Reintentar» solo en una fallida o una omitida (`canRetryDelivery`, copiado del
    servicio; lo demás, también un estado desconocido, sería su 409 `DLV-409`), sin confirmación, y la
    lista se relee salga bien o no.
  - **Reglas** (`GET /admin/rules`): de solo lectura (se cambian en el YAML del servicio), enteras, con
    filtro local sin mayúsculas ni tildes. Sin gravedad, «La del evento»; el freno, «Uno cada 30 min por
    …», con la duración ISO en días, horas y minutos, o tal cual si no se sabe leer.
  - **Avisos manuales**: no pide nada al abrirse. El correo de prueba (`POST /admin/test-email {to}`,
    202) exige una dirección con forma de email, sin confirmación; el aviso general
    (`POST /admin/broadcasts`, 201; su `Location` no se usa) ofrece solo lo que el servicio acepta (las
    cuatro clases de audiencia, una por línea como `CLASE:clave`; los dos canales; las tres gravedades),
    comprueba lo evidente antes de llamar (título, al menos una audiencia bien formada con la regla del
    servicio, al menos un canal, un enlace que la bandeja sepa seguir) y **se confirma antes de enviarse**,
    diciendo a quién va y por dónde: llega a personas de verdad. Lo vacío no viaja, las audiencias van sin
    repetir y los canales en el orden `inbox`, `email`. Los errores del servicio van a su campo
    (`audiences[0]`, al de las audiencias), con el diálogo abierto; tras enviar, las entregas se releen si
    su pestaña ya se abrió, y la pestaña dice lo último enviado.
  - Sus códigos se dicen por lo que son, sin pedir recargar: `DLV-404`, `DLV-409`, `SRC-404`, `SRC-409`
    (con el detalle del servicio), `SRC-503` y `NTF-422` (con su detalle).
- **Un trabajo se lanza y se sigue; no se espera.**
  - Lanzar responde 202 con el trabajo, o 429 con el trabajo ya rechazado y un `Retry-After`
    (`rejectedJobOf`): se apunta como rechazado y el aviso dice cuándo reintentar, no es un fallo.
  - La lista es la del servicio (`GET /jobs`, sin `sort`: ordena él). Se vuelve a pedir cada 2 s
    mientras haya en la página algo sin terminar o un trabajo de la pestaña en curso; los de la
    pestaña que no estén en la página se piden a su familia en la misma vuelta (`useJobList`).
  - Un fallo del sondeo no se avisa cada 2 s (`meta: {notifyError: false}`): se enseña fijo encima de
    la tabla mientras el último intento falle.
  - `sessionJobs` solo guarda la etiqueta con la que la pestaña lanzó cada trabajo y su último
    estado, para pintarla encima y avisar una vez cuando termina. Recargar la pierde, como el token.
  - Las filas no traen los errores por elemento: «Errores» los pide al detalle. Un tipo desconocido
    no tiene familia (ni detalle ni descarga) y un estado desconocido cuenta como terminado.
  - El fichero se pide por familia e id con el token (`downloadJobFile`); nunca el `downloadUrl` ni el
    `Location` del servicio. Una exportación se descarga `COMPLETED`; una importación también
    `COMPLETED_WITH_ERRORS`, porque su fichero es el informe. Un 410 pide relanzar el trabajo.
- **Cómo se prepara una importación y qué trae una exportación lo dice el servicio**, como en el
  backoffice, con la misma definición con la que lee o escribe; aquí no se copia ninguna columna.
  - Cada tarjeta de importación ofrece su plantilla («¿Cómo se prepara el fichero?», «Plantilla
    (.xlsx)»; `downloadImportTemplate`, `GET /{familia}/jobs/import/template`, con `config-read`): un
    libro con una hoja de instrucciones (los pasos, las reglas, las hojas en el orden en que se cargan y
    sus columnas con su formato y un ejemplo) y las hojas que lee el importador con su cabecera. Se
    descarga con el token, como cualquier fichero, y su fallo se avisa.
  - El formato de exportar se elige por su título, con lo que es debajo de cada opción y del campo, y
    «Qué contiene «…»» abre su detalle (`ExportFormatPopover`, `GET /profiles/jobs/export/formats`, una
    vez por pantalla): la cabecera en el verde de la barra, el fichero en etiquetas (CSV, el separador,
    la codificación, la cabecera, el `N/A`), las columnas en orden en una tabla (qué es y un ejemplo), el
    orden de las filas, cómo empieza el fichero en un recuadro oscuro que se desplaza en horizontal, y
    sus notas.
  - Se abre al pasar el ratón por el botón (y se cierra al salir, con un momento para llegar al
    recuadro), al enfocarlo con el teclado (y se cierra al salir de él) y al tocarlo, que lo deja fijo
    hasta tocarlo otra vez, tocar fuera o Escape; pulsarlo con el ratón también lo fija. Un dedo no
    «pasa por encima» (`pointerType`). Va en un portal, por encima de todo: debajo del botón o encima si
    no cabe, nunca más ancho que la pantalla ni más alto que lo que queda de ella (el cuerpo se
    desplaza), y en un recuadro estrecho el ejemplo de cada columna va bajo su nombre (una consulta de
    contenedor, `styles/app.css`). Si el servicio no dice los formatos, se eligen por su nombre de
    siempre, se dice en la tarjeta sin aviso y se exporta igual.
- **Un usuario se modifica con lo que cambió, y la lista se pide como la pide Keycloak.**
  - El `PUT` de `mto-users` es parcial: `null` no toca, `''` vacía, y los atributos van enteros o no
    van (`changedUserRequest`, contra lo leído). El nombre de usuario y `enabled` no viajan nunca
    (activar tiene su `PATCH`). Sin cambios no se llama.
  - La lista pide cada página con `first`/`max` (50; el servicio no da más de 200) y trae el total
    en la misma respuesta. No se ordena, porque la API no ordena.
  - La búsqueda y el atributo se excluyen, porque el servicio los rechaza juntos (`SEARCH-400`):
    escribir en uno deshabilita el otro, y si los dos llegaran con texto, `listFilter` manda solo la
    búsqueda. Un atributo mal formado no pide nada. Si la lista necesita orden u otro filtro, se pide
    en `mto-users`, no se arregla aquí.
- **En la ficha, asignar y quitar pintan lo que devuelve el servicio.**
  - Perfiles, roles, activar y modificar dejan en la caché la respuesta, que `mto-users` relee de
    Keycloak antes de contestar, y no se vuelve a pedir. Un perfil es un rol de realm, así que
    cambiarlo relee la pestaña de roles (si se abrió).
  - Lo demás se relee: las sesiones y las credenciales tras cualquier cierre, salga bien o no; la
    cabecera y las credenciales tras fijar una contraseña (Keycloak añade «Cambiar la contraseña»); y
    la cabecera, la lista y las sesiones tras «sacar a la persona».
  - La cabecera (`['users', 'user', id]`) no es prefijo de sus pestañas: releerla no relee lo pintado.
- **Las pestañas de una ficha piden sus datos al abrirse** (`LazyTabs`), nunca con las `Tabs` de
  Mantine tal cual: montan todas a la vez y, en el navegador, reelegir una vuelve a pedirlo. Una
  pestaña sin abrir no tiene consulta, así que releer no la pide.
- **«Sacar a la persona» son tres llamadas en ese orden, y no se funden en una.** `takeOut` hace
  `PATCH /enabled {false}`, `DELETE /sessions` y `DELETE /offline-sessions`, para en el primer fallo y
  devuelve lo hecho y el paso que falló, que el aviso dice con su «Referencia». El botón pide
  `users-write` **y** `users-sessions-write`.
- **Sobre una cuenta de servicio y sobre uno mismo no se ofrece lo que `mto-users` rechaza**
  (`TargetUserPolicy` allí; `targetLimits` aquí, que se aplica **además** del permiso de la sesión).
  - Una cuenta de servicio es la que el servicio dice con `serviceAccount: true` (`isServiceAccount`);
    una respuesta sin la clave, de un servicio anterior, no lo es: aquí no se adivina por el nombre. Solo
    se lee: su fila lleva la insignia «Cuenta de servicio» junto al usuario y solo ofrece abrir la ficha
    (el botón y el doble clic); su ficha lo dice («Cuenta de servicio: solo lectura…») y no ofrece
    modificar, activar ni desactivar, contraseña, correo de acciones, «sacar a la persona» ni borrar, y
    sus cuatro pestañas se leen sin asignar ni quitar perfiles o roles, sin cerrar sesiones y sin quitar
    credenciales. Todo sería un 403 `USR-SVC-403`.
  - Uno mismo es el usuario cuyo `id` es el `sub` del access token (`isSelf`, con `session.userId`),
    nunca el nombre de usuario. Ni su fila ni su ficha ofrecen desactivar ni borrar, la ficha tampoco
    «sacar a la persona» (su primer paso es desactivar), y sus pestañas de perfiles y de roles se leen,
    con una línea que lo dice («Nadie cambia sus propios permisos…»): sería un 403 `USR-SELF-403`.
    Modificar sus datos, volver a activarse, la contraseña, el correo de acciones, cerrar sus sesiones
    y quitar una credencial siguen como siempre.
  - En el alta, un nombre que empiece por `service-account-` (sin distinguir mayúsculas,
    `isReservedUsername`) se rechaza en su campo antes de llamar.
  - Los dos códigos no son «no tienes permiso» y recargar no los arregla: `USR-SVC-403` es «Una cuenta
    de servicio no se modifica desde aquí.» y `USR-SELF-403`, «Nadie cambia sus propios permisos ni se
    saca a sí mismo: tiene que hacerlo otra persona.», los dos con el detalle del servicio y con el
    diálogo o la pantalla como estaban.
- **El correo de acciones ofrece lo que el servicio va a aceptar.** `mto-users` pide `users-write`
  para mandarlo y, si lleva una acción que pone una credencial (`UPDATE_PASSWORD` o `CONFIGURE_TOTP`,
  `touchesCredentials`), además `users-password-reset` (403 `AUTH-403`): un enlace así es restablecer la
  credencial por correo. El botón sigue pidiendo `users-write`; el diálogo ofrece esas dos solo con los
  dos permisos (`actionsEmailOptions`, `session.hasAll`), lo dice en la ayuda del campo a quien no los
  tiene, y no marca nada de partida. Si aun así llega el 403, se avisa como cualquier otro, con el
  diálogo abierto. El alta de un usuario no cambia: sus acciones al entrar no mandan correo.
- **Una ficha que no existe se dice una vez y vuelve a su lista.** La consulta lleva
  `meta.notFoundMessage` («No existe el usuario …»), que `queryClient.js` usa con un 404 en vez del
  aviso genérico. Un id con «:» (los federados) va codificado en la ruta y en la llamada.
- **La configuración del entorno llega en tiempo de ejecución** (`/config.json`): una imagen vale
  para todos los entornos. Nada de `VITE_*`; la base de la API es siempre `/api`.
- **Un servicio nuevo (por ejemplo `mto-resources`) se añade en un solo sitio por pieza**: su entrada en
  `api/services.js` (de ahí salen permisos, audiencias y sondas), su módulo en `api/` y `features/`,
  sus rutas en `routeTable.js`; en la plataforma, su ruta en el gateway y su audience mapper en el
  cliente `mto-frontend` (`check_realm_consistency.py` exige todas las audiencias en todo cliente de
  login). Uno sin pantallas aquí, como `mto-field` (gRPC, sin gateway), solo pone su audiencia en
  `AUDIENCE_ONLY`, para que Inicio la espere. Ninguna lista de servicios se escribe a mano en más de un
  sitio.
- **Todo lo local es npm o Node**: nada de bash ni de variables en línea en los scripts de
  `package.json`; los `.sh` solo viven dentro de la imagen y van fijados a LF (`.gitattributes`). Las
  configuraciones de `.run/` llaman a scripts que existen (`app.test.js`).

### Tests

Una capa por fichero; se añaden casos, no ficheros (salvo la vista, que va un fichero por módulo).
Todo corre en Node con Vitest y jsdom, sin Docker:

- `src/test/clientLayer.test.js` — `api/` contra el gateway simulado con **MSW** (`server.use` en
  cada caso). El único manejador por defecto (`server.js`, el de todos los ficheros) es el contador
  de la campana, que pide toda pantalla de quien tiene `notification-inbox`: nada sin leer. Cada fase
  añade el bloque de contratos de su servicio.
- `src/test/securityLayer.test.js` — `auth/`.
- `src/test/viewLayer.<módulo>.test.jsx` (`shell`, `catalogues`, `infrastructure`, `jobs`, `users`,
  `stock`, `maintenance`, `notifications`, `resources`, `production`) —
  las pantallas con la tabla de rutas real (`renderRoute(path, {session})` en `render.jsx`, con
  `createMemoryRouter` y Mantine en `env="test"`). Las sesiones se hacen con `loginAs(usuarioDeDesarrollo)` o
  `sessionWith([permisos])` (`session.js`): un token sin firmar que pasa por el mapeo real. Los casos
  son los de `ViewLayerTest` del backoffice, portados por fase. Se busca por rol y nombre
  (`getByRole('button', {name: 'Nuevo'})`). Lo que se sondea (los trabajos) corre con el reloj falso
  que avanza solo (`vi.useFakeTimers({shouldAdvanceTime: true})`): cada vuelta es
  `advanceTimersByTimeAsync(2000)` dentro de `act`, y `renderRoute` le pasa ese reloj a user-event.
  Un `Textarea` con `autosize` no se usa: Mantine lee `document.fonts`, que jsdom no tiene (se pone
  `rows` y `resize`, como en el alta múltiple de catálogos).
- `src/test/app.test.js` — licencias, paridad de rutas y enlaces, configuración, nginx y el proxy de
  Vite, `.run/`.

El mapa cartográfico se prueba con el núcleo de Leaflet de verdad: jsdom no tiene `canvas` y el núcleo dibuja
entonces los postes en SVG, y como tampoco da tamaño a nada, el caso se lo da al contenedor (`clientWidth` y
`clientHeight`). Las cuentas del modelo, aparte y sin pantalla, en `viewLayer.infrastructure`.

`setup.js` hace fallar el test que llame a algo sin manejador (`onUnhandledFrame` de MSW 3; la opción
`onUnhandledRequest` ya no existe) y limpia avisos, sesión caducada, almacenamiento y `configureHttp`
tras cada caso. `e2e/` (Playwright) recorre cada fase contra la plataforma real: en local con `npm run
e2e`, y en el CI en el job `e2e`, que levanta la plataforma entera con `mto-platform/scripts/e2e.sh` (la
imagen de este commit construida desde el checkout, la publicada de cada hermano) y lo corre con
`CI=true` (más margen, `forbidOnly`, sin reintentos). `e2e/api.js` pone por la API lo que una prueba
necesita y no recorre en pantalla (un token del password grant local, y `/api` por el origen de la
SPA): así valen en una plataforma recién levantada. `coexistence.spec.js` salta al backoffice y vuelve,
con la misma ruta, su filtro y el mismo SSO (también el organigrama), e `infrastructure.spec.js` dibuja
el esquema de su vía con un perfil y su ménsula en las dos aplicaciones, abre la ficha de ese perfil (elegidos su paquete y
su vía en la SPA) en las dos, y da de alta en pantalla un
punto de acceso en una vía de usar y tirar que sale en la lista de las dos aplicaciones. También pone por la API una vía con
un perfil y un punto de acceso: «Borrar» no la borra y avisa de qué cuelga, y «Borrar la vía entera», con su nombre
escrito, se la lleva con todo lo suyo (solo en la SPA). Y una vía con tres perfiles con coordenadas, puestos por la
API, se dibuja en el mapa cartográfico de las dos aplicaciones, con «3 de 3 postes» en su lista (se salta si el
`mto-configuration` levantado no tiene todavía `GET /tracks/map`). `resources.spec.js` crea un
equipo con la regla de 2 a 6, un modelo bivial 9A y un vehículo puesto en vía que sale en el tablero, y
lleva un equipo de `mto-resources` a un turno de mantenimiento que, al cerrarse, deja su vehículo
aparcado como del turno en `mto-resources` (`expect.poll`, porque llega por evento); usa códigos E2E,
nunca `A` ni `B`, y lo desactiva o retira todo al acabar. Su vehículo bivial se pone en vía por un punto
de acceso de su vía, que da de alta `config.responsable` por la API y llega a `mto-resources` por evento
(`expect.poll`), y su ficha lo nombra. El jefe de ese turno lleva la habilitación
`RR-OPERATOR` (la que exige su vehículo bivial para iniciarlo), y su ficha enseña sus cualificaciones y
da de alta otra en pantalla. Además da de alta en pantalla una ausencia de una persona sin turno y espera
(`expect.poll`) a que mantenimiento, cuando le llega, no la deje en un turno de esas fechas (409 `SHF-001`;
mientras no llega, el turno de prueba se cancela en el acto); abre una reparación «ahora» que deja el
vehículo «En reparación» y lo devuelve a «Operativo» al cerrarla; y abre puestos y perfiles con sus
secciones. Quien dirige un equipo lleva un usuario de usar y tirar, dado de alta por `mto-users` (`createRealmUser`
en `e2e/api.js`) y borrado al acabar, nunca el de un usuario de desarrollo (el ámbito por EP de mantenimiento
limita a la persona del token, y esos usuarios nuevos no entran nunca), y cada equipo nace con su vehículo, que
no comparte con otro equipo activo; lo mismo el equipo de construcción de `production.spec.js` y el del turno de
`maintenance.spec.js`, que sin su jefe y sus 2 linemen no se inicia. Ese fichero mira además el panel y el mapa de mantenimiento de
su vía, con un poste puesto por la API: el paquete y la vía salen por su nombre en las dos aplicaciones, y también en lo que
responde mantenimiento, adonde llegan por evento (`expect.poll`). Nada de esto afirma lo que solo hace un
servicio nuevo: en el CI corren las imágenes publicadas de los hermanos. `production.spec.js` pone por la API una vía con
tres perfiles anclada en sus extremos, un equipo de construcción (y su departamento, que la plataforma no trae) y
un material con existencias, espera a que lleguen a `mto-production` por evento (`expect.poll`) y recorre en
pantalla el parte entero: propone y da de alta el cantón de la vía, crea el parte del equipo, registra avance sobre
dos perfiles y metros sobre el cantón, apunta el material, lo envía y lo aprueba; comprueba que el material salió de
`mto-stock`, el panel y la tira de la vía, y la misma vía y la ficha del parte en el backoffice. Un segundo caso recorre una vía de metro del mismo paquete: dos soportes de catenaria rígida (su tipo de soporte, `OCR SUPPORT`), un tramo de carril conductor dado de alta en pantalla con su sistema, un parte de noche con el montaje de los soportes y de las barras (una actividad de la flexible no ofrece ese tramo), y el mapa con los soportes colgados y la barra en las dos aplicaciones. En esa vía van además un tramo de feeder y otro de retorno, y en una tercera vía, de dos postes, uno de catenaria tranviaria: cada actividad de tendido ofrece solo los tramos de su sistema, el feeder y el retorno no dan estado al vano, y el mapa dibuja la tranviaria sin sustentador ni péndolas, también en el backoffice. Otro mira el panel de la obra de ese paquete, por su nombre y con el mismo avance que `GET /progress`, baja su PDF y va al mapa de su vía (se salta si el `mto-production` levantado no tiene todavía `/progress/dashboard`). Otro marca a mano, en esa vía de tranvía, un poste
en su casilla y el resto de la actividad al 100 %, y lo deshace (se salta si el `mto-production` levantado no tiene todavía
`/progress/markings`). Su parte, aprobado,
no se borra: queda con el código de su pasada; su material y su almacén se retiran al acabar. El CI construye además la imagen y la prueba de humo
(`/config.json`, la CSP, el fallback de la SPA, el 503 con `Retry-After` sin gateway, el 504 sin él con
un gateway que recibe la petición y cierra sin contestar, y que sin su configuración no arranca).
