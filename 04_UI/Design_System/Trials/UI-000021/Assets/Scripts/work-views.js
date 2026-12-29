// trial.13: 各表示は同一の仕事集合を読み、表示位置だけを個別に保持する。
window.workViews=(()=>{
 const spaces={Atlas:{"ui-perf":"Isolation",direct:"Direct",docs:"Isolation"},Orbit:{direct:"Direct"}};
 const label=value=>({"進行中":"実行中","待機中":"実行待ち","調停終了":"実行終了","開始":"実行開始","終了":"実行終了"})[value]||value;
 const kind=()=>'<span class="wv-kind">'+(spaces[s.repo]?.[s.space]||"種別不明")+'</span>';
 function create(c){
 const {get,children,esc,btnW:button,badge,rows,ms,one,all}=c;
 const V=()=>c.view, current=()=>get(V().id);
 const phone=matchMedia("(max-width:600px)");
 const defaults=()=>({x:0,y:0,fold:[],nameSize:"medium",mode:"day",type:"Task",scroll:[],expanded:["判断待ち","一時停止中"],scale:1,related:false});
 const state=()=>V().local[V().view];
 let focus="",observer;
 function start(scene){
  const v=V();
  v.local=Object.fromEntries(["Explorer","Timeline","Board","Graph"].map(key=>[key,defaults()]));
  const target={explorer:"Explorer",large:"Explorer",timeline:"Timeline",board:"Board",graph:"Graph"}[scene];
  if(target){v.view=target;v.phone="list"}
  if(target||scene==="running"||scene==="waiting")v.id=initialWork;
  if(scene==="add")v.id="OBJ-023";
  if(target==="Board")switchView("Board");
 }
 function restore(){
  const v=V();
  for(const key of ["Explorer","Timeline","Board","Graph"]){
   const a=v.local?.[key];
   if(!a||![a.x,a.y,a.scale].every(Number.isFinite)||a.scale<.2||a.scale>2||
      !["all","day","week"].includes(a.mode)||!["Task","Objective"].includes(a.type)||
      !Array.isArray(a.expanded)||!Array.isArray(a.scroll)||!a.scroll.every(Number.isFinite)||!Array.isArray(a.fold))throw Error();
  }
 }
 function block(r){
  if(is("read"))return "閲覧のみ";
  if(c.stale)return "別タブの更新を確認してください";
  if(is("offline")||is("unknown"))return "現在の実行状態を確認できません";
  if(!r||r.kind!=="Objective")return "目標を確認できません";
  if(!c.mutableParent(r))return label(r.state)+"はタスク構成を変更できません";
  return r.acceptance?"受入判断の記録あり · この試作では構成を固定します":"";
 }
 function addButton(r){
  return is("read")?"":creationButton("task",block(r));
 }
 function addReason(r){
  return is("read")||!block(r)?"":'<p id="wv-reason">'+esc(block(r))+
    (c.stale||is("offline")||is("unknown")?button("reload","再照会","ws-link"):"")+"</p>";
 }
 const unfinished=r=>children(r.id).some(t=>!["完了","未試行"].includes(t.state));
 function controls(r){
  if(!children(r.id).length||r.acceptance)return [];
  if(r.state==="未開始")return ["開始"];
  if(r.state==="調停終了")return children(r.id).some(t=>t.state==="未試行")?["開始"]:[];
  const a=r.state==="進行中"?["一時停止"]:r.state==="一時停止中"&&(r.id!=="OBJ-021"||c.data.running||c.data.phase==='applied')?["再開"]:[];
  if(a.length&&!unfinished(r))a.push("終了");
  return a;
 }
 function execution(r){
  const reason=r.state==="調停終了"?"前回の実行を終了。未試行のタスクがあれば実行開始できます。受入は別に判断します。":
   r.state==="待機中"?"実行開始の受付後、引き渡しを待っています。":
   r.state==="一時停止中"?(r.id==="OBJ-021"&&!c.data.running?"試行の判断と適用結果を確認してから次の引き渡しを再評価します。":"再開すると次のタスクを引き渡せます。"):"";
  return badge(label(r.state))+"<p>一時停止：次のタスクの引き渡しを止めます。実行中のタスクは続きます。</p>"+
   (reason?"<p>"+reason+"</p>":"")+(unfinished(r)?"<p>未確定の試行が残っているため、目標の実行を終了できません。</p>":"");
 }
 function remember(){
  const v=V(),a=state(),box=one(".ws-items");
  if(!box?.clientWidth||!box.clientHeight)return;
  a.x=box.scrollLeft;a.y=box.scrollTop;a.fold=v.fold.slice();
  if(v.view==="Explorer"||v.view==="Timeline")v.local.Explorer.fold=v.local.Timeline.fold=a.fold;
  if(v.view==="Board"){
   a.lastSelection=v.id;
   a.scroll=all(".wv-stack").map(el=>el.scrollTop);
  }
 }
 function switchView(key){
  const v=V();v.view=key;v.phone="list";
  const a=state();
  if(key==="Board"&&!a.manual){
   if(a.lastSelection!==v.id){a.lastSelection=v.id;focus="target"}
   const type=current()?.kind==="Task"?"Task":"Objective";
   if(a.type!==type){a.x=0;a.scroll=[]}
   a.type=type;
  }
  v.x=a.x;v.y=a.y;v.fold=a.fold.slice();
 }
 const parentFold=r=>r&&V().fold.includes(r.id);
 function hidden(r){
  if(!c.matches(r))return true;
  if(V().view==="Board")return state().type!==r.kind||phone.matches&&!state().expanded.includes(laneOf(r));
  if(["Explorer","Timeline"].includes(V().view)){
   const root=c.objective(r)||r;
   if(root.parent===null&&c.matches(root)&&V().fold.includes("unassigned-"+root.kind))return true;
  }
  for(let p=get(r.parent);p;p=get(p.parent))if(parentFold(p)&&c.matches(p))return true;
  return false;
 }
 function revealAction(r){
  const board=V().view==="Board",reset=!c.matches(r);
  // 親や列の開閉は閲覧者の意図。表示条件の変更が必要な場合だけ案内する。
  if(!reset&&(!board||state().type===r.kind))return "";
  const reason=reset?"絞り込み対象外":"別の表示単位";
  const start=reset?"絞り込みを解除して":"";
  const hint="<small>"+business.id(r.id)+" · "+reason+"</small>";
  if(board&&r.kind==="Milestone")return hint+button("show",start+"このマイルストーンの目標に絞る","ws-link")+button("show:Explorer",start+"階層で表示","ws-link");
  return hint+button("show",start+(board?kindNames[r.kind]+"一覧で表示":"一覧に表示"),"ws-link");
 }
 const group=(k,n)=>button("fold:"+k,icon(V().fold.includes(k)?"right":"down",14)+" "+esc(n),"wv-toggle",'aria-label="'+esc(business.id(k))+' の開閉" aria-expanded="'+!V().fold.includes(k)+'"');
 const segment=(name,op,items,selected)=>'<div class="wv-segment" role="group" aria-label="'+name+'">'+items.map(([value,text])=>
  button(op+":"+value,text,"wv-tab",'aria-label="'+name+' '+text+'" aria-pressed="'+(selected===value)+'"')).join("")+'</div>';
 const folding=graph=>["すべて展開","すべて折り畳み"].map((label,i)=>
  '<button type="button" class="chip wv-icon" title="'+label+'" aria-label="'+label+'" '+(graph?'data-g="'+["open","close"][i]:'data-w="'+["expand","collapse"][i])+'">'+icon(i?"collapseAll":"expandAll",18)+'</button>').join("");
 function header(graph){
  const a=state();
  if(graph)return folding(true)+'<button type="button" class="chip wv-end" data-g="path">先行・後続をたどる</button>';
  if(V().view==="Timeline")return '<div class="wv-start">'+folding(false)+'<i aria-hidden="true"></i>'+button("today","今日","chip")+button("mode:all","全期間","chip",'aria-pressed="'+(a.mode==="all")+'"')+'</div>'+
   '<span class="wv-period"><button aria-label="前の期間" title="前の期間" data-period="-1">‹</button><output></output><button aria-label="次の期間" title="次の期間" data-period="1">›</button></span>'+
   segment("日程の単位","mode",[["day","日"],["week","週"]],a.mode);
  if(V().view==="Board"){
   const selected=current();
   const notice=hidden(selected)?"":button("show","選択へ","ws-link",'data-reveal hidden');
   return '<div class="wv-arrows" hidden>'+["前の列","次の列"].map((label,i)=>'<button type="button" class="chip wv-icon" aria-label="'+label+'" title="'+label+'" data-step="'+(i?1:-1)+'">'+icon(i?"nextColumn":"previousColumn",18)+'</button>').join("")+'</div>'+
    '<div class="wv-reveal">'+notice+'</div>'+segment("表示対象","type",[["Objective","目標"],["Task","タスク"]],a.type);
  }
  return folding(false);
 }
 const choose=(r,body,cls,attrs="")=>button("pick:"+r.id,body,cls,'data-entry="'+r.id+'" title="'+esc(business.id(r.id)+"　"+r.name)+'" '+c.pressed(r)+" "+attrs);
 const preceding=r=>r.requires.map(get).filter(Boolean);
 const following=r=>c.data.rows.filter(t=>t.requires.includes(r.id));
 function affected(r,seen=new Set){
  for(const next of following(r))if(!seen.has(next.id)){seen.add(next.id);affected(next,seen)}
  return seen;
 }
 const blockers=r=>preceding(r).filter(t=>t.state!=="完了");
 const laneOf=r=>label(r.state);
 const lanes=task=>task?[...new Set(["未試行","実行中","判断待ち","完了",...c.data.rows.filter(x=>x.kind==="Task").map(laneOf)])]:["未開始","実行待ち","実行中","一時停止中","実行終了"];
 function board(list){
  const task=state().type==="Task",items=list.filter(r=>r.kind===state().type);
  if(!items.length)return c.data.rows.some(r=>r.kind===state().type)
   ?emptyList("条件に一致する項目はありません")
   :emptyList(kindNames[state().type]+"はありません");
  const columns=lanes(task);
  const lane=laneOf;
  function card(r){
   const warning=r.state==="判断待ち"?r.id!=="T-184"?"Kai の確認待ち":(c.data.phase==="answered"?"保存済み · 適用待ち":"Yuki の判断が必要"):
    !task?(r.acceptance?"受入："+r.acceptance:children(r.id).some(t=>t.state==="判断待ち")?"判断待ちあり":"未受入"):
    blockers(r).length?"先行待ち "+blockers(r).map(t=>business.id(t.id)).join("・"):r.state==="未試行"||r.state==="完了"?"":r.state;
   return choose(r,"<small>"+business.display(r.id)+"</small><strong>"+esc(r.name)+"</strong>"+
    '<span>'+esc(r.owner||"担当未定")+"　"+esc(r.due||"期限未設定")+"</span>"+
    (warning?'<em>'+esc(warning)+'</em>':""),"wv-card");
  }
  return '<div class="wv-board" style="--lanes:'+columns.length+'">'+columns.map(title=>{
   const cards=items.filter(r=>lane(r)===title);
   const open=state().expanded.includes(title);
   return '<section><h3><span>'+title+'</span>'+button("column:"+title,icon(open?"down":"right",14)+title,"wv-column",'aria-expanded="'+open+'"')+'<b>'+cards.length+'</b></h3><div class="wv-stack" tabindex="0" aria-label="'+title+'">'+(cards.map(card).join("")||emptyList("該当なし"))+'</div></section>';
  }).join("")+'</div>';
 }
 // 日付は模擬計画にある値のみ。UTCの日数で共通の軸を作り、月境界をまたぐ。
 const day=86400000;
 const date=d=>new Date(d*day);
 const today=toDay(sample.day);
 function toDay(md){
  if(!/^\d{1,2}\/\d{1,2}$/.test(md))return null;
  const [m,d]=md.split("/").map(Number),n=Date.UTC(2026,m-1,d)/day;
  return date(n).getUTCMonth()===m-1&&date(n).getUTCDate()===d?n:null;
 }
 const starts={"T-182":"11/30","T-184":"12/16","T-185":"12/15","T-189":"12/20","T-202":"12/23","OBJ-021":"12/12"};
 const shortDay=n=>(date(n).getUTCMonth()+1)+"/"+date(n).getUTCDate();
 function timeline(list){
  const dates=c.data.rows.flatMap(r=>[toDay(r.due),toDay(starts[r.id])]).filter(Number.isFinite);
  const left=Math.min(today,...dates)-4,right=Math.max(today+8,...dates)+1,n=right-left+1;
  const days=Array.from({length:n},(_,i)=>date(left+i));
  const point=d=>100*(d-left+.5)/n;
  const neighbours=new Set([...preceding(current()),...following(current())]);
  const axis=days.map((d,i)=>{
   const day=d.getUTCDay(),current=left+i===today;
   const mode=state().mode;
   if(mode!=="day"&&i&&day!==1)return "";
   const end=Math.min(days.length-i,day===0?1:8-day);
   const tick=mode==="day"?'<span>'+("日月火水木金土"[day])+'</span><strong>'+d.getUTCDate()+'</strong>':
     '<strong>'+shortDay(left+i)+' – '+shortDay(left+i+end-1)+'</strong>';
   return '<div class="wv-date '+(current&&mode==="day"?"today":"")+'" style="left:'+100*i/n+'%;width:'+100*(mode==="day"?1:end)/n+'%" '+(current?'aria-current="date"':"")+'>'+tick+'</div>';
  }).join("");
  function row(r,level){
   const kids=list.filter(x=>x.parent===r.id),start=toDay(starts[r.id]),end=toDay(r.due);
   const span=end!==null&&start!==null&&end>=start&&r.kind!=="Milestone";
   const selected=r.id===V().id;
   const mark=end===null?"未設定":'<i class="'+(r.kind==="Milestone"?"wv-diamond":span?"wv-duration":"wv-dot")+'" style="left:'+point(span?start:end)+'%;width:'+(span?100*(end-start)/n+"%":"9px")+'"></i><span class="outside" hidden></span>';
   const info=(r.kind==="Milestone"?"到達 ":span?starts[r.id]+" – ":"期限 ")+(r.due||"未設定");
   return '<div class="wv-row '+(selected?"wv-current":neighbours.has(r)?"wv-near":"")+'">'+
    '<div class="wv-frozen" style="--depth:'+level+'">'+(kids.length?group(r.id,""):"")+
     choose(r,'<strong>'+esc(r.name)+'</strong><small>'+business.display(r.id)+'　'+(preceding(current()).includes(r)?"先行 · ":following(current()).includes(r)?"後続 · ":"")+esc(label(r.state))+'　'+esc(info)+'</small>',"wv-task")+
    '</div>'+button("pick:"+r.id,mark,"wv-run",'aria-label="'+esc(business.id(r.id)+" "+info)+'" title="'+esc(info)+'"')+
    '</div>'+(parentFold(r)?"":kids.map(x=>row(x,level+1)).join(""));
  }
  const shown=new Set(list.map(r=>r.id));
  const roots=list.filter(r=>!shown.has(r.parent));
  const contents=["Milestone","Objective","Task"].map((kind,i)=>{
   const items=roots.filter(r=>r.kind===kind),loose=items.filter(r=>i&&r.parent===null);
   const main=items.filter(r=>!loose.includes(r)).map(r=>row(r,0)).join("");
   if(!loose.length)return main;
   const key="unassigned-"+kind,open=!V().fold.includes(key);
   return main+button("fold:"+key,icon(open?"down":"right",14)+(i===1?"マイルストーンに未所属":"目標に未所属 ・ 単発タスク")+"　"+loose.length,"wv-folder",'aria-expanded="'+open+'"')+(open?loose.map(r=>row(r,1)).join(""):"");
  }).join("");
  const sizes=segment("名称列の幅","nameSize",[["small","小"],["medium","中"],["large","大"]],state().nameSize||"medium");
  const nameMonth='<div class="wv-month"><strong></strong><span>今日 '+date(today).getUTCDate()+'日</span></div>';
  return '<div class="wv-schedule" data-mode="'+state().mode+'" style="--days:'+n+';--today:'+point(today)+'%">'+
    '<div class="wv-row wv-axis"><div class="wv-frozen">'+nameMonth+sizes+'</div><div class="wv-days">'+axis+'</div></div>'+
    contents+'</div>';
 }
 function graph(list,available=0){
  const lanes=[],heads=new Map,nodes=new Map,shown=new Set(list.map(r=>r.id));
  // 列間はペインに合わせて伸縮。文字サイズとユーザーの倍率は変えない。
  const vertical=phone.matches,height=90;
  const depth=(r,path=[])=>path.includes(r)?0:Math.max(0,...preceding(r).filter(p=>shown.has(p.id)&&p.parent===r.parent).map(p=>1+depth(p,[...path,r])));
  const count=1+Math.max(0,...list.filter(r=>r.kind==="Task"&&!hidden(r)).map(r=>depth(r)));
  const width=vertical?Math.max(136,Math.floor((available-60)/2)):Math.max(130,Math.min(224,Math.floor((available-48-(count-1)*24)/count)));
  const gap=vertical||count===1?24:Math.max(24,(available-48-count*width)/(count-1));
  let y=12,extent=0,edges="",related="";
  const src=current(),prior=preceding(src),next=following(src),down=affected(src);
  const impacted=new Set(c.data.rows.filter(r=>r.state==="判断待ち").flatMap(r=>[...affected(r)]));
  function tasks(group){
   const layer=depth;
   const cols=[];
   for(const r of group)(cols[layer(r)]??=[]).push(r);
   // 先行のない作業も合流先の直前まで寄せる。
   for(const r of group){
    if(layer(r)!==0)continue;
    const targets=following(r).filter(p=>group.includes(p)).map(p=>layer(p));
    if(targets.length&&Math.min(...targets)>1){
     cols[0]=cols[0].filter(x=>x!==r);cols[Math.min(...targets)-1].push(r);
    }
   }
   cols.forEach((items,col)=>items.forEach((r,i)=>{
    const x=24+(vertical?i*(width+12):col*(width+gap));
    nodes.set(r,{x,y:y+(vertical?col*(height+gap):i*(height+12))});
    extent=Math.max(extent,x+width+24);
   }));
   y+=vertical?cols.length*(height+gap):Math.max(0,...cols.map(a=>a.length))*(height+12);
  }
  function lane(r,depth){
   const first=y,sub=list.filter(x=>x.parent===r.id);
   heads.set(r.id,first+18);
   y+=38;
   if(!parentFold(r)){
    if(r.kind==="Milestone")sub.forEach(o=>lane(o,1));else tasks(sub);
   }
   lanes.push('<div class="wv-lane depth'+depth+'" style="top:'+first+'px;height:'+(y-first)+'px">'+
     (sub.length?group(r.id,""):"")+choose(r,esc(r.id+"　"+r.name)+"　"+badge(label(r.state)),"wv-title")+'</div>');
   y+=6;
  }
  const roots=list.filter(r=>!shown.has(r.parent));
  roots.filter(r=>r.kind!=="Task").forEach(r=>lane(r,0));
  const single=roots.filter(r=>r.kind==="Task");
  if(single.length){
   lanes.push('<div class="wv-lane" style="top:'+y+'px;height:34px">単発タスク・表示外の所属先</div>');y+=40;tasks(single);
  }
  const cards=[];
  const W=Math.max(vertical?332:440,available,Math.round(extent)),H=y+10;
  for(const [r,{x,y:top}] of nodes){
   const note=prior.includes(r)?"先行":next.includes(r)?"後続":down.has(r.id)?"波及":"";
   const blocked=impacted.has(r.id);
   cards.push(choose(r,'<small>'+r.id+"　"+note+'</small><strong>'+esc(r.name)+'</strong><span>'+badge(r.state)+(blocked?"　影響あり":"")+'</span>',
    "wv-node"+(note?" nearby":"")+(blocked?" affected":""),'style="width:'+width+'px;height:'+height+'px;left:'+x+'px;top:'+top+'px"'));
   for(const p of preceding(r)){
    const a=nodes.get(p);if(!a)continue;
    const u=a.x+width,w=a.y+height/2,z=top+height/2;
    const from=a.x+width/2,to=x+width/2,bottom=a.y+height;
    const route=vertical?"M"+from+" "+bottom+" C"+from+" "+(bottom+16)+" "+to+" "+(top-16)+" "+to+" "+(top-2):
     "M"+u+" "+w+" C"+(u+16)+" "+w+" "+(x-16)+" "+z+" "+(x-2)+" "+z;
    edges+='<path data-from="'+p.id+'" data-to="'+r.id+'" d="'+route+'" marker-end="url(#wv-tip)" class="'+(r===src||p===src||down.has(p.id)?"path-on":"")+'"/>';
   }
   if(r.related&&state().related&&shown.has(r.related)&&!hidden(get(r.related))){
    const target=heads.get(r.related);
    if(target)related+='<path class="ref" d="M'+(x+width)+' '+(top+60)+' H'+(W-6)+' V'+target+' H'+(W-30)+'"/>';
   }
  }

  return '<div class="wv-stage"><div class="wv-map" style="width:'+W+'px;height:'+H+'px">'+lanes.join("")+
   '<svg aria-hidden="true" width="'+W+'" height="'+H+'"><defs><marker id="wv-tip" orient="auto" refX="7" refY="4" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse"><polygon points="0 0,8 4,0 8" fill="currentColor"/></marker></defs>'+edges+related+'</svg>'+cards.join("")+'</div></div>';
 }
 function operate(op,arg){
  const a=state(),v=V();
  switch(op){
   case "column":a.expanded=a.expanded.includes(arg)?a.expanded.filter(k=>k!==arg):[...a.expanded,arg];break;
   case "type":a.manual=true;a.type=arg;a.scroll=[];v.x=0;break;
   case "nameSize":a.nameSize=arg;break;
   case "mode":a.mode=arg;v.x=0;focus="today";break;
   case "today":a.mode="day";focus="today";break;
   case "related":a.related=!a.related;break;
   case "zoom":a.scale=Math.max(.25,Math.min(2,a.scale*(arg==="in"?1.2:1/1.2)));break;
   case "fit":focus="fit";break;
   case "show":case "focus":
    if(op==="show"){
     if(arg==="Explorer")switchView("Explorer");
     v.phone="list";
     if(v.pane==="right")v.pane="both";
    }
    if(!c.matches(current()))v.filter=c.blank();
    if(v.view==="Board"){
     if(current().kind==="Milestone"){a.type="Objective";v.filter={...c.blank(),ms:v.id};a.scroll=[];v.x=0;break}
     a.type=current().kind;
     const lane=laneOf(current());if(!a.expanded.includes(lane))a.expanded.push(lane);
    }
    if(v.view!=="Board"){
     const ancestors=new Set();
     for(let p=current();p;p=get(p.parent)){
      if(p!==current())ancestors.add(p.id);
      if(p.parent===null)ancestors.add("unassigned-"+p.kind);
     }
     v.fold=v.fold.filter(id=>!ancestors.has(id));
    }
    focus="target";break;
  }
 }
 function mount(box){
  observer?.disconnect();
  const a=state(),v=V();
  if(v.view==="Explorer"){
   const align=()=>box.parentElement.style.setProperty("--scroll-width",box.offsetWidth-box.clientWidth+"px");
   observer=new ResizeObserver(align);observer.observe(box);align();
  }
  if(v.view==="Timeline"){
   const axis=one(".wv-schedule");
   if(axis){
    const header=document.createElement("div");
    header.className="wv-heading wv-schedule";header.dataset.mode=a.mode;header.style.cssText=axis.style.cssText;
    const ticks=one(".wv-days");
    const band=document.createElement("div");band.className="axis-band";
    header.append(one(".wv-axis"));band.append(header);box.before(band);
    // 日付軸を一覧から外した後の座標で復元し、見出し分のずれを防ぐ。
    let frozen;
    const period=one(".wv-period"),month=header.querySelector(".wv-month strong");
    const days=+axis.style.getPropertyValue("--days");
    const origin=today-Math.floor(parseFloat(axis.style.getPropertyValue("--today"))*days/100);
    let previous=a.dayWidth;
    const label=n=>date(n).getUTCFullYear()+"年"+(date(n).getUTCMonth()+1)+"月";
    period.onclick=e=>{
     const step=Number(e.target.dataset.period);
     if(step)box.scrollLeft+=step*(a.mode==="week"?7:1)*a.dayWidth;
    };
    const sync=()=>{
     const width=box.clientWidth;
     const ratio=a.nameSize==="small" ? .39 : a.nameSize==="large" ? .57 : .48;
     frozen=Math.round(Math.min(width*.65,ratio*Math.min(width,720)));
     header.classList.toggle("wv-narrow",frozen<246);
     axis.style.setProperty("--frozen",frozen+"px");
     header.firstChild.style.setProperty("--frozen",frozen+"px");
     if(!width)return;
     if(a.mode==="day")axis.style.setProperty("--tick",(width-frozen)/Math.max(1,Math.min(10,Math.floor((width-frozen)/24)))+"px");
     const start=today-origin;
     const week=(start-(date(today).getUTCDay()+6)%7+7)%7;
     axis.style.setProperty("--monday",week);header.style.setProperty("--monday",week);
     header.style.width=width+"px";
     header.firstChild.style.width=axis.getBoundingClientRect().width+"px";
     const tick=ticks.getBoundingClientRect().width/days;
     if(previous&&tick&&previous!==tick)box.scrollLeft=box.scrollLeft*tick/previous;
     if(tick)previous=a.dayWidth=tick;
     header.scrollLeft=box.scrollLeft;
     // 基準はデータの日付。前に切ったバーの寸法を次の計算に使わない。
     const lo=box.scrollLeft,hi=lo+width-frozen;
     const first=origin+Math.floor((lo+tick*.1)/tick),last=origin+Math.min(days-1,Math.ceil((hi-tick*.1)/tick)-1);
     const years=date(first).getUTCFullYear()!==date(last).getUTCFullYear();
     month.textContent=label(first)+(label(first)!==label(last)?" – "+(years?label(last):(date(last).getUTCMonth()+1)+"月"):"");
     period.querySelector("output").textContent=shortDay(first)+" – "+shortDay(last);
     period.firstElementChild.disabled=lo<=1;
     period.lastElementChild.disabled=box.scrollWidth<=box.clientWidth+lo+1;
     for(const bar of axis.querySelectorAll(".wv-run i")){
      const badge=bar.nextElementSibling;
      const start=Number(bar.dataset.start??(bar.dataset.start=parseFloat(bar.style.left)))*ticks.offsetWidth/100;
      const span=bar.classList.contains("wv-duration");
      const length=span?Number(bar.dataset.span??(bar.dataset.span=parseFloat(bar.style.width)))*ticks.offsetWidth/100:0;
      const end=start+length,before=end<lo,after=start>hi;
      bar.hidden=before||after;badge.hidden=!bar.hidden;
      if(bar.hidden){
       const range=bar.parentElement.title.split(" – ");
       badge.textContent=before?"← "+range.at(-1):range[0]+" →";
       badge.style.left=(before?lo+5:hi-badge.offsetWidth-5)+"px";
      }else if(span){
       const a=start<lo,b=end>hi;
       bar.classList.toggle("starts-before",a);
       bar.classList.toggle("ends-after",b);
       bar.classList.toggle("crosses",a&&b);
       bar.style.left=(a?lo:start)+"px";
       bar.style.width=Math.max(a||b?15:7,Math.min(end,hi)-Math.max(start,lo))+"px";
      }
     }
    };
    const initial=a.dayWidth;
    observer=new ResizeObserver(sync);observer.observe(box);observer.observe(axis);
    box.onscroll=sync;sync();
    box.scrollTo(initial&&a.dayWidth?v.x*a.dayWidth/initial:v.x,v.y);
    if(focus==="today"||!a.placed){
     // 今日の中心を日目盛の半分だけ左へ寄せ、両端を日境界に合わせる。
     a.placed=true;
     const count=Math.round((box.clientWidth-frozen)/a.dayWidth);
     box.scrollLeft=(today-origin-Math.min(7,Math.floor(count*.75)))*a.dayWidth;
    }
    sync();
   }
  }
  if(v.view==="Board"&&one(".wv-board")){
   all(".wv-stack").forEach((e,i)=>e.scrollTop=a.scroll[i]||0);
   const arrows=one(".wv-arrows"),columns=all(".wv-board section");
   const reveal=one("[data-reveal]");
   const step=()=>columns[1].getBoundingClientRect().left-columns[0].getBoundingClientRect().left;
   function visibility(){
    const max=box.scrollWidth-box.clientWidth;
    arrows.hidden=phone.matches||max<=1;
    arrows.firstChild.disabled=box.scrollLeft<=1;
    arrows.lastChild.disabled=box.scrollLeft>=max-1;
    const card=box.querySelector(".wv-card[aria-pressed=true]");
    if(!reveal||!card)return;
    const area=box.getBoundingClientRect(),lane=card.closest(".wv-stack").getBoundingClientRect(),r=card.getBoundingClientRect();
    reveal.hidden=r.left>=area.left-1&&r.right<=area.right+1&&r.top>=Math.max(area.top,lane.top)-1&&r.bottom<=Math.min(area.bottom,lane.bottom)+1;
   }
   function fit(){
    const count=Math.max(1,Math.min(columns.length,Math.floor((box.clientWidth+8)/224)));
    box.style.setProperty("--visible",count);
    visibility();
   }
   function move(delta){
    if(arrows.hidden)return;
    const w=step();
    box.scrollLeft=(Math.round(box.scrollLeft/w)+delta)*w;
    visibility();
   }
   arrows.onclick=e=>{const b=e.target.closest("[data-step]");if(b)move(+b.dataset.step)};
   box.onkeydown=e=>{
    if(!arrows.hidden&&["ArrowLeft","ArrowRight"].includes(e.key)){
     e.preventDefault();move(e.key==="ArrowLeft"?-1:1);
    }
   };
   fit();
   if(!focus)box.scrollLeft=v.x;
   box.addEventListener("scroll",visibility,true);
   observer=new ResizeObserver(fit);observer.observe(box);visibility();
  }
  if(v.view==="Graph"&&one(".wv-stage")){
   let map,stage,lastWidth=-1;
   function layout(){
    const width=box.clientWidth;
    if(!width||width===lastWidth)return;
    // スクロールバーが現れて幅が変わると、選択直後にも再配置される。
    const x=map?box.scrollLeft:v.x,y=map?box.scrollTop:v.y;
    const active=box.contains(document.activeElement)?document.activeElement.dataset.w:null;
    lastWidth=width;
    box.innerHTML=graph(rows(),width);
    map=one(".wv-map");stage=one(".wv-stage");
    scale();
    box.scrollTo(x,y);
    if(active)all(".wv-map button").find(e=>e.dataset.w===active)?.focus({preventScroll:true});
   }
   function scale(){
    if(!box.clientWidth)return;
    const factor=focus==="fit"?Math.min((box.clientWidth-4)/map.offsetWidth,(box.clientHeight-4)/map.offsetHeight,1.5):focus==="target"?1:a.scale;
    a.scale=Math.max(.25,factor);
    map.style.transform="scale("+a.scale+")";
    stage.style.width=Math.ceil(map.offsetWidth*a.scale)+"px";stage.style.height=Math.ceil(map.offsetHeight*a.scale)+"px";
   }
   layout();
   observer=new ResizeObserver(layout);observer.observe(box);
   let origin;
   box.onpointerdown=e=>{
    if(e.pointerType!=="mouse"||e.target.closest("button")||e.button!==0||e.clientX-box.getBoundingClientRect().left>=box.clientWidth)return;
    origin={x:e.clientX+box.scrollLeft,y:e.clientY+box.scrollTop};box.setPointerCapture(e.pointerId);
   };
   box.onpointermove=e=>{if(origin&&box.hasPointerCapture(e.pointerId))box.scrollTo(origin.x-e.clientX,origin.y-e.clientY)};
   box.onlostpointercapture=()=>origin=null;
  }
  if(focus==="target"){
   const item=box.querySelector('[data-entry="'+CSS.escape(v.id)+'"],.ws-name[data-w="pick:'+CSS.escape(v.id)+'"]');
   if(item?.offsetWidth){
    // 移動先の一覧と列だけを動かし、短い画面でも上の操作群を押し出さない。
    const rect=item.getBoundingClientRect(),area=box.getBoundingClientRect();
    const owner=item.closest(".wv-stack");
    if(owner&&!phone.matches){
     box.scrollLeft+=rect.left-area.left+(rect.width-area.width)/2;
     owner.scrollTop+=rect.top-owner.getBoundingClientRect().top+(rect.height-owner.clientHeight)/2;
    }else box.scrollTop+=rect.top-area.top+(rect.height-area.height)/2;
   }
  }
  focus="";
 }
 function listing(list){
  if(V().view==="Board")return board(list);
  const empty=list.length?"":emptyList("条件に一致する項目はありません",button("clear","条件を解除","chip"));
  if(V().view==="Timeline")return timeline(list)+empty;
  return empty||graph(list);
 }
 return {start,restore,execution,controls,block,addButton,addReason,revealAction,header,listing,remember,switchView,operate,mount};
 }
 return {create,label,kind};
})();
