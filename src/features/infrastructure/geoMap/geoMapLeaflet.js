import L from 'leaflet'

/**
 * El núcleo de dibujo del mapa cartográfico de la catenaria: recibe un elemento del DOM, las teselas y el
 * modelo de geoMapModel.js, y crea y mantiene el mapa de Leaflet. No sabe nada del dominio (pinta lo que el
 * modelo dice) ni de React o Mantine: con geoMapModel.js y geoMap.css se copia tal cual a otro proyecto
 * (mto-backoffice lo lleva igual).
 *
 * Ningún dato se convierte en HTML: los tooltips, los popups, las etiquetas y la leyenda se construyen con
 * nodos del DOM y textContent. No se usan las imágenes de marcador de Leaflet: los postes son circleMarker y
 * los accesos, un rombo dibujado con CSS, así que fuera de las teselas no se pide ningún recurso.
 *
 * Cómo se dibuja:
 * - cada tramo de catenaria, una polilínea blanca debajo (CASING_WEIGHT) y la de color encima (LINE_WEIGHT);
 * - los postes, desde el zoom POLES_FROM_ZOOM, más grandes desde LARGE_POLES_FROM_ZOOM, y con su código como
 *   etiqueta desde LABELS_FROM_ZOOM (solo los que se ven, y solo las etiquetas que no pisan a otra);
 * - los accesos a vía, que se quitan y se ponen con setAccessPointsVisible;
 * - las marcas del modelo (un defecto, un equipo), cada una con su popup: los avisos, siempre; los equipos, con los postes;
 * - la leyenda abajo a la izquierda, y la escala métrica y la atribución abajo a la derecha.
 */

export const POLES_FROM_ZOOM = 14
export const LARGE_POLES_FROM_ZOOM = 17
export const LABELS_FROM_ZOOM = 18
export const SMALL_POLE_RADIUS = 3
export const LARGE_POLE_RADIUS = 5
export const LINE_WEIGHT = 4
export const CASING_WEIGHT = 7
export const HIGHLIGHT_WEIGHT = 6
/** El zoom al que se acerca el mapa para enseñar un poste elegido desde fuera. */
export const POLE_FOCUS_ZOOM = 18

const MAX_ZOOM = 21
const MAX_NATIVE_ZOOM = 19
const TILES_REFERRER_POLICY = 'strict-origin-when-cross-origin'
const FIT_PADDING = [36, 36]
const FIT_MAX_ZOOM = 18
const POLES_PANE = 'mto-geomap-poles'
const ACCESS_PANE = 'mto-geomap-access'
const MARKS_PANE = 'mto-geomap-marks'
const DEFAULT_VIEW = Object.freeze({center: [40.2, -4.5], zoom: 5})

const DEFAULT_TEXTS = Object.freeze({
    sheet: 'Ficha',
    productionMap: 'Mapa de producción',
    legend: 'Leyenda',
    zoomIn: 'Acercar',
    zoomOut: 'Alejar',
    close: 'Cerrar',
})

/**
 * Crea el mapa en `container`, que tiene que tener alto.
 *
 * @param {HTMLElement} container
 * @param {object} [options]
 * @param {{url?: string|null, attribution?: string|null}} [options.tiles] las teselas XYZ; sin url, fondo liso
 * @param {(pole: object) => void} [options.onOpenSheet] «Ficha» de un poste: recibe el poste del modelo
 * @param {(pole: object) => void} [options.onOpenProductionMap] «Mapa de producción» de un poste; sin él, el
 *        enlace (pole.popup.productionMapHref) se sigue como cualquier enlace
 * @param {(href: string) => void} [options.onFollowLink] un enlace de un popup, si la aplicación lo navega ella; sin él,
 *        se sigue como cualquier enlace
 * @param {object} [options.texts] textos que sustituyen a los de por defecto (sheet, productionMap, legend,
 *        zoomIn, zoomOut, close)
 * @returns {GeoMapHandle}
 */
