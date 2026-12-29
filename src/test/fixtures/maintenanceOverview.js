/** El panel y el mapa de mantenimiento, como los calcula mto-maintenance (GET /reports/dashboard y GET /reports/map). */

export const OPEN_DEFECT = '3c3c3c3c-0000-4000-8000-0000000000d1'
export const RESOLVED_DEFECT = '3c3c3c3c-0000-4000-8000-0000000000d2'
export const SECTION_DEFECT = '3c3c3c3c-0000-4000-8000-0000000000d3'
export const REPAIR_ORDER = '3c3c3c3c-0000-4000-8000-0000000000d4'

const progress = (total, checked, inProgress, extra = {}) => ({total, checked, inProgress, pending: total - checked - inProgress,
    ratio: total === 0 ? null : checked / total, coveredKm: '0.000', totalKm: '0.000', ...extra})

const PACKAGES = Object.freeze([{executionPackageId: 3, executionPackageName: 'PAQ NORTE'}, {executionPackageId: 5, executionPackageName: 'PAQ SUR'}])
const NO_TRACK = Object.freeze({trackId: null, trackName: null})

export function dashboard(extra = {}) {
    return {
        generatedAt: '2026-12-29T10:00:00Z', from: '2026-01-01', to: '2026-12-29', executionPackageId: null, executionPackageName: null, ...NO_TRACK,
        progress: progress(200, 96, 14, {coveredKm: '24.750', totalKm: '51.200'}),
        byPackage: [{...PACKAGES[0], ...NO_TRACK, progress: progress(150, 90, 10), openDefects: 6}, {...PACKAGES[1], ...NO_TRACK, progress: progress(50, 6, 4), openDefects: 1}],
        byTrack: [{...PACKAGES[0], trackId: 12, trackName: 'VIA 1', progress: progress(100, 80, 5), openDefects: 5},
            {...PACKAGES[0], trackId: 14, trackName: 'VIA 2', progress: progress(50, 10, 5), openDefects: 1}],
        byType: [{assetType: 'PROFILE', progress: progress(180, 90, 12)}, {assetType: 'DISCONNECTOR', progress: progress(12, 4, 2)}, {assetType: 'PANTOGRAPH', progress: progress(8, 2, 0)}],
        defects: {openAtStart: 4, detected: 10, resolved: 7, open: 7, beingRepaired: 3, resolvedRatio: 0.5, averageResolutionDays: 24.75, averageCriticalResolutionDays: null,
            oldestCritical: {id: OPEN_DEFECT, code: 'DEF-000012', days: 41}},
        bySeverity: [{severity: 'CRITICAL', detected: 2, resolved: 1, open: 1, beingRepaired: 1}, {severity: 'HIGH', detected: 3, resolved: 1, open: 2, beingRepaired: 1},
            {severity: 'MEDIUM', detected: 3, resolved: 3, open: 4, beingRepaired: 1}, {severity: 'LOW', detected: 2, resolved: 2, open: 0, beingRepaired: 0}],
        byMonth: [{month: '2026-01', detected: 4, resolved: 0, open: 8}, {month: '2026-02', detected: 6, resolved: 7, open: 7}],
        byAge: [{age: 'UNDER_ONE_WEEK', open: 0}, {age: 'UNDER_ONE_MONTH', open: 2}, {age: 'UNDER_THREE_MONTHS', open: 4}, {age: 'OVER_THREE_MONTHS', open: 1}],
        openTracks: [{...PACKAGES[0], trackId: 12, trackName: 'VIA 1', open: 5, low: 0, medium: 3, high: 1, critical: 1},
            {...PACKAGES[0], ...NO_TRACK, open: 2, low: 0, medium: 1, high: 1, critical: 0}],
        ...extra,
    }
}

function pole(track, index, extra = {}) {
    return {id: `pole-${track}-${index}`, sourceEntityId: track * 100 + index, name: `${track}-${index + 1}`, kp: 17000 + index * 50, cantilevers: 1, sectioning: null,
        state: index < 10 ? 'CHECKED' : 'PENDING', lastCheckedOn: index < 10 ? '2026-05-12' : null, dueOn: index < 10 ? '2027-05-12' : null, matches: true, ...extra}
}

function defect(id, code, asset, extra = {}) {
    return {id, code, severity: 'HIGH', status: 'OPEN', open: true, description: 'Péndola rota', detectedAt: '2026-11-18T09:00:00Z', resolvedAt: null, days: 41,
        repairPlannedDate: null, assetId: asset.id, assetName: asset.name, assetType: asset.type ?? 'PROFILE', kp: asset.kp, position: asset.position, orderId: null, orderCode: null,
        matches: true, ...extra}
}

