import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.1.0/firebase-auth.js";
import { collection, doc, onSnapshot, runTransaction } from "https://www.gstatic.com/firebasejs/13.1.0/firebase-firestore.js";

const TYPES=new Set(["low","damage","consumption"]);
const UNITS=new Set(["un","kg","m","pct","cx","l","outro"]);
const STATUSES=new Set(["pending","done"]);
const requireText=(value,max,required=false)=>{
  if(typeof value!=="string"||value.length>max||(required&&!value.trim()))throw new Error("Preencha os campos obrigatórios.");
  return value.trim();
};
function validate(raw){
  const type=raw.type,date=raw.date,qty=raw.qty,unit=raw.unit;
  if(!TYPES.has(type)||!UNITS.has(unit))throw new Error("Tipo ou unidade inválida.");
  if(typeof date!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(date))throw new Error("Informe uma data válida.");
  const parsed=new Date(date+"T00:00:00Z");
  if(!Number.isFinite(parsed.getTime())||parsed.toISOString().slice(0,10)!==date)throw new Error("Data inválida.");
  if(typeof qty!=="number"||!Number.isFinite(qty)||qty<(type==="low"?0:0.001)||qty>999999999||Math.abs(qty*1000-Math.round(qty*1000))>0.0002)throw new Error("Quantidade inválida.");
  const ci=requireText(raw.ci,20,true),cb=requireText(raw.cb,24);
  if(!/^\d{1,20}$/.test(ci)||!/^(?:\d{1,24})?$/.test(cb))throw new Error("CI e CB devem conter somente números.");
  return {type,date,ci,cb,name:requireText(raw.name,250,true),qty,unit,sector:requireText(raw.sector,120),note:requireText(raw.note,500)};
}
export function initStockCloud(auth,db){
  let unsubscribe=null,session=0,uid=null,confirmed=false,last=[];
  const ui=window.StockControl;
  if(!ui)return;
  function check(sessionId,userId){
    if(sessionId!==session||uid!==userId||auth.currentUser?.uid!==userId)throw new Error("A conta mudou. Entre novamente.");
    if(!confirmed||!navigator.onLine)throw new Error("Aguarde a conexão ao Firebase.");
  }
  function receive(text,ready){confirmed=ready;ui.receive(uid,last,ready,text);}
  onAuthStateChanged(auth,user=>{
    unsubscribe?.();unsubscribe=null;last=[];confirmed=false;uid=user?.uid??null;const current=++session,userId=uid;
    if(!userId){ui.setAccount(null,null);return;}
    const ref=collection(db,"users",userId,"stockRecords");
    const api={
      async save(data,editing){
        check(current,userId);const clean=validate(data),target=editing?doc(ref,editing.id):doc(ref),at=new Date().toISOString();
        await runTransaction(db,async tx=>{
          const snap=await tx.get(target);check(current,userId);
          if(editing){
            if(!snap.exists()||snap.data().revision!==editing.revision)throw new Error("Registro alterado em outro dispositivo. Reabra a edição.");
            tx.update(target,{...clean,updatedAt:at,revision:editing.revision+1});
          }else{
            if(snap.exists())throw new Error("Identificador em uso. Tente novamente.");
            tx.set(target,{...clean,status:"pending",createdAt:at,updatedAt:at,completedAt:null,revision:1});
          }
        });
      },
      async setStatus(id,revision,status){
        check(current,userId);if(!STATUSES.has(status))throw new Error("Situação inválida.");
        const target=doc(ref,id),at=new Date().toISOString();
        await runTransaction(db,async tx=>{
          const snap=await tx.get(target);check(current,userId);
          if(!snap.exists()||snap.data().revision!==revision)throw new Error("Este registro mudou. Confira a lista e tente novamente.");
          tx.update(target,{status,completedAt:status==="done"?at:null,updatedAt:at,revision:revision+1});
        });
      },
      async remove(id,revision){
        check(current,userId);const target=doc(ref,id);
        await runTransaction(db,async tx=>{
          const snap=await tx.get(target);check(current,userId);
          if(!snap.exists()||snap.data().revision!==revision)throw new Error("Este registro mudou. Confira a lista e tente novamente.");
          tx.delete(target);
        });
      }
    };
    ui.setAccount(userId,api);
    unsubscribe=onSnapshot(ref,{includeMetadataChanges:true},snap=>{
      if(current!==session)return;
      if(snap.metadata.fromCache||snap.metadata.hasPendingWrites){receive("Aguardando confirmação do Firebase…",false);return;}
      last=snap.docs.flatMap(d=>{
        const data=d.data();
        try{if(!STATUSES.has(data.status)||!Number.isInteger(data.revision)||data.revision<=0)return [];return [{...validate(data),status:data.status,createdAt:data.createdAt||"",completedAt:data.completedAt||null,revision:data.revision,id:d.id}];}catch{return [];}
      });
      receive("Sincronizado com Firebase",true);
    },err=>{
      if(current!==session)return;
      last=[];receive("Estoque indisponível: "+(err.code||"erro")+". Recarregue a página.",false);
    });
  },()=>{
    unsubscribe?.();unsubscribe=null;session++;last=[];uid=null;confirmed=false;ui.setAccount(null,null);
  });
  window.addEventListener("offline",()=>{if(uid)receive("Sem internet — alterações desativadas",false);});
  window.addEventListener("online",()=>{if(uid&&!confirmed)receive("Reconectando ao Firebase…",false);});
}
