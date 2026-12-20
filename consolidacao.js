
(() => {
"use strict";
const $=id=>document.getElementById(id);
const esc=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const nav=$("centralNav");
const defaults={pdc:false,telegram:true,monitor:true,printing:true,designer:true,stock:true,admin:true,network:true};
const modules=[["telegram","Solicitações / Telegram"],["monitor","Monitoramento Telegram"],["printing","Impressões"],["designer","Estúdio Criativo"],["stock","Baixas de estoque"],["admin","ERP Administrativo"],["network","Monitoramento de rede"],["pdc","Controle PDC"]];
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
window.CentralWorkspace={pageChanged(next){current=next;if(next==="designer")window.PDCDesigner?.refresh();expand(false);if(next==="monitor")renderReport();},setAccount(uid){window.PDCDesigner?.setAccount(uid);pdcAccount(uid);account=uid;settingsLoaded=false;values={...defaults};update();reportResult=null;renderReport();},applySettings(remote){if(!account)return;values={...defaults};for(const key of Object.keys(defaults))if(typeof remote[key]==="boolean")values[key]=remote[key];settingsLoaded=true;update();this.settingsStatus("Preferências sincronizadas.");},settingsStatus(msg,error=false){$("centralSettingsStatus").textContent=msg;$("centralSettingsStatus").classList.toggle("error",error);}};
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

/* PDC Operacional — ponte local, somente importação de relatórios. */
const pdcLocalBase="http://127.0.0.1:47639/v1";
let pdcToken="",pdcOwner=null,pdcState=null,pdcNotice="",pdcError=false,pdcWorking=false,pdcEpoch=0;
const pdcStorage="pdc-operacional-local-v1";
function pdcSave(){try{if(pdcToken&&pdcOwner)sessionStorage.setItem(pdcStorage,JSON.stringify({uid:pdcOwner,token:pdcToken}));else sessionStorage.removeItem(pdcStorage);}catch{}}
function pdcAccount(uid){
 if(uid===pdcOwner)return;
 const previous=pdcToken;const previousOwner=pdcOwner;pdcEpoch++;pdcOwner=uid;pdcToken="";pdcState=null;pdcWorking=false;pdcNotice="";pdcError=false;
 if(previous&&previousOwner){pdcSave();pdcRequest("/disconnect",{},previous).catch(()=>{});}
 else if(uid){try{const v=JSON.parse(sessionStorage.getItem(pdcStorage)||"null");if(v?.uid===uid&&/^[a-f0-9]{64}$/.test(v.token))pdcToken=v.token;else pdcSave();}catch{}}
 if(!uid)pdcSave();
}
async function pdcRequest(path,body,token=pdcToken){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),7000);
 try{
  const headers={};if(token)headers.Authorization="Bearer "+token;if(body!==undefined)headers["Content-Type"]="application/json";
  const res=await fetch(pdcLocalBase+path,{method:body===undefined?"GET":"POST",headers,body:body===undefined?undefined:JSON.stringify(body),cache:"no-store",credentials:"omit",redirect:"error",signal:controller.signal,targetAddressSpace:"loopback"});
  const v=await res.json();if(!res.ok){const e=new Error(v.error||"Falha na conexão.");e.status=res.status;throw e;}return v;
 }finally{clearTimeout(timer);}
}
function pdcMarkup(){
 return '<div class="central-report-actions" style="margin-top:12px;align-items:center"><strong>PDC Operacional:</strong> <span id="pdcLocalState" role="status"></span> <label id="pdcLocalCodeLabel">Código <input id="pdcLocalCode" inputmode="numeric" maxlength="6" pattern="[0-9]{6}" autocomplete="off" size="6" placeholder="000000"></label><button type="button" id="pdcLocalPair" class="btn btn-soft">Conectar programa</button><button type="button" id="pdcLocalSend" class="btn btn-primary" disabled>Enviar ao programa</button><button type="button" id="pdcLocalDisconnect" class="btn btn-ghost" hidden>Desconectar</button></div><p id="pdcLocalMessage" role="status"></p><p id="pdcLocalProgress"></p><p class="central-time-note">No mesmo computador, abra o PDC Operacional 0.9.3, clique em Conectar site e informe o código aqui. O envio apenas carrega a fila; a impressão é iniciada no aplicativo.</p>';
}
function pdcDraw(){
 const st=$("pdcLocalState");if(!st)return;
 st.textContent=pdcToken?(pdcState?"Conectado":"Reconectando / indisponível"):"Desconectado";
 $("pdcLocalCodeLabel").hidden=!!pdcToken;$("pdcLocalPair").hidden=!!pdcToken;$("pdcLocalDisconnect").hidden=!pdcToken;
 $("pdcLocalPair").disabled=!pdcOwner||pdcWorking;$("pdcLocalDisconnect").disabled=pdcWorking;
 $("pdcLocalSend").disabled=!pdcOwner||!pdcToken||!pdcState?.canReceive||!reportResult||busy||pdcWorking;
 $("pdcLocalMessage").textContent=pdcNotice;$("pdcLocalMessage").classList.toggle("error",pdcError);
 $("pdcLocalProgress").textContent=pdcState?"Fila: "+pdcState.total+" | Consultados: "+pdcState.consulted+" | Enviados: "+pdcState.sent+" | Incertos: "+pdcState.uncertain+" — "+pdcState.message:"";
}
function pdcMessage(e){pdcNotice=e?.status?e.message:"Não foi possível acessar o programa. Abra o aplicativo e permita o acesso a aplicativos neste dispositivo/rede local no navegador. Confira a fila antes de reenviar.";pdcError=true;}
async function pdcPoll(){
 if(!pdcToken||!pdcOwner||pdcWorking)return;
 const epoch=pdcEpoch,token=pdcToken;
 try{const st=await pdcRequest("/status",undefined,token);if(epoch!==pdcEpoch||token!==pdcToken)return;pdcState=st;if(pdcError&&!pdcNotice.startsWith("Programa ocupado")){pdcNotice="";pdcError=false;}}
 catch(e){if(epoch!==pdcEpoch||token!==pdcToken)return;pdcState=null;if(e.status===401){pdcToken="";pdcSave();pdcEpoch++;}pdcMessage(e);}
 pdcDraw();
}
async function pdcAction(id){
 if(!pdcOwner||pdcWorking)return;
 const epoch=pdcEpoch;
 pdcWorking=true;pdcDraw();
 try{
  if(id==="pdcLocalPair"){
   const code=$("pdcLocalCode").value.trim();if(!/^\d{6}$/.test(code))throw Object.assign(new Error("Informe o código de seis dígitos do programa."),{status:400});
   const res=await pdcRequest("/pair",{code},"");if(epoch!==pdcEpoch)return;
   if(!/^[a-f0-9]{64}$/.test(res.token))throw new Error("Resposta inválida.");
   pdcToken=res.token;pdcSave();pdcNotice="Pareamento concluído.";pdcError=false;
  }else if(id==="pdcLocalSend"){
   if(!pdcState?.canReceive||!reportResult||busy)return;
   const text=reportResult.text;const res=await pdcRequest("/report",{text});if(epoch!==pdcEpoch)return;
   pdcNotice=res.received+" CI(s) recebidos. Confira a fila no programa e inicie a impressão quando desejar.";pdcError=false;pdcState=null;
  }else if(id==="pdcLocalDisconnect"){
   try{await pdcRequest("/disconnect",{});}finally{if(epoch===pdcEpoch){pdcToken="";pdcState=null;pdcSave();}}
   if(epoch!==pdcEpoch)return;pdcNotice="Conexão encerrada.";pdcError=false;
  }
 }catch(e){if(epoch===pdcEpoch){if(e.status===401&&id!=="pdcLocalPair"){pdcToken="";pdcState=null;pdcSave();}pdcMessage(e);}}
 finally{if(epoch===pdcEpoch){pdcWorking=false;pdcDraw();pdcPoll();}}
}
setInterval(pdcPoll,4000);

