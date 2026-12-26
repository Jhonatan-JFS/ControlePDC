const prefix="controle-pdc-v1-";
export function inventory(uid,storage){
  if(!uid)return [];
  const tg="controle-pdc-telegram-config-backup-"+uid+"-";
  return [
    [prefix+"cache-"+uid,"Cache do PDC","cache"],
    [tg+"routing","Cópia dos vínculos do Telegram","backup"],
    [tg+"monitor","Cópia do monitoramento do Telegram","backup"],
    [prefix+"draft-"+uid,"Rascunho de atualização","draft"],
    [prefix+"pending-"+uid,"Alterações pendentes de envio","pending"]
  ].map(([key,name,type])=>{
    const raw=storage.getItem(key);
    return {key,name,type,raw,size:raw===null?0:new TextEncoder().encode(raw).length};
  });
}
export function clean(uid,storage,selection){
  const current=inventory(uid,storage);
  if(current.some(x=>x.type==="pending"&&x.raw!==null))throw Error("Há alterações pendentes. Sincronize ou recupere os dados antes da limpeza.");
  const rows=current.filter(x=>x.raw!==null&&selection.some(y=>x.key===y.key&&x.raw===y.raw));
  if(!rows.length||rows.length!==selection.length)throw Error("Os dados mudaram. Atualize o painel e selecione novamente.");
  for(const row of rows)storage.removeItem(row.key);
  return rows.reduce((sum,x)=>sum+x.size,0);
}
export function routine(uid,storage,now){
  const key=prefix+"routine-"+uid;
  const last=Number(storage.getItem(key));
  if(!(last>0&&now-last>=7*86400000))return;
  const rows=inventory(uid,storage);
  if(rows.some(x=>x.type==="pending"&&x.raw!==null))return;
  const cache=rows.filter(x=>x.type==="cache"&&x.raw!==null);
  if(cache.length)clean(uid,storage,cache);
  storage.setItem(key,String(now));
}
const pages={overviewPage:"Visão geral",settingsPage:"Configurações",supervisionPage:"Supervisão",pdcPage:"PDC",telegramPage:"Telegram",monitorPage:"Rede",stockPage:"Estoque",printingPage:"Impressões"};
export function track(uid){
  try{routine(uid,localStorage,Date.now())}catch{}
  const peers=new Map(),id=crypto.randomUUID(),started=Date.now();
  const channel=typeof BroadcastChannel==="function"?new BroadcastChannel("pdc-central-"+uid):null;
  function update(){
    const page=Object.keys(pages).find(k=>document.getElementById(k)?.getClientRects().length);
    const state={id,started,page:pages[page]||"Central",visible:!document.hidden};
    peers.set(id,{...state,time:Date.now()});
    channel?.postMessage(state);
  }
  if(channel)channel.onmessage=({data})=>{
    if(data?.ask)return update();
    if(data?.closed)return peers.delete(data.id);
    if(data?.id)peers.set(data.id,{...data,time:Date.now()});
  };
  const bye=()=>channel?.postMessage({closed:true,id});
  channel?.postMessage({ask:true});update();
  const timer=setInterval(update,10000);
  document.addEventListener("visibilitychange",update);
  window.addEventListener("pagehide",bye);
  return {id,list(){
    update();
    for(const [k,v] of peers)if(Date.now()-v.time>75000)peers.delete(k);
    return [...peers.values()];
  },stop(){
    clearInterval(timer);document.removeEventListener("visibilitychange",update);
    window.removeEventListener("pagehide",bye);bye();channel?.close();
  }};
}
