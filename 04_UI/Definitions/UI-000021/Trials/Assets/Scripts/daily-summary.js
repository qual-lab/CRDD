// trial.13 の日次例。Work と同じ集合から集計し、進捗の観測系列だけは別に扱う。
window.dailySummary=(()=>{
 const entry=new URLSearchParams(location.search).get("scene");
 const start=["summary","busy"].includes(entry);
 const one=k=>app.querySelector(k);
 const h=x=>String(x).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
 const btn=(key,title,cls="ws-link",attrs="")=>'<button type="button" data-day="'+h(key)+'" class="'+cls+'" '+attrs+'>'+title+'</button>';
 const busy=sampleKey==="busy";
 const defaults=()=>({ratio:50,pane:"both",fold:busy,amount:busy?"busy":"normal",ai:"ok",plan:"ok",brief:false,compact:false,time:0,scroll:{},expanded:[false,false]});
 let d=defaults(),sets,observer;
 try{
  const initial=JSON.parse(new URLSearchParams(location.search).get("summary"));
  if(initial){
   for(const k of ["fold","compact","brief"])if(typeof initial[k]==="boolean")d[k]=initial[k];
   d.expanded=d.expanded.map((_,i)=>initial.expanded?.[i]===true);
   if(["left","right","both"].includes(initial.pane))d.pane=initial.pane;
   if(["busy","normal","noActions"].includes(initial.amount))d.amount=initial.amount;
   if(["ok","first","loading","failed","old","long"].includes(initial.ai))d.ai=initial.ai;
   if(["ok","none","error","empty","undated","unplanned","missing"].includes(initial.plan))d.plan=initial.plan;
   if(Number.isInteger(initial.time)&&initial.time>=0&&initial.time<=359)d.time=initial.time;
   if(initial.ratio>=30&&initial.ratio<=70)d.ratio=Number(initial.ratio);
   for(const [key,value] of Object.entries(initial.scroll||{}))if(Number.isFinite(value))d.scroll[key]=value;
  }
 }catch{ /* 表示条件のない初期例 */ }
 // 利用者とプロジェクトはこの試作内の組。別端末との共有はしない。
 const pref="trial.13:summary:YK:Atlas";
 try{if(!busy&&!new URLSearchParams(location.search).has("summary"))d.fold=sessionStorage.getItem(pref)==="closed"}catch{}
 const db=()=>workDesk.data();
 const ready=()=>!db().running&&db().phase!=="applied";
 const selected=()=>db().rows.find(x=>x.id==="OBJ-019");
 const readOnly=()=>is("read")||is("offline")||is("unknown")||workDesk.stale();
 function lists(){
  const {decisions,actions}=inbox(d.amount==="busy");
  const assigned=reviewDesk.journal.assigned(actions.length).map(item=>[
   business.due(item.due),item.origin||item.topic,h(item.text),h(item.requester),item.id
  ]);
  const pending=decisions.flatMap(row=>{
   const action=row[4];
   if(action==="topic"&&window.reviewDesk?.journal.decided(row[1]))return [];
   if(action==="decision"){
    if(!ready())return [];
    if(db().phase!=="open")return [[...row.slice(0,2),"保存した回答を適用するか",...row.slice(3)]];
   }
   if(action==="accept"){
    if(!workDesk.canReview(selected()))return [];
    return [[row[0],selected().id,h(selected().name)+"の受入を判断する",...row.slice(3)]];
   }
   return [row];
  });
  // 同じ期限区分では共通データの順を保つ。超過済みの本日期限は二重に数えない。
  return [pending,d.amount==="noActions"?[]:assigned].map(items=>
   items.map(row=>({row,priority:priority(row[0])})).sort((a,b)=>a.priority-b.priority));
 }
 function priority(label){
  if(label.startsWith("期限超過"))return 0;
  return /^(今日|本日)/.test(label)||label===sample.day?1:2;
 }
 const labels=["判断待ち",actionItemsLabel];
 const sourceName=id=>id==="Topics"?names.topics:business.id(id);
 const noteText=note=>note.replace("全Task完了","全タスク完了");
 const urgency=["overdue","today","later"];
 function rows(i){
  return sets[i].map(({row:[deadline,id,name,note,action],priority},j)=>btn("item:"+i+":"+j,
   '<small><span class="dy-'+urgency[priority]+'">'+deadline+'</span> · '+(i&&action?reviewDesk.journal.reference(action).split(" ← ").map(x=>business.display(x)).join(" ← "):/^(TSK|OBJ|TOPIC)-/.test(sourceName(id))?business.display(sourceName(id)):sourceName(id))+'</small><strong>'+name+'</strong><small>'+(i?"依頼元　":"")+noteText(note)+'</small>',"dy-item")).join("")||emptyList(i?"対象の宿題はありません":"判断待ちの事項はありません");
 }
 function list(i){
  if(i&&reviewDesk.journal.unavailable())return '<section tabindex="-1" aria-label="'+actionItemsLabel+'"><header><h2>'+actionItemsLabel+'</h2></header><div class="dy-items">'+emptyList("宿題を参照できません。対象と権限を確認してください。")+'</div></section>';
  const n=sets[i].length;
  const counts=["期限超過","本日"].map((label,p)=>{
   const total=sets[i].filter(item=>item.priority===p).length;
   return total?'<span class="dy-'+urgency[p]+'">'+label+' '+total+'件</span>':"";
  }).join("");
  return '<section class="'+(d.expanded[i]?"dy-expanded":"")+'" tabindex="-1" aria-label="'+labels[i]+'"><header><h2>'+labels[i]+' <b>'+n+'</b></h2>'+btn("list:"+i,"一覧へ　›","ws-link",'aria-label="'+(labels[i]+"の一覧へ")+'"')+
   (counts?'<div class="dy-counts">'+counts+'</div>':"")+'</header>'+
   '<div class="dy-items" tabindex="0" data-pos="items'+i+'" aria-label="'+labels[i]+'">'+rows(i)+'</div></section>';
 }
 function briefing(){
  const first=d.ai==="first",issue=ready(),answered=db().phase==="answered";
  const unavailable=s.stale?"要約は未更新です":{loading:"要約を生成中です",failed:"生成できませんでした",old:"要約は未更新です"}[d.ai];
  return '<section class="dy-ai"><header><h2><span>✦</span> AIによる要約</h2><small>'+
   (unavailable&&d.ai!=="old"?"":"生成 "+sample.briefing+" ／ ")+(first?"初回 · 現況": "前回の確認　"+sample.previous)+'</small></header>'+
   (unavailable?'<p>'+unavailable+'。下の一覧で記録を確認できます。</p>':
   '<h3>'+(db().running?"計測ログの共通化を実行中です。":(first?"初期描画が目標を超えています。":"初期描画が"+improvement+"秒短縮。")+
   (issue?(answered?"保存した回答の適用が必要です。":"再検証の前に判断が必要です。"):"回答は適用済みです。"))+'</h3>'+
   (!db().running?'<p>大容量差分の初期描画は'+(first?measure.retry+"秒です。":measure.first+"秒から"+measure.retry+"秒に短縮しました。")+'目標の1秒に届いていません。</p>':"")+
   (issue?'<aside><header><strong>再検証に影響　·　'+business.display("T-184")+'</strong>'+btn("decision",answered?"回答を確認する　›":"継続を判断する　›")+'</header>再計測が後続作業の前提です。今決めないと再検証が止まるため、先に確認してください。</aside>':"")+
   (d.ai==="long"&&!db().running?btn("more",d.brief?"要点のみ":"全文を表示")+(d.brief?"<p>先頭200行の先行表示で待ち時間が短縮しました。対象を限定して再計測し、全行の完全性と合わせて確認してください。</p>":""):"")+
   btn("proof",d.proof?"根拠を閉じる":"根拠を確認 "+icon("down",14))+(d.proof?'<div class="dy-proof">'+btn("work:OBJ-021",business.display("OBJ-021")+"　受入条件")+btn("work:T-184",business.display("T-184")+"　作業の定義")+
    (db().running?"":btn("attempt",business.display(business.attempt("T-184",2))+" · 計測値とレビュー記録"))+btn("work:T-189",business.display("T-189")+"　再検証の条件")+'</div>':""))+'</section>';
 }
 const signed=n=>n>0?"+"+n:String(n).replace("-","−");
 const values=beforeMeasurement?[]:[planned,actual,signed(actual-planned),signed(actual-series.actual[observed-1])];
 function chart(){
  const x=i=>44+i*61,y=v=>108-v*.92;
  const line=(values,kind)=>'<polyline class="'+kind+'" points="'+values.map((v,i)=>x(i)+","+y(v)).join(" ")+'"/>';
  return '<svg class="dy-chart" viewBox="0 0 550 134" role="img" aria-label="12月16日から24日の工数計画を破線、22日までの実績を実線で表示">'+
   [0,50,100].map(v=>'<path d="M44 '+y(v)+'h488"/><text y="'+(y(v)+4)+'">'+v+'%</text>').join("")+
   [0,2,4,6,8].map(i=>'<text x="'+x(i)+'" y="129" text-anchor="middle">12/'+(16+i)+'</text>').join("")+
   '<path stroke-dasharray="3 3" d="M410 16V108"/>'+line(series.plan,"plan")+line(series.actual,"actual")+
   '<circle cx="410" cy="'+y(actual)+'" r="4"/><text x="430" y="56">実績 '+actual+'%</text><text x="485" y="12">計画</text></svg>';
 }
 const states=sample.states;
 const colors=["focus","ahead","warn","bad","edge","muted"];
 const count=(rows,k)=>rows.filter(r=>k==="その他"?!states.includes(r.state):r.state===k).length;
 function plan(){
  const missing={none:"推進中のマイルストーンはありません",error:"計画を取得できません。更新で再照会してください。",empty:"対象0件 · 集計対象なし"}[d.plan];
  const max=btn("maximize",paneSize(d.pane,"計画"),"chip ws-pc");
  if(missing)return "<header><h2>推進中のマイルストーン</h2>"+max+"</header>"+emptyList(missing);
  const {milestone:m,goals:objs,work:tasks}=currentPlan(db().rows);
  const keys=count(tasks,"その他")?[...states,"その他"]:states;
  const bar=items=>'<span class="dy-dist" role="img" aria-label="'+keys.map(k=>k+count(items,k)).join("、")+'">'+keys.map((k,i)=>'<i style="flex:'+count(items,k)+';background:var(--'+colors[i]+')"></i>').join("")+'</span>';
  const noDate=d.plan==="undated",progress=d.plan==="unplanned"?"基準計画なし":d.plan==="missing"?"重み・観測履歴なし":db().rev!==1||db().running?"更新後の工数未照合":"";
  return '<section><header><h2>推進中のマイルストーン</h2>'+btn("work:v1.8",names.work+"で開く　↗")+max+'</header>'+
   '<h3>'+business.display(m.id)+'　v1.8 <small>'+(noDate?"日程リスク未評価":"日程に注意")+'</small></h3><p>'+h(m.name)+"。1万行の差分を1秒以内に表示する。"+'</p><div class="dy-dates">予定日 <strong>'+(noDate?"未設定":m.due)+'</strong> 完了予測 <strong>未算出</strong><small>予測条件なし</small>'+(noDate?"":"<span>残り "+business.remaining(m.due)+" 日</span>")+'</div></section>'+
   '<section><header><h2>計画と実績</h2><small>集計 '+sample.planAt+' ／ 加重進捗率・工数（仮）</small></header>'+
   (progress?"<p>未算出 · "+progress+"</p>":'<div class="dy-stats">'+["計画","実績","計画との差","前日比"].map((t,i)=>'<div>'+t+'<strong>'+values[i]+'<small> '+(i<2?"%":"pt")+'</small></strong></div>').join("")+'</div>'+'<div class="dy-chart-wrap">'+chart()+'</div>')+'</section>'+
   '<section><header><h2>目標別のタスク状況</h2><small>状態分布　／　完了数</small></header>'+
   objs.map(o=>{const group=tasks.filter(t=>t.parent===o.id);return btn("work:"+o.id,'<span>'+h(o.name)+'</span>'+bar(group)+'<small>'+count(group,"完了")+" / "+group.length+'</small>',"dy-obj")}).join("")+'</section>'+
   '<section><header><h2>タスクの内訳 <small>このマイルストーン内</small></h2>'+btn("tasks:all","全 "+tasks.length+" 件　›")+'</header>'+bar(tasks)+'<div class="dy-keys">'+keys.map((k,i)=>btn("tasks:"+k,'<i style="background:var(--'+colors[i]+')"></i>'+k+" "+count(tasks,k),"dy-key",count(tasks,k)&&k!=="その他"?"":"disabled")).join("")+'</div></section>';
 }
 function remember(){
  for(const el of app.querySelectorAll("[data-pos]"))if(el.clientHeight)d.scroll[el.dataset.pos]=el.scrollTop;
 }
 function shortcuts(){
  const links=["状況","判断待ち "+sets[0].length,actionItemsLabel+" "+(reviewDesk.journal.unavailable()?"不明":sets[1].length),"計画"];
  return '<nav class="dy-nav" aria-label="'+names.summary+'内の移動">'+links.map((label,i)=>btn("move:"+i,label,"ws-jump")).join("")+'</nav>';
 }
 function bindShortcuts(){
  const pane=one(".dy-main"),nav=one(".dy-nav");
  const sections=[one(".dy-read"),...pane.querySelectorAll(".dy-lists section"),one(".dy-plan")];
  let last=-1,requested;
  const toggle=one('[data-day="list:0"]');
  function adapt(){
   const wide=!nav.offsetHeight;
   const less=wide&&d.all;
   toggle.textContent=less?"宿題も表示":"一覧へ　›";
   toggle.setAttribute("aria-label",less?"宿題も表示":"判断待ちの一覧へ");
   update();
  }
  observer?.disconnect();
  observer=new ResizeObserver(adapt);observer.observe(pane);
  function update(){
   if(!nav.offsetHeight){requested=null;last=-1;return}
   const top=pane.getBoundingClientRect().top;
   let index=Math.max(0,sections.findLastIndex(el=>el.offsetHeight&&el.getBoundingClientRect().top<=top+12));
   if(requested&&sections[requested.index].offsetHeight&&Math.abs(requested.y-pane.scrollTop)<1)index=requested.index;
   else{
    requested=null;
    if(sections[3].offsetHeight&&pane.scrollTop>0&&pane.scrollTop+pane.clientHeight>=pane.scrollHeight-1)index=3;
   }
   if(index===last)return;
   last=index;
   Array.from(nav.children).forEach((el,i)=>el.setAttribute("aria-current",i===index?"location":"false"));
  }
  function move(index){
   const section=sections[index];
   if(index===1||index===2){
    if(d.compact)d.expanded[index-1]=true;
    section.classList.add("dy-expanded");
   }
   requestAnimationFrame(()=>{
    if(!pane.isConnected||!section.offsetHeight)return;
    pane.scrollTop=index?pane.scrollTop+section.getBoundingClientRect().top-pane.getBoundingClientRect().top:0;
    requested={index,y:pane.scrollTop};
    const target=section.querySelector("h2")||section;
    target.tabIndex=-1;target.focus({preventScroll:true});
    update();
   });
  }
  nav.onclick=e=>{
   const link=e.target.closest("[data-day]");
   if(link)move(Number(link.dataset.day.split(":")[1]));
  };
  toggle.onclick=e=>{
   if(nav.offsetHeight){e.stopPropagation();move(1)}
  };
  pane.addEventListener("scroll",update,{passive:true});
  adapt();
 }
 function show(){
  if(s.page!=="summary"||outsideTrial()||is("lost")||!selected())return;
  document.title=names.summary+" · "+s.repo+" / "+workspaceName();
  const root=one(".canvas");
  sets=lists();
  root.innerHTML='<div class="dy-top"><strong>'+names.summary+'</strong><small role="status">'+
   (readOnly()?is("read")?"閲覧のみ":"参照用 · 最新未確認":"")+' 判断・宿題　'+sample.day+' '+business.clock.time+' JST'+(d.time?" 更新済み":"")+'</small>'+
   btn("update",paneIcon("refresh","更新"),"chip",'aria-label="'+names.summary+'全体を更新"')+paneControl(d.pane,label=>btn("pane",label,"chip ws-pc"),"計画")+btn("duplicate",paneIcon("detach","別タブで開く"),"chip ws-pc")+'</div>'+
   shortcuts()+'<div class="dy-main ws-split" data-pos="mobile" data-pane="'+d.pane+'" style="--split:'+d.ratio+'%">'+
   '<div class="ws-left dy-now"><div class="dy-read" data-pos="brief" tabindex="0">'+
   '<section class="dy-about"><header><h2>概要'+(d.fold?"　 Atlas":"")+'</h2>'+btn("about",paneIcon(d.fold?"down":"up",d.fold?"展開する":"折り畳む"),"ws-link",'aria-expanded="'+!d.fold+'"')+'</header>'+
   (d.fold?"":"<h3>Atlas</h3><p>大規模なコード変更を、チームで素早く確認できる差分レビューツール。</p>")+'</section>'+briefing()+'</div>'+
   '<div class="dy-lists '+(d.all?"dy-all ":"")+(d.compact?"compact":"")+'">'+list(0)+list(1)+'</div></div>'+
   '<div class="ws-grip" role="separator" tabindex="0" aria-label="現在の状況の幅" aria-orientation="vertical" aria-valuemin="30" aria-valuemax="70" aria-valuenow="'+d.ratio+'"></div>'+
   '<div class="ws-panel dy-plan" data-pos="plan" tabindex="0">'+plan()+'</div></div>';
  workDesk.bindSplit(d);
  for(const el of app.querySelectorAll("[data-pos]"))el.scrollTop=d.scroll[el.dataset.pos]||0;
  bindShortcuts();
 }
 function openWork(id,part,filter){
  navigate("work",{dailyTarget:{id,filter}});delete s.dailyTarget;
  if(part)one('[data-w="jump:'+part+'"]')?.click();
 }
 app.addEventListener("click",e=>{
  const target=e.target.closest("[data-day]");
  if(!target||s.page!=="summary"||target.closest(".dy-nav"))return;
  const [key,i,j]=target.dataset.day.split(":");
  remember();
  const dialog=one("dialog");
  if(dialog.open)dialog.close();
  switch(key){
   case "about":d.fold=!d.fold;try{sessionStorage.setItem(pref,d.fold?"closed":"open")}catch{}break;
   case "more":d.brief=!d.brief;break;
   case "update":if(is("offline")||is("unknown")){one(".dy-top small").textContent="更新に失敗しました。前回の表示を維持します。";return}else{workDesk.refresh();if(!workDesk.stale()){s.stale=false;d.time=Math.min(359,d.time+1)}}break;
   case "pane":d.pane=d.pane==="left"?"both":"left";break;
   case "maximize":d.pane=d.pane==="right"?"both":"right";break;
   case "duplicate":{
    const url=new URL("index.html",location.href);
    url.search=new URLSearchParams({mode:"preview",scene:"summary",theme,data:sampleKey,scenario:s.scenario,summary:JSON.stringify(d)});
    window.open(url,"_blank","noopener");return;
   }
   case "list":if(i==="1")return reviewDesk.journal.inbox(d.amount==="noActions");d.all=!d.all;break;
   case "item":{
    const [when,id,name,note,action]=sets[i][j].row;
    if(i==="1"&&action&&window.reviewDesk)return reviewDesk.journal.open(action);
    if(action==="decision")return openWork("T-184");
    if(action==="accept")return openWork(id,1);
    if(action==="topic")return reviewDesk.journal.open(id);
    return modal(sourceName(id)+" · "+(i==="1"?actionItemsLabel:"判断依頼")+"（試作）","<p>"+when+"　"+name+"</p><p>"+(i==="1"?"依頼元　":"")+noteText(note)+"</p>元の記録の操作は未実装。"+(id.startsWith("T-")||id.startsWith("OBJ-")?btn("work:"+id,"対象を確認"):""));
   }
   case "proof":d.proof=!d.proof;break;
   case "work":return openWork(i);
   case "attempt":return openWork("T-184",4);
   case "decision":return openWork("T-184");
   case "tasks":return openWork("v1.8",0,i);
  }
  show();
  one('[data-day="'+key+'"]')?.focus({preventScroll:true});
 });
 return {start,show,remember,
  capture(){
   if(s.page!=="summary")return;
   const {ratio,pane,fold,brief,scroll,expanded,proof,all}=d;
   return structuredClone({ratio,pane,fold,brief,scroll,expanded,proof,all});
  },
  resume(state){if(state)Object.assign(d,structuredClone(state))},
  trialValues:()=>({amount:d.amount==="noActions"?"none":"dataset",ai:d.ai,plan:d.plan}),
  trialApply(x){
   if(x.amount)d.amount=x.amount==="none"?"noActions":defaults().amount;
   if(x.ai)d.ai=x.ai;
   if(x.plan)d.plan=x.plan;
  },reset(){d=defaults()}};
})();
