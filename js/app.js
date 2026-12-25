/*=======================================================================
        GEOSPATIAL PERÚ - app.js (Versión Consolidada y Optimizada)
        Controlador principal GIS con Integración Científica, ANPs y GEE
        
        AUTOR ORIGINAL: Ing. Ambiental Alessandro Alonso Ahualla Molina
        CANAL DE YOUTUBE: Proyectos SIG
        LINK CANAL: https://youtube.com/@proyectossig?si=odNULsfVOKs7vOdW
        ID CANAL: UCisFhGgE5XmibX07QTUFhaA
=======================================================================*/

/*=========================================
    1. INICIALIZACIÓN DEL MAPA LEAFLET
=========================================*/
const map = L.map('main-map').setView([-9.19, -75.0152], 6);

// Capas Base
const osm = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
}).addTo(map);

const esriSat = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
    attribution: 'Tiles &copy; Esri'
});

// Control de Capas Base
L.control.layers({
    "OpenStreetMap": osm,
    "Satelital (Esri)": esriSat
}, null, { position: 'topright' }).addTo(map);

let capaGeoJson = null; // Capa para dibujar el polígono seleccionado
let marker = null;      // Marcador informativo flotante
let capaSatelitalGEE = null;
let ultimaGeometriaConsultada = null;
let ultimaConsultaParametros = null;
let capaPremiumLaboratorio = null;

// Puente público y de mismo origen para el Laboratorio Premium.
// La geometría solo se expone después de una consulta geoespacial válida.
window.GP_LAB_BRIDGE = {
    getGeometry() {
        const geometry = ultimaGeometriaConsultada ||
            ultimaConsultaParametros?.geometria ||
            window.ultimaConsultaGeoespacial?.geometria ||
            null;
        if (!geometry) return null;
        return JSON.parse(JSON.stringify(geometry));
    },
    showTile(tileUrl) {
        if (typeof tileUrl !== "string" || !tileUrl.startsWith("https://")) {
            throw new Error("El servicio no devolvió una URL cartográfica válida.");
        }
        if (capaPremiumLaboratorio && map.hasLayer(capaPremiumLaboratorio)) {
            map.removeLayer(capaPremiumLaboratorio);
        }
        capaPremiumLaboratorio = L.tileLayer(tileUrl, {
            maxZoom: 20,
            opacity: 0.88,
            attribution: "Google Earth Engine · GEOSPATIAL_PERU"
        }).addTo(map);
        capaPremiumLaboratorio.bringToFront();
        return true;
    },
    clearTile() {
        if (capaPremiumLaboratorio && map.hasLayer(capaPremiumLaboratorio)) {
            map.removeLayer(capaPremiumLaboratorio);
        }
        capaPremiumLaboratorio = null;
        return true;
    },
    getReady() {
        return Boolean(ultimaGeometriaConsultada || ultimaConsultaParametros?.geometria || window.ultimaConsultaGeoespacial?.geometria);
    }
};

/*=========================================
    2. CAPTURA DE ELEMENTOS DEL DOM
=========================================*/
const tipoConsulta    = document.getElementById("tipoConsulta");
const grupoAmbiental  = document.getElementById("grupoAmbiental");
const capaAmbiental   = document.getElementById("capaAmbiental");
const nombreArea      = document.getElementById("nombreArea");

const departamento    = document.getElementById("departamento");
const provincia       = document.getElementById("provincia");
const distrito        = document.getElementById("distrito");
const grupoPolitico   = document.getElementById("grupoPolitico");

const anioInicio      = document.getElementById("anioInicio");
const anioFinal       = document.getElementById("anioFinal");
const satelite        = document.getElementById("satelite");
const indice          = document.getElementById("indice");
const objetivo        = document.getElementById("objetivo");

const btnConsultar    = document.getElementById("consultar");
const btnLimpiar      = document.getElementById("limpiar");

// Paneles de información rápida
const indiceNombre    = document.getElementById("indiceNombre");
const sensor          = document.getElementById("sensor");
const anio            = document.getElementById("anio");

// Tabla de historial de consultas
const tabla           = document.getElementById("tablaResultados");

// Tarjetas de resultados
const areaTotal       = document.getElementById("resArea") || document.querySelector(".result-card:nth-child(1) h1");
const valorProm       = document.getElementById("resProm") || document.querySelector(".result-card:nth-child(2) h1");
const valorMax        = document.getElementById("resMax") || document.querySelector(".result-card:nth-child(3) h1");
const valorMin        = document.getElementById("resMin") || document.querySelector(".result-card:nth-child(4) h1");

// Botones de Herramientas y Exportación
const btnGps          = document.getElementById("btnGps") || document.querySelector(".toolbar-right button:nth-child(2)");
const btnFullscreen   = document.getElementById("btnFullscreen") || document.querySelector(".toolbar-right button:nth-child(3)");
const btnTiff         = document.getElementById("btnTiff");
const btnShp          = document.getElementById("btnShp");
const btnPng          = document.getElementById("btnPng");
const btnPdf          = document.getElementById("btnPdf");

/*=========================================
    3. CONSTANTES Y MATRICES CIENTÍFICAS
=========================================*/
const indicesPorObjetivo = {
    "Vegetación": ["NDVI", "EVI", "SAVI", "MSAVI", "GCI", "ARVI", "NDRE"],
    "Agua": ["NDWI", "MNDWI", "NDMI", "LSWI"],
    "Área Glacial": ["NDSI"],
    "Temperatura": ["LST"],
    "Suelo": ["BSI", "BAI"],
    "Área Urbana": ["NDBI"],
    "Incendios y Antropización": ["NBR", "BAI", "BSI"]
};

