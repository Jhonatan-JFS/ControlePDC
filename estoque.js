(() => {
"use strict";
const root=document.getElementById("stockPage"),core=window.StockCore;if(!root||!core)return;
const $=id=>document.getElementById(id);
const {TYPES,UNITS,STATUS,localDate,formatDate,activeMonth,cycle,between,consolidate,quantity,totals,report,makePdf,byDate}=core;
const esc=value=>String(value??"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
const unitOptions=Object.entries({un:"Unidade(s)",kg:"Kg",m:"Metro(s)",pct:"Pacote(s)",cx:"Caixa(s)",l:"Litro(s)",outro:"Outro"}).map(([key,label])=>`<option value="${key}">${label}</option>`).join("");
let rows=[],account=null,ready=false,busy=false,edit=null,selectedType="all",epoch=0,api=null,expanded=new Set(),period=cycle(activeMonth());
root.innerHTML=`<div class="stock-head"><div><h2>Baixas de estoque</h2><p>Registre as saídas de produtos por avaria ou uso e consumo.</p></div><span class="stock-sync" id="stockSync" role="status">Aguardando login</span></div>
<div class="stock-cards" aria-label="Pendências do fechamento">${Object.entries(TYPES).map(([key,label])=>`<button type="button" class="stock-card" data-type="${key}" aria-pressed="false"><i class="stock-mark" aria-hidden="true"></i><span><small>${label}</small><strong id="stockCount-${key}">0</strong><small id="stockCardNote-${key}">CIs no período</small></span></button>`).join("")}</div>
<section class="stock-panel"><h3 id="stockFormTitle">Novo registro</h3><form id="stockForm">
<div class="stock-form-grid">
<label>Tipo<select name="type">${Object.entries(TYPES).map(([key,label])=>`<option value="${key}">${label}</option>`).join("")}</select></label>
<label>Data<input type="date" name="date" required></label>
<label>CI<input name="ci" inputmode="numeric" pattern="[0-9]{1,20}" maxlength="20" placeholder="Código interno" required></label>
<label>CB (opcional)<input name="cb" inputmode="numeric" pattern="[0-9]{1,24}" maxlength="24" placeholder="Código de barras"></label>
<label class="stock-wide">Produto<input name="name" placeholder="Nome do produto" maxlength="250" required></label>
<label>Quantidade da baixa<input name="qty" type="number" min="0.001" max="999999999" step="0.001" required placeholder="0"></label>
<label>Unidade<select name="unit">${unitOptions}</select></label>
</div><div class="stock-actions"><button type="submit" class="btn btn-primary" id="stockSave">Salvar registro</button><button type="button" class="btn btn-soft" id="stockCancel" hidden>Cancelar edição</button></div>
</form><p id="stockMessage" role="status" aria-live="polite"></p></section>
<section class="stock-panel stock-close-panel">
<div class="stock-list-head"><div><h3>Fechamento do dia 20</h3><p id="stockPeriodCaption"></p></div><label class="stock-month">Mês de fechamento<input type="month" id="stockCycleMonth" required></label></div>
<div class="stock-close-options"><label class="stock-inline"><input id="stockReportDetailed" type="checkbox"> Incluir lançamentos por data nos relatórios</label><span>Todos os registros do período, incluindo pendentes e concluídos.</span></div>
<div class="stock-report-grid">${Object.entries(TYPES).map(([key,label])=>`<article class="stock-report-card" data-type="${key}"><div><h4>${label}</h4><p id="stockReportCount-${key}">0 CIs · 0 lançamentos</p></div><div class="stock-actions"><button type="button" class="btn btn-primary" data-report="copy" data-type="${key}">Copiar TXT</button><button type="button" class="btn btn-soft" data-report="txt" data-type="${key}">Baixar TXT</button><button type="button" class="btn btn-soft" data-report="pdf" data-type="${key}">Baixar PDF</button></div></article>`).join("")}</div>
<p id="stockReportMessage" role="status" aria-live="polite"></p></section>
<section class="stock-panel"><div class="stock-list-head"><h3>Registros e histórico</h3><div class="stock-actions"><button type="button" id="stockExport" class="btn btn-soft">Exportar CSV</button></div></div>
<div class="stock-filter-grid"><label>Categoria<select id="stockTypeFilter"><option value="all">Todas</option>${Object.entries(TYPES).map(([key,label])=>`<option value="${key}">${label}</option>`).join("")}</select></label><label>Situação<select id="stockStatusFilter"><option value="all">Todas</option><option value="pending">Pendente</option><option value="done">Concluído</option></select></label><label>Data inicial<input type="date" id="stockFrom"></label><label>Data final<input type="date" id="stockTo"></label><label class="stock-full">Buscar<input type="search" id="stockSearch" placeholder="CI, CB ou produto"></label></div>
<div class="stock-actions"><small id="stockTotal"></small><button type="button" class="btn btn-ghost btn-small" id="stockCurrentFilters">Período do fechamento</button><button type="button" class="btn btn-ghost btn-small" id="stockClearFilters">Limpar filtros</button></div><div id="stockList" class="stock-list"></div></section>
<p>Controle manual de baixas: não altera automaticamente o saldo do Solidcon.</p>`;
const form=$("stockForm"),fields=form.elements;
function message(text,isError=false){$("stockMessage").textContent=text;$("stockMessage").classList.toggle("error",isError);}
function reportMessage(text,isError=false){$("stockReportMessage").textContent=text;$("stockReportMessage").classList.toggle("error",isError);}
function resetForm(type){edit=null;form.reset();fields.date.value=localDate();if(TYPES[type])fields.type.value=type;$("stockFormTitle").textContent="Novo registro";$("stockSave").textContent="Salvar registro";$("stockCancel").hidden=true;}
function setMonth(month=activeMonth(),setList=true){
  period=cycle(month);$("stockCycleMonth").value=period.month;
  $("stockPeriodCaption").textContent=formatDate(period.from)+" a "+formatDate(period.to);
  if(setList){$("stockFrom").value=period.from;$("stockTo").value=period.to;}
  reportMessage("");render();
}
function filtered(){const search=$("stockSearch").value.trim().toLowerCase(),status=$("stockStatusFilter").value,from=$("stockFrom").value,to=$("stockTo").value;return rows.filter(r=>(selectedType==="all"||r.type===selectedType)&&(status==="all"||r.status===status)&&(!from||r.date>=from)&&(!to||r.date<=to)&&(!search||[r.ci,r.cb,r.name].some(v=>String(v||"").toLowerCase().includes(search)))).sort(byDate);}
function controls(){const disabled=!ready||busy;for(const el of form.elements)el.disabled=disabled;$("stockExport").disabled=disabled||!filtered().length;root.querySelectorAll("[data-report]").forEach(el=>el.disabled=disabled);}
function render(){
  const current=consolidate(between(rows,period));
  for(const key of Object.keys(TYPES)){
    const groups=current.filter(g=>g.type===key),n=groups.reduce((sum,g)=>sum+g.records.length,0),pending=groups.filter(g=>g.pending>0).length;
    $("stockCount-"+key).textContent=groups.length;$("stockCardNote-"+key).textContent="CIs · "+pending+" pendente(s)";
    $("stockReportCount-"+key).textContent=groups.length+" CI(s) · "+n+" lançamento(s)";
    root.querySelector('.stock-card[data-type="'+key+'"]').setAttribute("aria-pressed",String(selectedType===key));
  }
  $("stockTypeFilter").value=selectedType;const list=filtered(),groups=consolidate(list);
  $("stockTotal").textContent=groups.length+" CI(s) · "+list.length+" lançamento(s)";
  $("stockList").innerHTML=groups.length?groups.map(g=>{
    const opened=expanded.has(g.key),mixed=g.pending>0&&g.pending<g.records.length,summary=mixed?g.pending+" pendente(s)":g.pending?"Pendente":"Concluído";
    const disabled=!ready||busy?"disabled":"";
    return `<article class="stock-record" data-type="${esc(g.type)}"><div class="stock-record-main"><div class="stock-badges"><span class="stock-tag">${esc(TYPES[g.type])}</span><span class="stock-tag" data-state="${g.pending?"pending":"done"}">${esc(summary)}</span><span>${g.records.length} lançamento(s)</span></div><strong>${esc(g.ci)} — ${esc(g.name)}</strong>${g.cbs.length?`<small>CB: ${esc(g.cbs.join(" / "))}</small>`:""}</div><div class="stock-group-total"><strong>${esc(totals(g))}</strong><button type="button" class="btn btn-soft" data-action="details" data-key="${esc(g.key)}" aria-expanded="${opened}">${opened?"Ocultar datas":"Detalhar datas"}</button></div>
    ${opened?`<div class="stock-detail-list">${g.records.map(r=>`<div class="stock-detail-row"><div><strong>${esc(formatDate(r.date))} · ${esc(quantity(r.qty,r.unit))}</strong><small>${esc(STATUS[r.status])}${r.name!==g.name?" · "+esc(r.name):""}${r.cb&&g.cbs.length>1?" · CB: "+esc(r.cb):""}</small></div><div class="stock-row-actions"><button type="button" class="btn btn-soft" data-action="toggle" data-id="${esc(r.id)}" ${disabled}>${r.status==="pending"?"Concluir":"Reabrir"}</button><button type="button" class="btn btn-ghost" data-action="edit" data-id="${esc(r.id)}" ${disabled}>Editar</button><button type="button" class="btn btn-danger-outline" data-action="delete" data-id="${esc(r.id)}" ${disabled}>Excluir</button></div></div>`).join("")}</div>`:""}</article>`;
  }).join(""):`<div class="stock-empty">${ready?"Nenhum registro para os filtros selecionados.":account?"Aguardando dados do Firebase.":"Entre com Google para acessar seus registros."}</div>`;
  controls();
}
function applyStatus(text,ok){ready=!!ok;$("stockSync").textContent=text;$("stockSync").dataset.ready=String(ready);render();}
async function action(fn,success,after){if(!ready||busy||!api)return;const current=epoch;busy=true;render();message("Salvando…");try{await fn();if(current!==epoch)return;if(after)after();message(success);}catch(err){if(current===epoch)message("Não foi possível salvar: "+(err.message||err),true);}finally{if(current===epoch){busy=false;render();}}}
function formData(){const value=Object.fromEntries(new FormData(form));const result={type:value.type,date:value.date,ci:value.ci.trim(),cb:value.cb.trim(),name:value.name.trim(),qty:Number(value.qty),unit:value.unit};if(!result.name||!result.ci||!value.qty.trim()||!Number.isFinite(result.qty))throw new Error("Informe CI, nome e quantidade.");return result;}
form.addEventListener("submit",e=>{e.preventDefault();if(!form.reportValidity()||!ready||busy)return;try{const data=formData(),currentEdit=edit;action(()=>api.save(data,currentEdit),"Registro salvo na nuvem.",()=>resetForm(data.type));}catch(err){message(err.message,true);}});
fields.ci.addEventListener("change",()=>{if(edit)return;const found=[...rows].sort(byDate).find(r=>r.ci===fields.ci.value.trim());if(!found)return;const missingName=!fields.name.value.trim();if(missingName)fields.name.value=found.name;if(!fields.cb.value.trim())fields.cb.value=found.cb||"";if(missingName&&fields.unit.value==="un")fields.unit.value=found.unit;});
$("stockCancel").addEventListener("click",()=>{resetForm(selectedType);message("");});
root.querySelector(".stock-cards").addEventListener("click",e=>{const card=e.target.closest("[data-type]");if(!card)return;selectedType=selectedType===card.dataset.type?"all":card.dataset.type;if(!edit&&selectedType!=="all")fields.type.value=selectedType;$("stockFrom").value=period.from;$("stockTo").value=period.to;render();});
$("stockTypeFilter").addEventListener("change",e=>{selectedType=e.target.value;render();});
for(const id of ["stockStatusFilter","stockFrom","stockTo","stockSearch"])$(id).addEventListener(id==="stockSearch"?"input":"change",render);
$("stockCurrentFilters").addEventListener("click",()=>{$("stockFrom").value=period.from;$("stockTo").value=period.to;render();});
$("stockClearFilters").addEventListener("click",()=>{selectedType="all";$("stockStatusFilter").value="all";$("stockFrom").value=$("stockTo").value=$("stockSearch").value="";render();});
$("stockCycleMonth").addEventListener("change",e=>{try{setMonth(e.target.value);}catch(err){e.target.value=period.month;reportMessage(err.message,true);}});
$("stockReportDetailed").addEventListener("change",()=>reportMessage(""));
$("stockList").addEventListener("click",e=>{
  const btn=e.target.closest("[data-action]");if(!btn)return;
  if(btn.dataset.action==="details"){const key=btn.dataset.key;expanded.has(key)?expanded.delete(key):expanded.add(key);render();return;}
  if(!ready||busy)return;const row=rows.find(r=>r.id===btn.dataset.id);if(!row)return;
  if(btn.dataset.action==="edit"){edit={id:row.id,revision:row.revision};for(const key of ["type","date","ci","cb","name","qty","unit"])fields[key].value=row[key]??"";$("stockFormTitle").textContent="Editar lançamento";$("stockSave").textContent="Salvar alterações";$("stockCancel").hidden=false;message("");form.scrollIntoView({behavior:"smooth",block:"start"});fields.name.focus({preventScroll:true});}
  else if(btn.dataset.action==="toggle"){const done=row.status==="pending";action(()=>api.setStatus(row.id,row.revision,done?"done":"pending"),done?"Lançamento concluído.":"Lançamento reaberto.",()=>{if(edit?.id===row.id)resetForm(row.type);});}
  else if(btn.dataset.action==="delete"&&confirm("Excluir o lançamento de "+row.ci+" em "+formatDate(row.date)+"? A quantidade consolidada será recalculada."))action(()=>api.remove(row.id,row.revision),"Lançamento excluído.",()=>{if(edit?.id===row.id)resetForm(row.type);});
});
function download(data,type,filename){const url=URL.createObjectURL(new Blob([data],{type})),a=document.createElement("a");a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
root.querySelector(".stock-report-grid").addEventListener("click",async e=>{
  const btn=e.target.closest("[data-report]");if(!btn||!ready||busy)return;
  const type=btn.dataset.type,detailed=$("stockReportDetailed").checked,current=epoch,doc=report(rows,type,period,detailed),label=TYPES[type],suffix=type==="damage"?"AVARIA":"USO_E_CONSUMO",base="BAIXAS_"+suffix+"_"+period.from+"_A_"+period.to;
  try{
    if(btn.dataset.report==="copy"){await navigator.clipboard.writeText(doc.text);if(current===epoch)reportMessage(label+": relatório TXT copiado.");}
    else if(btn.dataset.report==="txt"){download(doc.text,"text/plain;charset=utf-8",base+".txt");reportMessage(label+": TXT exportado.");}
    else if(btn.dataset.report==="pdf"){download(makePdf(doc),"application/pdf",base+".pdf");reportMessage(label+": PDF exportado.");}
  }catch(err){if(current===epoch)reportMessage("Falha ao exportar ou copiar. "+(btn.dataset.report==="copy"?"Use Baixar TXT.":err.message),true);}
});
const csvCell=v=>{let text=String(v??"");if(/^[\s]*[=+\-@]/.test(text))text="'"+text;return '"'+text.replace(/"/g,'""')+'"';};
$("stockExport").addEventListener("click",()=>{const data=filtered(),header=["Tipo","Data","CI","CB","Produto","Quantidade da baixa","Unidade","Situação","Concluído em"];const csv=[header,...data.map(r=>[TYPES[r.type],formatDate(r.date),r.ci,r.cb,r.name,core.formatQty(r.qty),UNITS[r.unit]||r.unit,STATUS[r.status],r.completedAt?new Date(r.completedAt).toLocaleString("pt-BR"):""])].map(row=>row.map(csvCell).join(";")).join("\r\n");download("\uFEFF"+csv,"text/csv;charset=utf-8","BAIXAS_ESTOQUE_"+localDate()+".csv");message("CSV de lançamentos exportado.");});
window.StockControl={setAccount(uid,service){epoch++;account=uid;api=service;rows=[];busy=false;ready=false;selectedType="all";expanded.clear();$("stockStatusFilter").value="all";$("stockSearch").value="";$("stockReportDetailed").checked=false;resetForm();message("");setMonth(activeMonth());applyStatus(uid?"Carregando estoque…":"Aguardando login",false);},receive(uid,data,confirmed,text){if(uid!==account)return;rows=data.filter(r=>TYPES[r.type]&&STATUS[r.status]);applyStatus(text,confirmed);}};
resetForm();setMonth(activeMonth());
})();
