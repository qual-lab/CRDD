// D案と部品見本で文言・押下状態・操作領域を共有する。
const sourceButton=h=>(id,label,cls="",off=false)=>'<button type="button" class="'+cls+'" data-r="'+h(id)+'" '+(off?'disabled title="'+h(off)+'"':'')+'>'+label+'</button>';
// 画面と比較見本で同じ入口を使う。表示可否・無効理由・実行処理は各画面で決める。
const creationEntries={
 work:["計画と作業","w","new","新規作成"],
 task:["目標の詳細","w","add","タスク追加"],
 topic:["トピック","r","jr:new","トピックを作成"],
 record:["トピックの詳細","r","jr:add","記録を追加"],
 homework:["宿題","r","jr:new","宿題を追加"],
 report:["宿題の詳細","r","jr:report","報告を追加"],
 meeting:["会議","r","jr:new","会議を登録"],
 child:["サブモジュール","r","addChild","追加"],
 pattern:["除外パターン","r","addRule","パターンを追加"],
 repo:["リポジトリ管理","r","register","リポジトリを登録"],
 space:["ワークスペース管理","r","create","ワークスペースを追加"],
 user:["ユーザー管理","ac","register","ユーザーを登録"],
 category:["AI設定","ac","addClass","分類を追加"]
};
function creationButton(key,off=false){
 const [,scope,cmd,label]=creationEntries[key];
 const cls="primary create-entry";
 if(scope==="r")return sourceButton(buttonEscape)(cmd,"＋ "+label,cls,off);
 const reason=off&&key==="task"?' aria-describedby="wv-reason"':"";
 return '<button type="button" data-'+scope+'="'+cmd+'" class="'+cls+'"'+(off?" disabled":"")+reason+'>＋ '+label+'</button>';
}
const buttonEscape=t=>String(t??"").replaceAll("&","&amp;").replaceAll('"',"&quot;").replaceAll("<","&lt;").replaceAll(">","&gt;");
// 変更の種別は差分量ではなく、比較した二地点の属性から受け取る。
const changeTypes={A:["追加","add"],M:["変更","modify"],D:["削除","delete"],R:["名前変更","rename"],"?":["未追跡","unknown"],"!":["競合","conflict"],S:["サブモジュール","module"]};
function changeMark(kind){
 const [label,type]=changeTypes[kind]||["種別不明","unknown"];
 return '<b class="change-mark '+type+'" title="'+label+'" aria-label="'+label+'">'+(changeTypes[kind]?kind:"—")+'</b>';
}
function changeRow(command,path,kind,on,extra="",cursor=false){
 const h=buttonEscape,name=path.split("/").pop(),dot=name.lastIndexOf(".");
 const parts=path.split("/").slice(0,-1);
 const dir=parts.length>2&&path.length-name.length>30?[parts[0],"…",parts.at(-1)]:parts;
 const label=dot>0?"<span>"+h(name.slice(0,dot))+"</span>"+h(name.slice(dot)):h(name);
 const desc=h(path)+" · "+(changeTypes[kind]?.[0]||"種別不明");
 return '<button type="button" class="rx-row rx-file'+(on?" on":"")+(cursor?" cursor":"")+'" data-r="'+h(command)+'" title="'+desc+'" aria-label="'+desc+'" aria-pressed="'+on+'">'+
  changeMark(kind)+'<span class="rx-filename"><strong>'+label+'</strong><small><bdi dir="ltr">'+h(dir.join("/")+"/")+'</bdi></small></span>'+extra+'</button>';
}
function listSearch(title,value,key="query",attr="query"){
 const h=buttonEscape;
 return '<label class="list-search'+(value?' applied':'')+'"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="8" cy="8" r="5.5"/><path d="m12 12 5 5"/></svg>'+
  '<input type="search" data-'+attr+'="'+key+'" aria-label="'+h(title)+'" placeholder="'+h(title)+'" value="'+h(value)+'"></label>';
}
function listChoice(name,control,active,sort=false){
 const order='<svg width="16" height="16" viewBox="0 0 18 18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M4 15V3L1 6m3-3 3 3M9 4h8M9 9h6M9 14h4"/></svg>';
 return '<label class="list-choice'+(active?' applied':'')+'">'+(sort?order:buttonEscape(name))+control+icon("down",12)+'</label>';
}
function listFilters(fields,count,total,reset=""){
 return '<div class="list-filters">'+fields+'<span class="list-count" role="status">'+count+' / '+total+' 件</span>'+reset+'</div>';
}
function sourceButtons(B){
 function toggle(id,label,on,disabled=false){
  return B(id,label,on?"rx-toggle on":"rx-toggle",disabled)
   .replace("<button ",'<button aria-pressed="'+!!on+'" ');
 }
 function selection(key,on,count,total){
  const id="pick-"+key;
  return '<div class="rx-selection">'+toggle("multi:"+key,"複数選択",on,!total&&!on)+
   '<button type="button" class="rx-arrow" popovertarget="'+id+'" aria-label="選択操作" aria-expanded="false" '+(!total?"disabled":"")+'>'+icon("down",13)+'</button>'+
   '<div class="rx-choice" id="'+id+'" popover="auto" role="group" aria-label="選択操作">'+
   B("all:"+key,"すべて選択","",!on||!total||count===total)+B("none:"+key,"選択解除","",!on||!total||!count)+'</div></div>';
 }
 function actions(key,off){
  const upper=key==="index";
  return '<div class="rx-actions">'+(upper?"":B("discard","変更を破棄","danger",off))+
   B("stage:"+key,upper?"− ステージ解除":"＋ ステージ","primary",off)+'</div>';
 }
 function diff(split,wrap){
  return '<div class="rx-actions">'+toggle("split","左右比較",split)+toggle("wrap","折り返し",wrap)+folds("foldAll")+"</div>";
 }
 function folds(id){
  return ["すべて展開","すべて折り畳み"].map((label,i)=>B(id+":"+i,paneIcon(i?"collapseAll":"expandAll",label))).join("");
 }
 function group(title,key,folded,counts,tools,extra=""){
  const fold=["index","changes","conflicts"].includes(key)?B("fold:"+key,paneIcon(folded?"right":"down",folded?"展開":"折り畳む"),"link"):"";
  return '<div class="rx-bar">'+fold+'<b>'+title+'</b><span class="rx-count">'+counts+'</span>'+extra+'<span class="spacer"></span>'+tools+'</div>';
 }
 return {toggle,selection,actions,diff,folds,group};
}
// 上下ペインのスクロール境界を越えるメニュー。Esc・外側クリックはブラウザの通常動作。
document.addEventListener("beforetoggle",e=>{
 const menu=e.target;
 if(!menu.matches(".rx-choice"))return;
 const trigger=menu.previousElementSibling,opening=e.newState==="open";
 trigger.setAttribute("aria-expanded",String(opening));
 if(!opening)return;
 const r=trigger.getBoundingClientRect();
 menu.style.left=Math.max(4,Math.min(innerWidth-152,r.right-148))+"px";
 menu.style.top=(r.bottom+104>innerHeight?Math.max(4,r.top-100):r.bottom+4)+"px";
},true);
document.addEventListener("keydown",e=>{
 const menu=document.querySelector(".rx-choice:popover-open");
 if(menu&&e.key==="Escape"){
  e.preventDefault();e.stopImmediatePropagation();
  menu.hidePopover();menu.previousElementSibling.focus({preventScroll:true});
 }
},true);