export function createGeoMap(container, options = {}) {
    const texts = {...DEFAULT_TEXTS, ...(options.texts ?? {})}
    const callbacks = {
        onOpenSheet: options.onOpenSheet ?? null,
        onOpenProductionMap: options.onOpenProductionMap ?? null,
        onFollowLink: options.onFollowLink ?? null,
    }
    container.classList.add('mto-geomap')

    const map = L.map(container, {
        center: DEFAULT_VIEW.center,
        zoom: DEFAULT_VIEW.zoom,
        minZoom: 3,
        maxZoom: MAX_ZOOM,
        zoomControl: false,
        attributionControl: false,
        zoomSnap: 0.5,
    })
    L.control.zoom({position: 'topleft', zoomInTitle: texts.zoomIn, zoomOutTitle: texts.zoomOut}).addTo(map)
    L.control.attribution({position: 'bottomright', prefix: false}).addTo(map).addAttribution('Leaflet')
    L.control.scale({position: 'bottomright', metric: true, imperial: false, maxWidth: 140}).addTo(map)

    const tiles = options.tiles ?? {}
    if (typeof tiles.url === 'string' && tiles.url.trim()) {
        container.classList.add('mto-geomap--tiles')
        L.tileLayer(tiles.url.trim(), {
            maxZoom: MAX_ZOOM,
            maxNativeZoom: MAX_NATIVE_ZOOM,
            // Leaflet vuelca la atribución como HTML: aquí llega escapada, como texto.
            attribution: escapeText(tiles.attribution ?? ''),
            // La página manda Referrer-Policy: no-referrer, y un servidor de teselas ajeno (OpenStreetMap, un
            // proveedor con la clave restringida por dominio) rechaza la petición que no dice de dónde viene.
            // Solo las teselas dicen su origen, sin ruta ni query; lo demás sigue sin decir nada.
            referrerPolicy: TILES_REFERRER_POLICY,
        }).addTo(map)
    }

    // Los postes van por encima de las líneas; los accesos, por encima de los postes, y las marcas, por encima de todo.
    map.createPane(POLES_PANE).style.zIndex = '450'
    map.createPane(ACCESS_PANE).style.zIndex = '460'
    map.createPane(MARKS_PANE).style.zIndex = '610'
    // Miles de postes se pintan mejor en un canvas; donde no lo hay (jsdom, en los tests), en SVG.
    const polesRenderer = typeof CanvasRenderingContext2D === 'undefined'
        ? L.svg({pane: POLES_PANE, padding: 0.3})
        : L.canvas({pane: POLES_PANE, padding: 0.3, tolerance: 4})

    const linesLayer = L.layerGroup().addTo(map)
    const polesLayer = L.featureGroup()
    const labelsLayer = L.layerGroup().addTo(map)
    const accessLayer = L.layerGroup()
    const pinsLayer = L.layerGroup().addTo(map)
    const equipmentLayer = L.layerGroup()
    const legend = legendControl(texts).addTo(map)
    const hoverTooltip = L.tooltip({direction: 'top', offset: [0, -6], className: 'mto-geomap-tooltip', opacity: 1})

    const state = {
        model: null,
        tracks: new Map(),
        poles: new Map(),
        markers: [],
        accessVisible: true,
        highlighted: null,
        radius: null,
        destroyed: false,
    }

    polesLayer.on('mouseover', (event) => {
        const pole = event.layer?.mtoPole
        if (pole) {
            hoverTooltip.setLatLng(event.layer.getLatLng()).setContent(textNode(pole.tooltip)).addTo(map)
        }
    })
    polesLayer.on('mouseout', () => hoverTooltip.remove())
    polesLayer.on('click', (event) => {
        const pole = event.layer?.mtoPole
        if (pole) {
            hoverTooltip.remove()
            openPopup(pole, false)
        }
    })

    /** El popup de un poste o de una marca: los dos dicen lo suyo en `popup`. */
    function openPopup(place, focus) {
        const popup = L.popup({className: 'mto-geomap-popup', maxWidth: 320, minWidth: 220, autoPanPadding: [24, 24], closeButton: true})
            .setLatLng([place.lat, place.lng])
            .setContent(popupContent(place, texts, callbacks, () => map.closePopup(popup)))
        popup.openOn(map)
        state.popup = popup
        state.openPoleId = isMark(place) ? null : place.id
        popup.on('remove', () => {
            if (state.popup === popup) {
                state.popup = null
                state.openPoleId = null
            }
        })
        const close = popup.getElement()?.querySelector('.leaflet-popup-close-button')
        if (close) {
            close.setAttribute('aria-label', texts.close)
            close.setAttribute('title', texts.close)
        }
        if (focus) {
            popup.getElement()?.querySelector('button, a[href]:not(.leaflet-popup-close-button)')?.focus({preventScroll: true})
        }
    }

    function syncZoom() {
        if (state.destroyed) {
            return
        }
        const zoom = map.getZoom()
        const visible = zoom >= POLES_FROM_ZOOM
        if (visible && !map.hasLayer(polesLayer)) {
            polesLayer.addTo(map)
            equipmentLayer.addTo(map)
        } else if (!visible && map.hasLayer(polesLayer)) {
            polesLayer.remove()
            equipmentLayer.remove()
            hoverTooltip.remove()
        }
        const radius = zoom >= LARGE_POLES_FROM_ZOOM ? LARGE_POLE_RADIUS : SMALL_POLE_RADIUS
        if (radius !== state.radius) {
            state.radius = radius
            for (const marker of state.markers) {
                marker.setRadius(radius)
            }
        }
        container.classList.toggle('mto-geomap--close', zoom >= LARGE_POLES_FROM_ZOOM)
        syncLabels()
    }

    /** Las etiquetas de los postes que se ven, desde el zoom 18: cada una donde no pise a otra, o ninguna. */
    function syncLabels() {
        labelsLayer.clearLayers()
        if (state.destroyed || map.getZoom() < LABELS_FROM_ZOOM) {
            return
        }
        const bounds = map.getBounds().pad(0.05)
        const visible = state.markers.filter((marker) => bounds.contains(marker.getLatLng()))
            .map((marker) => ({marker, point: map.latLngToContainerPoint(marker.getLatLng())}))
        // Una etiqueta tampoco pisa a un poste: cada uno ocupa su sitio antes de repartirlas.
        const placed = visible.map(({point}) => ({x: point.x - POLE_BOX / 2, y: point.y - POLE_BOX / 2, width: POLE_BOX, height: POLE_BOX}))
        for (const {marker, point} of visible) {
            const pole = marker.mtoPole
            const latLng = marker.getLatLng()
            const spot = labelSpot(point, pole.code, placed)
            if (!spot) {
                continue
            }
            placed.push(spot.box)
            L.marker(latLng, {
                interactive: false,
                keyboard: false,
                pane: 'tooltipPane',
                icon: L.divIcon({className: 'mto-geomap-label', html: labelElement(pole.code), iconSize: [spot.width, LABEL_HEIGHT], iconAnchor: spot.anchor}),
            }).addTo(labelsLayer)
        }
    }

    function applyHighlight() {
        for (const [id, track] of state.tracks) {
            const on = id === state.highlighted
            for (const line of track.lines) {
                line.setStyle({weight: on ? HIGHLIGHT_WEIGHT : LINE_WEIGHT})
                if (on) {
                    line.bringToFront()
                }
            }
            for (const casing of track.casings) {
                casing.setStyle({weight: on ? HIGHLIGHT_WEIGHT + (CASING_WEIGHT - LINE_WEIGHT) : CASING_WEIGHT})
            }
        }
    }

    function fit(bounds, maxZoom = FIT_MAX_ZOOM) {
        if (!bounds || state.destroyed) {
            return false
        }
        map.invalidateSize({pan: false})
        const [[south, west], [north, east]] = bounds
        if (south === north && west === east) {
            map.setView([south, west], Math.min(maxZoom, LARGE_POLES_FROM_ZOOM), {animate: false})
        } else {
            map.fitBounds(bounds, {padding: FIT_PADDING, maxZoom, animate: false})
        }
        return true
    }

    map.on('zoomend', syncZoom)
    map.on('moveend', syncLabels)

    const handle = {
        /** El mapa de Leaflet, por si quien lo monta necesita algo más (los tests lo usan). */
        map,

        /**
         * Pinta un modelo (buildGeoMapModel). Con fit, encuadra todos sus postes; sin él, la vista no se mueve
         * (un color nuevo, un mapa de producción que llega).
         */
        setModel(model, {fit: fitAll = false} = {}) {
            if (state.destroyed) {
                return
            }
            // El popup abierto sobrevive a un repintado sin encuadre (un mapa de producción que llega mientras
            // se lee el de un poste): se vuelve a abrir, con sus datos de ahora y el foco donde estaba.
            const reopen = fitAll ? null : state.openPoleId ?? null
            const focused = reopen != null && Boolean(state.popup?.getElement()?.contains(document.activeElement))
            state.model = model ?? null
            state.tracks = new Map()
            state.poles = new Map()
            state.markers = []
            state.radius = null
            linesLayer.clearLayers()
            polesLayer.clearLayers()
            accessLayer.clearLayers()
            pinsLayer.clearLayers()
            equipmentLayer.clearLayers()
            map.closePopup()
            hoverTooltip.remove()

            for (const track of model?.tracks ?? []) {
                const entry = {casings: [], lines: [], bounds: track.bounds}
                for (const segment of track.segments) {
                    entry.casings.push(L.polyline(segment.points, {
                        color: '#ffffff', weight: CASING_WEIGHT, opacity: 0.9 * (segment.opacity ?? 1), lineCap: 'round', lineJoin: 'round', interactive: false,
                    }).addTo(linesLayer))
                }
                for (const segment of track.segments) {
                    entry.lines.push(L.polyline(segment.points, {
                        color: segment.color, weight: LINE_WEIGHT, opacity: segment.opacity ?? 1, lineCap: 'round', lineJoin: 'round',
                        dashArray: segment.dashed ? '2 9' : null, interactive: false, className: 'mto-geomap-line',
                    }).addTo(linesLayer))
                }
                state.tracks.set(track.id, entry)
                for (const pole of track.poles) {
                    const marker = L.circleMarker([pole.lat, pole.lng], {
                        renderer: polesRenderer, pane: POLES_PANE, radius: SMALL_POLE_RADIUS, color: pole.border, weight: 1.5, opacity: 1,
                        fillColor: pole.color, fillOpacity: pole.opacity, className: 'mto-geomap-pole', bubblingMouseEvents: false,
                    })
                    marker.mtoPole = pole
                    polesLayer.addLayer(marker)
                    state.markers.push(marker)
                    state.poles.set(pole.id, pole)
                }
            }
            for (const point of model?.accessPoints ?? []) {
                const marker = L.marker([point.lat, point.lng], {
                    pane: ACCESS_PANE,
                    keyboard: false,
                    icon: L.divIcon({className: 'mto-geomap-access', html: accessElement(point), iconSize: [16, 16], iconAnchor: [8, 8]}),
                })
                marker.bindTooltip(textNode(point.tooltip), {direction: 'top', offset: [0, -8], className: 'mto-geomap-tooltip', opacity: 1})
                accessLayer.addLayer(marker)
            }
            for (const mark of model?.marks ?? []) {
                const [right, down] = mark.offset ?? [0, 0]
                const marker = L.marker([mark.lat, mark.lng], {
                    pane: MARKS_PANE,
                    keyboard: true,
                    alt: mark.tooltip,
                    // Un aviso que sigue abierto se ve siempre, también donde se amontonan.
                    zIndexOffset: mark.hollow ? 0 : 1000,
                    icon: L.divIcon({
                        className: `mto-geomap-mark mto-geomap-mark--${mark.shape}`, html: markElement(mark), iconSize: [MARK_BOX, MARK_BOX],
                        iconAnchor: [MARK_BOX / 2 - right, MARK_BOX / 2 - down],
                    }),
                })
                marker.bindTooltip(textNode(mark.tooltip), {direction: 'top', offset: [right, down - 9], className: 'mto-geomap-tooltip', opacity: 1})
                marker.on('click', () => {
                    marker.closeTooltip()
                    openPopup(mark, false)
                })
                marker.on('add', () => marker.getElement()?.setAttribute('aria-label', mark.tooltip))
                ;(mark.shape === 'pin' ? pinsLayer : equipmentLayer).addLayer(marker)
            }
            legend.update(model?.legend ?? [])
            applyHighlight()
            if (fitAll) {
                fit(model?.bounds ?? null)
            }
            syncZoom()
            if (reopen != null && state.poles.has(reopen)) {
                openPopup(state.poles.get(reopen), focused)
            }
        },

        /** Quita o pone los accesos a vía. */
        setAccessPointsVisible(visible) {
            state.accessVisible = visible !== false
            if (state.accessVisible && !map.hasLayer(accessLayer)) {
                accessLayer.addTo(map)
            } else if (!state.accessVisible && map.hasLayer(accessLayer)) {
                accessLayer.remove()
            }
        },

        /** Encuadra todos los postes del modelo. */
        fitAll() {
            return fit(state.model?.bounds ?? null)
        },

        /** Encuadra una vía; falso si no tiene postes situados. */
        fitTrack(trackId) {
            return fit(state.tracks.get(trackId)?.bounds ?? null)
        },

        /** Resalta una vía (su línea, más gruesa y por encima); con null, ninguna. */
        highlightTrack(trackId) {
            state.highlighted = trackId ?? null
            applyHighlight()
        },

        /** Lleva el mapa a un poste y abre su popup con el foco en su primera acción; falso si no está. */
        openPole(poleId) {
            const pole = state.poles.get(poleId)
            if (!pole || state.destroyed) {
                return false
            }
            map.invalidateSize({pan: false})
            map.setView([pole.lat, pole.lng], Math.max(map.getZoom(), POLE_FOCUS_ZOOM), {animate: false})
            openPopup(pole, true)
            return true
        },

        /** Cambia a quién se avisa, sin volver a pintar. */
        setCallbacks(next = {}) {
            callbacks.onOpenSheet = next.onOpenSheet ?? null
            callbacks.onOpenProductionMap = next.onOpenProductionMap ?? null
            callbacks.onFollowLink = next.onFollowLink ?? null
        },

        /** El contenedor cambió de tamaño. */
        resize() {
            if (!state.destroyed) {
                map.invalidateSize({pan: false})
                syncLabels()
            }
        },

        destroy() {
            if (state.destroyed) {
                return
            }
            state.destroyed = true
            map.off()
            map.remove()
            container.classList.remove('mto-geomap', 'mto-geomap--tiles', 'mto-geomap--close')
        },
    }
    handle.setAccessPointsVisible(true)
    return handle
}

