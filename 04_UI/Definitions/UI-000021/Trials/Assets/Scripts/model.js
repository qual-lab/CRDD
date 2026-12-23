// 外部に接続しない試行用の共通条件。集計値はデータ例であり算出規則ではない。
const app=document.querySelector(".product"), plan=app.dataset.plan;
const $=q=>document.querySelector(q);
const actionItemsLabel="宿題";
const names=plan==="D"
 ? {summary:"サマリー",work:"計画と作業",topics:"トピック",meet:"会議",files:"ファイル",git:"ソース管理"}
 : {summary:"Summary",road:"Roadmap",work:"Work",topics:"Topics",meet:"Meetings",changes:"Changes",files:"Files",git:"Source Control"};
const scenarios={standard:"標準",quiet:"判断待ちなし",offline:"接続断",noPlan:"計画基準なし",read:"閲覧のみ",lost:"対象消失",long:"長い差分"};
// 同じデータセットは全案・全画面で同一の観測。工数進捗は件数から逆算しない。
const beforeMeasurement=sampleKey==="running";
function inbox(busy){
 const actions=[
  ["12/22","設計会議","検証用の差分データを共有する","Mio",50],
  ["12/23","リリース定例","公開手順をレビューする","Ren",51],
  ["12/24","品質会議","計測結果をチームに報告する","Yuki",52]
 ];
 const decisions=[
  ["受入確認","OBJ-019",sampleRow("OBJ-019").name+"の受入を判断する","全Task完了 · 証拠を確認","accept"],
  [topic.deadline,topic.id,topic.title,topic.reason,"topic"]
 ];
 if(!beforeMeasurement)decisions.unshift(["今日中","T-184","初期描画の改善を続けるか","再検証の開始に影響","decision"]);
 if(busy){
  actions.push(
  ["12/24","開発定例","リリースノートの文面を確認する","Kai",53],
  ["12/25","設計会議","次期版の対象範囲を整理する","Mio",54],
  ["12/25","Topics","端末別の再現手順を回答する","Ren",55],
  ["12/25","品質会議","描画時間の推移を共有する","Kai",56],
  ["12/26","設計会議","検索例を収集する","Mio",57],
  ["12/26","Topics","権限の境界を確認する","Ren",58],
  ["12/26","開発定例","計測条件を追記する","Kai",59],
  ["12/27","設計会議","改善点を取りまとめる","Mio",60],
  ["12/28","品質会議","次回確認日を連絡する","Kai",61]);
  decisions.push(
   ["範囲確認","T-192","検証対象に大容量ファイルを加えるか","既存の委任範囲を超える変更"],
   ["優先確認","OBJ-024","導入手順の整備を前倒しするか","次期計画に影響"],
   ["承認依頼","設計会議","検証対象を広げるか","端末の追加が必要"],
   ["範囲確認","Topics","閲覧範囲を拡張するか","権限の再確認が必要"],
   ["判断依頼","品質会議","追加計測を委任するか","実施担当が未決"]);
 }
 return {decisions,actions};
}
const sample={
 day:comparisonTime.day,planAt:"12/22 18:00",briefing:"12/22 17:50",previous:"12/21 14:00",
 extraTopics:sampleKey==="load"?120:sampleKey==="busy"?20:0,
 topic:{id:comparisonTime.release,title:"描画の改善を待って公開するか",deadline:comparisonTime.due(comparisonTime.cutoff)+" "+comparisonTime.limit,reason:"目標未達のまま公開するか、再検証の時間を確保するか。"},
 series:beforeMeasurement?{plan:[],actual:[]}: {plan:[10,22,35,45,52,68,80,90,100],actual:[7,14,26,37,45,62,68]},
 timing:beforeMeasurement?{target:"1.0",times:[]}: {first:"2.4",retry:"1.7",target:"1.0",times:["12/21 14:40","12/21 15:12"]},
 rows:workSample().rows,
 states:["完了","実行中","判断待ち","実行阻害","未試行"]
};
const {timing:measure,topic,series}=sample;
const improvement=beforeMeasurement?null:(measure.first-measure.retry).toFixed(1);
const excess=beforeMeasurement?null:(measure.retry-measure.target).toFixed(1);
const firstExcess=beforeMeasurement?null:(measure.first-measure.target).toFixed(1);
const sampleRow=id=>sample.rows.find(r=>r.id===id);
if(beforeMeasurement)topic.reason="初期描画は未計測。検証を待って公開するか。";
const {decisions:myDecisions,actions:myActions}=inbox(sampleKey==="busy");
sample.actions=myActions.map(item=>item.slice(0,4));
// 設計・表示方式・認証・公開判断の4件と、本人宛ての各依頼、追加の他担当分。
sample.topicCount=4+sample.actions.length+sample.extraTopics;
function showDecision(i){
 const [due,id,title,note]=myDecisions[i];
 modal(id+" · 判断依頼（試作）","<h3>"+title+"</h3><p>"+due+" · "+note+"</p>");
}
const objectiveStatus=i=>goals[i]?.state==="待機中"?"実行待ち":goals[i]?.state;
const initialWork=sampleKey==="waiting"?"OBJ-023":beforeMeasurement?"T-185":"T-184";
const observed=series.actual.length-1,actual=series.actual[observed]??null,planned=series.plan[observed]??null;
const observedAt=sample.day+" "+comparisonTime.clock.time;
const progressGap=beforeMeasurement?"未算出":String(actual-planned).replace("-","−")+" pt";
if(!beforeMeasurement)app.style.setProperty("--observed-progress",actual+"%");
if(!beforeMeasurement)app.style.setProperty("--planned-progress",planned+"%");
function currentPlan(rows){
 const milestone=rows.find(r=>r.id==="v1.8");
 const goals=rows.filter(r=>r.parent===milestone.id);
 const work=rows.filter(r=>goals.some(o=>o.id===r.parent));
 return {milestone,goals,work};
}
const currentScope=currentPlan(sample.rows);
const lateLabel=(Number(sample.day.split("/")[1])-Number(sampleRow("T-184").due.split("/")[1]))+"日遅延";
function showActionItem(i){
 const [due,origin,name,owner]=sample.actions[i];
 modal(origin+" · 対応事項（試作）","<h3>"+name+"</h3><p>"+comparisonTime.due(due)+" · 依頼元 "+owner+"</p>");
}
// 旧試作のリンク先は従来の順序で維持。所属と関連は別々に扱う。
function ordered(kind,first){
 const rest=sample.rows.filter(r=>r.kind===kind&&!first.includes(r.id));
 return [...first.map(sampleRow),...rest];
}
const goals=ordered("Objective",["OBJ-021","OBJ-022"]);
const standalone=goals.length;
const objectives=[...goals.map(r=>r.name),"目標未所属のタスク"];
const objectiveRoad=goals.map(r=>r.parent);
const objectiveIds=[...goals.map(r=>r.id),"standalone"];
const roadFilters={all:"すべて",...Object.fromEntries(objectiveRoad.filter(Boolean).map(v=>[v,v])),none:"未所属"};
const matchesRoad=(obj,key)=>key==="all"||(obj<standalone&&(objectiveRoad[obj]??"none")===key);
const taskRecords={
 "T-192":{desc:"同一レビューの通知をまとめる。",results:["初回検証 · 要再確認","完了"],commits:[beforeMeasurement?0:2]}
};
if(!beforeMeasurement){
 taskRecords["T-184"]={desc:"初回描画を1秒以内にする。対象は1万行、測定値は95パーセンタイル。",results:["検証失敗 · "+measure.first+"秒","再試行 · "+measure.retry+"秒"],commits:[1,0]};
 taskRecords["T-185"]={desc:"計測点を統一し、再検証できるようにする。",results:["完了 · 計測ログを共通化"],commits:[3]};
}
const tasks=ordered("Task",["T-184","T-185","T-192","T-203"]).map(r=>({
 ...r,title:r.name,owners:r.parent?[objectiveIds.indexOf(r.parent)]:[],
 desc:r.goal||r.criteria||r.name,results:r.state==="未試行"?[]:[r.state],...taskRecords[r.id]
}));
const belongsTo=(task,index)=>index===standalone?!task.owners.length:task.owners.includes(index);
const attemptCommit=(task,attempt)=>tasks[task].commits?.[attempt];
const historyRecords=[
 ["e71bc28","差分の先頭200行を先に描画",measure.times[1],"Mio","T-184 · #02"],
 ["8fd230c","描画前にすべての行を展開",measure.times[0],"Mio","T-184 · #01"],
 ["bea9403","通知の文言を統一","12/18 10:05","Ren","T-192 · #01"],
 ["c18ae70","描画計測を追加","12/17","Kai","T-185"]
];
const commits=beforeMeasurement?[historyRecords[2]]:historyRecords;
const paths=["src/diff/render.ts","src/preview/render.ts","tests/initial.spec.ts"];
const changeRecords=[
 [["const rows = buildRows(diff);","const rows = buildRows(diff.slice(0, 200));\nqueueRemaining(diff, 200);"],["preview(all);","preview(visible);"],["expect(count).toBe(total);","expect(count).toBe(200);"]],
 [["const rows = cached;","const rows = buildRows(diff);"],["preview();","preview(all);"]],
 [["const label = '完了';","const label = '確認済み';"]],
 [["// start","mark('first-paint');"]]
];
const changes=beforeMeasurement?[changeRecords[2]]:changeRecords;
const sourceOwner=i=>beforeMeasurement?"task2":["attempt1","attempt0","task2","task1"][i];
// 架空の1ファイル。HEAD、部分ステージしたIndex、作業中の内容を区別する。
const headLimit=200, workingLimit=80;
const hasDelta=staged=>s.indexLimit!==(staged?headLimit:workingLimit);
const canStage=()=>!is("read")&&!is("offline")&&!is("lost")&&!outsideTrial();
function workingDiff(){
 const values=s.staged?[headLimit,s.indexLimit]:[s.indexLimit,workingLimit];
 return values.map(n=>"const limit = "+n+";");
}
const initial=()=>({page:"summary",pinned:false,exposed:false,note:0,repo:managementSample?"":"Atlas",space:managementSample?"":"ui-perf",scenario:"standard",obj:0,task:0,attempt:1,
  roadFilter:"all",release:1,commit:0,file:0,compact:false,split:false,wrap:false,revision:1,indexLimit:120,stale:false,tree:false,staged:true});
