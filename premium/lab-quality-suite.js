(() => {
"use strict";
const API="https://geovisor-uwu.onrender.com", $=id=>document.getElementById(id);
const esc=v=>String(v??"—").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const ranges={"Landsat":[1985,2026],"Sentinel":[2015,2026],"Sentinel 1":[2014,2026]};
const routes={temporal:["/serie-temporal-zona","/premium-map-tiles"],classification:["/clc-multitemporal-zona"],transition:["/clc-multitemporal-zona"],spectral:["/resumen-indices-zona","/premium-map-tiles"],radar:["/resumen-indices-zona","/premium-map-tiles"],reports:["/indicadores-ambientales-zona","/resumen-indices-zona","/serie-temporal-zona","/descargar-pdf"],amc:["/amc/analizar"]};
function moduleKey(){return document.querySelector("[data-module].active")?.dataset.module||"temporal";}
function context(){
 const frame=$("geovisor");
 try{const w=frame?.contentWindow,b=w?.GP_LAB_BRIDGE,g=b?.getGeometry?.()||w?.ultimaConsultaGeoespacial?.geometria||null;return {frame,bridge:b,geometry:g};}
 catch(e){return {frame,bridge:null,geometry:null,error:e.message};}
}
function config(){
 const val=id=>$(id)?.value??"",sensor=val("pSensor"),ctx=context(),g=ctx.geometry;
 let coordinates=0;
 const scan=x=>{if(!Array.isArray(x))return;if(x.length>=2&&typeof x[0]==="number"&&typeof x[1]==="number"){coordinates++;return;}x.forEach(scan);};
 scan(g?.coordinates||g?.geometry?.coordinates||[]);
 const criteria=[...document.querySelectorAll("[data-amc-layer]:checked")].map(el=>({criterion:el.value,weight:Number(val("amc-w-"+el.value))}));
 return {module:moduleKey(),sensor,index:val("pIndex"),startYear:Number(val("pStart")),endYear:Number(val("pEnd")),cloudPercent:sensor==="Sentinel 1"?null:Number(val("pCloud")),method:val("pMethod"),ndsiThreshold:Number(val("pNDSIThreshold")||.60),geometryType:g?.type||g?.geometry?.type||"No disponible",coordinateCount:coordinates,hasGeometry:!!g,mapBridgeAvailable:!!ctx.bridge,mapTileFunctionAvailable:typeof ctx.bridge?.showTile==="function",amc:{objective:val("amcObjective"),mapBiomasYear:Number(val("amcYear")),scaleMeters:Number(val("amcScale")),criteria,activeWeightTotal:criteria.reduce((s,x)=>s+(Number.isFinite(x.weight)?x.weight:0),0)}};
}
function validate(){
 const c=config(),r=ranges[c.sensor]||[1985,2026],checks=[
 {label:"Área de estudio",ok:c.hasGeometry,detail:c.hasGeometry?c.geometryType+" · "+c.coordinateCount+" coordenadas":"Dibuja y consulta un área en el geovisor."},
 {label:"Sensor y periodo",ok:Number.isInteger(c.startYear)&&Number.isInteger(c.endYear)&&c.startYear<=c.endYear&&c.startYear>=r[0]&&c.endYear<=r[1],detail:"Permitido "+r.join("–")+"; seleccionado "+c.startYear+"–"+c.endYear},
 {label:"Nubosidad",ok:c.cloudPercent===null||(Number.isFinite(c.cloudPercent)&&c.cloudPercent>=0&&c.cloudPercent<=100),detail:c.cloudPercent===null?"No aplica a Sentinel-1":c.cloudPercent+" %"},
 {label:"Integración cartográfica",ok:c.mapBridgeAvailable,detail:c.mapBridgeAvailable?(c.mapTileFunctionAvailable?"Puente y función de capas disponibles":"Puente presente; showTile no detectado"):"No se detectó GP_LAB_BRIDGE"}
 ];
 if(c.index==="NDSI"&&c.module!=="amc")checks.push({label:"Umbral NDSI",ok:c.ndsiThreshold>=-1&&c.ndsiThreshold<=1,detail:"NDSI ≥ "+c.ndsiThreshold});
 if(c.module==="amc"){
  checks.push({label:"Objetivo AMC",ok:!!c.amc.objective,detail:c.amc.objective||"Selecciona un objetivo"});
  checks.push({label:"Criterios AMC",ok:c.amc.criteria.length>=2,detail:c.amc.criteria.length+" criterios activos; mínimo 2"});
  checks.push({label:"Ponderaciones AMC",ok:c.amc.criteria.length>=2&&c.amc.criteria.every(x=>Number.isFinite(x.weight)&&x.weight>=0&&x.weight<=100)&&c.amc.criteria.filter(x=>x.weight>0).length>=2,detail:"Suma de pesos: "+c.amc.activeWeightTotal.toFixed(1)+" %"});
 }
 return {config:c,checks,ok:checks.every(x=>x.ok)};
}
function render(){
 if($("labQualitySuite"))return;
 const anchor=document.querySelector(".results-panel");if(!anchor)return;
 const panel=document.createElement("section");panel.className="panel lab-quality-suite";panel.id="labQualitySuite";
 panel.innerHTML='<div class="lqs-head"><div><span class="lqs-eyebrow">CONTROL TÉCNICO</span><h2>Calidad, trazabilidad y diagnóstico</h2><p>Valida el área, el periodo, los criterios AMC y los servicios publicados. Exporta una ficha reproducible de parámetros.</p></div><span class="lqs-state" id="lqsState">Sin validar</span></div><div class="lqs-actions"><button class="btn primary" id="lqsValidate" type="button">Validar configuración</button><button class="btn" id="lqsBackend" type="button">Comprobar servicios API</button><button class="btn" id="lqsManifest" type="button">Exportar ficha técnica JSON</button></div><div class="lqs-summary" id="lqsSummary"><div class="lqs-empty">Ejecuta una validación para revisar la configuración actual.</div></div><div class="lqs-foot" id="lqsFoot">La ficha se genera localmente. No envía la geometría a un servicio adicional.</div>';
 anchor.insertAdjacentElement("afterend",panel);
 $("lqsValidate").addEventListener("click",showValidation);
 $("lqsBackend").addEventListener("click",checkBackend);
 $("lqsManifest").addEventListener("click",downloadManifest);
}
function showValidation(){
 const v=validate(),state=$("lqsState"),host=$("lqsSummary");
 state.textContent=v.ok?"Configuración válida":"Revisar configuración";state.className="lqs-state "+(v.ok?"ok":"warn");
 host.innerHTML=v.checks.map(x=>'<article class="lqs-check '+(x.ok?"pass":"fail")+'"><span class="lqs-icon">'+(x.ok?"✓":"!")+'</span><div><strong>'+esc(x.label)+'</strong><small>'+esc(x.detail)+'</small></div></article>').join("");
 return v;
}
async function checkBackend(){
 const button=$("lqsBackend"),host=$("lqsSummary");button.disabled=true;button.textContent="Consultando API…";host.innerHTML='<div class="lqs-empty">Consultando el esquema OpenAPI…</div>';
 try{
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);let response;
  try{response=await fetch(API+"/openapi.json",{cache:"no-store",signal:controller.signal});}finally{clearTimeout(timer);}
  if(!response.ok)throw new Error("HTTP "+response.status);
  const schema=await response.json(),paths=schema.paths||{},required=routes[moduleKey()]||[],rows=required.map(path=>({path,ok:Object.prototype.hasOwnProperty.call(paths,path)})),ok=rows.every(x=>x.ok);
  $("lqsState").textContent=ok?"API accesible":"Revisar rutas API";$("lqsState").className="lqs-state "+(ok?"ok":"warn");
  host.innerHTML='<div class="lqs-api-top"><strong>'+esc(schema.info?.title||"Backend GEOVISOR PERÚ")+'</strong><span>HTTP '+response.status+'</span></div><p class="lqs-api-meta">Versión '+esc(schema.info?.version||"no indicada")+' · Módulo '+esc(moduleKey())+' · '+Object.keys(paths).length+' rutas publicadas</p>'+rows.map(x=>'<article class="lqs-check '+(x.ok?"pass":"fail")+'"><span class="lqs-icon">'+(x.ok?"✓":"!")+'</span><div><strong>'+esc(x.path)+'</strong><small>'+(x.ok?"Ruta declarada en OpenAPI":"No aparece en el esquema publicado")+'</small></div></article>').join("")+'<p class="lqs-footnote">La presencia en OpenAPI no garantiza que Earth Engine complete cada análisis; solo confirma que la ruta está publicada.</p>';
 }catch(e){host.innerHTML='<article class="lqs-check fail"><span class="lqs-icon">!</span><div><strong>Backend no verificado</strong><small>'+esc(e.name==="AbortError"?"Tiempo de espera agotado":e.message)+'. Revisa conexión, CORS y estado del servicio.</small></div></article>';$("lqsState").textContent="API no verificada";$("lqsState").className="lqs-state warn";}
 finally{button.disabled=false;button.textContent="Comprobar servicios API";}
}
function downloadManifest(){
 const v=showValidation(),doc={product:"GEOVISOR PERÚ · Laboratorio Premium",schemaVersion:"1.0",createdAt:new Date().toISOString(),configuration:v.config,validation:v.checks,scientificNotes:["Conservar los datos ausentes como NoData; no interpretarlos como cero.","Los indicadores proxy requieren interpretación según fuente, resolución y periodo.","La clasificación NDSI es una regla espectral y requiere validación contextual.","La disponibilidad de escenas depende del sensor, nubosidad y geometría."]};
 const blob=new Blob([JSON.stringify(doc,null,2)],{type:"application/json;charset=utf-8"}),url=URL.createObjectURL(blob),a=document.createElement("a");
 a.href=url;a.download="GEOVISOR_PERU_FICHA_TECNICA_"+v.config.module+"_"+doc.createdAt.slice(0,10)+".json";document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
 $("lqsFoot").textContent="Ficha técnica JSON generada localmente con parámetros, validaciones y notas metodológicas.";
}
function init(){
 render();
 ["pSensor","pStart","pEnd","pIndex","pCloud","pMethod","pNDSIThreshold","amcObjective","amcYear","amcScale"].forEach(id=>$(id)?.addEventListener("change",()=>{if($("lqsState")?.textContent!=="Sin validar")showValidation();}));
 document.querySelectorAll("[data-amc-layer],.amc-weight").forEach(el=>{el.addEventListener("change",()=>{if($("lqsState")?.textContent!=="Sin validar")showValidation();});el.addEventListener("input",()=>{if($("lqsState")?.textContent!=="Sin validar")showValidation();});});
 window.addEventListener("gp:primary-params-changed",()=>{if($("lqsState")?.textContent!=="Sin validar")showValidation();});
 $("geovisor")?.addEventListener("load",()=>{if($("lqsState")?.textContent!=="Sin validar")showValidation();});
 const results=$("premiumResults");
 if(results&&typeof MutationObserver!=="undefined")new MutationObserver(()=>{const foot=$("lqsFoot");if(foot&&results.textContent.trim()&&!results.querySelector(".result-empty"))foot.textContent="Última salida actualizada: "+new Date().toLocaleString("es-PE")+". Conserva la ficha técnica para reproducir los parámetros.";}).observe(results,{childList:true,subtree:true});
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();