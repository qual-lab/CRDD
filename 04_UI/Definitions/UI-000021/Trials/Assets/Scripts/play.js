
// 同じ対象を開いても、表示位置・条件は開いた側に属する。
const outsideTrial=()=>s.repo!=="Atlas"||s.space!=="ui-perf";
const canRename=()=>s.repo==="Atlas"&&!is("read")&&!is("offline");
const workspaceName=()=>s.repo==="Atlas"?spaceLabel(s.space):"Direct";
const view=id=>({id,y:0,x:0,line:0,filter:-1,staged:id==="tree"?hasDelta(true):true,file:0,commit:id.startsWith("diff")?Number(id.at(-1)):0,wrap:false,split:false});
const pair=(left,right)=>({panes:[left,right].map(id=>({tabs:[view(id)],index:0})),active:0});
const reading=app.hasAttribute("data-reading");
const fresh=()=>({pair:0,pairs:[pair("home","decision"),pair("work","task3"),pair(sourceOwner(0),"diff0")],cursor:0,stack:reading?[view("home")]:["catalog","atlas","home"].map(view)});
let state=fresh(),origin=null;
const current=()=>state.pairs[state.pair];
const pane=i=>current().panes[i];
const shown=i=>desk?pane(i).tabs[pane(i).index]:reading?state.stack[state.cursor]:state.stack.at(-1);
function remember(){
 for(const el of app.querySelectorAll("[data-scroll]")){
  if(!el.clientHeight)continue;
  const v=shown(+el.dataset.scroll),box=el.querySelector(".codebox");
  v.y=el.scrollTop;
  if(app.hasAttribute("data-edition")){
   v.bodyY=el.querySelector("article").scrollTop;
   v.refsY=el.querySelector("aside").scrollTop;
  }
  rememberAttempts(el,v);
  if(box){v.line=box.scrollTop;v.x=box.scrollLeft}
 }
}
function reveal(id,side=0){
 if(reading)return visit(id);
 if(!desk){
  if(shown(0).id!==id)state.stack.push(view(id));
  return;
 }
 const p=pane(side);
 const index=p.tabs.findIndex(v=>v.id===id);
 p.index=index<0?p.tabs.push(view(id))-1:index;
 current().active=side;
}
function header8(){
 const spaces=s.repo==="Atlas"?{"ui-perf":"ui-perf",direct:spaceLabel("direct"),docs:"docs-rev"}:{direct:"Direct"};
 return `<header class="bar"><img src="../../../../Assets/Brand/crdd-brand-icon-512x512.jpg" alt="CRDD">
 ${choose("repo",{Atlas:"Atlas",Orbit:"Orbit"},s.repo,"リポジトリ")}<i></i>${choose("space",spaces,s.space,"作業領域")}
 ${outsideTrial()?"":desk?'<span class="center">Atlas Review　 /　 作業デスク</span>':btn("search",icon("repo")+" 対象を探す　 作業、変更…","center")}
 <span class="push">${choose("theme",window.designThemes,theme,"テーマ")}${monitorButton()}</span></header>
 <section id="executions" aria-labelledby="monitor-title" hidden></section>
 ${is("offline")?'<div class="alert">接続断　'+observedAt+' の最終取得値。実行状態は不明です。</div>':""}`;
}
const navItems=[["home","summary","概要"],["road","road","計画"],["work","work","作業"],["decision","topics","公開判断"],["actions","flag","対応事項"],["tree","git","ソース管理"],["settings","settings","設定"]];
const nav8=()=>navItems.map(([key,k,n])=>btn("nav:"+key,icon(k,17)+n,"navitem",shown(0).id===key?'aria-current="page"':"")).join("");
function side8(i){
 const p=pane(i), v=shown(i);
 const tabs=p.tabs.map((t,j)=>btn("tab:"+j,labels[t.id],"tab",j===p.index?'aria-current="page"':"")).join("");
 return `<section data-side="${i}" class="column ${i===current().active?"active":""}">
 <div class="tabs"><div class="tablist">${tabs}</div>${btn("pick","＋","icon plus",'title="ここに開く" aria-label="ここに開く"')}
 ${btn("remove",icon("close"),"icon",`aria-label="現在のタブを閉じる" ${p.tabs.length===1?"disabled":""}`)}</div>
 <article tabindex="-1" data-scroll="${i}">${content(v)}</article></section>`;
}
function pairs8(){
 return state.pairs.map((pr,i)=>btn("pair:"+i,icon("workspace")+pr.panes.map(p=>labels[p.tabs[p.index].id]).join(" ＋ "),"navitem",state.pair===i?'aria-current="page"':"")).join("")+btn("swap",icon("changes")+"左右を交換","navitem");
}
function desk8(){
 const menu=current().panes.map((p,i)=>chooseBtn("side:"+i,(i?"右　":"左　")+labels[shown(i).id],current().active===i));
 return `<div class="mobilebar">${btn("menu",icon("menu"),"icon",'aria-label="メニュー"')}${menu.join("")}${btn("pick","開く","chip")}</div>
 <div class="desk"><aside><strong>ナビゲーター</strong><div class="nav-list">${nav8()}<strong>開いている組</strong>${pairs8()}<small>一覧やリンクを選ぶと反対側に開きます。列の「＋」から好きな対象を開けます。</small></div></aside>
 ${side8(0)}${side8(1)}
 <div class="log">${btn("monitor",icon("signal")+" 実行モニター","jump")}　│　ui-perf　 ${is("offline")?"状態不明":runLink()}</div></div>`;
}
function runLink(){
 const run=visibleRuns().find(r=>r.space===s.space&&r.state==="実行中");
 return run?link("task"+tasks.findIndex(t=>t.id===run.id),[run.id,run.title,run.ai,run.state].join("　·　")):"実行中の作業なし";
}


