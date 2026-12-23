
// 仕事の内容は両案で共通。左右の置き方と読み進め方は play.js が決める。
const desk=plan==="B";
const labels={catalog:"全対象",atlas:"Atlas",home:"概要",road:"計画",work:"全作業",decision:"公開判断",tree:"手元の変更",history:"変更履歴",settings:"設定",actions:"対応事項",...Object.fromEntries(tasks.map((t,i)=>["task"+i,t.id])),
 attempt0:"試行 #01",attempt1:"試行 #02",...Object.fromEntries(commits.map(([id],i)=>["diff"+i,id]))};
const directory={home:"Atlas Review",road:"v1.8　リリース計画",work:"すべての作業・目標未所属",decision:topic.id+"　公開判断　"+topic.title,actions:"対応事項",tree:"Working Tree",history:"Commit History",settings:"設定・作業領域",
 ...(app.hasAttribute("data-edition")?Object.fromEntries(objectiveRoad.map((_,i)=>["obj"+i,objectiveIds[i]+"　"+objectives[i]])):{}),
 ...Object.fromEntries(tasks.map((t,i)=>["task"+i,t.id+"　"+t.title])),
 ...Object.fromEntries(commits.map(([id,n],i)=>["diff"+i,id+"　"+n]))};
const block=(id,label,cls="jump")=>btn("open:"+id,label,cls);
const link=(id,label=labels[id])=>block(id,label+icon("go",15));
const chip8=(x,c="")=>`<span class="badge ${c}">${x}</span>`;
const chooseBtn=(key,label,on)=>btn(key,label,"chip",`aria-pressed="${on}"`);
const group=(...items)=>`<div class="tools">${items.join("")}</div>`;
const line=(k,n,end="")=>`<div class="line">${icon(k)}${n}<span class="push">${end}</span></div>`;
const statusColor=t=>t.state==="判断待ち"?"warn":t.state==="完了"?"good":"";
function taskRows(filter=-1){
 return tasks.map((t,i)=>filter===-1||belongsTo(t,filter)?
 block("task"+i,`<small>${t.id}</small><b>${t.title}</b>${chip8(taskStatus(t),statusColor(t))}<time>${when(t.due)}</time>`,"record"):"").join("");
}
function progress8(){
 if(beforeMeasurement)return "<p>進捗未算出 · 更新後の工数未照合</p>";
 return `<div class="ratio"><b>${actual}<span>%</span></b>${is("noPlan")?"計画なし　差は評価不能":"計画 "+planned+"%　 /　差 "+progressGap}</div>
 <div class="meter ${is("noPlan")?"unplanned":""}"></div><small>集計 ${sample.planAt} · 加重（仮）<br>公開目標 ${when("12/24")}<br>完了予測　評価不能</small>`;
}
function timing(){
 if(beforeMeasurement)return "<p>未計測 · 計測ログの共通化を実行中です。</p>";
 return `<div class="attempts">${["初回　#01","再試行　#02","目標"].map((label,i)=>{
 const value=`<small>${label}</small><strong>${[measure.first,measure.retry,measure.target][i]} 秒</strong><s></s>`;
 return `<div>${block(i===2?"road":"attempt"+i,value,"metric")}</div>`;
 }).join("")}</div>`;
}
function otherDecisions(){
 if(is("quiet"))return "";
 return myDecisions.map(([due,id,title,,kind],i)=>{
   if(kind==="topic")return "";
   const body=desk?line("work",title,due):title;
   if(kind==="decision")return block("task0",body,"wide");
   if(kind==="accept")return desk?btn("openGoal",body,"wide"):block("obj"+objectiveIds.indexOf(id),body,"wide");
   return btn("decisionItem:"+i,body,"wide");
 }).join("");
}
function aiText(){
 if(beforeMeasurement)return "<p>計測ログの共通化を実行中です。初期描画は未計測です。</p>"+link("task1","T-185　実行状況");
 return `<small>${icon("spark")} AIの解釈　${sample.briefing}　${s.stale?"・更新あり（古い情報）":""}</small>
 ${desk?"":"<h2>あと"+excess+"秒を縮められるか。</h2>"}
 <p>1万行の初期描画は${measure.first}秒から${measure.retry}秒へ。目標は1秒です。${is("quiet")?"現在は追加検証中です。":"先読みの範囲を絞り、再計測を。"}</p>
 ${link("attempt1","根拠　T-184 #02")}`;
}
function actions8(){
 return sample.actions.map(([due,origin,title,owner],i)=>btn("actionItem:"+i,line("work",title,comparisonTime.due(due)+" · "+origin+" · 依頼元 "+owner),"wide")).join("");
}

