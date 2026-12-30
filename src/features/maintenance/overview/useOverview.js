import {keepPreviousData, useQuery} from '@tanstack/react-query'
import {trackSchematic} from '../../../api/configuration/masters.js'
import {getDashboard, getMaintenanceMap} from '../../../api/maintenance/overview.js'
import {maintenanceKey} from '../useMaintenance.js'

/** El panel de un ámbito y un periodo. Al cambiar de ámbito se sigue viendo el anterior hasta que llega el nuevo. */
export function useDashboard(query) {
    return useQuery({
        queryKey: maintenanceKey('dashboard', query),
        queryFn: ({signal}) => getDashboard(query, {signal}),
        placeholderData: keepPreviousData,
        staleTime: 0,
    })
}

export function useMaintenanceMap(filter, enabled = true) {
    return useQuery({
        queryKey: maintenanceKey('map', filter),
        queryFn: ({signal}) => getMaintenanceMap(filter, {signal}),
        placeholderData: keepPreviousData,
        staleTime: 0,
        enabled,
    })
}

/**
 * El esquema de una vía en mto-configuration: sus ménsulas, el hilo y sus aisladores, para el dibujo con detalle. Si no llega
 * (o la persona no lee configuración) no se avisa: el dibujo sale igual, más sencillo, con lo que sabe mantenimiento.
 */
export function useTrackDetail(trackId, enabled) {
    return useQuery({
        queryKey: ['configuration', 'tracks', trackId, 'schematic'],
        queryFn: ({signal}) => trackSchematic(trackId, {signal}),
        enabled: enabled && trackId !== null && trackId !== undefined,
        retry: false,
        meta: {notifyError: false},
    })
}
