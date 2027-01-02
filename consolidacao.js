
(() => {
"use strict";
const $=id=>document.getElementById(id);
const esc=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const nav=$("centralNav");
const defaults={pdc:false,telegram:true,supervision:true,monitor:true,printing:true,stock:true,admin:true,human:true,network:true};
const modules=[["telegram","Solicitações / Telegram"],["supervision","Supervisão / histórico"],["monitor","Monitoramento Telegram"],["printing","Impressões"],["stock","Baixas de estoque"],["admin","ERP Administrativo"],["human","JFS Human"],["network","Monitoramento de rede"],["pdc","Controle PDC"]];
const names=new Map(modules),defaultOrder=modules.map(([key])=>key);
function normalizeOrder(raw){
  const valid=Array.isArray(raw)?raw.filter(key=>names.has(key)):[];
  return [...new Set([...valid,...defaultOrder])];
}
function normalizeSettings(remote,rawOrder){
  const modules={...defaults};
  for(const key of defaultOrder)if(typeof remote?.[key]==="boolean")modules[key]=remote[key];
  return {modules,order:normalizeOrder(rawOrder)};
}
let values={...defaults},order=[...defaultOrder],account=null,current="overview",settingsLoaded=false,saving=false;
let remoteSettings=normalizeSettings(),drag=null;
const settingsList=$("centralModuleSettings"),navList=nav.querySelector(".central-nav-scroll");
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
const moduleElement=key=>button(key)||nav.querySelector('[data-module="'+key+'"]');
const isVisible=key=>!!values[key]&&(key!=="supervision"||(!values.pdc&&values.telegram));
const sameOrder=(a,b)=>a.length===b.length&&a.every((key,i)=>key===b[i]);
const sameSettings=next=>sameOrder(order,next.order)&&defaultOrder.every(key=>values[key]===next.modules[key]);
function renderSettings(){
  const disabled=!settingsLoaded||saving;
  settingsList.innerHTML=order.map(key=>{
    const name=names.get(key),note=key==="supervision"&&values[key]&&!isVisible(key)
      ?(values.pdc?"Disponível dentro do Controle PDC.":"Ative Solicitações para exibir este atalho."):"";
    return '<div class="central-setting-row" data-module-row="'+key+'"><button type="button" class="central-reorder-handle" data-reorder="'+key+'" aria-label="'+esc("Reordenar "+name)+'" title="Arraste ou use as setas do teclado"'+(disabled?' disabled':'')+'><svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><circle cx="9" cy="5" r="1.5"/><circle cx="15" cy="5" r="1.5"/><circle cx="9" cy="12" r="1.5"/><circle cx="15" cy="12" r="1.5"/><circle cx="9" cy="19" r="1.5"/><circle cx="15" cy="19" r="1.5"/></svg></button><label><input type="checkbox" data-central-module="'+key+'"'+(values[key]?' checked':'')+(disabled?' disabled':'')+'><span>'+esc(name)+(note?'<small>'+esc(note)+'</small>':'')+'</span></label></div>';
  }).join("");
}
function update(){
  for(const key of order){
    const el=moduleElement(key);
    if(el){el.hidden=!isVisible(key);navList.append(el);}
  }
  for(const item of savedPositions){if(!item)continue;if(values.pdc)item.marker.after(item.el);else $("centralSupervision").append(item.el);}
  $("centralQuickLinks").innerHTML=order.filter(isVisible).map(key=>{
    const el=moduleElement(key),icon=el?.querySelector("svg")?.outerHTML||"",name=esc(names.get(key));
    return el?.tagName==="A"?'<a href="'+esc(el.getAttribute("href"))+'">'+icon+'<span>'+name+'</span></a>':'<button type="button" data-central-go="'+key+'">'+icon+'<span>'+name+'</span></button>';
  }).join("");
  renderSettings();
  if(names.has(current)&&!isVisible(current))go("overview");
}
let restoreFocus=null;
function persist(change,focus){
  if(!settingsLoaded||saving)return;
  restoreFocus=focus;saving=true;update();
  window.CentralWorkspace.settingsStatus("Salvando preferências…");
  window.dispatchEvent(new CustomEvent("central-settings-change",{detail:change}));
}
function restoreSettingFocus(){
  if(restoreFocus&&current==="settings"&&(document.activeElement===document.body||settingsList.contains(document.activeElement)))
    settingsList.querySelector(restoreFocus)?.focus({preventScroll:true});
  restoreFocus=null;
}
document.addEventListener("click",e=>{const el=e.target.closest("[data-central-go]");if(el)go(el.dataset.centralGo);});
settingsList.addEventListener("change",e=>{
  const key=e.target.dataset.centralModule;
  if(!names.has(key)||!settingsLoaded||saving)return;
  cancelDrag();values={...values,[key]:e.target.checked};
  persist({modules:{[key]:values[key]}},'[data-central-module="'+key+'"]');
});
function moveWithKeyboard(key,command){
  const from=order.indexOf(key),to=command==="Home"?0:command==="End"?order.length-1:from+(command==="ArrowUp"?-1:1);
  if(to<0||to>=order.length||from===to)return;
  const next=[...order];next.splice(to,0,next.splice(from,1)[0]);order=next;
  persist({moduleOrder:[...order]},'[data-reorder="'+key+'"]');
}
settingsList.addEventListener("keydown",e=>{
  const handle=e.target.closest("[data-reorder]");
  if(!handle||!settingsLoaded||saving||!["ArrowUp","ArrowDown","Home","End"].includes(e.key))return;
  e.preventDefault();moveWithKeyboard(handle.dataset.reorder,e.key);
});
function moveDraggedRow(y){
  if(!drag)return;
  const rows=[...settingsList.querySelectorAll("[data-module-row]")],row=drag.row;
  const target=rows.find(el=>el!==row&&y<el.getBoundingClientRect().top+el.getBoundingClientRect().height/2)||null;
  if(row.nextElementSibling!==target)settingsList.insertBefore(row,target);
}
function scrollWhileDragging(){
  if(!drag)return;
  if(drag.moved){
    const y=drag.y,edge=56,delta=y<edge?-Math.ceil((edge-y)/5):y>window.innerHeight-edge?Math.ceil((y-window.innerHeight+edge)/5):0;
    if(delta){window.scrollBy(0,Math.max(-22,Math.min(22,delta)));moveDraggedRow(y);}
  }
  drag.frame=requestAnimationFrame(scrollWhileDragging);
}
function cancelDrag(){
  if(!drag)return;
  const {id,frame,row}=drag;drag=null;
  cancelAnimationFrame(frame);row.classList.remove("is-dragging");
  settingsList.classList.remove("is-reordering");
  if(settingsList.hasPointerCapture(id))settingsList.releasePointerCapture(id);
  renderSettings();
}
settingsList.addEventListener("pointerdown",e=>{
  const handle=e.target.closest("[data-reorder]");
  if(!handle||handle.disabled||drag||e.button!==0||!e.isPrimary)return;
  e.preventDefault();
  handle.focus({preventScroll:true});
  const row=handle.closest("[data-module-row]");
  drag={id:e.pointerId,row,key:handle.dataset.reorder,startY:e.clientY,y:e.clientY,moved:false,frame:0};
  row.classList.add("is-dragging");settingsList.classList.add("is-reordering");
  settingsList.setPointerCapture(e.pointerId);drag.frame=requestAnimationFrame(scrollWhileDragging);
});
settingsList.addEventListener("pointermove",e=>{
  if(!drag||e.pointerId!==drag.id)return;
  drag.y=e.clientY;
  if(Math.abs(drag.y-drag.startY)>3)drag.moved=true;
  if(drag.moved)moveDraggedRow(drag.y);
});
settingsList.addEventListener("pointerup",e=>{
  if(!drag||e.pointerId!==drag.id)return;
  if(drag.moved)moveDraggedRow(e.clientY);
  const next=[...settingsList.querySelectorAll("[data-module-row]")].map(row=>row.dataset.moduleRow),key=drag.key;
  cancelDrag();
  if(!sameOrder(order,next)){
    order=next;persist({moduleOrder:[...order]},'[data-reorder="'+key+'"]');
  }else settingsList.querySelector('[data-reorder="'+key+'"]')?.focus({preventScroll:true});
});
for(const event of ["pointercancel","lostpointercapture"])settingsList.addEventListener(event,e=>{if(drag?.id===e.pointerId)cancelDrag();});
window.addEventListener("blur",cancelDrag);
document.addEventListener("keydown",e=>{if(e.key==="Escape")cancelDrag();});
window.CentralWorkspace={
  pageChanged(next){current=next;expand(false);if(next!=="settings")cancelDrag();if(next==="monitor")renderReport();},
  setAccount(uid){
    pdcAccount(uid);cancelDrag();account=uid;settingsLoaded=false;saving=false;restoreFocus=null;
    remoteSettings=normalizeSettings();values={...remoteSettings.modules};order=[...remoteSettings.order];
    update();reportResult=null;renderReport();this.settingsStatus(uid?"Carregando preferências…":"Entre com Google para personalizar os módulos.");
  },
  applySettings(remote,rawOrder){
    if(!account)return;
    remoteSettings=normalizeSettings(remote,rawOrder);
    if(saving)return;
    const changed=!settingsLoaded||!sameSettings(remoteSettings);
    settingsLoaded=true;
    if(changed){cancelDrag();values={...remoteSettings.modules};order=[...remoteSettings.order];update();}
    this.settingsStatus("Preferências sincronizadas.");
  },
  finishSettingsSave(remote,rawOrder,err){
    if(!account||!saving)return;
    if(!err)remoteSettings=normalizeSettings(remote,rawOrder);
    saving=false;values={...remoteSettings.modules};order=[...remoteSettings.order];update();restoreSettingFocus();
    this.settingsStatus(err?"Não foi possível salvar: "+err:"Preferências sincronizadas.",!!err);
  },
  settingsStatus(msg,error=false){$("centralSettingsStatus").textContent=msg;$("centralSettingsStatus").classList.toggle("error",error);}
};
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
let pdcToken="",pdcOwner=null,pdcState=null,pdcNotice="",pdcError=false,pdcWorking=false,pdcEpoch=0,pdcPolling=false;
// Token somente em memória. Revoga a sessão antiga armazenada pela versão anterior.
const pdcStorage="pdc-operacional-local-v1";
function pdcSave(){try{sessionStorage.removeItem(pdcStorage);}catch{}}
try{const legacy=JSON.parse(sessionStorage.getItem(pdcStorage)||"null");pdcSave();if(/^[a-f0-9]{64}$/.test(legacy?.token||""))pdcRequest("/disconnect",{},legacy.token).catch(()=>{});}catch{pdcSave();}
function pdcAccount(uid){
 if(uid===pdcOwner)return;
 const previous=pdcToken;pdcEpoch++;pdcOwner=uid;pdcToken="";pdcState=null;pdcWorking=false;pdcPolling=false;pdcNotice="";pdcError=false;
 pdcSave();if(previous)pdcRequest("/disconnect",{},previous).catch(()=>{});
}
// Extrai somente os CIs necessários. Não envia nomes de produtos, mensagens, CBs adicionais ou conta.
function pdcMinimize(text){
 if(typeof text!=="string"||text.length>2000000||text.includes("\0"))throw Object.assign(new Error("Relatório inválido ou maior que 2 MB."),{status:400});
 const seen=new Set();
 for(const line of text.split(/\r?\n/)){const m=line.trim().match(/^(?:CI\s*:?\s*)?([0-9]{1,6})(?:\s*$|\s*[-–—:;|\t]\s*.*$)/i);if(m)seen.add(m[1]);if(seen.size>5000)throw Object.assign(new Error("Limite de 5000 CIs."),{status:400});}
 if(!seen.size)throw Object.assign(new Error("Nenhum CI reconhecido."),{status:400});
 return [...seen].join("\n");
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
 return '<div class="central-report-actions" style="margin-top:12px;align-items:center"><strong>PDC Operacional:</strong> <span id="pdcLocalState" role="status"></span> <label id="pdcLocalCodeLabel">Código <input id="pdcLocalCode" inputmode="numeric" maxlength="6" pattern="[0-9]{6}" autocomplete="off" size="6" placeholder="000000"></label><button type="button" id="pdcLocalPair" class="btn btn-soft">Conectar programa</button><button type="button" id="pdcLocalSend" class="btn btn-primary" disabled>Enviar ao programa</button><button type="button" id="pdcLocalDisconnect" class="btn btn-ghost" hidden>Desconectar</button></div><p id="pdcLocalMessage" role="status"></p><p id="pdcLocalProgress"></p><p class="central-time-note">No mesmo computador, abra o PDC Operacional 0.9.4, clique em Conectar site e informe o código aqui. São enviados somente os CIs. A impressão começa no aplicativo. Ao recarregar ou trocar de conta, faça novo pareamento.</p>';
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
 if(!pdcToken||!pdcOwner||pdcWorking||pdcPolling)return;
 pdcPolling=true;
 const epoch=pdcEpoch,token=pdcToken;
 try{const st=await pdcRequest("/status",undefined,token);if(epoch!==pdcEpoch||token!==pdcToken)return;pdcState=st;if(pdcError&&!pdcNotice.startsWith("Programa ocupado")){pdcNotice="";pdcError=false;}}
 catch(e){if(epoch!==pdcEpoch||token!==pdcToken)return;pdcState=null;if(e.status===401){pdcToken="";pdcSave();pdcEpoch++;pdcPolling=false;}pdcMessage(e);}
 if(epoch===pdcEpoch)pdcPolling=false;
 pdcDraw();
}
async function pdcAction(id){
 if(!pdcOwner||pdcWorking)return;
 const epoch=pdcEpoch;
 pdcWorking=true;pdcDraw();
 try{
  if(id==="pdcLocalPair"){
   const code=$("pdcLocalCode").value.trim();if(!/^\d{6}$/.test(code))throw Object.assign(new Error("Informe o código de seis dígitos do programa."),{status:400});
   const res=await pdcRequest("/pair",{code},"");if(epoch!==pdcEpoch){if(/^[a-f0-9]{64}$/.test(res.token||""))pdcRequest("/disconnect",{},res.token).catch(()=>{});return;}
   if(!/^[a-f0-9]{64}$/.test(res.token))throw new Error("Resposta inválida.");
   pdcToken=res.token;$("pdcLocalCode").value="";pdcSave();pdcNotice="Pareamento concluído.";pdcError=false;
  }else if(id==="pdcLocalSend"){
   if(!pdcState?.canReceive||!reportResult||busy)return;
   const text=pdcMinimize(reportResult.text);const res=await pdcRequest("/report",{text});if(epoch!==pdcEpoch)return;
   pdcNotice=res.received+" CI(s) recebidos. Confira a fila no programa e inicie a impressão quando desejar.";pdcError=false;pdcState=null;
  }else if(id==="pdcLocalDisconnect"){
   try{await pdcRequest("/disconnect",{});}finally{if(epoch===pdcEpoch){pdcToken="";pdcState=null;pdcSave();}}
   if(epoch!==pdcEpoch)return;pdcNotice="Conexão encerrada.";pdcError=false;
  }
 }catch(e){if(epoch===pdcEpoch){if(e.status===401&&id!=="pdcLocalPair"){pdcToken="";pdcState=null;pdcSave();}pdcMessage(e);}}
 finally{if(epoch===pdcEpoch){pdcWorking=false;pdcDraw();pdcPoll();}}
}
setInterval(pdcPoll,4000);
window.addEventListener("pagehide",()=>{const token=pdcToken;pdcEpoch++;pdcToken="";pdcState=null;pdcWorking=false;pdcPolling=false;pdcSave();if(token)pdcRequest("/disconnect",{},token).catch(()=>{});});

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

