(function customEditor(){
"use strict";
const root=document.getElementById("printingPage"),core=window.PDCPrintingCore;
if(!root||!core)return;
const fixed=root.querySelector(".pr-layout");if(!fixed)return;
const {bars,encode,patterns,validCB,esc,paddedCode,padLength}=core;
const visibleCode=i=>String(i.cb??"");
const codeValue=i=>paddedCode(visibleCode(i),i.padZeros,i.padLength);
const tabs=document.createElement("div");tabs.className="pc-tabs";tabs.innerHTML='<button type="button" class="btn btn-soft" data-pc-tab="fixed" aria-pressed="true">Modelos padrão</button><button type="button" class="btn btn-soft" data-pc-tab="free" aria-pressed="false">Editor personalizado</button>';
fixed.before(tabs);
const panel=document.createElement("section");panel.id="pcEditor";panel.hidden=true;fixed.after(panel);
const style=document.createElement("style");style.textContent=`
#printingPage .pc-tabs{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 14px}
#printingPage .pc-tabs [aria-pressed=true]{background:#244b70;border-color:#77b8e6;color:#fff}
#printingPage [hidden]{display:none!important}
#pcEditor .pc-card{background:#131e2a;border:1px solid #364b60;border-radius:12px;padding:14px;min-width:0}
#pcEditor .pc-grid{display:grid;grid-template-columns:minmax(220px,250px) minmax(0,1fr) minmax(200px,240px);gap:12px;align-items:start}
#pcEditor .pc-card h3{margin:0 0 10px;font-size:14px}
#pcEditor .pc-toolbox{min-width:0}
#pcEditor .pc-tools,#pcEditor .pc-actions{display:flex;gap:6px;flex-wrap:wrap;margin:8px 0}
#pcEditor .pc-tools{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;min-width:0;margin:8px 0 18px}
#pcEditor .pc-tools button.btn{display:flex;align-items:center;justify-content:center;width:100%;min-width:0;max-width:100%;min-height:46px;height:auto;padding:8px 5px;box-sizing:border-box;white-space:normal;overflow-wrap:anywhere;word-break:normal;text-align:center;line-height:1.25;font-size:12px;font-weight:600;margin:0}
#pcEditor .pc-tools button:last-child{grid-column:1/-1}
#pcEditor .pc-toolbox #pcLayers{min-width:0}
#pcEditor .pc-layer>*{min-width:0;overflow-wrap:anywhere}
#pcEditor .pc-fields{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:10px 0}
#pcEditor .pc-wide{grid-column:1/-1}
#pcEditor select,#pcEditor textarea{width:100%;background:#101d2b;color:#ecf5ff;border:1px solid #40586f;border-radius:8px;padding:8px;box-sizing:border-box}
#pcEditor .pc-canvas{padding:16px 10px;background:#090f16;border:1px solid #34475c;border-radius:10px;margin-top:10px;min-height:120px;display:grid;place-items:center;overflow:hidden}
#pcEditor .pc-canvas svg{display:block;width:100%;max-height:65vh;touch-action:none;background:#fff;user-select:none}
#pcEditor .pc-canvas [data-pc-id]{cursor:move}
#pcEditor .pc-layer{display:flex;justify-content:space-between;align-items:center;width:100%;text-align:left;border:1px solid #38516a;background:#17283a;color:#d8e9f7;padding:8px;border-radius:7px;margin:4px 0;gap:6px;overflow-wrap:anywhere}
#pcEditor .pc-layer[aria-pressed=true]{background:#244b70;border-color:#77b8e6}
#pcEditor .pc-caption{display:block;margin:6px 0}
#pcEditor .pc-status{white-space:pre-line;color:#ffbc9f}
#pcEditor .pc-double{grid-column:1/-1;border:1px solid #40586f;border-radius:10px;padding:12px;background:#101d2b}
#pcEditor .pc-double .pc-actions button[aria-pressed=true]{background:#244b70;border-color:#77b8e6;color:white}
#pcEditor .pc-double output{display:block;color:#d9ecff;margin:8px 0}
#pcEditor .pc-double input{max-width:160px}
#pcEditor .pc-canvas [data-pc-paper]{cursor:pointer}
@media(max-width:1050px){#pcEditor .pc-grid{grid-template-columns:minmax(210px,240px) minmax(0,1fr)}#pcEditor .pc-props{grid-column:1/-1}}
@media(max-width:650px){#pcEditor .pc-grid{grid-template-columns:minmax(0,1fr)}#pcEditor .pc-props{grid-column:auto}#pcEditor .pc-tools{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(min-width:480px) and (max-width:650px){#pcEditor .pc-tools{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media(max-width:280px){#pcEditor .pc-tools{grid-template-columns:minmax(0,1fr)}}
`;document.head.append(style);
panel.innerHTML=`<div class="pc-grid"><aside class="pc-card pc-toolbox"><h3>Adicionar elementos</h3><div class="pc-tools" role="group" aria-label="Ferramentas para adicionar elementos"><button type="button" class="btn btn-soft" data-pc-add="text">Texto</button><button type="button" class="btn btn-soft" data-pc-add="barcode">CB + número</button><button type="button" class="btn btn-soft" data-pc-add="ci">CI + número</button><button type="button" class="btn btn-soft" data-pc-add="image">Imagem</button><button type="button" class="btn btn-soft" data-pc-add="rect">Retângulo</button><button type="button" class="btn btn-soft" data-pc-add="ellipse">Elipse</button><button type="button" class="btn btn-soft" data-pc-add="line">Linha</button></div><input type="file" id="pcImage" accept="image/png,image/jpeg,image/webp" hidden><h3>Camadas</h3><small>Selecione um elemento para editar.</small><div id="pcLayers"></div></aside><div class="pc-card"><h3>Área de criação</h3><div class="pc-fields"><label class="pc-wide">Formato<select id="pcPreset"><option value="50,30">Etiqueta 50 × 30 mm</option><option value="100,30">Gôndola 100 × 30 mm</option><option value="double">Etiqueta dupla — 2 × 50 × 30 mm</option><option value="custom">Medida personalizada</option></select></label><label>Largura (mm)<input type="number" id="pcW" min="20" max="200" step="0.5" value="50"></label><label>Altura (mm)<input type="number" id="pcH" min="15" max="200" step="0.5" value="30"></label><section id="pcDouble" class="pc-double" hidden><strong>Espaçador entre etiquetas</strong><small class="pc-caption">Cada lado mantém 50 × 30 mm. O espaço central fica em branco na impressão.</small><label>Espaço (mm)<input id="pcGap" type="number" min="0" max="50" step="0.1" inputmode="decimal" value="0"></label><div class="pc-actions"><button type="button" class="btn btn-soft btn-small" data-pc-gap="0">0 mm</button><button type="button" class="btn btn-soft btn-small" data-pc-gap="1">1 mm</button><button type="button" class="btn btn-soft btn-small" data-pc-gap="2">2 mm</button><button type="button" class="btn btn-soft btn-small" data-pc-gap="3">3 mm</button><button type="button" class="btn btn-soft btn-small" data-pc-gap="5">5 mm</button></div><output id="pcGapTotal" aria-live="polite"></output><strong>Lado em edição</strong><div class="pc-actions"><button type="button" class="btn btn-soft" data-pc-side="0" aria-pressed="true">Esquerdo</button><button type="button" class="btn btn-soft" data-pc-side="1" aria-pressed="false">Direito</button></div><small>Novos elementos entram no lado selecionado. X e Y são relativos a esse lado.</small></section></div><div id="pcCanvas" class="pc-canvas"></div><small class="pc-caption">Arraste os elementos no papel ou ajuste X e Y em milímetros. A prévia é proporcional; a impressão usa as medidas definidas.</small><div class="pc-actions"><button type="button" class="btn btn-ghost" data-pc-act="clear">Limpar</button><button type="button" class="btn btn-ghost" data-pc-act="export">Exportar SVG</button><button type="button" class="btn btn-primary" data-pc-act="print">Imprimir</button><label>Quantidade<input id="pcQty" type="number" min="1" max="200" value="1"></label></div><p id="pcStatus" class="pc-status" role="status" aria-live="polite"></p></div><aside class="pc-card pc-props"><h3>Propriedades</h3><div id="pcProps"></div></aside></div>`;
const $=id=>document.getElementById(id);
const fontGroups=[
["Clássicas e legíveis",["Arial","Verdana","Tahoma","Calibri","Trebuchet MS","Segoe UI","Helvetica","sans-serif","Roboto","Open Sans","Lato","Montserrat","Poppins","Nunito","Inter","Source Sans 3","Noto Sans","PT Sans","Work Sans","DM Sans","Manrope","Rubik","Ubuntu","Mulish","Figtree","Public Sans","Karla","Assistant","Cabin","Hind","Raleway","Quicksand","Comfortaa","Exo 2"]],
["Condensadas / gôndolas",["Arial Narrow","Impact","Roboto Condensed","Oswald","Barlow Condensed","Anton","Bebas Neue","Archivo Narrow","Barlow Semi Condensed","Saira Condensed","Saira Extra Condensed","Teko","Fjalla One","Yanone Kaffeesatz","Asap Condensed","Roboto Flex","Roboto Slab"]],
["Elegantes / serifadas",["Georgia","Times New Roman","Garamond","Palatino Linotype","Merriweather","Playfair Display","Cinzel","Cormorant Garamond","Libre Baskerville","Lora","Bitter","Source Serif 4","Noto Serif","DM Serif Display","Bodoni Moda","Prata","EB Garamond","Spectral","Abril Fatface"]],
["Manuscritas / decorativas",["Comic Sans MS","Pacifico","Dancing Script","Lobster","Caveat","Patrick Hand","Fredoka","Great Vibes","Allura","Sacramento","Satisfy","Kaushan Script","Yellowtail","Amatic SC","Kalam","Permanent Marker","Handlee","Indie Flower","Courgette","Marck Script","Parisienne"]],
["Tecnologia / monoespaçadas",["Courier New","Consolas","monospace","Space Mono","Orbitron","Rajdhani","Press Start 2P","JetBrains Mono","Fira Code","IBM Plex Mono","Roboto Mono","Source Code Pro","Share Tech Mono","VT323","Chakra Petch","Oxanium","Audiowide","Silkscreen","Bungee"]],
["Impacto / títulos e promoções",["Archivo Black","Black Ops One","Alfa Slab One","Lilita One","Passion One","Titan One","Righteous","Russo One","Changa One","Bangers","Luckiest Guy","Boogaloo","Fugaz One","Bowlby One SC","Patua One","Staatliches","Bungee Inline","Rubik Mono One"]],
["Infantis / arredondadas",["Baloo 2","Bubblegum Sans","Chewy","Sniglet","Itim","Grandstander","DynaPuff","Jua","Coiny","Short Stack","Coming Soon","Concert One","Balsamiq Sans","Mochiy Pop One"]]
];
const webFonts={"Roboto":"400;700","Open Sans":"400;700","Lato":"400;700","Montserrat":"400;700","Poppins":"400;700","Nunito":"400;700","Inter":"400;700","Source Sans 3":"400;700","Noto Sans":"400;700","PT Sans":"400;700","Work Sans":"400;700","DM Sans":"400;700","Manrope":"400;700","Rubik":"400;700","Ubuntu":"400;700","Mulish":"400;700","Figtree":"400;700","Public Sans":"400;700","Karla":"400;700","Assistant":"400;700","Cabin":"400;700","Hind":"400;700","Raleway":"400;700","Quicksand":"400;700","Comfortaa":"400;700","Exo 2":"400;700","Roboto Condensed":"400;700","Oswald":"400;700","Barlow Condensed":"400;700","Anton":"400","Bebas Neue":"400","Archivo Narrow":"400;700","Barlow Semi Condensed":"400;700","Saira Condensed":"400;700","Saira Extra Condensed":"400;700","Teko":"400;700","Fjalla One":"400","Yanone Kaffeesatz":"400;700","Asap Condensed":"400;700","Roboto Flex":"400;700","Roboto Slab":"400;700","Merriweather":"400;700","Playfair Display":"400;700","Cinzel":"400;700","Cormorant Garamond":"400;700","Libre Baskerville":"400;700","Lora":"400;700","Bitter":"400;700","Source Serif 4":"400;700","Noto Serif":"400;700","DM Serif Display":"400","Bodoni Moda":"400;700","Prata":"400","EB Garamond":"400;700","Spectral":"400;700","Abril Fatface":"400","Pacifico":"400","Dancing Script":"400;700","Lobster":"400","Caveat":"400;700","Patrick Hand":"400","Fredoka":"400;700","Great Vibes":"400","Allura":"400","Sacramento":"400","Satisfy":"400","Kaushan Script":"400","Yellowtail":"400","Amatic SC":"400;700","Kalam":"400;700","Permanent Marker":"400","Handlee":"400","Indie Flower":"400","Courgette":"400","Marck Script":"400","Parisienne":"400","Space Mono":"400;700","Orbitron":"400;700","Rajdhani":"400;700","Press Start 2P":"400","JetBrains Mono":"400;700","Fira Code":"400;700","IBM Plex Mono":"400;700","Roboto Mono":"400;700","Source Code Pro":"400;700","Share Tech Mono":"400","VT323":"400","Chakra Petch":"400;700","Oxanium":"400;700","Audiowide":"400","Silkscreen":"400;700","Bungee":"400","Archivo Black":"400","Black Ops One":"400","Alfa Slab One":"400","Lilita One":"400","Passion One":"400;700","Titan One":"400","Righteous":"400","Russo One":"400","Changa One":"400","Bangers":"400","Luckiest Guy":"400","Boogaloo":"400","Fugaz One":"400","Bowlby One SC":"400","Patua One":"400","Staatliches":"400","Bungee Inline":"400","Rubik Mono One":"400","Baloo 2":"400;700","Bubblegum Sans":"400","Chewy":"400","Sniglet":"400;800","Itim":"400","Grandstander":"400;700","DynaPuff":"400;700","Jua":"400","Coiny":"400","Short Stack":"400","Coming Soon":"400","Concert One":"400","Balsamiq Sans":"400;700","Mochiy Pop One":"400"};
const fallback=f=>fontGroups[2][1].includes(f)||f==="Roboto Slab"?"Georgia, serif":fontGroups[3][1].includes(f)?"cursive":fontGroups[4][1].includes(f)&&!["Orbitron","Rajdhani","Chakra Petch","Oxanium","Audiowide","Bungee"].includes(f)?"monospace":fontGroups[1][1].includes(f)?"'Arial Narrow', Arial, sans-serif":"Arial, sans-serif";
const fontStack=f=>["sans-serif","monospace"].includes(f)?f:"'"+f+"', "+fallback(f);
const fontUrl=f=>"https://fonts.googleapis.com/css2?family="+encodeURIComponent(f).replace(/%20/g,"+")+":wght@"+webFonts[f]+"&display=swap";
const loadedFonts=new Map();
function loadFont(f){if(!Object.hasOwn(webFonts,f))return Promise.resolve();if(loadedFonts.has(f))return loadedFonts.get(f);const link=document.createElement("link");link.rel="stylesheet";link.href=fontUrl(f);const promise=new Promise((resolve,reject)=>{link.onload=resolve;link.onerror=()=>{loadedFonts.delete(f);link.remove();reject(Error("Fonte indisponível"));};});loadedFonts.set(f,promise);document.head.append(link);return promise;}
const usedWebFonts=()=>[...new Set(items.filter(i=>i.kind==="text"||i.kind==="barcode").map(i=>i.font).filter(f=>Object.hasOwn(webFonts,f)))];
const fontCssCache=new Map();
async function embeddedFont(f){if(fontCssCache.has(f))return fontCssCache.get(f);const p=(async()=>{const response=await fetch(fontUrl(f),{signal:AbortSignal.timeout(12000)});if(!response.ok)throw Error("CSS indisponível");let css=await response.text();const urls=[...new Set([...css.matchAll(/url\(\s*["']?(https:\/\/fonts\.gstatic\.com\/[^)"'\s]+)["']?\s*\)/g)].map(m=>m[1]))];if(!urls.length)throw Error("Arquivo de fonte indisponível");const data=await Promise.all(urls.map(async url=>{const response=await fetch(url,{signal:AbortSignal.timeout(12000)});if(!response.ok)throw Error("Fonte indisponível");const blob=await response.blob();return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(blob);});}));urls.forEach((url,i)=>{css=css.split(url).join(data[i]);});return css.replace(/font-display:\s*swap\s*;/g,"font-display:block;");})();fontCssCache.set(f,p);try{return await p;}catch(err){fontCssCache.delete(f);throw err;}}
async function prepareFonts(fonts=usedWebFonts()){const results=await Promise.allSettled(fonts.map(embeddedFont));return {css:results.filter(r=>r.status==="fulfilled").map(r=>r.value).join("\n"),missing:fonts.filter((_,i)=>results[i].status==="rejected")};}
function fontOptions(value){return fontGroups.map(([group,fonts])=>`<optgroup label="${esc(group)}">${fonts.map(f=>`<option value="${esc(f)}" ${f===value?"selected":""}>${esc(f)}</option>`).join("")}</optgroup>`).join("");}
window.PDCPrintingFonts=Object.freeze({fontOptions,fontStack,loadFont,prepareFonts,isWebFont:f=>Object.hasOwn(webFonts,f),names:fontGroups.flatMap(g=>g[1])});
document.dispatchEvent(new Event("pdc-printing-fonts-ready"));
const names={text:"Texto",barcode:"Código + número",image:"Imagem",rect:"Retângulo",ellipse:"Elipse",line:"Linha"};
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const num=(n,d=0)=>Number.isFinite(Number(n))?Number(n):d;
const rnd=n=>Math.round(n*10)/10;
let W=50,H=30,items=[],selected=null,seq=0,drag=null,doubleMode=false,doubleGap=0,activeSide=0,normalDraft=null,doubleDraft=[];
const sideWidth=()=>doubleMode?50:W;
const sideOffset=side=>doubleMode&&side===1?50+doubleGap:0;
const normalizeGap=value=>{const n=Number(String(value).replace(",","."));return Number.isFinite(n)?rnd(clamp(n,0,50)):0;};
const mmText=n=>Number(n).toLocaleString("pt-BR",{maximumFractionDigits:1});
function updateDouble(syncInput=true){$("pcDouble").hidden=!doubleMode;$("pcW").disabled=doubleMode;$("pcH").disabled=doubleMode;if(!doubleMode)return;W=rnd(100+doubleGap);H=30;$("pcW").value=W;$("pcH").value=H;if(syncInput)$("pcGap").value=doubleGap;$("pcGapTotal").textContent="50 + "+mmText(doubleGap)+" + 50 = "+mmText(W)+" × 30 mm";panel.querySelectorAll("[data-pc-gap]").forEach(b=>b.setAttribute("aria-pressed",String(Number(b.dataset.pcGap)===doubleGap)));panel.querySelectorAll("[data-pc-side]").forEach(b=>b.setAttribute("aria-pressed",String(Number(b.dataset.pcSide)===activeSide)));}
function setGap(v,sync=true){doubleGap=normalizeGap(v);updateDouble(sync);canvas();message("");}
function selectSide(side){activeSide=side;if(current()?.side!==side)selected=null;refresh();}
function switchFormat(preset){if(preset==="double"){if(!doubleMode){normalDraft={W,H,items,selected};items=doubleDraft;selected=null;doubleMode=true;activeSide=0;}updateDouble();refresh();return;}if(doubleMode){doubleDraft=items;doubleMode=false;const d=normalDraft||{W:50,H:30,items:[],selected:null};W=d.W;H=d.H;items=d.items;selected=d.selected;$("pcW").value=W;$("pcH").value=H;}updateDouble();if(preset!=="custom"){const [w,h]=preset.split(",");$("pcW").value=w;$("pcH").value=h;resize();}else{refresh();}}

