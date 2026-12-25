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
    slope:"Pendiente del terreno · SRTM"
  };
  function payload() {
    const frame = $("geovisor");
    const bridge = frame?.contentWindow?.GP_LAB_BRIDGE;
    const geometry = bridge?.getGeometry?.() || frame?.contentWindow?.ultimaConsultaGeoespacial?.geometria || null;
    if (!geometry) throw new Error("Primero delimita y consulta un área en el mapa integrado.");
    const areaLabel = $("amcBaseArea"), areaState = $("amcContextState");
    if (areaLabel) areaLabel.textContent = "Área delimitada y consultada en el geovisor";
    if (areaState) { areaState.textContent = "ÁREA VINCULADA"; areaState.style.color = "#86e0b5"; }
    const capas = [...document.querySelectorAll("[data-amc-layer]:checked")].map(x => x.value);
    if (capas.length < 2) throw new Error("Selecciona al menos dos capas temáticas.");
    const pesos = {};
    capas.forEach(key => {
      const raw=$("amc-w-"+key)?.value;
      const value=raw===""?NaN:Number(raw);
      if(!Number.isFinite(value)||value<0||value>100)throw new Error("Revisa el peso de "+(labels[key]||key)+": debe estar entre 0 y 100.");
      pesos[key]=value;
    });
    if (Object.values(pesos).filter(x => x > 0).length < 2) throw new Error("Asigna pesos mayores que cero a por lo menos dos criterios activos.");
    const base = {
      sensor: $("pSensor")?.value || null,
      indice: $("pIndex")?.value || null,
      anio_inicio: Number($("pStart")?.value),
      anio_final: Number($("pEnd")?.value),
      nubosidad_max: $("pSensor")?.value === "Sentinel 1" || $("pCloud")?.value === "" ? null : Number($("pCloud")?.value),
      metodo: $("pMethod")?.value || null
    };
    if (!base.sensor || !base.indice || !Number.isInteger(base.anio_inicio) || !Number.isInteger(base.anio_final) || base.anio_inicio > base.anio_final) {
      throw new Error("Configura primero un análisis primario válido: sensor, variable y periodo.");
    }
    return {
      geometria: geometry,
      objetivo: $("amcObjective").value,
      anio: Number($("amcYear").value),
      capas, pesos,
      escala: Number($("amcScale").value),
      analisis_base: base
    };
  }
  async function post(path, data) {
    const response = await fetch(API + path, {
      method:"POST", headers:{"Content-Type":"application/json"},
      body:JSON.stringify(data), cache:"no-store"
    });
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
    const tileButtons = [
      '<button class="btn primary" type="button" data-amc-map="score">Índice multicriterio</button>',
      '<button class="btn" type="button" data-amc-map="classes">Clases de prioridad (1–5)</button>',
      ...Object.keys(data.criterios_tile_urls || {}).map(k =>
        '<button class="btn" type="button" data-amc-map="'+esc(k)+'">'+esc(labels[k] || k)+'</button>')
    ].join("");
    const base=p.analisis_base||{};
    $("premiumResults").innerHTML =
      '<h3>Análisis multicriterio · '+esc(p.objetivo.replaceAll("_"," "))+'</h3>'+
      '<p>Combinación lineal ponderada (WLC) · MapBiomas '+esc(p.anio)+' · escala de cálculo '+esc(p.escala)+' m.</p>'+
      '<div class="result-context"><strong>Vinculado al análisis primario</strong><span>'+esc(base.sensor||"")+' · '+esc(base.indice||"")+' · '+esc(base.anio_inicio||"")+'–'+esc(base.anio_final||"")+' · Nubosidad '+(base.nubosidad_max==null?"No aplica":esc(base.nubosidad_max+" %"))+'</span><small>Geometría compartida con el geovisor principal.</small></div>'+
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
      '<p class="result-note">'+esc(data.nota)+'</p>'+
      '<div class="premium-export-bar"><strong>Productos del análisis multicriterio</strong><button type="button" class="btn primary" id="amcDownloadTiff">Descargar GeoTIFF multibanda</button><button type="button" class="btn" id="amcDownloadPdf">Informe técnico PDF</button><small>Incluye índice multicriterio, clase de prioridad y bandas de criterios seleccionados. La descarga está sujeta a los límites de área y tamaño de Google Earth Engine.</small></div>';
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
    conservacion:{clc:30,protected:25,urban:10,water:10,deforestation:15,slope:10},
    restauracion:{clc:25,protected:10,urban:10,water:15,deforestation:25,slope:15},
    expansion_urbana:{clc:25,protected:15,urban:25,water:15,deforestation:5,slope:15},
    riesgo_deforestacion:{clc:25,protected:10,urban:20,water:5,deforestation:30,slope:15}
  };
  const objectiveHelp = {
    conservacion:"Favorece cobertura natural, protección legal y permanencia de ecosistemas. La aptitud alta representa prioridad relativa de conservación.",
    restauracion:"Favorece sectores con pérdida o degradación de vegetación y condiciones biofísicas potencialmente recuperables.",
    expansion_urbana:"Explora aptitud relativa fuera de áreas urbanizadas, considerando proximidad urbana, restricciones hídricas, áreas protegidas y pendiente. No es zonificación urbana oficial.",
    riesgo_deforestacion:"Prioriza sectores con pérdida de vegetación y presión antrópica. Es un indicador exploratorio, no un pronóstico de deforestación."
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
  function selectObjective(value,applyPreset=true){
    const select=$("amcObjective");
    if(!select||!objectivePresets[value])return;
    select.value=value;
    document.querySelectorAll("[data-amc-objective]").forEach(card=>card.classList.toggle("active",card.dataset.amcObjective===value));
    const help=$("amcObjectiveHelp");if(help)help.textContent=objectiveHelp[value];
    if(applyPreset){
      const preset=objectivePresets[value];
      Object.entries(preset).forEach(([key,weight])=>{const input=$("amc-w-"+key);if(input)input.value=weight;});
      document.querySelectorAll("[data-amc-layer]").forEach(check=>{check.checked=true;const input=$("amc-w-"+check.value);if(input)input.disabled=false;});
      updateWeightSummary();
    }
  }
  window.GPAMC = { run, selectObjective };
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
    updateWeightSummary();
  });
})();
