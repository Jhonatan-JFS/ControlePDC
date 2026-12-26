import {publication,allowed,roleOf,claim} from "./central.mjs";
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
const feed=db.collection("_pdcReleases"), logs=db.collection("_pdcAudit");
const OWNER=defineString("PDC_OWNER_UID",{default:""});
const CUTOFF=defineString("PDC_NEW_ACCOUNTS_FROM",{default:""});
const DELETE_ENABLED=defineBoolean("PDC_EXPIRY_ENABLED",{default:false});
const SCOPE_VERIFIED=defineBoolean("PDC_EXPIRY_SCOPE_VERIFIED",{default:false});
const region="us-central1";
const err=(code,message)=>new HttpsError(code,message);
const enabled=()=>DELETE_ENABLED.value() && SCOPE_VERIFIED.value() && !!OWNER.value().trim() && Number.isFinite(Date.parse(CUTOFF.value()));
function view(user,r) {
  const owner=OWNER.value().trim(), base=r||{...newPolicy(user,owner,CUTOFF.value()),state:"untracked",lastActivityMs:null};
  const role=roleOf(user,r,owner), protectedAccount=privileged(user,owner)||role!=="user";
  const safe={...base,exempt:protectedAccount||base.exempt!==false};
  return {role,blocked:!!(user.disabled||r?.blocked),fixed:privileged(user,owner),uid:user.uid,name:user.displayName||"",email:user.email||"",owner:user.uid===owner,protected:protectedAccount,tracked:!!r,state:safe.state,days:safe.days,exempt:safe.exempt,lastActivityMs:safe.lastActivityMs,expiresAt:deadline(safe),wouldExpire:!protectedAccount&&eligible(safe,Date.now())};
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
  const me=(await registry.doc(uid).get()).data();
  if(me&&(me.blocked||me.busy||me.state!=="active"||request.auth.token.auth_time<=(me.after||0)))throw err("permission-denied","Sessão encerrada. Entre novamente.");
  if(user.disabled)throw err("permission-denied","Conta desativada.");
  if(op==="status"||op==="touch")return {account:await registerOrTouch(user,op==="touch"),simulation:!enabled()};
  const actor=roleOf(user,me,OWNER.value().trim());
  const data=request.data||{};
  if(op==="news")return {items:await db.runTransaction(tx=>claim(tx,registry.doc(uid),feed))};
  if(op==="history")return {items:(await feed.orderBy("seq","desc").limit(30).get()).docs.map(d=>d.data())};
  if(actor==="user")throw err("permission-denied","Acesso restrito.");
  if(op==="publish"||op==="logs"){
    if(actor==="moderator")throw err("permission-denied","Acesso restrito.");
    if(op==="logs")return {items:(await logs.orderBy("at","desc").limit(100).get()).docs.map(d=>d.data())};
    const post=publication(data);
    if(!post)throw err("invalid-argument","Revise versão, categorias, títulos e descrições.");
    const counter=db.doc("_pdcMeta/releases");
    const id=Buffer.from(post.version.toLowerCase()).toString("hex");
    await db.runTransaction(async tx=>{
      const seq=((await tx.get(counter)).data()?.seq||0)+1;
      if((await tx.get(feed.doc(id))).exists)throw err("already-exists","Versão já publicada.");
      tx.set(counter,{seq});
      tx.create(feed.doc(id),{...post,seq,at:Date.now()});
      tx.create(logs.doc(),{uid,op,target:post.version,at:Date.now()});
    });
    return {ok:true};
  }
  if(["role","clear","block","unblock","policy"].includes(op)){
    const target=data.uid;
    if(typeof target!=="string"||!target||target===uid||target.includes("/")||target.length>128)throw err("invalid-argument","Conta inválida.");
    const other=await loadUser(target), ref=registry.doc(target);
    const selected=["links","settings","records","stock"].filter(k=>data.parts?.includes?.(k)===true);
    if(op==="clear"&&(!Array.isArray(data.parts)||!selected.length))throw err("invalid-argument","Escolha dados para limpar.");
    const audit=logs.doc();
    await db.runTransaction(async tx=>{
      const caller=(await tx.get(registry.doc(uid))).data();
      const old=(await tx.get(ref)).data()||{...newPolicy(other,OWNER.value().trim(),CUTOFF.value()),state:"active",lastActivityMs:Date.now()};
      if(caller?.state!=="active"||!allowed(roleOf(user,caller,OWNER.value().trim()),roleOf(other,old,OWNER.value().trim()),op)||privileged(other,OWNER.value().trim()))
        throw err("permission-denied","Conta protegida ou permissão insuficiente.");
      if(old.state!=="active"||old.busy)throw err("failed-precondition","Já há uma operação em andamento.");
      const patch={...old};
      if(op==="role"){
        if(!["admin","moderator","user"].includes(data.role))throw err("invalid-argument","Perfil inválido.");
        patch.role=data.role;
        if(data.role!=="user")patch.exempt=true;
      }else if(op==="policy"){
        if(typeof data.exempt!=="boolean"||roleOf(other,old,OWNER.value().trim())!=="user")throw err("invalid-argument","Política inválida.");
        if(old.exempt&&!data.exempt)patch.lastActivityMs=Date.now();
        patch.exempt=data.exempt;patch.days=30;
      }else{
        patch.busy=true;
        if(op==="block")patch.blocked=true;
        patch.after=Math.floor(Date.now()/1000);
      }
      tx.set(ref,patch);
      tx.create(audit,{uid,target,op,parts:selected,at:Date.now(),status:patch.busy?"iniciada":"concluída"});
    });
    if(["role","policy"].includes(op))return {ok:true};
    const finish=async(status,extra={})=>{
      const b=db.batch();
      b.update(ref,{busy:false,...extra});b.update(audit,{status});await b.commit();
    };
    try{
      await auth.revokeRefreshTokens(target);
      if(op==="clear"){
        const root=db.collection("users").doc(target);
        if(selected.includes("links")){
          const batch=db.batch();
          for(const key of ["telegramRouting","telegramMonitor"])
            batch.set(root.collection("settings").doc(key),{revision:Date.now(),settings:{groups:[],mappings:{},drafts:{}},updatedAt:new Date().toISOString()});
          await batch.commit();
        }
        if(selected.includes("settings"))await root.collection("settings").doc("centralWorkspace").delete();
        const groups=selected.includes("records")?["items","events","batches","requests","requestEvents"]:[];
        if(selected.includes("stock"))groups.push("stockRecords");
        for(const name of groups)await db.recursiveDelete(root.collection(name));
      }else await auth.updateUser(target,{disabled:op==="block"});
      await finish("concluída",op==="unblock"?{blocked:false}:{});
    }catch(e){await finish("falhou");throw err("internal","Operação incompleta. Confira os dados antes de repetir.");}
    return {ok:true};
  }

  if(op==="list"){
    const page=await auth.listUsers(100,typeof request.data.pageToken==="string"?request.data.pageToken:undefined);
    const records=page.users.length?await db.getAll(...page.users.map(u=>registry.doc(u.uid))):[];
    return {accounts:page.users.map((u,i)=>view(u,records[i]?.data())),pageToken:page.pageToken||null,simulation:!enabled()};
  }
  if(op==="audit"){requireOwner(uid);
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
    if(!user||r?.busy||roleOf(user,r,owner)!=="user"||!eligible(r,now))return false;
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
  // Purge administrative metadata only, after tokens have expired.
  for(const query of [logs.where("at","<",now-90*DAY),registry.where("deletedAt","<",new Date(now-90*DAY))]){
    const batch=db.batch();
    for(const d of (await query.limit(400).get()).docs)
      if(d.ref.parent.id===logs.id||d.data().state==="deleted")batch.delete(d.ref);
    await batch.commit();
  }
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
