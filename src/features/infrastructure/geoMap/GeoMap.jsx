import 'leaflet/dist/leaflet.css'
import './geoMap.css'
import {useEffect, useImperativeHandle, useRef} from 'react'
import {createGeoMap} from './geoMapLeaflet.js'

/**
 * El mapa cartográfico dentro de React: monta el núcleo de Leaflet (geoMapLeaflet.js) en un elemento y le pasa
 * el modelo cada vez que cambia. Lo que se hace sobre el mapa desde fuera (encuadrar todo o una vía, resaltarla,
 * abrir un poste) se pide por su ref, que da fitAll, fitTrack, highlightTrack y openPole.
 *
 * El mapa se encuadra al llegar el primer modelo con postes y cada vez que cambia fitKey (la selección); un
 * modelo nuevo con la misma (otro color, un mapa de producción que llega) no mueve la vista.
 *
 * @param {object} props
 * @param {object} props.model el modelo de buildGeoMapModel
 * @param {{url: string|null, attribution: string|null}} [props.tiles] las teselas del entorno
 * @param {boolean} [props.showAccessPoints]
 * @param {string} [props.fitKey] lo que, al cambiar, vuelve a encuadrar
 * @param {string} props.label el nombre de la región
 * @param {(pole: object) => void} [props.onOpenSheet]
 * @param {(pole: object) => void} [props.onOpenProductionMap]
 * @param {(href: string) => void} [props.onFollowLink]
 */
export default function GeoMap({ref, model, tiles = null, showAccessPoints = true, fitKey = '', label, onOpenSheet, onOpenProductionMap, onFollowLink}) {
    const element = useRef(null)
    const handle = useRef(null)
    const fitted = useRef(null)
    const tilesUrl = tiles?.url ?? null
    const tilesAttribution = tiles?.attribution ?? null

    useEffect(() => {
        const created = createGeoMap(element.current, {tiles: {url: tilesUrl, attribution: tilesAttribution}})
        handle.current = created
        fitted.current = null
        const observer = new ResizeObserver(() => created.resize())
        observer.observe(element.current)
        return () => {
            observer.disconnect()
            handle.current = null
            created.destroy()
        }
    }, [tilesUrl, tilesAttribution])

    useEffect(() => {
        handle.current?.setCallbacks({onOpenSheet, onOpenProductionMap, onFollowLink})
    }, [onOpenSheet, onOpenProductionMap, onFollowLink, tilesUrl, tilesAttribution])

    useEffect(() => {
        const fit = Boolean(model?.bounds) && fitted.current !== fitKey
        handle.current?.setModel(model, {fit})
        if (fit) {
            fitted.current = fitKey
        }
    }, [model, fitKey, tilesUrl, tilesAttribution])

    useEffect(() => {
        handle.current?.setAccessPointsVisible(showAccessPoints)
    }, [showAccessPoints, tilesUrl, tilesAttribution])

    useImperativeHandle(ref, () => ({
        fitAll: () => handle.current?.fitAll() ?? false,
        fitTrack: (trackId) => handle.current?.fitTrack(trackId) ?? false,
        highlightTrack: (trackId) => handle.current?.highlightTrack(trackId),
        openPole: (poleId) => handle.current?.openPole(poleId) ?? false,
    }), [])

    return (
        <div role="region" aria-label={label} className="mto-geomap-frame">
            <div ref={element} data-testid="geo-map"/>
        </div>
    )
}