let s=initial(),historySteps=[],theme=app.dataset.theme;
const is=v=>s.scenario===v;
const title=()=>s.repo==="Atlas"?"Atlas Review":"Orbit Notes";
const backLink=()=>plan!=="D"&&historySteps.length?btn("back",icon("back")+historySteps.at(-1).label,"link"):"";
const tag=(x,t="")=>'<span class="tag '+t+'">'+x+'</span>';
const btn=(key,html,cls="",attr="")=>'<button type="button" data-act="'+key+'" class="'+cls+'" '+attr+'>'+html+'</button>';
const choose=(key,list,val,label)=>'<label class="select"><span class="sr">'+label+'</span><select data-choice="'+key+'">'+Object.entries(list).map(([k,v])=>'<option value="'+k+'" '+(k===val?'selected':'')+'>'+v+'</option>').join("")+'</select>'+icon("down",13)+'</label>';
const head=(name,extra="")=>'<div class="heading"><h2>'+name+'</h2>'+extra+'</div>';
const jump=(key,text)=>btn(key,text+icon("go",15),"link");
const when=(value)=>is("noPlan")?"未設定":value;
// 文言・操作は呼び出し元の固定マークアップに限定する。
function emptyList(message,action=""){
 return '<div class="rx-empty"><span>'+message+'</span>'+action+'</div>';
}
function repositoryStart(){
 const desk=window.reviewDesk;
 const allowed=!desk||window.accessDesk?.canManageRepo();
 const empty=desk?desk.registeredCount()===0:sampleKey==="no-repos";
 const heading=!allowed?"リポジトリの利用状況を確認できません":empty?"リポジトリが登録されていません":"利用できるリポジトリがありません";
 const hint=!allowed?"接続状態と管理権限を確認してください。":empty?"最初のリポジトリを登録すると、利用対象として管理できます。":"管理者として登録情報を管理できます。内容を読むには、Gitホスト側で閲覧権限が必要です。";
 const action=!desk?"<small>この案では管理操作は未試作です。</small>":allowed?'<button type="button" data-r="manage:repos" class="primary">リポジトリ管理を開く</button>':"";
 return '<section class="repo-start"><div>'+icon("repo",30)+'<h2>'+heading+'</h2><p>'+hint+'</p>'+action+'</div></section>';
}
function managementPreview(){
 document.title="リポジトリ · CRDD Workbench";
 app.innerHTML='<div class="repo-preview"><header>CRDD Workbench　·　管理者 '+choose("theme",window.designThemes,theme,"テーマ")+'</header>'+repositoryStart()+'</div>';
}
const taskStatus=t=>is("quiet")&&t.state==="判断待ち"?"再検証中":t.state;
