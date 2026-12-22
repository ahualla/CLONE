(() => {
  "use strict";
  const API = "https://geovisor-uwu.onrender.com";
  const $ = (id) => document.getElementById(id);
  const status = (message, error=false) => {
    const el=$("status");
    if(el){el.textContent=message;el.style.color=error?"#fca5a5":"#9ce7c5";}
  };
  const result = (html) => { const el=$("premiumResults"); if(el) el.innerHTML=html; };
  const escape = (v) => String(v ?? "—").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const sensorWindows = {
    "Landsat 5":[1984,2011],"Landsat 7":[1999,2024],"Landsat 8":[2013,2026],
    "Landsat 9":[2021,2026],"Sentinel 1":[2014,2026],"Sentinel 2":[2015,2026],"Sentinel 3":[2016,2026]
  };
  const indexSensors = {
    NDVI:["Landsat 5","Landsat 7","Landsat 8","Landsat 9","Sentinel 2","Sentinel 3"],
    EVI:["Landsat 5","Landsat 7","Landsat 8","Landsat 9","Sentinel 2","Sentinel 3"],
    SAVI:["Landsat 5","Landsat 7","Landsat 8","Landsat 9","Sentinel 2","Sentinel 3"],
    GCI:["Landsat 5","Landsat 7","Landsat 8","Landsat 9","Sentinel 2","Sentinel 3"],
    MSAVI:["Landsat 5","Landsat 7","Landsat 8","Landsat 9","Sentinel 2","Sentinel 3"],
    ARVI:["Landsat 5","Landsat 7","Landsat 8","Landsat 9","Sentinel 2","Sentinel 3"],
    NDRE:["Sentinel 2","Sentinel 3"], NDWI:["Landsat 5","Landsat 7","Landsat 8","Landsat 9","Sentinel 2","Sentinel 3"],
    MNDWI:["Landsat 5","Landsat 7","Landsat 8","Landsat 9","Sentinel 2"], NDMI:["Landsat 5","Landsat 7","Landsat 8","Landsat 9","Sentinel 2"],
    LSWI:["Landsat 5","Landsat 7","Landsat 8","Landsat 9","Sentinel 2"], NDSI:["Landsat 5","Landsat 7","Landsat 8","Landsat 9","Sentinel 2"],
    BSI:["Landsat 5","Landsat 7","Landsat 8","Landsat 9","Sentinel 2"], BAI:["Landsat 5","Landsat 7","Landsat 8","Landsat 9","Sentinel 2"],
    NBR:["Landsat 5","Landsat 7","Landsat 8","Landsat 9","Sentinel 2"], NDBI:["Landsat 5","Landsat 7","Landsat 8","Landsat 9","Sentinel 2"],
    LST:["Landsat 5","Landsat 7","Landsat 8","Landsat 9"],
    VV:["Sentinel 1"], VH:["Sentinel 1"], VV_VH_RATIO:["Sentinel 1"], RVI:["Sentinel 1"]
  };
  function params(){
    const sensor=$("pSensor").value, index=$("pIndex").value;
    const start=Number($("pStart").value), end=Number($("pEnd").value);
    const cloud=Math.round(Number($("pCloud").value));
    const win=sensorWindows[sensor];
    if(!win) throw new Error("Selecciona un sensor válido.");
    if(!Number.isInteger(start)||!Number.isInteger(end)||start>end) throw new Error("El rango temporal no es válido.");
    if(start<win[0]||end>win[1]) throw new Error(sensor+" solo admite años entre "+win[0]+" y "+win[1]+".");
    if(!Number.isFinite(cloud)||cloud<0||cloud>100) throw new Error("La nubosidad debe estar entre 0 y 100 %.");
    if(!(indexSensors[index]||[]).includes(sensor)) throw new Error(index+" no es compatible con "+sensor+". Selecciona una combinación válida.");
    const frame=$("geovisor");
    const bridge=frame?.contentWindow?.GP_LAB_BRIDGE;
    const geometry=bridge?.getGeometry?.() ||
      frame?.contentWindow?.ultimaConsultaGeoespacial?.geometria ||
      null;
    if(!geometry) throw new Error("Primero delimita y consulta un área en el geovisor integrado. Después vuelve a ejecutar el módulo Premium.");
    return {sensor,index,start,end,cloud,geometry,bridge,method:$("pMethod").value};
  }
  async function post(path,p,year=p.end){
    const geometry={...p.geometry};
    if(path==="/serie-temporal-zona"||path==="/comparar-indice-zona") geometry._anio_final=p.end;
    const response=await fetch(API+path,{
      method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({indice:p.index,"año":year,satelite:p.sensor,nubosidad_max:p.cloud,geometria:geometry}),
      cache:"no-store"
    });
    const data=await response.json().catch(()=>({}));
    if(!response.ok) throw new Error(data.detail||("Error del servidor ("+response.status+")."));
    if(data.status!=="success") throw new Error(data.detail||"El procesamiento no devolvió un resultado válido.");
    return data;
  }
  function cards(items){
    return '<div class="result-grid">'+items.map(x=>'<article class="result-card"><small>'+escape(x[0])+'</small><strong>'+escape(x[1])+'</strong></article>').join("")+'</div>';
  }
  function drawSeries(data,p,method){
    const rows=data.serie||[];
    if(!rows.length) throw new Error("El servidor no devolvió valores temporales válidos.");
    const min=Math.min(...rows.map(x=>Number(x.media))),max=Math.max(...rows.map(x=>Number(x.media)));
    const span=(max-min)||1;
    const mean=rows.reduce((s,x)=>s+Number(x.media),0)/rows.length;
    const xMean=rows.reduce((s,x)=>s+Number(x.anio),0)/rows.length;
    const denominator=rows.reduce((s,x)=>s+Math.pow(Number(x.anio)-xMean,2),0)||1;
    const slope=rows.reduce((s,x)=>s+(Number(x.anio)-xMean)*(Number(x.media)-mean),0)/denominator;
    const delta=Number(rows[rows.length-1].media)-Number(rows[0].media);
    const above=rows.filter(x=>Number(x.media)>=mean).length;
    const methodCards=method==="Persistencia y frecuencia"
      ? [["Años ≥ media",above+" / "+rows.length],["Frecuencia",((above/rows.length)*100).toFixed(1)+" %"],["Media",mean.toFixed(4)],["Rango",min.toFixed(4)+" a "+max.toFixed(4)]]
      : method==="Variación entre extremos"
      ? [["Valor inicial",Number(rows[0].media).toFixed(4)],["Valor final",Number(rows[rows.length-1].media).toFixed(4)],["Variación",delta.toFixed(4)],["Dirección",delta>0?"Aumento":delta<0?"Disminución":"Estable"]]
      : [["Pendiente anual",slope.toFixed(5)],["Media",mean.toFixed(4)],["Valor mínimo",min.toFixed(4)],["Valor máximo",max.toFixed(4)]];
    const bars=rows.map(x=>{
      const height=Math.max(4,((Number(x.media)-min)/span)*100);
      return '<div class="series-col"><div class="series-value">'+escape(Number(x.media).toFixed(4))+'</div><div class="series-bar" style="height:'+height+'%"></div><small>'+escape(x.anio)+'</small></div>';
    }).join("");
    result('<h3>'+escape(method)+' · '+escape(p.index)+'</h3><p>Composición anual · '+escape(p.sensor)+' · '+rows.length+' observaciones válidas · intervalo de muestreo '+escape(data.intervalo_muestreo)+' año(s).</p>'+cards(methodCards)+'<div class="series-chart">'+bars+'</div><div class="result-table-wrap"><table class="result-table"><thead><tr><th>Año</th><th>Media de '+escape(p.index)+'</th></tr></thead><tbody>'+rows.map(x=>'<tr><td>'+escape(x.anio)+'</td><td>'+escape(Number(x.media).toFixed(5))+'</td></tr>').join("")+'</tbody></table></div>');
  }
  function drawChange(data,p){
    const labels=data.class_labels||[],colors=data.class_colors||[],areas=data.class_area_km2||{},pct=data.class_percentages||{};
    const rows=labels.map((label,i)=>'<tr><td><span class="swatch" style="background:'+escape(colors[i]||"#888")+'"></span>'+escape(label)+'</td><td>'+escape(pct[String(i+1)]??0)+' %</td><td>'+escape(areas[String(i+1)]??0)+' km²</td></tr>').join("");
    p.bridge?.showTile?.(data.classification_tile_url||data.change_tile_url);
    result('<h3>Comparación de cambios · '+escape(p.index)+'</h3><p>'+escape(data.anio_inicial)+' → '+escape(data.anio_final)+'. Se muestra una clasificación de cinco niveles de variación del índice; no equivale por sí sola a una clasificación de cobertura.</p>'+cards([["Año base",data.anio_inicial],["Año comparado",data.anio_final],["Umbrales","Cuantiles / rangos"],["Sensor",p.sensor]])+'<div class="result-table-wrap"><table class="result-table"><thead><tr><th>Clase de cambio</th><th>Superficie (%)</th><th>Superficie</th></tr></thead><tbody>'+rows+'</tbody></table></div><p class="result-note">El mapa de clases se ha añadido al geovisor integrado. Usa la leyenda para interpretar disminución, estabilidad y aumento del índice seleccionado.</p>');
  }
  function drawIndices(data,p){
    const values=data.indices||{};
    const rows=Object.entries(values).filter(([,v])=>v!==null&&Number.isFinite(Number(v)));
    result('<h3>Resumen espectral · '+escape(p.sensor)+'</h3><p>Medias espaciales de índices calculados con bandas compatibles del sensor seleccionado.</p>'+cards([["Índices válidos",data.valid_indices],["Año",data.year],["Sensor",p.sensor],["Nubosidad máx.",p.cloud+" %"]])+'<div class="index-grid">'+rows.map(([k,v])=>'<article class="index-card"><small>'+escape(k)+'</small><strong>'+escape(Number(v).toFixed(5))+'</strong></article>').join("")+'</div>'+(data.note?'<p class="result-note">'+escape(data.note)+'</p>':""));
  }
  function drawIndicators(data,p,summary){
    const items=[
      ["Temperatura aire (°C)",data.temperature_c],
      ["Precipitación anual (mm)",data.precipitation_mm],
      ["NPP (kg C/ha/año)",data.npp_kg_c_ha_year],
      ["Estabilidad (proxy)",data.stability_index],
      ["Resiliencia (proxy)",data.resilience_proxy],
      ["Estrés vegetal (proxy)",data.vegetation_stress_proxy]
    ];
    result('<h3>Indicadores ambientales · '+escape(data.year)+'</h3><p>Indicadores derivados de ERA5-Land, CHIRPS, MODIS y serie temporal del índice. Los valores N/D se conservan como ausentes; no se sustituyen por cero.</p>'+cards(items.map(x=>[x[0],x[1]===null||x[1]===undefined?"N/D":x[1]]))+'<p class="result-note">'+escape(data.temperature_source||"")+' · Muestras temporales: '+escape(data.temporal_samples)+'</p><h4>Índices complementarios</h4><div class="index-grid">'+Object.entries(summary.indices||{}).filter(([,v])=>v!==null).map(([k,v])=>'<article class="index-card"><small>'+escape(k)+'</small><strong>'+escape(v)+'</strong></article>').join("")+'</div><p class="result-note">Interpretación: estabilidad, resiliencia y estrés son proxies exploratorios con las definiciones técnicas del servicio; NPP es productividad primaria neta, no stock de carbono.</p>');
  }
  async function downloadReport(p,indicators,summary,series){
    const payload={
      indice:p.index,"año":p.start,anio_final:p.end,satelite:p.sensor,
      departamento:"Área delimitada en el geovisor",provincia:"—",distrito:"—",
      geometria:p.geometry,nubosidad_max:p.cloud,resultados:{},serie_temporal:series?.serie||[],
      indicadores:indicators||{},indices:summary?.indices||{}
    };
    status("Preparando el informe PDF con mapas, métricas y serie temporal…");
    const response=await fetch(API+"/descargar-pdf",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload),cache:"no-store"});
    if(!response.ok){const d=await response.json().catch(()=>({}));throw new Error(d.detail||"No se pudo generar el PDF.");}
    const blob=await response.blob(),url=URL.createObjectURL(blob),a=document.createElement("a");
    a.href=url;a.download="GEOVISOR_PERU_REPORTE_"+p.index+"_"+p.start+"_"+p.end+".pdf";
    document.body.appendChild(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),60000);
  }
  async function run(module){
    let p;
    try{p=params();}catch(e){status(e.message,true);return;}
    const button=$("runMap"),old=button?.textContent;
    if(button){button.disabled=true;button.textContent="Procesando…";}
    result('<div class="result-empty"><span class="spinner"></span><strong>Procesando en Google Earth Engine…</strong><p>La consulta puede tardar según el tamaño del área, el sensor y el periodo.</p></div>');
    status("Ejecutando "+module+" con datos de Google Earth Engine…");
    try{
      if(module==="temporal"){
        const data=await post("/serie-temporal-zona",p,p.start);drawSeries(data,p,p.method);
      }else if(module==="classification"||module==="transition"){
        const data=await post("/comparar-indice-zona",p,p.start);drawChange(data,p);
      }else if(module==="spectral"||module==="radar"){
        const data=await post("/resumen-indices-zona",p,p.end);drawIndices(data,p);
      }else if(module==="reports"){
        const [indicators,summary,series]=await Promise.all([
          post("/indicadores-ambientales-zona",p,p.end),
          post("/resumen-indices-zona",p,p.end),
          post("/serie-temporal-zona",p,p.start)
        ]);
        drawIndicators(indicators,p,summary);
        await downloadReport(p,indicators,summary,series);
        status("Indicadores calculados y reporte PDF descargado correctamente.");
        return;
      }else{
        throw new Error("Selecciona un módulo Premium disponible.");
      }
      status("Análisis completado correctamente. Los resultados provienen del backend y Google Earth Engine.");
    }catch(e){
      console.error("Premium laboratory:",e);
      result('<div class="result-empty error"><strong>No se pudo completar el análisis</strong><p>'+escape(e.message)+'</p><p>Comprueba el área seleccionada, el rango temporal, la compatibilidad del sensor y la disponibilidad de escenas.</p></div>');
      status(e.message,true);
    }finally{if(button){button.disabled=false;button.textContent=old||"Ejecutar análisis";}}
  }
  let activeModule="temporal";
  window.GPLab={run,setActive:(key)=>{activeModule=key;}};
  const initializeLabEngine=()=>{
    const index=$("pIndex"),sensor=$("pSensor");
    const syncYears=(source="sensor")=>{
      if(source==="index" && !(indexSensors[index.value]||[]).includes(sensor.value)){
        sensor.value=(indexSensors[index.value]||[])[0]||sensor.value;
      }
      if(!(indexSensors[index.value]||[]).includes(sensor.value)){
        const first=Object.keys(indexSensors).find(k=>indexSensors[k].includes(sensor.value));
        if(first) index.value=first;
      }
      const range=sensorWindows[sensor.value]||[1984,2026];
      $("pCloud").disabled=["Sentinel 1","Sentinel 3"].includes(sensor.value);
      $("pCloud").title=$("pCloud").disabled?"Este sensor no utiliza el filtro de nubosidad óptica.":"Filtro de nubosidad aplicado a Landsat y Sentinel-2.";
      $("pStart").min=range[0];$("pStart").max=range[1];
      $("pEnd").min=range[0];$("pEnd").max=range[1];
      if(Number($("pStart").value)<range[0]) $("pStart").value=range[0];
      if(Number($("pEnd").value)>range[1]) $("pEnd").value=range[1];
    };
    sensor?.addEventListener("change",()=>syncYears("sensor"));index?.addEventListener("change",()=>syncYears("index"));syncYears();
    const runButton=$("runMap");
    if(runButton) runButton.addEventListener("click",e=>{e.preventDefault();e.stopImmediatePropagation();run(activeModule);},true);
  };
  if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",initializeLabEngine,{once:true});
  else initializeLabEngine();
})();