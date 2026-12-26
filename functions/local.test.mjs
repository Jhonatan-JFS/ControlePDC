import test from "node:test";
import assert from "node:assert/strict";
import {inventory,clean,routine} from "../local-admin.js";
function store(){
 const m=new Map();
 return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};
}
test("limpeza isolada, preserva outros dados",()=>{
 const s=store();
 for(const id of ["a","b"])for(const r of inventory(id,s).slice(0,4))s.setItem(r.key,"abc");
 assert.equal(clean("a",s,[inventory("a",s)[1]]),3);
 assert.equal(inventory("a",s).filter(r=>r.size).length,3);
 assert.equal(inventory("b",s).filter(r=>r.size).length,4);
 assert.throws(()=>clean("a",s,[inventory("b",s)[0]]));
});
test("bloqueia seleção desatualizada e alterações pendentes",()=>{
 const s=store(),rows=inventory("a",s);
 s.setItem(rows[0].key,"a");
 const selected=inventory("a",s).slice(0,1);
 s.setItem(rows[0].key,"b");
 assert.throws(()=>clean("a",s,selected));
 s.setItem(rows[4].key,"pendente");
 assert.throws(()=>clean("a",s,inventory("a",s).slice(0,1)));
 assert.equal(s.getItem(rows[0].key),"b");
});
test("rotina opcional de sete dias só remove cache",()=>{
 const s=store(),rows=inventory("a",s);
 for(const r of rows.slice(0,4))s.setItem(r.key,"x");
 routine("a",s,1e10);
 assert.equal(s.getItem(rows[0].key),"x");
 s.setItem("controle-pdc-v1-routine-a","1");
 routine("a",s,604800000);
 assert.equal(s.getItem(rows[0].key),"x");
 routine("a",s,604800001);
 assert.equal(s.getItem(rows[0].key),null);
 assert.equal(inventory("a",s).filter(r=>r.size).length,3);
});
