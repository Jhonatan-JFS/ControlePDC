import {initializeApp} from "firebase-admin/app";
import {getAuth} from "firebase-admin/auth";
import {getFirestore, FieldPath, FieldValue} from "firebase-admin/firestore";
import {onCall,HttpsError} from "firebase-functions/v2/https";
import {onSchedule} from "firebase-functions/v2/scheduler";
import {defineString,defineBoolean} from "firebase-functions/params";
import {logger} from "firebase-functions";
import {DAY,validDays,privileged,newPolicy,eligible,deadline} from "./policy.mjs";
initializeApp();
const db=getFirestore(), auth=getAuth(), registry=db.collection("_pdcAccountLifecycle");
const OWNER=defineString("PDC_OWNER_UID",{default:""});
const CUTOFF=defineString("PDC_NEW_ACCOUNTS_FROM",{default:""});
const DELETE_ENABLED=defineBoolean("PDC_EXPIRY_ENABLED",{default:false});
const SCOPE_VERIFIED=defineBoolean("PDC_EXPIRY_SCOPE_VERIFIED",{default:false});
const region="us-central1";
const err=(code,message)=>new HttpsError(code,message);
const enabled=()=>DELETE_ENABLED.value() && SCOPE_VERIFIED.value() && !!OWNER.value().trim() && Number.isFinite(Date.parse(CUTOFF.value()));
function view(user,r) {
  const owner=OWNER.value().trim(), base=r||{...newPolicy(user,owner,CUTOFF.value()),state:"untracked",lastActivityMs:null};
  const protectedAccount=privileged(user,owner);
  const safe={...base,exempt:protectedAccount||base.exempt!==false};
  return {uid:user.uid,name:user.displayName||"",email:user.email||"",owner:user.uid===owner,protected:protectedAccount,tracked:!!r,state:safe.state,days:safe.days,exempt:safe.exempt,lastActivityMs:safe.lastActivityMs,expiresAt:deadline(safe),wouldExpire:!protectedAccount&&eligible(safe,Date.now())};
}
async function loadUser(uid){try{return await auth.getUser(uid);}catch(e){if(e.code==="auth/user-not-found")throw err("unauthenticated","Conta não encontrada. Entre novamente.");throw e;}}
function requireOwner(uid){if(!OWNER.value().trim()||uid!==OWNER.value().trim())throw err("permission-denied","Acesso exclusivo do proprietário.");}
async function registerOrTouch(user,touch){
  const ref=registry.doc(user.uid), now=Date.now(), owner=OWNER.value().trim();
  return db.runTransaction(async tx=>{
    const snap=await tx.get(ref);let r=snap.data();
    if(r && r.state!=="active")throw err("failed-precondition","Conta em exclusão. Entre novamente após a conclusão.");
    if(!r){
      r={...newPolicy(user,owner,CUTOFF.value()),state:"active",lastActivityMs:now,createdAt:FieldValue.serverTimestamp()};
      tx.set(ref,r);
    } else if(touch && now-r.lastActivityMs>=5*60*1000){
      // Once real deletion is active, an expired account cannot be revived by a late touch.
      if(enabled()&&!privileged(user,owner)&&eligible(r,now))throw err("failed-precondition","Prazo de inatividade vencido. Aguarde a rotina de expiração.");
      r={...r,lastActivityMs:now};tx.update(ref,{lastActivityMs:now});
    }
    return view(user,r);
  });
}
export const pdcAccount=onCall({region,timeoutSeconds:60,maxInstances:5},async request=>{
  if(!request.auth)throw err("unauthenticated","Entre com Google.");
  const uid=request.auth.uid, op=request.data?.op;
  const user=await loadUser(uid);
  if(user.disabled)throw err("permission-denied","Conta desativada.");
  if(op==="status"||op==="touch")return {account:await registerOrTouch(user,op==="touch"),simulation:!enabled()};
  requireOwner(uid);
  if(op==="list"){
    const page=await auth.listUsers(100,typeof request.data.pageToken==="string"?request.data.pageToken:undefined);
    const records=page.users.length?await db.getAll(...page.users.map(u=>registry.doc(u.uid))):[];
    return {accounts:page.users.map((u,i)=>view(u,records[i]?.data())),pageToken:page.pageToken||null,simulation:!enabled()};
  }
  if(op==="policy"){
    const target=String(request.data.uid||"");
    if(!target||target.length>128||target.includes("/"))throw err("invalid-argument","Conta inválida.");
    const account=await loadUser(target);
    if(privileged(account,OWNER.value().trim()))throw err("permission-denied","Conta protegida.");
    const days=request.data.days,exempt=request.data.exempt;
    if(!validDays(days)||typeof exempt!=="boolean")throw err("invalid-argument","Informe prazo de 1 a 365 dias e isenção.");
    const ref=registry.doc(target);
    await db.runTransaction(async tx=>{
      const old=(await tx.get(ref)).data();
      if(old&&old.state!=="active")throw err("failed-precondition","Conta em exclusão.");
      // First explicit enrollment starts a full inactivity window.
      const last=(!old||old.exempt!==false&&exempt===false)?Date.now():old.lastActivityMs;
      tx.set(ref,{state:"active",days,exempt,lastActivityMs:last,policyChangedAt:FieldValue.serverTimestamp()},{merge:true});
    });
    return {account:view(account,(await ref.get()).data()),simulation:!enabled()};
  }
  if(op==="audit"){
    const q=await registry.where("state","==","deleted").limit(100).get();
    return {entries:q.docs.map(d=>({uid:d.id,deletedAt:d.data().deletedAt?.toMillis?.()||null,reason:"Inatividade"})),simulation:!enabled()};
  }
  throw err("invalid-argument","Operação desconhecida.");
});
async function expire(ref,now){
  const uid=ref.id, owner=OWNER.value().trim();
  if(!enabled()||!owner||uid===owner)return false;
  let user;
  try{user=await auth.getUser(uid);}catch(e){if(e.code!=="auth/user-not-found")throw e;}
  if(user&&privileged(user,owner))return false;
  const locked=await db.runTransaction(async tx=>{
    const r=(await tx.get(ref)).data();
    if(r?.state==="deleting")return true;
    if(!user||!eligible(r,now))return false;
    tx.update(ref,{state:"deleting",startedAt:FieldValue.serverTimestamp()});return true;
  });
  if(!locked)return false;
  // Rules reject old client sessions while deletion is underway.
  if(user){await auth.updateUser(uid,{disabled:true});await auth.revokeRefreshTokens(uid);}
  await db.recursiveDelete(db.collection("users").doc(uid));
  try{await auth.deleteUser(uid);}catch(e){if(e.code!=="auth/user-not-found")throw e;}
  // Minimal tombstone blocks still-valid tokens; contains no email or content.
  await ref.set({state:"deleted",deletedAt:FieldValue.serverTimestamp(),reason:"inactivity"});
  return true;
}
export const pdcAccountExpiry=onSchedule({region,schedule:"0 3 * * *",timeZone:"America/Sao_Paulo",timeoutSeconds:540,maxInstances:1,retryCount:0},async()=>{
  const owner=OWNER.value().trim();
  if(!owner){logger.warn("PDC expiry: owner not configured, no deletion.");return;}
  // Fail closed if the configured owner is not a current auth account.
  try{await auth.getUser(owner);}catch(e){logger.error("PDC expiry: owner verification failed.");return;}
  let last=null,scanned=0,candidates=0,deleted=0,failures=0;
  const now=Date.now();
  while(true){
    let q=registry.orderBy(FieldPath.documentId()).limit(200);if(last)q=q.startAfter(last);
    const page=await q.get();if(page.empty)break;
    for(const doc of page.docs){
      scanned++;const r=doc.data();
      if(doc.id===owner||!(eligible(r,now)||r.state==="deleting"))continue;
      candidates++;
      if(!enabled()||deleted>=20)continue;
      try{if(await expire(doc.ref,now))deleted++;}catch(e){failures++;logger.error("PDC expiry: account cleanup incomplete",{code:e.code||"unknown"});}
    }
    last=page.docs.at(-1);if(page.size<200)break;
  }
  logger.info("PDC expiry",{simulation:!enabled(),scanned,candidates,deleted,failures});
});
