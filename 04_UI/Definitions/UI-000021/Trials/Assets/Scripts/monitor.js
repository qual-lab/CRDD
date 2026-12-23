// 実行の表示範囲は現在のリポジトリ。対象外・未取得を「0件」にしない。
const phoneMonitor=matchMedia("(max-width:880px)");
const spaceLabel=key=>window.reviewDesk?reviewDesk.label(key):key==="direct"?(s.direct||"Direct"):key==="docs"?"docs-rev":key;
function visibleRuns(){
 if(s.repo!=="Atlas"||is("offline"))return [];
 const rows=window.workDesk?.data().rows||sample.rows;
 const safe=x=>String(x).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
 const active=rows.filter(r=>r.kind==="Task"&&["実行中","判断待ち"].includes(r.state))
  .filter(r=>!(r.id==="T-184"&&is("lost"))&&!(is("quiet")&&r.state==="判断待ち"&&r.id!=="T-184"))
  .map(r=>{
   const primary=r.id==="T-184",state=primary&&is("quiet")?"実行中":r.state;
   return {space:"ui-perf",id:r.id,title:safe(r.name),desc:safe(r.goal||r.name),ai:safe(r.owner),attempt:primary?"02":"01",
    phase:primary?(is("quiet")?"再検証":"結果確認"):state,elapsed:primary?"18:00":r.id==="T-185"?"08:24":"—",state};
  });
 return [
   ...active,
   {space:"direct",id:"T-204",title:"公開前の回帰テスト",attempt:"01",phase:"テスト",ai:"Kai",elapsed:"12:06",state:"実行中",desc:"公開候補の基本操作を通し、前版との違いを調べる。"},
   {space:"docs",id:"T-205",title:"導入手順のリンクを検査",attempt:"01",phase:"照合",ai:"Mio",elapsed:"03:19",state:"実行中",desc:"初回導入の手順から参照する資料に到達できるかを確かめる。"}
 ].filter(r=>(!is("read")||r.space==="ui-perf")&&(!window.reviewDesk||reviewDesk.exists(r.space)));
}
function monitorInfo(){
 const runs=visibleRuns();
 const notice=is("offline")?"接続断のため、現在の実行状態は不明です。":s.repo!=="Atlas"?"このリポジトリの実行状況は試行対象外です。":"";
 const current=runs.filter(r=>r.space===s.space);
 const status=notice?(is("offline")?"不明":"対象外"):!current.length?(window.workDesk&&s.space==="ui-perf"?"実行・判断待ちなし":"範囲外"):current.some(r=>r.state==="実行中")?"実行中":"判断待ち";
 const active=runs.filter(r=>r.state==="実行中").length;
 const waiting=runs.filter(r=>r.state==="判断待ち").length;
 return {runs,notice,status,active,waiting};
}
function runCounts(active,waiting,labels=false){
 const count=(key,mark,title,n)=>`<span class="${key}">${icon(mark,16)}${labels?title:""}<b>${n}</b></span>`;
 return `<span class="run-counts">${count("running","signal","実行中",active)}${count("waiting","flag","判断待ち",waiting)}</span>`;
}
function monitorButton(){
 const {notice,status,active,waiting}=monitorInfo();
 const label="実行モニター · "+workspaceName()+"："+status+(notice?"":" ／ "+s.repo+"：実行中 "+active+"、判断待ち "+waiting);
 return btn("monitor",(notice?icon("monitor",17)+status:runCounts(active,waiting))+icon("down",13),
 "monitor",`aria-label="${label}" data-label="${label.replace(" ／ ","&#10;")}" aria-expanded="false" aria-controls="executions"`);
}
function executionList(){
 const {runs,notice,status,active,waiting}=monitorInfo();
 const spaces=[...new Set(runs.map(r=>r.space))].sort((a,b)=>Number(b===s.space)-Number(a===s.space));
 return `<div class="run-head">
 ${btn("dismiss",icon("back",20)+(plan==="D"?"実行モニターを閉じる":"戻る"),"link run-back")}
 <h2 id="monitor-title">${icon("monitor",20)}実行モニター</h2>
 ${btn("dismiss",icon("close",19),"flat run-close",'aria-label="閉じる"')}</div>
 <div class="run-list">
 <div class="run-summary">${icon("repo",16)}<strong>${s.repo}</strong>
 ${notice?"":runCounts(active,waiting,true)}</div>
 ${notice?`<p>${notice}</p>`:`
 ${status==="範囲外"?"<p>現在の作業領域の実行は閲覧範囲外です。</p>":""}
 ${spaces.map(space=>`<section>
 <h3>${icon("workspace",15)}${spaceLabel(space)}${space===s.space?'<span>現在</span>':""}</h3>
 ${runs.filter(r=>r.space===space).map(r=>btn("run:"+r.id,`
 <span class="run-title"><strong>${r.title}</strong><span class="${r.state==="実行中"?"running":"waiting"}">${r.state}</span></span>
 <small>${typeof business==="undefined"?r.id+" · #"+r.attempt:business.display(business.attempt(r.id,r.attempt))}　${r.ai} / ${r.phase}　${icon("time",13)} ${r.elapsed}</small>${icon("right",15)}`,"run-row")).join("")}
 </section>`).join("")}
 <p>閲覧できる実行のみ。選ぶとその作業領域の${plan==="D"?"「"+names.work+"」":" Work "}を開きます。</p>`}
 </div>`;
}
function runDetail(){
 const r=visibleRuns().find(x=>x.id===s.runId&&x.space===s.space);
 if(!r)return '<p class="warning">現在この実行の詳細は確認できません。</p>';
 return `<section class="detail run-detail"><div class="eyeline">${spaceLabel(s.space)}　/　${typeof business==="undefined"?r.id+" · 試行 #"+r.attempt:business.display(business.attempt(r.id,r.attempt),true)}</div>
 <h1>${r.title}</h1><p>${r.desc}</p>
 <dl><dt>状態</dt><dd>${r.state}</dd><dt>段階</dt><dd>${r.phase}</dd>
 <dt>担当</dt><dd>${r.ai}</dd><dt>経過時間</dt><dd>${r.elapsed}</dd></dl></section>`;
}