const limitesSatelites = {
    "Landsat 5": { min: 1984, max: 2011, def: 2010 },
    "Landsat 7": { min: 1999, max: 2024, def: 2010 },
    "Landsat 8": { min: 2013, max: 2026, def: 2020 },
    "Landsat 9": { min: 2021, max: 2026, def: 2024 },
    "Sentinel 1": { min: 2014, max: 2026, def: 2024 },
    "Sentinel 2": { min: 2015, max: 2026, def: 2024 },
    "Sentinel 3": { min: 2016, max: 2026, def: 2024 }
};

const BASE_URL_API_REAL = "https://geovisor-uwu.onrender.com";

/*=========================================
    4. INICIALIZACIÓN
=========================================*/
window.onload = async () => {
    try {
        await cargarDepartamentosReal(); 
        actualizarIndicesPorObjetivo(); 
        validarYFiltrarAniosPorSatelite(); 
        escucharCambiosTipoConsulta();
        aplicarModoConsulta(); 
        
        // Despertar backend en segundo plano
        fetch(`${BASE_URL_API_REAL}/`).catch(() => console.log("Despertando servidor Render..."));

    } catch (error) {
        console.error("⚠️ Error en inicialización:", error);
    } finally {
        const loader = document.getElementById("loader");
        if (loader) {
            loader.style.opacity = '0';
            setTimeout(() => { loader.style.display = "none"; }, 500);
        }
    }
    setTimeout(() => { map.invalidateSize(); }, 400); 
};

// Controles de navegación presentes en el panel del mapa.
const btnBaseMap = document.getElementById("btnBaseMap");
const btnSatellite = document.getElementById("btnSatellite");
const btnZoomIn = document.getElementById("btnZoomIn");
const btnZoomOut = document.getElementById("btnZoomOut");
if (btnBaseMap) btnBaseMap.addEventListener("click", () => {
    if (map.hasLayer(esriSat)) map.removeLayer(esriSat);
    if (!map.hasLayer(osm)) osm.addTo(map);
});
if (btnSatellite) btnSatellite.addEventListener("click", () => {
    if (map.hasLayer(osm)) map.removeLayer(osm);
    if (!map.hasLayer(esriSat)) esriSat.addTo(map);
});
if (btnZoomIn) btnZoomIn.addEventListener("click", () => map.zoomIn());
if (btnZoomOut) btnZoomOut.addEventListener("click", () => map.zoomOut());

/*=========================================
    5. CONTROLADORES DE INTERFAZ DINÁMICA
=========================================*/
function deshabilitarUbigeo(deshabilitar) {
    if (departamento) departamento.disabled = deshabilitar;
    if (provincia) provincia.disabled = deshabilitar;
    if (distrito) distrito.disabled = deshabilitar;
}

async function actualizarAreasEspecificas() {
    if (!capaAmbiental || !nombreArea) return;
    const capa = capaAmbiental.value;
    nombreArea.disabled = true;
    nombreArea.innerHTML = '<option value="">Cargando catálogo oficial...</option>';
    if (!capa || capa === "Seleccione...") {
        nombreArea.innerHTML = '<option value="">Seleccione una categoría primero...</option>';
        return;
    }
    try {
        if (!catalogoANP) {
            const response = await fetch("data/catalogo_anp.json", { cache: "no-cache" });
            if (!response.ok) throw new Error("No se pudo descargar el catálogo ANP (" + response.status + ").");
            catalogoANP = await response.json();
        }
        const items = catalogoANP[capa] || [];
        nombreArea.innerHTML = '<option value="">Seleccione un área...</option>';
        items.forEach(item => {
            const option = document.createElement("option");
            option.value = item.name;
            option.textContent = item.name + (item.location ? " — " + item.location : "");
            nombreArea.appendChild(option);
        });
        if (!items.length) {
            nombreArea.innerHTML = '<option value="">No hay registros para esta categoría.</option>';
            return;
        }
        nombreArea.disabled = false;
    } catch (error) {
        console.error("Error cargando catálogo ANP:", error);
        nombreArea.innerHTML = '<option value="">Error cargando catálogo ANP</option>';
    }
}

function actualizarIndicesPorObjetivo() {
    if (!objetivo || !indice) return;
    indice.innerHTML = "";
    const radar = satelite?.value === "Sentinel 1";
    const lista = radar
        ? (["Vegetación", "Agua"].includes(objetivo.value) ? ["VV", "VH", "VV_VH_RATIO", "RVI"] : [])
        : (indicesPorObjetivo[objetivo.value] || []);
    const listaS3 = ["NDVI","EVI","SAVI","GCI","MSAVI","ARVI","NDRE","NDWI"];
    const listaS2 = ["NDVI","EVI","SAVI","GCI","MSAVI","ARVI","NDRE","NDWI","MNDWI","NDMI","LSWI","NDSI","BSI","NBR","BAI","NDBI"];
    const listaLandsat = ["NDVI","EVI","SAVI","GCI","MSAVI","ARVI","NDWI","MNDWI","NDMI","LSWI","NDSI","BAI","BSI","NBR","NDBI","LST"];
    const compatibles = satelite?.value === "Sentinel 3" ? lista.filter(ind => listaS3.includes(ind)) : satelite?.value === "Sentinel 2" ? lista.filter(ind => listaS2.includes(ind)) : satelite?.value === "Sentinel 1" ? lista : lista.filter(ind => listaLandsat.includes(ind) && (ind !== "NDRE"));
    if (!compatibles.length) {
        const opt = document.createElement("option");
        opt.value = "";
        opt.textContent = radar ? "No hay métricas radar disponibles" : "No hay índices compatibles con este sensor";
        opt.disabled = true;
        opt.selected = true;
        indice.appendChild(opt);
        indice.disabled = true;
    } else {
        indice.disabled = false;
    }
    compatibles.forEach(ind => {
        const opt = document.createElement("option");
        opt.value = ind;
        opt.textContent = radar ? ({VV:"VV (dB)",VH:"VH (dB)",VV_VH_RATIO:"Relación VV/VH",RVI:"Radar Vegetation Index"}[ind]) : ind;
        indice.appendChild(opt);
    });
    const note = document.getElementById("sensorScientificNote");
    if (note) {
        if (radar) note.textContent = "Sentinel-1 SAR: análisis radar VV/VH y RVI. No calcula NDVI ni índices ópticos.";
        else if (satelite?.value === "Sentinel 3") note.textContent = "Sentinel-3 OLCI: radiancia TOA a 300 m; índices espectrales orientativos, no comparables directamente con reflectancia de superficie.";
        else if (objetivo?.value === "Área Glacial") note.textContent = "Análisis glaciar óptico: NDSI (Green/SWIR) para delimitar nieve y hielo superficial. Verifica umbral, sombras, nubes y fecha; no equivale por sí solo a un inventario glaciar validado.";
        else note.textContent = "Reflectancia de superficie Landsat/Sentinel-2. Resolución e índices disponibles según bandas del sensor.";
    }
}

