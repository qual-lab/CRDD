// 全画面の補足は同じ前面レイヤーで表示。本文やブラウザの標準ヒントと重ねない。
(()=>{
 const hint=document.createElement("div");
 hint.className="wb-hint";hint.setAttribute("aria-hidden","true");
 hint.setAttribute("popover","manual");app.append(hint);
 let active,source,timer;
 function hide(){
  clearTimeout(timer);
  if(source&&!source.hasAttribute("title"))source.title=hint.textContent;
  source=active=null;
  if(hint.matches(":popover-open"))hint.hidePopover();
 }
 function show(e){
  if(e.pointerType==="touch")return;
  const el=e.target.closest("button,[title],.wb-theme,[data-tip]");
  const owner=el?.closest("button,.wb-theme")||el;
  if(!owner||!app.contains(owner)||owner.matches(".monitor[aria-expanded=true]"))return hide();
  if(owner===active)return;
  hide();
  active=owner;
  source=el.closest("[title]")||owner.querySelector(".pane-icon[title]");
  const label=source?.title||owner.dataset.tip||owner.dataset.label||owner.querySelector(".pane-name")?.textContent||
    (owner.matches(".wb-theme")?"外観テーマ":owner.querySelector("svg")&&!owner.innerText.trim()?owner.getAttribute("aria-label"):"");
  if(!label)return;
  hint.textContent=label;
  source?.removeAttribute("title");
  timer=setTimeout(()=>{
   if(!owner.isConnected||!owner.offsetWidth||!owner.matches(":hover,:focus-visible"))return hide();
   if(!hint.isConnected)app.append(hint);
   hint.showPopover();
   const r=owner.getBoundingClientRect(),rail=owner.closest(".rail");
   const x=rail?r.right+6:r.left+(r.width-hint.offsetWidth)/2;
   const y=rail?r.top:r.bottom+6+hint.offsetHeight>innerHeight?r.top-hint.offsetHeight-6:r.bottom+6;
   hint.style.left=Math.max(5,Math.min(x,innerWidth-hint.offsetWidth-5))+"px";
   hint.style.top=Math.max(5,Math.min(y,innerHeight-hint.offsetHeight-5))+"px";
  },320);
 }
 app.addEventListener("pointerover",show);
 app.addEventListener("focusin",e=>{if(e.target.matches(":focus-visible"))show(e)});
 for(const event of ["pointerout","focusout"])app.addEventListener(event,e=>{
  if(active&&!active.contains(e.relatedTarget))hide();
 });
 for(const event of ["pointerdown","keydown","scroll","resize","click"])window.addEventListener(event,hide,true);
 // 行の空白・状態セルも同じ選択先。子の開閉と文字選択は横取りしない。
 app.addEventListener("click",e=>{
  const row=e.target.closest(".ws-line[role=row],.wv-row:not(.wv-axis)");
  if(!row||e.target.closest("button,a,input,select")||!getSelection().isCollapsed)return;
  row.querySelector("[data-w^='pick:']")?.click();
 });
})();
