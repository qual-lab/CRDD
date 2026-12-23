// Work の状態とフィルターは、四つの見方と詳細で共有する。
const kindNames={Milestone:"マイルストーン",Objective:"目標",Task:"タスク"};
window.workDesk=(()=>{
 const one=q=>app.querySelector(q), all=q=>[...app.querySelectorAll(q)];
 const esc=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const viewNames={Explorer:"階層",Timeline:"日程",Board:"ボード",Graph:"依存関係"};
 const views=Object.keys(viewNames);
 const mobile=matchMedia("(max-width:880px)");
 const query=new URLSearchParams(location.search);
 const scene=query.get("scene")||"explorer";
 const blank=()=>({ms:"",obj:"",status:"",q:"",scope:""});
 const initialView=()=>({id:({road:"v1.8",task:"T-184",diff:"T-184",solo:"T-203"})[scene]||"OBJ-021",view:"Explorer",pane:"both",ratio:50,phone:scene==="overview"?"list":"detail",fold:[],filter:blank(),x:0,y:0,z:0,opened:null,ref:""});
 let v=initialView(),db=workSample(),edit=null,message="",sample="real",fail=false;
 const modern=window.workViews;
 const pageFile="index.html";
 const get=id=>db.rows.find(r=>r.id===id)||window.workGraph?.collection(id);
 const by=k=>db.rows.filter(r=>r.kind===k);
 const children=id=>db.rows.filter(x=>x.parent===id);
 const objective=r=>r.kind==="Objective"?r:r.kind==="Task"?get(r.parent):null;
 const ms=r=>r.kind==="Milestone"?r:get(objective(r)?.parent);
 const type=r=>kindNames[r.kind];
 const status=r=>modern?modern.label(r.state):r.state;
 const colors={"実行阻害":"bad","実行終了":"ahead","実行待ち":"warn","完了":"good","判断待ち":"warn","回答保存済み":"warn","実行中":"blue","進行中":"blue","計画中":"blue","調停終了":"ahead","一時停止中":"warn","受付済み":"ahead","確認不能":"bad"};
 const tone=t=>"var(--"+(colors[t]||"muted")+")";
 const badge=t=>`<span class="ws-state" style="--tone:${tone(t)}">${esc(t)}</span>`;
 const btnW=(act,label,cls="",attrs="")=>`<button type="button" data-w="${esc(act)}" class="${cls}" ${attrs}>${label}</button>`;
 const link=(id,text)=>get(id)?btnW("pick:"+id,(text?esc(text):business.display(id))+" "+icon("go",14),"ws-link"):"参照先を確認できません";
 const options=(items,value)=>items.map(([id,label])=>`<option value="${esc(id)}"${id===value?" selected":""}>${esc(label)}</option>`).join("");
 const select=(key,label,items,value)=>{
  const title=items.find(x=>x[0]===value)?.[1]||label;
  const r=key==="ms"||key==="obj"?get(value):null;
  const caption=r?(key==="ms"?r.id:r.name):key==="status"?(value||"すべて"):title;
  return `<label class="ws-filter${value?" applied":""}">${label}${'<span class="ws-choice" aria-hidden="true">'+esc(caption)+'</span>'}<select aria-label="${label}" title="${esc(title)}" data-filter="${key}">${options(items,value)}</select>${icon("down",12)}</label>`;
 };
 const optionName=r=>(r.kind==="Milestone"?r.id+"　":"")+r.name+"　· "+business.id(r.id);
 const kindItems=kind=>by(kind).map(r=>[r.id,optionName(r)]);
 const isOpen=id=>!v.fold.includes(id);
 function inScope(r){
  const f=v.filter;
  if(f.ms==="none"?!(objective(r)&&objective(r).parent===null):f.ms&&ms(r)?.id!==f.ms)return false;
  if(f.obj==="none"?!(r.kind==="Task"&&r.parent===null):f.obj&&objective(r)?.id!==f.obj)return false;
  if(f.scope&&r.parent!==f.scope)return false;
  return business.matches(f.q,r.id,r.name,r.owner,r.id,kindNames[r.kind],...business.history(r,db.running).map(n=>business.attempt(r.id,n)));
 }
 const matches=r=>(!v.filter.status||status(r)===v.filter.status)&&inScope(r);
 function statusOptions(){
  // 自身の選択を除き、他の条件を維持したまま切り替えた先の件数。
  const kind=v.view==="Board"&&v.local?.Board.type;
  const counts=new Map();
  let total=0;
  for(const r of db.rows){
   if(kind&&r.kind!==kind)continue;
   const key=status(r);
   if(!counts.has(key))counts.set(key,0);
   if(inScope(r)){counts.set(key,counts.get(key)+1);total++}
  }
  const current=v.filter.status;
  if(current&&!counts.has(current))counts.set(current,0);
  const label=(key,n)=>[key,(key||"すべて")+" ("+n.toLocaleString("ja-JP")+")"];
  return [label("",total),...Array.from(counts,([key,n])=>label(key,n))];
 }
 const rows=()=>db.rows.filter(matches);
 function filters(){
  const f=v.filter,ids=kindItems("Objective");
  const type=v.view==="Board"&&v.local?.Board.type;
  const scope=type?by(type):db.rows;
  const count=n=>n.toLocaleString("ja-JP");
  return listSearch("名前・IDで検索",f.q,"q","filter")+
    select("ms",kindNames.Milestone,[["","すべて"],...kindItems("Milestone"),["none","未所属"]],f.ms)+
    select("obj",kindNames.Objective,[["","すべて"],...ids,["none","単発タスク"]],f.obj)+
    select("status","状態",statusOptions(),f.status)+
    `<small class="wv-total" role="status">${f.scope?esc(business.id(f.scope))+" 直下 · ":""}${count(scope.filter(matches).length)} / ${count(scope.length)} 件</small>`+
    (Object.values(f).some(Boolean)?btnW("clear","解除","ws-link"):"");
 }
 const order=["Milestone","Objective","Task"];
 const pressed=r=>`aria-pressed="${v.id===r.id}"`;
 function tree(list){
  const visible=new Set(list.map(r=>r.id));
  function node(r,depth){
   const kids=children(r.id).filter(c=>visible.has(c.id));
   const prefix=!depth&&r.parent?business.display(r.parent)+" / ":"";
   return `<div role="row" aria-level="${depth+1}" class="ws-line ${v.id===r.id?"current":""} ${r.kind}" style="--level:${depth}" ${kids.length?'aria-expanded="'+isOpen(r.id)+'"':""}>
    <div role="gridcell">${kids.length?btnW("fold:"+r.id,icon(isOpen(r.id)?"down":"right",13),"ws-fold",'aria-label="'+business.id(r.id)+' の子を切替" aria-expanded="'+isOpen(r.id)+'"'):""}
    ${btnW("pick:"+r.id,`<strong>${esc(r.name)}</strong><small>${prefix}${business.display(r.id)}</small>`,"ws-name",pressed(r))}</div>
    <span role="gridcell">${badge(status(r))}</span><span role="gridcell">${esc(r.owner)}</span>
    <span role="gridcell">${esc(r.due||"未設定")}</span><span role="gridcell">${r.kind==="Task"?attemptLabel(r):children(r.id).length+"件"}</span></div>`+
    (isOpen(r.id)?kids.map(k=>node(k,depth+1)).join(""):"");
  }
  const roots=list.filter(r=>!visible.has(r.parent));
  return `<div role="treegrid" aria-label="計画と実行の所属">${order.map((k,i)=>{
    const group=roots.filter(r=>r.kind===k);
    if(!group.length)return "";
    const groupTitle=i===1?"マイルストーンに未所属":i===2?"目標に未所属 ・ 単発タスク":"";
    const detached=group.filter(r=>r.parent===null);
    if(modern&&i&&detached.length){
     const key="unassigned-"+k,open=isOpen(key);
     return group.filter(r=>r.parent!==null).map(r=>node(r,0)).join("")+
      '<div class="ws-group" role="row" aria-expanded="'+open+'"><span role="gridcell">'+
      btnW("fold:"+key,icon(open?"down":"right",14)+groupTitle+"　"+detached.length,"wv-folder",'aria-expanded="'+open+'"')+
      '</span></div>'+(open?detached.map(r=>node(r,1)).join(""):"");
    }
    return group.filter(r=>r.parent!==null).map(r=>node(r,0)).join("")+(i&&detached.length?'<div class="ws-group" role="row"><span role="gridcell">'+groupTitle+'</span></div>':"")+detached.map(r=>node(r,0)).join("");
   }).join("")}</div>`;
 }
 const attemptLabel=r=>{const n=business.history(r,db.running).at(-1);return n?"#"+String(n).padStart(2,"0"):"—"};
 const resultID=r=>{const n=business.history(r,db.running).at(-1);return n?business.display(business.attempt(r.id,n)):"—"};
 const tile=r=>btnW("pick:"+r.id,`<small>${esc(r.parent||type(r))} / ${r.id}</small><strong>${esc(r.name)}</strong><span>${esc(r.owner)}　${esc(r.due||"期限未設定")}</span>`,"ws-tile",pressed(r));
 function alternatives(list){
  if(v.view==="Explorer")return tree(list);
  if(v.view==="Board")return '<div class="ws-board">'+[...new Set(list.map(status))].map(t=>{
    const set=list.filter(r=>status(r)===t);
    return '<section><h3>'+badge(t)+'　'+set.length+'</h3>'+set.map(tile).join("")+'</section>';
  }).join("")+'</div>';
  if(v.view==="Timeline")return '<div class="ws-times"><small>12月　｜　期間（試作用の開始日）・期限　　● 期限のみ</small>'+list.slice().sort((a,b)=>(a.due||"z").localeCompare(b.due||"z")).map(r=>{
    const end=Number(r.due.split("/")[1]),start=({"v1.8":10,"OBJ-021":12,"T-184":16,"T-185":15,"v1.9":21})[r.id];
    return `<div>${tile(r)}<div><small>${start?"12/"+start+" – ":""}${esc(r.due||"期限未設定")}</small>
    <div class="ws-track">${end?`<i style="left:${((start||end)-1)*100/31}%;width:${start?(end-start+1)*100/31+"%":"7px"};background:${tone(status(r))}"></i>`:""}</div>
    ${r.requires.length?"先行 "+r.requires.map(id=>link(id)).join(" "):badge(status(r))}</div></div>`;
  }).join("")+'</div>';
  return '<div class="ws-graph"><small>実線：所属　　破線矢印：先行 → 後続　　点線：関連</small>'+list.map(r=>`<div>
    <div>${r.parent?link(r.parent):type(r)}</div>
    <div class="ws-node">${tile(r)}</div>
    <div>${r.requires.map(id=>'<div class="ws-edge">先行 '+link(id)+'</div>').join("")}
    ${db.rows.filter(c=>c.requires.includes(r.id)).map(c=>'<div class="ws-edge">後続 '+link(c.id)+'</div>').join("")}
    ${r.related?'<div class="ws-related">関連 '+link(r.related)+'</div>':""}
    ${!r.requires.length&&!db.rows.some(c=>c.requires.includes(r.id))?"依存なし":""}</div></div>`).join("")+'</div>';
 }

 const locked=()=>is("read")||is("offline")||is("lost")||outsideTrial()||stale||!!modern&&is("unknown");
 const action=(key,label,cls="chip",disabled=false)=>btnW(key,label,cls,disabled||locked()?"disabled":"");
 function distribution(r){
  const kind=r.kind==="Milestone"?"Objective":"Task",items=children(r.id);
  if(is("offline")||sample==="unknown")return '<p>状態分布を確認できません</p>';
  const total=sample==="real"?items.length:Number(sample);
  if(!total)return emptyList("対象の作業はありません");
  const groups=new Map;
  function count(label,n){if(n>0)groups.set(label,(groups.get(label)||0)+n)}
  if(sample==="real")items.forEach(item=>count(status(item),1));
  else{count(kind==="Task"?"判断待ち":modern?"実行待ち":"待機中",1);count(kind==="Task"?"完了":modern?"実行終了":"調停終了",total-1)}
  const seg=[...groups];
  return `<div class="ws-spread"><small>${kindNames[kind]} 全${total}件　${sample==="real"?"条件内 "+items.filter(matches).length+"件":"参考分布"}</small>
  <div class="ws-band" aria-hidden="true">${seg.map(([t,n])=>`<i style="width:${100*n/total}%;background:${tone(t)}"></i>`).join("")}</div>
  <div class="ws-flex">${seg.map(([t,n])=>btnW("group:"+t,badge(t)+" "+n,"ws-legend")).join("")}</div></div>`;
 }
 function decision(){
  if(db.running)return text(business.id("T-185")+" を実行中。次の引き渡しは目標の実行制御から変更できます。");
  const saved=db.phase==="answered";
  if(db.phase==="applied")return '<div role="status">'+business.display("T-184")+' · '+esc(db.answer)+'を適用済み。'+(db.answer==="継続"?"同じ試行 #02 の再受付を確認。":"取消の要求済み。停止結果は未確認。")+'</div>';
  return `<div class="ws-alert"><b>${business.display("T-184")}　${saved?"回答保存済み · 未適用":"改善を続けるか判断が必要です"}</b>
   <p>初期描画が目標を${excess}秒超過。再検証 ${business.display("T-189")} と提供判断に影響します。</p>
   ${v.id==="T-184"?btnW("jump:4","試行 #02 を確認","ws-link"):link("T-184",business.attempt("T-184",2)+" を確認")}${get(v.id).kind==="Milestone"?link("OBJ-021","影響する目標へ"):""}</div>`;
 }
 const pair=(a,b)=>`<div class="ws-pair"><span>${a}</span><div>${b}</div></div>`;
 const text=(t)=>"<p>"+esc(t)+"</p>";
 function milestone(r){
  const main=r.id==="v1.8",impact=get("OBJ-021").parent===r.id;
  return [
   ["概要",text(r.goal)+(impact?decision():"")+pair("到達期限",esc(r.due||"未設定"))+pair("日程リスク",impact?"再検証に影響 · 要確認":"未評価")],
   ["対象範囲",pair("対象",esc(r.scope))+pair("対象外",esc(r.exclude))+pair("前提",impact?link("T-189","再検証")+" の完了":"なし")],
   [kindNames.Objective,distribution(r)+children(r.id).map(o=>pair(link(o.id,o.name),badge(status(o)))).join("")],
   ["提供計画",main?pair("関連する版",esc(r.release))+pair("公開予定",esc(r.publication))+pair("提供判断","未決定 · 公開実績なし"):"関連する提供計画なし"],
   ["根拠",btnW("ref:plan","計画原文を開く ↗","ws-link")+(main?btnW("ref:release","提供計画を確認 ↗","ws-link"):"")]
  ];
 }
 const coord={"未開始":["開始"],"進行中":["一時停止","終了"],"一時停止中":["再開","終了"],"調停終了":["開始"]};
 const availableActions=r=>modern&&r.kind==="Objective"?ui.controls(r):r.kind==="Objective"?(r.state==="調停終了"||!children(r.id).length?[]:(coord[r.state]||[]).filter(t=>!(!db.running&&r.id==="OBJ-021"&&t==="再開"&&db.phase!=="applied")&&!(t==="終了"&&children(r.id).some(c=>!["完了","未試行"].includes(c.state))))):r.state==="実行中"&&!r.cancel?["取消要求"]:r.state==="未試行"&&r.parent===null?["単発実行"]:[];
 function completed(r){
  const set=children(r.id);
  return (r.id==="OBJ-022"||modern&&r.id==="OBJ-019")&&set.length>0&&set.every(t=>t.state==="完了");
 }
 const canReview=r=>!!r&&r.state==="調停終了"&&!r.acceptance&&completed(r);
 function objectiveSections(r){
  const main=r.id==="OBJ-021",done=completed(r),set=children(r.id);
  const issues=main?["T-184","T-189","T-185"].map(get):set.filter(x=>x.state==="判断待ち");
  return [
   ["概要",(modern?"":pair("作業領域","Atlas / ui-perf"))+text(r.goal||r.name)+(main?decision():"")+pair("期限",esc(r.due||"未設定"))+(editable(r)?action("edit",renameOnly(r)?"名称を変更":"定義を編集","ws-link"):text(modern?"実行中や一時停止中は定義を変更できません。":"調停・試行中の定義は変更できません。"))],
   ["受入条件",pair(esc(r.criteria),main&&!db.running?link("T-184","実測 "+measure.retry+"秒")+"　未達":done?"全作業完了 · 別経路の確認不足":"未確認")+
    (main&&!db.running?pair("全変更行を表示",btnW("ref:proof","10,000行 · 確認済み","ws-link")):"")+
    (r.limit?pair("制約",esc(r.limit)):"")+pair("受入判断",esc(r.acceptance||"未受入"))+action("accept","受入判断","chip",modern?!canReview(r):!done||r.state!=="調停終了")],
   [kindNames.Task,distribution(r)+issues.map(x=>pair(link(x.id,business.id(x.id)+"　"+x.name),x.id==="T-189"?"先行作業待ち":badge(status(x)))).join("")+
    '<div class="ws-flex">'+btnW("all","全件を表示","ws-link")+btnW("graph","依存関係を確認 ↗","ws-link")+"</div>"],
   ["実行制御",(modern?ui.execution(r):pair("調停",badge(r.state))+text("一時停止は次のタスクの引き渡しだけを止めます。実行中の試行は取り消しません。"))+
    availableActions(r).map(t=>action("control:"+t,modern?modern.label(t):"調停を"+t,"chip",!set.length)).join("")+
    (!set.length?text("作業を追加してから開始します。"):"")]
  ];
 }
 function taskRequest(r){
  if(r.state!=="判断待ち")return "";
  if(r.id!=="T-184")return '<aside class="ws-alert ws-request"><b>判断内容を確認できません</b>'+
   '<p>判断の理由・影響・根拠が未取得です。この画面では回答できません。</p>'+
   btnW("jump:4","試行履歴を確認","ws-link")+'</aside>';
  const saved=db.phase==="answered";
  return '<aside class="ws-alert ws-request"><b>'+(saved?"回答「"+esc(db.answer)+"」を保存済み · 未適用":"初期描画の改善を継続しますか？")+'</b>'+
   '<p>初期描画は '+measure.retry+'秒。目標の '+measure.target+'秒を '+excess+'秒超過しています。</p>'+
   '<p>再検証 '+link("T-189")+' の開始と公開判断に影響します。</p>'+
   '<div>'+btnW("jump:4",business.display(business.attempt(r.id,2)),"ws-link")+btnW("ref:log1","計測ログ","ws-link")+btnW("diff:1","変更差分","ws-link")+'</div></aside>';
 }
 function taskSections(r){
  const main=r.id==="T-184"&&!db.running,running=r.state==="実行中";
  const numbers=business.history(r,db.running);
  const record=taskRecords[r.id];
  const logs=numbers.map(n=>record?.results[n-1]??r.state);
  const change=i=>{
   const commit=commits[record?.commits[i]];
   return commit?btnW("diff:"+i,"変更 "+commit[0]+" ↗","ws-link"):"";
  };
  const attempts=logs.map((t,i)=>`<details data-log="${i}" ${(v.opened??[logs.length-1]).includes(i)?"open":""}>
   <summary>試行 ${String(numbers[i]).padStart(2,"0")}　${t}</summary><div>試行の参照　${business.display(business.attempt(r.id,numbers[i]),true)}</div><p>${main?measure.times[i]+(i?" · 先頭200行を先行描画 · "+improvement+"秒改善、未達":" · 全件描画 · 目標を"+firstExcess+"秒超過"):"開始時刻・実行条件は未取得"}</p>
   ${change(i)}${main?btnW("ref:log"+i,"計測ログ","ws-link")+(i?btnW("ref:review","レビュー指摘 1件","ws-link")+text("継続判断："+(db.answer||"未回答")):""):""}</details>`).reverse().join("");
  return [
   ["概要",pair("担当 / 期限",esc(r.owner)+"　"+esc(r.due||"未設定"))+pair("先行作業",r.requires.map(id=>link(id)).join(" ")||"なし")+(r.related?pair("関連のみ",link(r.related)):"")+(main&&db.phase==="applied"?decision():text(r.goal||r.name))],
   ["定義",pair("作業指示",esc(r.goal||r.name))+pair("受入条件",esc(r.criteria||"未設定"))+pair("変更範囲",esc(r.limit||"未設定"))+(editable(r)?action("edit",renameOnly(r)?"名称を変更":"定義を編集","ws-link"):text(modern?"実行中や一時停止中は定義を変更できません。":"調停・試行中の定義は変更できません。"))],
   ["実行状況",pair("最新試行",resultID(r)+"　"+badge(r.state))+(main?pair("初期描画（95%点）","目標 "+measure.target+"秒以内　実測 "+measure.retry+"秒 · 未達"):"")+
    (r.cancel?text("取消要求済み。停止は未確認。"):"")+availableActions(r).map(t=>action("control:"+t,t)).join("")],
   ["成果物",main?pair("変更",btnW("diff:1","差分を開く ↗","ws-link"))+pair("検証結果",btnW("ref:review","未解決の指摘 · 1件","ws-link")):running?"実行中 · 未確定":record?.commits?.length?pair("変更",record.commits.map((_,i)=>change(i)).join(" ")):"証跡の詳細なし"],
   ["試行履歴",attempts||emptyList("試行履歴はありません")]
  ];
 }

 // 試作で再現できる操作だけを許す。実行中の定義と判断根拠を切り離さない。
 const mutableParent=r=>r?.kind==="Objective"&&["未開始","調停終了"].includes(r.state);
 const addable=r=>modern?!ui.block(r):mutableParent(r)&&!r.acceptance;
 const editable=r=>r.kind==="Objective"?mutableParent(r):
   (!r.parent||mutableParent(get(r.parent)))&&["完了","未試行"].includes(r.state);
 const renameOnly=r=>r&&(r.kind==="Objective"?r.state==="調停終了":r.state==="完了");
 const dirty=()=>edit?.draft&&Object.keys(edit.draft).some(k=>edit.draft[k]!==edit.initial?.[k]);
 function guard(next){
  if(!dirty())return next();
  draftGuard.ask("作業の編集を破棄しますか？",business.id(v.id)+" の編集中の入力だけを破棄します。保存済みの作業は残ります。",()=>{edit=null;next()});
 }
 function captureDraft(){
  const form=one("form.ws-edit");
  if(edit&&form)edit.draft=Object.fromEntries(new FormData(form));
 }
 function editForm(r){
  const k=edit.kind,record=edit.id?get(edit.id):null,o=edit.draft||record||{};
  const parents=k==="Objective"?kindItems("Milestone"):by("Objective").filter(addable).map(x=>[x.id,optionName(x)]);
  const field=(label,key,req=false)=>`<label>${label}<input name="${key}" value="${esc(o[key])}" maxlength="160" ${req?"required":""}></label>`;
  return `<form class="ws-edit"><div class="ws-flex"><h2>${edit.id?"定義を編集":kindNames[k]+"を作成"}</h2><span class="spacer"></span>${btnW("wide",paneSize(v.pane),"chip ws-pc")}</div>
   ${field("名称","name",true)}${renameOnly(record)?"<p>判断の根拠を保つため名称のみ変更できます。</p>":`${field(k==="Objective"?"目的と理由":"作業指示","goal",true)}
   ${field("受入条件","criteria",true)}${field(k==="Objective"?"制約":"変更範囲","limit")}
   ${field("担当","owner")}${field("期限（月/日、任意）","due")}
   <label>所属${k==="Objective"?kindNames.Milestone:kindNames.Objective}<select name="parent" ${edit.id&&k==="Task"?"disabled":""}>${options([["","未所属"],...(record&&k==="Task"?kindItems("Objective"):parents)],o.parent??edit.parent)}</select></label>`}
   <p>模擬登録のみ。実行や受入は開始しません。</p>
   <div class="ws-flex"><button class="ws-primary" ${locked()?"disabled":""}>保存</button>${btnW("discard","閉じる","chip")}</div></form>`;
 }
 function collectionPanel(group){
  const solo=group.members==="Task";
  const members=by(group.members).filter(r=>r.parent===null&&(matches(r)||!solo&&children(r.id).some(matches)));
  const sections=[[kindNames[group.members],members.map(r=>pair(link(r.id,business.id(r.id)+"　"+r.name),badge(status(r)))).join("")||emptyList("条件に一致する項目はありません")]];
  if(solo&&members.length)sections.push(["実行制御",members.map(t=>{
   const controls=availableActions(t).map(op=>action("control:"+op+":"+t.id,op)).join("");
   return pair(business.display(t.id),controls||badge(t.cancel?"取消要求済み":status(t)));
  }).join("")]);
  return `<header class="ws-fixed"><div class="ws-flex ws-namebar"><h2>${group.name}</h2>
   ${btnW("list","一覧へ","chip ws-mobile")}${btnW("wide",paneSize(v.pane),"chip ws-pc")}</div>
   <nav aria-label="詳細内">${sections.map(([title],i)=>btnW("jump:"+i,title,"ws-jump")).join("")}</nav></header>
   <div class="ws-reading" tabindex="0" aria-label="選択対象の詳細">${sections.map(([title,body],i)=>`<section data-part="${i}"><h3>${title}</h3>${body}</section>`).join("")}</div>`;
 }
 function panel(r){
  if(edit)return editForm(r);
  if(r.kind==="Group")return collectionPanel(r);
  const m=r.kind==="Milestone",o=r.kind==="Objective";
  const sections=m?milestone(r):o?objectiveSections(r):taskSections(r);
  const parents=[ms(r),objective(r)].filter(x=>x&&x!==r);
  const primary=m?btnW("timeline","日程で見る","ws-primary"):o?(r.id==="OBJ-021"&&!db.running&&db.phase!=="applied"?action("answer",db.phase==="answered"?"回答を確認・適用":"継続判断に回答","ws-primary"):!modern&&addable(r)?creationButton("task",locked()):btnW("jump:3","実行制御へ","chip")):
    r.id==="T-184"&&!db.running&&db.phase!=="applied"?action("answer",db.phase==="answered"?"回答を確認・適用":"継続判断に回答","ws-primary"):availableActions(r).length?action("control:"+availableActions(r)[0],availableActions(r)[0],"ws-primary"):action("edit",renameOnly(r)?"名称を変更":"編集","chip",!editable(r));
  return `<header class="ws-fixed"><div class="ws-flex">
   <span class="ws-parents">${parents.map(x=>btnW("pick:"+x.id,(x.kind==="Milestone"?esc(x.id)+" ":"")+business.display(x.id)+" "+icon("go",14),"ws-link",`title="${esc(optionName(x))}"`)).join("")|| (r.parent?"所属先を確認できません":m?kindNames.Milestone:"未所属")}${business.display(r.id,true)}</span>
   ${badge(status(r))}<span class="spacer"></span>
   <span class="ws-tools">${btnW("list","一覧へ","chip ws-mobile")}
   ${btnW("wide",paneSize(v.pane),"chip ws-pc")}
   </span></div>
   <div class="ws-flex ws-namebar"><h2>${esc(r.name)}</h2>${primary}</div>
   <nav aria-label="詳細内">${sections.map(([title],i)=>btnW("jump:"+i,title,"ws-jump")).join("")}</nav></header>
   <div class="ws-reading" tabindex="0" aria-label="選択対象の詳細">
   ${r.kind==="Task"?taskRequest(r):""}
   ${sections.map(([title,content],i)=>`<section data-part="${i}"><h3>${title}${modern&&o&&title===kindNames.Task?ui.addButton(r):""}</h3>${modern&&o&&title===kindNames.Task?ui.addReason(r):""}${content}</section>`).join("")}</div>`;
 }
 function listing(){
  const list=rows();
  if(modern&&v.view!=="Explorer")return ui.listing(list);
  if(!list.length)return emptyList("条件に一致する項目はありません",btnW("clear","条件を解除","chip"));
  return alternatives(list);
 }
 const glyphs=["M5 3h6v5H5zM5 8v11h7M5 12h7m0-2h8v4h-8zm0 7h8v4h-8z","M4 2v20M7 5h8v3H7zm4 7h9v3h-9zM7 19h6","M3 4h4v16H3zm7 0h4v10h-4zm7 0h4v13h-4z","M3 10h5v5H3zm13-7h5v5h-5zm0 13h5v5h-5zM8 12h4V5h4m-4 7v7h4"];
 glyphs.forEach((d,i)=>symbols[views[i]]=d);

 symbols.work=symbols.road;
 const savePosition=()=>{
  ui?.remember();
  if(grouped())graph.remember();
  if(edit&&one("form.ws-edit")?.clientHeight)edit.scroll=one("form.ws-edit").scrollTop;
  if(one(".ws-items")?.clientHeight){v.y=one(".ws-items").scrollTop;v.x=one(".ws-items").scrollLeft}
  if(one(".ws-reading")?.clientHeight){
   v.z=one(".ws-reading").scrollTop;
   v.opened=all("[data-log][open]").map(e=>+e.dataset.log);
  }
 };
 const keepFocus=(key)=>all("[data-w]").find(e=>e.dataset.w===key&&e.offsetHeight)?.focus({preventScroll:true});
 function highlight(){
  const box=one(".ws-reading");if(!box)return;
  let active=0;
  for(const part of all("[data-part]"))if(part.getBoundingClientRect().top<=box.getBoundingClientRect().top+20)active=+part.dataset.part;
  if(box.scrollTop>0&&box.scrollHeight-box.clientHeight-box.scrollTop<2)active=all("[data-part]").length-1;
  // 末尾では複数の見出しが同じスクロール位置を取り得る。手動移動まで押した見出しを優先。
  if(modern&&v.jump?.id===v.id&&Math.abs(v.jump.at-box.scrollTop)<1)active=v.jump.index;
  else if(modern&&box.clientHeight)delete v.jump;
  if(modern)all("[data-part]").forEach((el,i)=>el.classList.toggle("wv-target",i===active&&!!v.jump));
  all(".ws-jump").forEach((el,i)=>el.setAttribute("aria-current",i===active?"location":"false"));
 }
 function draw(){
  const r=get(v.id),root=one(".canvas");
  const groups=grouped();
  const monitor=one(".bar .monitor");
  if(monitor&&monitor.getAttribute("aria-expanded")!=="true")monitor.outerHTML=monitorButton();
  root.innerHTML=`<div class="ws-top"><strong>${names.work}</strong>
   <nav aria-label="表示の切替">${views.map(k=>btnW("view:"+k,icon(k)+viewNames[k],"ws-view",'aria-pressed="'+(k===v.view)+'"')).join("")}</nav>
   <span class="spacer"></span>
   ${modern&&is("read")?"":creationButton("work",locked())}
   ${btnW("reload",paneIcon("refresh","更新"),"chip")}
   ${paneControl(v.pane,label=>btnW("closeRight",label,"chip ws-pc"))}
   ${btnW("duplicate",paneIcon("detach","別タブで開く"),"chip ws-pc")}
   </div>
   <div class="ws-filters">${filters()}${modern?"":'<span class="spacer"></span><small>Atlas　/　ui-perf</small>'}</div>
   <div class="ws-notice" role="status">${modern&&is("unknown")?"状態不明 · 参照用　":is("read")?"閲覧のみ　":is("offline")?"接続断 · 前回取得値　":""}${stale?"更新あり。操作前に再照会してください。"+btnW("reload","最新の状態を取得","ws-link"):esc(message)}${!modern&&!matches(r)?"選択 "+r.id+" は絞り込み条件外です。"+btnW("clear","条件を解除","ws-link"):""}</div>
   <div class="ws-split" data-pane="${v.pane}" data-phone="${v.phone}" style="--split:${v.ratio}%">
    <section class="ws-left" aria-label="${viewNames[v.view]}"><div class="ws-flex wv-toolbar" role="group" aria-label="${viewNames[v.view]}の操作">
     ${ui?.header(groups)??""}${btnW("detail","詳細へ","chip ws-mobile")}</div>
     ${v.view==="Board"?"":'<div class="list-panel">'}
     ${groups?graph.toolbar():""}
     ${v.view==="Explorer"?'<div class="ws-line ws-label"><span>名称</span><span>状態</span><span>担当</span><span>期限</span><span>試行</span></div>':""}
     <div class="ws-items" data-display="${v.view}" tabindex="0" aria-label="仕事の一覧">${groups?"":listing()}</div>${groups?graph.legend:""}${v.view==="Board"?"":"</div>"}</section>
    <div class="ws-grip" tabindex="0" aria-label="一覧の幅" role="separator" aria-orientation="vertical" aria-valuemin="30" aria-valuemax="70" aria-valuenow="${v.ratio}"></div>
    <section class="ws-panel">${panel(r)}</section>
   </div>`;
  const notice=one(".ws-notice");
  if(modern&&!groups&&!edit)notice.insertAdjacentHTML("beforeend",ui.revealAction(r));
  const box=one(".ws-items");
  if(!modern||v.view!=="Timeline")box.scrollTo(v.x,v.y);
  ui?.mount(box);
  if(groups)graph.mount(box);else graph?.disconnect();
  const reading=one(".ws-reading");
  if(reading){reading.scrollTop=v.z;reading.onscroll=highlight;highlight()}
  bindSplit(v);
  if(edit&&!edit.initial)edit.initial=Object.fromEntries(new FormData(one("form.ws-edit")));
  if(edit){one("form.ws-edit").onsubmit=saveForm;one("form.ws-edit").scrollTop=edit.scroll||0}
  document.title=business.id(r.id)+" · "+r.name+" — "+s.repo+" / "+workspaceName()+" · "+names.work;
 }
 function bindSplit(state){
  const grip=one(".ws-grip"),split=one(".ws-split");
  function resize(n){
   state.ratio=Math.min(70,Math.max(30,Math.round(n)));
   split.style.setProperty("--split",state.ratio+"%");grip.setAttribute("aria-valuenow",state.ratio);
  }
  grip.onpointerdown=e=>grip.setPointerCapture(e.pointerId);
  grip.onpointermove=e=>{if(grip.hasPointerCapture(e.pointerId))resize(100*(e.clientX-split.getBoundingClientRect().left)/split.clientWidth)};
  grip.onkeydown=e=>{if(["ArrowRight","ArrowLeft"].includes(e.key)){e.preventDefault();resize(state.ratio+(e.key==="ArrowRight"?2:-2))}};
 }

 // 同じ試作から複製したタブに限って架空データを共有。ブラウザが拒否したら更新を止める。
 let unavailable=false,stale=false,shared="";
 const validID=x=>typeof x==="string"&&/^[\w.-]{1,40}$/.test(x);
 const stored=()=>{
  try{
   const saved=JSON.parse(localStorage.getItem(shared));
   if(!Array.isArray(saved?.rows)||!["open","answered","applied"].includes(saved.phase)||!["","継続","取消"].includes(saved.answer))return;
   const index=new Map(saved.rows.map(r=>[r.id,r.kind]));
   if((saved.dataset??"standard")!==sampleKey||index.size!==saved.rows.length||workSample().rows.some(r=>index.get(r.id)!==r.kind))return;
   if(saved?.rows.every(r=>validID(r.id)&&["name","owner","due","state"].every(k=>typeof r[k]==="string")&&(r.parent===null||index.get(r.parent)===order[order.indexOf(r.kind)-1]&&index.has(r.parent))&&(!r.parent||validID(r.parent))&&order.includes(r.kind)&&Array.isArray(r.requires)&&r.requires.every(validID)&&(!r.related||validID(r.related)))&&Number.isSafeInteger(saved.rev))return saved;
  }catch{}
 };
 const canRefresh=next=>next&&(window.workGraph?.collection(v.id)||next.rows.some(r=>r.id===v.id));
 function refresh(){
  if(!shared)return;
  const next=stored();
  if(!canRefresh(next)){stale=true;return}
  db=next;stale=false;edit=null;
 }
 function commit(run,note){
  if(shared&&stored()?.rev!==db.rev)stale=true;
  if(locked()){message="権限・接続・現在版を確認してください。操作は未適用です。";return false}
  const before=structuredClone(db);
  run();db.rev++;
  if(shared)try{localStorage.setItem(shared,JSON.stringify(db))}catch{db=before;stale=true;return false}
  message=note;return true;
 }
 window.addEventListener("storage",e=>{
  if(shared&&e.key===shared){
   stale=true;
   const n=one(".ws-notice");
   if(n)n.innerHTML="別タブで更新されました。編集中の内容は再照会で破棄されます。"+btnW("reload","最新の状態を取得","ws-link");
   if(modern)for(const el of all('[data-w="add"],[data-w="create:Task"],.ws-edit button:not([type=button])'))el.disabled=true;
  }
 });
 function duplicate(){
  const url=new URL(pageFile,location.href);
  savePosition();
  const key=(modern?"work-13:":"work-demo:")+crypto.randomUUID();
  try{
   localStorage.setItem(key,JSON.stringify(db));
   setTimeout(()=>localStorage.removeItem(key),60000);
  }catch{message="複製用の状態を保存できません。";return}
  url.search=new URLSearchParams({mode:"preview",theme,data:sampleKey,scenario:s.scenario,copy:"1"});
  url.hash=new URLSearchParams({shared:key,view:JSON.stringify(v)});
  window.open(url.href,"_blank","noopener,noreferrer");
 }
 function init(){
  s.page=window.dailySummary?.start&&!location.hash?"summary":"work";
  if(modern)ui.start(scene);
  if(["read","offline",...(modern?["unknown"]:[])].includes(query.get("scenario")))s.scenario=query.get("scenario");
  if(location.hash&&new URLSearchParams(location.hash.slice(1)).has("scope")){
    restoreTab();
    if(s.page==="road"||s.page==="work")s.page=route(s.page,s.page==="work"?{task:s.task}:{});
    return;
  }
  if(location.hash){
   const h=new URLSearchParams(location.hash.slice(1));
   try{
    const id=h.get("shared"),u=JSON.parse(h.get("view"));
    if(!(modern?/^work-13:[a-f0-9-]{36}$/:/^work-demo:[a-f0-9-]{36}$/).test(id)||!views.includes(u.view)||!validID(u.id)||!["left","right","both"].includes(u.pane)||!["list","detail"].includes(u.phone)||!Number.isFinite(u.ratio)||u.ratio<30||u.ratio>70||!Array.isArray(u.fold)||!u.filter||!(u.opened===null||Array.isArray(u.opened)))throw Error();
    if(!Object.keys(blank()).every(k=>typeof u.filter[k]==="string")||![u.x,u.y,u.z].every(Number.isFinite))throw Error();
    shared=id;v=u;refresh();if(stale)throw Error();
    if(query.get("copy")==="1")shared="";
    ui?.restore();
   }catch{
    v=initialView();stale=true;message="復元不能";
    if(modern){shared="";unavailable=true;ui.start("objective")}
   }
  }
 }
 const refs={plan:"計画抜粋 · v1.8 ｜ 大容量差分のレビュー開始までの待ち時間を短縮。対象外：共有画面。",release:"提供計画抜粋 · Atlas Web 1.8.0 ｜ 公開予定 12/24 ・ 提供判断は未決定。",...(beforeMeasurement?{}:{proof:"完全性の検証 ｜ 入力10,000行 / 描画10,000行。",log0:business.attempt("T-184",1)+" · 初回描画 "+measure.first+"秒 / 1万行",log1:business.attempt("T-184",2)+" · 初回描画 "+measure.retry+"秒 / 1万行。先頭200行を先行。",review:business.attempt("T-184",2)+" · 独立レビュー ｜ 初期描画に"+excess+"秒の超過。先読み対象を絞り再計測してください。"})};
 function showRef(key){
  if(!Object.hasOwn(refs,key))return;
  v.ref=key;
  inline("記録上の根拠",text(key==="plan"&&v.id!=="v1.8"?`計画抜粋 · ${business.id(v.id)} ｜ ${get(v.id).goal}`:refs[key])+btnW("duplicate","この根拠を別タブで開く","chip ws-pc"));
 }
 function inline(title,body){
  const pane=one(".ws-reading");
  if(!pane)return;
  pane.querySelector(".ws-inspect")?.remove();
  const box=document.createElement("aside");box.className="ws-inspect";box.tabIndex=-1;
  box.innerHTML='<div class="ws-flex"><strong>'+esc(title)+'</strong>'+btnW("dismissInline","閉じる","ws-link")+'</div>'+body;
  pane.prepend(box);pane.scrollTop=0;box.focus({preventScroll:true});
 }
 function pick(id){
  if(!get(id))return;
  delete v.jump;v.ref="";v.id=id;v.z=0;v.opened=null;edit=null;v.phone="detail";
  if(!modern&&v.pane==="left")v.pane="both";
  if(!modern)for(let p=get(id).parent;p;p=get(p)?.parent)v.fold=v.fold.filter(k=>k!==p);
 }
 function answer(){
  const saved=db.phase==="answered";
  inline(business.attempt("T-184",2),text("初期描画は"+measure.retry+"秒。改善を継続するか、この試行を取り消すかを判断します。")+
   (saved?text("保存済み："+db.answer+"。まだ適用されていません。")+action("apply","回答を適用","ws-primary"):
   text("回答を保存しても実行状態は変わりません。取消を適用すると継続せず、試行履歴と計測結果は残ります。")+action("save:継続","継続で保存","ws-primary")+action("save:取消","取消で保存")));
 }
 function saveForm(e){
  e.preventDefault();savePosition();
  const record=edit.id?get(edit.id):null;
  const fields=renameOnly(record)?["name"]:["name","goal","criteria","limit","owner","due","parent"];
  const data=Object.fromEntries([...new FormData(e.target)].filter(([k])=>fields.includes(k)));
  const reject=why=>{one(".ws-notice").textContent=why};
  if(!fields.slice(0,3).every(k=>data[k]?.trim()))return reject("必須項目を入力してください");
  if(edit.id&&(!record||!editable(record)||edit.id!==v.id))return reject("定義を変更できない状態です");
  if(record?.kind==="Task")delete data.parent;
  if(data.parent&&(edit.kind==="Task"?!addable(get(data.parent)):get(data.parent)?.kind!=="Milestone"))return reject("所属先の状態を再確認してください");
  let number=300+db.rev;
  const prefix=edit.kind==="Task"?"T-":"OBJ-";
  while(!edit.id&&get(prefix+number))number++;
  const id=edit.id||prefix+number;
  if("parent" in data)data.parent=data.parent||null;
  if(commit(()=>{
   if(edit.id)Object.assign(get(id),data);
   else db.rows.push({id,kind:edit.kind,state:edit.kind==="Task"?"未試行":"未開始",requires:[],...data});
  },"模擬保存済み · 実行は開始していません"))pick(id);
  draw();
 }
 function handle(key){
  const [op,arg,target]=key.split(":");
  const member=op==="control"&&target&&v.id==="solo"&&window.workGraph;
  const r=get(member?target:v.id);
  if(member&&(!r||r.kind!=="Task"||r.parent!==null||!matches(r)))return;
  if(op==="reload"&&(is("unknown")||is("offline")||shared&&!canRefresh(stored()))){
   const area=one(".ws-notice");
   area.textContent="最新の状態を取得できません。接続と対象を確認してください。";
   area.insertAdjacentHTML("beforeend",btnW("reload","最新の状態を取得","ws-link"));return;
  }
  if(["pick","reload","create","discard","add","edit"].includes(op)&&dirty())return guard(()=>handle(key));
  savePosition();
  if(one("dialog").open&&op!=="duplicate")one("dialog").close();
  message="";
  switch(op){
   case "view":if(modern){ui.switchView(arg);break}v.view=arg;v.y=v.x=0;v.phone="list";break;
   case "fold":v.fold=isOpen(arg)?[...v.fold,arg]:v.fold.filter(k=>k!==arg);break;
   case "expand":v.fold=[];break;
   case "collapse":v.fold=[...new Set(db.rows.map(r=>r.parent).filter(Boolean)),"unassigned-Objective","unassigned-Task"];break;
   case "wide":v.pane=v.pane==="right"?"both":"right";break;
   case "closeRight":v.pane=v.pane==="left"?"both":"left";break;
   case "list":v.phone="list";break;
   case "detail":v.phone="detail";break;
   case "pick":
    if(grouped()&&!edit&&!fail&&!one(".ws-notice").textContent){
     pick(arg);
     graph.select();
     one(".ws-split").dataset.phone=v.phone;
     one(".ws-panel").innerHTML=panel(get(arg));
     one(".ws-reading").onscroll=highlight;
     highlight();
     document.title=arg+" · "+get(arg).name+" — "+s.repo+" / "+workspaceName()+" · "+names.work;
     return;
    }
    pick(arg);break;
   case "clear":v.filter=blank();v.fold=[];v.x=v.y=0;break;
   case "graph":case "timeline":case "all":case "group":
    if(op==="group"&&sample!=="real"){
     const n=arg==="判断待ち"||arg==="待機中"||arg==="実行待ち"?1:Number(sample)-1;
     return modal("状態分布 · "+esc(arg)+" "+n+"件",Array.from({length:n},(_,i)=>text("標本 "+(i+1)+" ｜ "+arg)).join(""));
    }
    v.filter=blank();
    if(op==="group"){v.filter.scope=r.id;v.filter.status=arg}
    else if(op==="all")v.filter.obj=r.id;
    if(modern){ui.switchView(op==="graph"?"Graph":op==="timeline"?"Timeline":"Explorer");break}
    v.view=op==="graph"?"Graph":op==="timeline"?"Timeline":"Explorer";
    v.fold=[];v.pane="both";v.phone="list";v.x=v.y=0;break;
   case "jump":{
    const part=one('[data-part="'+arg+'"]'),b=one(".ws-reading");
    if(arg==="0")b.scrollTop=0;
    else b.scrollTop+=part.getBoundingClientRect().top-b.getBoundingClientRect().top;
    if(modern)v.jump={id:v.id,index:Number(arg),at:b.scrollTop};
    highlight();return;
   }
   case "duplicate":duplicate();if(!message)return;break;
   case "dismissInline":v.ref="";one(".ws-inspect")?.remove();one(".ws-reading")?.focus({preventScroll:true});return;
   case "ref":return showRef(arg);
   case "diff":{
    const task=tasks.findIndex(t=>t.id===v.id);
    if(task<0||attemptCommit(task,+arg)===undefined)return;
    s.task=task;return act("diff:"+arg);
   }
   case "answer":v.ref="";if(get(v.id).kind!=="Milestone"&&!db.running&&db.phase!=="applied")return answer();break;
   case "save":
    if(db.phase==="open")commit(()=>{db.answer=arg;db.phase="answered"},business.attempt("T-184",2)+" 回答保存済み。まだ実行状態は変わりません。");
    break;
   case "apply":case "fail":
    if(op==="fail"){message="適用失敗 · 回答は保存済み。"+business.attempt("T-184",2)+" の進行なし。再照会後に適用してください。";fail=true;break}
    if(fail){message="対象を再照会してください";break}
    if(!db.running&&db.phase==="answered"&&get("T-184").state==="判断待ち")commit(()=>{
     db.phase="applied";get("T-184").state=db.answer==="継続"?"受付済み":"取消要求済み";
    } ,business.attempt("T-184",2)+" に適用しました。結果は再照会できます。");
    break;
   case "accept":if(modern&&!canReview(r))break;return inline("受入判断 · "+business.id(r.id),text("証拠不足のため受入不可。全タスク完了だけでは達成になりません。")+action("wait","保留する"));
   case "wait":if(modern?canReview(r):r.state==="調停終了")commit(()=>r.acceptance="保留","受入保留。到達・提供判断は未変更。");break;
   case "control":
    if(!availableActions(r).includes(arg))break;
    commit(()=>{
     if(arg==="取消要求")r.cancel=true;
     else r.state=({"単発実行":"受付済み","一時停止":"一時停止中","終了":"調停終了","再開":"進行中","開始":"進行中"})[arg];
    },arg==="一時停止"?modern?"次のタスクの引き渡しを止めます。実行中のタスクは続きます":"次の引き渡しを停止。実行中の試行は継続します。":(modern?modern.label(arg):arg)+" · 模擬受付");break;
   case "reload":refresh();edit=null;fail=false;message="最新の状態を取得しました";break;
   case "new":return modal("新規作成",action("create:Objective",kindNames.Objective)+action("create:Task",kindNames.Task));
   case "add":case "create":case "edit":
    if(op==="add"&&!addable(r)||op==="edit"&&!editable(r)||locked())break;
    edit=op==="edit"?{kind:r.kind,id:r.id}:{kind:arg||"Task",parent:op==="add"||modern&&arg==="Task"&&addable(r)?r.id:""};
    v.phone="detail";if(v.pane==="left")v.pane="both";break;
   case "discard":edit=null;break;
   default:ui?.operate(op,arg);
  }
  draw();
  if(fail)one(".ws-notice").insertAdjacentHTML("beforeend",btnW("reload","最新の状態を取得","ws-link"));
  keepFocus(key);
 }

 app.addEventListener("click",e=>{
  if(edit&&e.target.closest('[data-act="settings"],[data-act="reset"],[data-act^="nav:"],[data-act="back"],[data-act="users"],[data-act^="run:"],[data-r^="manage:"],[data-r^="use:"],[data-ac="logout"]')){
   if(dirty()){e.stopImmediatePropagation();const el=e.target.closest("button");return guard(()=>el.click())}
   edit=null;
  }
  const el=e.target.closest("[data-w]");
  if(el){
   e.stopImmediatePropagation();
   if(modern&&el.dataset.w==="pick:"+v.id&&el.closest(".ws-items")){
    // 同じ対象は読み直さず、狭幅では保存した詳細へ戻る。
    if(mobile.matches)handle("detail");
    return;
   }
   handle(el.dataset.w);
  }
 },true);
 function filter(e){
  if(e.target.closest(".ws-edit")){captureDraft();e.stopImmediatePropagation();return}
  const key=e.target.dataset.filter;
  if(!key||e.type!==(key==="q"?"input":"change")||e.isComposing)return;
  e.stopImmediatePropagation();savePosition();v.filter[key]=e.target.value;if(key!=="status")v.filter.scope="";if(!modern)v.fold=[];v.x=v.y=0;v.phone="list";
  const at=e.target.selectionStart;
  draw();const control=one('[data-filter="'+key+'"]');control.focus({preventScroll:true});
  if(key==="q")control.setSelectionRange(at,at);
 }
 for(const event of ["change","input"])app.addEventListener(event,filter,true);
 app.addEventListener("compositionend",e=>{if(e.target.dataset.filter==="q")e.target.dispatchEvent(new Event("input",{bubbles:true}))});
 function show(){
   if(unavailable){
    app.innerHTML='<section class="detail" style="grid-area:1/1/-1/-1"><h2>別タブの状態を復元できません</h2><p>元のタブで対象を確認してください。操作は適用していません。</p><a href="'+(window.workGraph?pageFile:"work-views.html")+'?mode=preview&amp;data='+sampleKey+'">新しい試作を開く</a></section>';
    return;
   }
   if(s.page!=="work"||outsideTrial()||is("lost"))return;
   draw();
   if(v.ref)showRef(v.ref);
 }
 function route(page,opts){
  if(s.page==="work")savePosition();
  if(page==="road")pick("v1.8");
  if(page==="work"&&opts.task!==undefined)pick(tasks[opts.task].id);
  if(modern&&opts.dailyTarget){
   const {id,filter}=opts.dailyTarget;
   pick(id);v.filter=blank();if(filter||v.pane==="left")v.pane="both";
   ui.switchView(filter?"Board":"Explorer");v.fold=[];v.x=v.y=0;
   if(filter){
    v.local.Board.type="Task";v.filter.ms=id;
    if(filter!=="all")v.filter.status=filter;
    v.phone="list";v.local.Board.expanded=[...new Set(db.rows.filter(x=>x.kind==="Task").map(status))];
   }else v.phone="detail";
  }
  return page==="road"?"work":page;
 }
 const ui=modern?.create({get view(){return v},get data(){return db},get stale(){return stale},get,by,children,ms,objective,esc,btnW,badge,pressed,rows,matches,blank,one,all,mutableParent});
 const grouped=()=>graph&&v.view==="Graph";
 const graph=window.workGraph?.create({get editing(){return !!edit},get view(){return v},get data(){return db},get,esc,one,rows,ms,blank,handle,draw,savePosition});
 if(modern)matchMedia("(max-width:600px)").addEventListener("change",()=>{if(s.page==="work"&&one(".ws-split")){savePosition();captureDraft();draw()}});
 return {guard,hasDraft:dirty,trialSample:()=>sample,setTrialSample:value=>{sample=value},trialFailure:()=>handle("fail"),capture(){savePosition();return {view:structuredClone(v)}},
  resume(saved){
   edit=null;
   if(!saved||!get(saved.view.id))return;
   v=structuredClone(saved.view);
  },canReview,bindSplit,data:()=>db,stale:()=>stale,refresh,remember:savePosition,active:()=>db.running,waiting:()=>!db.running&&db.phase!=="applied",init,route,show,reset(){db=workSample();window.dailySummary?.reset();v=initialView();shared="";stale=fail=false;edit=null;sample="real";message="";ui?.start("explorer")}};
})();
