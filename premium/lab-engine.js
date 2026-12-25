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
    "Landsat":[1985,2026],
    "Landsat 5":[1985,2011],
    "Landsat 7":[1999,2024],
    "Landsat 8":[2013,2026],
    "Landsat 9":[2021,2026],
    "Sentinel":[2015,2026],
    "Sentinel 1":[2014,2026]
  };
  const landsatSensors=["Landsat","Landsat 5","Landsat 7","Landsat 8","Landsat 9"];
  const opticalSensors=[...landsatSensors,"Sentinel"];
  const indexSensors = {
    NDVI:opticalSensors, EVI:opticalSensors, SAVI:opticalSensors,
    GCI:opticalSensors, MSAVI:opticalSensors, ARVI:opticalSensors,
    NDRE:["Sentinel"], NDWI:opticalSensors, MNDWI:opticalSensors,
    NDMI:opticalSensors, LSWI:opticalSensors, NDSI:opticalSensors,
    BSI:opticalSensors, BAI:opticalSensors, NBR:opticalSensors,
    NDBI:opticalSensors, LST:landsatSensors,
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
    const ndsiThreshold = Number($("pNDSIThreshold")?.value ?? 0.60);
    if(index==="NDSI" && (!Number.isFinite(ndsiThreshold)||ndsiThreshold < -1 || ndsiThreshold > 1)) {
      throw new Error("El umbral NDSI debe estar entre -1 y 1.");
    }
    return {sensor,index,start,end,cloud,geometry,bridge,method:$("pMethod").value,ndsiThreshold};
  }
  async function post(path,p,year=p.end){
    const geometry={...p.geometry};
    if(path==="/serie-temporal-zona"||path==="/comparar-indice-zona"||path==="/clc-multitemporal-zona") geometry._anio_final=p.end;
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),180000);
    let response;
    try{
      response=await fetch(API+path,{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({indice:p.index,"año":year,satelite:p.sensor,nubosidad_max:p.cloud,geometria:geometry}),
        cache:"no-store",signal:controller.signal
      });
    }catch(error){
      if(error.name==="AbortError") throw new Error("El análisis superó los 3 minutos. Reduce el área o el periodo e inténtalo de nuevo.");
      throw new Error("No se pudo conectar con el servicio de análisis. Comprueba la conexión e inténtalo otra vez.");
    }finally{clearTimeout(timeout);}
    const data=await response.json().catch(()=>({}));
    if(!response.ok) throw new Error(data.detail||("Error del servidor ("+response.status+")."));
    if(data.status!=="success") throw new Error(data.detail||"El procesamiento no devolvió un resultado válido.");
    return data;
  }
  function cards(items){
    return '<div class="result-grid">'+items.map(x=>'<article class="result-card"><small>'+escape(x[0])+'</small><strong>'+escape(x[1])+'</strong></article>').join("")+'</div>';
  }
  async function downloadBlob(path,p,filename){
    const geometry={...p.geometry};
    if(path.includes("clc-")) geometry._anio_final=p.end;
    const response=await fetch(API+path,{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({indice:p.index,"año":path.includes("clc-")?p.start:p.end,satelite:p.sensor,
        nubosidad_max:p.cloud,geometria:geometry}),cache:"no-store"});
    if(!response.ok){const d=await response.json().catch(()=>({}));throw new Error(d.detail||"No se pudo generar el archivo solicitado.");}
    const blob=await response.blob(),url=URL.createObjectURL(blob),a=document.createElement("a");
    a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),60000);
  }
  async function downloadGeneralPDF(p,data,series){
    const payload={indice:p.index,"año":p.start,anio_final:p.end,satelite:p.sensor,
      departamento:"Área delimitada en el geovisor",provincia:"—",distrito:"—",
      geometria:p.geometry,nubosidad_max:p.cloud,resultados:{final:data||{}},
      serie_temporal:series?.serie||data?.serie||[],indicadores:{},indices:data?.indices||{}};
    const response=await fetch(API+"/descargar-pdf",{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify(payload),cache:"no-store"});
    if(!response.ok){const d=await response.json().catch(()=>({}));throw new Error(d.detail||"No se pudo generar el informe PDF.");}
    const blob=await response.blob(),url=URL.createObjectURL(blob),a=document.createElement("a");
    a.href=url;a.download="INFORME_PREMIUM_"+p.index+"_"+p.start+"_"+p.end+".pdf";
    document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
  }
  function addExportBar(p,kind,data,series){
    const host=$("premiumResults");
    if(!host)return;
    const id="premium-export-"+Math.random().toString(36).slice(2,9);
    const hasSeries=(series?.serie||data?.serie||[]).length>0;
    host.insertAdjacentHTML("beforeend",'<div class="premium-export-bar" id="'+id+'"><strong>Productos cartográficos y datos</strong>'+
      (kind==="clc"?'<button type="button" class="btn primary" data-export="tiff">GeoTIFF multibanda</button><button type="button" class="btn" data-export="pdf">Informe cartográfico PDF</button><button type="button" class="btn" data-export="csv">Tablas CSV</button>':
      '<button type="button" class="btn primary" data-export="tiff">Descargar GeoTIFF</button><button type="button" class="btn" data-export="png">Mapa PNG</button><button type="button" class="btn" data-export="pdf">Informe técnico PDF</button>'+(hasSeries?'<button type="button" class="btn" data-export="csv">Serie CSV</button>':""))+
      '<small>Exportaciones generadas desde el resultado del análisis. La disponibilidad depende del módulo ejecutado.</small></div>');
    const bar=$(id);
    bar?.querySelector('[data-export="tiff"]')?.addEventListener("click",async()=>{
      try{status("Generando GeoTIFF…");await downloadBlob(kind==="clc"?"/clc-descargar-geotiff":"/descargar-geotiff",p,
        kind==="clc"?"GEOVISOR_CLC_"+p.start+"_"+p.end+".tif":"GEOVISOR_"+p.index+"_"+p.end+".tif");
        status("GeoTIFF descargado correctamente.");
      }catch(e){status(e.message,true);}
    });
    bar?.querySelector('[data-export="png"]')?.addEventListener("click",async()=>{
      try{status("Renderizando mapa PNG…");await downloadBlob("/descargar-png",p,"MAPA_"+p.index+"_"+p.end+".png");status("Mapa PNG descargado.");}
      catch(e){status(e.message,true);}
    });
    if(kind!=="clc") bar?.querySelector('[data-export="csv"]')?.addEventListener("click",async()=>{
      try{
        const rows=series?.serie||data?.serie||[];
        if(!rows.length) throw new Error("Este módulo no devolvió una serie tabular exportable.");
        const csv=["anio,media_indice",...rows.map(x=>[x.anio,x.media].join(","))].join("\n");
        const blob=new Blob(["\uFEFF"+csv],{type:"text/csv;charset=utf-8"});
        const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="SERIE_"+p.index+"_"+p.start+"_"+p.end+".csv";document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
        status("CSV descargado correctamente.");
      }catch(e){status(e.message,true);}
    });
    bar?.querySelector('[data-export="pdf"]')?.addEventListener("click",async()=>{
      try{status("Construyendo informe cartográfico PDF…");
        if(kind==="clc") await downloadBlob("/clc-descargar-pdf",p,"INFORME_CLC_MAPBIOMAS_"+p.start+"_"+p.end+".pdf");
        else await downloadGeneralPDF(p,data,series);
        status("Informe PDF descargado correctamente.");
      }catch(e){status(e.message,true);}
    });
    if(kind==="clc") bar?.querySelector('[data-export="csv"]')?.addEventListener("click",async()=>{
      try{status("Calculando tablas completas de clases y transiciones…");
        await downloadBlob("/clc-descargar-csv",p,"DATOS_CLC_MAPBIOMAS_"+p.start+"_"+p.end+".csv");
        status("Tablas CSV descargadas correctamente.");
      }catch(e){status(e.message,true);}
    });
  }
  async function addSpectralMapLayers(p){
    const geometry={...p.geometry};geometry._anio_final=p.end;
    const response=await fetch(API+"/premium-map-tiles",{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({indice:p.index,"año":p.start,satelite:p.sensor,nubosidad_max:p.cloud,geometria:geometry}),cache:"no-store"});
    const data=await response.json().catch(()=>({}));
    if(!response.ok||data.status!=="success")throw new Error(data.detail||"No se pudieron construir las capas cartográficas del análisis.");
    const layers={start:data.start_tile_url,end:data.end_tile_url,delta:data.delta_tile_url};
    p.bridge?.showTile?.(layers.end);
    const host=$("premiumResults");
    host?.insertAdjacentHTML("beforeend",'<div class="premium-map-layers"><strong>Capas del análisis · '+escape(p.index)+'</strong>'+
      '<button type="button" class="btn" data-map-layer="start">Mapa inicial '+p.start+'</button>'+
      '<button type="button" class="btn" data-map-layer="end">Mapa final '+p.end+'</button>'+
      (layers.delta?'<button type="button" class="btn" data-map-layer="delta">Diferencia final − inicial</button>':"")+
      '</div>');
    host?.querySelectorAll("[data-map-layer]").forEach(button=>button.addEventListener("click",()=>{
      const tile=layers[button.dataset.mapLayer];if(tile)p.bridge?.showTile?.(tile);
    }));
  }
  async function addNDSISnowLayer(p){
    if(p.index!=="NDSI") return;
    const threshold=Number.isFinite(p.ndsiThreshold)?p.ndsiThreshold:0.60;
    const response=await fetch(API+"/clasificar-nieve-ndsi?umbral="+encodeURIComponent(threshold),{
      method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({indice:"NDSI","año":p.end,satelite:p.sensor,nubosidad_max:p.cloud,geometria:p.geometry}),
      cache:"no-store"
    });
    const data=await response.json().catch(()=>({}));
    if(!response.ok||data.status!=="success") throw new Error(data.detail||"No se pudo clasificar la nieve mediante NDSI.");
    p.bridge?.showTile?.(data.tile_url);
    const host=$("premiumResults");
    host?.insertAdjacentHTML("beforeend",
      '<div class="result-note"><strong>Clasificación de nieve · NDSI</strong>'+
      '<div class="result-grid">'+
      '<article class="result-card"><small>Umbral aplicado</small><strong>≥ '+escape(Number(data.umbral).toFixed(2))+'</strong></article>'+
      '<article class="result-card"><small>Superficie clasificada</small><strong>'+escape(Number(data.area_nieve_km2).toFixed(3))+' km²</strong></article>'+
      '<article class="result-card"><small>Porcentaje del área</small><strong>'+escape(data.porcentaje_area==null?"N/D":Number(data.porcentaje_area).toFixed(2)+" %")+'</strong></article>'+
      '<article class="result-card"><small>Píxeles clasificados</small><strong>'+escape(data.pixeles_nieve)+'</strong></article></div>'+
      '<p>Regla: NDSI ≥ '+escape(Number(data.umbral).toFixed(2))+
      '. Sensor: '+escape(data.sensor)+' · Año: '+escape(data.anio)+
      ' · Escala efectiva: '+escape(data.escala_m)+' m. La clasificación es espectral y requiere validación visual/terreno.</p>'+
      '<button type="button" class="btn primary" id="showNDSISnow">Mostrar capa de nieve</button></div>');
    $("showNDSISnow")?.addEventListener("click",()=>p.bridge?.showTile?.(data.tile_url));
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
    // Sen slope y Kendall tau complementan OLS con estimadores no paramétricos.
    const pairSlopes=[],nPairs=rows.length*(rows.length-1)/2;
    let kendallS=0;
    for(let i=0;i<rows.length;i++)for(let j=i+1;j<rows.length;j++){
      const dx=Number(rows[j].anio)-Number(rows[i].anio),dy=Number(rows[j].media)-Number(rows[i].media);
      if(dx>0)pairSlopes.push(dy/dx);
      if(dy>0)kendallS++;else if(dy<0)kendallS--;
    }
    pairSlopes.sort((a,b)=>a-b);
    const mid=Math.floor(pairSlopes.length/2);
    const senSlope=pairSlopes.length?(pairSlopes.length%2?pairSlopes[mid]:(pairSlopes[mid-1]+pairSlopes[mid])/2):null;
    const kendallTau=nPairs?kendallS/nPairs:null;
    const trendLabel=kendallTau===null?"No estimable":kendallTau>0.1?"Tendencia monotónica creciente":kendallTau< -0.1?"Tendencia monotónica decreciente":"Tendencia monotónica débil o no definida";
    const delta=Number(rows[rows.length-1].media)-Number(rows[0].media);
    const above=rows.filter(x=>Number(x.media)>=mean).length;
    const variance=rows.reduce((sum,x)=>sum+Math.pow(Number(x.media)-mean,2),0)/rows.length;
    const std=Math.sqrt(variance),cv=Math.abs(mean)>1e-12?std/Math.abs(mean)*100:null;
    const intercept=mean-slope*xMean;
    const sst=rows.reduce((sum,x)=>sum+Math.pow(Number(x.media)-mean,2),0);
    const sse=rows.reduce((sum,x)=>sum+Math.pow(Number(x.media)-(intercept+slope*Number(x.anio)),2),0);
    const r2=sst>1e-12?Math.max(0,Math.min(1,1-sse/sst)):null;
    const methodCards=[
      ["Pendiente OLS anual",slope.toFixed(5)],
      ["Pendiente robusta Sen",senSlope===null?"N/D":senSlope.toFixed(5)],
      ["Kendall τ",kendallTau===null?"N/D":kendallTau.toFixed(3)],
      ["Dirección de tendencia",trendLabel],
      ["R² ajuste lineal",r2===null?"N/D":r2.toFixed(3)],
      ["Media",mean.toFixed(4)],
      ["Desv. estándar",std.toFixed(4)],
      ["Coef. variación",cv===null?"N/D":cv.toFixed(1)+" %"],
      ["Mínimo / máximo",min.toFixed(4)+" / "+max.toFixed(4)],
      ["Cambio extremos",delta.toFixed(4)],
      ["Años ≥ media",above+" / "+rows.length]
    ];
    const chartW=720,chartH=220,pad=28;
    const points=rows.map((x,i)=>({x:pad+(rows.length===1?0:i/(rows.length-1))*(chartW-2*pad),y:chartH-pad-((Number(x.media)-min)/span)*(chartH-2*pad)}));
    const linePath=points.map((pt,i)=>(i?"L":"M")+pt.x.toFixed(1)+" "+pt.y.toFixed(1)).join(" ");
    const trendPath=rows.length>1?"M"+pad+" "+(chartH-pad-(((intercept+slope*Number(rows[0].anio))-min)/span)*(chartH-2*pad)).toFixed(1)+" L"+(chartW-pad)+" "+(chartH-pad-(((intercept+slope*Number(rows[rows.length-1].anio))-min)/span)*(chartH-2*pad)).toFixed(1):"";
    const lineChart='<div class="result-note"><strong>Serie observada y tendencia lineal</strong><svg viewBox="0 0 '+chartW+' '+chartH+'" role="img" aria-label="Gráfico de serie temporal y tendencia" style="width:100%;height:auto;display:block"><path d="M'+pad+' '+pad+' V'+(chartH-pad)+' H'+(chartW-pad)+'" fill="none" stroke="#60738f" stroke-width="1"/><path d="'+linePath+'" fill="none" stroke="#22b8cf" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/><path d="'+trendPath+'" fill="none" stroke="#f59e0b" stroke-width="2" stroke-dasharray="7 5"/>'+points.map(pt=>'<circle cx="'+pt.x.toFixed(1)+'" cy="'+pt.y.toFixed(1)+'" r="3.5" fill="#a78bfa"/>').join("")+'</svg><small>OLS resume la tendencia lineal; Sen reduce la sensibilidad a valores extremos y Kendall τ expresa concordancia temporal. No se calcula significancia estadística ni causalidad con esta salida.</small></div>';
    const bars=rows.map(x=>{
      const height=Math.max(4,((Number(x.media)-min)/span)*100);
      return '<div class="series-col"><div class="series-value">'+escape(Number(x.media).toFixed(4))+'</div><div class="series-bar" style="height:'+height+'%"></div><small>'+escape(x.anio)+'</small></div>';
    }).join("");
    result('<h3>'+escape(method)+' · '+escape(p.index)+'</h3><p>Composición anual · '+escape(p.sensor)+' · '+rows.length+' observaciones válidas de '+escape(data.observaciones_solicitadas??rows.length)+' solicitadas · intervalo de muestreo '+escape(data.intervalo_muestreo)+' año(s).</p>'+(data.anos_omitidos?.length?'<p class="result-note">Años omitidos por ausencia de píxeles o escenas válidas: '+escape(data.anos_omitidos.map(x=>x.anio).join(", "))+ '. No se imputaron valores.</p>':"") +cards(methodCards)+lineChart+'<div class="series-chart">'+bars+'</div><div class="result-table-wrap"><table class="result-table"><thead><tr><th>Año</th><th>Media de '+escape(p.index)+'</th></tr></thead><tbody>'+rows.map(x=>'<tr><td>'+escape(x.anio)+'</td><td>'+escape(Number(x.media).toFixed(5))+'</td></tr>').join("")+'</tbody></table></div>');
  }
  function drawChange(data,p){
    const labels=data.class_labels||[],colors=data.class_colors||[],areas=data.class_area_km2||{},pct=data.class_percentages||{};
    const rows=labels.map((label,i)=>'<tr><td><span class="swatch" style="background:'+escape(colors[i]||"#888")+'"></span>'+escape(label)+'</td><td>'+escape(pct[String(i+1)]??0)+' %</td><td>'+escape(areas[String(i+1)]??0)+' km²</td></tr>').join("");
    p.bridge?.showTile?.(data.classification_tile_url||data.change_tile_url);
    result('<h3>Comparación de cambios · '+escape(p.index)+'</h3><p>'+escape(data.anio_inicial)+' → '+escape(data.anio_final)+'. Se muestra una clasificación de cinco niveles de variación del índice; no equivale por sí sola a una clasificación de cobertura.</p>'+cards([["Año base",data.anio_inicial],["Año comparado",data.anio_final],["Umbrales","Cuantiles / rangos"],["Sensor",p.sensor]])+'<div class="result-table-wrap"><table class="result-table"><thead><tr><th>Clase de cambio</th><th>Superficie (%)</th><th>Superficie</th></tr></thead><tbody>'+rows+'</tbody></table></div><p class="result-note">El mapa de clases se ha añadido al geovisor integrado. Usa la leyenda para interpretar disminución, estabilidad y aumento del índice seleccionado.</p>');
  }
  function drawCLC(data,p){
    if(!Array.isArray(data.transitions) || !data.classes_end || typeof data.classes_end!=="object") throw new Error("El servicio CLC no devolvió estadísticas de cobertura válidas.");
    const layerTiles={start:data.start_tile_url,end:data.end_tile_url,changes:data.change_count_tile_url,stable:data.stable_tile_url,changed:data.changed_tile_url,diversity:data.class_diversity_tile_url};
    const totalArea=Number(data.total_area_km2||0),noObserved=Number(data.no_observed_km2||0);
    const observedPct=totalArea>0?Math.max(0,Math.min(100,(totalArea-noObserved)/totalArea*100)):null;
    const transitionCount=(data.transitions||[]).length;
    p.bridge?.showTile?.(layerTiles.end);
    const classRows=Object.entries(data.classes_end).sort((a,b)=>b[1].area_km2-a[1].area_km2)
      .map(([code,x])=>{const startArea=Number(data.classes_start[code]?.area_km2??0),endArea=Number(x.area_km2??0),total=Number(data.total_area_km2||0);return '<tr><td><span class="swatch" style="background:'+escape(x.color)+'"></span>'+escape(x.label)+'</td><td>'+escape(endArea.toFixed(3))+' km²</td><td>'+escape(startArea.toFixed(3))+' km²</td><td>'+escape((endArea-startArea).toFixed(3))+' km²</td><td>'+escape((total?endArea/total*100:0).toFixed(2))+' %</td></tr>';}).join("");
    const transitionRows=[...(data.transitions||[])].sort((a,b)=>Number(b.area_km2||0)-Number(a.area_km2||0)).map(x=>'<tr><td>'+escape(x.from_class)+'</td><td>'+escape(x.to_class)+'</td><td>'+escape(Number(x.area_km2||0).toFixed(3))+' km²</td><td>'+ (x.changed?'<span class="tag-change">Cambio</span>':'<span class="tag-stable">Estable</span>')+'</td></tr>').join("");
    result('<h3>CLC multitemporal · MapBiomas Perú C4</h3><p>Clasificación anual oficial de cobertura y uso del suelo a 30 m. Intervalo '+escape(data.year_start)+'–'+escape(data.year_end)+' · '+escape(data.years_analyzed)+' mapas anuales · el mapa final se ha enviado al geovisor.</p>'+
      cards([["Área evaluada",totalArea.toFixed(2)+" km²"],["Área estable",Number(data.stable_area_km2||0).toFixed(2)+" km²"],["Área con cambios",Number(data.changed_area_km2||0).toFixed(2)+" km²"],["Estabilidad",data.stable_percent+" %"],["No observado",noObserved.toFixed(2)+" km²"],["Cobertura observada",observedPct===null?"N/D":observedPct.toFixed(2)+" %"],["Transiciones",transitionCount],["Clases distintas promedio",Number(data.mean_distinct_classes||0).toFixed(2)]])+
      '<div class="actions"><button type="button" class="btn clc-layer" data-layer="start">Cobertura inicial</button><button type="button" class="btn clc-layer" data-layer="end">Cobertura final</button><button type="button" class="btn clc-layer" data-layer="changes">Número de cambios</button><button type="button" class="btn clc-layer" data-layer="stable">Áreas estables</button><button type="button" class="btn clc-layer" data-layer="changed">Áreas transformadas</button><button type="button" class="btn clc-layer" data-layer="diversity">Diversidad de clases</button></div>'+
      '<h4>Matriz detallada de transiciones de cobertura ('+transitionCount+' combinaciones)</h4><div class="result-table-wrap"><table class="result-table"><thead><tr><th>Clase inicial</th><th>Clase final</th><th>Área</th><th>Estado</th></tr></thead><tbody>'+transitionRows+'</tbody></table></div>'+
      '<h4>Superficie por clase en el año final</h4><div class="result-table-wrap"><table class="result-table"><thead><tr><th>Clase</th><th>Final</th><th>Inicial</th><th>Δ km²</th><th>% final</th></tr></thead><tbody>'+classRows+'</tbody></table></div>'+
      '<p class="result-note">Fuente: '+escape(data.source)+' · '+escape(data.resolution_m)+' m. El conteo de cambios considera cada transición anual consecutiva dentro del intervalo. Los resultados corresponden al producto publicado por MapBiomas, no a una clasificación independiente entrenada por GEOVISOR.</p>');
    document.querySelectorAll(".clc-layer").forEach(button=>{
      button.addEventListener("click",()=>{
        const tile=layerTiles[button.dataset.layer];
        if(tile) p.bridge?.showTile?.(tile);
      });
    });
    addExportBar(p,"clc",data);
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
  function downloadReportDataCSV(p,indicators,summary,series){
    const rows=[["seccion","variable","valor","unidad_o_nota"]];
    const add=(section,obj)=>Object.entries(obj||{}).forEach(([key,value])=>{
      if(value!==null&&value!==undefined&&typeof value!=="object")rows.push([section,key,value,""]);
    });
    add("indicadores_ambientales",indicators);
    add("indices_espectrales",summary?.indices);
    (series?.serie||[]).forEach(item=>rows.push(["serie_temporal",item.anio,item.media,p.index]));
    (series?.anos_omitidos||[]).forEach(item=>rows.push(["anios_sin_dato",item.anio,item.motivo,"NoData"]));
    const csv=rows.map(row=>row.map(value=>'"'+String(value??"").replace(/"/g,'""')+'"').join(",")).join("\r\n");
    const blob=new Blob(["\uFEFF"+csv],{type:"text/csv;charset=utf-8"});
    const url=URL.createObjectURL(blob),a=document.createElement("a");
    a.href=url;a.download="GEOVISOR_PERU_DATOS_"+p.index+"_"+p.start+"_"+p.end+".csv";
    document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
  }
  async function downloadReport(p,indicators,summary,series){
    const payload={
      indice:p.index,"año":p.start,anio_final:p.end,satelite:p.sensor,
      departamento:"Área delimitada en el geovisor",provincia:"No especificada",distrito:"No especificado",
      geometria:p.geometry,nubosidad_max:p.cloud,
      resultados:{final:{},indices:summary?.indices||{}},serie_temporal:series?.serie||[],
      indicadores:indicators||{},indices:summary?.indices||{}
    };
    status("Preparando informe científico con indicadores, índices, serie y mapas…");
    const response=await fetch(API+"/descargar-pdf",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload),cache:"no-store"});
    if(!response.ok){const d=await response.json().catch(()=>({}));throw new Error(d.detail||"No se pudo generar el PDF.");}
    const blob=await response.blob(),url=URL.createObjectURL(blob),a=document.createElement("a");
    a.href=url;a.download="GEOVISOR_PERU_REPORTE_CIENTIFICO_"+p.index+"_"+p.start+"_"+p.end+".pdf";
    document.body.appendChild(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),60000);
  }
  async function run(module){
    if(module==="amc"){
      if(!window.GPAMC?.run){status("El módulo AMC no terminó de cargar. Recarga el laboratorio e inténtalo otra vez.",true);return;}
      await window.GPAMC.run();
      return;
    }
    let p;
    try{p=params();}catch(e){status(e.message,true);return;}
    const button=$("runMap"),old=button?.textContent;
    if(button){button.disabled=true;button.textContent="Procesando…";}
    result('<div class="result-empty"><span class="spinner"></span><strong>Procesando en Google Earth Engine…</strong><p>La consulta puede tardar según el tamaño del área, el sensor y el periodo.</p></div>');
    status("Ejecutando "+module+" con datos de Google Earth Engine…");
    try{
      if(module==="temporal"){
        const data=await post("/serie-temporal-zona",p,p.start);drawSeries(data,p,p.method);
        addExportBar(p,"index",data,data);
        try{await addSpectralMapLayers(p);}catch(layerError){console.warn("Capas opcionales no disponibles:",layerError);status("Serie calculada. Las estadísticas están listas, pero no se pudieron añadir las capas al mapa: "+layerError.message,true);}
      }else if(module==="classification"||module==="transition"){
        if(p.start<1985||p.end>2025||p.start>=p.end) throw new Error("El análisis CLC MapBiomas Colección 4 requiere un intervalo entre 1985 y 2025, con año inicial menor al final.");
        const data=await post("/clc-multitemporal-zona",p,p.start);drawCLC(data,p);
      }else if(module==="spectral"||module==="radar"){
        const data=await post("/resumen-indices-zona",p,p.end);drawIndices(data,p);
        addExportBar(p,"index",data);
        try{await addSpectralMapLayers(p);}catch(layerError){console.warn("Capas opcionales no disponibles:",layerError);status("Estadísticas espectrales calculadas; las capas del mapa no estuvieron disponibles: "+layerError.message,true);}
        if(p.index==="NDSI"){
          try{await addNDSISnowLayer(p);}
          catch(snowError){console.error("Clasificación NDSI:",snowError);status("El índice se calculó, pero la capa de nieve no pudo generarse: "+snowError.message,true);}
        }
      }else if(module==="reports"){
        const [indicators,summary,series]=await Promise.all([
          post("/indicadores-ambientales-zona",p,p.end),
          post("/resumen-indices-zona",p,p.end),
          post("/serie-temporal-zona",p,p.start)
        ]);
        drawIndicators(indicators,p,summary);
        addExportBar(p,"index",indicators,series);
        const reportHost=$("premiumResults");
        reportHost?.insertAdjacentHTML("beforeend",'<div class="premium-export-bar" id="scientific-report-data"><strong>Paquete de datos del informe</strong><button type="button" class="btn" id="downloadReportCSV">Descargar tabla consolidada CSV</button><small>Incluye indicadores ambientales, índices espectrales, serie anual y años sin observación. Los valores ausentes permanecen como NoData.</small></div><div class="result-note"><strong>Control de calidad y trazabilidad</strong><p>El reporte identifica sensor, intervalo, filtro de nubosidad, fuentes de indicadores y muestras temporales disponibles. No se sustituyen observaciones faltantes por cero.</p><p>Años con datos: '+escape((series.serie||[]).length)+' · Años omitidos: '+escape((series.anos_omitidos||[]).length)+' · Intervalo de muestreo: '+escape(series.intervalo_muestreo||"N/D")+' año(s).</p></div>');
        $("downloadReportCSV")?.addEventListener("click",()=>downloadReportDataCSV(p,indicators,summary,series));
        try{await downloadReport(p,indicators,summary,series);status("Indicadores calculados y PDF generado.");}
        catch(reportError){status("Indicadores calculados, pero el PDF no se pudo generar: "+reportError.message,true);}
        try{await addSpectralMapLayers(p);}catch(layerError){console.warn("Capas opcionales no disponibles:",layerError);}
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
      const previousSensor=sensor.value;
      if(source==="index" && !(indexSensors[index.value]||[]).includes(sensor.value)){
        sensor.value=(indexSensors[index.value]||[])[0]||sensor.value;
      }
      if(!(indexSensors[index.value]||[]).includes(sensor.value)){
        const first=Object.keys(indexSensors).find(k=>indexSensors[k].includes(sensor.value));
        if(first) index.value=first;
      }
      const range=sensorWindows[sensor.value]||[1985,2026];
      $("pCloud").disabled=sensor.value==="Sentinel 1";
      $("pCloud").title=$("pCloud").disabled?"Sentinel-1 es radar y no utiliza filtro de nubosidad óptica.":"Filtro de nubosidad aplicado a las colecciones ópticas.";
      $("pStart").min=range[0];$("pStart").max=range[1];
      $("pEnd").min=range[0];$("pEnd").max=range[1];
      if(source==="sensor" || previousSensor!==sensor.value){
        $("pStart").value=range[0];
        $("pEnd").value=range[1];
      }else{
        if(Number($("pStart").value)<range[0]) $("pStart").value=range[0];
        if(Number($("pStart").value)>range[1]) $("pStart").value=range[1];
        if(Number($("pEnd").value)<range[0]) $("pEnd").value=range[0];
        if(Number($("pEnd").value)>range[1]) $("pEnd").value=range[1];
        if(Number($("pStart").value)>Number($("pEnd").value)) $("pStart").value=range[0];
      }
      window.dispatchEvent(new Event("gp:primary-params-changed"));
    };
    sensor?.addEventListener("change",()=>syncYears("sensor"));index?.addEventListener("change",()=>syncYears("index"));syncYears();
    const thresholdWrap=$("pNDSIThresholdWrap");
    const syncNDSIThreshold=()=>{if(thresholdWrap)thresholdWrap.hidden=index.value!=="NDSI";};
    index?.addEventListener("change",syncNDSIThreshold);
    syncNDSIThreshold();
    const runButton=$("runMap");
    if(runButton) runButton.addEventListener("click",e=>{e.preventDefault();e.stopImmediatePropagation();run(activeModule);},true);
  };
  if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",initializeLabEngine,{once:true});
  else initializeLabEngine();
})();