/** El hueco de una marca, en px: lo que se puede pulsar, más grande que lo que se ve. */
const MARK_BOX = 20

const isMark = (place) => place.shape !== undefined

const LABEL_HEIGHT = 16
const LABEL_CHAR = 6.7
const LABEL_GAP = 9
const POLE_BOX = 12

/**
 * Dónde cabe la etiqueta de un poste sin pisar a las ya puestas: encima, debajo, a la derecha o a la
 * izquierda de su punto; nulo si no cabe en ningún lado. La letra es monoespaciada, así que el ancho sale de
 * los caracteres.
 */
export function labelSpot(point, text, placed) {
    const width = Math.ceil(String(text).length * LABEL_CHAR) + 10
    const candidates = [
        {x: point.x - width / 2, y: point.y - LABEL_GAP - LABEL_HEIGHT},
        {x: point.x - width / 2, y: point.y + LABEL_GAP},
        {x: point.x + LABEL_GAP, y: point.y - LABEL_HEIGHT / 2},
        {x: point.x - LABEL_GAP - width, y: point.y - LABEL_HEIGHT / 2},
    ]
    for (const candidate of candidates) {
        const box = {x: candidate.x, y: candidate.y, width, height: LABEL_HEIGHT}
        if (!placed.some((other) => overlaps(box, other))) {
            return {box, width, anchor: [point.x - candidate.x, point.y - candidate.y]}
        }
    }
    return null
}

