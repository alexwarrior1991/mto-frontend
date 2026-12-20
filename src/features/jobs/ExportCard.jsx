import {Button, Group, Select, Stack, Text} from '@mantine/core'
import {IconCheck, IconDownload} from '@tabler/icons-react'
import {useState} from 'react'
import {exportProfiles, MAPPER_TYPES} from '../../api/configuration/jobs.js'
import ExportFormatPopover from './ExportFormatPopover.jsx'
import {exportLabel} from './jobTexts.js'
import LauncherCard from './LauncherCard.jsx'
import {useExportFormats, useLaunchJob} from './useJobs.js'

/**
 * Exportar en CSV los perfiles de una vía (config-read, como leer). La vía se nombra con su paquete,
 * porque «VIA 1» existe en varios.
 *
 * El formato se elige por su título, con lo que es debajo de cada opción, y «Qué contiene» abre su
 * detalle: el fichero, sus columnas en orden con qué es cada una y un ejemplo, y cómo empieza. Lo dice
 * el servicio (GET /profiles/jobs/export/formats); si no contesta, se elige por el nombre de siempre y
 * se exporta igual.
 */
export default function ExportCard({references, onLaunched}) {
    const [trackId, setTrackId] = useState(null)
    const [mapperType, setMapperType] = useState(MAPPER_TYPES[0])
    const [missingTrack, setMissingTrack] = useState(false)
    const {launch, launching} = useLaunchJob(onLaunched)
    const formats = useExportFormats()
    const described = formats.data?.length ? formats.data : null
    const selected = described?.find((format) => format.name === mapperType) ?? null

    const submit = () => {
        if (!trackId) {
            setMissingTrack(true)
            return
        }
        const id = Number(trackId)
        launch(exportLabel(references.trackName(id)), () => exportProfiles({trackId: id, mapperType}))
    }

    return (
        <LauncherCard title="Exportar los perfiles de una vía" hint="Un CSV con todos los perfiles de la vía, en el formato elegido">
            <Select label="Vía" placeholder="Elige una vía" searchable nothingFoundMessage="Ninguna vía coincide"
                    data={references.trackOptions} value={trackId} error={missingTrack ? 'Elige una vía' : null}
                    onChange={(value) => {
                        setTrackId(value)
                        setMissingTrack(false)
                    }}/>
            <Stack gap={4}>
                <Select label="Formato" value={mapperType} allowDeselect={false}
                        data={described ? described.map((format) => ({value: format.name, label: format.title})) : MAPPER_TYPES}
                        description={selected?.summary || undefined}
                        renderOption={described ? ({option, checked}) => (
                            <FormatOption format={described.find((format) => format.name === option.value)} checked={checked}/>
                        ) : undefined}
                        onChange={(value) => setMapperType(value ?? MAPPER_TYPES[0])}/>
                {selected && <ExportFormatPopover format={selected}/>}
                {formats.isError && (
                    <Text size="xs" c="dimmed">No se ha podido leer qué contiene cada formato; se exporta igual.</Text>
                )}
            </Stack>
            <Button leftSection={<IconDownload size={16}/>} loading={launching} onClick={submit}>Exportar</Button>
        </LauncherCard>
    )
}

/** Una opción del desplegable de formatos: su título, si es el de por defecto, y qué es. */
function FormatOption({format, checked}) {
    return (
        <Group gap="xs" wrap="nowrap" align="flex-start" w="100%">
            <IconCheck size={14} style={{visibility: checked ? 'visible' : 'hidden', flex: 'none', marginTop: 3}} aria-hidden="true"/>
            <div style={{minWidth: 0}}>
                <Text size="sm" fw={600}>
                    {format.title}
                    {format.defaultFormat && <Text span size="xs" c="dimmed" fw={400}> · por defecto</Text>}
                </Text>
                {format.summary && <Text size="xs" c="dimmed" lh={1.35}>{format.summary}</Text>}
                {format.columns.length > 0 && (
                    <Text size="xs" c="brand.8" lh={1.35}>{format.columns.length} columnas</Text>
                )}
            </div>
        </Group>
    )
}
