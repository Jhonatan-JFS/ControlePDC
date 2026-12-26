(function badgeModule(){
  "use strict";
  const root=document.getElementById("printingPage");
  const tabs=root?.querySelector(".pc-tabs");
  const fixed=root?.querySelector(".pr-layout");
  const editor=root?.querySelector("#pcEditor");
  const prices=root?.querySelector("#pbPanel");
  if(!tabs||!fixed||!editor||!prices||root.querySelector("#badgePanel"))return;

  const tab=document.createElement("button");
  tab.type="button";
  tab.className="btn btn-soft";
  tab.id="badgeTab";
  tab.textContent="Crachás";
  tab.setAttribute("aria-pressed","false");
  tab.setAttribute("aria-controls","badgePanel");
  tabs.append(tab);

  const panel=document.createElement("section");
  panel.id="badgePanel";
  panel.hidden=true;
  panel.setAttribute("aria-labelledby","badgeTab");
  prices.after(panel);

  // Unique browser origin, no access to PDC account/storage, no form submissions.
  // Only scripts and print/confirm dialogs are enabled.
  const frame=document.createElement("iframe");
  frame.title="Gerador de crachás — código de barras e QR Code";
  frame.setAttribute("sandbox","allow-scripts allow-modals");
  frame.setAttribute("referrerpolicy","no-referrer");
  Object.assign(frame.style,{display:"block",width:"100%",height:"760px",border:"0",background:"transparent"});
  panel.append(frame);
  let loaded=false;

  window.addEventListener("message",event=>{
    if(event.source!==frame.contentWindow||event.origin!=="null")return;
    if(event.data?.type!=="pdc-badge-height")return;
    const height=event.data.height;
    if(Number.isFinite(height)&&height>10&&height<=100000)frame.style.height=Math.ceil(height)+"px";
  });

  tabs.addEventListener("click",event=>{
    const selected=event.target.closest("button");
    if(!selected||!tabs.contains(selected))return;
    if(selected===tab){
      fixed.hidden=editor.hidden=prices.hidden=true;
      panel.hidden=false;
      tabs.querySelectorAll("button").forEach(button=>button.setAttribute("aria-pressed",String(button===tab)));
      if(!loaded){
        loaded=true;
        frame.src="./impressoes-crachas.html?v=1";
      }
    }else{
      panel.hidden=true;
      tab.setAttribute("aria-pressed","false");
    }
  });
})();