function overlaps(one, other) {
    const margin = 2
    return one.x < other.x + other.width + margin && other.x < one.x + one.width + margin
        && one.y < other.y + other.height + margin && other.y < one.y + one.height + margin
}

function textNode(text) {
    const node = document.createElement('span')
    node.textContent = String(text ?? '')
    return node
}

function labelElement(text) {
    const node = document.createElement('span')
    node.className = 'mto-geomap-label-text'
    node.textContent = String(text ?? '')
    return node
}

function accessElement(point) {
    const node = document.createElement('span')
    node.className = 'mto-geomap-access-mark'
    node.style.background = point.color
    if (point.enabled === false) {
        node.style.opacity = '0.45'
    }
    return node
}

/** Una marca: llena o hueca, con lo que lleve escrito, que se lee de cerca. */
function markElement(mark) {
    const node = document.createElement('span')
    node.className = 'mto-geomap-mark-shape'
    node.style.background = mark.hollow ? '#ffffff' : mark.color
    node.style.borderColor = mark.hollow ? mark.color : '#ffffff'
    node.style.color = mark.hollow ? '#14261c' : mark.ink ?? '#ffffff'
    if (mark.faded) {
        node.style.opacity = '0.25'
    }
    node.textContent = mark.text ?? ''
    return node
}

