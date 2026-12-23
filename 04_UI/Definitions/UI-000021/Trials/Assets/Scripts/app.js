const outsideTrial=()=>s.repo!=="Atlas"||s.space!=="ui-perf";
const canRename=()=>s.repo==="Atlas"&&!is("read")&&!is("offline");
const workspaceName=()=>window.reviewDesk?.name()??legacyName();
const legacyName=()=>s.space==="direct"?(s.repo==="Atlas"&&s.direct||"Direct"):s.space==="docs"?"docs-rev":s.space;
const pageName=()=>window.accessDesk?.title()??window.reviewDesk?.title()??legacyPage();
const legacyPage=()=>s.page==="execution"?names.work:names[s.page];
function trialContent(view){
 const content=view();
 if(!app.dataset.density||!["road","work","git"].includes(s.page))return content;
 return `<div class="work-area" role="region" aria-label="${pageName()} の作業領域">${content}</div>`;
}
function shell(){
 const frozen=outsideTrial();
 const available={summary:plan==="C"?casebook:summary,road,work,git:source,files:window.reviewDesk,topics:window.reviewDesk,meet:window.reviewDesk};
 const nav=Object.entries(names).filter(([k])=>!window.reviewDesk||k!=='changes').map(([k,v])=>btn("nav:"+k,icon(k,21),"railbtn",`aria-label="${v}${available[k]?"":"（未実装）"}" data-tip="${v}${available[k]?"":" · 未実装"}" ${available[k]?"":"aria-disabled=true"} ${(s.page==="execution"?"work":s.page==="actions"&&window.reviewDesk?"topics":s.page)===k?"aria-current=page":""}`)).join("");
 const spaceOptions=s.repo==="Atlas"?{"ui-perf":"ui-perf","direct":s.direct||"Direct","docs":"docs-rev"}:{direct:"Direct"};
 return `<aside class="rail">
 <img src="../../../../Assets/Brand/crdd-brand-icon-512x512.jpg" alt="CRDD">
 <nav aria-label="機能">${managementSample?btn("nav:summary",icon("summary",21),"railbtn",'aria-label="サマリー" data-tip="サマリー"'):nav}</nav><div class="spacer"></div>
 ${is("read")||window.reviewDesk?"":btn("admin",icon("repo",20),"railbtn",'aria-label="リポジトリ管理" data-tip="管理 · 未実装" aria-disabled=true')}
 ${window.accessDesk?.rail()??btn("settings",icon("settings",20),"railbtn",'aria-label="設定" data-tip="設定"')}
 ${btn("profile",window.accessDesk?.avatar()??"YK","avatar",'aria-label="プロフィール" data-tip="プロフィール"')}</aside>
 <header class="bar">
 ${btn("menu",icon("menu",20),"flat mobile",'aria-label="機能を選択"')}
 ${window.reviewDesk?reviewDesk.selectors():`<div class="row selector">${icon("repo")}${choose("repo",{Atlas:"Atlas",Orbit:"Orbit"} ,s.repo,"リポジトリ")}</div>
 <i></i><div class="row selector">${icon("workspace")}${choose("space",spaceOptions,s.space,"Workspace")}${window.workViews?.kind()||""}</div>`}
 <div class="spacer"></div>
 <div class="row ${plan==="D"?"wb-theme":"desktop"}">${icon("palette")}${choose("theme",window.designThemes,theme,"テーマ")}</div>
 ${managementSample?"":monitorButton()}</header>
 <section id="executions" aria-labelledby="monitor-title" hidden></section>
 <div class="canvas" tabindex="-1">
 ${is("offline")?`<div class="warning">接続断 · ${observedAt} の最終取得値です。現在の実行状態は不明です。</div>`:""}
 <div class="titleline"><div class="row">${plan==="D"?"":backLink()}<strong>${plan==="C"&&s.page==="summary"?"案件ノート":pageName()}</strong></div>
 <div class="row">${window.workViews?(is("read")?"<small>閲覧のみ</small>":""):`<small>${is("read")?"閲覧のみ":"レビュー担当"}　·　${s.space==="direct"?"Direct":"Isolation"}</small>`}
 ${plan==="D"&&!window.reviewDesk?.active()&&!frozen&&!is("lost")&&s.page!=="execution"?detachButton():""}
</div></div>
 ${window.accessDesk?.title()||window.reviewDesk?.active()?"":managementSample?repositoryStart():s.page==="execution"?runDetail():frozen?`<div class="detail"><h2>${title()} · ${window.reviewDesk?reviewDesk.name()||"未選択":spaceOptions[s.space]}</h2><p>この領域の内容は試行範囲外です。切替では実行を停止しません。</p>${window.reviewDesk&&!reviewDesk.hasHome()?"":btn("origin","元の作業領域へ","chip")}</div>`:is("lost")?'<div class="warning">対象 '+(plan==="D"?business.id("T-184"):"T-184")+' は削除されました。別の作業は選択しません。</div>':pin()+trialContent(available[s.page])}
 </div><dialog></dialog>`;
}
function render(){
 window.dailySummary?.remember();
 app.dataset.theme=theme;
 if(window.accessDesk?.gate())return;
 if(managementSample){
   if(!window.reviewDesk)return managementPreview();
   if(!["summary","users","repos","spaces","settings"].includes(s.page))s.page="summary";
   s.repo=s.space="";
 }
 app.innerHTML=shell();
 if(plan==="D")themeLabel();
 if(window.accessDesk?.show())return;
 if(managementSample&&s.page==="summary"){document.title="サマリー · CRDD Workbench";return}
 if(plan==="D"&&!window.reviewDesk?.active())document.title=tabTitle();
 window.workDesk?.show();
 window.dailySummary?.show();
 window.reviewDesk?.show();
 markSyntax();
 app.querySelectorAll(".chosen").forEach(el=>el.setAttribute("aria-pressed","true"));
 if(s.page==="git" && $(".panes"))$(".panes").dataset.mobile=s.mobile||"diff";
}
function themeLabel(){
 const field=$(".wb-theme select");
 if(!field)return;
 const name="テーマ · "+window.designThemes[theme];
 field.setAttribute("aria-label",name);
 field.closest(".wb-theme").dataset.label=name;
}