const current=()=>items.find(e=>e.id===selected);
function message(s){$("pcStatus").textContent=s;}
function add(kind,img){if(items.length>=60)return message("Limite de 60 elementos.");const sw=sideWidth(),source=kind==="ci"?"CI":"CB";if(kind==="ci")kind="barcode";const i={id:++seq,kind,source,side:doubleMode?activeSide:0,x:2,y:2,w:Math.min(36,sw-4),h:Math.min(8,H-4),text:kind==="text"?"Nome do produto":"",cb:"",padZeros:false,padLength:13,codeGap:.7,font:"Arial",size:3,bold:true,align:"center",color:"#000000",fill:"#ffffff",filled:false,stroke:.3,src:img||""};if(kind==="barcode"){i.h=14;i.y=9;i.bold=false;i.size=2.8;}if(kind==="image"){i.w=Math.min(20,sw-4);i.h=Math.min(15,H-4);}if(kind==="rect"||kind==="ellipse"){i.w=Math.min(20,sw-4);i.h=Math.min(12,H-4);}normalize(i);items.push(i);selected=i.id;refresh();}
function normalize(i){const sw=sideWidth();i.w=rnd(clamp(num(i.w,1),.5,sw));i.h=rnd(clamp(num(i.h,1),.5,H));i.x=rnd(clamp(num(i.x),0,Math.max(0,sw-i.w)));i.y=rnd(clamp(num(i.y),0,Math.max(0,H-i.h)));i.size=rnd(clamp(num(i.size,3),.8,i.kind==="barcode"?Math.min(10,Math.max(.8,(H-4)/1.3)):50));if(i.kind==="barcode"){i.codeGap=rnd(clamp(num(i.codeGap,.7),0,3));i.h=rnd(clamp(Math.max(i.h,4+i.size*1.3+i.codeGap),.5,H));i.y=rnd(clamp(i.y,0,Math.max(0,H-i.h)));}i.stroke=rnd(clamp(num(i.stroke,.3),.1,5));}
const textMeasure=document.createElement("canvas").getContext("2d");
function textLayout(i){
  const width=Math.max(.1,i.w-.3),height=Math.max(.1,i.h-.2),raw=String(i.text??"");
  function at(size){
    textMeasure.font=(i.bold?"700 ":"400 ")+(size*20)+"px "+fontStack(i.font);
    const measure=t=>textMeasure.measureText(t).width/20;
    const rows=[];
    for(const paragraph of raw.split("\n")){
      let line="";
      for(const word of paragraph.split(/(\s+)/u)){
        if(!word)continue;
        if(measure(line+word)<=width){line+=word;continue;}
        if(line.trim()){rows.push(line.trimEnd());line="";}
        if(!word.trim())continue;
        for(const ch of Array.from(word)){
          if(line&&measure(line+ch)>width){rows.push(line);line="";}
          line+=ch;
        }
      }
      rows.push(line.trimEnd());
    }
    const fits=rows.length*size*1.18<=height+.0001&&rows.every(row=>measure(row)<=width+.001);
    return {rows,size,fits};
  }
  let high=Math.max(.1,Number(i.size)||3),low=.1,result=at(high);
  if(result.fits)return result;
  for(let k=0;k<18;k++){const mid=(low+high)/2;const t=at(mid);if(t.fits)low=mid;else high=mid;}
  return at(low);
}
function growText(i){
  if(i.kind!=="text"||i.autoGrow===false)return;
  const maxW=Math.max(.5,sideWidth()-i.x),maxH=Math.max(.5,H-i.y),size=i.size;
  textMeasure.font=(i.bold?"700 ":"400 ")+(size*20)+"px "+fontStack(i.font);
  const natural=Math.max(0,...String(i.text??"").split("\n").map(t=>textMeasure.measureText(t).width/20))+.5;
  i.w=Math.min(maxW,Math.max(Math.min(maxW,i.baseW??i.w),Math.ceil(natural*10)/10));
  const probe=textLayout({...i,h:Math.max(maxH,10000)});
  i.h=Math.min(maxH,Math.max(Math.min(maxH,i.baseH??i.h),Math.ceil((probe.rows.length*size*1.18+.3)*10)/10));
}
function svg(edit){let body=`<rect width="${W}" height="${H}" fill="#fff"/>`;if(doubleMode){body+=`<defs><clipPath id="pcClipL"><rect width="50" height="30"/></clipPath><clipPath id="pcClipR"><rect x="${50+doubleGap}" width="50" height="30"/></clipPath></defs>`;if(edit){body+=`<rect data-pc-paper="0" width="50" height="30" fill="white"/><rect data-pc-paper="1" x="${50+doubleGap}" width="50" height="30" fill="white"/>`;if(doubleGap>0)body+=`<rect x="50" width="${doubleGap}" height="30" fill="#b5bec9"/>`;}}for(const i of items){const {x,y,w,h}=i;let a="";if(i.kind==="text"){const layout=textLayout(i),tx=i.align==="left"?.15:i.align==="right"?w-.15:w/2,anchor=i.align==="left"?"start":i.align==="right"?"end":"middle";for(let n=0;n<layout.rows.length;n++){a+=`<text x="${tx}" y="${.1+layout.size*(.9+n*1.18)}" text-anchor="${anchor}" font-family="${esc(fontStack(i.font))}" font-size="${layout.size}" font-weight="${i.bold?700:400}" fill="${i.color}" xml:space="preserve">${esc(layout.rows[n])}</text>`;}}else if(i.kind==="barcode"){const code=codeValue(i),gap=i.codeGap??.7,bh=Math.max(.5,h-i.size*1.3-gap),numberY=bh+gap+i.size,stretch=visibleCode(i).length*i.size*.65>w-1?` textLength="${Math.max(.5,w-1)}" lengthAdjust="spacingAndGlyphs"`:"";a=validCB(code)?bars(code,0,0,w,bh)+`<text x="${w/2}" y="${numberY}" text-anchor="middle" font-family="${esc(fontStack(i.font))}" font-size="${i.size}" font-weight="${i.bold?700:400}" fill="#000"${stretch}>${esc(visibleCode(i))}</text>`:`<text x="${w/2}" y="${h/2}" text-anchor="middle" font-size="2" fill="#555">Informe o ${i.source}</text>`;}else if(i.kind==="image"){a=`<image href="${esc(i.src)}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid meet"/>`;}else if(i.kind==="rect"){a=`<rect x="${i.stroke/2}" y="${i.stroke/2}" width="${Math.max(.1,w-i.stroke)}" height="${Math.max(.1,h-i.stroke)}" fill="${i.filled?i.fill:"none"}" stroke="${i.color}" stroke-width="${i.stroke}"/>`;}else if(i.kind==="ellipse"){a=`<ellipse cx="${w/2}" cy="${h/2}" rx="${Math.max(.1,(w-i.stroke)/2)}" ry="${Math.max(.1,(h-i.stroke)/2)}" fill="${i.filled?i.fill:"none"}" stroke="${i.color}" stroke-width="${i.stroke}"/>`;}else if(i.kind==="line"){a=`<line x1="0" y1="${h/2}" x2="${w}" y2="${h/2}" stroke="${i.color}" stroke-width="${i.stroke}"/>`;}
body+=`${doubleMode?`<g clip-path="url(#pcClip${i.side===1?"R":"L"})">`:""}<g transform="translate(${x+sideOffset(i.side)} ${y})"${edit?` data-pc-id="${i.id}"`:""}>${a}${edit?`<rect width="${w}" height="${h}" fill="transparent" pointer-events="all"${selected===i.id?' stroke="#0087e8" stroke-width=".35" stroke-dasharray="1 0.6"':""}/>`:""}</g>${doubleMode?"</g>":""}`;}if(doubleMode&&edit){body+=`<rect x="${sideOffset(activeSide)+.15}" y=".15" width="49.7" height="29.7" fill="none" stroke="#0087e8" stroke-width=".3" pointer-events="none"/><path d="M50 0V30 M${50+doubleGap} 0V30" stroke="#888" stroke-width=".15" stroke-dasharray=".6 .4" pointer-events="none"/>`;}
return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}mm" height="${H}mm" role="img" aria-label="Área de criação">${body}</svg>`;}
const field=(key,label,value,type="number",more="")=>`<label>${label}<input data-pc-prop="${key}" type="${type}" value="${esc(value)}" ${more}></label>`;
function props(){const i=current();if(!i){$("pcProps").innerHTML="<p>Selecione ou adicione um elemento.</p>";return;}let s=`<p>${names[i.kind]}${doubleMode?" · Lado "+(i.side===1?"direito":"esquerdo"):""}</p><div class="pc-fields">${field("x","X (mm)",i.x,"number",'step=".1"')}${field("y","Y (mm)",i.y,"number",'step=".1"')}${field("w","Largura (mm)",i.w,"number",'step=".1"')}${field("h","Altura (mm)",i.h,"number",'step=".1"')}`;
if(i.kind==="text"){s+=`<button type="button" class="btn btn-soft pc-wide" data-direct-text>Editar diretamente na etiqueta</button><label class="pr-check pc-wide"><input type="checkbox" data-pc-prop="autoGrow" ${i.autoGrow!==false?"checked":""}> Expandir caixa automaticamente</label><small class="pc-wide">O texto quebra linhas e reduz a fonte quando chega ao limite da caixa.</small><label class="pc-wide">Conteúdo<textarea data-pc-prop="text" rows="3" maxlength="300">${esc(i.text)}</textarea></label><label class="pc-wide">Fonte<select data-pc-prop="font">${fontOptions(i.font)}</select><small id="pcFontSample" style="font-family:${esc(fontStack(i.font))};font-size:20px;color:#ecf5ff">Aa Bb 123 — R$ 4,60</small><small>Fontes online precisam de internet no primeiro uso.</small></label>${field("size","Fonte (mm)",i.size,"number",'step=".1"')}<label>Alinhamento<select data-pc-prop="align">${[["left","Esquerda"],["center","Centro"],["right","Direita"]].map(([v,t])=>`<option value="${v}" ${v===i.align?"selected":""}>${t}</option>`).join("")}</select></label><label class="pr-check"><input type="checkbox" data-pc-prop="bold" ${i.bold?"checked":""}> Negrito</label>${field("color","Cor",i.color,"color")}`;}else if(i.kind==="barcode"){s+=`<label>Tipo de código<select data-pc-prop="source"><option value="CB" ${i.source==="CB"?"selected":""}>CB</option><option value="CI" ${i.source==="CI"?"selected":""}>CI</option></select></label><label class="pc-wide">${i.source} numérico<input data-pc-prop="cb" inputmode="numeric" maxlength="24" value="${esc(i.cb)}"></label><label class="pr-check pc-wide"><input type="checkbox" data-pc-prop="padZeros" ${i.padZeros?"checked":""}> Completar com zeros à esquerda</label><label class="pc-wide">Total de dígitos<input type="number" data-pc-prop="padLength" min="1" max="24" step="1" value="${padLength(i.padLength)}" ${i.padZeros?"":"disabled"}></label><small class="pc-wide">Leitura do scanner: <strong id="pcCodeResult">${esc(codeValue(i)||"—")}</strong></small><small class="pc-wide">Número impresso: <strong id="pcVisibleCode">${esc(visibleCode(i)||"—")}</strong></small><small class="pc-wide">Os zeros automáticos entram somente nas barras. O número impresso mantém o valor original.</small><label class="pc-wide">Fonte do número<select data-pc-prop="font">${fontOptions(i.font)}</select><small id="pcFontSample" style="font-family:${esc(fontStack(i.font))};font-size:20px;color:#ecf5ff">0123456789</small></label>${field("size","Tamanho do número (mm)",i.size,"number",'step=".1"')}${field("codeGap","Espaço entre barras e número (mm)",i.codeGap,"number",'min="0" max="3" step=".1"')}<label class="pr-check"><input type="checkbox" data-pc-prop="bold" ${i.bold?"checked":""}> Negrito no número</label>`;} else if(i.kind==="rect"||i.kind==="ellipse"||i.kind==="line"){s+=field("color","Cor do traço",i.color,"color")+field("stroke","Espessura (mm)",i.stroke,"number",'step=".1"');if(i.kind!=="line")s+=`<label class="pr-check"><input type="checkbox" data-pc-prop="filled" ${i.filled?"checked":""}> Preencher</label>${field("fill","Cor do fundo",i.fill,"color")}`;}
s+=`</div><div class="pc-actions"><button type="button" class="btn btn-ghost btn-small" data-pc-act="front">Trazer à frente</button><button type="button" class="btn btn-ghost btn-small" data-pc-act="back">Enviar atrás</button><button type="button" class="btn btn-ghost btn-small" data-pc-act="copy">Duplicar</button><button type="button" class="btn btn-ghost btn-small" data-pc-act="delete">Excluir</button></div>`;$("pcProps").innerHTML=s;}
function canvas(){$("pcCanvas").innerHTML=svg(true);}
function refresh(){updateDouble();canvas();props();$("pcLayers").innerHTML=[...items].filter(i=>!doubleMode||i.side===activeSide).reverse().map(i=>`<button type="button" class="pc-layer" data-pc-select="${i.id}" aria-pressed="${i.id===selected}">${esc(names[i.kind])} ${i.id}</button>`).join("")||"<small>Nenhum elemento.</small>";}
function resize(){if(doubleMode)return;W=rnd(clamp(num($("pcW").value,50),20,200));H=rnd(clamp(num($("pcH").value,30),15,200));$("pcW").value=W;$("pcH").value=H;$("pcPreset").value=W===50&&H===30?"50,30":W===100&&H===30?"100,30":"custom";items.forEach(normalize);refresh();}
tabs.addEventListener("click",e=>{const b=e.target.closest("[data-pc-tab]");if(!b)return;const free=b.dataset.pcTab==="free";fixed.hidden=free;panel.hidden=!free;tabs.querySelectorAll("button").forEach(t=>t.setAttribute("aria-pressed",String(t===b)));});
panel.addEventListener("input",e=>{if(e.target.id==="pcGap"){if(e.target.value!=="")setGap(e.target.value,false);return;}const key=e.target.dataset.pcProp,i=current();if(!key||!i)return;const el=e.target;if(el.type==="checkbox")i[key]=el.checked;else if(el.type==="number"){if(el.value==="")return;i[key]=key==="padLength"?padLength(el.value):num(el.value);normalize(i);}else i[key]=el.value;if(i.kind==="text"){if(key==="w")i.baseW=i.w;if(key==="h")i.baseH=i.h;if(["text","size","font","bold","autoGrow"].includes(key))growText(i);}if(i.kind==="barcode"){const out=$("pcCodeResult");if(out)out.textContent=codeValue(i)||"—";const printed=$("pcVisibleCode");if(printed)printed.textContent=visibleCode(i)||"—";if(key==="padZeros"){const length=panel.querySelector('[data-pc-prop="padLength"]');if(length)length.disabled=!i.padZeros;}}if(key==="font"){const sample=$("pcFontSample");if(sample)sample.style.fontFamily=fontStack(i.font);loadFont(i.font).then(()=>{growText(i);canvas();}).catch(()=>message("Fonte online indisponível; usando alternativa do dispositivo."));}canvas();message("");});
panel.addEventListener("change",e=>{if(e.target.dataset.pcProp){props();return;}if(e.target.id==="pcGap"){setGap(e.target.value);return;}if(e.target.id==="pcPreset"){switchFormat(e.target.value);return;}if(["pcW","pcH"].includes(e.target.id))resize();});
function coord(e){const svgEl=$("pcCanvas").querySelector("svg");const p=svgEl.createSVGPoint();p.x=e.clientX;p.y=e.clientY;return p.matrixTransform(svgEl.getScreenCTM().inverse());}
const holder=$("pcCanvas");
holder.addEventListener("pointerdown",e=>{if(e.button!==0)return;const g=e.target.closest("[data-pc-id]");if(!g){const paper=e.target.closest("[data-pc-paper]");if(doubleMode&&paper){selectSide(Number(paper.dataset.pcPaper));return;}selected=null;refresh();return;}const i=items.find(a=>a.id===Number(g.dataset.pcId));if(!i)return;e.preventDefault();const p=coord(e);selected=i.id;if(doubleMode)activeSide=i.side;drag={id:i.id,dx:p.x-i.x-sideOffset(i.side),dy:p.y-i.y,pointer:e.pointerId};holder.setPointerCapture(e.pointerId);refresh();});
holder.addEventListener("pointermove",e=>{if(!drag||drag.pointer!==e.pointerId)return;const i=items.find(a=>a.id===drag.id);if(!i)return;const p=coord(e);i.x=p.x-drag.dx-sideOffset(i.side);i.y=p.y-drag.dy;normalize(i);canvas();});
function stop(e){if(drag&&drag.pointer===e.pointerId){drag=null;props();}}
holder.addEventListener("pointerup",stop);holder.addEventListener("pointercancel",stop);
$("pcImage").addEventListener("change",async e=>{const f=e.target.files[0];e.target.value="";if(!f)return;if(!/^image\/(png|jpeg|webp)$/.test(f.type)||f.size>10000000)return message("Use PNG, JPG ou WebP de até 10 MB.");const url=URL.createObjectURL(f);try{const img=new Image();img.src=url;await img.decode();const c=document.createElement("canvas");const scale=Math.min(1,1600/Math.max(img.width,img.height));c.width=Math.max(1,Math.round(img.width*scale));c.height=Math.max(1,Math.round(img.height*scale));c.getContext("2d").drawImage(img,0,0,c.width,c.height);add("image",c.toDataURL("image/png"));message("");}catch(err){message("Não foi possível ler a imagem.");}finally{URL.revokeObjectURL(url);}});
function validate(){if(!items.length)return "Adicione ao menos um elemento.";for(const i of items){if(i.kind==="barcode"){const code=codeValue(i);if(!validCB(code))return "Informe um "+i.source+" numérico válido na camada "+i.id+".";const mods=encode(code).map(k=>patterns[k]).join("").split("").reduce((a,b)=>a+Number(b),20);if(i.h-i.size*1.3-i.codeGap<4)return "Aumente a altura do código na camada "+i.id+".";if(i.w/mods<.19)return "Aumente a largura do CB na camada "+i.id+" para preservar a leitura.";}if(i.kind==="text"&&(!textLayout(i).fits||textLayout(i).size<.8))return "Texto muito pequeno na camada "+i.id+". Aumente a caixa ou reduza o conteúdo.";}return "";}
async function exportSvg(){const err=validate();if(err)return message(err);const snapshot=svg(false),fonts=usedWebFonts();message("Preparando fontes do SVG…");const {css,missing}=await prepareFonts(fonts);if(missing.length)return message("Não foi possível incorporar: "+missing.join(", ")+". Conecte-se à internet ou escolha fontes locais.");const content=snapshot.replace(/(<svg[^>]*>)/,(_m,tag)=>tag+(css?"<defs><style>"+esc(css)+"</style></defs>":""));const url=URL.createObjectURL(new Blob([content],{type:"image/svg+xml"}));const a=document.createElement("a");a.href=url;a.download="etiqueta-personalizada.svg";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);message("SVG gerado.");}
async function print(){const err=validate();if(err)return message(err);const snapshot=svg(false),fonts=usedWebFonts(),width=W,height=H,images=items.filter(i=>i.kind==="image").map(i=>i.src);message("Preparando fontes para impressão…");const {css,missing}=await prepareFonts(fonts);if(missing.length)return message("Não foi possível carregar: "+missing.join(", ")+". Conecte-se à internet ou escolha fontes locais.");const qty=clamp(Math.floor(num($("pcQty").value,1)),1,200);$("pcQty").value=qty;const f=document.createElement("iframe");f.title="Impressão personalizada";f.style.cssText="position:fixed;width:1px;height:1px;left:-10000px;top:0;border:0";document.body.append(f);try{const d=f.contentDocument;d.open();d.write(`<!doctype html><html><head><meta charset="utf-8"><style>${css}\n@page{size:${width}mm ${height}mm;margin:0}*{box-sizing:border-box}html,body{margin:0;padding:0}.sheet{width:${width}mm;height:${height}mm;overflow:hidden;break-after:page;page-break-after:always}.sheet:last-child{break-after:auto;page-break-after:auto}.sheet svg{display:block;width:100%;height:100%}body{print-color-adjust:exact;-webkit-print-color-adjust:exact}</style></head><body>${Array.from({length:qty},()=>`<div class="sheet">${snapshot}</div>`).join("")}</body></html>`);d.close();await Promise.all(images.map(async src=>{const im=new f.contentWindow.Image();im.src=src;await im.decode();}));await Promise.all(fonts.flatMap(name=>webFonts[name].split(";").map(weight=>f.contentDocument.fonts.load(weight+" 16px "+JSON.stringify(name),"Aa Bb Çç Ãã 123 R$"))));await f.contentDocument.fonts.ready;await new Promise(resolve=>setTimeout(resolve,150));const win=f.contentWindow;win.addEventListener("afterprint",()=>f.remove(),{once:true});win.focus();win.print();message("Confira o papel e a escala de 100% na janela de impressão.");}catch(e){f.remove();message("Não foi possível abrir a impressão.");}}
panel.addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;if(b.dataset.pcGap!==undefined){setGap(b.dataset.pcGap);return;}if(b.dataset.pcSide!==undefined){selectSide(Number(b.dataset.pcSide));return;}const kind=b.dataset.pcAdd;if(kind){if(kind==="image")$("pcImage").click();else if(items.length<60)add(kind);else message("Limite de 60 elementos.");return;}if(b.dataset.pcSelect){selected=Number(b.dataset.pcSelect);refresh();return;}const act=b.dataset.pcAct,i=current();if(act==="clear"){if(confirm(doubleMode?"Limpar somente o lado selecionado?":"Limpar o desenho personalizado?")){items=doubleMode?items.filter(i=>i.side!==activeSide):[];selected=null;refresh();message("");}return;}if(act==="export")return exportSvg();if(act==="print")return print();if(!i)return;if(act==="delete"){items=items.filter(a=>a!==i);selected=null;}if(act==="copy"&&items.length<60){const copy={...i,id:++seq,x:i.x+1,y:i.y+1};normalize(copy);items.push(copy);selected=copy.id;}if(act==="front")items=[...items.filter(a=>a!==i),i];if(act==="back")items=[i,...items.filter(a=>a!==i)];refresh();});