/** Un enlace de un popup: lo navega la aplicación si lo dice, y con Ctrl o el botón central, el navegador. */
function linkElement(href, text, follow) {
    const link = document.createElement('a')
    link.className = 'mto-geomap-button'
    link.href = href
    link.textContent = text
    link.addEventListener('click', (event) => {
        if (follow && !event.ctrlKey && !event.metaKey && !event.shiftKey && event.button === 0) {
            event.preventDefault()
            follow()
        }
    })
    return link
}

/** El contenido del popup de un poste o de una marca: su título, sus datos y sus acciones. */
function popupContent(pole, texts, callbacks, close) {
    const root = document.createElement('div')
    root.className = 'mto-geomap-popup-body'

    const title = document.createElement('div')
    title.className = 'mto-geomap-popup-title'
    const swatch = document.createElement('span')
    swatch.className = 'mto-geomap-popup-swatch'
    swatch.style.background = pole.color
    swatch.style.borderColor = pole.border && pole.border !== '#ffffff' ? pole.border : pole.color
    title.append(swatch, textNode(pole.popup.title))
    root.append(title)

    if (pole.popup.note) {
        const note = document.createElement('div')
        note.className = 'mto-geomap-popup-note'
        note.textContent = pole.popup.note
        root.append(note)
    }

    const list = document.createElement('dl')
    list.className = 'mto-geomap-popup-rows'
    for (const [label, value] of pole.popup.rows) {
        const term = document.createElement('dt')
        term.textContent = label
        const detail = document.createElement('dd')
        detail.textContent = value
        list.append(term, detail)
    }
    root.append(list)

    const actions = document.createElement('div')
    actions.className = 'mto-geomap-popup-actions'
    if (!isMark(pole)) {
        const sheet = document.createElement('button')
        sheet.type = 'button'
        sheet.className = 'mto-geomap-button mto-geomap-button--primary'
        sheet.textContent = texts.sheet
        sheet.addEventListener('click', () => {
            close()
            callbacks.onOpenSheet?.(pole)
        })
        actions.append(sheet)
    }
    if (pole.popup.productionMapHref) {
        const {onOpenProductionMap} = callbacks
        actions.append(linkElement(pole.popup.productionMapHref, texts.productionMap, onOpenProductionMap && (() => onOpenProductionMap(pole))))
    }
    for (const {label, href} of pole.popup.links ?? []) {
        const {onFollowLink} = callbacks
        actions.append(linkElement(href, label, onFollowLink && (() => onFollowLink(href))))
    }
    if (actions.childElementCount > 0) {
        root.append(actions)
    }
    return root
}