// 画面全体と、内部に独立したスクロール領域を持つ列を別々に復元する。
const scrollRegions=[".canvas",".brief",".attention",".queue",".folio",".choices",".duo>.detail",
 ".panes>section:first-child",".panes>section:nth-child(2):not(.diff)",".tree>div:first-child",
 ".tree>div:last-child",".panes>.diff",".codebox",".summary",".book"];
// 列幅は外枠、位置は固定見出しを除いた本文に属する。別タブ用の領域順は維持する。
const scrollBody=el=>el.querySelector(":scope > :is(.scroll-list,.work-area)")||el;
function positions(){
 const result={};
 for(const selector of scrollRegions){
   const el=app.querySelector(selector);
   if(!el)continue;
   const body=scrollBody(el);
   result[selector]={top:body.scrollTop,left:body.scrollLeft,width:el.style.width};
 }
 return result;
}
function reposition(saved){
 for(const [selector,pos] of Object.entries(saved)){
   const el=app.querySelector(selector);
   if(!el)continue;
   if(pos.width)el.style.width=pos.width;
   scrollBody(el).scrollTo(pos.left,pos.top);
 }
}
// ブラウザにはタブ内の番号だけを渡し、入力・権限や業務データを履歴から復元しない。
const deskHistory=(()=>{
 let entries=[],index=0,epoch=0,rollback=null,resume=null;
 function reset(){
  index=0;entries=[];rollback=resume=null;epoch++;history.replaceState({desk:0,epoch},"");
 }
 function push(from){
  entries[index]=from;
  entries.length=++index;
  if(history.state?.monitor)history.replaceState({desk:index,epoch},"");
  else history.pushState({desk:index,epoch},"");
 }
 function visit(next){
  const target=entries[next];
  if(!target||next===index)return;
  entries[index]=snapshot();
  index=next;restore(target);
 }
 if(plan==="D")addEventListener("popstate",event=>{
  if(event.state?.epoch!==epoch)return;
  const next=event.state.desk;
  if(!Number.isInteger(next))return;
  // 確認中はURLと画面を元の履歴位置に揃える。破棄を選んだときだけ一度進める。
  if(next===index){
   if(rollback!==null){
    const dest=rollback,stamp=epoch;rollback=null;
    draftGuard.guard(()=>{
     if(epoch!==stamp||!entries[dest])return;
     resume=dest;history.go(dest-index);
    });
   }
   return;
  }
  if(!entries[next])return;
  if(resume===next){resume=null;return visit(next)}
  if(draftGuard.dirty()||draftGuard.editing()){
   if(rollback===null&&!app.querySelector(".discard-question"))rollback=next;
   history.go(index-next);
  }else visit(next);
 });
 return {reset,push};
})();
function focusKey(){
 const el=document.activeElement;
 if(!app.contains(el))return;
 for(const key of ["r","w","day","ac","g","query","val","act"]){
  if(el.hasAttribute("data-"+key))return [key,el.getAttribute("data-"+key)];
 }
}
function snapshot(){
 if(plan==="D"){window.dailySummary?.remember();window.reviewDesk?.remember()}
 return {day:window.dailySummary?.capture(),access:window.accessDesk?.capture(),focusKey:plan==="D"?focusKey():null,panel:window.reviewDesk?.capturePanel(),work:s.page==="work"?window.workDesk?.capture():null,journal:window.reviewDesk?.journal.save(),values:{...s},label:pageName(),positions:positions(),focus:document.activeElement.dataset.act};
}
function restore(step){
 window.reviewDesk?.remember();
 if(!step)return;
 const values={...step.values};
 for(const k of ["scenario","revision","indexLimit","stale","direct"])values[k]=s[k];
 s=values;
 window.dailySummary?.resume(step.day);
 window.accessDesk?.resume(step.access);
 window.reviewDesk?.resumePanel(step.panel);
 if(plan==="D")window.workDesk?.resume(step.work);
 window.reviewDesk?.journal.resume(step.journal);
 if(!hasDelta(s.staged))s.staged=!s.staged;
 render();
 reposition(step.positions);
 if(plan==="D"){
  const [key,value]=step.focusKey||[];
  const el=key&&[...app.querySelectorAll("[data-"+key+"]")].find(n=>n.offsetWidth&&n.getAttribute("data-"+key)===value);
  (el||app.querySelector(".canvas"))?.focus({preventScroll:true});
 }else if(step.focus)app.querySelector('[data-act="'+step.focus+'"]')?.focus({preventScroll:true});
}
function navigate(page,opts={}){
 const from=plan==="D"?snapshot():null;
 window.reviewDesk?.route(page,opts);
 if(window.workDesk)page=window.workDesk.route(page,opts);
 if(page!==s.page||opts.runId){
  if(from)deskHistory.push(from);
  else historySteps.push(snapshot());
 }
 if(page==="work"&&opts.task!==undefined)delete s.openAttempts;
 if(page==="road"||page==="work")s.column=opts.task!==undefined||opts.release!==undefined?"detail":"list";
 Object.assign(s,{page},opts);
 if(page==="work"&&!matchesRoad(s.obj,s.roadFilter))s.roadFilter="all";
 if(page==="summary")s.exposed=false;

 render();$(".canvas").focus({preventScroll:true});
}
function prepareChange(action){
 const unstage=action==="Unstage";
 if(!s.tree||!canStage()||!hasDelta(unstage))return;
 const effect=unstage?"このファイルをステージから外します。作業中の内容は残ります。":"このファイルの変更をすべてステージします。";
 modal(action+" · 模擬",`<p>${s.repo} / ${s.space} · r${s.revision}<br><strong>${paths[0]}</strong></p>
 <p>${effect}</p><div class="row wrap">
 ${btn("confirm:"+s.revision+":"+action,action,"chip")}
 ${btn("close","キャンセル","chip")}</div>
`);
}
function switchWorkspace(repo,space){
 window.workDesk?.remember?.();
 historySteps=[];
 Object.assign(s,{repo,space,page:"summary",tree:false,exposed:false,note:0,pinned:false,runId:null});
 render();
 $(".canvas").focus({preventScroll:true});
}
function selectObjective(index,preferredTask){
 s.obj=index;
 if(tasks[s.task]&&belongsTo(tasks[s.task],index))return;
 s.task=preferredTask;
 s.attempt=Math.max(0,(tasks[s.task]?.results.length||0)-1);
 delete s.openAttempts;
}
function act(key){
 const [action,arg,operation]=key.split(":");
 const i=Number(arg);
 const saved=positions();
 switch(action){
 case "attention":$(".attention").scrollIntoView();return;
 case "actionItem":return showActionItem(i);
 case "decisionItem":return showDecision(i);
 case "acceptance":return navigate("work",{obj:objectiveIds.indexOf("OBJ-019"),task:tasks.findIndex(t=>t.parent==="OBJ-019"),attempt:0});
 case "unpin":s.pinned=false;break;
 case "latest":return navigate("git",{tree:false,mobile:"diff",commit:0,file:0});
 case "note":s.note=i;break;
 case "expose":s.exposed=!s.exposed;s.tree=false;s.commit=0;s.file=0;break;
 case "notetop":$(".folio").scrollTop=0;$(".book").scrollTop=0;$(".canvas").focus();return;
 case "close":return $("dialog").close();
 case "menu":return modal("機能を選択",(managementSample?btn("nav:summary","サマリー","entry"):Object.entries(names).filter(([k])=>!window.reviewDesk||k!=="changes").map(([k,x])=>btn("nav:"+k,x,"entry",["topics","meet","changes","files"].includes(k)&&!window.reviewDesk?"disabled":"")).join(""))+(window.accessDesk?.rail(true)??btn("settings","設定","entry")));
 case "nav":
   if(s.page===arg)return $("dialog").close();
   if(plan==="D"){
    return navigate(arg,arg==="git"?{tree:true}:arg==="summary"?{tree:false}:{});
   }
   if(arg==="summary"&&s.repo===historySteps[0]?.values.repo&&s.space===historySteps[0]?.values.space&&historySteps[0]?.values.page==="summary")return restore(historySteps.splice(0)[0]);
   if(arg==="git")return navigate("git",{tree:true,mobile:"commits",file:0});
   return navigate(arg,arg==="summary"?{tree:false}:{});
 case "back":if(plan!=="D")return restore(historySteps.pop());return;

 case "origin":return window.reviewDesk?reviewDesk.origin():switchWorkspace("Atlas","ui-perf");
 case "commitList":return navigate("git",{tree:false,mobile:"commits",commit:0,file:0});
 case "road":return navigate("road",{release:arg==="v1.9"?2:1,pinned:!arg||arg==="v1.8"});
 case "workFocus":case "logs":case "notify":{
   const n={workFocus:0,logs:1,notify:2}[action];
   return navigate("work",{obj:n===2?1:0,pinned:!n,task:n,attempt:n?0:1});
 }
 case "parent":
   if(!tasks[s.task].owners.includes(i))return;
   historySteps.push({...snapshot(),label:objectiveIds[s.obj]});
   if(!matchesRoad(i,s.roadFilter))s.roadFilter="all";
   s.obj=i;break;
 case "sourceTask":{
   const task=tasks.findIndex((t,k)=>t.results.some((_,j)=>attemptCommit(k,j)===s.commit));
   if(task<0||s.tree)return;
   const attempt=tasks[task].results.findIndex((_,j)=>attemptCommit(task,j)===s.commit);
   const owners=tasks[task].owners;
   return navigate("work",{task,attempt,obj:owners.includes(s.obj)?s.obj:owners[0]??standalone,openAttempts:[attempt]});
 }
 case "compact":s.compact=!s.compact;break;
 case "mobile":s.mobile=arg;break;
 case "column":s.column=arg;break;
 case "release":s.release=i;s.column="detail";break;
 case "related":
   if(tasks[s.task]?.related!==objectiveIds[i])return;
   historySteps.push({...snapshot(),label:tasks[s.task].id});
   if(!matchesRoad(i,s.roadFilter))s.roadFilter="all";
   selectObjective(i,tasks.findIndex(t=>belongsTo(t,i)));s.column="detail";break;
 case "obj":selectObjective(i,tasks.findIndex(t=>belongsTo(t,i)));s.column="detail";break;
 case "task":s.task=i;s.attempt=i?0:1;delete s.openAttempts;break;
 case "diff":
   s.attempt=i;
   return navigate("git",{tree:false,mobile:"diff",commit:attemptCommit(s.task,i),file:0});
 case "commit":{
   const path=gitFiles()[s.file];s.commit=i;s.mobile="files";s.file=Math.max(0,gitFiles().indexOf(path));break;
 }
 case "file":s.mobile="diff";s.file=i;break;
 case "split":case "wrap":s[action]=!s[action];break;
 case "history":case "tree":s.tree=action==="tree";s.mobile="commits";s.file=0;break;
 case "staged":case "unstaged":s.mobile="diff";s.staged=action==="staged";break;
 case "prepare":return prepareChange(arg);
 case "changed":
   s.revision++;
   return modal("版が変わりました","<p>操作は行っていません。現在の版を再確認してください。</p>"+btn("prepare:"+arg,"もう一度確認","chip"));
 case "confirm":{
   if(!s.tree||!canStage()||s.revision!==i||!hasDelta(operation==="Unstage"))return;
   s.staged=operation==="Stage";
   s.indexLimit=s.staged?workingLimit:headLimit;
   s.revision++;
   s.file=0;s.mobile="diff";
   break;
 }
 case "update":if(is("offline"))return modal("接続断","再接続まで更新できません。");
   s.stale=false;break;

 case "settings":if(window.accessDesk)return accessDesk.open("settings");if(window.reviewDesk)return modal("設定",is("read")?"閲覧のみです。":"表示名は上部のワークスペース名 → ワークスペースを管理 から変更できます。");return modal("設定",`<p>${s.repo==="Atlas"?"Atlas":"Orbit（試行対象外）"} · Direct の表示名のみ変更できます。識別子は direct のままです。</p>
 ${btn("alias",s.direct?"既定名に戻す":"「本線」に変更","chip",canRename()?"":"disabled")}`);
 case "alias":if(!canRename())return;s.direct=s.direct?"":"本線";break;
 case "profile":if(window.accessDesk)return accessDesk.profile();return modal("Yuki K.",window.workViews?"架空の利用者":"レビュー担当 · 架空の利用者");
 case "monitor":return $("#executions").hidden?showMonitor():hideMonitor();
 case "dismiss":return hideMonitor();
 case "run":return openRun(arg);
 }
 if(["obj","related","release","parent"].includes(action))delete saved[".duo>.detail"];
 if(["note","notetop"].includes(action))delete saved[".folio"];
 if(["tree","history","commit","file","staged","unstaged","confirm"].includes(action))delete saved[".codebox"];
 render();
 if(action!=="reset")reposition(saved);
 const target=app.querySelector('[data-act="'+key+'"]');
 if(target?.getClientRects().length&&getComputedStyle(target).visibility==="visible")target.focus({preventScroll:true});
 else (app.querySelector(".narrowTabs [aria-pressed=true]")||$(".canvas")).focus({preventScroll:true});
 if(action==="expose"&&s.exposed)$(".notediff").scrollIntoView({block:"nearest"});
 if(action==="task")app.querySelector(".task.chosen")?.scrollIntoView({block:"nearest"});
}

