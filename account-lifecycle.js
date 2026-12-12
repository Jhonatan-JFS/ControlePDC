import {getFunctions,httpsCallable} from "https://www.gstatic.com/firebasejs/13.1.0/firebase-functions.js";
import {onAuthStateChanged} from "https://www.gstatic.com/firebasejs/13.1.0/firebase-auth.js";
const DAY=86400000;
export function initAccountLifecycle(app,auth,{panelId}={}){
 const call=httpsCallable(getFunctions(app,"us-central1"),"pdcAccount");
 const panel=panelId?document.getElementById(panelId):null;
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
  panel.append(make("h3","Minha conta"));
  if(!account){panel.append(make("p","Gerenciamento de contas indisponível ou ainda não implantado."));return;}
  panel.append(make("p",account.exempt?"Conta protegida da expiração.":"Prazo de inatividade: "+account.days+" dias."),make("p","Última atividade: "+fmt(account.lastActivityMs)));
  if(!account.exempt)panel.append(make("p","Expiração prevista: "+fmt(account.expiresAt)));
  if(simulation)panel.append(make("p","Modo de simulação: nenhuma conta será excluída automaticamente."));
  if(account.owner){
    const detail=make("details");detail.append(make("summary","Gerenciamento de contas — proprietário"));
    const status=make("p"),list=make("div");let cursor=null;
    async function load(next=null){
      const current=uid;
      status.textContent="Consultando contas…";
      try{
       const r=(await call({op:"list",pageToken:next})).data;if(uid!==current)return;
       ownerPage=r;cursor=r.pageToken;list.replaceChildren();
       status.textContent=(r.simulation?"Simulação ativa. ":"Expiração automática habilitada. ")+r.accounts.length+" conta(s) nesta página.";
       for(const a of r.accounts){
        const row=make("fieldset");row.style.cssText="margin:12px 0;padding:12px;border:1px solid #526378;border-radius:9px";
        row.append(make("legend",a.name||a.email||a.uid),make("p",a.email||a.uid),make("p","Última atividade: "+fmt(a.lastActivityMs)),make("p",a.protected?"Proteção obrigatória":a.exempt?"Isenta":a.wouldExpire?"Prazo vencido":"Expira: "+fmt(a.expiresAt)));
        if(!a.protected&&a.state!=="deleting"&&a.state!=="deleted"){
          const label=make("label","Prazo em dias "),days=make("input");days.type="number";days.min="1";days.max="365";days.value=String(a.days||30);label.append(days);
          const label2=make("label"," Isentar da expiração "),exempt=make("input");exempt.type="checkbox";exempt.checked=a.exempt;label2.prepend(exempt);
          const save=button("Salvar política",async()=>{if(!confirm("Alterar política de expiração desta conta?"))return;save.disabled=true;try{await call({op:"policy",uid:a.uid,days:Number(days.value),exempt:exempt.checked});await load(next);}catch(e){status.textContent=e.message;}finally{save.disabled=false;}});
          row.append(label,label2,save);
        }list.append(row);
       }
       if(cursor)list.append(button("Próxima página",()=>load(cursor)));
      }catch(e){status.textContent="Não foi possível consultar: "+e.message;}
    }
    detail.append(button("Consultar contas",()=>load()),button("Histórico de exclusões",async()=>{try{const r=(await call({op:"audit"})).data;list.replaceChildren(...r.entries.map(a=>make("p",a.uid+" · "+fmt(a.deletedAt))));status.textContent=r.entries.length+" exclusão(ões) registrada(s).";}catch(e){status.textContent=e.message;}}),status,list);panel.append(detail);
  }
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
  try{const r=(await call({op})).data;if(current!==uid||v!==version)return;account=r.account;simulation=r.simulation;warning();render();}
  catch(e){if(current!==uid||v!==version)return;if(op==="status"){account=null;render();}if(e.code==="functions/failed-precondition"){notice.hidden=false;notice.textContent=e.message;}}
 }
 onAuthStateChanged(auth,user=>{version++;uid=user?.uid||null;account=null;ownerPage=null;lastTouch=0;touchBusy=false;notice.hidden=true;render();if(uid)getStatus("status");});
 // No periodic heartbeat: only trusted foreground user gestures renew the window.
 function activity(e){
  if(!e.isTrusted||document.hidden||!uid||touchBusy||Date.now()-lastTouch<5*60*1000)return;
  lastTouch=Date.now();touchBusy=true;getStatus("touch").finally(()=>{touchBusy=false;});
 }
 document.addEventListener("pointerdown",activity,{passive:true,capture:true});
 document.addEventListener("keydown",activity,{capture:true});
}
