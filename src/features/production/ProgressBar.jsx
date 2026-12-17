import {Group, Progress, Text} from '@mantine/core'
import {BRAND} from '../../ui/brand.js'
import {ratioText, ratioValue} from './productionTexts.js'

/**
 * El avance de algo como una barra con su porcentaje: la fracción la da el servicio, de 0 a 1, y aquí
 * solo se pinta. Con lo previsto, una marca dice dónde debería ir hoy. Sin fracción (nada que hacer), una
 * raya.
 */
export default function ProgressBar({ratio, plannedRatio = null, label, color = BRAND, w = 220}) {
    const planned = plannedRatio === null || plannedRatio === undefined ? null : ratioValue(plannedRatio)
    return (
        <Group gap="xs" wrap="nowrap" w={w}>
            <div style={{position: 'relative', flex: 1}}>
                <Progress value={ratioValue(ratio)} color={color} size="lg" aria-label={label}/>
                {planned !== null && (
                    <div aria-hidden="true" title={`Previsto: ${ratioText(plannedRatio)}`}
                         style={{position: 'absolute', top: -2, bottom: -2, left: `${planned}%`, width: 2, background: 'var(--mantine-color-dark-4)'}}/>
                )}
            </div>
            <Text size="sm" w={64} ta="right">{ratioText(ratio)}</Text>
        </Group>
    )
}