if(!app.hidden){
 const params=new URLSearchParams(location.search);
 const scene=params.get("scene");

 if(window.workDesk){
   window.workDesk.init();
   if(window.workGraph&&scene==="diff"&&!location.hash){
     Object.assign(s,{page:"git",task:beforeMeasurement?2:0,attempt:beforeMeasurement?0:1,mobile:"diff",tree:false,commit:0,file:0});
   }
 }else if(plan==="D"&&location.hash){
   restoreTab();
 }else if(scene==="road"){
   historySteps.push(snapshot());
   Object.assign(s,{page:"road",release:1,column:"detail"});
 }else if((plan==="D"&&scene==="objective")||scene==="task"||scene==="diff"){
   historySteps.push(snapshot());
   Object.assign(s,{page:"work",pinned:true});
   if(scene==="task"){
     if(initialWork==="OBJ-023")selectObjective(objectiveIds.indexOf(initialWork),tasks.findIndex(t=>t.parent===initialWork));
     if(initialWork==="T-185")Object.assign(s,{task:1,attempt:0});
   }
   if(scene==="diff"){
     historySteps.push(snapshot());
     Object.assign(s,{page:"git",mobile:"diff",tree:false});
   }
 }
 window.reviewDesk?.init(scene,params.get("review"));
 window.accessDesk?.init(scene);
 bindMonitor();
 app.onclick=e=>{
   rememberAttempts(app,s);
   if(plan==="D"&&e.target.closest(".detach"))return openTab();
   const b=e.target.closest("[data-act]");
   if(b&&!b.disabled&&b.getAttribute("aria-disabled")!=="true")act(b.dataset.act);
 };
 app.onchange=e=>{
   rememberAttempts(app,s);
   const {choice}=e.target.dataset;
   if(!choice)return;
   if(window.dailySummary&&e.target.hasAttribute("data-option"))return;
   const v=e.target.value;
   if(choice==="theme"){
     if(!Object.hasOwn(window.designThemes,v))return;
     theme=v;app.dataset.theme=v;if(plan==="D")themeLabel();markSyntax();app.querySelectorAll('[data-choice=theme]').forEach(x=>x.value=v);return}
   if(choice==="roadFilter"){
     if(!Object.hasOwn(roadFilters,v))return;
     s.roadFilter=v;
     if(!matchesRoad(s.obj,v)){
       const obj=objectives.findIndex((_,i)=>matchesRoad(i,v));
       selectObjective(obj,tasks.findIndex(t=>t.owners.includes(obj)));
     }
     render();app.querySelector('[data-choice="roadFilter"]').focus({preventScroll:true});return;
   }
   if(choice==="repo")return switchWorkspace(v,v==="Atlas"?"ui-perf":"direct");
   if(choice==="space")return switchWorkspace(s.repo,v);
   s[choice]=v;render();
 };
 app.onkeydown=e=>{
   if(e.target.matches(".branch")&&["ArrowUp","ArrowDown"].includes(e.key)){
     e.preventDefault();act("commit:"+Math.min(commits.length-1,Math.max(0,s.commit+(e.key==="ArrowUp"?-1:1))));
   }
 };
 render();
 if(plan==="D"){finishTab();deskHistory.reset()}
}