// Editor workspace enhancements — independent of standard printing.
const toolbar=document.createElement("div");toolbar.className="pc-workbar";
toolbar.innerHTML='<div><strong>Estúdio de etiquetas</strong><small> Criação e biblioteca de modelos</small></div><div class="pc-actions"><button class="btn btn-soft" data-work="new">Novo</button><button class="btn btn-soft" data-work="undo">Desfazer</button><button class="btn btn-soft" data-work="redo">Refazer</button><button class="btn btn-primary" data-work="save">Salvar modelo</button></div><div class="pc-actions"><select id="pcLibrary" aria-label="Modelos salvos"></select><button class="btn btn-soft" data-work="open">Abrir</button><button class="btn btn-ghost" data-work="remove">Excluir modelo</button><button class="btn btn-soft" data-work="duplicate">Duplicar modelo</button></div>';
panel.prepend(toolbar);
style.textContent+=`
#pcEditor .pc-workbar{border:1px solid #40586f;background:#131e2a;border-radius:12px;padding:14px;margin-bottom:12px}
#pcEditor .pc-workbar small{display:block;color:#a9bacb;margin-top:4px}
#pcEditor .pc-workbar select{flex:1;min-width:140px;width:auto}
#pcEditor .pc-grid{grid-template-columns:minmax(160px,210px) minmax(0,1fr) minmax(210px,250px)}
#pcEditor .pc-canvas{min-height:280px;overflow:auto;background-color:#0c141e;background-image:linear-gradient(#ffffff09 1px,transparent 1px),linear-gradient(90deg,#ffffff09 1px,transparent 1px);background-size:16px 16px}
#pcEditor .pc-canvas svg{box-shadow:0 8px 24px #0008;flex-shrink:0}
#pcEditor .pc-tools button.btn{min-height:38px}
#pcEditor .pc-viewbar{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:10px}
#pcEditor .pc-viewbar input{width:110px}
@media(max-width:1050px){#pcEditor .pc-grid{grid-template-columns:minmax(160px,210px) minmax(0,1fr)}}
@media(max-width:650px){#pcEditor .pc-grid{grid-template-columns:minmax(0,1fr)}#pcEditor .pc-canvas{min-height:160px}}
`;
const preset=$("pcPreset");
for(const [w,h] of [[80,30],[35,35],[40,40],[50,50],[65,65],[70,70]]){const o=new Option((w===80?"Gôndola térmica":"Etiqueta")+" "+w+" × "+h+" mm",w+","+h);preset.insertBefore(o,preset.lastElementChild);}
const viewbar=document.createElement("div");viewbar.className="pc-viewbar";viewbar.innerHTML='<label>Zoom <input id="pcZoom" type="range" min="50" max="200" value="100"></label><output id="pcZoomOut">100%</output><button type="button" class="btn btn-soft" data-work="mirror">Espelhar para outro lado</button><button type="button" class="btn btn-soft" data-work="center">Centralizar elemento</button>';holder.before(viewbar);
let zoom=100;
const originalCanvas=canvas;canvas=function(){originalCanvas();const el=holder.querySelector("svg");if(el){el.style.width=zoom+"%";el.style.height="auto";el.style.aspectRatio=W+" / "+H;el.style.maxWidth="none";el.style.maxHeight="none";} };
$("pcZoom").addEventListener("input",e=>{zoom=Number(e.target.value);$("pcZoomOut").textContent=zoom+"%";canvas();});
const storageKey="pdc-custom-label-library-v1";
let library=[];try{const v=JSON.parse(localStorage.getItem(storageKey)||"[]");if(Array.isArray(v))library=v;}catch{}
const clone=v=>JSON.parse(JSON.stringify(v));
function snapshot(){return clone({W,H,items,selected,seq,doubleMode,doubleGap,activeSide,normalDraft,doubleDraft});}
function restore(d){({W,H,items,selected,seq,doubleMode,doubleGap,activeSide,normalDraft,doubleDraft}=clone(d));$("pcW").value=W;$("pcH").value=H;const v=W+","+H;preset.value=doubleMode?"double":[...preset.options].some(o=>o.value===v)?v:"custom";refresh();for(const i of items)if(i.font)loadFont(i.font).then(canvas).catch(()=>{});}
function listLibrary(id){const sel=$("pcLibrary");sel.replaceChildren(new Option("Selecionar modelo salvo…",""));for(const m of library)sel.add(new Option(m.name+" · "+m.data.W+" × "+m.data.H+" mm",m.id));sel.value=id||"";}
function persist(next,id){try{localStorage.setItem(storageKey,JSON.stringify(next));library=next;listLibrary(id);return true;}catch{message("Não foi possível salvar: armazenamento local indisponível ou cheio.");return false;}}
let history=[snapshot()],future=[],opened="";
function checkpoint(){const d=snapshot();if(JSON.stringify(d)!==JSON.stringify(history[history.length-1])){history.push(d);if(history.length>40)history.shift();future=[];}}
panel.addEventListener("change",()=>checkpoint());
panel.addEventListener("click",e=>{if(e.target.closest("[data-pc-add],[data-pc-act]"))checkpoint();});
holder.addEventListener("pointerup",checkpoint);holder.addEventListener("pointercancel",checkpoint);
$("pcImage").addEventListener("change",()=>{});
const originalAdd=add;add=function(...args){originalAdd(...args);const i=current();if(args[0]==="text"&&i?.kind==="text"){i.baseW=i.w;i.baseH=i.h;i.autoGrow=true;growText(i);refresh();checkpoint();editDirect(i,true);}else checkpoint();};
const originalResize=resize;resize=function(){originalResize();const v=W+","+H;if([...preset.options].some(o=>o.value===v))preset.value=v;};
function makeNew(){restore({W:80,H:30,items:[],selected:null,seq:0,doubleMode:false,doubleGap:0,activeSide:0,normalDraft:null,doubleDraft:[]});opened="";listLibrary();checkpoint();}
panel.addEventListener("click",e=>{const b=e.target.closest("[data-work]");if(!b)return;const a=b.dataset.work,id=$("pcLibrary").value,m=library.find(x=>x.id===id);
if(a==="undo"){checkpoint();if(history.length>1){future.push(history.pop());restore(history[history.length-1]);}return;}
if(a==="redo"){if(future.length){const d=future.pop();history.push(d);restore(d);}return;}
if(a==="new"){if(!items.length||confirm("Criar um novo desenho? Salve o atual antes de continuar."))makeNew();return;}
if(a==="open"){if(!m)return message("Selecione um modelo.");if(items.length&&!confirm("Abrir o modelo e substituir o desenho atual?"))return;restore(m.data);opened=m.id;checkpoint();message("Modelo aberto.");return;}
if(a==="save"||a==="duplicate"){const existing=library.find(x=>x.id===opened);const name=prompt("Nome do modelo",a==="duplicate"?(existing?.name||"Modelo")+" — cópia":existing?.name||"");if(!name?.trim())return;const key=a==="save"&&existing?existing.id:crypto.randomUUID?.()||String(Date.now());const record={id:key,name:name.trim(),data:snapshot()};if(persist([...library.filter(x=>x.id!==key),record],key)){opened=key;message("Modelo salvo neste navegador.");}return;}
if(a==="remove"){if(m&&confirm("Excluir "+m.name+"?")){if(persist(library.filter(x=>x.id!==id),"")){if(opened===id)opened="";message("Modelo excluído.");}}return;}
if(a==="center"){const i=current();if(i){i.x=(sideWidth()-i.w)/2;i.y=(H-i.h)/2;normalize(i);refresh();checkpoint();}return;}
if(a==="mirror"){if(!doubleMode)return message("Selecione o formato etiqueta dupla.");const source=items.filter(i=>i.side===activeSide);if(!source.length)return message("O lado atual está vazio.");const target=1-activeSide;if(items.some(i=>i.side===target)&&!confirm("Substituir os elementos do outro lado?"))return;items=[...source,...source.map(i=>({...clone(i),id:++seq,side:target}))];refresh();checkpoint();message("Modelo copiado para o outro lado.");}
});