function renderReport(){
 const mount=$("centralReportMount");if(!mount)return;
 const {src,map}=sourceInfo(),chosen=requestedKinds(),keys=[...new Set(chosen.flatMap(k=>map[k]))],ready=chosen.every(k=>map[k].length);
 mount.innerHTML='<section class="central-report"><h3>Gerar relatório atualizado</h3><p>Escolha a categoria, a data e o horário inicial. A consulta ao Telegram é automática, até o momento atual.</p><div class="central-report-fields"><label>Categoria<select id="centralReportCategory"><option value="preco">Alterações de preços</option><option value="produto">Produtos novos</option><option value="validade">Validades</option></select></label><label>Tipo<select id="centralReportType">'+types().map(([v,n])=>'<option value="'+v+'">'+esc(n)+'</option>').join("")+'</select></label><label>Data inicial<input id="centralReportFrom" type="date" max="'+today()+'" value="'+esc(from)+'" required></label><label>Horário inicial<input id="centralReportTime" type="time" step="60" value="'+esc(fromTime)+'" required></label></div><p class="central-time-note">Horário local do dispositivo. Use 00:00 para consultar o dia inteiro.</p>'+
 '<p>'+(ready?"Origens: "+keys.map(k=>esc(src.find(s=>s.key===k)?.name)).join(" · "):"Configure as origens desta categoria uma única vez.")+'</p>'+
 '<div class="central-report-actions"><button class="btn btn-primary" id="centralGenerate"'+(busy||!ready?' disabled':'')+'>Gerar relatório</button><button class="btn btn-soft" id="centralCopy"'+(!reportResult||busy?' disabled':'')+'>Copiar relatório</button><button class="btn btn-soft" id="centralDownload"'+(!reportResult||busy?' disabled':'')+'>Baixar TXT</button></div>'+
 pdcMarkup()+'<p id="centralReportStatus" role="status" class="'+(error?'error':'')+'">'+esc(notice)+'</p>'+(reportResult?'<pre>'+esc(reportResult.text)+'</pre>':'')+
 '<details id="centralReportConfig"'+(configOpen?' open':'')+'><summary>Configurar origens dos relatórios</summary><p>Use os grupos e tópicos já cadastrados no monitoramento. Cada categoria possui seus próprios vínculos.</p>'+
 (src.length?Object.entries(kinds).map(([kind,label])=>'<fieldset><legend>'+esc(label)+'</legend>'+src.filter(s=>kind.startsWith("validade_")?s.validity===kind:!s.validity&&!window.TelegramValidity?.isGroup(s.group.name)).map(s=>'<label><input type="checkbox" data-report-kind="'+kind+'" value="'+esc(s.key)+'"'+(map[kind].includes(s.key)?' checked':'')+(busy?' disabled':'')+'> '+esc(s.name)+'</label>').join("")+'</fieldset>').join("")+'<button class="btn btn-soft" id="centralSaveSources"'+(busy?' disabled':'')+'>Salvar vínculos</button>':'<p>Nenhum grupo ou tópico cadastrado. Abra a seção avançada e selecione as origens uma vez.</p>')+'</details></section>';
 $("centralReportCategory").value=category;$("centralReportType").value=type;
 for(const id of ["centralReportCategory","centralReportType","centralReportFrom","centralReportTime"])$(id).disabled=busy;
 $("centralReportConfig").addEventListener("toggle",e=>{configOpen=e.target.open;});pdcDraw();
}
function status(text,isError=false){notice=text;error=isError;const el=$("centralReportStatus");if(el){el.textContent=text;el.classList.toggle("error",error);}}
$("centralReportMount").addEventListener("change",e=>{
 if(e.target.id==="centralReportCategory"){category=e.target.value;type="all";}
 else if(e.target.id==="centralReportType")type=e.target.value;
 else if(e.target.id==="centralReportFrom"||e.target.id==="centralReportTime"){from=$("centralReportFrom").value;fromTime=$("centralReportTime").value;reportResult=null;notice="";error=false;status("");$("centralCopy").disabled=true;$("centralDownload").disabled=true;pdcDraw();$("centralReportMount").querySelector(".central-report pre")?.remove();return;}
 else return;
 reportResult=null;notice="";error=false;renderReport();
});
$("centralReportMount").addEventListener("click",async e=>{
 const id=e.target.closest("button")?.id;
 if(["pdcLocalPair","pdcLocalSend","pdcLocalDisconnect"].includes(id)){await pdcAction(id);return;}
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


