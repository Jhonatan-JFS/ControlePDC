const roles={owner:"Proprietário",admin:"Administrador",moderator:"Moderador",user:"Usuário"};
const types=["Nova funcionalidade","Melhoria","Correção","Remoção","Aviso importante"];
const date=t=>t?new Date(t).toLocaleString("pt-BR"):"Sem registro";
function el(tag,text){
  const n=document.createElement(tag);
  if(text!==undefined)n.textContent=text;
  return n;
}
function button(label,fn){
  const b=el("button",label);
  b.type="button";
  b.onclick=async()=>{
    b.disabled=true;
    try{await fn()}catch(e){alert(e.message||"Não foi possível concluir.")}finally{b.disabled=false}
  };
  return b;
}
function choose(options,value){
  const s=el("select");
  for(const [key,label] of Object.entries(options))s.add(new Option(label,key));
  s.value=value;
  return s;
}
function dialog(title){
  const d=el("dialog"),head=el("header");
  d.className="pdc-admin";
  head.append(el("strong",title),button("Fechar",()=>d.close()));
  d.append(head);
  document.body.append(d);
  d.onclose=()=>d.remove();
  d.showModal();
  return d;
}
function display(list,parent){
  for(const post of list){
    parent.append(el("h3","Versão "+post.version+" · "+date(post.at)));
    const ul=el("ul");
    for(const item of post.items){
      const li=el("li");
      li.append(el("small",item.type),el("strong",item.title),el("p",item.description));
      ul.append(li);
    }
    parent.append(ul);
  }
  if(!list.length)parent.append(el("p","Nenhuma atualização publicada."));
}
export function releases(items){
  const d=dialog("Novidades do site");
  display(items,d);
  d.append(button("Entendido",()=>d.close()));
}
function editor(call,uid){
  const d=dialog(call?"Publicar atualização":"Preparar aviso"),version=el("input"),rows=el("div");
  version.placeholder="Versão (ex. 1.2.0)";version.maxLength=40;
  function add(saved){
    if(rows.children.length>=30)return;
    const row=el("fieldset"),type=choose(Object.fromEntries(types.map(t=>[t,t])),types[0]);
    const title=el("input"),desc=el("textarea");
    title.placeholder="Título da alteração";title.maxLength=100;
    desc.placeholder="Descrição da alteração";desc.rows=3;desc.maxLength=900;
    if(saved){type.value=saved.type;title.value=saved.title;desc.value=saved.description}
    row.read=()=>({type:type.value,title:title.value.trim(),description:desc.value.trim()});
    row.draggable=true;
    row.ondragstart=e=>{if(e.target!==row)return;e.dataTransfer.setData("text/plain","item");rows.moving=row};
    row.ondragend=()=>rows.moving=null;
    row.ondragover=e=>e.preventDefault();
    row.ondrop=e=>{
      e.preventDefault();
      const src=rows.moving;
      if(src&&src!==row)rows.insertBefore(src,e.clientY<row.getBoundingClientRect().top+row.offsetHeight/2?row:row.nextSibling);
    };
    row.append(type,title,desc,button("Subir",()=>{if(row.previousElementSibling)rows.insertBefore(row,row.previousElementSibling)}),
      button("Descer",()=>{if(row.nextElementSibling)rows.insertBefore(row.nextElementSibling,row)}),
      button("Remover",()=>{if(rows.children.length>1)row.remove()}));
    rows.append(row);
  }
  function read(){
    const post={version:version.value.trim(),items:Array.from(rows.children,r=>r.read())};
    if(!post.version||post.items.some(i=>!i.title||!i.description))throw Error("Preencha a versão e todos os títulos e descrições.");
    return post;
  }
  const key="controle-pdc-v1-draft-"+uid;
  let draft;
  if(!call){
    try{draft=JSON.parse(localStorage.getItem(key))}catch{}
    d.append(el("p","Rascunho privado neste navegador. Exporte o JSON para incluir o aviso na próxima versão do site."));
  }
  if(draft?.items?.length&&Array.isArray(draft.items)){
    version.value=draft.version;draft.items.slice(0,30).forEach(add);
  }else add();
  d.append(version,rows,button("+ Adicionar alteração",add),button("Prévia",()=>releases([{...read(),at:Date.now()}])),
    ...(!call?[button("Salvar rascunho",()=>{
      localStorage.setItem(key,JSON.stringify({version:version.value,items:Array.from(rows.children,r=>r.read())}));
      alert("Rascunho salvo neste navegador.");
    }),button("Exportar JSON",()=>download("Aviso_PDC",read()))]:[button("Publicar",async()=>{
      const post=read();
      if(!confirm("Publicar a versão "+post.version+" para todas as contas?"))return;
      await call({op:"publish",...post});d.close();alert("Atualização publicada.");
    })]));
}
export function controls(panel,account,call){
  panel.append(button("Histórico de atualizações",async()=>releases((await call({op:"history"})).items)));
  if(!["owner","admin","moderator"].includes(account.role))return;
  panel.append(button("Central Administrativa",async()=>{
    const d=dialog("Central Administrativa"),body=el("section");
    const admin=account.role!=="moderator";
    let generation=0;
    async function load(pageToken=null){
      const id=++generation;
      const data=await call({op:"list",pageToken});
      if(id!==generation)return;
      body.replaceChildren(el("p",data.simulation?"Expiração em simulação":"Expiração automática ativa"));
      const filter=el("input");filter.placeholder="Buscar nesta página";
      body.append(filter);
      filter.oninput=()=>body.querySelectorAll("fieldset").forEach(n=>n.hidden=!n.textContent.toLowerCase().includes(filter.value.toLowerCase()));
      for(const a of data.accounts){
        const row=el("fieldset"),who=a.email||a.uid;
        body.append(row);
        row.append(el("strong",a.name||who),el("p",who+" · "+roles[a.role]+" · "+(a.blocked?"Bloqueada":"Ativa")),
          el("p","Última atividade · "+date(a.lastActivityMs)),el("small",a.exempt?"Isenta de expiração":"Expiração · "+date(a.expiresAt)));
        if(a.fixed||a.uid===account.uid||["deleting","deleted"].includes(a.state)||(account.role!=="owner"&&a.role!=="user"))continue;
        async function action(op,msg,extra={}){
          if(!confirm(msg+"\n"+who))return;
          await call({op,uid:a.uid,...extra});await load(pageToken);
        }
        row.append(button(a.blocked?"Desbloquear":"Bloquear",()=>action(a.blocked?"unblock":"block",a.blocked?"Liberar acesso?":"Bloquear e encerrar sessões?")));
        if(!admin)continue;
        if(account.role==="owner"){
          const role=choose({user:roles.user,moderator:roles.moderator,admin:roles.admin},a.role);
          row.append(role,button("Salvar perfil",()=>action("role","Alterar para "+roles[role.value]+"?",{role:role.value})));
        }
        if(a.role==="user")row.append(button(a.exempt?"Ativar prazo de 30 dias":"Isentar",()=>action("policy","Alterar expiração?",{exempt:!a.exempt,days:30})));
        const detail=el("details");
        detail.append(el("summary","Limpeza seletiva"));
        const parts=new Map();
        for(const [key,name] of Object.entries({links:"Vínculos e monitoramento do Telegram",settings:"Preferências da central",records:"Produtos, cargas, solicitações e históricos PDC",stock:"Registros de estoque"})){
          const label=el("label"),box=el("input");box.type="checkbox";label.append(box,name);detail.append(label);
          parts.set(key,{box,name});
        }
        detail.append(button("Apagar selecionados",()=>{
          const keys=[...parts.keys()].filter(k=>parts.get(k).box.checked);
          if(!keys.length)throw Error("Selecione os dados para apagar.");
          return action("clear","Apagar definitivamente no Firebase e encerrar sessões?\n"+keys.map(k=>parts.get(k).name).join("\n"),{parts:keys});
        }));
        row.append(detail);
      }
      if(data.pageToken)body.append(button("Próxima página",()=>load(data.pageToken)));
    }
    d.append(button("Contas",()=>load()));
    if(admin)d.append(button("Nova atualização",()=>editor(call)),button("Auditoria",async()=>{
      const id=++generation, {items}=await call({op:"logs"});
      if(id!==generation)return;
      body.replaceChildren(el("h3","Últimas ações"),...items.map(i=>el("p",date(i.at)+" · "+i.uid+" · "+i.op+" · "+i.target+" · "+(i.status||""))));
    }));
    d.append(body);await load();
  }));
}