function content(v){
 const id=v.id, i=Number(id.match(/\d+$/)?.[0]);
 const intro=`<h1>Atlas Review</h1><p>大規模な変更でも、差分を1秒以内に開いてレビューを始める。</p>`;
 const timingStatus=chip8(is("noPlan")?"評価不能":lateLabel,"warn");
 const decision=is("quiet")?emptyList("新しい判断はありません"):`<small>${topic.id}　 /　判断待ち　·　${topic.deadline}</small>
 <h2>${topic.title}</h2><p>${topic.reason}</p>`;
 if(is("lost")&&/^(task0|attempt|diff[01]|decision|home)/.test(id))return `<h2>対象 T-184 は削除されました</h2><p>別の作業は選択していません。</p>${link("work")}`;
 switch(id){
 case "catalog":return `<h1>全対象の索引</h1>${btn("search",icon("repo")+" 名前や ID で探す","chip")}<h3>Atlas　 /　ui-perf</h3>${Object.entries(directory).map(([key,n])=>block(key,line("right",n),"wide")).join("")}`;
 case "atlas":return `<small>リポジトリ　 /　Atlas</small><h1>ui-perf</h1><p>Isolation　 ·　 閲覧中の作業領域</p>${block("home",line("summary","Atlas Review","v1.8"),"wide")}${block("work",line("work","目標と単発作業",icon("go")),"wide")}${block("tree",line("git","手元の変更",icon("go")),"wide")}${btn("monitor",icon("signal")+" 実行モニター","jump")}`;
 case "home":return desk?`<small>PROJECT　 /　v1.8</small>${intro}${progress8()}
 <h3>進行中の計画</h3>${block("road",line("road","初期描画の性能検証",timingStatus),"wide")}
 ${block("decision",line("flag","公開判断",is("quiet")?"判断待ちなし":topic.deadline),"wide")}
 ${otherDecisions()}
 <h3>関連する作業</h3>${taskRows(0)}`:
 `${intro}<div class="essay">${aiText()}</div><div class="path">${decision}${link("decision","判断の材料を読む")}</div>`;
 case "decision":return `${decision}${group(link("road","公開計画"),link("task0","T-184"))}<h3>初期描画時間　 /　1万行</h3>${timing()}<div class="ai">${aiText()}</div><h3>対応事項</h3>${actions8()}`;
 case "actions":return `<h1>対応事項</h1>${actions8()}`;
 case "road":return `<small>ROADMAP　 /　v1.8</small><h1>${objectives[0]}</h1>
 <p>1万行の変更でも、差分を開いてから1秒以内にレビューを開始できること。</p>
 ${progress8()}<h3>節目</h3>${block("task0",line("flag",when("12/19")+"　初期描画の性能検証",timingStatus),"wide")}
 ${block("decision",line("flag",when(comparisonTime.cutoff)+"　公開判断",icon("go")),"wide")}
 ${app.hasAttribute("data-edition")?group(link("obj0",objectiveIds[0]+"　"+objectives[0])):""}
 <h3>検証の根拠</h3>${link("task0","T-184　差分の初期描画を短縮")}${timing()}
 <h3>前後のリリース</h3>${line("check","v1.7　レビュー履歴の整理","提供済み")}${line("road","v1.9　チーム間での共有","日程未定")}`;
 case "work":return `<small>WORK　 /　目標と単発作業</small><h1>${v.filter===-1?"すべての作業":objectives[v.filter]}</h1>${v.filter>=0&&v.filter<standalone?chip8(objectiveStatus(v.filter)):""}
 <p>対象 ${tasks.filter(t=>v.filter===-1||belongsTo(t,v.filter)).length} 件。所属と関連を分けて表示。</p>
 ${group(chooseBtn("filter:-1","すべて",v.filter===-1),chooseBtn("filter:"+standalone,"目標未所属",v.filter===standalone))}${taskRows(v.filter)||emptyList("所属する作業はありません。")}
 <h3>目標から探す</h3>${app.hasAttribute("data-edition")?objectiveIndex(v):`${objectives.map((o,i)=>btn("filter:"+i,line(i===standalone?"work":"road",i<standalone?o+" · "+objectiveStatus(i):o,tasks.filter(t=>belongsTo(t,i)).length+"件"),"wide",`aria-pressed="${v.filter===i}"`)).join("")}`}`;
 case "settings":return `<h1>設定</h1><p>${s.repo}　 /　${workspaceName()}　 ·　 ${is("read")?"閲覧のみ":window.workViews?"模擬データ":"レビュー担当"}</p>
 ${line("palette","テーマ",choose("theme",window.designThemes,theme,"テーマ"))}
 <h3>作業領域</h3>${line("workspace","Direct の表示名",s.direct||"Direct")}
 ${btn("rename",s.direct?"既定名に戻す":"「本線」に変更","chip",canRename()?"":"disabled")}
 <p>この試作内の表示名のみ。管理権限・内部識別子は変わりません。</p>`;
 case "tree":case "history":return source8(v);
 }
 if(id.startsWith("task")){
  const t=tasks[i];
  return `<small>正式な作業　 /　${t.id}</small><h1>${t.title}</h1><p>${t.desc}</p>
  ${line("time","期限",when(t.due))}${line("flag","状態",taskStatus(t))}
  ${line("pin","所属目標",t.owners.map(j=>objectives[j]).join("、")||"なし")}
  ${t.related?line("pin","関連目標",t.related):""}
  ${attemptHistory(t,v,n=>{
    const commit=attemptCommit(i,n);
    if(commit===undefined)return emptyList("変更差分の記録なし");
    const [hash,title,time,author]=commits[commit];
    return `<small>${hash}　·　${author}　·　${time}</small><p>${title}</p>
    ${group(i===0?link("attempt"+n,n?"再試行の記録":"初回の記録"):"",link("diff"+commit,"変更を読む"))}`;
  })}
  ${i===0?group(link("road","v1.8 計画"),link("decision")):""}`;
 }
 if(id.startsWith("attempt")){
  const commit=attemptCommit(0,i),c=commits[commit];
  return `<small>T-184　 /　試行 #0${i+1}　 ·　 ${c[3]}　${c[2]}</small><h1>${tasks[0].title}</h1>
  <p>1万行の差分　·　95パーセンタイル</p><h3>${tasks[0].results[i]}　 ${chip8("基準未達","warn")}</h3>${timing()}
  <h3>この試行の変更</h3>${block("diff"+commit,line("git",c[0]+"　"+c[1],icon("go")),"wide")}
  ${group(link("task0","T-184"),link("decision"))}`;
 }
 return source8(v);
}
function margin(v){
 if(is("lost")&&/^(task0|attempt|diff[01]|decision|home)/.test(v.id))return link("work");
 if(v.id==="home")return `<h3>${link("road","01　計画を読む")}</h3>${progress8()}<h3>${link("attempt1","02　試行をたどる")}</h3><p>T-184　初期描画を短縮<br>#02　1.7秒　 /　目標 1秒</p><h3>${link("actions","03　対応事項")}</h3><p>${sample.actions.map(row=>row[2]).join("<br>")}</p>`;
 const diff=v.id.startsWith("diff"),related=diff?["history",sourceOwner(v.commit),"tree"]:["work","road","decision","home"].filter(x=>x!==v.id);
 return related.map((k,i)=>`<h3>${link(k,"0"+(i+1)+"　"+labels[k])}</h3><p>${directory[k]||"T-184 · 計測の記録"}</p>`).join("");
}

// 既存の差分描画だけに、今読んでいるタブ／ページの版を渡す。
function source8(v){
 const list=group(link("tree","Working Tree"),link("history","Commit History"));
 if(v.id==="history")return `<h1>変更履歴</h1>${list}${commits.map(([id,n,t,who,work],i)=>block("diff"+i,`<small>${id}　${who}　${t}　 /　${work}</small><b>${n}</b>`,"commit")).join("")}`;
 const shared=s;
 try{
  s={...s,tree:v.id==="tree",staged:v.staged,file:v.file,commit:v.commit,split:v.split,wrap:v.wrap};
  const [hash,n,time,who,work]=commits[v.commit];
  const title=s.tree?`<h1>手元の変更</h1>${list}<small>模擬 · r${s.revision}　${canStage()?"外部操作なし":"変更できません"}</small>
  ${treeGroup(true)}${treeGroup(false)}`:
  `<small>${work}　 /　${hash}　${who}　${time}</small><h2>${n}</h2>${list}
  ${group(...gitFiles().map((path,i)=>chooseBtn("file:"+i,path,i===s.file)))}`;
  return title+diffView();
 }finally{s=shared}
}