// モバイルでは独立した表示へ進む。元の各列は再生成せず、選択とスクロールを残す。
function showMonitor(){
 const panel=$("#executions");
 panel.innerHTML=executionList();
 panel.hidden=false;
 $(".monitor").setAttribute("aria-expanded","true");
 if(phoneMonitor.matches){
   for(const node of app.children)if(node!==panel)node.inert=true;
   if(window===top&&!history.state?.monitor)history.pushState({monitor:true},"");
 }
 panel.querySelector(phoneMonitor.matches?".run-back":".run-close").focus({preventScroll:true});
}
function hideMonitor(focus=true,transfer=false){
 const panel=$("#executions");
 if(!panel||panel.hidden)return;
 panel.hidden=true;
 panel.replaceChildren();
 for(const node of app.children)node.inert=false;
 $(".monitor").setAttribute("aria-expanded","false");
 if(focus)$(".monitor").focus({preventScroll:true});
 if(!transfer&&window===top&&history.state?.monitor)history.back();
}
function openRun(id){
 const run=visibleRuns().find(x=>x.id===id);
 if(!run)return;
 hideMonitor(true,plan==="D");
 if(window.workDesk&&run.space==="ui-perf"&&id!=="T-184"&&id!=="T-185")return navigate("work",{space:run.space,runId:id,dailyTarget:{id}});
 const t=tasks.findIndex(task=>task.id===id);
 const page=t>=0&&!is("lost")?"work":"execution";
 navigate(page,{space:run.space,runId:id,pinned:false,obj:tasks[t]?.owners[0]??standalone,task:Math.max(0,t),attempt:Number(run.attempt)-1});
 if(page==="work"){
   const attempt=$(`.attempt-history [data-attempt="${s.attempt}"] summary`);
   attempt?.scrollIntoView({block:"nearest"});
   attempt?.focus({preventScroll:true});
 }
}
function bindMonitor(){
 const outside=e=>{
   if(!phoneMonitor.matches&&!e.target.closest("#executions,.monitor"))hideMonitor(false);
 };
 document.addEventListener("pointerdown",outside,true);
 document.addEventListener("focusin",outside);
 document.addEventListener("keydown",e=>{
   if(e.key==="Escape"&&$("#executions")&&!$("#executions").hidden){e.preventDefault();hideMonitor()}
 });
 phoneMonitor.addEventListener("change",()=>hideMonitor());
 if(window===top){
   if(history.state?.monitor)history.replaceState(null,"");
   window.addEventListener("popstate",e=>e.state?.monitor&&phoneMonitor.matches?showMonitor():hideMonitor());
 }
}
