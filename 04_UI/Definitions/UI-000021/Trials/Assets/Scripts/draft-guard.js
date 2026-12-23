// 破棄する境界だけを保護する。親のフォームを描き直さず、確認を別の層に置く。
window.draftGuard=(()=>{
 let last,anchor,baseline,owner,question;
 const form=()=>document.querySelector(".product dialog[open]");
 const fields='input:not([readonly]):not([type=hidden]),textarea:not([readonly]),select';
 const values=d=>JSON.stringify([...d.querySelectorAll(fields)].map(x=>x.type==="checkbox"||x.type==="radio"?x.checked:x.value));
 const changed=()=>owner&&owner===form()&&baseline!==undefined&&values(owner)!==baseline;
 const remember=e=>{
  const el=e.target;
  if(el.matches(fields)&&!question){last=el;if(edit?.node.contains(el))edit.field=el}
 };
 document.addEventListener("focusin",remember,true);
 document.addEventListener("input",remember,true);
 function ask(title,detail,discard,label="変更を破棄"){
  if(question)return;
  const parent=form(),f=last?.isConnected&&(!parent||parent.contains(last))?last:document.activeElement;
  const start=f.selectionStart,end=f.selectionEnd,scroll=[];
  for(let el=f;el;el=el.parentElement)scroll.push([el,el.scrollLeft,el.scrollTop]);
  const box=question=document.createElement("dialog");
  box.className="discard-question";box.setAttribute("aria-labelledby","discard-title");box.setAttribute("aria-describedby","discard-body");
  box.innerHTML='<h2 id="discard-title"></h2><p id="discard-body"></p><div><button autofocus>編集を続ける</button><button class="danger">変更を破棄</button></div>';
  box.querySelector(".danger").textContent=label;
  box.querySelector("h2").textContent=title;box.querySelector("p").textContent=detail;
  const finish=drop=>{
   box.close();box.remove();question=null;
   if(drop)return discard();
   f.focus({preventScroll:true});
   if(start!=null)f.setSelectionRange(start,end);
   for(const [el,x,y] of scroll)el.scrollTo(x,y);
  };
  box.oncancel=e=>{e.preventDefault();e.stopPropagation();finish(false)};
  box.onclick=e=>{e.stopPropagation();if(e.target.tagName==="BUTTON")finish(e.target.classList.contains("danger"))};
  document.querySelector(".product").append(box);box.showModal();
 }
 function abandon(next){
  const d=form();if(!changed())return next();
  const title=d.querySelector("h2").innerText;
  const json=title==="AI設定の詳細",minutes=title==="議事録を編集";
  const name=d.querySelector('[data-field="title"]')?.value;
  ask((json?"JSON":minutes?"議事録":title)+"の変更を破棄しますか？",
    (name?"「"+name+"」の":"")+(json?"未反映のJSONだけを破棄します。反映済みの設定の下書きは残ります。":title+"のフォームに入力した未保存の内容をすべて破棄します。保存済みの記録は残ります。"),next);
 }
 function register(d,title){
  owner=d;baseline=undefined;
  d.classList.remove("desk-sheet","desk-pop","desk-long");
  d.style.removeProperty("inset");
  if(/^(議事録を編集|会議を登録|トピックを|報告を追加|記録を追加|宿題を追加|判断を記録|作業分類を追加|分類名を変更|表示名を変更)/.test(title)){
   d.classList.add("desk-sheet");if(title==="議事録を編集")d.classList.add("desk-long");
  }
  if(/^(新規作成|機能を選択)/.test(title)&&anchor?.isConnected){
   d.classList.add("desk-pop");
   const r=anchor.getBoundingClientRect();
   const y=r.bottom+d.offsetHeight+8<innerHeight?r.bottom+4:Math.max(6,r.top-d.offsetHeight-4);
   d.style.inset=y+"px auto auto "+Math.max(6,Math.min(r.left,innerWidth-d.offsetWidth-8))+"px";
  }
  if(d.querySelector(".rx-form,.ac-dialog")&&d.querySelector("textarea:not([readonly]),input:not([readonly]):not([data-field=match]):not([type=checkbox]),.rx-form select"))baseline=values(d);
  d.oncancel=e=>{e.preventDefault();abandon(()=>d.close())};
 }
 document.addEventListener("keydown",e=>{
  if(e.key!=="Escape"||e.isComposing)return;
  if(!(question||form())){
   if(edit){e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)leaveEdit(edit.cancel);return}
   const close=document.querySelector('.ws-inspect [data-w=dismissInline],form.ws-edit [data-w=discard],.ac [data-ac=abort]');
   if(close&&!e.repeat){e.preventDefault();e.stopImmediatePropagation();close.click()}
   return;
  }
  e.stopImmediatePropagation();e.preventDefault();
  if(e.repeat===true)return;
  if(question)question.querySelector("button").click();
  else {const d=form();abandon(()=>d.close())}
 },true);
 document.addEventListener("click",e=>{
  if(question)return;
  const b=e.target.closest("button"),d=form();
  if(b&&!d)anchor=b;
  if((b?.dataset.act==="nav:"+s.page||b?.dataset.act===s.page)&&!d){e.stopImmediatePropagation();return}
  if(!d)return;
  const r=d.getBoundingClientRect();
  if(b?.matches('[data-act=close],[data-ac=cancel],[data-r=cancel]')||e.target===d&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)){
   e.preventDefault();e.stopImmediatePropagation();abandon(()=>d.close());
  }
 },true);
 // 詳細を描き直してもフォーム自体を再利用する。履歴やURLには入力値を渡さない。
 let edit;
 function start({title,detail,html,place,save,cancel,restore}){
  const node=document.createElement("div");
  node.className="inline-editor";
  node.innerHTML=html;
  edit={title,detail,node,place,cancel,restore,initial:values(node),field:node.querySelector(fields)};
  node.querySelector("[data-apply]")?.addEventListener("click",()=>{
   const error=save(node);
   if(error)node.querySelector("[role=alert]").textContent=error;
  });
  node.querySelector("[data-cancel]").onclick=()=>leaveEdit(cancel);
  return node;
 }
 function mount(){
  if(!edit)return;
  const {place,node,field}=edit;
  if(!place(node))return;
  if(field&&node.offsetHeight&&!form()){
   field.focus({preventScroll:true});
   if(edit.first!==false&&!node.classList.contains("jr-inline"))node.scrollIntoView({block:"nearest"});
  }
  edit.first=false;
 }
 function edited(){return edit&&values(edit.node)!==edit.initial}
 function end(){edit?.node.remove();edit=null}
 function leaveEdit(next){
  const finish=()=>{
   const {node,cancel}=edit;
   edit.restore?.(node);
   end();next();
   // 次の操作が別の確認で止まっても、空の編集枠を残さない。
   if(!edit&&node.classList.contains("ai-json")&&document.querySelector(".ac-body:empty"))cancel();
  };
  if(!edited())return finish();
  last=edit.field;
  ask(edit.title+"の変更を破棄しますか？",edit.detail,finish);
 }
 // 一覧のスクロール、絞り込み、幅変更と入力を終了する操作を分ける。
 document.addEventListener("click",e=>{
  if(!edit||question)return;
  const b=e.target.closest("button");
  if(!b||b.disabled||!app.contains(b)||edit.node.contains(b))return;
  const {act,r,ac}=b.dataset;
  if(act==="nav:"+s.page||r==="jr:"+s.page||r==="jr:select:"+edit.node.dataset.subject)return;
  if(/^(nav:|back$|reset$|run:|settings$|users$|origin$)/.test(act)||
     /^(use:|manage:|jr:(?!jump:|resetList))/.test(r)||
     /^(class:|tab:|reload$|discard$|logout$|toLogin$|verify$|json$|rename$|addClass$|removeClass$|override:)/.test(ac)){
   e.preventDefault();e.stopImmediatePropagation();
   leaveEdit(()=>b.click());
  }
 },true);
 document.addEventListener("change",e=>{
  if(!edit||question||edit.node.contains(e.target))return;
  const el=e.target,{choice,acfield,val}=el.dataset;
  if(["scope","config"].includes(acfield)||["repo","space"].includes(choice)||val==="jr-user"||acfield?.startsWith("choice:")){
   const value=el.value;
   el.value=el.querySelector("[selected]")?.value??el.options[0].value;
   e.stopImmediatePropagation();
   leaveEdit(()=>{el.value=value;el.dispatchEvent(new Event("change",{bubbles:true}))});
  }
 },true);
 function dirty(){return edited()||changed()||accessDesk.dirty()||workDesk.hasDraft()}
 function guard(next){
  if(form())return abandon(()=>{form()?.close();guard(next)});
  if(edit)return leaveEdit(()=>guard(next));
  accessDesk.guard(()=>workDesk.guard(next));
 }
 addEventListener("beforeunload",e=>{
  if(dirty()||reviewDesk.hasDraft()){e.preventDefault();e.returnValue=true}
 });
 return {ask,register,dirty,guard,formDirty:()=>!!(question||changed()||edited()),start,mount,end,editing:()=>!!edit};
})();
