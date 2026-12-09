/* Datas dos formulários de Solicitações e Telegram.
 * Formato exibido: DD/MM/AAAA. Não altera dados históricos automaticamente. */
(() => {
  "use strict";
  function normalize(value) {
    const raw=String(value??"").trim();
    if(!raw)return "";
    let day,month,year;
    let m=raw.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/);
    if(m){
      day=Number(m[1]);month=Number(m[2]);
      year=Number(m[3].length===2?"20"+m[3]:m[3]);
    }else if((m=raw.match(/^(\d{2})(\d{2})(\d{4})$/))){
      day=Number(m[1]);month=Number(m[2]);year=Number(m[3]);
    }else if((m=raw.match(/^(\d{4})-(\d{2})-(\d{2})$/))){
      // Compatibilidade com datas em ISO em rascunhos importados.
      year=Number(m[1]);month=Number(m[2]);day=Number(m[3]);
    }else return null;
    if(year<1000||year>9999||month<1||month>12||day<1||day>31)return null;
    const check=new Date(year,month-1,day,12);
    if(check.getFullYear()!==year||check.getMonth()!==month-1||check.getDate()!==day)return null;
    return String(day).padStart(2,"0")+"/"+String(month).padStart(2,"0")+"/"+String(year).padStart(4,"0");
  }
  function mask(value) {
    const raw=String(value??"");
    if(/^\d{4}-\d{2}-\d{2}$/.test(raw))return normalize(raw)||raw;
    const digits=raw.replace(/\D/g,"").slice(0,8);
    if(digits.length<=2)return digits;
    if(digits.length<=4)return digits.slice(0,2)+"/"+digits.slice(2);
    return digits.slice(0,2)+"/"+digits.slice(2,4)+"/"+digits.slice(4);
  }
  function input(target) {
    if(!target||!target.hasAttribute?.("data-date-input"))return false;
    const raw=target.value||"";
    const cursor=typeof target.selectionStart==="number"?target.selectionStart:raw.length;
    const digitsBefore=raw.slice(0,cursor).replace(/\D/g,"").length;
    const formatted=mask(raw);
    if(raw!==formatted){
      target.value=formatted;
      let next=0,seen=0;
      while(next<formatted.length&&seen<digitsBefore){
        if(/\d/.test(formatted[next]))seen++;
        next++;
      }
      if(typeof target.setSelectionRange==="function"){
        try{target.setSelectionRange(next,next);}catch(_){}
      }
    }
    target.removeAttribute?.("aria-invalid");
    return true;
  }
  function blur(target) {
    if(!target||!target.hasAttribute?.("data-date-input"))return false;
    const raw=String(target.value||"").trim();
    const formatted=normalize(raw);
    if(formatted!==null)target.value=formatted;
    if(raw&&formatted===null)target.setAttribute?.("aria-invalid","true");
    else target.removeAttribute?.("aria-invalid");
    return true;
  }
  const meses=["JANEIRO","FEVEREIRO","MARÇO","ABRIL","MAIO","JUNHO","JULHO","AGOSTO","SETEMBRO","OUTUBRO","NOVEMBRO","DEZEMBRO"];
  const unaccented=value=>String(value||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toUpperCase().trim();
  // Validade promocional admite tanto precisão de dia quanto mês/ano.
  function validity(value){
    const raw=String(value??"").trim();
    if(!raw)return "";
    let m=raw.match(/^([A-Za-zÀ-ÿÇç]+)[\s/.\-]+(\d{4})$/u);
    if(m){
      const index=meses.findIndex(n=>unaccented(n)===unaccented(m[1]));
      const year=Number(m[2]);
      return index>=0 && year>=1000 && year<=9999?meses[index]+"/"+m[2]:null;
    }
    m=raw.match(/^(\d{1,2})[/.\-](\d{4})$/)||raw.match(/^(\d{2})(\d{4})$/);
    if(m){
      const month=Number(m[1]),year=Number(m[2]);
      return month>=1&&month<=12&&year>=1000&&year<=9999?meses[month-1]+"/"+m[2]:null;
    }
    return normalize(raw);
  }
  function validityInput(target){
    if(!target||!target.hasAttribute?.("data-validity-input"))return false;
    // Sem máscara ambígua: 12/2026 (mês) e 01/12/2026 (dia) são distintos.
    target.removeAttribute?.("aria-invalid");
    return true;
  }
  function validityBlur(target){
    if(!target||!target.hasAttribute?.("data-validity-input"))return false;
    const raw=String(target.value||"").trim(),formatted=validity(raw);
    if(formatted!==null)target.value=formatted;
    if(raw&&formatted===null)target.setAttribute?.("aria-invalid","true");
    else target.removeAttribute?.("aria-invalid");
    return true;
  }
  window.SolicitacaoDatas={normalize,mask,input,blur,validity,validityInput,validityBlur};

})();