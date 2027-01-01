/** El panel de la obra, como lo calcula mto-production (GET /progress/dashboard). */

export const TEAM = '6f708192-0000-4000-8000-000000000002'

const progress = (ratio, plannedRatio = null) => {
    const gap = ratio === null || plannedRatio === null ? null : Math.round((ratio - plannedRatio) * 10000) / 10000
    return {ratio, plannedRatio, gap, status: gap === null ? null : gap > 0.02 ? 'AHEAD' : gap < -0.02 ? 'BEHIND' : 'ON_TRACK'}
}

const PACKAGES = Object.freeze([{executionPackageId: 4, executionPackageName: 'EP 4'}, {executionPackageId: 5, executionPackageName: 'EP 5'}])
const NO_TRACK = Object.freeze({trackId: null, trackName: null})

const activity = (code, name, stage, unit, total, done, plan, situation, months, extra = {}) => ({
    code, name, stage, unit, total, done, undated: 0, progress: progress(done / total, plan), situation,
    plannedStart: plan === null ? null : '2026-09-01', plannedEnd: plan === null ? null : '2027-01-31',
    months: ['2026-10', '2026-11', '2026-12'].map((month, index) => ({month, done: months[index], planned: plan === null ? null : 40})), ...extra,
})

/** Dos paquetes y dos vías, con una fase que esta aplicación no conoce y una actividad sin fechas en Planificación. */
export function productionDashboard(extra = {}) {
    return {
        generatedAt: '2026-12-30T10:15:00Z', from: '2026-10-01', to: '2027-01-31', asOf: '2026-12-30',
        executionPackageId: null, executionPackageName: null, ...NO_TRACK,
        progress: progress(0.3913, 0.4726), pace: {ratioPerMonth: 0.0622, days: 90, expectedEnd: '2027-10-20'}, plannedEnd: '2027-01-31',
        curve: [
            {date: '2026-09-30', ratio: 0.1, plannedRatio: 0.12}, {date: '2026-10-31', ratio: 0.2, plannedRatio: 0.24},
            {date: '2026-11-30', ratio: 0.3, plannedRatio: 0.36}, {date: '2026-12-30', ratio: 0.3913, plannedRatio: 0.4726},
            {date: '2026-12-31', ratio: null, plannedRatio: 0.48}, {date: '2027-01-31', ratio: null, plannedRatio: 1},
        ],
        byStage: [{stage: 'FOUNDATION', progress: progress(0.98, 1)}, {stage: 'POLE', progress: progress(0.37, 0.62)},
            {stage: 'COMMISSIONING', progress: progress(0)}],
        byPackage: [{...PACKAGES[0], ...NO_TRACK, progress: progress(0.45, 0.5)}, {...PACKAGES[1], ...NO_TRACK, progress: progress(0.12, 0.38)}],
        byTrack: [{...PACKAGES[0], trackId: 7, trackName: 'VIA 1', progress: progress(0.45, 0.5)}, {...PACKAGES[1], trackId: 8, trackName: 'VIA 2', progress: progress(0.12, 0.38)},
            {...PACKAGES[1], ...NO_TRACK, progress: progress(0.05)}],
        activities: [
            activity('SETTING_OUT', 'Replanteo', 'FOUNDATION', 'UNIT', 620, 620, 1, 'FINISHED', [200, 20, 0]),
            activity('FOUNDATION_CONCRETE', 'Hormigonado de macizo', 'FOUNDATION', 'UNIT', 600, 570, 1, 'BEHIND', [30, 20, 10]),
            activity('POLE_ERECTION', 'Izado de poste', 'POLE', 'UNIT', 620, 347, 0.78, 'BEHIND', [12, 60, 35], {undated: 240}),
            activity('PORTAL', 'Pórtico', 'POLE', 'UNIT', 36, 0, 0.9, 'BEHIND', [0, 0, 0]),
            activity('CONTACT_WIRE_STRINGING', 'Tendido de hilo de contacto', 'WIRING', 'METRE', 36210.5, 3621.05, null, 'UNPLANNED', [0, 0, 3621.05]),
            activity('HANDOVER', 'Entrega', 'COMMISSIONING', 'UNIT', 4, 0, 0, 'PAUSED', [0, 0, 0]),
        ],
        situations: [{situation: 'FINISHED', activities: 1}, {situation: 'AHEAD', activities: 0}, {situation: 'ON_TRACK', activities: 0}, {situation: 'BEHIND', activities: 3},
            {situation: 'NOT_DUE', activities: 0}, {situation: 'UNPLANNED', activities: 1}, {situation: 'PAUSED', activities: 1}],
        reports: {total: 167, draft: 4, submitted: 6, approved: 157, personHours: 6980.5},
        teams: [{teamId: TEAM, code: 'EC-01', name: 'Cimentaciones Norte', reports: 61, personHours: 2840}, {teamId: 'otro', code: 'EC-02', name: 'Izado', reports: 1, personHours: 310.25}],
        ...extra,
    }
}

/** El mismo, de lo que se pide: la respuesta dice de qué paquete y de qué vía es. */
export function productionDashboardOf(params) {
    const executionPackageId = Number(params.get('executionPackageId')) || null
    const trackId = Number(params.get('trackId')) || null
    const all = productionDashboard()
    const named = all.byTrack.find((row) => row.trackId === trackId) ?? all.byPackage.find((row) => row.executionPackageId === executionPackageId)
    return {...all, executionPackageId, executionPackageName: named?.executionPackageName ?? null, trackId, trackName: trackId === null ? null : named?.trackName ?? null}
}

/** El de un paquete con elementos, pero sin nada hecho, sin fechas y sin partes. */
export function untouchedDashboard() {
    const nothing = progress(0)
    return productionDashboard({
        progress: nothing, pace: null, plannedEnd: null, curve: [{date: '2026-12-29', ratio: 0, plannedRatio: null}, {date: '2026-12-30', ratio: 0, plannedRatio: null}],
        byStage: [{stage: 'POLE', progress: nothing}], byPackage: [{...PACKAGES[0], ...NO_TRACK, progress: nothing}], byTrack: [],
        activities: [activity('POLE_ERECTION', 'Izado de poste', 'POLE', 'UNIT', 620, 0, null, 'UNPLANNED', [0, 0, 0])],
        situations: [{situation: 'UNPLANNED', activities: 1}], reports: {total: 0, draft: 0, submitted: 0, approved: 0, personHours: 0}, teams: [],
    })
}
