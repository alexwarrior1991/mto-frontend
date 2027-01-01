import CataloguePage from '../features/catalogues/CataloguePage.jsx'
import DisconnectorsPage from '../features/infrastructure/DisconnectorsPage.jsx'
import GeoMapPage from '../features/infrastructure/geoMap/GeoMapPage.jsx'
import ExecutionPackagesPage from '../features/infrastructure/ExecutionPackagesPage.jsx'
import ProfilesPage from '../features/infrastructure/ProfilesPage.jsx'
import SectionInsulatorsPage from '../features/infrastructure/SectionInsulatorsPage.jsx'
import StationsPage from '../features/infrastructure/StationsPage.jsx'
import TrackAccessPointsPage from '../features/infrastructure/TrackAccessPointsPage.jsx'
import TracksPage from '../features/infrastructure/TracksPage.jsx'
import JobsPage from '../features/jobs/JobsPage.jsx'
import AssetsPage from '../features/maintenance/AssetsPage.jsx'
import DefectDetailPage from '../features/maintenance/DefectDetailPage.jsx'
import DefectsPage from '../features/maintenance/DefectsPage.jsx'
import InspectionDetailPage from '../features/maintenance/InspectionDetailPage.jsx'
import InspectionsPage from '../features/maintenance/InspectionsPage.jsx'
import InspectionTemplatesPage from '../features/maintenance/InspectionTemplatesPage.jsx'
import OrderDetailPage from '../features/maintenance/OrderDetailPage.jsx'
import OrdersPage from '../features/maintenance/OrdersPage.jsx'
import MaintenanceDashboardPage from '../features/maintenance/overview/MaintenanceDashboardPage.jsx'
import MaintenanceMapPage from '../features/maintenance/overview/MaintenanceMapPage.jsx'
import ReportsPage from '../features/maintenance/ReportsPage.jsx'
import ShiftDetailPage from '../features/maintenance/ShiftDetailPage.jsx'
import ShiftsPage from '../features/maintenance/ShiftsPage.jsx'
import TaskTypesPage from '../features/maintenance/TaskTypesPage.jsx'
import TeamsPage from '../features/maintenance/TeamsPage.jsx'
import AccessPage from '../features/notifications/AccessPage.jsx'
import ActivityPage from '../features/notifications/ActivityPage.jsx'
import NotificationAdminPage from '../features/notifications/NotificationAdminPage.jsx'
import NotificationsPage from '../features/notifications/NotificationsPage.jsx'
import ActivitiesPage from '../features/production/ActivitiesPage.jsx'
import ProductionDashboardPage from '../features/production/dashboard/ProductionDashboardPage.jsx'
import MarkProgressPage from '../features/production/MarkProgressPage.jsx'
import ProductionMapPage from '../features/production/ProductionMapPage.jsx'
import PerformancePage from '../features/production/PerformancePage.jsx'
import ProgressPage from '../features/production/ProgressPage.jsx'
import DailyReportDetailPage from '../features/production/ReportDetailPage.jsx'
import DailyReportsPage from '../features/production/ReportsPage.jsx'
import TargetsPage from '../features/production/TargetsPage.jsx'
import TrackProgressPage from '../features/production/TrackProgressPage.jsx'
import WireRunsPage from '../features/production/WireRunsPage.jsx'
import FleetBoardPage from '../features/resources/FleetBoardPage.jsx'
import InstrumentsPage from '../features/resources/InstrumentsPage.jsx'
import OrganizationPage from '../features/resources/OrganizationPage.jsx'
import ParkingSitesPage from '../features/resources/ParkingSitesPage.jsx'
import PeoplePage from '../features/resources/PeoplePage.jsx'
import PersonDetailPage from '../features/resources/PersonDetailPage.jsx'
import PositionDiscrepanciesPage from '../features/resources/PositionDiscrepanciesPage.jsx'
import QualificationTypesPage from '../features/resources/QualificationTypesPage.jsx'
import UnitDetailPage from '../features/resources/UnitDetailPage.jsx'
import VehicleDetailPage from '../features/resources/VehicleDetailPage.jsx'
import VehiclesPage from '../features/resources/VehiclesPage.jsx'
import VehicleTypesPage from '../features/resources/VehicleTypesPage.jsx'
import AssembliesPage from '../features/stock/AssembliesPage.jsx'
import MaterialsPage from '../features/stock/MaterialsPage.jsx'
import MovementsPage from '../features/stock/MovementsPage.jsx'
import ProjectsPage from '../features/stock/ProjectsPage.jsx'
import ReservationsPage from '../features/stock/ReservationsPage.jsx'
import StockPage from '../features/stock/StockPage.jsx'
import SuppliersPage from '../features/stock/SuppliersPage.jsx'
import WarehousesPage from '../features/stock/WarehousesPage.jsx'
import ClientRolesPage from '../features/users/ClientRolesPage.jsx'
import UserDetailPage from '../features/users/UserDetailPage.jsx'
import UserProfilesPage from '../features/users/UserProfilesPage.jsx'
import UsersPage from '../features/users/UsersPage.jsx'
import HomePage from './pages/HomePage.jsx'