function book8(){
 const stack=state.stack,depth=stack.length,v=stack.at(-1);
 const spine=stack.slice(0,-1).map((t,i)=>btn("back:"+i,`<b>${String(i+1).padStart(2,"0")}</b><span>${labels[t.id]}</span>${icon("back")}`,"spine")).slice(-4);
 return `<nav>${btn("search",icon("menu")+"全対象の索引","jump")}${nav8()}</nav>
 <div class="book">${spine.join("")}<section>
 <div class="folio">${btn("trail",icon("time")+"履歴 "+depth,"jump")}<b>${labels[v.id]}</b>
 <span class="push">${depth>1?btn("back:"+(depth-2),icon("back")+labels[stack.at(-2).id],"jump"):""}</span></div>
 <div class="page" data-scroll="0" tabindex="-1"><article>${content(v)}</article><aside>${margin(v)}</aside></div></section></div>`;
}


function render(focus=false){
 const navTop=app.querySelector(".nav-list")?.scrollTop||0;
 app.dataset.theme=theme;
 if(managementSample)return managementPreview();
 const body=outsideTrial()?`<article class="other">${btn("origin",icon("back")+"元の作業領域へ","jump")}${s.runId?runDetail():`<h1>${s.repo}　/　${workspaceName()}</h1><p>この領域の内容は試行対象外です。切替では実行を停止しません。</p>`}</article>`:desk?desk8():reading?reader():book8();
 app.innerHTML=header8()+body+`<footer>${icon("workspace",14)}${s.space==="direct"?"Direct":"Isolation"}　/　${is("read")?"閲覧のみ":"レビュー担当"}<span class="push">${plan}　 ·　 模擬データ　${observedAt}</span></footer><dialog></dialog>`;
 markSyntax();
 const navList=app.querySelector(".nav-list");
 if(navList)navList.scrollTop=navTop;
 app.querySelectorAll("[data-scroll]").forEach(el=>{
  const i=Number(el.dataset.scroll),v=shown(i),box=el.querySelector(".codebox");
  el.scrollTop=v.y;
  if(app.hasAttribute("data-edition")){
   el.querySelector("article").scrollTop=v.bodyY||0;
   el.querySelector("aside").scrollTop=v.refsY||0;
  }
  if(box)box.scrollTo(v.x,v.line);
  if(focus&&i===current().active)el.focus({preventScroll:true});
 });
 app.querySelectorAll(".tablist").forEach(el=>{
  const active=el.querySelector("[aria-current]");
  el.scrollLeft=Math.max(0,active.offsetLeft+active.offsetWidth-el.clientWidth);
 });
}
function picker(side){
 modal(desk?(side?"右に開く":"左に開く"):"全対象の索引",'<div class="results"></div>',
  '<input type="search" placeholder="名前・ID・変更内容で検索" aria-label="対象を探す">');
 const input=$("dialog input");
 function results(){
  const q=input.value.trim().toLowerCase();
  $(".dialog-body").scrollTop=0;
  $(".results").innerHTML=Object.entries(directory).filter(([,v])=>v.toLowerCase().includes(q)).map(([id,n])=>btn("pickItem:"+id+":"+side,n,"wide")).join("")||emptyList("該当する対象はありません。");
 }
 input.oninput=results;
 input.onkeydown=e=>{if(e.key==="Enter"&&!e.isComposing)$(".results button")?.click()};
 results();input.focus();
}

