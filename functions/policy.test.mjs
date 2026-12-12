import test from "node:test";import assert from "node:assert/strict";
import {DAY,newPolicy,eligible,privileged,deadline,validDays} from "./policy.mjs";
const user=(uid,creationTime,customClaims={})=>({uid,metadata:{creationTime},customClaims});
const cutoff="2026-12-11T00:00:00Z", now=Date.parse("2027-01-20T00:00:00Z");
test("owner, existing and uncertain accounts protected",()=>{assert.equal(newPolicy(user("owner",cutoff),"owner",cutoff).exempt,true);assert.equal(newPolicy(user("old","2026-12-01T00:00:00Z"),"owner",cutoff).exempt,true);assert.equal(newPolicy(user("new",cutoff),"",cutoff).exempt,true);assert.equal(newPolicy(user("new",cutoff),"owner","").exempt,true);assert.equal(privileged(user("admin",cutoff,{admin:true}),"owner"),true);});
test("new accounts default to thirty days",()=>assert.deepEqual(newPolicy(user("new",cutoff),"owner",cutoff),{days:30,exempt:false}));
test("strictly more than thirty days and active only",()=>{const r={state:"active",days:30,exempt:false,lastActivityMs:now-30*DAY};assert.equal(eligible(r,now),false);assert.equal(eligible(r,now+1),true);assert.equal(eligible({...r,exempt:true},now+1),false);assert.equal(eligible({...r,state:"deleting"},now+1),false);assert.equal(deadline(r),now);});
test("missing and invalid data never expire",()=>{assert.equal(eligible(null,now),false);assert.equal(eligible({state:"active",days:0,exempt:false,lastActivityMs:0},now),false);assert.equal(validDays(366),false);assert.equal(validDays(30),true);});
