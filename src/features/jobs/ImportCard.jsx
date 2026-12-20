import {Button, Checkbox, FileInput, Text} from '@mantine/core'
import {IconFileDownload, IconFileSpreadsheet, IconTableOptions, IconUpload} from '@tabler/icons-react'
import {useMutation} from '@tanstack/react-query'
import {useState} from 'react'
import {downloadImportTemplate, importLovs, importProfiles, MAX_UPLOAD_BYTES, XLSX_MIME} from '../../api/configuration/jobs.js'
import {importLabel} from './jobTexts.js'
import LauncherCard from './LauncherCard.jsx'
import {useLaunchJob} from './useJobs.js'

const ACCEPT = `.xlsx,${XLSX_MIME}`
const MAX_UPLOAD_MB = MAX_UPLOAD_BYTES / (1024 * 1024)

/** Las dos importaciones: el maestro de perfiles (config-import) y el catálogo de LOV (además, lov-manage). */
const IMPORTS = Object.freeze({
    profiles: Object.freeze({
        title: 'Importar el maestro de perfiles',
        hint: 'profile-master.xlsx: paquetes, estaciones, vías, perfiles y ménsulas',
        label: 'Importación del maestro de perfiles',
        fileLabel: 'Fichero del maestro de perfiles',
        templateLabel: 'Descargar la plantilla del maestro de perfiles',
        call: importProfiles,
    }),
    lovs: Object.freeze({
        title: 'Importar el catálogo de LOV',
        hint: 'lov-master.xlsx: las 17 listas de valores por código',
        label: 'Importación del catálogo de LOV',
        fileLabel: 'Fichero del catálogo de LOV',
        templateLabel: 'Descargar la plantilla del catálogo de LOV',
        call: importLovs,
    }),
})

/**
 * Subir un workbook y lanzar su importación, de verdad o en simulación (dryRun: no escribe nada, solo
 * el informe). El fichero se comprueba aquí solo en lo evidente, su tamaño, porque pasar de 20 MB es
 * un rechazo seguro de nginx y del servicio; lo demás lo dice el informe. Tras el 202 se vacía el
 * fichero, y quitarlo también.
 *
 * Encima, la plantilla de esa importación: un .xlsx con una hoja de instrucciones (los pasos, las reglas
 * y, de cada hoja, sus columnas con su formato y un ejemplo) y las hojas que lee el importador, con su
 * cabecera. Se pide con el token (download.js) y su fallo se avisa como el de cualquier descarga.
 */
export default function ImportCard({kind, onLaunched}) {
    const config = IMPORTS[kind]
    const [file, setFile] = useState(null)
    const [dryRun, setDryRun] = useState(false)
    const {launch, launching} = useLaunchJob(onLaunched)
    const template = useMutation({mutationFn: () => downloadImportTemplate(kind)})
    const tooBig = file !== null && file.size > MAX_UPLOAD_BYTES

    const submit = () => {
        const chosen = file
        launch(importLabel(config.label, chosen.name, dryRun), () => config.call(chosen, {dryRun}), () => setFile(null))
    }

    return (
        <LauncherCard title={config.title} hint={config.hint}>
            <div className="mto-template-box">
                <IconTableOptions size={22} className="mto-template-box__icon" aria-hidden="true"/>
                <div className="mto-template-box__text">
                    <Text size="sm" fw={600} c="brand.9">¿Cómo se prepara el fichero?</Text>
                    <Text size="xs" c="dimmed">La plantilla trae sus hojas y columnas, y las instrucciones para rellenarla.</Text>
                </div>
                <Button variant="white" size="xs" leftSection={<IconFileDownload size={16}/>} loading={template.isPending}
                        aria-label={config.templateLabel} onClick={() => template.mutate()}>
                    Plantilla (.xlsx)
                </Button>
            </div>
            <FileInput label="Fichero (.xlsx)" placeholder="Elige el fichero" accept={ACCEPT} clearable
                       leftSection={<IconFileSpreadsheet size={16}/>} value={file} onChange={setFile}
                       error={tooBig ? `Pasa de ${MAX_UPLOAD_MB} MB, lo más que admite el servicio.` : null}
                       clearButtonProps={{'aria-label': 'Quitar el fichero'}}
                       fileInputProps={{'aria-label': config.fileLabel}}/>
            <Checkbox label="Simulación: no escribe nada, solo el informe" checked={dryRun}
                      onChange={(event) => setDryRun(event.currentTarget.checked)}/>
            <Button leftSection={<IconUpload size={16}/>} disabled={file === null || tooBig} loading={launching} onClick={submit}>
                Importar
            </Button>
        </LauncherCard>
    )
}
