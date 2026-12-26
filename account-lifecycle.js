import {track} from "./local-admin.js?v=1";
import {updates,pending} from "./novidades.js?v=2";
import {getFirestore,doc,runTransaction} from "https://www.gstatic.com/firebasejs/13.1.0/firebase-firestore.js";
import {controls,releases,localPanel} from "./central-admin.js?v=2";
import {getFunctions,httpsCallable} from "https://www.gstatic.com/firebasejs/13.1.0/firebase-functions.js";
import {onAuthStateChanged} from "https://www.gstatic.com/firebasejs/13.1.0/firebase-auth.js";
const DAY=86400000;
export function initAccountLifecycle(app,auth,{panelId}={}){
 const call=httpsCallable(getFunctions(app,"us-central1"),"pdcAccount");
 const panel=panelId?document.getElementById(panelId):null;
 let session;
 const serverEnabled=false; // Spark: sem funções administrativas implantadas
 let uid=null,account=null,simulation=true,lastTouch=0,touchBusy=false,ownerPage=null,version=0;
 const make=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;};
 const button=(text,fn)=>{const b=make("button",text);b.type="button";b.className="btn btn-soft btn-small";b.addEventListener("click",fn);return b;};
 const fmt=t=>Number.isFinite(t)?new Date(t).toLocaleString("pt-BR"):"Não registrado";
 let notice=document.getElementById("pdcExpiryNotice");
 if(!notice){notice=make("p");notice.id="pdcExpiryNotice";notice.hidden=true;notice.setAttribute("role","status");notice.style.cssText="padding:12px;border:1px solid #987846;border-radius:10px;margin:12px;color:inherit";(document.querySelector("main")||document.body).prepend(notice);}
 function render(){
  if(!panel)return;
  panel.replaceChildren();
  if(!uid)return;
  panel.append(make("h3","Minha conta"),button("Administração local",()=>localPanel(uid,session,updates)));
  if(!account||!account.role)panel.append(button("Histórico de atualizações",()=>releases(updates)));
  if(!account)return;
  panel.append(make("p",account.exempt?"Conta protegida da expiração.":"Prazo de inatividade: "+account.days+" dias."),make("p","Última atividade: "+fmt(account.lastActivityMs)));
  if(!account.exempt)panel.append(make("p","Expiração prevista: "+fmt(account.expiresAt)));
  if(simulation)panel.append(make("p","Modo de simulação: nenhuma conta será excluída automaticamente."));
  const v=version;
  if(account.role)controls(panel,account,async data=>{
    if(v!==version)throw Error("Conta alterada.");
    const r=await call(data);
    if(v!==version)throw Error("Conta alterada.");
    if(data.op==="history")return {items:[...r.data.items,...updates]};
    return r.data;
  });
 }
 function warning(){
  notice.hidden=true;
  if(!account||account.exempt||!Number.isFinite(account.expiresAt))return;
  const left=Math.ceil((account.expiresAt-Date.now())/DAY);
  if(left<=5){notice.textContent=simulation?"Simulação: prazo de inatividade próximo ou vencido.":left<=0?"Prazo de inatividade vencido.":"Sua conta poderá expirar em "+left+" dia(s).";notice.hidden=false;}
 }
 async function getStatus(op){
  const current=uid,v=version;
  if(!current)return;
  try{const r=(await call({op})).data;if(current!==uid||v!==version)return;account=r.account;simulation=r.simulation;warning();render();
  }
  catch(e){if(current!==uid||v!==version)return;if(e.code==="functions/permission-denied"){await auth.signOut();return;}if(op==="status"){account=null;render();}if(e.code==="functions/failed-precondition"){notice.hidden=false;notice.textContent=e.message;}}
 }
 onAuthStateChanged(auth,user=>{document.querySelectorAll("dialog.pdc-admin").forEach(d=>d.close());version++;session?.stop();uid=user?.uid||null;session=uid?track(uid):null;account=null;ownerPage=null;lastTouch=0;touchBusy=false;notice.hidden=true;render();if(uid)start(uid,version);});
 async function start(id,v){
   const db=getFirestore(app);
   const ref=doc(db,"users",id,"settings","releaseReceipt");
   const local=runTransaction(db,tx=>pending(tx,ref)).catch(()=>{
     if(version===v){notice.hidden=false;notice.textContent="Não foi possível consultar as novidades. Veja o histórico nas configurações."}
     return [];
   });
   if(serverEnabled)await Promise.race([getStatus("status"),new Promise(done=>setTimeout(done,3500))]);
   const posts=await local;
   if(v!==version||auth.currentUser?.uid!==id)return;
   if(account?.role){
     try{posts.unshift(...(await call({op:"news"})).data.items)}
     catch{if(v===version){notice.hidden=false;notice.textContent="Não foi possível consultar as novidades."}}
   }
   if(posts.length&&version===v&&auth.currentUser?.uid===id)releases(posts);
 }
 // No periodic heartbeat: only trusted foreground user gestures renew the window.
 function activity(e){
  if(!e.isTrusted||document.hidden||!uid||!account||touchBusy||Date.now()-lastTouch<5*60*1000)return;
  lastTouch=Date.now();touchBusy=true;getStatus("touch").finally(()=>{touchBusy=false;});
 }
 document.addEventListener("pointerdown",activity,{passive:true,capture:true});
 document.addEventListener("keydown",activity,{capture:true});
}