import {inventory,clean} from "./local-admin.js?v=1";
function download(name,data){
  const link=el("a");
  link.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));
  link.download=name+".json";link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
function bytes(n){return n<1024?n+" B":(n/1024).toLocaleString("pt-BR",{maximumFractionDigits:1})+" KB"}
export function localPanel(uid,session,posts){
  const d=dialog("Administração local"),tabs=el("ul"),content=el("section");
  d.append(el("p","Somente esta conta e este navegador."),el("h3","Abas da Central"),tabs);
  function refresh(){
    tabs.replaceChildren(...session.list().map(t=>el("li",t.page+(t.id===session.id?" · esta aba":t.visible?" · visível":" · em segundo plano")+" · desde "+date(t.started))));
  }
  refresh();const timer=setInterval(refresh,3000);
  d.addEventListener("close",()=>clearInterval(timer),{once:true});
  d.append(el("h3","Atualizações"),button("Preparar aviso",()=>editor(null,uid)),button("Histórico",()=>releases(posts)),content);
  function render(){
    const rows=inventory(uid,localStorage),total=rows.reduce((n,r)=>n+r.size,0);
    const selected=new Set(),summary=el("p"),list=el("div");
    content.replaceChildren(el("h3","Armazenamento local · "+bytes(total)),el("p","Tamanho estimado das cópias abaixo. Limpar uma cópia não desfaz vínculos ativos nem remove dados do servidor."),list);
    const apply=button("Limpar seleção",()=>{
      const items=[...selected];
      if(!confirm("Excluir definitivamente deste navegador?\n"+items.map(x=>x.name).join("\n")))return;
      const size=clean(uid,localStorage,items);render();alert(bytes(size)+" removidos.");
    });
    const locked=rows.some(x=>x.type==="pending"&&x.raw!==null);
    function preview(){
      summary.textContent="Espaço a liberar · "+bytes([...selected].reduce((s,x)=>s+x.size,0));
      apply.disabled=locked||!selected.size;
    }
    for(const item of rows){
      const label=el("label"),box=el("input");box.type="checkbox";
      box.disabled=locked||item.raw===null||item.type==="pending";
      box.onchange=()=>{if(box.checked)selected.add(item);else selected.delete(item);preview()};
      label.append(box,item.name+" · "+bytes(item.size));list.append(label);
    }
    if(locked)content.append(el("p","Limpeza suspensa até recuperar ou sincronizar as alterações pendentes."));
    preview();content.append(summary,apply,button("Atualizar",render));
    const key="controle-pdc-v1-routine-"+uid,auto=el("input"),label=el("label");
    auto.type="checkbox";auto.checked=!!localStorage.getItem(key);
    auto.onchange=()=>{if(auto.checked)localStorage.setItem(key,String(Date.now()));else localStorage.removeItem(key)};
    label.append(auto,"Limpar apenas o cache do PDC no primeiro acesso após cada intervalo de 7 dias.");
    content.append(label,button("Exportar relatório",()=>download("Relatorio_local_PDC",{data:new Date(),armazenamento:inventory(uid,localStorage).map(({name,size})=>({nome:name,bytes:size})),abas:session.list().map(t=>({pagina:t.page,inicio:date(t.started)}))})));
  }
  render();
}
