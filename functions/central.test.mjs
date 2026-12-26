import {test} from "node:test";
import assert from "node:assert/strict";
import {publication,allowed,roleOf,claim} from "./central.mjs";
test("roles and protected users",()=>{
 for(const actor of ["owner","admin","moderator","user"])assert(!allowed(actor,"owner","block"));
 assert(!allowed("admin","admin","block"));
 assert(!allowed("admin","user","role"));
 assert(!allowed("user","user","clear"));
 assert(!allowed("moderator","user","clear"));
 assert(allowed("moderator","user","unblock"));
 assert(allowed("admin","user","clear"));
 assert.equal(roleOf({uid:"a"},{role:"admin"},""),"user");
});
test("ordered release requires descriptions",()=>{
 const item={type:"Correção",title:"A",description:" D "};
 assert(!publication({version:"1",items:[{...item,description:" "}]}));
 assert(!publication({version:"1",items:[]}));
 assert.deepEqual(publication({version:"1",items:[item,{...item,title:"B"}]}).items.map(x=>x.title),["A","B"]);
});
test("two serialized transactions show each release once",async()=>{
 const ref={},r={state:"active"},seqs=[1,2];
 const tx={get:async x=>x===ref?{data:()=>r}:{docs:seqs.filter(s=>s>x).reverse().map(seq=>({data:()=>({seq})}))},update:(_,v)=>Object.assign(r,v)};
 const feed={where:(_,op,n)=>({orderBy:()=>({limit:()=>n})})};
 assert.equal((await claim(tx,ref,feed)).length,2);
 assert.equal((await claim(tx,ref,feed)).length,0);
 seqs.push(3);assert.deepEqual(await claim(tx,ref,feed),[{seq:3}]);
});
test("Spark stores one cursor per account",async()=>{
 const {pending}=await import("../novidades.js");
 const receipts=new Map();
 const tx={get:async id=>({data:()=>receipts.get(id)}),set:(id,data)=>receipts.set(id,data)};
 assert((await pending(tx,"one")).length);
 assert(!(await pending(tx,"one")).length);
 assert((await pending(tx,"two")).length);
});
