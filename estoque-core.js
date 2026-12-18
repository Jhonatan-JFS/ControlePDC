(function(root,factory){
  const value=factory();
  if(typeof module==="object"&&module.exports)module.exports=value;
  else root.StockCore=value;
})(typeof globalThis!=="undefined"?globalThis:this,()=>{
"use strict";
const TYPES={damage:"Avaria",consumption:"Uso e consumo"};
const UNITS={un:"un",kg:"kg",m:"m",pct:"pct",cx:"cx",l:"L",outro:"outro"};
const STATUS={pending:"Pendente",done:"Concluído"};
const pad=x=>String(x).padStart(2,"0");
const localDate=(d=new Date())=>d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());
const formatDate=v=>/^\d{4}-\d{2}-\d{2}$/.test(v||"")?v.split("-").reverse().join("/"):v||"—";
const formatQty=v=>Number(v).toLocaleString("pt-BR",{maximumFractionDigits:3});
function activeMonth(date=new Date()){
  const month=new Date(date.getFullYear(),date.getMonth()+(date.getDate()>20?1:0),1);
  return month.getFullYear()+"-"+pad(month.getMonth()+1);
}
function cycle(month){
  if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month||""))throw new Error("Selecione um mês de fechamento válido.");
  const [year,m]=month.split("-").map(Number);
  const previous=new Date(year,m-2,21);
  return {from:localDate(previous),to:month+"-20",month};
}
function byDate(a,b){return String(b.date).localeCompare(String(a.date))||String(b.createdAt||"").localeCompare(String(a.createdAt||""))||String(b.id||"").localeCompare(String(a.id||""));}
function between(records,period){return records.filter(r=>r.date>=period.from&&r.date<=period.to);}
function consolidate(records){
  const map=new Map();
  for(const record of [...records].sort(byDate)){
    const key=record.type+":"+record.ci;
    if(!map.has(key))map.set(key,{key,type:record.type,ci:record.ci,name:record.name,cbs:new Set(),milli:new Map(),records:[],pending:0});
    const item=map.get(key);
    if(record.cb)item.cbs.add(record.cb);
    item.milli.set(record.unit,(item.milli.get(record.unit)||0)+Math.round(Number(record.qty)*1000));
    item.records.push(record);if(record.status==="pending")item.pending++;
  }
  return [...map.values()].map(({milli,cbs,...group})=>({...group,cbs:[...cbs],totals:[...milli.entries()].map(([unit,quantity])=>({unit,qty:quantity/1000}))})).sort((a,b)=>a.type.localeCompare(b.type)||byDate(a.records[0],b.records[0])||a.ci.localeCompare(b.ci,"pt-BR",{numeric:true}));
}
const quantity=(qty,unit)=>formatQty(qty)+" "+(UNITS[unit]||unit);
const totals=group=>group.totals.map(t=>quantity(t.qty,t.unit)).join(" + ");
function report(records,type,period,detailed=false){
  const groups=consolidate(between(records,period).filter(r=>r.type===type)).sort((a,b)=>a.ci.localeCompare(b.ci,"pt-BR",{numeric:true})||a.name.localeCompare(b.name,"pt-BR"));
  const title="BAIXAS DE ESTOQUE — "+TYPES[type].toUpperCase();
  const periodText="Período: "+formatDate(period.from)+" a "+formatDate(period.to);
  const summary=groups.length+" CI(s) | "+groups.reduce((n,g)=>n+g.records.length,0)+" lançamento(s)";
  const lines=groups.map(g=>[
    g.ci+" - "+g.name,
    ...(g.cbs.length?["CB: "+g.cbs.join(" / ")]:[]),
    "Quantidade: "+totals(g),
    ...(detailed?g.records.map(r=>"  "+formatDate(r.date)+" — "+quantity(r.qty,r.unit)+" — "+(STATUS[r.status]||r.status)+(r.name!==g.name?" — "+r.name:"")+(r.cb&&g.cbs.length>1?" — CB: "+r.cb:"")):[])
  ].join("\n"));
  return {title,periodText,summary,groups,text:[title,periodText,summary,"",lines.length?lines.join("\n\n"):"Nenhum registro neste período.",""].join("\n"),detailed};
}
const CP1252={"€":128,"‚":130,"ƒ":131,"„":132,"…":133,"†":134,"‡":135,"ˆ":136,"‰":137,"Š":138,"‹":139,"Œ":140,"Ž":142,"‘":145,"’":146,"“":147,"”":148,"•":149,"–":150,"—":151,"˜":152,"™":153,"š":154,"›":155,"œ":156,"ž":158,"Ÿ":159};
const pdfByte=ch=>{const code=ch.codePointAt(0);return CP1252[ch]??(code>=32&&code<=255?code:63);};
const pdfHex=value=>"<"+Array.from(String(value).normalize("NFC")).map(ch=>pdfByte(ch).toString(16).padStart(2,"0")).join("")+">";
const FONT_WIDTHS=[[556,556,556,556,556,556,556,556,556,556,556,556,556,556,556,556,556,556,556,556,556,556,556,556,556,556,556,556,556,556,556,556,278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584,278,278,556,278,278,278,278,278,278,278,278,278,278,278,556,278,556,556,278,278,278,278,278,278,278,278,278,278,278,278,556,278,278,278,333,556,556,556,556,260,556,333,737,370,556,584,333,737,333,400,584,333,333,333,556,537,278,333,333,365,556,834,834,834,611,667,667,667,667,667,667,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,500,556,556,556,556,278,278,278,278,556,556,556,556,556,556,556,584,611,556,556,556,556,500,556,500],[611,611,611,611,611,611,611,611,611,611,611,611,611,611,611,611,611,611,611,611,611,611,611,611,611,611,611,611,611,611,611,611,278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584,278,278,611,278,278,278,278,278,278,278,278,278,278,278,611,278,611,611,278,278,278,278,278,278,278,278,278,278,278,278,611,278,278,278,333,556,556,556,556,280,556,333,737,370,556,584,333,737,333,400,584,333,333,333,611,556,278,333,333,365,556,834,834,834,611,722,722,722,722,722,722,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,556,556,556,556,556,278,278,278,278,611,611,611,611,611,611,611,584,611,611,611,611,611,556,611,556]];
const textWidth=(text,size,bold)=>Array.from(String(text).normalize("NFC")).reduce((n,ch)=>n+(FONT_WIDTHS[bold?1:0][pdfByte(ch)]||600)*size/1000,0);
function wrap(text,maxWidth,size,bold=false){
  const words=String(text).replace(/[\r\n\t]+/g," ").split(/\s+/).filter(Boolean),out=[];let line="";
  for(let word of words){
    if(line&&textWidth(line+" "+word,size,bold)>maxWidth){out.push(line);line="";}
    while(textWidth(word,size,bold)>maxWidth){
      let chunk="";const chars=Array.from(word);
      while(chars.length&&textWidth(chunk+chars[0],size,bold)<=maxWidth)chunk+=chars.shift();
      if(!chunk)chunk=chars.shift()||"";
      out.push(chunk);word=chars.join("");
    }
    if(word)line+=(line?" ":"")+word;
  }
  if(line)out.push(line);return out.length?out:[""];
}
function makePdf(report){
  const W=595.28,H=841.89,L=42,R=553,TOP=800,BOTTOM=55;
  let pages=[],ops=[],y=TOP;
  function text(x,py,size,value,bold=false,color="0.10 0.15 0.22"){ops.push("BT /"+(bold?"F2":"F1")+" "+size+" Tf "+color+" rg 1 0 0 1 "+x+" "+py+" Tm "+pdfHex(value)+" Tj ET");}
  function line(x1,y1,x2,y2,color="0.78 0.82 0.87"){ops.push(color+" RG 0.5 w "+x1+" "+y1+" m "+x2+" "+y2+" l S");}
  function start(){
    ops=[];y=TOP;
    text(L,y,17,report.title,true);y-=22;
    text(L,y,10,report.periodText);y-=15;
    text(L,y,10,report.summary);y-=17;
    line(L,y,R,y);y-=22;
  }
  function finish(){pages.push(ops);}
  function ensure(h){if(y-h<BOTTOM){finish();start();}}
  start();
  if(!report.groups.length){text(L,y,12,"Nenhum registro neste período.");y-=20;}
  for(const g of report.groups){
    const nameLines=wrap(g.ci+" - "+g.name,R-L-4,12,true);
    const cbLines=g.cbs.length?wrap("CB: "+g.cbs.join(" / "),R-L-4,10):[];
    const totalLines=wrap("Quantidade total: "+totals(g),R-L-4,12,true);
    const firstHeight=(nameLines.length+totalLines.length)*15+cbLines.length*13+10;
    ensure(Math.min(firstHeight,180));
    for(const t of nameLines){ensure(18);text(L,y,12,t,true);y-=15;}
    for(const t of cbLines){ensure(16);text(L,y,10,t);y-=13;}
    for(const t of totalLines){ensure(18);text(L,y,12,t,true,"0.08 0.29 0.44");y-=15;}
    if(report.detailed){
      for(const r of g.records){
        const detail=formatDate(r.date)+"  |  "+quantity(r.qty,r.unit)+"  |  "+(STATUS[r.status]||r.status)+(r.name!==g.name?"  |  "+r.name:"")+(r.cb&&g.cbs.length>1?"  |  CB: "+r.cb:"");
        for(const t of wrap(detail,R-L-16,10)){ensure(15);text(L+12,y,10,t,false,"0.27 0.32 0.39");y-=13;}
      }
    }
    ensure(12);y-=4;line(L,y,R,y);y-=15;
  }
  finish();
  const objs=[null,"<< /Type /Catalog /Pages 2 0 R >>","", "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>","<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>"];
  const ids=[];
  for(let i=0;i<pages.length;i++){
    const pageId=objs.length,contentId=pageId+1;ids.push(pageId+" 0 R");
    objs.push("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 "+W+" "+H+"] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents "+contentId+" 0 R >>");
    const footer="BT /F1 9 Tf 0.36 0.43 0.52 rg 1 0 0 1 "+L+" 29 Tm "+pdfHex("Controle PDC  |  Página "+(i+1)+" de "+pages.length)+" Tj ET";
    const stream=pages[i].join("\n")+"\n"+footer+"\n";
    objs.push("<< /Length "+stream.length+" >>\nstream\n"+stream+"endstream");
  }
  objs[2]="<< /Type /Pages /Count "+pages.length+" /Kids ["+ids.join(" ")+"] >>";
  let output="%PDF-1.4\n",offsets=[0];
  for(let i=1;i<objs.length;i++){offsets[i]=output.length;output+=i+" 0 obj\n"+objs[i]+"\nendobj\n";}
  const xref=output.length;output+="xref\n0 "+objs.length+"\n0000000000 65535 f \n";
  for(let i=1;i<objs.length;i++)output+=String(offsets[i]).padStart(10,"0")+" 00000 n \n";
  output+="trailer\n<< /Size "+objs.length+" /Root 1 0 R >>\nstartxref\n"+xref+"\n%%EOF\n";
  return new TextEncoder().encode(output);
}
return {TYPES,UNITS,STATUS,localDate,formatDate,formatQty,activeMonth,cycle,between,consolidate,quantity,totals,report,makePdf,byDate};
});
