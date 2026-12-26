(() => {
  "use strict";
  const API = "https://geovisor-uwu.onrender.com";
  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v ?? "—").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const labels = {
    clc:"Cobertura y uso del suelo · MapBiomas C4",
    protected:"Áreas naturales protegidas · SERNANP",
    urban:"Presión / huella urbana · GHSL",
    water:"Superficie de agua · JRC",
    deforestation:"Pérdida de vegetación · MapBiomas C4",
    slope:"Pendiente del terreno · SRTM",
    primary:"Variable del análisis primario · sensor, índice y periodo del geovisor"
  };
  function payload() {
    const frame = $("geovisor");
    const bridge = frame?.contentWindow?.GP_LAB_BRIDGE;
    let geometry = bridge?.getGeometry?.() || frame?.contentWindow?.ultimaConsultaGeoespacial?.geometria || null;
    if (!geometry) throw new Error("Primero delimita y consulta un área en el mapa integrado.");
    if (geometry.type === "Feature") geometry = geometry.geometry;
    if (geometry && geometry.type === "FeatureCollection") {
      const valid = (geometry.features || []).filter(f => f && f.geometry && ["Polygon","MultiPolygon","GeometryCollection"].includes(f.geometry.type));
      if (!valid.length) throw new Error("La selección ANP/ACP/ACR no contiene polígonos GeoJSON válidos. Vuelve a seleccionar el área.");
      geometry = {type:"FeatureCollection",features:valid};
    } else if (geometry && geometry.type === "Feature") {
      if (!geometry.geometry) throw new Error("La entidad seleccionada no contiene geometría.");
      geometry = geometry.geometry;
    }
    if (!geometry || !["Polygon", "MultiPolygon", "GeometryCollection", "FeatureCollection"].includes(geometry.type)) {
      throw new Error("El área seleccionada no tiene una geometría Polygon, MultiPolygon o FeatureCollection válida.");
    }
    const areaLabel = $("amcBaseArea"), areaState = $("amcContextState");
    if (areaLabel) areaLabel.textContent = "Área delimitada y consultada en el geovisor";
    if (areaState) { areaState.textContent = "ÁREA VINCULADA"; areaState.style.color = "#86e0b5"; }
    const capas = [...document.querySelectorAll("[data-amc-layer]:checked")].map(x => x.value);
    if (capas.length < 2) throw new Error("Selecciona al menos dos capas temáticas.");
    if (new Set(capas).size !== capas.length) throw new Error("Hay criterios duplicados; revisa la selección AMC.");
    const pesos = {};
    capas.forEach(key => {
      const raw=$("amc-w-"+key)?.value;
      const value=raw===""?NaN:Number(raw);
      if(!Number.isFinite(value)||value<0||value>100)throw new Error("Revisa el peso de "+(labels[key]||key)+": debe estar entre 0 y 100.");
      pesos[key]=value;
    });
    if (Object.values(pesos).filter(x => x > 0).length < 2) throw new Error("Asigna pesos mayores que cero a por lo menos dos criterios activos.");
    if (Object.values(pesos).reduce((sum, value) => sum + value, 0) <= 0) throw new Error("La suma de ponderaciones debe ser mayor que cero.");
    const base = {
      sensor: $("amcSensor")?.value || $("pSensor")?.value || null,
      familia: $("amcSensorFamily")?.value || null,
      indice: $("amcIndex")?.value || $("pIndex")?.value || null,
      anio_inicio: Number($("amcStart")?.value || $("pStart")?.value),
      anio_final: Number($("amcEnd")?.value || $("pEnd")?.value),
      nubosidad_max: $("amcSensor")?.value === "Sentinel 1" || $("amcSensor")?.value === "Sentinel 3" ? null : Number($("amcCloud")?.value ?? $("pCloud")?.value ?? 80),
      metodo: $("amcMethod")?.value || $("pMethod")?.value || "mediana_anual",
      orientacion_primaria: $("amcPrimaryDirection")?.value || "auto"
    };
    if (capas.includes("primary")) {
      if (!base.sensor || !base.indice || !Number.isInteger(base.anio_inicio) || !Number.isInteger(base.anio_final) || base.anio_inicio > base.anio_final) {
        throw new Error("Completa sensor, índice y periodo del contexto satelital AMC.");
      }
      const windows={"Landsat 5":[1984,2011],"Landsat 7":[1999,2024],"Landsat 8":[2013,2026],"Landsat 9":[2021,2026],"Sentinel 1":[2014,2026],"Sentinel 2":[2015,2026],"Sentinel 3":[2016,2026]};
      const range=windows[base.sensor];
      if(!range || base.anio_inicio<range[0] || base.anio_final>range[1]) throw new Error("El periodo no coincide con la disponibilidad de "+base.sensor+". Rango: "+(range?range.join("–"):"no disponible")+".");
      const radar=base.sensor==="Sentinel 1";
      const allowed=radar?["VV","VH","VV_VH_RATIO","RVI"]:["NDVI","EVI","SAVI","GCI","MSAVI","ARVI","NDRE","NDWI","MNDWI","NDMI","LSWI","NDSI","BAI","BSI","NBR",...(base.sensor==="Sentinel 3"?[]:["NDBI"]),...(base.sensor.startsWith("Landsat")?["LST"]:[])];
      if(!allowed.includes(String(base.indice).toUpperCase())) throw new Error(base.indice+" no es compatible con "+base.sensor+". Selecciona una variable compatible.");
    }
    const rawObjective = $("amcObjective")?.value || document.querySelector("[data-amc-objective].active")?.dataset.amcObjective || "";
    const normalizedObjective = String(rawObjective).trim().toLowerCase()
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");
    const objectiveAliases = {
      "conservacion":"conservacion",
      "conservacion de ecosistemas":"conservacion",
      "restauracion":"restauracion",
      "restauracion ecologica":"restauracion",
      "expansion urbana":"expansion_urbana",
      "aptitud urbana":"expansion_urbana",
      "aptitud para expansion urbana":"expansion_urbana",
      "aptitud para expansion urbana exploratoria":"expansion_urbana",
      "riesgo deforestacion":"riesgo_deforestacion",
      "riesgo de deforestacion":"riesgo_deforestacion",
      "riesgo presion de deforestacion":"riesgo_deforestacion",
      "presion de deforestacion":"riesgo_deforestacion",
      "conectividad ecologica":"conectividad_ecologica",
      "aptitud agroforestal":"aptitud_agroforestal",
      "aptitud agroforestal exploratoria":"aptitud_agroforestal",
      "priorizacion hidrica":"priorizacion_hidrica",
      "priorizacion para conservacion hidrica":"priorizacion_hidrica",
      "conservacion hidrica":"priorizacion_hidrica",
      "degradacion vegetal":"degradacion_vegetal",
      "degradacion de cobertura vegetal":"degradacion_vegetal",
      "presion antropica":"presion_antropica",
      "presion antropica territorial":"presion_antropica"
    };
    const objective = objectiveAliases[normalizedObjective];
    if (!objective) throw new Error("El objetivo AMC seleccionado no coincide con los nueve objetivos disponibles. Vuelve a seleccionarlo.");
    const year = Number($("amcYear")?.value);
    const scale = Number($("amcScale")?.value);
    if (!["conservacion", "restauracion", "expansion_urbana", "riesgo_deforestacion", "conectividad_ecologica", "aptitud_agroforestal", "priorizacion_hidrica", "degradacion_vegetal", "presion_antropica"].includes(objective)) throw new Error("Selecciona un objetivo AMC válido.");
    if (!Number.isInteger(year) || year < 1985 || year > 2025) throw new Error("El año MapBiomas debe estar entre 1985 y 2025.");
    if (![30,100,250,500,1000].includes(scale)) throw new Error("Selecciona una escala de cálculo admitida.");
    if (!Number.isFinite(base.nubosidad_max) && base.nubosidad_max !== null) throw new Error("La nubosidad del análisis primario no es válida.");
    return {
      geometria: geometry,
      objetivo: objective,
      anio: year,
      capas, pesos,
      escala: scale,
      analisis_base: base
    };
  }
  async function post(path, data) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 180000);
    let response;
    try {
      response = await fetch(API + path, {
        method:"POST", headers:{"Content-Type":"application/json"},
        body:JSON.stringify(data), cache:"no-store", signal:controller.signal
      });
    } catch (error) {
      if (error.name === "AbortError") throw new Error("El AMC superó el tiempo máximo de espera. Reduce el área o utiliza una escala de 100–1000 m.");
      throw new Error("No se pudo conectar con el servicio AMC: " + error.message);
    } finally { clearTimeout(timeout); }
    const result = await response.json().catch(() => ({}));
    if (!response.ok || result.status === "error") throw new Error(result.detail || "El servidor no pudo completar el análisis multicriterio.");
    return result;
  }
  function render(data, p) {
    const stats = data.estadisticas || {};
    const classNames = {1:"Muy baja",2:"Baja",3:"Media",4:"Alta",5:"Muy alta"};
    const classAreas = data.areas_por_clase || [];
    const classTotal = classAreas.reduce((sum, x) => sum + Number(x.sum || 0), 0) || 1;
    const classRows = classAreas.sort((a,b) => Number(a.class_id)-Number(b.class_id)).map(x => {
      const value = Number(x.class_id ?? x.group ?? 0), area = Number(x.sum || 0), pct = area / classTotal * 100;
      return '<tr><td>'+esc(value+' · '+(classNames[value] || "Sin clase"))+'</td><td>'+area.toFixed(3)+' km²</td><td>'+pct.toFixed(2)+' %</td></tr>';
    }).join("");
    const weights = Object.entries(data.pesos_normalizados || {}).map(([k,v]) =>
      '<tr><td>'+esc(labels[k] || k)+'</td><td>'+(Number(v)*100).toFixed(1)+' %</td></tr>').join("");
    const sources = Object.entries(data.fuentes || {}).map(([k,v]) =>
      '<li><strong>'+esc(labels[k] || k)+':</strong> '+esc(v)+'</li>').join("");
    const quality = data.calidad_datos || {};
    const coverageRows = Object.entries(quality.pixeles_validos_por_criterio || {}).map(([key,value]) => {
      const pct = quality.cobertura_por_criterio_pct?.[key];
      return '<tr><td>'+esc(labels[key] || key)+'</td><td>'+Number(value).toLocaleString("es-PE")+'</td><td>'+(pct==null?"N/D":Number(pct).toFixed(1)+" %")+'</td></tr>';
    }).join("");
    const diagnostics = Object.entries(quality.diagnostico_criterios || {}).map(([key,item]) =>
      '<tr><td>'+esc(labels[key] || key)+'</td><td>'+(item.media==null?"N/D":Number(item.media).toFixed(4))+'</td><td>'+(item.desviacion==null?"N/D":Number(item.desviacion).toFixed(4))+'</td><td>'+(item.peso_normalizado==null?"N/D":(Number(item.peso_normalizado)*100).toFixed(1)+" %")+'</td><td>'+(item.contribucion_media_ponderada==null?"N/D":Number(item.contribucion_media_ponderada).toFixed(4))+'</td></tr>').join("");
    const tileButtons = [
      '<button class="btn primary" type="button" data-amc-map="score">Índice multicriterio</button>',
      '<button class="btn" type="button" data-amc-map="classes">Clases de prioridad (1–5)</button>',
      ...Object.keys(data.criterios_tile_urls || {}).map(k =>
        '<button class="btn" type="button" data-amc-map="'+esc(k)+'">'+esc(labels[k] || k)+'</button>')
    ].join("");
    const base=p.analisis_base||{};
    const primary=data.criterio_primario||null;
    const primaryInfo=primary?("Criterio primario: "+primary.sensor+" · "+primary.indice+" · años muestreados "+(primary.anios_muestreados||[]).join(", ")+" · orientación "+primary.orientacion+" · P5 "+Number(primary.percentil_5).toFixed(4)+" · P95 "+Number(primary.percentil_95).toFixed(4)):"Criterio primario no incluido en esta ejecución.";
    $("premiumResults").innerHTML =
      '<h3>Análisis multicriterio · '+esc(p.objetivo.replaceAll("_"," "))+'</h3>'+
      '<p>Combinación lineal ponderada (WLC) · MapBiomas '+esc(p.anio)+' · escala de cálculo '+esc(p.escala)+' m.</p>'+
      '<div class="result-context"><strong>Vinculado al análisis primario</strong><span>'+esc(base.sensor||"")+' · '+esc(base.indice||"")+' · '+esc(base.anio_inicio||"")+'–'+esc(base.anio_final||"")+' · Nubosidad '+(base.nubosidad_max==null?"No aplica":esc(base.nubosidad_max+" %"))+'</span><small>Geometría compartida con el geovisor principal.</small><small>'+esc(primaryInfo)+'</small></div>'+
      '<div class="result-grid">'+
      '<article class="result-card"><small>Índice medio</small><strong>'+(stats.media == null ? "N/D" : Number(stats.media).toFixed(4))+'</strong></article>'+
      '<article class="result-card"><small>Desviación estándar</small><strong>'+(stats.desviacion == null ? "N/D" : Number(stats.desviacion).toFixed(4))+'</strong></article>'+
      '<article class="result-card"><small>Área válida</small><strong>'+Number(stats.area_valida_km2 || 0).toFixed(2)+' km²</strong></article>'+
      '<article class="result-card"><small>Rango observado</small><strong>'+(stats.minimo == null ? "N/D" : Number(stats.minimo).toFixed(3)+" – "+Number(stats.maximo).toFixed(3))+'</strong></article></div>'+
      '<div class="premium-map-layers"><strong>Visualización de resultados y criterios</strong>'+tileButtons+'</div>'+
      '<h4>Distribución de prioridad territorial</h4><div class="result-table-wrap"><table class="result-table"><thead><tr><th>Clase</th><th>Superficie</th><th>Porcentaje</th></tr></thead><tbody>'+classRows+'</tbody></table></div>'+
      '<p class="result-note">1 = muy baja · 2 = baja · 3 = media · 4 = alta · 5 = muy alta. Las clases se derivan de intervalos iguales del índice compuesto 0–1.</p>'+
      '<h4>Pesos normalizados</h4><div class="result-table-wrap"><table class="result-table"><thead><tr><th>Criterio</th><th>Peso</th></tr></thead><tbody>'+weights+'</tbody></table></div>'+
      '<h4>Fuentes y resolución</h4><ul>'+sources+'</ul>'+
      '<h4>Control de calidad y cobertura de datos</h4>'+
      '<div class="result-grid"><article class="result-card"><small>Píxeles válidos del índice compuesto</small><strong>'+Number(quality.pixeles_validos_indice||0).toLocaleString("es-PE")+'</strong></article><article class="result-card"><small>Cobertura válida del AOI</small><strong>'+(quality.cobertura_valida_indice_pct==null?"N/D":Number(quality.cobertura_valida_indice_pct).toFixed(1)+" %")+'</strong></article><article class="result-card"><small>Criterios incluidos</small><strong>'+Object.keys(quality.pixeles_validos_por_criterio||{}).length+'</strong></article></div>'+
      '<div class="result-table-wrap"><table class="result-table"><thead><tr><th>Criterio</th><th>Píxeles con datos</th><th>Cobertura AOI</th></tr></thead><tbody>'+coverageRows+'</tbody></table></div>'+
      '<h4>Diagnóstico estadístico y contribución de criterios</h4><div class="result-table-wrap"><table class="result-table"><thead><tr><th>Criterio</th><th>Media</th><th>Desv.</th><th>Peso</th><th>Contribución media</th></tr></thead><tbody>'+diagnostics+'</tbody></table></div>'+
      '<p class="result-note">La contribución media ponderada es descriptiva y no representa causalidad ni sensibilidad del modelo. La cobertura indica disponibilidad de píxeles, no precisión temática.</p>'+
      '<p class="result-note">'+esc(quality.regla_nodata||"Los píxeles sin datos se mantienen enmascarados.")+'</p>'+
      '<p class="result-note">'+esc(data.nota)+'</p>'+
      '<div class="premium-export-bar"><strong>Productos del análisis multicriterio</strong><button type="button" class="btn primary" id="amcDownloadTiff">Descargar GeoTIFF multibanda</button><button type="button" class="btn" id="amcDownloadPdf">Informe técnico PDF</button><button type="button" class="btn" id="amcDownloadJSON">Ficha reproducible JSON</button><small>Incluye índice multicriterio, clases, bandas de criterios, ponderaciones y control de cobertura. La escala de cálculo no mejora la resolución nativa de los insumos.</small></div>';
    const bridge = $("geovisor")?.contentWindow?.GP_LAB_BRIDGE;
    const tiles = {score:data.indice_tile_url, classes:data.clases_tile_url, ...(data.criterios_tile_urls || {})};
    $("premiumResults").querySelectorAll("[data-amc-map]").forEach(btn => btn.addEventListener("click", () => {
      const url = tiles[btn.dataset.amcMap];
      if (url) bridge?.showTile?.(url);
    }));
    $("amcDownloadTiff")?.addEventListener("click", async () => {
      try {
        $("status").textContent = "Generando GeoTIFF multicriterio…";
        const response = await fetch(API + "/amc/descargar-geotiff", {
          method:"POST", headers:{"Content-Type":"application/json"},
          body:JSON.stringify(p), cache:"no-store"
        });
        if (!response.ok) {
          const err = await response.json().catch(() => ({}));
          throw new Error(err.detail || "No se pudo generar el GeoTIFF.");
        }
        const blob = await response.blob(), url = URL.createObjectURL(blob), a = document.createElement("a");
        a.href = url; a.download = "GEOVISOR_PERU_AMC_" + p.objetivo + "_" + p.anio + ".tif";
        document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
        $("status").textContent = "GeoTIFF multicriterio descargado.";
      } catch (error) { $("status").textContent = error.message; }
    });
    $("amcDownloadJSON")?.addEventListener("click", () => {
      const manifest = {
        producto:"GEOVISOR PERÚ · AMC Premium",
        version:"2.0",
        generado_en:new Date().toISOString(),
        parametros:p,
        metodo:data.metodo||"Combinación lineal ponderada (WLC)",
        pesos_normalizados:data.pesos_normalizados||{},
        estadisticas:data.estadisticas||{},
        distribucion_clases:data.areas_por_clase||[],
        fuentes:data.fuentes||{},
        calidad_datos:data.calidad_datos||{},
        diagnostico_criterios:data.calidad_datos?.diagnostico_criterios||{},
        criterio_primario:data.criterio_primario||null,
        limitaciones:data.nota||""
      };
      const blob=new Blob([JSON.stringify(manifest,null,2)],{type:"application/json;charset=utf-8"});
      const url=URL.createObjectURL(blob),a=document.createElement("a");
      a.href=url;a.download="GEOVISOR_PERU_AMC_FICHA_"+p.objetivo+"_"+p.anio+".json";
      document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
    });
    $("amcDownloadPdf")?.addEventListener("click", async () => {
      try {
        $("status").textContent = "Generando informe PDF multicriterio…";
        const response = await fetch(API + "/amc/descargar-pdf", {
          method:"POST", headers:{"Content-Type":"application/json"},
          body:JSON.stringify(p), cache:"no-store"
        });
        if (!response.ok) {
          const err = await response.json().catch(() => ({}));
          throw new Error(err.detail || "No se pudo generar el informe PDF.");
        }
        const blob = await response.blob(), url = URL.createObjectURL(blob), a = document.createElement("a");
        a.href = url; a.download = "INFORME_GEOVISOR_PERU_AMC_" + p.objetivo + "_" + p.anio + ".pdf";
        document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
        $("status").textContent = "Informe PDF multicriterio descargado.";
      } catch (error) { $("status").textContent = error.message; }
    });
    if (data.indice_tile_url) bridge?.showTile?.(data.indice_tile_url);
  }
  async function run() {
    const button = $("amcRun"), original = button?.textContent;
    try {
      const p = payload();
      if (button) { button.disabled = true; button.textContent = "Calculando AMC…"; }
      $("status").textContent = "Construyendo criterios espaciales y calculando la combinación ponderada en Google Earth Engine…";
      $("premiumResults").innerHTML = '<div class="result-empty"><span class="spinner"></span><strong>Procesando análisis multicriterio…</strong><p>La duración depende del tamaño del área y las capas seleccionadas.</p></div>';
      const data = await post("/amc/analizar", p);
      render(data, p);
      $("status").textContent = "Análisis multicriterio completado. Revisa las fuentes, pesos y limitaciones antes de interpretar el mapa.";
      $("premiumResults")?.scrollIntoView({behavior:"smooth",block:"start"});
    } catch (error) {
      $("premiumResults").innerHTML = '<div class="result-empty error"><strong>No se pudo completar el AMC</strong><p>'+esc(error.message)+'</p></div>';
      $("status").textContent = error.message;
    } finally {
      if (button) { button.disabled = false; button.textContent = original || "CALCULAR ANÁLISIS MULTICRITERIO"; }
    }
  }

  const objectivePresets = {
    conservacion:{clc:25,protected:15,urban:10,water:10,deforestation:15,slope:10,primary:15},
    restauracion:{clc:20,protected:10,urban:10,water:10,deforestation:20,slope:15,primary:15},
    expansion_urbana:{clc:20,protected:15,urban:20,water:10,deforestation:5,slope:15,primary:15},
    riesgo_deforestacion:{clc:20,protected:10,urban:15,water:5,deforestation:25,slope:10,primary:15},
    conectividad_ecologica:{clc:25,protected:20,urban:10,water:10,deforestation:15,slope:5,primary:15},
    aptitud_agroforestal:{clc:25,protected:10,urban:10,water:10,deforestation:10,slope:20,primary:15},
    priorizacion_hidrica:{clc:20,protected:15,urban:10,water:20,deforestation:10,slope:10,primary:15},
    degradacion_vegetal:{clc:15,protected:5,urban:10,water:5,deforestation:25,slope:10,primary:30},
    presion_antropica:{clc:15,protected:5,urban:25,water:5,deforestation:25,slope:5,primary:20}
  };
  const objectiveHelp = {
    conservacion:"Favorece cobertura natural, protección legal y permanencia de ecosistemas. Prioridad relativa, no categoría legal.",
    restauracion:"Favorece sectores con pérdida o degradación de vegetación y condiciones biofísicas potencialmente recuperables.",
    expansion_urbana:"Explora aptitud relativa fuera de áreas urbanizadas, considerando proximidad urbana, restricciones hídricas, áreas protegidas y pendiente. No es zonificación oficial.",
    riesgo_deforestacion:"Prioriza señales históricas de pérdida de vegetación y presión antrópica. No es un pronóstico ni una probabilidad de deforestación.",
    conectividad_ecologica:"Combina cobertura natural, áreas protegidas, presión urbana y pérdida de vegetación como proxy de continuidad ecológica. No calcula corredores ni conectividad funcional.",
    aptitud_agroforestal:"Explora compatibilidad territorial con coberturas intervenidas, menor pendiente y exclusión relativa de áreas protegidas. No sustituye estudios de suelo, clima, tenencia ni evaluación agronómica.",
    priorizacion_hidrica:"Prioriza coberturas naturales y presencia de agua superficial para conservación de ambientes asociados al agua. No modela caudales, recarga, inundación ni calidad hídrica.",
    degradacion_vegetal:"Integra pérdida histórica MapBiomas y variable primaria del geovisor. Es una señal exploratoria; la interpretación depende del índice y su orientación.",
    presion_antropica:"Combina huella urbana, pérdida de vegetación y cobertura intervenida. Representa presión relativa, no causalidad ni proyección futura."
  };
  function updateWeightSummary(){
    const checks=[...document.querySelectorAll("[data-amc-layer]")];
    const active=checks.filter(x=>x.checked);
    const total=active.reduce((sum,x)=>sum+Math.max(0,Number($("amc-w-"+x.value)?.value)||0),0);
    const totalEl=$("amcWeightTotal"),stateEl=$("amcWeightState");
    if(totalEl)totalEl.textContent=total.toFixed(1)+" %";
    if(stateEl)stateEl.textContent=active.length<2?"Activa al menos dos criterios":total<=0?"Asigna pesos mayores que cero":"Los pesos se normalizan automáticamente al ejecutar";
    if(totalEl)totalEl.style.color=active.length>=2&&total>0?"#a9e8cb":"#f3c879";
  }
  function primaryContextReady(){
    const sensor=$("pSensor")?.value, index=$("pIndex");
    const start=Number($("pStart")?.value), end=Number($("pEnd")?.value);
    const selected=index?.options?.[index.selectedIndex];
    return Boolean(sensor && index?.value && !selected?.disabled &&
      Number.isInteger(start) && Number.isInteger(end) && start<=end);
  }
  function syncPrimaryAvailability(){
    const check=document.querySelector('[data-amc-layer][value="primary"]');
    const input=$("amc-w-primary");
    if(!check)return;
    const ready=primaryContextReady();
    if(!ready)check.checked=false;
    check.disabled=!ready;
    if(input)input.disabled=!ready||!check.checked;
    updateWeightSummary();
  }
  function selectObjective(value,applyPreset=true){
    const select=$("amcObjective");
    if(!select||!objectivePresets[value])return;
    select.value=value;
    document.querySelectorAll("[data-amc-objective]").forEach(card=>card.classList.toggle("active",card.dataset.amcObjective===value));
    const help=$("amcObjectiveHelp");if(help)help.textContent=objectiveHelp[value];
    if(applyPreset){
      const preset=objectivePresets[value];
      Object.entries(preset).forEach(([key,weight])=>{const input=$("amc-w-"+key);if(input)input.value=weight;});
      const primaryReady=primaryContextReady();
      document.querySelectorAll("[data-amc-layer]").forEach(check=>{
        check.checked=check.value==="primary"?primaryReady:true;
        const input=$("amc-w-"+check.value);
        if(input)input.disabled=check.value==="primary"?!primaryReady:!check.checked;
      });
      updateWeightSummary();
    }
    syncPrimaryAvailability();
  }
  const SENSOR_WINDOWS={"Landsat 5":[1984,2011],"Landsat 7":[1999,2024],"Landsat 8":[2013,2026],"Landsat 9":[2021,2026],"Sentinel 1":[2014,2026],"Sentinel 2":[2015,2026],"Sentinel 3":[2016,2026]};
  const OPTICAL_INDICES=["NDVI","EVI","SAVI","GCI","MSAVI","ARVI","NDRE","NDWI","MNDWI","NDMI","LSWI","NDSI","BAI","BSI","NBR","NDBI"];
  function configureSensorControls(preferInherited=true){
    const family=$("amcSensorFamily"),sensor=$("amcSensor"),index=$("amcIndex");
    if(!family||!sensor||!index)return;
    const inherited=$("pSensor")?.value||"";
    if(preferInherited && inherited){
      if(/sentinel/i.test(inherited)) family.value="sentinel";
      else if(/landsat/i.test(inherited)) family.value="landsat";
      const match=[...sensor.options].find(o=>o.value.toLowerCase()===inherited.toLowerCase());
      if(match)sensor.value=match.value;
      else if(/sentinel/i.test(inherited))sensor.value="Sentinel 2";
      else if(/landsat/i.test(inherited))sensor.value="Landsat 8";
    }
    [...sensor.options].forEach(o=>o.hidden=family.value==="landsat"?!o.value.startsWith("Landsat"):!o.value.startsWith("Sentinel"));
    if(!sensor.value.startsWith(family.value==="landsat"?"Landsat":"Sentinel"))sensor.value=family.value==="landsat"?"Landsat 8":"Sentinel 2";
    const chosen=sensor.value,radar=chosen==="Sentinel 1",allowed=radar?["VV","VH","VV_VH_RATIO","RVI"]:OPTICAL_INDICES.filter(v=>chosen!=="Sentinel 3"||v!=="NDBI").concat(chosen.startsWith("Landsat")?["LST"]:[]);
    const old=index.value;
    index.innerHTML=allowed.map(v=>'<option value="'+v+'">'+v+'</option>').join("");
    if(allowed.includes(old))index.value=old;
    else if(preferInherited && $("pIndex")?.value && allowed.includes($("pIndex").value.toUpperCase()))index.value=$("pIndex").value.toUpperCase();
    else index.value=radar?"VV":"NDVI";
    const [min,max]=SENSOR_WINDOWS[chosen];
    $("amcStart").min=min;$("amcStart").max=max;$("amcEnd").min=min;$("amcEnd").max=max;
    const inheritedStart=Number($("pStart")?.value),inheritedEnd=Number($("pEnd")?.value);
    if(preferInherited && Number.isInteger(inheritedStart) && inheritedStart>=min && inheritedStart<=max)$("amcStart").value=inheritedStart;
    else if(!Number($("amcStart").value)||Number($("amcStart").value)<min||Number($("amcStart").value)>max)$("amcStart").value=min;
    if(preferInherited && Number.isInteger(inheritedEnd) && inheritedEnd>=min && inheritedEnd<=max)$("amcEnd").value=inheritedEnd;
    else if(!Number($("amcEnd").value)||Number($("amcEnd").value)>max||Number($("amcEnd").value)<min)$("amcEnd").value=max;
    $("amcCloud").disabled=radar||chosen==="Sentinel 3";
    $("amcSensorHelp").textContent=chosen+" · disponibilidad "+min+"–"+max+". Índices filtrados según las bandas disponibles.";
    if($("amcBaseSensor"))$("amcBaseSensor").textContent=chosen;
    if($("amcBaseIndex"))$("amcBaseIndex").textContent=index.value;
    if($("amcBasePeriod"))$("amcBasePeriod").textContent=$("amcStart").value+"–"+$("amcEnd").value;
    if($("amcBaseCloud"))$("amcBaseCloud").textContent=radar||chosen==="Sentinel 3"?"No aplica":$("amcCloud").value+" %";
    if($("amcBaseMethod"))$("amcBaseMethod").textContent=$("amcMethod").selectedOptions[0]?.textContent||"—";
  }
  window.GPAMC = { run, selectObjective, configureSensorControls };
  document.addEventListener("DOMContentLoaded", () => {
    document.querySelectorAll("[data-amc-objective]").forEach(card=>card.addEventListener("click",()=>selectObjective(card.dataset.amcObjective,true)));
    $("amcObjective")?.addEventListener("change",event=>selectObjective(event.target.value,true));
    document.querySelectorAll("[data-amc-layer]").forEach(check => {
      const input = $("amc-w-" + check.value);
      if(input){input.disabled=!check.checked;input.addEventListener("input",updateWeightSummary);}
      check.addEventListener("change", () => {
        if (input) input.disabled = !check.checked;
        updateWeightSummary();
      });
    });
    const calculate = $("amcRun");
    if (calculate) calculate.addEventListener("click", run);
    selectObjective($("amcObjective")?.value||"conservacion",false);
    configureSensorControls(true);
    $("amcSensorFamily")?.addEventListener("change",()=>configureSensorControls(false));
    $("amcSensor")?.addEventListener("change",()=>configureSensorControls(false));
    ["amcIndex","amcStart","amcEnd","amcCloud","amcMethod"].forEach(id=>$(id)?.addEventListener("change",()=>configureSensorControls(false)));
    ["pSensor","pIndex","pStart","pEnd"].forEach(id=>$(id)?.addEventListener("change",()=>configureSensorControls(true)));
    ["pSensor","pIndex","pStart","pEnd"].forEach(id=>$(id)?.addEventListener("change",syncPrimaryAvailability));
    syncPrimaryAvailability();
    updateWeightSummary();
  });
})();
