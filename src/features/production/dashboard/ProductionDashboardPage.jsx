import {Button, Center, Group, Loader, Stack, Text, Title} from '@mantine/core'
import {IconRefresh} from '@tabler/icons-react'
import {useMemo} from 'react'
import {useSearchParams} from 'react-router'
import {downloadProductionDashboard} from '../../../api/production/dashboard.js'
import {Downloads, PeriodPicker} from '../../../ui/dashboard/controls.jsx'
import {periodText, WHOLE, WORKS_PERIODS} from '../../../ui/dashboard/period.js'
import {dashboardParams, dashboardQuery, readDashboardSelection} from '../../../ui/dashboard/selection.js'
import {errorMessage} from '../../../ui/errors/messages.js'
import {formatDate} from '../../../ui/format.js'
import {packageText, trackOfPackage} from '../../infrastructure/placeNames.js'
import PlaceScope from '../../infrastructure/PlaceScope.jsx'
import {useConfigurationNames} from '../../infrastructure/useConfigurationNames.js'
import {join} from '../productionTexts.js'
import {useProductionDashboard} from '../useProduction.js'
import DashboardCards from './DashboardCards.jsx'
import {namedDashboard} from './dashboardData.js'
import DashboardTiles from './DashboardTiles.jsx'

/**
 * produccion/panel: cómo va la obra (el port de ProductionDashboardView), toda ella, un paquete o una vía, entera o en un periodo.
 * Todas las cifras son de GET /progress/dashboard; aquí no se suma nada. Lo que se mira viaja en la URL, y cada gráfica lleva a lo
 * suyo: un paquete, a sus vías; una vía, a su mapa; los partes, a su lista, y un equipo, a sus rendimientos.
 */
export default function ProductionDashboardPage({title}) {
    const [params, setParams] = useSearchParams()
    const names = useConfigurationNames({tracks: true})
    const selection = readDashboardSelection(params, WORKS_PERIODS)
    const query = dashboardQuery(selection)
    const dashboard = useProductionDashboard(query)
    const data = useMemo(() => dashboard.data && namedDashboard(dashboard.data, names), [dashboard.data, names])
    const select = (change) => setParams(dashboardParams({...selection, ...change}, WORKS_PERIODS), {flushSync: true})

    return (
        <Stack gap="md">
            <Group justify="space-between" align="flex-end">
                <div>
                    <Title order={2}>{title}</Title>
                    {data && <Text size="sm" c="dimmed" aria-label="Resumen del panel">{summaryOf(data, selection)}</Text>}
                </div>
                <Group gap="xs">
                    <Downloads what="el panel" disabled={!data} download={(format) => downloadProductionDashboard(query, format)}/>
                    <Button variant="default" leftSection={<IconRefresh size={16}/>} loading={dashboard.isFetching}
                            onClick={() => void dashboard.refetch()}>Actualizar</Button>
                </Group>
            </Group>
            <PlaceScope names={names} selection={selection} onSelect={select}>
                <PeriodPicker value={selection} periods={WORKS_PERIODS} shown={data} onChange={select}/>
            </PlaceScope>
            {dashboard.isPending && <Center py="xl"><Loader aria-label="Leyendo el panel"/></Center>}
            {dashboard.isError && !data && <Text role="alert">No se ha podido leer el panel: {errorMessage(dashboard.error)}</Text>}
            {data && data.activities.length === 0 && <Text>Aquí no hay nada que hacer: los postes y los equipos llegan de Infraestructura.</Text>}
            {data && data.activities.length > 0 && (
                <>
                    <DashboardTiles data={data} query={query}/>
                    <DashboardCards data={data} query={query} onSelect={select}/>
                </>
            )}
        </Stack>
    )
}

/** «EP6 · cómo va a 30/12/2026», y los días de los partes y de los meses si no son los de toda la obra. */
function summaryOf(data, selection) {
    const place = data.trackId !== null ? trackOfPackage(data)
        : data.executionPackageId !== null ? packageText(data.executionPackageId, data.executionPackageName) : 'Toda la obra'
    return join(place, `cómo va a ${formatDate(data.asOf)}`,
        selection.period === WHOLE ? null : `partes y meses ${periodText(data.from, data.to)}`)
}