/**
 * La pantalla de cada ruta de routeTable.js, por su clave. Una ruta nueva anade aqui la suya: sin ella,
 * la ruta dice «no existe» (y viewLayer.shell falla).
 */
export const PAGES = Object.freeze({
    home: HomePage,
    catalogues: CataloguePage,
    executionPackages: ExecutionPackagesPage,
    stations: StationsPage,
    tracks: TracksPage,
    profiles: ProfilesPage,
    disconnectors: DisconnectorsPage,
    sectionInsulators: SectionInsulatorsPage,
    trackAccessPoints: TrackAccessPointsPage,
    geoMap: GeoMapPage,
    jobs: JobsPage,
    users: UsersPage,
    userProfiles: UserProfilesPage,
    clientRoles: ClientRolesPage,
    user: UserDetailPage,
    stock: StockPage,
    stockMaterials: MaterialsPage,
    stockWarehouses: WarehousesPage,
    stockSuppliers: SuppliersPage,
    stockProjects: ProjectsPage,
    stockMovements: MovementsPage,
    stockReservations: ReservationsPage,
    stockAssemblies: AssembliesPage,
    maintenanceOrders: OrdersPage,
    maintenanceOrder: OrderDetailPage,
    maintenanceDashboard: MaintenanceDashboardPage,
    maintenanceMap: MaintenanceMapPage,
    maintenanceShifts: ShiftsPage,
    maintenanceShift: ShiftDetailPage,
    maintenanceInspections: InspectionsPage,
    maintenanceInspection: InspectionDetailPage,
    maintenanceDefects: DefectsPage,
    maintenanceDefect: DefectDetailPage,
    maintenanceReports: ReportsPage,
    maintenanceAssets: AssetsPage,
    maintenanceTeams: TeamsPage,
    maintenanceTaskTypes: TaskTypesPage,
    maintenanceTemplates: InspectionTemplatesPage,
    resourcesPeople: PeoplePage,
    resourcesPerson: PersonDetailPage,
    resourcesOrganization: OrganizationPage,
    resourcesUnit: UnitDetailPage,
    resourcesVehicles: VehiclesPage,
    resourcesVehicle: VehicleDetailPage,
    resourcesBoard: FleetBoardPage,
    resourcesVehicleTypes: VehicleTypesPage,
    resourcesParkingSites: ParkingSitesPage,
    resourcesQualificationTypes: QualificationTypesPage,
    resourcesInstruments: InstrumentsPage,
    resourcesDiscrepancies: PositionDiscrepanciesPage,
    productionProgress: ProgressPage,
    productionDashboard: ProductionDashboardPage,
    productionMap: ProductionMapPage,
    productionMarking: MarkProgressPage,
    productionTrack: TrackProgressPage,
    productionReports: DailyReportsPage,
    productionReport: DailyReportDetailPage,
    productionWireRuns: WireRunsPage,
    productionTargets: TargetsPage,
    productionPerformance: PerformancePage,
    productionActivities: ActivitiesPage,
    notifications: NotificationsPage,
    notificationAdmin: NotificationAdminPage,
    activity: ActivityPage,
    access: AccessPage,
})
