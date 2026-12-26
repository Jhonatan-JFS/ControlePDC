export const categories=["Nova funcionalidade","Melhoria","Correção","Remoção","Aviso importante"];
export function publication(data){
  const clean=(s,max)=>typeof s==="string" && s.trim().length<=max?s.trim():"";
  const version=clean(data.version,40);
  if(!version||!Array.isArray(data.items)||!data.items.length||data.items.length>30)return null;
  const items=data.items.map(x=>({type:x?.type,title:clean(x?.title,100),description:clean(x?.description,900)}));
  return items.every(i=>categories.includes(i.type)&&i.title&&i.description)?{version,items}:null;
}
export function roleOf(user,record,owner){
  if(!owner)return "user";
  if(user.uid===owner)return "owner";
  if(user.customClaims?.admin||user.customClaims?.owner)return "admin";
  return ["admin","moderator"].includes(record?.role)?record.role:"user";
}
export function allowed(actor,target,op){
  if(target==="owner")return false;
  if(actor==="owner")return true;
  if(target!=="user")return false;
  return actor==="admin"?["block","unblock","clear","policy"].includes(op):
    actor==="moderator"&&["block","unblock"].includes(op);
}
// Allocate a single delivery cursor per UID, including across concurrent tabs.
export async function claim(tx,ref,feed){
  const record=(await tx.get(ref)).data();
  if(record?.state!=="active")return [];
  const changes=(await tx.get(feed.where("seq",">",record.seen||0).orderBy("seq","desc").limit(30))).docs.map(d=>d.data());
  if(changes.length)tx.update(ref,{seen:changes[0].seq});
  return changes;
}