if (objetivo) objetivo.addEventListener("change", actualizarIndicesPorObjetivo);

function validarYFiltrarAniosPorSatelite() {
    if (!satelite || !anioInicio || !anioFinal) return;
    const rango = limitesSatelites[satelite.value] || { min: 1985, max: 2026, def: 2020 };
    const vIni = parseInt(anioInicio.value);
    const vFin = parseInt(anioFinal.value);

    anioInicio.innerHTML = "";
    anioFinal.innerHTML = "";

    for (let i = rango.min; i <= rango.max; i++) {
        let opt1 = document.createElement("option");
        opt1.value = i;
        opt1.textContent = i;
        anioInicio.appendChild(opt1);
        anioFinal.appendChild(opt1.cloneNode(true));
    }

    anioInicio.value = (vIni >= rango.min && vIni <= rango.max) ? vIni : rango.def;
    anioFinal.value = (vFin >= rango.min && vFin <= rango.max) ? vFin : rango.def;
}

if (satelite) satelite.addEventListener("change", () => { validarYFiltrarAniosPorSatelite(); actualizarIndicesPorObjetivo(); });

/*=========================================
    6. UBIGEO REAL PERUANO
=========================================*/
let ubigeoOficial = [];
let catalogoANP = null;

async function cargarDepartamentosReal() {
    if (!departamento || !provincia || !distrito) return;
    departamento.disabled = true;
    provincia.disabled = true;
    distrito.disabled = true;
    departamento.innerHTML = '<option value="">Cargando departamentos oficiales...</option>';
    try {
        const response = await fetch("data/ubigeo_oficial.json", { cache: "no-cache" });
        if (!response.ok) throw new Error("No se pudo cargar el ubigeo oficial (" + response.status + ").");
        ubigeoOficial = await response.json();
        const departamentos = [...new Set(ubigeoOficial.map(r => r.departamento))].sort((a,b)=>a.localeCompare(b,"es"));
        departamento.innerHTML = '<option value="">Seleccione departamento...</option>';
        departamentos.forEach(nombre => {
            const option = document.createElement("option");
            option.value = nombre;
            option.textContent = nombre;
            departamento.appendChild(option);
        });
        departamento.disabled = false;
        provincia.innerHTML = '<option value="">Seleccione primero un departamento...</option>';
        distrito.innerHTML = '<option value="">Seleccione primero una provincia...</option>';
    } catch (error) {
        console.error("Error cargando ubigeo oficial:", error);
        departamento.innerHTML = '<option value="">Error cargando departamentos</option>';
    }
}

function escucharCambiosTipoConsulta() {
    if (tipoConsulta) tipoConsulta.addEventListener("change", aplicarModoConsulta);
    if (capaAmbiental) capaAmbiental.addEventListener("change", actualizarAreasEspecificas);
    if (departamento) departamento.addEventListener("change", () => {
        const dep = departamento.value;
        provincia.innerHTML = '<option value="">Seleccione provincia...</option>';
        distrito.innerHTML = '<option value="">Seleccione primero una provincia...</option>';
        distrito.disabled = true;
        const provincias = [...new Set(ubigeoOficial.filter(r => r.departamento === dep).map(r => r.provincia))]
            .sort((a,b)=>a.localeCompare(b,"es"));
        provincias.forEach(nombre => {
            const option = document.createElement("option");
            option.value = nombre;
            option.textContent = nombre;
            provincia.appendChild(option);
        });
        provincia.disabled = !dep;
    });
    if (provincia) provincia.addEventListener("change", () => {
        const dep = departamento.value, prov = provincia.value;
        distrito.innerHTML = '<option value="">Seleccione distrito...</option>';
        const distritos = [...new Set(ubigeoOficial.filter(r => r.departamento === dep && r.provincia === prov).map(r => r.distrito))]
            .sort((a,b)=>a.localeCompare(b,"es"));
        distritos.forEach(nombre => {
            const option = document.createElement("option");
            option.value = nombre;
            option.textContent = nombre;
            distrito.appendChild(option);
        });
        distrito.disabled = !prov;
    });
}

function aplicarModoConsulta() {
    const ambiental = !tipoConsulta || tipoConsulta.value === "conservacion";
    if (grupoAmbiental) grupoAmbiental.style.display = ambiental ? "block" : "none";
    if (grupoPolitico) grupoPolitico.style.display = ambiental ? "none" : "block";
    [departamento, provincia, distrito].forEach(el => { if (el) el.disabled = ambiental; });
    if (capaAmbiental) capaAmbiental.disabled = !ambiental;
    if (nombreArea && ambiental && (!nombreArea.options.length || capaAmbiental?.value === "Seleccione...")) nombreArea.disabled = true;
}

