// Publicações que acompanham a versão estática, inclusive no plano Spark.
// Manter seq crescente. Edições do texto não geram um novo aviso.
export const updates=[
  {seq:1,version:"26.12.2026",at:Date.parse("2026-12-26T12:00:00-03:00"),items:[
    {type:"Nova funcionalidade",title:"Novidades do site",description:"As mudanças aparecem juntas no primeiro acesso à Central após uma atualização. Consulte a lista novamente em Configurações gerais → Minha conta."},
    {type:"Melhoria",title:"ERP Administrativo",description:"O modelo da Filial 14 permite copiar o assunto e a mensagem para preparar o e-mail."}
  ]}
];
export async function pending(tx,ref){
  const seen=(await tx.get(ref)).data()?.seq||0;
  const posts=updates.filter(x=>x.seq>seen);
  if(posts.length)tx.set(ref,{seq:Math.max(...posts.map(x=>x.seq))});
  return posts;
}