// Inline typing overlay: positioned against the actual SVG coordinate system.
let direct=null;
function positionDirect(){
  if(!direct)return;
  const i=items.find(v=>v.id===direct.id),el=holder.querySelector("svg");
  if(!i||!el||!el.getScreenCTM()){finishDirect();return;}
  const matrix=el.getScreenCTM(),p=el.createSVGPoint();p.x=i.x+sideOffset(i.side);p.y=i.y;
  const a=p.matrixTransform(matrix),scale=Math.hypot(matrix.a,matrix.b),layout=textLayout(i);
  Object.assign(direct.input.style,{left:a.x+"px",top:a.y+"px",width:Math.max(1,i.w*scale)+"px",height:Math.max(1,i.h*scale)+"px",fontFamily:fontStack(i.font),fontSize:layout.size*scale+"px",fontWeight:i.bold?"700":"400",textAlign:i.align,color:i.color,lineHeight:"1.18"});
  const group=el.querySelector('[data-pc-id="'+i.id+'"]');
  if(group)for(const t of group.querySelectorAll("text"))t.style.visibility="hidden";
}
function finishDirect(cancel=false){
  if(!direct)return;
  const d=direct;direct=null;
  const i=items.find(v=>v.id===d.id);
  if(cancel&&i)Object.assign(i,d.before);
  d.input.remove();window.removeEventListener("scroll",positionDirect,true);window.removeEventListener("resize",positionDirect);
  refresh();checkpoint();
}
function editDirect(i,selectAll=false){
  if(!i||i.kind!=="text")return;
  if(direct)finishDirect();
  selected=i.id;if(doubleMode)activeSide=i.side;
  if(i.baseW==null)i.baseW=i.w;if(i.baseH==null)i.baseH=i.h;
  refresh();
  const input=document.createElement("textarea");
  input.setAttribute("aria-label","Editar texto diretamente na etiqueta");input.value=i.text;input.maxLength=300;input.spellcheck=false;
  input.style.cssText="position:fixed;z-index:10000;margin:0;padding:0;box-sizing:border-box;resize:none;overflow:auto;border:0;outline:2px solid #0087e8;background:rgba(255,255,255,.88);border-radius:0;white-space:pre-wrap;overflow-wrap:anywhere;min-width:0;min-height:0;";
  direct={id:i.id,input,before:clone(i)};document.body.append(input);positionDirect();
  input.addEventListener("input",()=>{i.text=input.value;growText(i);canvas();positionDirect();});
  input.addEventListener("blur",()=>finishDirect());
  input.addEventListener("keydown",e=>{if(e.key==="Escape"){e.preventDefault();finishDirect(true);}else if(e.key==="Enter"&&(e.ctrlKey||e.metaKey)){e.preventDefault();finishDirect();}});
  window.addEventListener("scroll",positionDirect,true);window.addEventListener("resize",positionDirect);
  input.focus({preventScroll:true});if(selectAll)input.select();else input.setSelectionRange(input.value.length,input.value.length);
}
let lastTap={id:null,time:0,x:0,y:0};
holder.addEventListener("pointerdown",e=>{
  const g=e.target.closest("[data-pc-id]"),i=g&&items.find(v=>v.id===Number(g.dataset.pcId));
  if(e.button!==0||i?.kind!=="text"){lastTap.id=null;return;}
  const now=performance.now();
  if(lastTap.id===i.id&&now-lastTap.time<500&&Math.hypot(e.clientX-lastTap.x,e.clientY-lastTap.y)<10){
    e.preventDefault();e.stopImmediatePropagation();lastTap.id=null;editDirect(i);return;
  }
  lastTap={id:i.id,time:now,x:e.clientX,y:e.clientY};
},true);
panel.addEventListener("click",e=>{if(e.target.closest("[data-direct-text]"))editDirect(current());});
holder.tabIndex=0;holder.addEventListener("keydown",e=>{if(e.key==="Enter"&&current()?.kind==="text"){e.preventDefault();editDirect(current());}});
const hint=holder.nextElementSibling;if(hint)hint.textContent="Clique duas vezes no texto para escrever na etiqueta. Enter cria uma nova linha; Ctrl+Enter confirma. Arraste para posicionar.";
const prevCanvas=canvas;canvas=function(){prevCanvas();if(direct)positionDirect();};
style.textContent+="#pcEditor .pc-canvas{display:flex;align-items:center;justify-content:safe center}#pcEditor .pc-canvas svg{height:auto!important;flex:none}#pcEditor .pc-canvas [data-pc-id]{cursor:move}";
listLibrary();refresh();
})();
