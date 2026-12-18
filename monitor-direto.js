(() => {
"use strict";
const API="https://jfs-direct-hub.jhonatan98-furtado98.workers.dev";
const $=id=>document.getElementById(id);
const make=(tag,cls,text)=>{const x=document.createElement(tag);if(cls)x.className=cls;if(text!==undefined)x.textContent=String(text);return x;};
let devices=[],events=[],inFlight=false,lastDeviceSignature='', selectedDevice='', pairingTimer;
const drafts=new Map(), expanded=new Set();
let hiddenPrinters=new Set(), visibilityReady=false, visibilityUid=null, visibilityBusy=false;
const printerKey=(d,p)=>JSON.stringify([d.id,p.name]);
const allPrinters=d=>Array.isArray(d.printers)?d.printers:[];
const visiblePrinters=d=>allPrinters(d).filter(p=>!hiddenPrinters.has(printerKey(d,p)));
function renderVisibility(){
 const list=$("jdVisibilityList");if(!list)return;
 list.replaceChildren();
 if(!visibilityReady){list.append(make("p","jd-muted","Aguardando preferências da conta Google."));return;}
 if(!devices.length){list.append(make("p","jd-muted","Nenhum computador vinculado."));return;}
 for(const d of devices){
  const group=make("fieldset","jd-visibility-group");group.append(make("legend","",d.name));
  for(const p of allPrinters(d)){
   const key=printerKey(d,p), row=make("label","jd-visibility-row"), input=make("input");
   input.type="checkbox";input.checked=!hiddenPrinters.has(key);input.disabled=visibilityBusy;
   const info=make("span");info.append(make("strong","",p.name),make("small","",(p.port||"Porta não informada")+" · "+({virtual:"Virtual",shared:"Compartilhada",physical:"Local / rede"})[printerType(p)]));
   input.addEventListener("change",async()=>{
    const desired=input.checked, uid=visibilityUid;visibilityBusy=true;renderVisibility();
    try{await window.JFSNetworkAuth.setPrinterHidden(key,!desired);if(visibilityUid===uid){if(desired)hiddenPrinters.delete(key);else hiddenPrinters.add(key);$("jdVisibilityStatus").textContent="Preferência salva na conta Google.";}}
    catch(e){$("jdVisibilityStatus").textContent="Não foi possível salvar: "+e.message;}
    finally{visibilityBusy=false;lastDeviceSignature="";render();renderVisibility();}
   });row.append(input,info);group.append(row);
  }list.append(group);
 }
}
window.addEventListener("jfs-printer-visibility",e=>{
 const detail=e.detail||{};if(detail.uid!==visibilityUid){devices=[];events=[];drafts.clear();taskDrafts.clear();expanded.clear();selectedDevice="";lastDeviceSignature="";}
 visibilityUid=detail.uid;visibilityReady=detail.ready===true;hiddenPrinters=new Set(Array.isArray(detail.keys)?detail.keys:[]);
 if($("jdMap")){lastDeviceSignature="";render();renderVisibility();}
});
function status(text,kind=""){const x=$("jdStatus");x.textContent=text;x.dataset.state=kind;}
async function req(path,body){
 if(!window.JFSNetworkAuth)throw Error("Faça login Google para utilizar o painel.");
 const token=await window.JFSNetworkAuth.getIdToken();
 const r=await fetch(API+path,{method:body?"POST":"GET",headers:{Authorization:"Bearer "+token,...(body?{"Content-Type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{}),cache:"no-store"});
 const j=await r.json().catch(()=>({error:"Resposta inválida"}));
 if(!r.ok){const error=Error(j.error||"Falha HTTP "+r.status);error.httpStatus=r.status;throw error;}
 return j;
}
function connectionState(text,kind){const el=$("jdConnectionState");if(el){el.textContent=text;el.dataset.state=kind;} }
function refresh(force=false){
 if(inFlight||(!force&&(document.hidden||$("monitorPage")?.hidden||$("monitorRedePanel")?.hidden)))return;
 if(!force&&$("jdDevices")?.contains(document.activeElement)&&["SELECT","INPUT"].includes(document.activeElement.tagName))return;
 inFlight=true;
 Promise.all([req("/v2/devices"),req("/v2/events")]).then(([a,b])=>{
    devices=a.devices||[];events=b.events||[];render();connectionState("Painel conectado","ok");
    if(!$("jdCodeArea").hidden||$("jdStatus").dataset.state==="pending")return;
    status("Inventário atualizado às "+new Date().toLocaleTimeString("pt-BR"),"ok");
 }).catch(e=>{connectionState("Consulta indisponível","error");
   if(e.httpStatus===401||e.httpStatus===403||/login|autentica|sessão/i.test(e.message)){devices=[];events=[];lastDeviceSignature="";render();}
   else {devices=devices.map(d=>({...d,online:false}));lastDeviceSignature="";render();}
   status("Não foi possível atualizar: "+e.message,"error");}).finally(()=>{inFlight=false;});
}
function option(sel,value,label){const o=make("option","",label);o.value=value;sel.appendChild(o);}
const actionNames={cancel_job:"Cancelar trabalho",clear_queue:"Limpar fila desta impressora",restart_spooler:"Reiniciar Spooler DESTE PC",reset_spooler:"Reparo avançado DESTE PC"};
function printerType(p){
 const name=String(p.name||""), port=String(p.port||"");
 if(/OneNote|Microsoft Print to PDF|Microsoft XPS|Fax/i.test(name)||/^(PORTPROMPT:|nul:|FILE:)$/i.test(port))return "virtual";
 if(name.startsWith("\\\\"))return "shared";
 return "physical";
}
function printerHealth(p){
 if(/ausente|offline|erro|error|paper jam|sem papel/i.test((p.presence||"")+" "+(p.status||"")))return "error";
 if((p.jobs||0)>0||/não verificado|nao verificado|indefinido/i.test(p.presence||""))return "warn";
 return "neutral";
}
function renderMap(){
 const map=$("jdMap");map.replaceChildren();
 const hub=make("div","jd-map-hub");hub.append(make("strong","","CONTROLE PDC"),make("small","","Monitoramento direto · Cloudflare"));map.append(hub);
 if(!devices.length){map.append(make("p","jd-muted","Vincule um computador para começar o mapa."));return;}
 const branches=make("div","jd-map-branches");
 for(const d of devices){
   const branch=make("div","jd-map-branch");
   const btn=make("button","jd-map-pc "+(d.online?"jd-map-online":"jd-map-offline"));
   btn.type="button";btn.append(make("span","jd-map-icon","▣"),make("strong","",d.name),make("small","",d.online?"Conectado":"Sem relatório recente"));
   btn.addEventListener("click",()=>{selectedDevice=d.id;expanded.add(d.id);$("jdListMode").click();lastDeviceSignature="";render();const target=document.getElementById("jd-device-"+d.id);if(target){target.open=true;target.scrollIntoView({block:"nearest",behavior:"smooth"});}});
   branch.append(btn);
   const ps=visiblePrinters(d),physical=ps;
   const links=make("div","jd-map-printers");
   for(const p of physical){const card=make("div","jd-map-printer "+(d.online?printerHealth(p):"neutral"));card.append(make("span","jd-map-icon","▤"),make("strong","",p.name),make("small","",!d.online?"Último inventário":(p.jobs||0)+" na fila · "+(p.presence||p.status||"Não verificado")));links.append(card);}
   for(const p of (d.peripherals||[]).filter(p=>p.kind==="Impressora PnP")){
     const card=make("div","jd-map-printer neutral");card.append(make("span","jd-map-icon","▤"),make("strong","",p.name),make("small","","PnP · "+(d.online?p.presence:"Último inventário")));links.append(card);
   }
   if(!physical.length&&!(d.peripherals||[]).some(p=>p.kind==="Impressora PnP"))links.append(make("small","jd-muted","Nenhuma impressora visível."));
   const hiddenCount=allPrinters(d).length-ps.length;if(hiddenCount)links.append(make("small","jd-muted",hiddenCount+" impressora(s) oculta(s)"));
   branch.append(links);branches.append(branch);
 }
 map.append(branches);
}
const taskDrafts=new Map();
function renderTasks(d){
 const section=make("details","jd-printer-group jd-task-panel");
 section.open=taskDrafts.get(d.id)?.open===true;
 section.addEventListener("toggle",()=>taskDrafts.set(d.id,{...(taskDrafts.get(d.id)||{}),open:section.open}));
 section.append(make("summary","","Gerenciador de tarefas e aplicativos"));
 if(!Array.isArray(d.processes)){section.append(make("p","jd-muted","Atualize o JFS Monitor e o Hub para utilizar este módulo."));return section;}
 const apps=d.apps||[], processes=d.processes||[];
 section.append(make("p","jd-muted",d.taskControl?(d.fullProcessControl?"Controle completo de aplicativos ativos · ":"Controle de aplicativos cadastrados · ")+processes.length+" processos da sessão informados.":"Somente leitura · autorize o controle de aplicativos no Monitor deste PC."));
 const select=make("select");option(select,"","Escolha um aplicativo autorizado");
 apps.forEach(a=>option(select,a.id,a.name));
 select.value=taskDrafts.get(d.id)?.app||"";
 select.addEventListener("change",()=>taskDrafts.set(d.id,{...(taskDrafts.get(d.id)||{}),app:select.value}));
 const launch=make("button","btn btn-soft btn-small","Abrir programa");
 const send=async(action,appId,pid=0,started="")=>{
   if(!d.online||!d.taskControl||!appId){status("Ação não autorizada ou computador indisponível.","error");return;}
   const name=action==="open_app"?(apps.find(a=>a.id===appId)?.name||"aplicativo"):(processes.find(p=>p.pid===pid&&p.started===started)?.name||"processo");
   const warning=action==="kill_app"?"O encerramento forçado pode perder dados. ":action==="close_app"?"Fechamento normal solicitado. ":"";
   if(prompt(warning+"Confirme "+({open_app:"abrir",close_app:"fechar",kill_app:"finalizar"}[action])+" "+name+" em "+d.name+" digitando o nome do computador:")!==d.name)return;
   try{
     const r=await req("/v2/devices/"+encodeURIComponent(d.id)+"/task",{action,appId,pid,started,confirmDevice:d.name,confirmRisk:action!=="open_app"});
     status("Solicitação "+r.commandId+" enviada a "+d.name+". Consulte o histórico para confirmar o resultado.","pending");refresh(true);
   }catch(e){status(e.message,"error");}
 };
 launch.disabled=!d.online||!d.taskControl||!apps.length;
 launch.addEventListener("click",()=>send("open_app",select.value));
 const appbar=make("div","jd-task-bar");appbar.append(select,launch);
 section.append(make("strong","","Programas para abertura"),appbar,make("p","jd-muted","Cadastre os arquivos .exe no Monitor do próprio computador para abrir programas. Com controle completo autorizado, os processos ativos podem ser fechados mesmo sem cadastro."));
 const search=make("input");search.type="search";search.placeholder="Buscar processo ou PID";search.setAttribute("aria-label","Buscar processo");
 search.value=taskDrafts.get(d.id)?.search||"";
 const rows=make("div","jd-task-rows");
 const update=()=>{
   rows.replaceChildren();
   const q=search.value.trim().toLowerCase();
   for(const p of processes.filter(p=>!q||(p.name+" "+p.pid).toLowerCase().includes(q))){
     const row=make("div","jd-task-row");
     const info=make("div");info.append(make("strong","",p.name),make("small","","PID "+p.pid+" · "+p.memoryMb+" MB · CPU "+(p.cpu==null?"—":p.cpu+"%")));
     row.append(info);
     if(p.appId&&p.started&&d.taskControl&&d.online){
       const close=make("button","btn btn-ghost btn-small","Fechar");
       const kill=make("button","btn btn-soft btn-small","Finalizar");
       close.addEventListener("click",()=>send("close_app",p.appId,p.pid,p.started));
       kill.addEventListener("click",()=>send("kill_app",p.appId,p.pid,p.started));
       const actions=make("div","jd-task-bar");actions.append(close,kill);row.append(actions);
     }else row.append(make("small","jd-muted","Somente leitura"));
     rows.append(row);
   }
   if(!rows.childElementCount)rows.append(make("p","jd-muted","Nenhum processo encontrado."));
 };
 search.addEventListener("input",()=>{taskDrafts.set(d.id,{...(taskDrafts.get(d.id)||{}),search:search.value});update();});
 section.append(search,rows);update();return section;
}
function renderPeripherals(d){
 const section=make("details","jd-printer-group");section.open=true;
 const list=Array.isArray(d.peripherals)?d.peripherals:[];
 section.append(make("summary","","Periféricos comerciais e portas ("+list.length+")"));
 section.append(make("p","jd-muted","Somente reconhecimento PnP. Portas candidatas não comprovam vínculo com o Solidcon nem funcionamento da impressora."));
 for(const p of list){
   const row=make("div","jd-printer");
   row.append(make("strong","",p.name),make("small","",[p.port,p.kind,p.presence].filter(Boolean).join(" · ")));
   section.append(row);
 }
 if(!list.length)section.append(make("p","jd-muted","Nenhum periférico confirmado pelo agente ou inventário ainda indisponível."));
 return section;
}
function render(){
 const list=$("jdDevices");const sig=JSON.stringify(devices.map(({updatedAt,...d})=>d));const changed=sig!==lastDeviceSignature;
 if(changed){lastDeviceSignature=sig;list.replaceChildren();renderMap();
 const active=devices.filter(d=>d.online).length;
 const printers=devices.reduce((n,d)=>n+visiblePrinters(d).length,0);const hidden=devices.reduce((n,d)=>n+allPrinters(d).length-visiblePrinters(d).length,0);renderVisibility();
 $("jdSummary").textContent=devices.length+" computador(es) · "+active+" conectado(s) · "+printers+" impressora(s) visível(is) · "+hidden+" oculta(s)";
 if(!devices.length)list.appendChild(make("p","jd-muted","Nenhum Monitor vinculado. Gere um código para começar."));
 for(const d of devices){
  const card=make("details","jd-card");card.id="jd-device-"+d.id;card.open=expanded.has(d.id)||selectedDevice===d.id||devices.length===1;
  card.addEventListener("toggle",()=>{if(card.open)expanded.add(d.id);else expanded.delete(d.id);});
  const header=make("summary","jd-head");
  const group=make("div");
  group.appendChild(make("strong","",d.name));
  group.appendChild(make("small","",d.appVersion?"Monitor "+d.appVersion:d.id));
  header.append(group,make("span",d.online?"jd-live":"jd-idle",d.online?"Conectado":"Sem relatório recente"));
  card.appendChild(header);
  if(d.warning)card.appendChild(make("p","jd-warning",d.warning));
  const printers=visiblePrinters(d);
  if(!printers.length)card.appendChild(make("p","jd-muted","Nenhuma impressora visível. Use Gerenciar impressoras para restaurar."));
  for(const type of ["physical","shared","virtual"]){const subset=printers.filter(p=>printerType(p)===type);if(!subset.length)continue;
  const section=make("details","jd-printer-group");section.open=type!=="virtual";section.append(make("summary","",({physical:"Filas locais / de rede",shared:"Filas compartilhadas",virtual:"Filas virtuais"})[type]+" ("+subset.length+")"));
  for(const p of subset){
    const div=make("div","jd-printer");
    div.appendChild(make("strong","",p.name));
    div.appendChild(make("small","",(p.port||"Porta indefinida")+" · "+(p.presence||"Presença não verificada")+" · "+(p.status||"Estado do driver não informado")+" · "+(p.jobs||0)+" trabalho(s)"));
    section.appendChild(div);
  }card.append(section);}
  const controls=make("div","jd-actions");
  const allowed=d.remoteEnabled&&!d.protectedPrinters?d.allowedActions||[]:[];
  if(d.protectedPrinters){controls.append(make("strong","","Modo protegido: impressoras somente leitura"));}
  else if(!allowed.length){controls.append(make("strong","","Reparos bloqueados neste PC"),make("p","jd-muted","No JFS Monitor: Configurar → Autorização de reparos → Permitir solicitações remotas neste computador e marcar a ação desejada. Aguarde o próximo relatório e clique em Atualizar agora."));}
  else{
   const printer=make("select");option(printer,"","Selecione a impressora");
   printers.forEach(x=>option(printer,x.name,x.name));
   const action=make("select");option(action,"","Selecione o reparo");
   allowed.filter(x=>actionNames[x]).forEach(x=>option(action,x,actionNames[x]));
   const job=make("input");job.type="number";job.min=1;job.placeholder="ID do trabalho (para cancelar)";
   const draft=drafts.get(d.id)||{};printer.value=draft.printer||"";action.value=draft.action||"";job.value=draft.job||"";
   const remember=()=>{drafts.set(d.id,{printer:printer.value,action:action.value,job:job.value});job.hidden=action.value!=="cancel_job";};
   [printer,action,job].forEach(el=>el.addEventListener("input",remember));remember();
   const submit=make("button","btn btn-soft btn-small","Executar reparo neste computador");
   submit.disabled=!d.online;
   submit.addEventListener("click",async()=>{
     const a=action.value,p=printer.value,jid=Number(job.value);
     if(!a||!p){status("Escolha a impressora e a ação.","error");return;}
     if(a==="cancel_job"&&(!Number.isSafeInteger(jid)||jid<1)){status("Informe o ID do trabalho.","error");return;}
     const global=a==="restart_spooler"||a==="reset_spooler";
     let warn=global?"Afeta TODAS as impressoras deste computador. ":"";
     if(a==="clear_queue"||a==="reset_spooler")warn+="Pode descartar trabalhos. ";
     const typed=prompt(warn+"Para autorizar "+actionNames[a]+" em "+d.name+", digite exatamente o nome do computador:");
     if(typed!==d.name){if(typed!==null)status("Confirmação recusada.","error");return;}
     submit.disabled=true;
     try{const result=await req("/v2/devices/"+encodeURIComponent(d.id)+"/repair",{action:a,printer:p,jobId:a==="cancel_job"?jid:0,confirmRisk:global,confirmDevice:d.name});
      status("Comando "+result.commandId+" direcionado exclusivamente a "+d.name+". Aguarde o resultado no histórico.","pending");refresh(true);
     }catch(e){status(e.message,"error");}finally{submit.disabled=false;}
   });
   controls.append(printer,action,job,submit);
  }
  const revoke=make("button","btn btn-ghost btn-small","Revogar vínculo deste PC");
  revoke.addEventListener("click",async()=>{
    if(prompt("Para revogar este Monitor, digite "+d.name+":")!==d.name)return;
    revoke.disabled=true;
    try{await req("/v2/devices/"+encodeURIComponent(d.id)+"/revoke",{});status("Vínculo de "+d.name+" revogado.","ok");refresh(true);}
    catch(e){status(e.message,"error");}finally{revoke.disabled=false;}
  });
  controls.appendChild(revoke);card.append(renderPeripherals(d),renderTasks(d),controls);list.appendChild(card);
 }
 }
 const box=$("jdEvents");box.replaceChildren();
 for(const e of events.slice(0,40)){
   const item=make("div","jd-event");
   item.appendChild(make("time","",new Date(e.time).toLocaleString("pt-BR")));
   item.appendChild(make("span","",(e.text||e.type)+(e.detail?" · "+e.detail:"")));box.appendChild(item);
 }
 if(!events.length)box.appendChild(make("p","jd-muted","Nenhum evento registrado."));
}
async function pairing(){
 const btn=$("jdPair");btn.disabled=true;
 try{const response=await req("/v2/pairings",{});
  $("jdCode").textContent=response.code;$("jdCodeArea").hidden=false;
  clearTimeout(pairingTimer);pairingTimer=setTimeout(()=>{$("jdCodeArea").hidden=true;$("jdCode").textContent="";},300000);
  status("Código gerado. Copie e cole no Monitor Windows.","pending");
 }catch(e){status(e.message,"error");}finally{btn.disabled=false;}
}
async function loadOfficialMonitorVersion(){
 const link=$("jdOfficialDownload");if(!link)return;
 try {
  const response=await fetch("./jfs-monitor-version.json",{cache:"no-cache"});
  if(!response.ok)return;
  const v=await response.json();
  if(v.schema!==1||v.channel!=="stable"||typeof v.version!=="string"||!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(v.version))return;
  const name="JFSMonitor-"+v.version+".exe";
  const page="https://github.com/Jhonatan-JFS/JFSConnect/releases/tag/jfs-monitor-v"+v.version;
  const url="https://github.com/Jhonatan-JFS/JFSConnect/releases/download/jfs-monitor-v"+v.version+"/"+name;
  if(v.filename!==name||v.downloadUrl!==url||typeof v.sha256!=="string"||!/^[a-f0-9]{64}$/i.test(v.sha256))return;
  link.href=page;
  link.textContent="Baixar JFS Monitor "+v.version+" (Windows)";
 } catch { /* O link da última versão oficial permanece disponível. */ }
}
function init(){
 loadOfficialMonitorVersion();
 if(!$("jfsDirect"))return;
 const url=new URL(window.location.href);
 if(url.searchParams.get("jfsDirect")==="1" || url.searchParams.get("jfsNetwork")==="1") {
   setTimeout(()=>{
     const nav=document.querySelector('[data-page="network"]');
     if(nav)nav.click(); else { document.querySelector('[data-page="monitor"]')?.click(); document.querySelector('[data-monitor-area="rede"]')?.click(); }
     refresh(true);
   },0);
   url.searchParams.delete("jfsDirect");
   url.searchParams.delete("jfsNetwork");
   history.replaceState(history.state,"",url.pathname+url.search+url.hash);
 }
 $("jdPair").addEventListener("click",pairing);
 $("jdManagePrinters").addEventListener("click",()=>{$("jdVisibility").hidden=!$("jdVisibility").hidden;renderVisibility();});
 $("jdCloseVisibility").addEventListener("click",()=>{$("jdVisibility").hidden=true;});
 $("jdRefresh").addEventListener("click",()=>{status("Atualizando inventário e permissões…","");refresh(true);});
 $("jdMapMode").addEventListener("click",()=>{$("jdMap").hidden=false;$("jdDevices").hidden=true;$("jdMapMode").setAttribute("aria-pressed","true");$("jdListMode").setAttribute("aria-pressed","false");});
 $("jdListMode").addEventListener("click",()=>{$("jdMap").hidden=true;$("jdDevices").hidden=false;$("jdMapMode").setAttribute("aria-pressed","false");$("jdListMode").setAttribute("aria-pressed","true");});
 $("jdCopy").addEventListener("click",async()=>{
   try{await navigator.clipboard.writeText($("jdCode").textContent);status("Código copiado.","ok");}
   catch{status("Copie o código manualmente.","error");}
 });
 document.querySelector('[data-monitor-area="rede"]')?.addEventListener("click",()=>setTimeout(()=>refresh(true),200));
 document.querySelector('[data-page="network"]')?.addEventListener("click",()=>setTimeout(()=>refresh(true),200));
 document.addEventListener("visibilitychange",()=>{if(!document.hidden)refresh();});
 setInterval(refresh,15000);
 setTimeout(()=>refresh(),500);
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();