function moveSpace(repo,space,runId=null){
 if(!outsideTrial())origin=state;
 Object.assign(s,{repo,space,runId});
 if(!outsideTrial()){
  state=origin||state;
  origin=null;
  if(runId){
   const r=visibleRuns().find(item=>item.id===runId&&item.space===space);
   if(r)reveal(r.id===tasks[0].id?"attempt"+(Number(r.attempt)-1):"task"+tasks.findIndex(t=>t.id===r.id),desk?1:0);
  }
 }
 render(true);
}
function act8(key,side){
 const [action,arg,extra]=key.split(":"),i=Number(arg),v=shown(side),p=pane(side);
 const dialog=$("dialog");
 if(action==="dismiss")return hideMonitor();
 if(action==="monitor")return $("#executions").hidden?showMonitor():hideMonitor();
 if(action==="close")return dialog.close();
 remember();
 if(action==="run"){
  const r=visibleRuns().find(r=>r.id===arg);
  if(!r)return;
  hideMonitor();
  return moveSpace(s.repo,r.space,r.id);
 }
 hideMonitor(false);
 switch(action){
 case "actionItem":return showActionItem(i);
 case "decisionItem":return showDecision(i);
 case "openGoal":{
   const target=1-side;
   reveal("work",target);
   Object.assign(shown(target),{filter:objectiveIds.indexOf("OBJ-019"),y:0});
   break;
 }
 case "origin":return moveSpace("Atlas","ui-perf");
 case "search":return picker(0);
 case "pick":return picker(side);
 case "menu":return modal("作業デスク",`<div class="results">${nav8()}<h3>開いている組</h3>${pairs8()}</div>`);
 case "pickItem":reveal(arg,+extra);break;
 case "nav":reveal(arg,0);break;
 case "open":reveal(arg,desk?1-side:0);break;
 case "side":current().active=i;break;
 case "tab":p.index=i;current().active=side;break;
 case "remove":if(p.tabs.length>1){p.tabs.splice(p.index,1);p.index=Math.max(0,p.index-1)}break;
 case "swap":current().panes.reverse();current().active=1-current().active;break;
 case "pair":state.pair=i;break;
 case "visit":state.cursor=i;break;
 case "visited":return visitList();
 case "back":state.stack.length=i+1;break;
 case "trail":return modal("閲覧履歴",`<div class="results">${state.stack.map((v,j)=>btn("back:"+j,(j+1)+"　"+(directory[v.id]||labels[v.id]),"wide")).reverse().join("")}</div>`);
 case "filter":v.filter=i;break;
 case "file":v.file=i;v.x=v.line=0;break;
 case "split":case "wrap":v[action]=!v[action];break;
 case "staged":case "unstaged":v.staged=action==="staged";break;
 case "prepare":
  if(!canStage()||!hasDelta(arg==="Unstage"))return;
  return modal(arg+" · 模擬",`<p>${s.repo} / ${s.space} · r${s.revision}<br>${paths[0]}</p><p>${arg==="Stage"?"作業中の変更をすべてステージします。":"ステージから外します。作業中の内容は残ります。"}</p>
  ${group(btn("confirm:"+s.revision+":"+arg,arg,"chip"),btn("close","キャンセル","chip"))}`);
 case "changed":s.revision++;return modal("版が変わりました","<p>操作は未実施です。変更内容を再確認してください。</p>"+btn("refresh","最新の版を確認","chip"));
 case "refresh":break;
 case "confirm":
  if(s.revision!==i||!canStage()||!hasDelta(extra==="Unstage"))return;
  s.indexLimit=extra==="Stage"?workingLimit:headLimit;s.revision++;
  for(const pair of state.pairs)for(const col of pair.panes)for(const t of col.tabs)if(t.id==="tree")t.staged=extra==="Stage";
  for(const t of state.stack)if(t.id==="tree")t.staged=extra==="Stage";
  break;
 case "rename":if(canRename())s.direct=s.direct?"":"本線";break;
 default:return;
 }
 render(true);
}


if(!app.hidden){
 const scene=new URLSearchParams(location.search).get("scene");
 if(scene==="road")reveal("road");
 if(scene==="decision")reveal("decision",desk?1:0);
 if(scene==="task"||scene==="diff"){
   const waiting=initialWork==="OBJ-023";
   const target=waiting?(desk?"work":"obj"+objectiveIds.indexOf(initialWork)):initialWork==="T-185"?"task1":"task0";
   if(desk){
     state.pair=scene==="diff"?2:1;
     if(scene==="task"){
       state.pairs[1]=pair("work",target);
       if(waiting)shown(1).filter=objectiveIds.indexOf(initialWork);
     }
     current().active=1;
   }else{
     if(reading)state.stack=[view(scene==="diff"?"diff0":target)];
     else reveal(target);
     if(!reading&&scene==="diff"){reveal("attempt1");reveal("diff0")}
   }
 }
 bindMonitor();
 app.onclick=e=>{
  const b=e.target.closest("[data-act]");
  if(b&&!b.disabled)act8(b.dataset.act,Number(b.closest("[data-side]")?.dataset.side??current().active));
 };
 app.onchange=e=>{
  const k=e.target.dataset.choice,value=e.target.value;
  remember();
  if(k==="repo")return moveSpace(value,value==="Atlas"?"ui-perf":"direct");
  if(k==="space")return moveSpace(s.repo,value);
  if(k==="roadFilter"){
   shown(0).roadFilter=value;
   render();app.querySelector('[data-choice=roadFilter]').focus({preventScroll:true});return;
  }
  if(k==="theme")theme=value;
  render();
 };

 render();
}
