import {P} from '../auth/permissions.js'

/**
 * Las rutas de la aplicacion son EXACTAMENTE las del backoffice: mto-notification enlaza a ellas en
 * sus avisos (/mantenimiento/ordenes/{id}, /usuarios/{id}, /actividad?category=...) y el correo las
 * hace absolutas, y «Abrir en el backoffice» de la barra lleva a la misma ruta en el backoffice. Cada
 * una tiene su permiso y su pantalla.
 *
 * Cada entrada:
 * - path: la ruta, sin barra inicial (las literales ganan a las de parametro: usuarios/perfiles a
 *   usuarios/:userId);
 * - title: el titulo de la pantalla;
 * - page: la clave de su pantalla en app/pages.js;
 * - requires: los permisos que hacen falta, todos (experiencia de usuario: manda el 403 del servicio);
 * - menu: si sale en el menu, con su grupo, su orden (el @Menu del backoffice), su icono y, si cambia,
 *   su etiqueta.
 */

export const MENU_GROUPS = Object.freeze({
    infraestructura: {label: 'Infraestructura', icon: 'infrastructure'},
    usuarios: {label: 'Usuarios', icon: 'users'},
    almacen: {label: 'Almacén', icon: 'warehouse'},
    mantenimiento: {label: 'Mantenimiento', icon: 'maintenance'},
    recursos: {label: 'Recursos', icon: 'resources'},
    produccion: {label: 'Producción', icon: 'production'},
    notificaciones: {label: 'Notificaciones', icon: 'notifications'},
    actividad: {label: 'Actividad', icon: 'activity'},
})

const CONFIG = [P.CONFIG_READ]
const USERS = [P.USERS_READ]
const STOCK = [P.STOCK_READ]
const MAINTENANCE = [P.MAINTENANCE_READ]
const RESOURCES = [P.RESOURCES_READ]
const PRODUCTION = [P.PRODUCTION_READ]
const PRODUCTION_SUPERVISION = [P.PRODUCTION_READ, P.PRODUCTION_SUPERVISE, P.PRODUCTION_WRITE]