/**
 * Dos vías del mismo paquete. La VIA 1 tiene 20 postes: revisados los diez primeros, con un seccionador en el tercero, un
 * aislador entre el quinto y el sexto, uno que no se sabe dónde va, y tres defectos (dos en el poste 16, uno de ellos resuelto,
 * y uno de un tramo). La VIA 2, tres postes y nada más.
 */
export function maintenanceMap() {
    const poles = Array.from({length: 20}, (_, index) => pole(12, index))
    const disconnector = {id: 'disconnector-1', sourceEntityId: 71, type: 'DISCONNECTOR', name: 'HSA-NS1', kp: 17100, position: 2, poleId: poles[2].id, connects: false,
        installationType: null, state: 'IN_PROGRESS', lastCheckedOn: null, dueOn: '2026-12-31', matches: true}
    const insulator = {id: 'insulator-1', sourceEntityId: 81, type: 'SECTION_INSULATOR', name: 'SI W31-W41', kp: 17220, position: 4.4, poleId: null, connects: false,
        installationType: 'IN_TRACK', state: 'CHECKED', lastCheckedOn: '2026-02-01', dueOn: null, matches: true}
    const unplaced = {...disconnector, id: 'disconnector-2', sourceEntityId: 72, name: 'HSA-SUB1', kp: null, position: null, poleId: null, state: 'PENDING'}
    const figures = {assets: 23, checked: 11, inProgress: 1, pending: 11, openDefects: 2, resolvedDefects: 1}
    const none = {assets: 3, checked: 3, inProgress: 0, pending: 0, openDefects: 0, resolvedDefects: 0}
    const all = {assets: 26, checked: 14, inProgress: 1, pending: 11, openDefects: 2, resolvedDefects: 1}
    return {
        generatedAt: '2026-12-29T10:00:00Z', from: '2026-01-01', to: '2026-12-29', matching: all, total: all,
        tracks: [
            {
                ...PACKAGES[0], trackId: 12, trackName: 'VIA 1', figures, ratio: 11 / 23, poles, equipment: [disconnector, insulator, unplaced],
                stations: [{stationId: 4, name: 'SNT', fullName: 'Sants', from: 13, to: 17}],
                defects: [
                    defect(OPEN_DEFECT, 'DEF-000012', {...poles[15], position: 15}, {status: 'IN_PROGRESS', orderId: REPAIR_ORDER, orderCode: 'MO-000007'}),
                    defect(RESOLVED_DEFECT, 'DEF-000009', {...poles[15], position: 15}, {severity: 'CRITICAL', status: 'RESOLVED', open: false, resolvedAt: '2026-03-04T12:00:00Z', days: 1}),
                    defect(SECTION_DEFECT, 'DEF-000015', {id: 'section-1', name: 'Tramo norte', type: 'TRACK_SECTION', kp: 17830, position: 16.6}, {severity: 'LOW'}),
                ],
            },
            {...PACKAGES[0], trackId: 14, trackName: 'VIA 2', figures: none, ratio: 1, poles: [0, 1, 2].map((index) => pole(14, index)), equipment: [], stations: [], defects: []},
        ],
    }
}

/** El esquema de la VIA 1 en mto-configuration: lo que añade al dibujo son las ménsulas, el vano y el tipo de cada cosa. */
export function schematic() {
    return {
        trackId: 12, trackName: 'VIA 1', stations: [], stationZones: [],
        profiles: Array.from({length: 20}, (_, index) => ({id: 1200 + index, code: `12-${index + 1}`, kp: 17000 + index * 50, span: 50, poleType: 'HEB-240', profileStatus: 'OK', sectionings: [],
            cantilevers: [{id: 9000 + index, type: 'EMT-1', cwHeight: '5.250', stagger: index % 2 ? '20' : '-20'}],
            disconnectors: index === 2 ? [{id: 71, name: 'HSA-NS1', type: 'HSA'}] : []})),
        sectionInsulators: [{id: 81, name: 'SI W31-W41', type: 'SI-25', kp: 17220, installationType: 'IN_TRACK', switches: []}],
    }
}

/** Los postes de la VIA 1 con coordenadas, menos el sexto; la VIA 2 no tiene ninguno. */
export function tracksMap() {
    return {
        profiles: 23, located: 19, accessPoints: [],
        tracks: [
            {id: 12, name: 'VIA 1', executionPackageId: 3, executionPackageName: 'PAQ NORTE', enabled: true, profiles: 20, located: 19,
                poles: Array.from({length: 20}, (_, index) => index).filter((index) => index !== 5).map((index) => ({id: 1200 + index, code: `12-${index + 1}`, kp: 17000 + index * 50,
                    poleType: 'HEB-240', enabled: true, joinsPrevious: index !== 0 && index !== 6, latitude: 41 + index / 1000, longitude: 2}))},
            {id: 14, name: 'VIA 2', executionPackageId: 3, executionPackageName: 'PAQ NORTE', enabled: true, profiles: 3, located: 0, poles: []},
        ],
    }
}
