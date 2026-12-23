// Dだけが利用。模擬データの識別子と閲覧条件のみ。実行・認可・下書きは渡さない。
const releasesD=["v1.7","v1.8","v1.9"];
const objectivesD=objectiveIds;
let detachedPositions=null,invalidView=false;
function tabTitle(){
 const context=s.repo+" / "+workspaceName()+" · D";
 if(outsideTrial())return "試行対象外 — "+context;
 if(is("lost"))return "対象消失 — "+context;
 const label=s.page==="git"?(s.tree?"Working Tree":commits[s.commit][0])+" · "+(gitFiles()[s.file]||"変更なし"):
   s.page==="work"?tasks[s.task].id+" · "+tasks[s.task].title:
   s.page==="road"?releasesD[s.release]:pageName();
 return label+" — "+context;
}
function detachButton(){
 return btn("detach","別タブで開く ↗","desktop chip detach",'title="現在の表示を独立して開く。タブ間の操作は同期しません"');
}
function openTab(){
 const url=new URL("index.html",location.href);
 url.search=new URLSearchParams({mode:"preview",theme,data:sampleKey});

 const params=new URLSearchParams({scope:"Atlas/ui-perf",page:s.page,condition:s.scenario});
 if(s.stale)params.set("stale","1");
 if(s.page==="road"){
  params.set("release",releasesD[s.release]);
 }
 if(s.page==="work"){
  params.set("objective",objectivesD[s.obj]);
  if(s.roadFilter!=="all")params.set("roadFilter",s.roadFilter);
  params.set("task",tasks[s.task].id);
  if(tasks[s.task].results.length)params.set("attempt",String(s.attempt+1));
  if(tasks[s.task].results.length&&s.openAttempts)params.set("openAttempts",s.openAttempts.map(i=>i+1).join(",")||"none");
  if(s.compact)params.set("compact","1");
 }
 if(s.page==="git"){
  if(s.tree){
   params.set("tree",s.staged?"staged":"unstaged");
   // 部分ステージ、全解除、全ステージの3つの架空初期値。操作は再送しない。
   params.set("sample",s.indexLimit===headLimit?"none":s.indexLimit===workingLimit?"all":"partial");
  }else params.set("commit",commits[s.commit][0]);
  params.set("path",gitFiles()[s.file]||"empty");
  if(s.wrap)params.set("wrap","1");
  if(s.split)params.set("split","1");
 }
 for(const [selector,pos] of Object.entries(positions())){
  if(pos.top||pos.left)params.set("scroll"+scrollRegions.indexOf(selector),Math.round(pos.left)+","+Math.round(pos.top));
 }
 url.hash=params.toString();
 window.open(url.href,"_blank","noopener,noreferrer");
}
function restoreTab(){
 const params=new URLSearchParams(location.hash.slice(1));
 function take(key,values){
  const v=params.get(key);
  if(params.getAll(key).length!==1||!values.includes(v))throw Error(key);
  params.delete(key);
  return v;
 }
 const flag=k=>params.has(k)&&take(k,["1"])==="1";
 try{
  take("scope",["Atlas/ui-perf"]);
  s.page=take("page",["summary","road","work","git"]);
  s.scenario=take("condition",Object.keys(scenarios).filter(k=>k!=="lost"));
  s.stale=flag("stale");
  if(s.page==="road"){
   s.release=releasesD.indexOf(take("release",releasesD));
   flag("timeline"); // 旧リンクの timeline=1 だけは受け付ける。表示は常に時系列。
  }
  if(s.page==="work"){
   s.obj=objectivesD.indexOf(take("objective",objectivesD));
   if(params.has("roadFilter"))s.roadFilter=take("roadFilter",Object.keys(roadFilters));
   if(!matchesRoad(s.obj,s.roadFilter))throw Error("roadFilter");
   const ids=tasks.map(t=>t.id);
   s.task=ids.indexOf(take("task",ids));
   const t=tasks[s.task];
   if(!belongsTo(t,s.obj))throw Error("objective");
   const attempts=t.results.map((_,i)=>String(i+1));
   s.attempt=attempts.length?Number(take("attempt",attempts))-1:0;
   if(t.results.length&&params.has("openAttempts")){
    const [value,...others]=params.getAll("openAttempts");
    const ids=value==="none"?[]:value.split(",");
    if(others.length||new Set(ids).size!==ids.length||ids.some(id=>!attempts.includes(id)))throw Error("openAttempts");
    params.delete("openAttempts");
    s.openAttempts=ids.map(id=>Number(id)-1);
   }else if(t.results.length&&flag("expanded"))s.openAttempts=[s.attempt];
   s.compact=flag("compact");
  }
  if(s.page==="git"){
   s.tree=params.has("tree");
   if(s.tree){
    s.staged=take("tree",["staged","unstaged"])==="staged";
    s.indexLimit={none:headLimit,all:workingLimit,partial:initial().indexLimit}[take("sample",["none","all","partial"])];
   }else{
    const ids=commits.map(c=>c[0]);
    s.commit=ids.indexOf(take("commit",ids));
   }
   const files=gitFiles();
   s.file=files.length?files.indexOf(take("path",files)):(take("path",["empty"]),0);
   s.wrap=flag("wrap");s.split=flag("split");s.mobile="diff";
  }
  detachedPositions={};
  scrollRegions.forEach((selector,i)=>{
   const key="scroll"+i;
   if(!params.has(key))return;
   const value=take(key,[params.get(key)]);
   if(!/^\d{1,7},\d{1,7}$/.test(value))throw Error(key);
   const [left,top]=value.split(",").map(Number);
   detachedPositions[selector]={left,top};
  });
  if(params.size)throw Error("view");
 }catch{
  invalidView=true;s=initial();detachedPositions=null;
 }
}
function finishTab(){
 window.addEventListener("hashchange",()=>location.reload());
 if(invalidView){
  document.title="表示条件を確認 · D";
  app.innerHTML=`<div class="detail" style="grid-area:1/1/-1/-1"><h2>この表示を復元できません</h2><p>対象・版・ファイルの組み合わせを確認してください。</p><a href="index.html?mode=preview&amp;scene=summary&amp;data=${sampleKey}">新しく概要を開く</a></div>`;
 }else if(detachedPositions){
   const captured=$(".canvas");
  reposition(detachedPositions);
  document.fonts.ready.then(()=>{
   if(captured.isConnected)reposition(detachedPositions);
  });
 }
}
