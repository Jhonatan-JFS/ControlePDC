/* Gerador de modelos da aba Telegram; replica os campos de Solicitações,
   integrando o fluxo de supervisão do Controle PDC. */
(() => {
 "use strict";
 const categories=[
  {name:"Cadastros",ids:["cadastro","cadastroNFe","grade"]},
  {name:"Códigos e Identificação",ids:["cb","ean"]},
  {name:"Preços e Custos",ids:["preco","verificarPreco","custo"]},
  {name:"Grades e Unidades",ids:["desmembrar"]},
  {name:"Promoções e Validades",ids:["promoEntrar","promoSair","validadeAdd","validadeRemove"]},
  {name:"Dados do Produto",ids:["nome"]},
  {name:"Solicitações de materiais",ids:["matBobinas","matTintas","matPapeis","matAvulso"]},
  {name:"Usuários",ids:["tabletUser"]}
 ];
 const catalog={
  cadastro:{name:"Cadastro de Produto",multi:true,cat:"new"},
  cadastroNFe:{name:"Cadastro com NF-e",multi:true,cat:"new"},
  grade:{name:"Cadastro em Grade",multi:true,cat:"new"},
  cb:{name:"Atualização de CB",multi:true,cat:"other"},
  ean:{name:"Adicionar CI ou CB no EAN",cat:"other"},
  preco:{name:"Ajuste de Preço",cat:"other"},
  verificarPreco:{name:"Verificação de Preço",cat:"other"},
  custo:{name:"Adicionar Valor de Custo",cat:"other"},
  desmembrar:{name:"Desmembramento em Grade",multi:true,cat:"other"},
  promoEntrar:{name:"Entrada de Promoção",multi:true,cat:"promo"},
  promoSair:{name:"Retirada de Promoção",multi:true,cat:"promo"},
  validadeAdd:{name:"Adição de Validade",multi:true,cat:"promo"},
  validadeRemove:{name:"Remoção de Validade",multi:true,cat:"promo"},
  nome:{name:"Alteração de Nomenclatura",cat:"other"},
  matBobinas:{name:"Bobinas e Ribbons",multi:true,cat:"other"},matTintas:{name:"Tintas",multi:true,cat:"other"},matPapeis:{name:"Papéis",multi:true,cat:"other"},matAvulso:{name:"Compras avulsas",multi:true,cat:"other"},
  tabletUser:{name:"Cadastros de Usuários",multi:true,cat:"other"}
 };
 const models=categories.flatMap(cat=>cat.ids.map(id=>({id,name:catalog[id].name,category:cat.name,multi:!!catalog[id].multi,pdcCategory:catalog[id].cat})));
 const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const val=s=>String(s??"").trim();
 const materialIds=new Set(["matBobinas","matTintas","matPapeis","matAvulso"]);
 const isMaterial=id=>materialIds.has(id);
 const isTablet=id=>id==="tabletUser";
 const requestKind=id=>isTablet(id)?"tablet":isMaterial(id)?"material":"product";
 const isIndependent=id=>requestKind(id)!=="product";
 const defaults=id=>({category:catalog[id]?.cat||"other",eanMode:"CI",unit:"Un",userAction:"cadastro",rows:[{}],date:"",memo:""});
 const rows=(id,d)=>catalog[id]?.multi?(d.rows||[{}]):[d];
 const code=r=>val(r.ci||r.cb);

 const supplies={
  matBobinas:{"Gôndolas":["rolo","rolos"],"Etiquetas":["rolo","rolos"],"Térmica comum":["rolo","rolos"],"Máquina de ponto":["rolo","rolos"],"Balança":["rolo","rolos"],"Ribbons":["un.","un."]},
  matPapeis:{"A4 comum":["resma","resmas"],"Fotográfico":["pacote","pacotes"],"Adesivo":["pacote","pacotes"]},
  matTintas:{"Preto":["un.","un."],"Ciano":["un.","un."],"Magenta":["un.","un."],"Amarelo":["un.","un."]}
 };
 const materialTitles={matBobinas:"SOLICITAÇÃO DE BOBINAS E RIBBONS",matTintas:"SOLICITAÇÃO DE TINTAS",matPapeis:"SOLICITAÇÃO DE PAPÉIS",matAvulso:"SOLICITAÇÃO DE COMPRAS"};
 const whole=(x,min)=>/^\d+$/.test(val(x))&&Number.isSafeInteger(Number(x))&&Number(x)>=min;
 function materialRow(id,r){
   const name=val(r.material),n=Number(r.qty);
   if(!name||!whole(r.qty,1))return "";
   const units=supplies[id]?.[name]||["un.","un."];
   const available=Number(r.available);
   return "• "+name+" — "+n+" "+units[n===1?0:1]+(id==="matAvulso"?(val(r.note)?"\n  "+val(r.note):""):(whole(r.available,0)?" ("+(available===0?"sem estoque":available===1?"resta 1":"restam "+available)+")":""));
 }
 function materialMessage(id,d){
   const rs=(d.rows||[]).filter(r=>materialRow(id,r));
   if(id!=="matTintas")return materialTitles[id]+"\n\n"+rs.map(r=>materialRow(id,r)).join(id==="matAvulso"?"\n\n":"\n");
   const groups=new Map();
   for(const r of rs){const title=(r.inkType==="Alimentícia"?"Alimentícia":"Convencional")+(val(r.inkModel)?" — "+val(r.inkModel):"");if(!groups.has(title))groups.set(title,[]);groups.get(title).push(materialRow(id,r));}
   return materialTitles[id]+"\n\n"+[...groups].map(([title,lines])=>title+"\n"+lines.join("\n")).join("\n\n");
 }
 function materialValidate(id,d){
   const rs=d.rows||[];
   if(!rs.length)return "Adicione ao menos um material.";
   const keys=new Set();
   for(const r of rs){
     if(!val(r.material)||!whole(r.qty,1))return "Informe o material e uma quantidade solicitada inteira maior que zero.";
     if(id!=="matAvulso"&&(!supplies[id]?.[r.material]||!whole(r.available,0)))return "Selecione o material e informe a quantidade disponível (zero é permitido).";
     if(id==="matTintas"&&(!["Convencional","Alimentícia"].includes(r.inkType)||(!val(r.inkModel)&&r.inkType==="Convencional")))return "Informe o tipo de tinta e o modelo convencional.";
     const key=[r.material,r.inkType||"",val(r.inkModel)].join("|");
     if(id!=="matAvulso"&&keys.has(key))return "Material repetido. Reúna as quantidades em uma única linha.";
     keys.add(key);
   }return "";
 }
 function materialForm(id,d){
   const input=(r,i,key,label,number=false)=>'<label class="req-field">'+esc(label)+'<input data-tg-row="'+i+'" data-tg-key="'+key+'" value="'+esc(r[key]??"")+'"'+(number?' type="number" min="'+(key==="available"?0:1)+'" step="1"':'')+' autocomplete="off"></label>';
   const choice=(r,i,key,label,options)=>'<label class="req-field">'+esc(label)+'<select data-tg-row="'+i+'" data-tg-key="'+key+'"><option value="">Selecione…</option>'+options.map(x=>'<option value="'+esc(x)+'"'+(r[key]===x?' selected':'')+'>'+esc(x)+'</option>').join("")+'</select></label>';
   return '<div class="req-form-heading"><div><small>SOLICITAÇÕES DE MATERIAIS</small><h3>'+esc(catalog[id].name)+'</h3></div><button type="button" id="tgClearDraft" class="btn btn-ghost btn-small">Limpar</button></div>'+
   d.rows.map((r,i)=>'<div class="req-product-row"><div class="req-product-head"><b>Item '+(i+1)+'</b>'+(d.rows.length>1?'<button type="button" data-tg-remove-row="'+i+'" class="btn btn-link">Remover</button>':'')+'</div><div class="req-fields">'+
   (id==="matTintas"?choice(r,i,"inkType","Tipo de tinta",["Convencional","Alimentícia"])+input(r,i,"inkModel","Modelo (obrigatório para convencional)"):"")+
   (id==="matAvulso"?input(r,i,"material","Material ou equipamento"):choice(r,i,"material",id==="matTintas"?"Cor":"Material",Object.keys(supplies[id])))+
   (id==="matAvulso"?"":input(r,i,"available","Disponível atualmente",true))+input(r,i,"qty","Quantidade solicitada",true)+(id==="matAvulso"?input(r,i,"note","Observação (opcional)"):"")+'</div></div>').join("")+
   '<button type="button" id="tgAddRow" class="btn btn-soft btn-small req-add">＋ Adicionar material</button>';
 }


 function tabletMessage(d){
   const action=d.userAction||"cadastro",altering=action==="alteracao";
   const heading={cadastro:"Por favor, cadastrar os usuários abaixo nos tablets:",alteracao:"Por favor, alterar os usuários abaixo nos tablets:",remocao:"Por favor, remover os usuários abaixo dos tablets:"}[action]||"";
   const lines=(d.rows||[]).filter(r=>val(r.name)).map(r=>{
     const current="Nome: "+val(r.name)+(val(r.userCode)?"\nUsuário: "+val(r.userCode):"");
     return current+(altering?(val(r.newName)?"\nNovo nome: "+val(r.newName):"")+(val(r.newUserCode)?"\nNovo usuário: "+val(r.newUserCode):""):"");
   });
   return heading+"\n\n"+lines.join("\n\n");
 }
 function tabletValidate(d){
   const action=d.userAction||"cadastro";
   if(!["cadastro","alteracao","remocao"].includes(action))return "Selecione a operação.";
   if(!Array.isArray(d.rows)||!d.rows.length||d.rows.some(r=>!val(r.name)))return "Informe o nome de cada usuário.";
   if(action==="alteracao"&&d.rows.some(r=>!val(r.newName)&&!val(r.newUserCode)))return "Informe o novo nome ou novo usuário para cada alteração.";
   return "";
 }
 function tabletForm(d){
   const action=d.userAction||"cadastro",altering=action==="alteracao";
   return '<div class="req-form-heading"><div><small>USUÁRIOS DOS TABLETS</small><h3>Cadastros de Usuários</h3></div><button type="button" id="tgClearDraft" class="btn btn-ghost btn-small">Limpar</button></div><div class="req-fields">'+select({...d,userAction:action},"userAction","Operação",[["cadastro","Cadastro"],["alteracao","Alteração"],["remocao","Remoção"]])+'</div>'+
   (d.rows||[{}]).map((r,i)=>'<div class="req-product-row"><div class="req-product-head"><b>Usuário '+(i+1)+'</b>'+(d.rows.length>1?'<button type="button" data-tg-remove-row="'+i+'" class="btn btn-link">Remover</button>':'')+'</div><div class="req-fields">'+rowField(d,i,"name",altering?"Nome atual":"Nome")+rowField(d,i,"userCode","Usuário / código (opcional)")+(altering?rowField(d,i,"newName","Novo nome (se mudar)")+rowField(d,i,"newUserCode","Novo usuário / código (se mudar)"):"")+'</div></div>').join("")+
   '<button type="button" id="tgAddRow" class="btn btn-soft btn-small req-add">＋ Adicionar usuário</button>';
 }
 function formatMoney(s){
  const raw=val(s).replace(/^R\$\s*/,"").replace(/\s/g,"");
  if(!raw)return "";
  const n=Number(raw.includes(",")?raw.replace(/\./g,"").replace(",","."):raw);
  return Number.isFinite(n)&&n>=0?n.toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2}):null;
 }
 function dateValue(s){return window.SolicitacaoDatas.validity(s);}
 function rowMessage(id,d,r){
  const ci=val(r.ci),cb=val(r.cb),name=val(r.name),line=ci?(ci+(name?" - "+name:"")):name;
  const withCB=(first,barcode=cb)=>first+(barcode?"\nCB: "+barcode:"");
  const qty=val(d.qty);
  switch(id){
   case "cadastro":return withCB(name);
   case "grade":return withCB(line);
   case "cadastroNFe":{
    const description=val(r.name),barcode=val(r.cb),sale=val(r.sale);
    return description+(barcode?"\nCB: "+barcode:"")+(sale?"\nVenda: "+(formatMoney(sale)||sale):"");
   }
   case "cb":return withCB(line,val(r.newCB));
   case "desmembrar":return withCB(line+(qty?" - "+qty:""));
   case "promoEntrar":return withCB(line)+(dateValue(r.date)?"\nValidade: "+dateValue(r.date):"");
   case "promoSair":return withCB(line);
   case "validadeAdd":return withCB(line)+(dateValue(r.date)?"\nValidade: "+dateValue(r.date):"");
   case "validadeRemove":return withCB(line);
   case "ean":return withCB(line);
   case "nome":return withCB("CI - "+ci+"\n\nDE:\n"+val(r.oldName)+"\n\nPARA:\n"+val(r.newName));
   case "preco":case "verificarPreco":{
    const cost=formatMoney(r.cost),sale=formatMoney(r.sale);
    const heading=(id==="verificarPreco"||(!cost&&!sale))?"Por favor, verificar o preço:":"Por favor, ajustar o preço:";
    return heading+"\n"+withCB(line)+(cost&&id!=="verificarPreco"?"\nCusto: "+cost:"")+(sale&&id!=="verificarPreco"?"\nVenda: "+sale:"")+(r.memo?"\n"+r.memo:"");
   }
   case "custo":return "Por favor, adicionar o valor de custo:\n"+withCB(line)+"\nCusto: "+(formatMoney(r.cost)||"");
   default:return "";
  }
 }
 function message(id,d){
  if(isTablet(id))return tabletMessage(d);
  if(isMaterial(id))return materialMessage(id,d);
  const text=rows(id,d).filter(r=>["cadastro","cadastroNFe"].includes(id)?val(r.name):code(r)).map(r=>rowMessage(id,d,r)).filter(Boolean);
  // Separação aprovada: uma linha em branco entre produtos, sem separar CI e CB.
  switch(id){
   case "cadastro":return "Por favor, cadastrar:\n"+text.join("\n\n");
   case "cadastroNFe":return "Por favor, cadastrar:\nEmpresa "+val(d.company)+"; NF-e: "+val(d.nfeNumber)+"; Série: "+val(d.nfeSeries)+".\n"+text.join("\n\n");
   case "grade":return "Por favor, cadastrar na grade do CI "+val(d.rootCI)+" - "+val(d.rootName)+".\n"+text.join("\n\n");
   case "cb":return "Por favor, atualizar CB:\n"+text.join("\n\n");
   case "desmembrar":return "Por favor, desmembrar em "+(d.unit==="Personalizado"?val(d.customUnit):d.unit)+(val(d.qty)?" ("+val(d.qty)+")":"")+":\n"+text.join("\n────────\n");
   case "promoEntrar":{
     // Quantidade no cabeçalho. Quantidades diferentes geram blocos na ordem original.
     const validRows=rows(id,d).filter(r=>code(r)),blocks=[];
     for(const r of validRows){
       const quantity=val(r.qty),last=blocks[blocks.length-1];
       if(last&&last.quantity===quantity)last.products.push(rowMessage(id,d,r));
       else blocks.push({quantity,products:[rowMessage(id,d,r)]});
     }
     return blocks.map(b=>"Por favor, colocar em Promoção"+(b.quantity?" - "+b.quantity:"")+":\n"+
       b.products.join("\n\n")).join("\n\n");
    }
   case "promoSair":return "Por favor, retirar a Promoção:\n"+text.join("\n\n");
   case "validadeAdd":return "Por favor, colocar em Promoção:\n"+text.join("\n\n");
   case "validadeRemove":return "Por favor, retirar a Promoção:\n"+text.join("\n\n");
   case "ean":return "Por favor, adicionar o "+(d.eanMode||"CI")+" no EAN:\n"+(text[0]||"");
   case "nome":return "Por favor, alterar nomenclatura:\n"+(text[0]||"");
   default:return text[0]||"";
  }
 }
 function validate(id,d){
  if(isTablet(id))return tabletValidate(d);
  if(isMaterial(id))return materialValidate(id,d);
  if(!catalog[id])return "Modelo desconhecido.";
  if(id==="cadastro"){
    if(!Array.isArray(d.rows)||!d.rows.length||d.rows.some(r=>!val(r.name)))return "Informe o nome de cada produto ou remova as linhas vazias.";
    return "";
  }
  if(id==="cadastroNFe"){
    if(!val(d.company))return "Informe o nome da empresa.";
    if(!val(d.nfeNumber))return "Informe o número da nota fiscal (NF-e).";
    if(!val(d.nfeSeries))return "Informe a série da NF-e.";
    if(!Array.isArray(d.rows)||!d.rows.length||d.rows.some(r=>!val(r.name)))return "Informe o nome de cada produto ou remova as linhas vazias.";
    if(d.rows.some(r=>val(r.sale)&&formatMoney(r.sale)===null))return "Verifique os valores de venda: use números positivos.";
    return "";
  }
  const all=rows(id,d),filled=all.filter(r=>code(r));
  if(!filled.length)return "Informe o CI ou CB de pelo menos um produto.";
  if(catalog[id].multi && all.some(r=>!code(r)))return "Complete ou remova as linhas de produtos vazias.";
  if(id==="grade"&&(!val(d.rootCI)||!val(d.rootName)))return "Informe CI principal e nome da grade.";
  if(id==="ean"&&(!val(d.ci)||!val(d.name)))return "Informe CI e nome do produto.";
  if(id==="ean"&&d.eanMode==="CB"&&!val(d.cb))return "Informe o CB a adicionar no EAN.";
  if(id==="cb"&&all.some(r=>!val(r.ci)||!val(r.newCB)))return "Informe o CI e o novo CB de cada produto.";
  if(id==="nome"&&(!val(d.ci)||!val(d.oldName)||!val(d.newName)))return "Informe CI, nome atual e novo nome.";
  for(const r of all){
    if((r.cost&&formatMoney(r.cost)===null)||(r.sale&&formatMoney(r.sale)===null))return "Verifique os valores: use números positivos.";
    if(val(r.date)&&dateValue(r.date)===null)return "Validade inválida. Informe DD/MM/AAAA ou MÊS/AAAA (ex.: 01/12/2026 ou DEZEMBRO/2026).";
  }
  if(id==="custo"&&!val(d.cost))return "Informe o valor de custo.";
  if(id==="desmembrar"&&d.unit==="Personalizado"&&!val(d.customUnit))return "Informe a unidade personalizada.";
  return "";
 }
 function field(d,key,label,opts={}){
  return '<label class="req-field '+(opts.wide?"wide":"")+'">'+esc(label)+'<input data-tg-field="'+esc(key)+'" value="'+esc(d[key]||"")+'"'+(opts.inputmode?' inputmode="'+esc(opts.inputmode)+'"':"")+' autocomplete="off"></label>';
 }
 function rowField(d,i,key,label){
  const raw=(d.rows||[])[i]?.[key]||"",shown=key==="date"?(dateValue(raw)||raw):raw;
  return '<label class="req-field">'+esc(label)+'<input data-tg-row="'+i+'" data-tg-key="'+esc(key)+'" value="'+esc(shown)+'"'+(key==="date"?' data-validity-input="true" placeholder="01/12/2026 ou DEZEMBRO/2026"':'')+' autocomplete="off"></label>';
 }
 function select(d,key,label,choices){
  return '<label class="req-field">'+esc(label)+'<select data-tg-field="'+esc(key)+'">'+choices.map(([k,name])=>'<option value="'+esc(k)+'"'+(d[key]===k?" selected":"")+'>'+esc(name)+'</option>').join("")+'</select></label>';
 }
 function form(id,d){
  if(isTablet(id))return tabletForm(d);
  if(isMaterial(id))return materialForm(id,d);
  const meta=catalog[id];if(!meta)return '<p class="req-warning">Modelo indisponível.</p>';
  let extras=select(d,"category","Categoria no Controle PDC",[["increase","Aumento"],["decrease","Redução"],["new","Novo"],["promo","Promoção"],["other","Outros"]]);
  if(id==="grade")extras+=field(d,"rootCI","CI principal")+field(d,"rootName","Nome da grade");
  if(id==="cadastroNFe")extras+=field(d,"company","Nome da empresa",{wide:true})+field(d,"nfeNumber","Número da NF-e",{inputmode:"numeric"})+field(d,"nfeSeries","Série",{inputmode:"numeric"});
  if(id==="desmembrar")extras+=select(d,"unit","Unidade",[["Un","Un."],["Metro","Metro"],["1/2 Metro","1/2 Metro"],["Personalizado","Personalizado"]])+field(d,"qty","Quantidade (opcional)")+(d.unit==="Personalizado"?field(d,"customUnit","Nome da unidade"):"");
  if(id==="ean")extras+=select(d,"eanMode","Código a adicionar no EAN",[["CI","CI"],["CB","CB"]]);
  const extra='<div class="req-fields">'+extras+'</div>';
  function rowForm(r,i){
    if(id==="cadastro"){
      return '<div class="req-product-row"><div class="req-product-head"><b>Produto '+(i+1)+'</b>'+
        (d.rows.length>1?'<button type="button" data-tg-remove-row="'+i+'" class="btn btn-link">Remover</button>':'')+
        '</div><div class="req-fields">'+rowField(d,i,"name","Nome do produto")+
        rowField(d,i,"cb","CB (opcional)")+
        '</div><div class="req-row-copy"><button type="button" data-tg-copy-row="'+i+'" class="btn btn-ghost btn-small">Copiar produto</button></div></div>';
    }
    if(id==="cadastroNFe"){
      return '<div class="req-product-row"><div class="req-product-head"><b>Produto '+(i+1)+'</b>'+
        (d.rows.length>1?'<button type="button" data-tg-remove-row="'+i+'" class="btn btn-link">Remover</button>':'')+
        '</div><div class="req-fields">'+rowField(d,i,"name","Nome do produto")+
        rowField(d,i,"cb","CB (opcional)")+
        rowField(d,i,"sale","Venda (R$) — opcional")+
        '</div><div class="req-row-copy"><button type="button" data-tg-copy-row="'+i+'" class="btn btn-ghost btn-small">Copiar produto</button></div></div>';
    }
    return '<div class="req-product-row"><div class="req-product-head"><b>Produto '+(i+1)+'</b>'+(d.rows.length>1?'<button type="button" data-tg-remove-row="'+i+'" class="btn btn-link">Remover</button>':"")+'</div><div class="req-fields">'+
       rowField(d,i,"ci","CI")+rowField(d,i,"name","Nome do produto")+(id==="cb"?"":rowField(d,i,"cb","CB (opcional)"))+
       (id==="cb"?rowField(d,i,"newCB","CB (novo código)"):"")+
       (["promoEntrar","validadeAdd"].includes(id)?rowField(d,i,"date","Validade (dia/mês/ano ou mês/ano)"):"")+
       (id==="promoEntrar"?rowField(d,i,"qty","Quantidade"):"")+
       '</div><div class="req-row-copy"><button type="button" data-tg-copy-row="'+i+'" class="btn btn-ghost btn-small">Copiar produto</button><button type="button" data-tg-copy-part="ci" data-tg-which="'+i+'" class="btn btn-link">CI</button><button type="button" data-tg-copy-part="'+(id==="cb"?"newCB":"cb")+'" data-tg-which="'+i+'" class="btn btn-link">CB</button><button type="button" data-tg-copy-part="name" data-tg-which="'+i+'" class="btn btn-link">Nome</button></div></div>';
  }
  const simple=!meta.multi?'<div class="req-fields">'+field(d,"ci","CI")+field(d,"cb","CB (opcional)")+
   field(d,"name",id==="ean"?"Nome do produto":"Nome do produto (referência)")+
   (id==="nome"?field(d,"oldName","Nome atual")+field(d,"newName","Novo nome"):"")+
   (id==="preco"?field(d,"cost","Custo (R$)",{inputmode:"decimal"})+field(d,"sale","Venda (R$)",{inputmode:"decimal"}):"")+
   (id==="custo"?field(d,"cost","Custo (R$)",{inputmode:"decimal"}):"")+
   '</div><div class="req-row-copy"><button type="button" data-tg-copy-part="ci" data-tg-which="0" class="btn btn-link">CI</button><button type="button" data-tg-copy-part="cb" data-tg-which="0" class="btn btn-link">CB</button><button type="button" data-tg-copy-part="name" data-tg-which="0" class="btn btn-link">Nome</button></div>':
   d.rows.map(rowForm).join("")+'<button type="button" id="tgAddRow" class="btn btn-soft btn-small req-add">＋ Adicionar produto</button>';
  const memo=["preco","verificarPreco"].includes(id)?'<label class="req-wide-note">Observação (opcional; texto livre)<textarea data-tg-field="memo" rows="2">'+esc(d.memo||"")+'</textarea></label>':"";
  return '<div class="req-form-heading"><div><small>MODELO SELECIONADO</small><h3>'+esc(meta.name)+'</h3></div><button type="button" class="btn btn-ghost btn-small" id="tgClearDraft">Limpar</button></div>'+(id==="cadastro"?'<p class="req-muted">Produto novo: informe o nome e, se houver, o CB. O CI será atribuído após o cadastro.</p>':"")+extra+simple+memo;
 }
 function requestEntries(id,d,submissionId,createdAt=new Date().toISOString()){
  const meta=catalog[id];if(!meta||isIndependent(id)||validate(id,d))return [];
  const model=models.find(m=>m.id===id),msg=message(id,d);
  const category=["increase","decrease","new","promo","other"].includes(d.category)?d.category:meta.cat;
  return rows(id,d).filter(r=>["cadastro","cadastroNFe"].includes(id)?val(r.name):code(r)).map((r,i)=>({
    id:submissionId+"-"+i,submissionId,position:i,modelId:id,modelName:meta.name,modelGroup:model.category,
    pdcCategory:category,ci:val(r.ci),cb:val(id==="cb"?r.newCB:r.cb),
    name:val(id==="nome"?r.newName:r.name||r.newName||r.oldName),
    cost:formatMoney(r.cost)||"",sale:formatMoney(r.sale)||"",note:val(r.memo||d.memo),
    validity:dateValue(r.date)||"",fields:JSON.parse(JSON.stringify({...d,item:r})),
    message:msg,originalLine:rowMessage(id,d,r)||msg,createdAt,
    status:"awaiting",reviewedAt:"",reason:"",pdcItemId:null,origin:"telegram-solicitacoes"
  }));
 }
 window.TelegramTemplates={models,categories,defaults,form,message,validate,rowMessage,formatMoney,dateValue,requestEntries,isMaterial,isTablet,requestKind,isIndependent};
})();