function fusionarGeometrias(features) {
    if (features.length === 1) return features[0].geometry;
    let coordinates = [];
    features.forEach(f => {
        if (!f.geometry) return;
        if (f.geometry.type === "Polygon") coordinates.push(f.geometry.coordinates);
        else if (f.geometry.type === "MultiPolygon") coordinates = coordinates.concat(f.geometry.coordinates);
        else if (f.geometry.type === "GeometryCollection") f.geometry.geometries.forEach(g => { if (g.type === "Polygon") coordinates.push(g.coordinates); else if (g.type === "MultiPolygon") coordinates = coordinates.concat(g.coordinates); });
    });
    if (!coordinates.length) throw new Error("Las entidades seleccionadas no contienen geometrías poligonales válidas.");
    return { type: "MultiPolygon", coordinates: coordinates };
}

/*=========================================
    8. EVENTO CENTRAL DE CONSULTA
=========================================*/
if (btnConsultar) {
    btnConsultar.addEventListener("click", async () => {
        const isAmbiental = tipoConsulta && tipoConsulta.value === "conservacion";
        const dep = departamento?.value || "";
        const prov = provincia?.value || "";
        const dist = distrito?.value || "";
        const ind = indice?.value || "";
        const sat = satelite?.value || "";
        const anioIni = anioInicio?.value || "";
        const anioFin = anioFinal?.value || "";
        const capaAmb = capaAmbiental?.value || "";
        const nomArea = nombreArea?.value || "";

        if (!ind) {
            alert("El sensor seleccionado no ofrece un índice compatible con el objetivo elegido. Cambia el objetivo o el sensor.");
            return;
        }
        if (!anioIni || !anioFin || !Number.isFinite(Number(anioIni)) || !Number.isFinite(Number(anioFin))) {
            alert("Selecciona un año válido para el análisis.");
            return;
        }
        if (parseInt(anioIni) > parseInt(anioFin)) {
            alert("⚠️ Error: El Año Inicial no puede ser mayor que el Año Final.");
            return;
        }

        const loader = document.getElementById("loader");
        if (loader) loader.style.display = "flex";
        ultimaGeometriaConsultada = null;
        ultimaConsultaParametros = null;
        if (window.ultimaConsultaGeoespacial) window.ultimaConsultaGeoespacial = null;
        window.resetDashboardGEE?.("Procesando nueva consulta…");
        btnConsultar.disabled = true;
        btnConsultar.dataset.originalText = btnConsultar.textContent;
        btnConsultar.textContent = 'Procesando análisis…';

        // Limpieza de capas anteriores
        if (capaGeoJson && map.hasLayer(capaGeoJson)) map.removeLayer(capaGeoJson);
        if (marker && map.hasLayer(marker)) map.removeLayer(marker);
        if (capaSatelitalGEE && map.hasLayer(capaSatelitalGEE)) map.removeLayer(capaSatelitalGEE);

        let archivosAPescar = [];
        let propiedadFiltro = "";
        let valorFiltro = "";
        let tituloPopup = "";

        if (isAmbiental) {
            if (!capaAmb || capaAmb === "Seleccione..." || !nomArea || nomArea === "Seleccione...") {
                alert("⚠️ Selecciona una categoría y área de estudio ambiental.");
                if (loader) loader.style.display = "none";
                return;
            }
            if (capaAmb === "acp") archivosAPescar = ["acp.geojson"];
            else if (capaAmb === "acr") archivosAPescar = ["acr.geojson"];
            else if (capaAmb === "zona_reservada") archivosAPescar = ["zona_reservada.geojson"];
            else if (capaAmb === "anpdefinitivas") archivosAPescar = ["anpdefinitivas.geojson"];
            else if (capaAmb === "zona_de_amortiguamiento") archivosAPescar = ["zona_de_amortiguamiento1.geojson", "zona_de_amortiguamiento2.geojson"];
            
            valorFiltro = nomArea;
            tituloPopup = `Área: ${nomArea.toUpperCase()}`;
        } else {
            if (!dep || dep === "Seleccione...") {
                alert("⚠️ Selecciona al menos un departamento para iniciar.");
                if (loader) loader.style.display = "none";
                return;
            }
            if (dist && dist !== "Seleccione...") {
                archivosAPescar = ["distrito1.geojson", "distrito2.geojson", "distrito3.geojson", "distrito4.geojson", "distrito5.geojson", "distrito6.geojson", "distrito7.geojson"];
                propiedadFiltro = "DISTRITO";
                valorFiltro = dist;
                tituloPopup = `Distrito: ${dist}`;
            } else if (prov && prov !== "Seleccione...") {
                archivosAPescar = ["provincia1.geojson", "provincia2.geojson", "provincia3.geojson", "provincia4.geojson"];
                propiedadFiltro = "PROVINCIA";
                valorFiltro = prov;
                tituloPopup = `Provincia: ${prov}`;
            } else {
                archivosAPescar = ["departamentos.geojson"];
                propiedadFiltro = "DEPARTAMENTO";
                valorFiltro = dep;
                tituloPopup = `Departamento: ${dep}`;
            }
        }

        const normalizarTexto = str => !str ? "" : str.toString().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().trim();

        try {
            let featuresFiltrados = [];
            const valorBuscadoNormalizado = normalizarTexto(valorFiltro);
            const depBuscadoNormalizado = normalizarTexto(dep);

            for (let batchStart = 0; batchStart < archivosAPescar.length; batchStart += 3) {
                const batchUrls = archivosAPescar.slice(batchStart, batchStart + 3);
                const datasetsGeoJSON = await Promise.all(batchUrls.map(async url => {
                    const response = await fetch(url, { cache: "force-cache" });
                    if (!response.ok) throw new Error("No se pudo cargar " + url + " (" + response.status + ").");
                    const data = await response.json();
                    if (!Array.isArray(data.features)) throw new Error("El archivo " + url + " no contiene una colección GeoJSON válida.");
                    return data;
                }));
                for (const geojsonData of datasetsGeoJSON) {
                const filtrados = geojsonData.features.filter(f => {
                    if (!f.properties || !f.geometry) return false;
                    if (isAmbiental) {
                        const props = f.properties;
                        const llaves = Object.keys(props);
                        const llaveNombre = llaves.find(k => ["anp_nomb", "za_nomb", "acr_nomb", "acp_nomb", "zr_nomb", "nombre", "name"].includes(k.toLowerCase()));
                        let nombreProp = llaveNombre ? props[llaveNombre] : (llaves.find(k => k.toLowerCase().includes("nomb")) ? props[llaves.find(k => k.toLowerCase().includes("nomb"))] : "");
                        return normalizarTexto(nombreProp) === valorBuscadoNormalizado;
                    } else {
                        let propLugar = f.properties[propiedadFiltro] || f.properties[propiedadFiltro.substring(0, 9)] || f.properties["NOM_CAP"] || "";
                        let propDep = f.properties["DEPARTAMENTO"] || f.properties["DEPARTAMEN"] || f.properties["NOM_DEP"] || "";
                        if (propiedadFiltro === "DEPARTAMENTO") {
                            return normalizarTexto(propLugar) === valorBuscadoNormalizado || normalizarTexto(propDep) === depBuscadoNormalizado;
                        }
                        return normalizarTexto(propLugar) === valorBuscadoNormalizado && normalizarTexto(propDep) === depBuscadoNormalizado;
                    }
                });
                if (filtrados.length > 0) featuresFiltrados = featuresFiltrados.concat(filtrados);
                }
            }

            if (featuresFiltrados.length === 0) {
                alert(`⚠️ Geometría no encontrada para: ${valorFiltro}.`);
                if (loader) loader.style.display = "none";
                return;
            }

            const geometriaUnificada = fusionarGeometrias(featuresFiltrados);
            const geojsonFiltrado = { 
                type: "FeatureCollection", 
                features: [{ type: "Feature", geometry: geometriaUnificada, properties: { name: valorFiltro } }] 
            };

            const estiloPoligono = isAmbiental ? 
                { color: "#27ae60", weight: 3, opacity: 0.9, fillColor: "#2ecc71", fillOpacity: 0.12 } : 
                { color: "#e74c3c", weight: 3, opacity: 0.9, fillColor: "#f1c40f", fillOpacity: 0.12 };

            capaGeoJson = L.geoJSON(geojsonFiltrado, { style: estiloPoligono }).addTo(map);
            const limites = capaGeoJson.getBounds();

            if (limites.isValid()) {
                map.fitBounds(limites);
                const centro = limites.getCenter();
                let popText = `<b>${tituloPopup}</b><br><b>Índice:</b> ${ind}<br><b>Satélite:</b> ${sat}`;
                marker = L.marker(centro).addTo(map).bindPopup(popText).openPopup();
            }

            if (indiceNombre) indiceNombre.textContent = ind;
            if (sensor) sensor.textContent = sat;
            if (anio) anio.textContent = anioIni === anioFin ? `${anioIni}` : `${anioIni} – ${anioFin}`;

            if (areaTotal) areaTotal.textContent = "Procesando en Google Earth Engine...";
            const geeStatus = document.getElementById("geeStatus");
            if (geeStatus) geeStatus.textContent = "Procesando...";
            if (valorProm) valorProm.textContent = "⏳...";
            if (valorMax) valorMax.textContent = "⏳...";
            if (valorMin) valorMin.textContent = "⏳...";

            // Comparación real de los años inicial y final en Google Earth Engine
            (async () => {
                try {
                    const consultarAnio = async (year) => {
                        const response = await fetch(`${BASE_URL_API_REAL}/calcular-indice-zona`, {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                                indice: ind,
                                año: Number(year),
                                satelite: sat,
                                geometria: geometriaUnificada
                            })
                        });
                        const data = await response.json().catch(() => ({}));
                        if (!response.ok) {
                            const detail = typeof data.detail === "string" ? data.detail : JSON.stringify(data.detail || data);
                            throw new Error(`Año ${year}: ${detail || "HTTP " + response.status}`);
                        }
                        if (data.status !== "success" || !data.tile_url) {
                            throw new Error(data.detail || "El backend no devolvió una capa procesada para " + year);
                        }
                        return data;
                    };

                    const resultInicio = await consultarAnio(anioIni);
                    const resultFinal = Number(anioFin) === Number(anioIni) ? resultInicio : await consultarAnio(anioFin);
                    const result = resultFinal;
                    ultimaGeometriaConsultada = geometriaUnificada;
                    ultimaConsultaParametros = { geometria: geometriaUnificada, indice: ind, satelite: sat, anioInicio: Number(anioIni), anioFinal: Number(anioFin), departamento: isAmbiental ? 'Área Ambiental' : dep, provincia: isAmbiental ? capaAmb : prov, distrito: isAmbiental ? nomArea : dist, categoria: isAmbiental ? capaAmb : 'Límite político', area: tituloPopup };
                    const geoTemporal = Object.assign({}, geometriaUnificada, { _anio_final: Number(anioFin) });
                    const postTemporal = async (endpoint) => {
                        const response = await fetch(`${BASE_URL_API_REAL}/${endpoint}`, {
                            method: "POST", headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ indice: ind, año: Number(anioIni), satelite: sat, geometria: geoTemporal })
                        });
                        const data = await response.json().catch(() => ({}));
                        if (!response.ok || data.status !== "success") throw new Error(data.detail || endpoint + " no disponible");
                        return data;
                    };
                    const postFinal = async (endpoint) => {
                        const response = await fetch(`${BASE_URL_API_REAL}/${endpoint}`, {
                            method: "POST", headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ indice: ind, año: Number(anioFin), satelite: sat, geometria: geometriaUnificada })
                        });
                        const data = await response.json().catch(() => ({}));
                        if (!response.ok || data.status !== "success") throw new Error(data.detail || endpoint + " no disponible");
                        return data;
                    };
                    let serie = [
                        { anio: Number(anioIni), media: Number(resultInicio.val_prom) },
                        ...(Number(anioFin) !== Number(anioIni) ? [{ anio: Number(anioFin), media: Number(resultFinal.val_prom) }] : [])
                    ];
                    let comparacion = null;
                    const adicionales = await Promise.allSettled([
                        postFinal("resumen-indices-zona"),
                        postFinal("indicadores-ambientales-zona"),
                        ...(Number(anioFin) !== Number(anioIni) ? [postTemporal("serie-temporal-zona"), postTemporal("comparar-indice-zona")] : [])
                    ]);
                    const resumenIndices = adicionales[0].status === "fulfilled" ? adicionales[0].value : null;
                    const indicadoresAmbientales = adicionales[1].status === "fulfilled" ? adicionales[1].value : null;
                    if (Number(anioFin) !== Number(anioIni)) {
                        if (adicionales[2]?.status === "fulfilled" && adicionales[2].value.serie?.length) serie = adicionales[2].value.serie;
                        else console.warn("Serie anual no disponible:", adicionales[2]?.reason);
                        if (adicionales[3]?.status === "fulfilled") comparacion = adicionales[3].value;
                        else console.warn("Clasificación temporal no disponible:", adicionales[3]?.reason);
                    }

                    if (capaSatelitalGEE && map.hasLayer(capaSatelitalGEE)) map.removeLayer(capaSatelitalGEE);
                    capaSatelitalGEE = L.tileLayer(result.tile_url, {
                        maxZoom: 18, attribution: "Google Earth Engine | GEOSPATIAL_PERU"
                    }).addTo(map);
                    if (capaGeoJson) {
                        capaGeoJson.setStyle({ fillColor: "transparent", fillOpacity: 0 });
                        capaGeoJson.bringToFront();
                    }
                    if (areaTotal) areaTotal.textContent = Number(result.area_km2 || 0).toLocaleString("es-PE") + " km²";
                    if (valorProm) valorProm.textContent = result.val_prom ?? "--";
                    if (valorMax) valorMax.textContent = result.val_max ?? "--";
                    if (valorMin) valorMin.textContent = result.val_min ?? "--";
                    window.ultimaConsultaGeoespacial = {
                        indice: ind, anio: Number(anioIni), anio_final: Number(anioFin),
                        geometria: geometriaUnificada, inicio: resultInicio, final: resultFinal,
                        serie_temporal: serie, clasificacion: comparacion || {}, indices: resumenIndices?.indices || {}, indicadores: indicadoresAmbientales || {}
                    };
                    if (window.actualizarMapaReferencia) {
                        window.actualizarMapaReferencia(comparacion || { tile_url: result.tile_url }, geometriaUnificada);
                    }
                    if (window.actualizarDashboardGEE) {
                        window.actualizarDashboardGEE(result, {
                            indice: ind, anio: anioIni, anioFin, satelite: sat,
                            area: tituloPopup, departamento: dep, provincia: prov, distrito: dist,
                            categoria: isAmbiental ? capaAmb : "Límite político",
                            serie, comparacion, indices: resumenIndices?.indices || {}, indicadores: indicadoresAmbientales || {}, geometria: geometriaUnificada
                        });
                    }
                    const nombreFilaDep = isAmbiental ? "Área Ambiental" : dep;
                    const nombreFilaProv = isAmbiental ? capaAmb.toUpperCase() : prov;
                    const nombreFilaDist = isAmbiental ? nomArea : dist;
                    agregarTabla(nombreFilaDep, nombreFilaProv, nombreFilaDist, ind, anioIni, sat, resultInicio.area_km2 || "0");
                    if (Number(anioFin) !== Number(anioIni)) {
                        agregarTabla(nombreFilaDep, nombreFilaProv, nombreFilaDist, ind, anioFin, sat, resultFinal.area_km2 || "0");
                    }
                } catch (err) {
                    console.error("Error en motor GEE:", err);
                    alert("El polígono se cargó, pero falló el análisis satelital: " + err.message);
                    if (areaTotal) areaTotal.textContent = "Error GEE";
                    if (valorProm) valorProm.textContent = "--";
                    if (valorMax) valorMax.textContent = "--";
                    if (valorMin) valorMin.textContent = "--";
                    const status = document.getElementById("geeStatus");
                    if (status) status.textContent = "Error";
                } finally {
                    if (loader) loader.style.display = "none";
                    btnConsultar.disabled = false;
                    btnConsultar.textContent = btnConsultar.dataset.originalText || 'EJECUTAR ANÁLISIS';
                }
            })();

        } catch (error) {
            console.error("Error general:", error);
            if (loader) loader.style.display = "none";
            btnConsultar.disabled = false;
            btnConsultar.textContent = btnConsultar.dataset.originalText || 'EJECUTAR ANÁLISIS';
            generarResultadosManejoFallas();
        }
    });
}

