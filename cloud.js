import { initializeApp } from "https://www.gstatic.com/firebasejs/13.1.0/firebase-app.js";
import { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut } from "https://www.gstatic.com/firebasejs/13.1.0/firebase-auth.js";
import { getFirestore, collection, doc, onSnapshot, getDocsFromServer, getDocFromServer, runTransaction, setDoc } from "https://www.gstatic.com/firebasejs/13.1.0/firebase-firestore.js";

// A chave de API Web identifica o projeto; acesso aos registros é controlado
// exclusivamente por Firebase Authentication e pelas Firestore Security Rules.
const firebaseConfig = {
  apiKey: "AIzaSyD-PVRK43L9kUAYXIPhsdL6KSz8DIJ5S9Y",
  authDomain: "controlepdc-41408.firebaseapp.com",
  projectId: "controlepdc-41408",
  storageBucket: "controlepdc-41408.firebasestorage.app",
  messagingSenderId: "688367436553",
  appId: "1:688367436553:web:3ce7393d508b10010f09d8"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const firestore = getFirestore(app);
const ui = window.ControlPDC;
const TYPES = ["items", "events", "batches", "requests", "requestEvents"];
let activeUser = null;

// Reutiliza o Firebase Authentication atual para leitura do inventário no Worker.
// Não expõe credencial de publicação, que permanece somente no Windows.
window.JFSNetworkAuth = Object.freeze({
  getUserId() {
    if (!activeUser) throw new Error("Entre com sua conta Google antes de copiar o identificador.");
    return activeUser.uid;
  },
  async getIdToken() {
    if (!activeUser) throw new Error("Entre com sua conta Google para consultar a rede.");
    return activeUser.getIdToken();
  }
});
let stopListeners = [];
let snapshots = {};
let pendingWrites = 0;
let latestRemote = {items: [], events: [], batches: [], requests: [], requestEvents: []};
let writeQueue = Promise.resolve();
let initialHintShown = false;
let blockedByError = false;
let recoveryChecked = false;
const recoveryButton = document.getElementById("retryPendingButton");
const recoveryKey = uid => "controle-pdc-v1-pending-" + uid;
function canonical(value) {
  if (value == null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  return "{" + Object.keys(value).sort().map(k => JSON.stringify(k) + ":" + canonical(value[k])).join(",") + "}";
}

function status(message, ready) {
  ui.setCloudReady(ready && !blockedByError && pendingWrites === 0, message, activeUser?.uid || "");
  document.getElementById("logoutButton").disabled = pendingWrites > 0;
}
function stopWatching() {
  stopListeners.forEach(fn => fn());
  stopListeners = [];
  snapshots = {};
}
function remoteData() {
  return {
    items: (snapshots.items || []).map(x => ({...x})),
    events: (snapshots.events || []).map(x => ({...x})),
    batches: (snapshots.batches || []).map(x => ({...x})),
    requests: (snapshots.requests || []).map(x => ({...x})),
    requestEvents: (snapshots.requestEvents || []).map(x => ({...x}))
  };
}
function allCollectionsLoaded() {
  return TYPES.every(type => snapshots[type] !== undefined);
}
function applyIfIdle() {
  if (!allCollectionsLoaded() || !activeUser || pendingWrites || blockedByError) return;
  latestRemote = remoteData();
  if (!recoveryChecked) {
    recoveryChecked = true;
    try {
      const raw = localStorage.getItem(recoveryKey(activeUser.uid));
      if (raw) {
        const copy = JSON.parse(raw);
        if (copy?.before && copy?.after) {
          blockedByError = true;
          ui.receiveCloud(copy.after);
          recoveryButton.hidden = false;
          status("Há alterações ainda não confirmadas. Tente sincronizar ou baixe um Backup JSON.", false);
          ui.notify("Encontramos uma cópia pendente neste navegador. Seus dados não foram descartados.", true);
          return;
        }
      }
    } catch (err) { blockedByError = true; status("Cópia de recuperação inválida. Consulte o backup.", false); return; }
  }
  ui.receiveCloud(latestRemote);
  status("Sincronizado com Firebase", true);
  if (!initialHintShown && !latestRemote.items.length) {
    initialHintShown = true;
    ui.notify("Banco conectado! Se você tem um backup anterior, use Restaurar para importar seus registros.");
  }
}

function recordChanges(before, after) {
  const operations = [];
  for (const type of TYPES) {
    const older = new Map((before[type] || []).filter(x => x.id).map(x => [String(x.id), x]));
    const newer = new Map((after[type] || []).filter(x => x.id).map(x => [String(x.id), x]));
    for (const [id, row] of newer) {
      if (!older.has(id) || JSON.stringify(older.get(id)) !== JSON.stringify(row))
        operations.push({type, id, data: row, previous: older.get(id) || null});
    }
    for (const id of older.keys()) if (!newer.has(id)) operations.push({type, id, remove: true, previous: older.get(id)});
  }
  return operations;
}

async function pushChanges(userId, operations) {
  // Transações comparam o registro lido com a versão editada. Se outro
  // aparelho alterou o mesmo documento, recusamos sobrescrever silenciosamente.
  for (let pos = 0; pos < operations.length; pos += 120) {
    const current = operations.slice(pos, pos + 120);
    await runTransaction(firestore, async tx => {
      const refs = current.map(op => doc(firestore, "users", userId, op.type, op.id));
      const remoteDocs = await Promise.all(refs.map(ref => tx.get(ref)));
      remoteDocs.forEach((snap, i) => {
        const remote = snap.exists() ? snap.data() : null;
        if (canonical(remote) === canonical(current[i].data || null) && !current[i].remove) return;
        if (current[i].remove && remote === null) return;
        if (canonical(remote) !== canonical(current[i].previous)) {
          throw Object.assign(new Error("Registro alterado por outro dispositivo"), {code: "controlepdc/conflito"});
        }
      });
      current.forEach((op, i) => {
        const remote = remoteDocs[i].exists() ? remoteDocs[i].data() : null;
        if (op.remove) { if (remote !== null) tx.delete(refs[i]); }
        else if (canonical(remote) !== canonical(op.data)) tx.set(refs[i], op.data);
      });
    });
  }
}

async function refreshFromServer(userId) {
  const entries = await Promise.all(TYPES.map(async type => {
    const snap = await getDocsFromServer(collection(firestore, "users", userId, type));
    return [type, snap.docs.map(record => ({...record.data(), id: record.id}))];
  }));
  if (activeUser?.uid !== userId) return;
  for (const [type, records] of entries) snapshots[type] = records;
  latestRemote = remoteData();
}

ui.onLocalChange((before, after) => {
  if (activeUser) {
    try { localStorage.setItem(recoveryKey(activeUser.uid), JSON.stringify({at: new Date().toISOString(), before, after})); }
    catch (_) { ui.notify("Não foi possível criar uma cópia local. Exporte um Backup JSON.", true); }
  }
  if (!activeUser || blockedByError || !navigator.onLine) {
    blockedByError = true;
    recoveryButton.hidden = false;
    status("Alteração não confirmada. Exporte Backup JSON ou tente recuperar.", false);
    ui.notify("Sem conexão: preservamos sua alteração local para recuperação.", true);
    return;
  }
  const operations = recordChanges(before, after);
  if (!operations.length) { try { localStorage.removeItem(recoveryKey(activeUser.uid)); } catch (_) {} applyIfIdle(); return; }
  const userId = activeUser.uid;
  pendingWrites++;
  status("Salvando " + operations.length + " registro(s)…", false);
  const operationPromise = writeQueue.then(async () => { await pushChanges(userId, operations); await refreshFromServer(userId); });
  writeQueue = operationPromise.catch(() => {});
  operationPromise.then(() => {
    pendingWrites--;
    if (activeUser?.uid !== userId) return;
    if (!pendingWrites) {
      try { localStorage.removeItem(recoveryKey(userId)); } catch (_) {}
      recoveryButton.hidden = true;
      applyIfIdle();
    }
  }).catch(err => {
    pendingWrites--;
    if (activeUser?.uid !== userId) return;
    blockedByError = true;
    recoveryButton.hidden = false;
    status("Falha ao salvar. Use Backup JSON ou tente recuperar.", false);
    ui.notify("Falha na sincronização: " + (err?.code || "erro de rede") + ". Seus registros continuam neste navegador para recuperação.", true);
  });
});

function watchUser(user) {
  activeUser = user;
  initialHintShown = false;
  blockedByError = false;
  pendingWrites = 0;
  snapshots = {};
  latestRemote = {items: [], events: [], batches: [], requests: [], requestEvents: []};
  recoveryChecked = false;
  recoveryButton.hidden = true;
  status("Carregando o histórico protegido…", false);
  TYPES.forEach(type => {
    const unsubscribe = onSnapshot(
      collection(firestore, "users", user.uid, type),
      {includeMetadataChanges: true},
      snap => {
        if (activeUser?.uid !== user.uid) return;
        if (snap.metadata.fromCache) {
          status("Aguardando confirmação do servidor…", false);
          return;
        }
        snapshots[type] = snap.docs.map(record => ({...record.data(), id: record.id}));
        if (pendingWrites) latestRemote = remoteData();
        else applyIfIdle();
      },
      err => {
        if (activeUser?.uid !== user.uid) return;
        blockedByError = true;
        status("Acesso ao banco indisponível: " + (err?.code || "erro"), false);
        ui.notify("Não foi possível carregar os dados do Firebase.", true);
      }
    );
    stopListeners.push(unsubscribe);
  });
}


// Configurações do Telegram por usuário Google. Apenas grupos, tópicos,
// modelos e rascunhos são guardados: credenciais MTProto, senha, API hash,
// sessões cifradas e histórico bruto das mensagens nunca vão para o Firestore.
const TG_CONFIG_TYPES = {
  routing:{
    docId:"telegramRouting",
    read:()=>window.TelegramRouting?.exportCloudConfig?.(),
    apply:value=>window.TelegramRouting?.applyCloudConfig?.(value),
    populated:value=>!!(value?.groups?.length||Object.keys(value?.mappings||{}).length||Object.keys(value?.drafts||{}).length)
  },
  monitor:{
    docId:"telegramMonitor",
    read:()=>window.TelegramConnector?.exportMonitorConfig?.(),
    apply:value=>window.TelegramConnector?.applyCloudMonitorConfig?.(value),
    populated:value=>!!value?.groups?.length
  }
};
// Access is authorized by verified Google email, not by a client-supplied Telegram ID.
let tgProfile = null;
let tgProfileError = "";
let tgProfileBusy = false;
const tgPointer = uid=>doc(firestore,"users",uid,"settings","telegramSharedProfile");
const tgProfileRef = uid=>doc(firestore,"telegramProfiles",uid);
const tgSharedRef = (uid,part)=>doc(firestore,"telegramProfiles",uid,"settings",part);
const tgSharedRouting = {
  ...TG_CONFIG_TYPES.routing,
  read:()=>{const v=TG_CONFIG_TYPES.routing.read();return v&&{groups:v.groups,mappings:v.mappings};},
  apply:v=>TG_CONFIG_TYPES.routing.apply({...v,drafts:TG_CONFIG_TYPES.routing.read()?.drafts||{}}),
  populated:v=>!!(v?.groups?.length||Object.keys(v?.mappings||{}).length)
};
const tgPrivateDrafts = {
  ...TG_CONFIG_TYPES.routing,
  read:()=>({groups:[],mappings:{},drafts:TG_CONFIG_TYPES.routing.read()?.drafts||{}}),
  apply:v=>TG_CONFIG_TYPES.routing.apply({...TG_CONFIG_TYPES.routing.read(),drafts:v.drafts||{}}),
  populated:v=>!!Object.keys(v?.drafts||{}).length
};
function tgSpec(part){return tgCloudStates[part]?.spec||TG_CONFIG_TYPES[part];}
let tgCloudStates = {};
let tgCloudListeners = [];
let tgCloudSessionId = 0;
const tgCurrentUserId = () => String(window.TelegramConnector?.getUserId?.()||"");
function tgCloudStateLine(){
  const textElement=document.getElementById("tgCloudSyncStatus");
  const actions=document.getElementById("tgCloudConflictActions");
  if(!textElement)return;
  tgRenderShareControls(textElement);
  if(tgProfileError){
    textElement.textContent="Perfil compartilhado: "+tgProfileError;
    if(actions)actions.hidden=true;
    return;
  }
  if(tgProfile && tgCurrentUserId()!==tgProfile.telegramUserId){
    textElement.textContent="Conecte a conta Telegram correspondente ao perfil compartilhado para sincronizar os vínculos.";
    if(actions)actions.hidden=true;
    return;
  }
  const states=Object.values(tgCloudStates);
  const wrong=Object.entries(tgCloudStates).some(([part,x])=>part!=="drafts"&&x.owner && tgCurrentUserId()&&x.owner!==tgCurrentUserId());
  const conflict=states.some(x=>x.conflict);
  if(actions)actions.hidden=!conflict||wrong;
  if(!activeUser){
    textElement.textContent="Entre com a conta Google do Controle PDC para sincronizar os grupos, tópicos e destinos entre computadores.";
    return;
  }
  if(wrong){
    textElement.textContent="Atenção: esta conta Google possui configurações vinculadas a outra conta Telegram. Confirme a conta Telegram utilizada antes de continuar.";
    return;
  }
  if(conflict){
    textElement.textContent="Alterações diferentes foram feitas em computadores distintos. Sua versão local foi preservada. Escolha restaurar da nuvem ou manter e enviar deste PC.";
    return;
  }
  if(states.some(x=>x.error)){
    textElement.textContent="Sincronização de configurações indisponível: "+states.find(x=>x.error).error+
      ". Os grupos e tópicos continuam guardados neste navegador.";
    return;
  }
  if(states.length<2||states.some(x=>!x.ready)){
    textElement.textContent="Carregando grupos e tópicos da sua conta Google no Firebase…";
    return;
  }
  if(states.some(x=>x.dirty||x.writing)){
    textElement.textContent="Salvando alterações de grupos, tópicos e destinos no Firebase…";
    return;
  }
  if(states.every(x=>x.revision===0)&&
      Object.values(TG_CONFIG_TYPES).every(spec=>!spec.populated(spec.read()))){
    textElement.textContent="Nenhuma configuração do Telegram na nuvem ainda. Abra o site atualizado no computador onde já configurou os grupos e entre com a mesma conta Google. Este PC receberá os dados automaticamente.";
    return;
  }
  const stamp=states.map(x=>x.lastSaved).filter(Boolean).sort().at(-1);
  textElement.textContent=(tgProfile?"✓ Vínculos compartilhados entre e-mails autorizados. Rascunhos privados.":"✓ Grupos, tópicos, destinos e rascunhos disponíveis nesta conta Google")+
    (stamp?" · última atualização: "+new Date(stamp).toLocaleString("pt-BR"):"")+
    (tgProfile?".":" . No outro PC, entre com a mesma conta Google.");
}
window.TelegramCloudSync={refreshStatus:tgCloudStateLine};

function tgBackupConfig(uid,part,value){
  if(!(TG_CONFIG_TYPES[part]||tgSpec(part))?.populated(value))return;
  try{
    localStorage.setItem("controle-pdc-telegram-config-backup-"+uid+"-"+part,
      JSON.stringify({at:new Date().toISOString(),config:value}));
  }catch(_){}
}
function tgApplyRemote(uid,part,remote){
  const spec=tgSpec(part),local=spec.read();
  if(!remote || typeof remote!=="object"||!Array.isArray(remote.groups))
    throw new Error("Os dados recebidos da nuvem são inválidos.");
  if(canonical(local)!==canonical(remote)){
    tgBackupConfig(uid,part,local);
    spec.apply(remote);
  }
}
function tgStopCloud(){
  tgCloudSessionId++;
  for(const state of Object.values(tgCloudStates))if(state.timer)clearTimeout(state.timer);
  tgCloudListeners.forEach(unsub=>unsub());
  tgCloudListeners=[];
  tgCloudStates={};
  tgProfile=null;tgProfileError="";
  tgCloudStateLine();
}
function tgScheduleSave(part,wait=1100){
  const state=tgCloudStates[part];
  if(!state||!state.ready||state.conflict||state.writing||!state.dirty||tgProfileError)return;
  if(state.timer)clearTimeout(state.timer);
  state.timer=setTimeout(()=>{state.timer=null;tgPersistConfig(part);},wait);
  tgCloudStateLine();
}
function tgLocalChanged(part){
  const state=tgCloudStates[part];
  if(!state)return;
  state.dirty=true;state.generation++;
  if(state.error)state.error="";
  tgScheduleSave(part);
  tgCloudStateLine();
}
async function tgPersistConfig(part){
  const spec=tgSpec(part),state=tgCloudStates[part];
  if(!state||!activeUser||!state.ready||state.writing||state.conflict||!state.dirty||tgProfileError)return;
  if(tgProfile && tgCurrentUserId()!==tgProfile.telegramUserId)return;
  if(!navigator.onLine){
    state.error="sem internet; a alteração local será enviada quando a conexão voltar";
    tgCloudStateLine();return;
  }
  const userId=state.userId,session=state.session;
  if(activeUser.uid!==userId||session!==tgCloudSessionId)return;
  const payload=spec.read();
  if(!payload||typeof payload!=="object")return;
  if(!spec.populated(payload)&&state.revision===0){
    state.dirty=false;tgCloudStateLine();return;
  }
  if(state.shared && canonical(payload)===state.remoteCanonical){state.dirty=false;tgCloudStateLine();return;}
  const stringified=JSON.stringify(payload);
  if(new TextEncoder().encode(stringified).byteLength>750000){
    state.error="configurações muito grandes para salvar no Firebase";
    tgCloudStateLine();return;
  }
  const currentId=tgCurrentUserId();
  if(part!=="drafts" && state.owner && currentId && state.owner!==currentId){
    state.conflict=true;tgCloudStateLine();return;
  }
  const generation=state.generation,expected=state.revision,ref=state.ref;
  const savedAt=new Date().toISOString();
  state.writing=true;state.error="";tgCloudStateLine();
  try{
    const owner=await runTransaction(firestore,async transaction=>{
      const snap=await transaction.get(ref);
      const remote=snap.exists()?snap.data():null;
      if(Number(remote?.revision||0)!==expected)
        throw Object.assign(new Error("Configuração atualizada em outro computador."),{code:"controlepdc/telegram-config-conflito"});
      if(part!=="drafts" && remote?.telegramUserId && currentId && String(remote.telegramUserId)!==currentId)
        throw Object.assign(new Error("Conta Telegram diferente."),{code:"controlepdc/telegram-conta-diferente"});
      const ownerId=String(remote?.telegramUserId||state.owner||currentId||"");
      const settings=part==="drafts"?{groups:[],mappings:{},...(remote?.settings||{}),drafts:payload.drafts}:payload;
      transaction.set(ref,{version:1,revision:expected+1,telegramUserId:ownerId,
        updatedAt:savedAt,settings});
      return ownerId;
    });
    if(session!==tgCloudSessionId||activeUser?.uid!==userId)return;
    state.owner=owner;state.revision=expected+1;state.lastSaved=savedAt;state.remoteCanonical=canonical(payload);
    state.dirty=state.generation!==generation;state.conflict=false;
    if(state.dirty)tgScheduleSave(part,400);
  }catch(err){
    if(session!==tgCloudSessionId||activeUser?.uid!==userId)return;
    state.error="";
    if(err?.code==="controlepdc/telegram-config-conflito"||
       err?.code==="controlepdc/telegram-conta-diferente"){
      state.conflict=true;
    }else state.error=err?.code||String(err?.message||err);
    // Não perder uma edição: o conteúdo local permanece intocado.
    state.dirty=true;
  }finally{
    if(session===tgCloudSessionId&&activeUser?.uid===userId){
      state.writing=false;
      if(state.dirty&&!state.conflict&&!state.error)tgScheduleSave(part);
      tgCloudStateLine();
    }
  }
}
async function tgStartCloud(user){
  // Não publicar configurações de uma conta Google anterior em outra conta.
  const ownerKey="controle-pdc-telegram-google-owner-v1";
  try{
    const previousUid=localStorage.getItem(ownerKey);
    if(previousUid&&previousUid!==user.uid){
      for(const [part,spec] of Object.entries(TG_CONFIG_TYPES)){
        tgBackupConfig(previousUid,part,spec.read());
      }
      TG_CONFIG_TYPES.routing.apply({groups:[],mappings:{},drafts:{}});
      TG_CONFIG_TYPES.monitor.apply({groups:[]});
    }
    localStorage.setItem(ownerKey,user.uid);
  }catch(_){/* Falha local será tratada pelo fluxo de persistência do Firebase. */}
  const session=tgCloudSessionId;
  try{
    const pointer=await getDocFromServer(tgPointer(user.uid));
    if(session!==tgCloudSessionId||activeUser?.uid!==user.uid)return;
    const profileOwner=pointer.data()?.ownerUid;
    if(profileOwner){
      const snap=await getDocFromServer(tgProfileRef(profileOwner));
      if(session!==tgCloudSessionId||activeUser?.uid!==user.uid)return;
      const profile=snap.data();
      if(!profile||profile.ownerUid!==profileOwner)throw Error("Perfil não encontrado.");
      tgProfile={...profile,ownerUid:profileOwner};
      if(tgCurrentUserId()!==profile.telegramUserId){tgCloudStateLine();return;}
      const unsub=onSnapshot(tgProfileRef(profileOwner),{includeMetadataChanges:true},snapshot=>{
        if(session!==tgCloudSessionId||snapshot.metadata.fromCache||snapshot.metadata.hasPendingWrites)return;
        if(!snapshot.exists()){tgProfileError="Perfil indisponível.";for(const state of Object.values(tgCloudStates))state.ready=false;}
        else tgProfile={...snapshot.data(),ownerUid:profileOwner};
        tgCloudStateLine();
      },()=>{
        if(session!==tgCloudSessionId)return;
        tgProfileError="A autorização foi removida ou o perfil está indisponível. Volte aos vínculos privados.";
        for(const state of Object.values(tgCloudStates))state.ready=false;
        tgCloudStateLine();
      });
      tgCloudListeners.push(unsub);
    }
  }catch(err){
    if(session!==tgCloudSessionId||activeUser?.uid!==user.uid)return;
    tgProfileError="Não foi possível carregar o perfil ("+(err.code||err.message)+"). Nenhum vínculo foi sobrescrito.";
    tgCloudStateLine();return;
  }
  const specs=tgProfile?{routing:tgSharedRouting,monitor:TG_CONFIG_TYPES.monitor,drafts:tgPrivateDrafts}:TG_CONFIG_TYPES;
  for(const [part,spec] of Object.entries(specs)){
    const shared=!!tgProfile&&part!=="drafts";
    const ref=shared?tgSharedRef(tgProfile.ownerUid,part):doc(firestore,"users",user.uid,"settings",spec.docId);
    const state={userId:user.uid,session,ref,spec,shared,remoteCanonical:null,ready:false,revision:0,owner:shared?tgProfile.telegramUserId:"",lastSaved:"",
      dirty:false,generation:0,writing:false,conflict:false,error:"",timer:null};
    tgCloudStates[part]=state;
    const unsub=onSnapshot(ref,{includeMetadataChanges:true},snapshot=>{
      if(session!==tgCloudSessionId||activeUser?.uid!==user.uid||
        snapshot.metadata.fromCache||snapshot.metadata.hasPendingWrites)return;
      const remote=snapshot.exists()?snapshot.data():null;
      if(shared && tgCurrentUserId()!==tgProfile?.telegramUserId){state.needsRefresh=true;return;}
      if(shared && !remote){state.error="Documento compartilhado não encontrado.";state.ready=false;tgCloudStateLine();return;}
      const owner=String(remote?.telegramUserId||"");
      if(shared && owner!==tgProfile.telegramUserId){state.error="Identificação Telegram inválida no perfil.";state.ready=false;tgCloudStateLine();return;}
      if(shared)state.remoteCanonical=canonical(remote.settings);
      const actual=tgCurrentUserId();
      if(part!=="drafts" && owner && actual && owner!==actual){
        state.owner=owner;state.conflict=true;state.error="";state.ready=true;
        tgCloudStateLine();return;
      }
      if(!state.ready){
        state.ready=true;state.owner=owner;
        state.revision=Number(remote?.revision||0);
        state.lastSaved=remote?.updatedAt||"";
        try{
          if(remote){
            if(state.dirty){state.conflict=true;}
            else tgApplyRemote(user.uid,part,remote.settings);
          }else if(spec.populated(spec.read())){state.dirty=true;state.generation++;}
        }catch(err){state.error=String(err.message||err);}
        if(state.dirty&&!state.conflict&&!state.error)tgScheduleSave(part,250);
      }else if(!state.writing && remote && Number(remote.revision||0)!==state.revision){
        if(state.dirty){state.conflict=true;}
        else{
          try{
            tgApplyRemote(user.uid,part,remote.settings);
            state.revision=Number(remote.revision)||0;
            state.owner=owner;
            state.lastSaved=remote.updatedAt||"";
            state.error="";
          }catch(err){state.error=String(err.message||err);}
        }
      }else if(!state.writing && !remote && state.revision>0){
        state.conflict=true;
      }
      tgCloudStateLine();
    },err=>{
      if(session!==tgCloudSessionId||activeUser?.uid!==user.uid)return;
      state.error=err?.code||String(err.message||err);
      tgCloudStateLine();
    });
    tgCloudListeners.push(unsub);
  }
  tgCloudStateLine();
}

window.addEventListener("pdc-telegram-config-changed",event=>{
  if(!activeUser || !Object.hasOwn(TG_CONFIG_TYPES,event?.detail?.section))return;
  tgLocalChanged(event.detail.section);
  if(event.detail.section==="routing"&&tgProfile)tgLocalChanged("drafts");
});
window.addEventListener("tg-connection-changed",event=>{
  if(!activeUser)return;
  const id=tgCurrentUserId();
  if(tgProfile){
    if(id===tgProfile.telegramUserId){
      if(!Object.keys(tgCloudStates).length){const user=activeUser;tgStopCloud();void tgStartCloud(user);}
      else if(Object.values(tgCloudStates).some(x=>x.needsRefresh)){
        if(Object.values(tgCloudStates).some(x=>x.dirty||x.writing)){for(const st of Object.values(tgCloudStates))if(st.needsRefresh)st.conflict=true;}
        else {const user=activeUser;tgStopCloud();void tgStartCloud(user);}
      }else for(const part of Object.keys(tgCloudStates))if(tgCloudStates[part].dirty)tgScheduleSave(part,250);
    }
    else tgCloudStateLine();
    return;
  }
  for(const [part,state] of Object.entries(tgCloudStates)){
    if(state.owner && id && state.owner!==id){state.conflict=true;continue;}
    if(id && !state.owner && state.ready && TG_CONFIG_TYPES[part].populated(TG_CONFIG_TYPES[part].read()))
      tgLocalChanged(part);
  }
  tgCloudStateLine();
});
window.addEventListener("online",()=>{
  for(const part of Object.keys(tgCloudStates)){
    const st=tgCloudStates[part];
    if(st?.dirty&&!st.conflict){st.error="";tgScheduleSave(part,250);}
  }
});

async function tgResolveConflict(keepLocal){
  if(!activeUser||!navigator.onLine||tgProfileError||(tgProfile&&tgCurrentUserId()!==tgProfile.telegramUserId))return;
  const uid=activeUser.uid;
  if(keepLocal&&!confirm("Enviar as configurações DESTE PC para a nuvem? Isso substituirá as configurações remotas dos mesmos grupos/tópicos."))
    return;
  for(const [part,state] of Object.entries(tgCloudStates)){
    if(!state.conflict)continue;
    try{
      const snap=await getDocFromServer(state.ref);
      const remote=snap.exists()?snap.data():null;
      if(part!=="drafts" && remote?.telegramUserId&&tgCurrentUserId()&&remote.telegramUserId!==tgCurrentUserId())
        throw new Error("Conta Telegram diferente; conecte a conta correta.");
      if(!keepLocal){
        if(remote)tgApplyRemote(uid,part,remote.settings);
        state.dirty=false;
      }else{
        state.dirty=true;state.generation++;
      }
      state.revision=Number(remote?.revision||0);
      if(state.shared)state.remoteCanonical=canonical(remote?.settings);
      state.owner=String(remote?.telegramUserId||"");
      state.lastSaved=remote?.updatedAt||"";
      state.conflict=false;state.error="";
      if(keepLocal)tgScheduleSave(part,100);
    }catch(err){state.error=String(err.message||err);}
  }
  tgCloudStateLine();
}
// Controls are inserted on each render of the Telegram connection pane.
function tgRenderShareControls(status){
  const host=status.parentElement;
  if(!host)return;
  let panel=host.querySelector("#tgSharedProfileControls");
  if(!panel){
    panel=document.createElement("div");panel.id="tgSharedProfileControls";panel.className="tg-auth-actions";
    panel.innerHTML='<button type="button" class="btn btn-soft btn-small" id="tgShareAuthorize">Autorizar outro e-mail</button> <button type="button" class="btn btn-soft btn-small" id="tgShareJoin">Usar perfil compartilhado</button> <button type="button" class="btn btn-ghost btn-small" id="tgShareRevoke">Revogar e-mail</button> <button type="button" class="btn btn-ghost btn-small" id="tgShareLeave">Voltar aos vínculos privados</button><small id="tgShareInfo"></small>';
    host.append(panel);
  }
  const owner=!!tgProfile&&!!activeUser&&tgProfile.ownerUid===activeUser.uid;
  const canShare=!!activeUser&&!!tgCurrentUserId()&&!tgProfileError&&(!tgProfile||owner);
  panel.querySelector("#tgShareAuthorize").disabled=!canShare||tgProfileBusy;
  panel.querySelector("#tgShareJoin").disabled=!activeUser||!tgCurrentUserId()||!!tgProfile||!!tgProfileError||tgProfileBusy;
  panel.querySelector("#tgShareRevoke").hidden=!owner;
  panel.querySelector("#tgShareRevoke").disabled=tgProfileBusy;
  panel.querySelector("#tgShareLeave").hidden=!tgProfile&&!tgProfileError;
  panel.querySelector("#tgShareLeave").disabled=tgProfileBusy;
  panel.querySelector("#tgShareInfo").textContent=owner?"E-mails autorizados: "+(tgProfile.allowedEmails.join(", ")||"nenhum"):"O convite exige o e-mail Google autorizado e a mesma conta Telegram. Histórico, rascunhos e sessão não são compartilhados.";
}
function tgRequireSettled(){
  const states=Object.values(tgCloudStates);
  if(states.length<2||states.some(x=>!x.ready||x.dirty||x.writing||x.conflict||x.error))
    throw Error("Aguarde a sincronização e resolva conflitos antes de mudar de perfil.");
}
function tgAssertSession(uid,session,id){
  if(activeUser?.uid!==uid||tgCloudSessionId!==session||tgCurrentUserId()!==id)throw Error("A conta mudou. Tente novamente.");
}
async function tgShareAction(action){
  if(tgProfileBusy||!activeUser)return;
  const uid=activeUser.uid,session=tgCloudSessionId,id=tgCurrentUserId();
  tgProfileBusy=true;tgCloudStateLine();
  try{
    if(action==="leave"){
      if(!confirm("Voltar aos vínculos privados desta conta Google? O perfil compartilhado e os dados originais continuarão guardados."))return;
      if(!tgProfileError&&Object.values(tgCloudStates).some(x=>x.dirty||x.writing))throw Error("Aguarde o salvamento.");
      for(const [part,spec] of Object.entries(TG_CONFIG_TYPES))tgBackupConfig(uid,part,spec.read());
      await setDoc(tgPointer(uid),{ownerUid:""});
      if(activeUser?.uid!==uid)return;
      tgStopCloud();
      TG_CONFIG_TYPES.routing.apply({groups:[],mappings:{},drafts:{}});
      TG_CONFIG_TYPES.monitor.apply({groups:[]});
      void tgStartCloud(activeUser);return;
    }
    if(!id)throw Error("Conecte o Telegram primeiro.");
    if(action==="join"){
      if(tgProfile||tgProfileError)throw Error("Saia do perfil atual antes de vincular outro.");
      tgRequireSettled();
      const owner=(prompt("Cole o código do perfil fornecido pela conta proprietária:")||"").trim();
      if(!owner)return;
      if(!/^[A-Za-z0-9_-]{1,128}$/.test(owner))throw Error("Código inválido.");
      const snap=await getDocFromServer(tgProfileRef(owner));
      const profile=snap.data();
      if(!profile||profile.ownerUid!==owner||profile.telegramUserId!==id)throw Error("Perfil inválido ou associado a outra conta Telegram.");
      tgAssertSession(uid,session,id);tgRequireSettled();
      if(!confirm("Usar os vínculos compartilhados? Os vínculos privados atuais ficarão guardados no Firebase."))return;
      await setDoc(tgPointer(uid),{ownerUid:owner});
      if(activeUser?.uid!==uid)return;
      tgStopCloud();void tgStartCloud(activeUser);return;
    }
    if(tgProfile&&tgProfile.ownerUid!==uid)throw Error("Somente o proprietário pode autorizar ou revogar e-mails.");
    tgRequireSettled();
    const email=(prompt(action==="revoke"?"E-mail Google a revogar:":"E-mail Google que poderá acessar e editar os vínculos:")||"").trim().toLowerCase();
    if(!email)return;
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254)throw Error("E-mail inválido.");
    const profileRef=tgProfileRef(uid);
    const creating=!tgProfile;
    await runTransaction(firestore,async tx=>{
      const profileSnap=await tx.get(profileRef);
      const profile=profileSnap.data();
      if(profile&&profile.telegramUserId!==id)throw Error("Perfil já vinculado a outra conta Telegram.");
      if(!profile&&action==="revoke")throw Error("Perfil inexistente.");
      const emails=new Set(profile?.allowedEmails||[]);
      if(action==="revoke")emails.delete(email);else emails.add(email);
      if(emails.size>20)throw Error("Limite de 20 e-mails autorizados.");
      tgAssertSession(uid,session,id);
      if(!profile){
        const routing=await tx.get(doc(firestore,"users",uid,"settings","telegramRouting"));
        const monitor=await tx.get(doc(firestore,"users",uid,"settings","telegramMonitor"));
        const route=routing.data(),mon=monitor.data();
        for(const [part,source] of [["routing",route],["monitor",mon]]){
          if(source?.telegramUserId&&source.telegramUserId!==id)throw Error("Configuração privada vinculada a outro Telegram.");
          const expected=tgCloudStates[part]?.revision||0;
          if(Number(source?.revision||0)!==expected)throw Error("Configuração alterada. Aguarde sincronização.");
        }
        const savedAt=new Date().toISOString();
        const routingSettings={groups:route?.settings?.groups||[],mappings:route?.settings?.mappings||{}};
        const monitorSettings={groups:mon?.settings?.groups||[]};
        tx.set(profileRef,{ownerUid:uid,telegramUserId:id,allowedEmails:[...emails]});
        tx.set(tgSharedRef(uid,"routing"),{version:1,revision:1,telegramUserId:id,updatedAt:savedAt,settings:routingSettings});
        tx.set(tgSharedRef(uid,"monitor"),{version:1,revision:1,telegramUserId:id,updatedAt:savedAt,settings:monitorSettings});
      }else tx.update(profileRef,{allowedEmails:[...emails]});
      tx.set(tgPointer(uid),{ownerUid:uid});
    });
    if(activeUser?.uid!==uid)return;
    if(creating){tgStopCloud();void tgStartCloud(activeUser);}
    if(action==="authorize")prompt("E-mail autorizado. Copie este código e informe-o uma vez na outra conta Google:",uid);
  }catch(err){alert("Não foi possível alterar o perfil: "+(err?.message||err));}
  finally{tgProfileBusy=false;tgCloudStateLine();}
}
document.addEventListener("click",event=>{
  const shareActions={tgShareAuthorize:"authorize",tgShareJoin:"join",tgShareRevoke:"revoke",tgShareLeave:"leave"};
  const shareButton=event.target.closest("#tgShareAuthorize,#tgShareJoin,#tgShareRevoke,#tgShareLeave");
  if(shareButton){void tgShareAction(shareActions[shareButton.id]);return;}
  if(event.target.closest("#tgCloudUseRemote"))tgResolveConflict(false);
  if(event.target.closest("#tgCloudUseLocal"))tgResolveConflict(true);
});

onAuthStateChanged(auth, user => {
  stopWatching();
  tgStopCloud();
  if (!user) {
    activeUser = null;
    blockedByError = false;
    pendingWrites = 0;
    ui.clearCloud();
    recoveryButton.hidden = true;
    status("Faça login para acessar seus registros.", false);
    return;
  }
  watchUser(user);
  tgStartCloud(user);
}, err => {
  blockedByError = true;
  status("Erro de autenticação: " + (err?.code || "desconhecido"), false);
});

recoveryButton.addEventListener("click", async () => {
  if (!activeUser || pendingWrites || !navigator.onLine) return ui.notify("Conecte-se à internet antes de recuperar.", true);
  let saved;
  try { saved = JSON.parse(localStorage.getItem(recoveryKey(activeUser.uid)) || "null"); }
  catch (_) {}
  if (!saved?.before || !saved?.after) return ui.notify("Não há alterações pendentes para recuperar.");
  const operations = recordChanges(saved.before, saved.after);
  blockedByError = false;
  recoveryButton.disabled = true;
  pendingWrites = 1;
  status("Tentando recuperar alterações…", false);
  try {
    await pushChanges(activeUser.uid, operations);
    await refreshFromServer(activeUser.uid);
    localStorage.removeItem(recoveryKey(activeUser.uid));
    recoveryButton.hidden = true;
    recoveryChecked = true;
    pendingWrites = 0;
    if (allCollectionsLoaded()) latestRemote = remoteData();
    applyIfIdle();
    ui.notify("Alterações recuperadas e enviadas ao Firebase.");
  } catch (err) {
    blockedByError = true;
    pendingWrites = 0;
    status("Recuperação não concluída. Faça Backup JSON antes de sair.", false);
    ui.notify("Não foi possível recuperar: " + (err?.code || "erro") + ". A cópia local foi preservada.", true);
  } finally { recoveryButton.disabled = false; }
});
document.getElementById("loginButton").addEventListener("click", async () => {
  try {
    status("Abrindo login Google…", false);
    await signInWithPopup(auth, new GoogleAuthProvider());
  } catch (err) {
    status("Não foi possível entrar. Tente novamente.", false);
    if (err?.code !== "auth/popup-closed-by-user") ui.notify("Login Google: " + (err?.code || "falha inesperada"), true);
  }
});
document.getElementById("logoutButton").addEventListener("click", async () => {
  if (pendingWrites) return ui.notify("Aguarde o salvamento antes de sair.", true);
  try { await signOut(auth); }
  catch (err) { ui.notify("Não foi possível sair da conta.", true); }
});

window.addEventListener("offline", () => {
  if (activeUser) status("Sem internet. Volte a se conectar para editar.", false);
});
window.addEventListener("online", () => {
  if (activeUser && !blockedByError) status("Reconectando ao Firebase…", false);
});