/** La leyenda, abajo a la izquierda: una muestra y su texto por entrada del modelo. */
function legendControl(texts) {
    const control = L.control({position: 'bottomleft'})
    let root = null
    control.onAdd = () => {
        root = document.createElement('div')
        root.className = 'mto-geomap-legend'
        root.setAttribute('role', 'group')
        root.setAttribute('aria-label', texts.legend)
        L.DomEvent.disableClickPropagation(root)
        L.DomEvent.disableScrollPropagation(root)
        return root
    }
    control.update = (entries) => {
        if (!root) {
            return
        }
        root.replaceChildren(...entries.map((entry) => {
            const row = document.createElement('div')
            row.className = 'mto-geomap-legend-row'
            row.append(legendSwatch(entry), textNode(entry.label))
            return row
        }))
        root.hidden = entries.length === 0
    }
    return control
}

function legendSwatch(entry) {
    const swatch = document.createElement('span')
    swatch.className = `mto-geomap-legend-swatch mto-geomap-legend-swatch--${entry.kind}`
    swatch.setAttribute('aria-hidden', 'true')
    const colors = entry.colors ?? []
    if (entry.kind === 'line') {
        for (const color of colors) {
            const piece = document.createElement('span')
            piece.style.borderTop = `4px ${entry.dashed ? 'dotted' : 'solid'} ${color}`
            swatch.append(piece)
        }
    } else {
        const mark = document.createElement('span')
        mark.style.background = entry.hollow ? '#ffffff' : colors[0] ?? '#868e96'
        if (entry.hollow) {
            mark.style.border = `2px solid ${colors[0]}`
        }
        swatch.append(mark)
    }
    return swatch
}

function escapeText(text) {
    return String(text).replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`)
}

/**
 * @typedef {object} GeoMapHandle
 * @property {import('leaflet').Map} map
 * @property {(model: object|null, options?: {fit?: boolean}) => void} setModel
 * @property {(visible: boolean) => void} setAccessPointsVisible
 * @property {() => boolean} fitAll
 * @property {(trackId: number) => boolean} fitTrack
 * @property {(trackId: number|null) => void} highlightTrack
 * @property {(poleId: number) => boolean} openPole
 * @property {(callbacks: {onOpenSheet?: Function, onOpenProductionMap?: Function, onFollowLink?: Function}) => void} setCallbacks
 * @property {() => void} resize
 * @property {() => void} destroy
 */