/*=========================================
    9. HISTORIAL DE RESULTADOS
=========================================*/
function agregarTabla(dep, prov, dist, ind, anioIni, sat, areaKm2) {
    if (!tabla) return;
    const nProv = (!prov || prov === 'Seleccione...') ? 'N/A' : prov;
    const nDist = (!dist || dist === 'Seleccione...') ? 'N/A' : dist;
    
    const row = document.createElement("tr");
    row.innerHTML = `
        <td>${dep}</td>
        <td>${nProv}</td>
        <td>${nDist}</td>
        <td><b>${ind}</b></td>
        <td>${anioIni}</td>
        <td>${sat}</td>
        <td>${areaKm2} km²</td>
    `;
    tabla.prepend(row);
}

function generarResultadosManejoFallas() {
    if (areaTotal) areaTotal.textContent = "--";
    if (valorProm) valorProm.textContent = "--";
    if (valorMax) valorMax.textContent = "--";
    if (valorMin) valorMin.textContent = "--";
}

/*=========================================
    10. BOTÓN LIMPIAR
=========================================*/
if (btnLimpiar) {
    btnLimpiar.addEventListener("click", () => {
        if (tipoConsulta) { tipoConsulta.value = "politico"; aplicarModoConsulta(); }
        if (grupoAmbiental) grupoAmbiental.style.display = "none";
        if (grupoPolitico) grupoPolitico.style.display = "block";
        if (capaAmbiental) capaAmbiental.value = "Seleccione...";
        
        if (nombreArea) {
            nombreArea.innerHTML = '<option value="Seleccione...">Seleccione una categoría primero...</option>';
            nombreArea.disabled = true;
        }

        deshabilitarUbigeo(false);
        cargarDepartamentosReal();

        if (provincia) provincia.innerHTML = '<option value="Seleccione...">Seleccione...</option>';
        if (distrito) distrito.innerHTML = '<option value="Seleccione...">Seleccione...</option>';

        if (satelite) satelite.value = "Landsat 5";
        validarYFiltrarAniosPorSatelite();
        
        if (objetivo) objetivo.value = "Vegetación";
        actualizarIndicesPorObjetivo();

        if (indiceNombre) indiceNombre.textContent = "NDVI";
        if (sensor) sensor.textContent = "Landsat 5";
        if (anio) anio.textContent = "2010";

        if (areaTotal) areaTotal.textContent = "0 km²";
        if (valorProm) valorProm.textContent = "0.00";
        if (valorMax) valorMax.textContent = "0.00";
        if (valorMin) valorMin.textContent = "0.00";

        if (tabla) tabla.innerHTML = "";

        if (capaGeoJson && map.hasLayer(capaGeoJson)) map.removeLayer(capaGeoJson);
        if (marker && map.hasLayer(marker)) map.removeLayer(marker);
        if (capaSatelitalGEE && map.hasLayer(capaSatelitalGEE)) map.removeLayer(capaSatelitalGEE);

        ultimaGeometriaConsultada = null;
        ultimaConsultaParametros = null;
        if (window.ultimaConsultaGeoespacial) window.ultimaConsultaGeoespacial = null;
        window.resetDashboardGEE?.("Sin consulta activa");
        map.setView([-9.19, -75.0152], 6);
    });
}

