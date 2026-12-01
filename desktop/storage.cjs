'use strict';
const {DatabaseSync}=require('node:sqlite');
const SESSION='controle-pdc-telegram-sessao-cifrada-v1',MAIN='controle-pdc-v1',MAX=128*1024*1024;
function openStorage(file){
 const db=new DatabaseSync(file);
 db.exec('PRAGMA journal_mode=DELETE; PRAGMA synchronous=FULL; PRAGMA secure_delete=ON; CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
 const get=db.prepare('SELECT value FROM kv WHERE key=?'),put=db.prepare('INSERT INTO kv(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value'),del=db.prepare('DELETE FROM kv WHERE key=?'),list=db.prepare('SELECT key,value FROM kv ORDER BY key');
 function key(k){if(typeof k!=='string'||!k||k.length>256)throw Error('Chave inválida');return k}
 function val(k,v){if(typeof v!=='string'||Buffer.byteLength(v)>MAX)throw Error('Valor inválido ou grande demais');if(k===MAIN){const x=JSON.parse(v);if(!x||!['items','events','batches','requests','requestEvents'].every(a=>Array.isArray(x[a])))throw Error('Banco operacional inválido')}return v}
 return {get(k){return get.get(key(k))?.value??null},set(k,v){key(k);val(k,v);put.run(k,v)},remove(k){del.run(key(k))},compact(){db.exec('VACUUM')},export(){return {format:'ControlePDC-Desktop-v1',exportedAt:new Date().toISOString(),entries:list.all().filter(r=>r.key!==SESSION).map(r=>[r.key,r.value])}},restore(data){if(!data||data.format!=='ControlePDC-Desktop-v1'||!Array.isArray(data.entries)||data.entries.length>1000)throw Error('Backup incompatível');const keys=new Set();for(const row of data.entries){if(!Array.isArray(row)||row.length!==2)throw Error('Registro inválido');const [k,v]=row;key(k);val(k,v);if(keys.has(k)||k===SESSION)throw Error('Chave duplicada ou protegida');keys.add(k)}db.exec('BEGIN IMMEDIATE');try{db.prepare('DELETE FROM kv WHERE key<>?').run(SESSION);for(const [k,v] of data.entries)put.run(k,v);db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}},close(){db.close()}};
}
module.exports={openStorage,MAX,MAIN,SESSION};
