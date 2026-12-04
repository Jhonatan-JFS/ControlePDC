
(() => {
"use strict";
const $=id=>document.getElementById(id);
const esc=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const nav=$("centralNav");
const defaults={pdc:false,telegram:true,monitor:true,printing:true,admin:true,network:true};
const modules=[["telegram","Solicitações / Telegram"],["monitor","Monitoramento Telegram"],["printing","Impressões"],["admin","ERP Administrativo"],["network","Monitoramento de rede"],["pdc","Controle PDC"]];
let values={...defaults},account=null,current="overview",settingsLoaded=false;
const supervision=document.querySelector(".supervision-archive"),history=document.querySelector(".req-history-section");
const savedPositions=[supervision,history].map(el=>{if(!el)return null;const marker=document.createComment("central-original-position");el.before(marker);return {el,marker};});
const button=key=>nav.querySelector('[data-page="'+key+'"]');
function go(key){button(key)?.click();}
const scrim=$("centralScrim"),hover=window.matchMedia("(hover:hover) and (pointer:fine)");
function expand(on){nav.classList.toggle("open",on);$("centralMenuToggle").setAttribute("aria-expanded",String(on));$("centralMenuToggle").setAttribute("aria-label",on?"Recolher menu":"Expandir menu");scrim.hidden=!on||hover.matches;}
scrim.addEventListener("click",()=>{expand(false);$("centralMenuToggle").focus();});
$("centralMenuToggle").addEventListener("click",()=>expand(!nav.classList.contains("open")));
document.addEventListener("click",e=>{if(!nav.contains(e.target))expand(false);});
document.addEventListener("keydown",e=>{if(e.key==="Escape"){expand(false);if(nav.contains(document.activeElement))$("centralMenuToggle").focus();}});
nav.addEventListener("focusin",e=>{if(e.target!==$("centralMenuToggle")&&e.target.matches(":focus-visible"))expand(true);});
nav.addEventListener("focusout",e=>{if(e.relatedTarget&&!nav.contains(e.relatedTarget))expand(false);});
function update(){
  for(const [key] of modules){const el=key==="admin"?nav.querySelector('[data-module="admin"]'):button(key);if(el)el.hidden=!values[key];}
  button("supervision").hidden=values.pdc||!values.telegram;
  for(const item of savedPositions){if(!item)continue;if(values.pdc)item.marker.after(item.el);else $("centralSupervision").append(item.el);}
  $("centralQuickLinks").innerHTML=modules.filter(([key])=>values[key]).map(([key,name])=>{const icon=(key==="admin"?nav.querySelector('[data-module="admin"]'):button(key))?.querySelector("svg")?.outerHTML||"";return key==="admin"?'<a href="./administrativo/">'+icon+'<span>'+esc(name)+'</span></a>':'<button type="button" data-central-go="'+key+'">'+icon+'<span>'+esc(name)+'</span></button>';}).join("");
  $("centralModuleSettings").innerHTML=modules.map(([key,name])=>'<label class="central-setting-row"><input type="checkbox" data-central-module="'+key+'"'+(values[key]?' checked':'')+(!settingsLoaded?' disabled':'')+'> '+esc(name)+'</label>').join("");
  if((Object.hasOwn(values,current)&&!values[current])||(current==="supervision"&&(values.pdc||!values.telegram)))go("overview");
}
document.addEventListener("click",e=>{const el=e.target.closest("[data-central-go]");if(el)go(el.dataset.centralGo);});
$("centralModuleSettings").addEventListener("change",e=>{const key=e.target.dataset.centralModule;if(!Object.hasOwn(values,key)||!settingsLoaded)return;values={...values,[key]:e.target.checked};update();window.CentralWorkspace.settingsStatus("Salvando preferências…");window.dispatchEvent(new CustomEvent("central-settings-change",{detail:{...values}}));});
window.CentralWorkspace={pageChanged(next){current=next;expand(false);if(next==="monitor")renderReport();},setAccount(uid){account=uid;settingsLoaded=false;values={...defaults};update();reportResult=null;renderReport();},applySettings(remote){if(!account)return;values={...defaults};for(const key of Object.keys(defaults))if(typeof remote[key]==="boolean")values[key]=remote[key];settingsLoaded=true;update();this.settingsStatus("Preferências sincronizadas.");},settingsStatus(msg,error=false){$("centralSettingsStatus").textContent=msg;$("centralSettingsStatus").classList.toggle("error",error);}};
const kinds={preco:"Alterações de preços",produto:"Produtos novos",validade_abaixou:"Validades — Colocação",validade_retornou:"Validades — Retirada"};
const today=()=>{const d=new Date(),pad=n=>String(n).padStart(2,"0");return d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());};
let category="preco",type="all",from=today(),fromTime="00:00",reportResult=null,busy=false,configOpen=false,notice="",error=false;
function reportStart(date,time,now=Date.now()){
 const value=date+"T"+time+":00";
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))throw new Error("Informe a data e o horário inicial.");
 const parsed=new Date(value);
 if(!Number.isFinite(parsed.getTime())||parsed.getFullYear()!==Number(date.slice(0,4))||parsed.getMonth()+1!==Number(date.slice(5,7))||parsed.getDate()!==Number(date.slice(8,10)))throw new Error("Data inicial inválida.");
 if(parsed.getTime()>now)throw new Error("A data e o horário inicial não podem estar no futuro.");
 return value;
}
function types(){return category==="preco"?[["all","Todos"],["up","Aumentou"],["down","Abaixou"]]:category==="validade"?[["all","Todas"],["validade_abaixou","Colocação — Abaixou"],["validade_retornou","Retirada — Retornou"]]:[["all","Todos"]];}
function requestedKinds(){return category==="validade"?(type==="all"?["validade_abaixou","validade_retornou"]:[type]):[category];}
function sourceInfo(){
 const api=window.TelegramConnector,src=api?.reportSources?.()||[],saved=api?.exportMonitorConfig?.().reportSources||{},map={};
 for(const kind of Object.keys(kinds)){
   if(Array.isArray(saved[kind]))map[kind]=saved[kind].filter(key=>src.some(s=>s.key===key));
   else if(kind.startsWith("validade_"))map[kind]=src.filter(s=>s.validity===kind).map(s=>s.key);
   else {const regular=src.filter(s=>!s.validity&&!window.TelegramValidity?.isGroup(s.group.name));map[kind]=regular.length===1?[regular[0].key]:[];}
 }
 return {src,map};
}
function renderReport(){
 const mount=$("centralReportMount");if(!mount)return;
 const {src,map}=sourceInfo(),chosen=requestedKinds(),keys=[...new Set(chosen.flatMap(k=>map[k]))],ready=chosen.every(k=>map[k].length);
 mount.innerHTML='<section class="central-report"><h3>Gerar relatório atualizado</h3><p>Escolha a categoria, a data e o horário inicial. A consulta ao Telegram é automática, até o momento atual.</p><div class="central-report-fields"><label>Categoria<select id="centralReportCategory"><option value="preco">Alterações de preços</option><option value="produto">Produtos novos</option><option value="validade">Validades</option></select></label><label>Tipo<select id="centralReportType">'+types().map(([v,n])=>'<option value="'+v+'">'+esc(n)+'</option>').join("")+'</select></label><label>Data inicial<input id="centralReportFrom" type="date" max="'+today()+'" value="'+esc(from)+'" required></label><label>Horário inicial<input id="centralReportTime" type="time" step="60" value="'+esc(fromTime)+'" required></label></div><p class="central-time-note">Horário local do dispositivo. Use 00:00 para consultar o dia inteiro.</p>'+
 '<p>'+(ready?"Origens: "+keys.map(k=>esc(src.find(s=>s.key===k)?.name)).join(" · "):"Configure as origens desta categoria uma única vez.")+'</p>'+
 '<div class="central-report-actions"><button class="btn btn-primary" id="centralGenerate"'+(busy||!ready?' disabled':'')+'>Gerar relatório</button><button class="btn btn-soft" id="centralCopy"'+(!reportResult||busy?' disabled':'')+'>Copiar relatório</button><button class="btn btn-soft" id="centralDownload"'+(!reportResult||busy?' disabled':'')+'>Baixar TXT</button></div>'+
 '<p id="centralReportStatus" role="status" class="'+(error?'error':'')+'">'+esc(notice)+'</p>'+(reportResult?'<pre>'+esc(reportResult.text)+'</pre>':'')+
 '<details id="centralReportConfig"'+(configOpen?' open':'')+'><summary>Configurar origens dos relatórios</summary><p>Use os grupos e tópicos já cadastrados no monitoramento. Cada categoria possui seus próprios vínculos.</p>'+
 (src.length?Object.entries(kinds).map(([kind,label])=>'<fieldset><legend>'+esc(label)+'</legend>'+src.filter(s=>kind.startsWith("validade_")?s.validity===kind:!s.validity&&!window.TelegramValidity?.isGroup(s.group.name)).map(s=>'<label><input type="checkbox" data-report-kind="'+kind+'" value="'+esc(s.key)+'"'+(map[kind].includes(s.key)?' checked':'')+(busy?' disabled':'')+'> '+esc(s.name)+'</label>').join("")+'</fieldset>').join("")+'<button class="btn btn-soft" id="centralSaveSources"'+(busy?' disabled':'')+'>Salvar vínculos</button>':'<p>Nenhum grupo ou tópico cadastrado. Abra a seção avançada e selecione as origens uma vez.</p>')+'</details></section>';
 $("centralReportCategory").value=category;$("centralReportType").value=type;
 for(const id of ["centralReportCategory","centralReportType","centralReportFrom","centralReportTime"])$(id).disabled=busy;
 $("centralReportConfig").addEventListener("toggle",e=>{configOpen=e.target.open;});
}
function status(text,isError=false){notice=text;error=isError;const el=$("centralReportStatus");if(el){el.textContent=text;el.classList.toggle("error",error);}}
$("centralReportMount").addEventListener("change",e=>{
 if(e.target.id==="centralReportCategory"){category=e.target.value;type="all";}
 else if(e.target.id==="centralReportType")type=e.target.value;
 else if(e.target.id==="centralReportFrom"||e.target.id==="centralReportTime"){from=$("centralReportFrom").value;fromTime=$("centralReportTime").value;reportResult=null;notice="";error=false;status("");$("centralCopy").disabled=true;$("centralDownload").disabled=true;$("centralReportMount").querySelector(".central-report pre")?.remove();return;}
 else return;
 reportResult=null;notice="";error=false;renderReport();
});
$("centralReportMount").addEventListener("click",async e=>{
 const id=e.target.closest("button")?.id;
 if(id==="centralSaveSources"){
  const mapping={};for(const kind of Object.keys(kinds))mapping[kind]=[...$("centralReportMount").querySelectorAll('[data-report-kind="'+kind+'"]:checked')].map(x=>x.value);
  try{window.TelegramConnector.setReportSources(mapping);reportResult=null;status("Vínculos salvos. A sincronização com a conta Google segue o estado da conexão.");renderReport();}catch(err){status(err.message,true);}return;
 }
 if(id==="centralCopy"&&reportResult){try{await navigator.clipboard.writeText(reportResult.text);status("Relatório copiado.");}catch(err){status("Não foi possível copiar. Selecione o texto ou baixe o TXT.",true);}return;}
 if(id==="centralDownload"&&reportResult){const link=document.createElement("a"),url=URL.createObjectURL(new Blob([reportResult.text],{type:"text/plain;charset=utf-8"}));link.href=url;link.download="RELATORIO_"+category+"_"+from+"_"+fromTime.replace(":","h")+".txt";link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);return;}
 if(id!=="centralGenerate"||busy)return;
 const {map}=sourceInfo(),chosen=requestedKinds(),keys=[...new Set(chosen.flatMap(k=>map[k]))],uid=account;
 if(!chosen.every(k=>map[k].length))return status("Configure as origens da categoria.",true);
 from=$("centralReportFrom").value;fromTime=$("centralReportTime").value;
 let start;try{start=reportStart(from,fromTime);}catch(err){return status(err.message,true);}
 busy=true;reportResult=null;notice="Iniciando consulta ao Telegram…";error=false;renderReport();
 try{
   const data=await window.TelegramConnector.fetchReportPeriod(keys,start,msg=>status(msg));
   if(uid!==account)throw new Error("A conta Google mudou durante a consulta.");
   const sections=[];let count=0;
   for(const kind of chosen)for(const source of data.sources.filter(s=>map[kind].includes(s.key))){
     const result=window.TelegramReports.generate(data.records,{group:source.group,topicId:source.topicId,from:start,kind,direction:"recebidas",movementFilter:category==="preco"&&type!=="all"?type:""});
     if(result.summary.uniqueCIs){sections.push(source.name+" — "+kinds[kind]+"\n\n"+result.text.trim());count+=result.summary.uniqueCIs;}
   }
   reportResult={text:sections.length?sections.join("\n\n----------------\n\n")+"\n":"Nenhum produto identificado no período.\n"};
   status("Consulta concluída. Desde "+from.split("-").reverse().join("/")+" às "+fromTime+" — "+count+" registro(s) de produto nas origens selecionadas.");
 }catch(err){reportResult=null;status("Relatório não concluído: "+String(err.message||err),true);}
 finally{busy=false;renderReport();}
});
window.addEventListener("pdc-telegram-config-changed",e=>{if(e.detail?.section==="monitor"&&!busy){reportResult=null;renderReport();}});
window.addEventListener("central-monitor-config-applied",()=>{if(!busy){reportResult=null;renderReport();}});
window.addEventListener("tg-connection-changed",()=>{if(!busy){reportResult=null;renderReport();}});
window.addEventListener("tg-groups-updated",()=>{if(!busy)renderReport();});
update();go("overview");renderReport();
})();