/*=========================================
    11. GPS Y CONTROLES DE PANTALLA
=========================================*/
if (btnGps) {
    btnGps.addEventListener("click", () => {
        map.locate({ setView: true, maxZoom: 12 });
        map.once("locationfound", e => {
            if (marker && map.hasLayer(marker)) map.removeLayer(marker);
            marker = L.marker(e.latlng).addTo(map).bindPopup("📍 Tu ubicación actual").openPopup();
        });
        map.once("locationerror", () => {
            alert("⚠️ No se pudo obtener la ubicación GPS.");
        });
    });
}

if (btnFullscreen) {
    btnFullscreen.addEventListener("click", () => {
        const elem = document.getElementById("main-map");
        if (!elem) return;
        if (!document.fullscreenElement) {
            elem.requestFullscreen().catch(err => alert(`Error al activar pantalla completa: ${err.message}`));
        } else {
            document.exitFullscreen();
        }
        setTimeout(() => map.invalidateSize(), 250);
    });
}

/*=========================================
    12. EXPORTACIÓN DE RESULTADOS
=========================================*/
if (btnTiff) {
    btnTiff.addEventListener("click", async (e) => {
        e.preventDefault();
        if (!ultimaConsultaParametros) return alert("⚠️ No hay una consulta válida para exportar. Ejecuta primero el análisis.");
        const loader = document.getElementById("loader");
        if (loader) loader.style.display = "flex";

        try {
            const response = await fetch(`${BASE_URL_API_REAL}/descargar-tiff`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    indice: ultimaConsultaParametros.indice,
                    año: ultimaConsultaParametros.anioFinal,
                    satelite: ultimaConsultaParametros.satelite,
                    geometria: ultimaConsultaParametros.geometria
                })
            });
            const data = await response.json();
            if (data.status === "success" && data.download_url) {
                window.location.href = data.download_url;
            } else {
                alert("❌ Error al generar la descarga del archivo TIFF.");
            }
        } catch {
            alert("❌ Error de comunicación con el servidor.");
        } finally {
            if (loader) loader.style.display = "none";
        }
    });
}