export const ROUTES = Object.freeze([
    {path: '', title: 'Inicio', page: 'home', menu: {order: 0, icon: 'home'}},

    {path: 'catalogos/:resource', title: 'Catálogos', page: 'catalogues', requires: CONFIG},

    {path: 'infraestructura/paquetes', title: 'Paquetes de ejecución', page: 'executionPackages', requires: CONFIG, menu: {group: 'infraestructura', order: 10, icon: 'packages'}},
    {path: 'infraestructura/estaciones', title: 'Estaciones', page: 'stations', requires: CONFIG, menu: {group: 'infraestructura', order: 11, icon: 'stations'}},
    {path: 'infraestructura/vias', title: 'Vías', page: 'tracks', requires: CONFIG, menu: {group: 'infraestructura', order: 12, icon: 'tracks'}},
    {path: 'infraestructura/perfiles', title: 'Perfiles', page: 'profiles', requires: CONFIG, menu: {group: 'infraestructura', order: 13, icon: 'profiles'}},
    {path: 'infraestructura/seccionadores', title: 'Seccionadores', page: 'disconnectors', requires: CONFIG, menu: {group: 'infraestructura', order: 14, icon: 'disconnectors'}},
    {path: 'infraestructura/aisladores', title: 'Aisladores de sección', page: 'sectionInsulators', requires: CONFIG, menu: {group: 'infraestructura', order: 15, icon: 'insulators'}},
    {path: 'infraestructura/accesos', title: 'Accesos a vía', page: 'trackAccessPoints', requires: CONFIG, menu: {group: 'infraestructura', order: 16, icon: 'accessPoints'}},
    {path: 'infraestructura/mapa', title: 'Mapa', page: 'geoMap', requires: CONFIG, menu: {group: 'infraestructura', order: 17, icon: 'geoMap'}},

    {path: 'trabajos', title: 'Trabajos', page: 'jobs', requires: CONFIG, menu: {order: 30, icon: 'jobs'}},

    {path: 'usuarios', title: 'Usuarios', page: 'users', requires: USERS, menu: {group: 'usuarios', order: 40, icon: 'users'}},
    {path: 'usuarios/perfiles', title: 'Perfiles de usuario', page: 'userProfiles', requires: USERS, menu: {group: 'usuarios', order: 41, icon: 'userProfiles'}},
    {path: 'usuarios/roles', title: 'Roles de cliente', page: 'clientRoles', requires: USERS, menu: {group: 'usuarios', order: 42, icon: 'roles'}},
    {path: 'usuarios/:userId', title: 'Usuario', page: 'user', requires: USERS},

    {path: 'almacen', title: 'Existencias', page: 'stock', requires: STOCK, menu: {group: 'almacen', order: 50, icon: 'warehouse'}},
    {path: 'almacen/materiales', title: 'Materiales', page: 'stockMaterials', requires: STOCK, menu: {group: 'almacen', order: 51, icon: 'materials'}},
    {path: 'almacen/almacenes', title: 'Almacenes', page: 'stockWarehouses', requires: STOCK, menu: {group: 'almacen', order: 52, icon: 'warehouses'}},
    {path: 'almacen/proveedores', title: 'Proveedores', page: 'stockSuppliers', requires: STOCK, menu: {group: 'almacen', order: 53, icon: 'suppliers'}},
    {path: 'almacen/proyectos', title: 'Proyectos', page: 'stockProjects', requires: STOCK, menu: {group: 'almacen', order: 54, icon: 'projects'}},
    {path: 'almacen/movimientos', title: 'Movimientos', page: 'stockMovements', requires: STOCK, menu: {group: 'almacen', order: 55, icon: 'movements'}},
    {path: 'almacen/reservas', title: 'Reservas', page: 'stockReservations', requires: STOCK, menu: {group: 'almacen', order: 56, icon: 'reservations'}},
    {path: 'almacen/conjuntos', title: 'Conjuntos', page: 'stockAssemblies', requires: STOCK, menu: {group: 'almacen', order: 57, icon: 'assemblies'}},

    {path: 'mantenimiento', title: 'Órdenes', page: 'maintenanceOrders', requires: MAINTENANCE, menu: {group: 'mantenimiento', order: 60, icon: 'maintenance'}},
    {path: 'mantenimiento/ordenes/:orderId', title: 'Orden', page: 'maintenanceOrder', requires: MAINTENANCE},
    {path: 'mantenimiento/panel', title: 'Panel de mantenimiento', page: 'maintenanceDashboard', requires: MAINTENANCE, menu: {group: 'mantenimiento', order: 60.1, icon: 'dashboard', label: 'Panel'}},
    {path: 'mantenimiento/mapa', title: 'Mapa de mantenimiento', page: 'maintenanceMap', requires: MAINTENANCE, menu: {group: 'mantenimiento', order: 60.2, icon: 'maintenanceMap', label: 'Mapa'}},
    {path: 'mantenimiento/activos', title: 'Activos', page: 'maintenanceAssets', requires: MAINTENANCE, menu: {group: 'mantenimiento', order: 61, icon: 'assets'}},
    {path: 'mantenimiento/turnos', title: 'Turnos', page: 'maintenanceShifts', requires: MAINTENANCE, menu: {group: 'mantenimiento', order: 62, icon: 'shifts'}},
    {path: 'mantenimiento/turnos/:shiftId', title: 'Turno', page: 'maintenanceShift', requires: MAINTENANCE},
    {path: 'mantenimiento/inspecciones', title: 'Inspecciones', page: 'maintenanceInspections', requires: MAINTENANCE, menu: {group: 'mantenimiento', order: 63, icon: 'inspections'}},
    {path: 'mantenimiento/inspecciones/:inspectionId', title: 'Inspección', page: 'maintenanceInspection', requires: MAINTENANCE},
    {path: 'mantenimiento/defectos', title: 'Defectos', page: 'maintenanceDefects', requires: MAINTENANCE, menu: {group: 'mantenimiento', order: 64, icon: 'defects'}},
    {path: 'mantenimiento/defectos/:defectId', title: 'Defecto', page: 'maintenanceDefect', requires: MAINTENANCE},
    {path: 'mantenimiento/informes', title: 'Informes', page: 'maintenanceReports', requires: MAINTENANCE, menu: {group: 'mantenimiento', order: 65, icon: 'reports'}},
    {path: 'mantenimiento/equipos', title: 'Equipos', page: 'maintenanceTeams', requires: MAINTENANCE, menu: {group: 'mantenimiento', order: 66, icon: 'teams'}},
    {path: 'mantenimiento/tipos-de-tarea', title: 'Tipos de tarea', page: 'maintenanceTaskTypes', requires: MAINTENANCE, menu: {group: 'mantenimiento', order: 67, icon: 'taskTypes'}},
    {path: 'mantenimiento/plantillas', title: 'Plantillas de inspección', page: 'maintenanceTemplates', requires: MAINTENANCE, menu: {group: 'mantenimiento', order: 68, icon: 'templates'}},

    {path: 'recursos/personal', title: 'Personal', page: 'resourcesPeople', requires: RESOURCES, menu: {group: 'recursos', order: 70, icon: 'people'}},
    {path: 'recursos/personal/:personId', title: 'Persona', page: 'resourcesPerson', requires: RESOURCES},
    {path: 'recursos/organigrama', title: 'Organigrama', page: 'resourcesOrganization', requires: RESOURCES, menu: {group: 'recursos', order: 71, icon: 'organization'}},
    {path: 'recursos/organigrama/:unitId', title: 'Unidad', page: 'resourcesUnit', requires: RESOURCES},
    {path: 'recursos/flota', title: 'Vehículos', page: 'resourcesVehicles', requires: RESOURCES, menu: {group: 'recursos', order: 72, icon: 'vehicles'}},
    {path: 'recursos/flota/:vehicleId', title: 'Vehículo', page: 'resourcesVehicle', requires: RESOURCES},
    {path: 'recursos/flota/tablero', title: 'Tablero de la flota', page: 'resourcesBoard', requires: RESOURCES, menu: {group: 'recursos', order: 73, icon: 'board'}},
    {path: 'recursos/flota/modelos', title: 'Modelos de vehículo', page: 'resourcesVehicleTypes', requires: RESOURCES, menu: {group: 'recursos', order: 74, icon: 'vehicleTypes'}},
    {path: 'recursos/flota/aparcamientos', title: 'Sitios de aparcamiento', page: 'resourcesParkingSites', requires: RESOURCES, menu: {group: 'recursos', order: 75, icon: 'parkingSites'}},
    {path: 'recursos/cualificaciones', title: 'Tipos de cualificación', page: 'resourcesQualificationTypes', requires: RESOURCES, menu: {group: 'recursos', order: 76, icon: 'qualifications'}},
    {path: 'recursos/instrumentos', title: 'Instrumentos', page: 'resourcesInstruments', requires: RESOURCES, menu: {group: 'recursos', order: 77, icon: 'instruments'}},
    {path: 'recursos/discrepancias', title: 'Puestos y perfiles', page: 'resourcesDiscrepancies', requires: RESOURCES, menu: {group: 'recursos', order: 78, icon: 'discrepancies'}},

    {path: 'produccion', title: 'Avance de la obra', page: 'productionProgress', requires: PRODUCTION, menu: {group: 'produccion', order: 79, icon: 'production', label: 'Avance'}},
    {path: 'produccion/panel', title: 'Panel de producción', page: 'productionDashboard', requires: PRODUCTION, menu: {group: 'produccion', order: 79.02, icon: 'dashboard', label: 'Panel'}},
    {path: 'produccion/mapa', title: 'Mapa de la obra', page: 'productionMap', requires: PRODUCTION, menu: {group: 'produccion', order: 79.05, icon: 'productionMap', label: 'Mapa'}},
    {path: 'produccion/marcar', title: 'Marcar avance', page: 'productionMarking', requires: PRODUCTION_SUPERVISION, menu: {group: 'produccion', order: 79.07, icon: 'markProgress'}},
    {path: 'produccion/vias/:trackId', title: 'Avance de una vía', page: 'productionTrack', requires: PRODUCTION},
    {path: 'produccion/partes', title: 'Partes diarios', page: 'productionReports', requires: PRODUCTION, menu: {group: 'produccion', order: 79.1, icon: 'dailyReports'}},
    {path: 'produccion/partes/:reportId', title: 'Parte diario', page: 'productionReport', requires: PRODUCTION},
    {path: 'produccion/cantones', title: 'Cantones', page: 'productionWireRuns', requires: PRODUCTION, menu: {group: 'produccion', order: 79.2, icon: 'wireRuns'}},
    {path: 'produccion/planificacion', title: 'Planificación', page: 'productionTargets', requires: PRODUCTION, menu: {group: 'produccion', order: 79.3, icon: 'targets'}},
    {path: 'produccion/rendimientos', title: 'Rendimientos', page: 'productionPerformance', requires: PRODUCTION, menu: {group: 'produccion', order: 79.4, icon: 'performance'}},
    {path: 'produccion/actividades', title: 'Actividades de obra', page: 'productionActivities', requires: PRODUCTION, menu: {group: 'produccion', order: 79.5, icon: 'activities', label: 'Actividades'}},

    {path: 'notificaciones', title: 'Notificaciones', page: 'notifications', requires: [P.NOTIFICATION_INBOX], menu: {group: 'notificaciones', order: 80, icon: 'notifications'}},
    {path: 'notificaciones/administracion', title: 'Administración de notificaciones', page: 'notificationAdmin', requires: [P.NOTIFICATION_ADMIN], menu: {group: 'notificaciones', order: 81, icon: 'notificationAdmin', label: 'Administración'}},
    {path: 'actividad', title: 'Registro de actividad', page: 'activity', requires: [P.NOTIFICATION_ACTIVITY_READ], menu: {group: 'actividad', order: 82, icon: 'activity'}},
    {path: 'actividad/accesos', title: 'Accesos', page: 'access', requires: [P.NOTIFICATION_ACCESS_READ], menu: {group: 'actividad', order: 83, icon: 'access'}},
])
