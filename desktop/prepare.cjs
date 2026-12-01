'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),cp=require('node:child_process');
const src=path.resolve(__dirname,'..'),dst=path.resolve(process.argv[2]);fs.mkdirSync(dst,{recursive:true});
const older='83bc792a26610bddbcbef143e7b304d3494a7569';
function once(s,a,b){if(!s.includes(a)||s.indexOf(a)!==s.lastIndexOf(a))throw Error('Trecho inesperado: '+a.slice(0,100));return s.replace(a,b)}
function patch(name,s){
 if(name.endsWith('.js')&&!name.endsWith('.bundle.js'))s=s.replace(/(?<![\w.])localStorage(?=\.)/g,'window.PDCStorage');
 if(name==='style.css')s=s.replace(/^@import[^\n]*https?:[^\n]*\n/gm,'');
 if(name==='index.html'){
 s=s.replace(/^.*(?:href|src)="\.\/(?:cloud\.js|monitor-(?:rede|rede-live|direto)\.(?:css|js))[^"]*"[^\n]*\n/gm,'');
 s=once(s,'  <script defer src="./solicitacao-datas.js?v=1"></script>','  <script defer src="./desktop-ui.js"></script>\n  <script defer src="./solicitacao-datas.js?v=1"></script>');
 s=s.replace(/^.*id="monitorRedeTab"[^\n]*\n/gm,'');const a=s.indexOf('        <div id="monitorRedePanel"'),b=s.indexOf('      </section>\n      <section id="printingPage"',a);if(a<0||b<0)throw Error('Painel de rede não localizado');s=s.slice(0,a)+s.slice(b);
 s=s.replace('Aguardando login</span>','Banco local</span>').replace('Controle PDC v2.0 · solicitações integradas','Controle PDC Desktop 0.2.0 · banco local');
 }
 if(name==='app.js'){
 s=once(s,'const CLOUD_MODE = location.protocol === "https:" || location.protocol === "http:";','const CLOUD_MODE = false;');
 s=once(s,'if (!obj || !Array.isArray(obj.items) || !Array.isArray(obj.events) || !Array.isArray(obj.batches)) return emptyData();','if (!obj || !Array.isArray(obj.items) || !Array.isArray(obj.events) || !Array.isArray(obj.batches)) throw Error("Banco local inválido");');
 s=once(s,'} catch (err) { return emptyData(); }','} catch (err) { alert("Falha ao abrir banco local. "+err.message); throw err; }');
 s=once(s,'Salvo neste navegador','Salvo no banco SQLite');
 s=once(s,'    persist(before);\n    selectedIds.clear();','    if(!persist(before)){db=JSON.parse(before);undoStack.pop();render();return false;}\n    selectedIds.clear();');
 s=once(s,'db = JSON.parse(last.data); persist(before); selectedIds.clear(); render();','db = JSON.parse(last.data); if(!persist(before)){db=JSON.parse(before);undoStack.push(last);render();return;} selectedIds.clear(); render();');
 s=once(s,'function executePermanentDelete(chosen,summary){','async function executePermanentDelete(chosen,summary){');s=once(s,'const answer=prompt(','const answer=await window.pdcPrompt(');
 s=once(s,'function resetLoadHistory(){','async function resetLoadHistory(){');s=once(s,'if(executePermanentDelete(chosen,summary))','if(await executePermanentDelete(chosen,summary))');s=once(s,'function emptyLoadTrash(){','async function emptyLoadTrash(){');s=once(s,'    executePermanentDelete(chosen,"Esvaziar','    await executePermanentDelete(chosen,"Esvaziar');
 s=once(s,'    undoStack=[];selectedIds.clear();expandedIds.clear();render();','    undoStack=[];selectedIds.clear();expandedIds.clear();render();\n    try{window.PDCDesktop.compact()}catch(e){toast("Excluído, mas a compactação falhou.",true);return true;}');
 }
 if(name==='solicitacoes.js'){s=once(s,"$('supItems').addEventListener('click',e=>{","$('supItems').addEventListener('click',async e=>{");s=once(s,"$('supReject').addEventListener('click',()=>{","$('supReject').addEventListener('click',async ()=>{");s=s.replace(/\bprompt\(/g,'await window.pdcPrompt(')}
 if(name==='telegram-grupos.js'){s=once(s,'$("tgAddGroup").addEventListener("click",()=>{','$("tgAddGroup").addEventListener("click",async()=>{');s=s.replace(/\bprompt\(/g,'await window.pdcPrompt(')}
 if(name==='telegram-connector.js'){
 s=once(s,'    if(busy)return;\n    if(!window.TelegramBridge)','    if(busy)return;\n    if(!await window.PDCDesktop.networkEnabled()){setNote("Ative Telegram > Permitir conexão nesta execução no menu.",true);return;}\n    if(!window.TelegramBridge)');
 const a=s.indexOf("      '<section class=\"tg-cloud-sync-box\""),b=s.indexOf("      '<div id=\"tgSyncSettingsMount\"></div>';",a);if(a<0||b<0)throw Error('Seção Firebase não localizada');s=s.slice(0,a)+"      '<section class=\"tg-cloud-sync-box\"><strong>Armazenamento local</strong><p>Grupos, tópicos e histórico ficam neste computador.</p></section>'+\n"+s.slice(b);
 }
 if(name==='impressoes-editor.js'){
 const a=s.indexOf('const webFonts={'),b=s.indexOf(';\nconst fallback=',a);if(a<0||b<0)throw Error('Fontes não localizadas');s=s.slice(0,a)+'const webFonts={}'+s.slice(b);
 s=once(s,'const webFonts={};','const systemFonts=new Set(["Arial","Verdana","Tahoma","Calibri","Trebuchet MS","Segoe UI","Helvetica","sans-serif","Arial Narrow","Impact","Georgia","Times New Roman","Garamond","Palatino Linotype","Comic Sans MS","Courier New","Consolas","monospace"]);\nfor(const g of fontGroups)g[1]=g[1].filter(f=>systemFonts.has(f));\nconst webFonts={};');
 s=once(s,'win.focus();win.print();','await window.PDCDesktop.print(d.documentElement.outerHTML,width,height);f.remove();');
 }
 if(name==='impressoes.js')s=once(s,'win.focus();win.print();','await window.PDCDesktop.print(d.documentElement.outerHTML,width,30);f.remove();');
 if(name==='impressoes-precos-balanca.js')s=once(s,'win.focus();win.print();','await window.PDCDesktop.print(d.documentElement.outerHTML,single?mmW:210,single?mmH:297);frame.remove();');
 return s;
}
for(const name of fs.readdirSync(src)){if(!/\.(js|css|html|json)$/.test(name)||/^(cloud\.js|monitor-|telegram-client-source\.js)/.test(name))continue;const old=['impressoes.js','impressoes-editor.js'].includes(name);const raw=old?cp.execFileSync('git',['show',older+':'+name],{cwd:src,maxBuffer:10*1024*1024}).toString('utf8'):fs.readFileSync(path.join(src,name),'utf8');const s=patch(name,raw.replace(/\r\n/g,'\n'));if(name.endsWith('.js'))new vm.Script(s,{filename:name});fs.writeFileSync(path.join(dst,name),s)}
fs.cpSync(path.join(src,'cartaz-modelo'),path.join(dst,'cartaz-modelo'),{recursive:true});fs.copyFileSync(path.join(__dirname,'desktop-ui.js'),path.join(dst,'desktop-ui.js'));
for(const m of fs.readFileSync(path.join(dst,'index.html'),'utf8').matchAll(/(?:src|href)="\.\/([^?"#]+)/g))if(!fs.existsSync(path.join(dst,m[1])))throw Error('Arquivo ausente: '+m[1]);
console.log('Fonte desktop preparada, JavaScript analisado e dependências locais verificadas.');