if (btnShp) {
    btnShp.addEventListener("click", async (e) => {
        e.preventDefault();
        if (!ultimaConsultaParametros) return alert("⚠️ Realiza una consulta válida antes de descargar el SHP.");
        const loader = document.getElementById("loader");
        if (loader) loader.style.display = "flex";
        const consulta = ultimaConsultaParametros;
        try {
            const response = await fetch(`${BASE_URL_API_REAL}/descargar-shp`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    departamento: consulta.departamento,
                    provincia: consulta.provincia,
                    distrito: consulta.distrito,
                    indice: consulta.indice,
                    año: consulta.anioFinal,
                    anio_final: consulta.anioFinal,
                    satelite: consulta.satelite,
                    geometria: consulta.geometria
                })
            });
            if (!response.ok) throw new Error(await response.text() || `HTTP ${response.status}`);
            const blob = await response.blob();
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = url;
            link.download = "GEOVISOR_PERU_EXPORT_SHP.zip";
            document.body.appendChild(link);
            link.click();
            link.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1500);
        } catch (error) {
            console.error("Error exportando SHP:", error);
            alert("❌ No se pudo generar el SHP: " + error.message);
        } finally {
            if (loader) loader.style.display = "none";
        }
    });
}

if (btnPng) {
    btnPng.addEventListener("click", async (e) => {
        e.preventDefault();
        if (!ultimaConsultaParametros) return alert("Realiza primero un análisis válido.");
        const loader = document.getElementById("loader");
        if (loader) loader.style.display = "flex";
        try {
            const response = await fetch(`${BASE_URL_API_REAL}/descargar-png`, {
                method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ indice: ultimaConsultaParametros.indice, año: ultimaConsultaParametros.anioFinal, satelite: ultimaConsultaParametros.satelite, geometria: ultimaConsultaParametros.geometria })
            });
            if (!response.ok) throw new Error(await response.text() || "No se pudo renderizar el mapa.");
            const blob = await response.blob();
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = url; link.download = `GEOVISOR_${ultimaConsultaParametros.indice}_${ultimaConsultaParametros.anioFinal}.png`;
            document.body.appendChild(link); link.click(); link.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1500);
        } catch (err) {
            console.error("Error exportando PNG:", err);
            alert("No se pudo generar el PNG: " + err.message);
        } finally { if (loader) loader.style.display = "none"; }
    });
}

if (btnPdf) {
    btnPdf.addEventListener("click", async (e) => {
        e.preventDefault();
        if (!ultimaConsultaParametros) return alert("⚠️ Realiza una consulta válida antes de descargar el reporte.");
        const loader = document.getElementById("loader");
        if (loader) loader.style.display = "flex";

        const consulta = ultimaConsultaParametros;

        try {
            const response = await fetch(`${BASE_URL_API_REAL}/descargar-pdf`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    departamento: consulta.departamento || "No especificado",
                    provincia: consulta.provincia || "No especificada",
                    distrito: consulta.distrito || "No especificado",
                    indice: consulta.indice,
                    año: consulta.anioInicio,
                    anio_final: consulta.anioFinal,
                    satelite: consulta.satelite,
                    geometria: consulta.geometria,
                    resultados: { inicio: window.ultimaConsultaGeoespacial?.inicio || {}, final: window.ultimaConsultaGeoespacial?.final || {} },
                    serie_temporal: window.ultimaConsultaGeoespacial?.serie_temporal || [],
                    clasificacion: window.ultimaConsultaGeoespacial?.clasificacion || {},
                    indicadores: window.ultimaConsultaGeoespacial?.indicadores || {},
                    indices: window.ultimaConsultaGeoespacial?.indices || {},
                    graficos: window.obtenerGraficosReporte ? window.obtenerGraficosReporte() : {}
                })
            });
            if (response.ok) {
                const blob = await response.blob();
                const link = document.createElement("a");
                link.href = window.URL.createObjectURL(blob);
                link.download = `REPORTE_${consulta.indice}_${consulta.anioInicio}_${consulta.anioFinal}.pdf`;
                link.click();
                setTimeout(() => URL.revokeObjectURL(link.href), 1500);
            } else {
                const detail = await response.text().catch(() => "");
                alert("No se pudo generar el informe PDF: " + (detail || "Error HTTP " + response.status));
            }
        } catch {
            alert("❌ Falló la descarga del PDF.");
        } finally {
            if (loader) loader.style.display = "none";
        }
    });
}


/*=========================================
    13. BUSCADOR DE DEPARTAMENTOS, DISTRITOS Y ANP
=========================================*/
const buscadorGlobal = document.querySelector(".search-input");
const normalizarBusqueda = value => (value || "").toString().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toUpperCase();
if (buscadorGlobal) {
    buscadorGlobal.setAttribute("aria-label", "Buscar departamento, provincia, distrito o área de conservación");
    buscadorGlobal.addEventListener("keydown", async event => {
        if (event.key !== "Enter") return;
        event.preventDefault();
        const query = normalizarBusqueda(buscadorGlobal.value);
        if (!query) return;
        try {
            if (!ubigeoOficial.length) await cargarDepartamentosReal();
            const registroDistrito = ubigeoOficial.find(r => normalizarBusqueda(r.distrito) === query);
            const registroProvincia = ubigeoOficial.find(r => normalizarBusqueda(r.provincia) === query);
            const registroDepartamento = ubigeoOficial.find(r => normalizarBusqueda(r.departamento) === query);
            const registro = registroDistrito || registroProvincia || registroDepartamento;
            if (registro) {
                if (tipoConsulta) { tipoConsulta.value = "politico"; aplicarModoConsulta(); }
                departamento.value = registro.departamento;
                departamento.dispatchEvent(new Event("change"));
                if (registroProvincia || registroDistrito) {
                    provincia.value = registro.provincia;
                    provincia.dispatchEvent(new Event("change"));
                }
                if (registroDistrito) distrito.value = registro.distrito;
                btnConsultar?.click();
                return;
            }
            if (!catalogoANP) {
                const response = await fetch("data/catalogo_anp.json", { cache: "force-cache" });
                if (!response.ok) throw new Error("No se pudo cargar el catálogo de áreas de conservación.");
                catalogoANP = await response.json();
            }
            let match = null;
            for (const [categoria, items] of Object.entries(catalogoANP)) {
                const item = (items || []).find(x => normalizarBusqueda(x.name) === query);
                if (item) { match = { categoria, item }; break; }
            }
            if (!match) {
                alert("No encontré coincidencias. Prueba con el nombre oficial del distrito o del área protegida.");
                return;
            }
            if (tipoConsulta) { tipoConsulta.value = "conservacion"; aplicarModoConsulta(); }
            capaAmbiental.value = match.categoria;
            await actualizarAreasEspecificas();
            nombreArea.value = match.item.name;
            btnConsultar?.click();
        } catch (error) {
            console.error("Error en búsqueda global:", error);
            alert("No se pudo completar la búsqueda: " + error.message);
        }
    });
}
