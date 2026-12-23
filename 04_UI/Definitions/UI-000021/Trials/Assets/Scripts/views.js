function modal(name,body,controls=""){
 const d=$("dialog");
 d.setAttribute("aria-labelledby","dialog-title");
 d.innerHTML=`<div class="dialog-head"><h2 id="dialog-title">${name}</h2>
 ${btn("close",icon("close",20),"flat",'aria-label="閉じる"')}</div>
 ${controls?`<div class="dialog-controls">${controls}</div>`:""}<div class="dialog-body">${body}</div>`;
 if(!d.open)d.showModal();
 else d.querySelector("button").focus();
 window.draftGuard?.register(d,name);
}

function summary(){
 const missing=is("noPlan");
 const dormant=is("quiet");
 const scope=currentScope,total=scope.work.length;
 const colors=["good","blue","warn","bad","muted"];
 const categories=sample.states.map((k,i)=>[dormant&&k==="判断待ち"?"再検証中":k,scope.work.filter(t=>t.state===k).length,colors[i]]);
 let pos=0;
 const ring=categories.map(([k,n,color])=>{
   const start=pos;pos+=n;
   return `<circle cx="60" cy="60" r="49" fill="none" stroke="var(--${color})" stroke-width="12" pathLength="${total}" stroke-dasharray="${n-.24} ${total-n+.24}" stroke-dashoffset="${-start}" transform="rotate(-90 60 60)"/>`;
 }).join("");
 return `<div class="summary">
 <section class="brief">
 <div class="context">
 <div class="eyeline">PROJECT CONTEXT <span> / </span> ${s.repo}　·　v1.8</div>
 <h1>${title()}</h1>
 <p>大規模な変更でも、差分を1秒以内に開いてレビューを始められるようにする。</p>
 ${jump("road","リリース計画")}
 ${dormant?"":btn("attention","判断待ち "+myDecisions.length+"件"+icon("down"),"link narrow")}
 <div class="stats">${[["Objectives",scope.goals.length],["Tasks",total],["Topics",sample.topicCount],["Action Items",sample.actions.length]].map(([a,n])=>`<div><span>${a}</span><b>${n}</b></div>`).join("")}</div></div>
 <section class="ai">
 ${head(icon("spark",22)+"AI Briefing",`<span class="micro">${s.stale?"更新あり · 古い情報":sample.briefing} ${btn("update",icon("refresh"),"flat",'aria-label="説明を更新"')}</span>`)}
 ${beforeMeasurement?`<h3>計測ログの共通化を実行中です。</h3><p>初期描画は未計測です。ログの準備後に検証します。</p>${jump("logs","T-185　実行状況を確認")}`:` <h3>${missing?"計画基準がないため、進捗差を評価できません":dormant?"大容量差分の再検証が進行中です":"初期描画が目標を"+excess+"秒超過。12月24日の公開に影響します"}</h3>
 <p>1万行の差分を開く時間は、再試行で <strong>${measure.first}秒から${measure.retry}秒</strong> に改善。目標の1秒には届いていません。${dormant?"現在は追加検証中です。":"先読みの範囲を絞り、公開日を維持できるか再評価してください。"}</p>
 <div class="row wrap"><span class="muted">AIの解釈 · 根拠</span>${btn("road","v1.8 計画","chip")}${btn("workFocus","T-184  試行 #02","chip")}</div>`}
 </section>
 <div class="metrics"><section>
 ${beforeMeasurement?`<h2>Progress</h2><p>未算出 · 更新後の工数未照合</p>`:` ${head("Progress",tag(missing?"評価不能":progressGap,"warn"))}
 <div class="row baseline"><b class="big">${actual}<small>%</small></b><span class="muted">計画 ${missing?"—":planned+"%"}</span></div>
 <div class="meter"><i></i>${missing?"":"<em></em>"}</div>
 <div class="micro">集計 ${sample.planAt} · 加重（仮）</div>`}
 <dl><dt>公開目標</dt><dd>${when("12/24")}</dd><dt>完了予測</dt><dd>評価不能</dd></dl></section>
 <section>${head("Task Breakdown")}
 <div class="breakdown"><div class="ring"><svg viewBox="0 0 120 120" aria-hidden="true">${ring}</svg><b>${total}<small>Tasks</small></b></div>
 <div>${categories.map(([k,n,c])=>`<div class="legend"><i style="background:var(--${c})"></i>${k}<strong>${n}</strong></div>`).join("")}</div></div></section></div>
 </section>
 <aside class="attention">
 ${head("Needs Attention",icon("flag",19))}
 <div class="scroll-list">
 <h4>判断待ち <span>${dormant?0:myDecisions.length}</span></h4>
 ${dormant?emptyList("新しい判断はありません。"):myDecisions.map(([due,id,title,reason,kind],i)=>`<div class="decision">${tag("要判断","warn")} <small>${id}</small>
 <h3>${title}</h3><p>${reason}</p><div class="row between"><span class="deadline">${icon("time",15)} ${due}</span>${kind==="decision"?jump("workFocus","作業を確認"):kind==="accept"?jump("acceptance","目標を確認"):kind==="topic"?jump("road","計画を確認"):jump("decisionItem:"+i,"依頼を確認")}</div></div>`).join("")}
 <h4>対応事項 <span>${sample.actions.length}</span></h4>
 ${sample.actions.map(([due,origin,name,owner],i)=>btn("actionItem:"+i,`<span>${name}<small>${comparisonTime.due(due)}　·　${origin}　·　依頼元 ${owner}</small></span>${icon("right",15)}`,"item")).join("")}
 <footer>${observedAt} 時点 · 模擬データ</footer></div></aside></div>`;
}

function graphRow(key,content,cls,selected,attr){
 return btn(key,content,cls+" graph-row"+(selected?" chosen":""),attr);
}

function columnTabs(label){
 return `<div class="row narrowTabs">${btn("column:list",label,"chip",`aria-pressed="${s.column==="list"}"`)}
 ${btn("column:detail","詳細","chip",`aria-pressed="${s.column!=="list"}"`)}</div>`;
}
function road(){
 const releases=[["v1.7","レビュー履歴の整理","提供済み","11/28"],["v1.8","大容量差分の表示を高速化","進行中",when("12/24")],["v1.9","チーム間での共有","計画中","日程未定"]];
 const i=s.release;
 return `${columnTabs("リリース一覧")}<div class="duo timeline" data-column="${s.column||"detail"}"><div class="choices">${head("リリース計画")}
 <div class="scroll-list">${releases.map(([v,x,state,date],j)=>graphRow("release:"+j,`<span class="row between"><b>${v}</b><small>${date}</small></span><strong>${x}</strong><span>${state}</span>`,"card",i===j)).join("")}</div></div>
 <section class="detail"><div class="eyeline">Release　/　${releases[i][0]}</div><h1>${releases[i][1]}</h1>
 ${i===1?`<p>1万行の変更でも、差分を開いてから1秒以内にレビューを開始できること。</p>
 <div class="row wrap">Objectives ${jump("workFocus",objectiveIds[0]+"　"+objectives[0])}</div>
 <div class="rule"></div>${head("マイルストーン")}
 <div class="milestone"><time>${when("12/19")}</time><div><h3>初期描画の性能検証　${tag(is("noPlan")?"評価不能":lateLabel,"warn")}</h3>
 <p>合格基準 ${measure.target}秒以内　/　${beforeMeasurement?"未計測":"直近の測定 "+measure.retry+"秒"}</p>${jump("workFocus","T-184　差分の初期描画を短縮")}</div></div>
 <div class="milestone"><time>${when(comparisonTime.cutoff)}</time><div><h3>公開判断</h3><p>検証結果と残る影響を確認して決める。</p></div></div>`:
 `<p>${i===0?"履歴と通知の追跡を統一しました。":"共有範囲の検討中です。公開日は未定です。"}</p>`}</section></div>`
}
function rememberAttempts(root,view){
 const list=root.querySelector(".attempt-history");
 if(list)view.openAttempts=Array.from(list.querySelectorAll("details[open]"),el=>Number(el.dataset.attempt));
}
function attemptHistory(t,view,detail){
 const open=view.openAttempts??[t.results.length-1];
 const rows=t.results.map((result,i)=>`<details data-attempt="${i}"${open.includes(i)?" open":""}>
 <summary>${icon("right",16)}<span>#${String(i+1).padStart(2,"0")}</span><strong>${result}</strong></summary>
 <div class="attempt-body">${detail(i)}</div></details>`).join("");
 return `<div class="attempt-history"><h3>試行履歴</h3>${rows||emptyList("実行前です。")}</div>`;
}
function attemptDetail(i){
 const commit=commits[attemptCommit(s.task,i)];
 if(!commit)return emptyList("変更差分の記録なし");
 const [id,title,time,author]=commit;
 return `<div class="row between wrap">${s.task===0?tag("基準未達","warn"):""}<small>${id}　·　${author}　·　${time}</small></div>
 ${s.task===0?`<h3>${i?"再試行で"+improvement+"秒短縮。あと"+excess+"秒の改善が必要。":"全行を先に展開。基準を"+firstExcess+"秒超過。"}</h3>
 <p>${i?"変更は差分の先読み範囲とプレビュー、テストの3件。":"変更は描画とプレビューの2件。"}</p>`:`<p>${title}</p>`}
 ${jump("diff:"+i,"変更差分を確認")}`;
}
function work(){
 const parent=objectiveRoad[s.obj];
 const parentLink=["v1.8","v1.9"].includes(parent)?jump("road:"+parent,parent+"　リリース計画"):parent||"未所属";
 const t=tasks[s.task];
 return `${columnTabs("目標一覧")}<div class="duo ${s.compact?'compact':''}" data-column="${s.column||"detail"}"><div class="choices"><div>${head("Objectives",btn("compact",s.compact?"カード":"一覧","chip"))}
 <div class="road-filter">Roadmap ${choose("roadFilter",roadFilters,s.roadFilter,"Roadmap で目標を絞り込む")}</div></div>
 <div class="scroll-list">
 ${objectives.map((x,i)=>!matchesRoad(i,s.roadFilter)?"":btn("obj:"+i,`<span>${i===standalone?"Standalone":objectiveIds[i]+"　·　"+(objectiveRoad[i]||"Roadmap 未所属")}</span><strong>${x}</strong><span>${objectiveStatus(i)==="実行待ち"?"実行待ち · ":""}${tasks.filter(t=>belongsTo(t,i)).length} 件の作業</span>`,"card "+(s.obj===i?"chosen":""))).join("")}
 <p class="micro">所属する作業を表示。関連だけの作業は含みません。正式化前の調査は含みません。</p></div></div>
 <section class="detail">
 ${s.obj===standalone?"":`<div class="row wrap">Roadmap　${parentLink}</div>`}
 <h2>${objectives[s.obj]}</h2>${objectiveStatus(s.obj)==="実行待ち"?tag(objectiveStatus(s.obj)):""}
 ${!t?emptyList("所属する作業はありません。"):`<div class="tasklist">${tasks.map((x,i)=>belongsTo(x,s.obj)?btn("task:"+i,`<span>${x.id}</span><b>${x.title}</b>${tag(taskStatus(x),i===0?"warn":"")}`,"task "+(i===s.task?"chosen":"")):"").join("")}</div>
 <div class="eyeline">${t.id}　/　期限 ${when(t.due)}</div><h1>${t.title}</h1><p>${t.desc}</p>
 <div class="row wrap">Objective　${t.owners.length?t.owners.map(j=>j===s.obj?tag(objectiveIds[j]):jump("parent:"+j,objectiveIds[j]+"　"+objectives[j])).join(""):"未所属"}</div>
 ${t.related?jump("related:"+objectiveIds.indexOf(t.related),"関連目標 "+t.related):""}${attemptHistory(t,s,attemptDetail)}`}
 </section></div>`
}

function commitPaths(index){
 return commits[index][0]==="bea9403"?["src/notify/label.ts"]:commits[index][0]==="c18ae70"?["src/diff/timing.ts"]:paths.slice(0,changes[index].length);
}
function gitFiles(){
 if(s.tree)return hasDelta(s.staged)?[paths[0]]:[];
 const index=s.commit;
 return commitPaths(index);
}
function diffView(){
 const index=s.commit;
 const file=gitFiles()[s.file];
 const base=s.tree?(s.staged?"HEAD → Index":"Index → Working Tree"):(commits[index+1]?.[0]||"7a3f0ed")+" → "+commits[index][0];
 if(!file)return emptyList("ファイルがありません。");
 const [old,next]=s.tree?workingDiff():changes[index][s.file];
 const line=(n,txt,cls="")=>`<div class="code ${cls}"><span>${n}</span><code>${cls==="add"?"+":cls==="del"?"−":" "} ${txt}</code></div>`;
 const row=(x,y=x)=>s.split?`<div class="pairline"><div>${x}</div><div>${y}</div></div>`:x;
 const lines=(start,items)=>items.map((x,i)=>row(line(start+i,x))).join("");
 const before=line(43,old,"del"),after=next.split("\n").map((x,i)=>line(43+i,x,"add")).join("");
 const fileType=file===paths[0]?"diff":file===paths[1]?"preview":"sample";
 return `<div class="diffbar"><b>${file}</b><small>${base}</small><div class="row">${btn("split",s.split?"Inline":"Split","chip")}${btn("wrap","折り返し","chip",'aria-pressed="'+s.wrap+'"')}</div></div>
 <div tabindex="0" role="region" aria-label="差分" class="codebox ${s.wrap?'wrapcode':''}">
 <div class="hunk">@@ 37　/　${fileType}</div>
 ${file===paths[0]&&!s.tree?lines(37,["export function renderDiff(diff: DiffRow[]) {","  const start = performance.now();","  const view = getActiveView();","  view.clear();","","  // Prepare the first visible rows"]):row(line(42,"// "+fileType+" pipeline"))}
 ${s.split?row(before,after):before+after}
 ${file===paths[0]&&!s.tree?lines(45,["  view.render(rows);","  measure('initial', performance.now() - start);","  return view;","}"]):row(line(45,"// end"))}
 ${is("long")?Array.from({length:80},(_,i)=>row(line(49+i,"// "+file+" · 変化しない行を含めた長いファイルの確認用サンプル。".repeat(4)))).join(""):""}
 </div>`
}

function treeGroup(staged){
 const label=staged?"Staged":"Unstaged", action=staged?"Unstage":"Stage";
 const occupied=hasDelta(staged);
 const control=occupied?btn("prepare:"+action,action,"chip",canStage()?"":"disabled"):"";
 const file=btn(staged?"staged":"unstaged",paths[0],"entry "+(s.staged===staged?"chosen":""));
 return `<div><h3>${label} · ${occupied?1:0}${control}</h3><div class="scroll-list">${occupied?file:emptyList("変更なし")}</div></div>`;
}
function source(){
 const fileButton=(f,i)=>btn("file:"+i,`<b>${f.split("/").at(-1)}</b><small>${f}</small>`,"entry "+(s.file===i?"chosen":""));
 return `<div class="row wrap subnav">${btn("tree","Working Tree","chip",`aria-pressed="${s.tree}"`)}${btn("history","Commit History","chip",`aria-pressed="${!s.tree}"`)}
 <span class="micro">模擬 · 外部操作なし${s.tree&&!canStage()?" · "+(is("offline")?"接続断":"閲覧のみ")+"のため変更不可":""}</span>
 ${s.tree?"":jump("sourceTask",commits[s.commit][4])}</div>
 <div class="row narrowTabs">${btn("mobile:commits",s.tree?"変更一覧":"履歴","chip",`aria-pressed="${s.mobile==='commits'}"`)}
 ${s.tree?"":btn("mobile:files","ファイル","chip",`aria-pressed="${s.mobile==='files'}"`)}
 ${btn("mobile:diff","差分","chip",`aria-pressed="${!s.mobile||s.mobile==='diff'}"`)}</div>
 <div class="panes ${s.tree?"two":""}">
 ${s.tree?`<section class="tree">${treeGroup(true)}${treeGroup(false)}</section>`:`<section><h3>Commit Graph</h3>
 <div class="scroll-list">${commits.map(([id,x,time,who,t],i)=>graphRow("commit:"+i,`<b>${x}</b><small>${id}　${who} · ${time}</small><small>${t}</small>`,"entry branch",s.commit===i,'title="'+x+'"')).join("")}</div></section>
 <section><h3>Changed Files</h3><div class="scroll-list">${gitFiles().map(fileButton).join("")}</div></section>`}
 <section class="diff">${diffView()}</section></div>`;
}

// B：判断中の対象を固定し、別の変更に移ったことを明示する。
function pin(){
 if(plan!=="B"||!s.pinned||s.page==="summary")return "";
 const outside=(s.page==="work"&&(s.task!==0||s.attempt!==1))||(s.page==="road"&&s.release!==1)||(s.page==="git"&&(s.tree||s.commit!==0));
 return `<div class="pin"><div class="row wrap">${icon("pin")}<b>${is("quiet")?"再検証":"公開判断"} · v1.8</b>
 <span>T-184 #02　目標 ${measure.target}秒 ／ 実測 ${measure.retry}秒</span>
 ${outside?tag("別の対象を表示中","warn"):""}</div>
 <div class="row wrap">${btn("road","計画","link")}${btn("workFocus","再試行","link")}${btn("latest","該当差分","link")}
 ${btn("unpin",icon("close"),"flat",'aria-label="固定解除"')}</div></div>`
}
// C：案件選択を保持したまま、根拠の時系列と原文を同じ場所で読む。
function casebook(){
 const quiet=is("quiet"), record=!!s.note;
 const question=quiet?"初期描画の再検証":"大容量差分の改善を待って公開するか";
 return `<div class="book">
 <aside class="queue"><div class="eyeline">Atlas Review</div>
 <h2>レビュー基盤</h2><p>1秒以内に差分を開く。</p>
 <h4>${quiet?"進行中":"判断待ち"}</h4>
 ${btn("note:0",`<strong>${question}</strong><small>T-184　·　${quiet?"再検証中":topic.deadline}</small>`,"entry "+(!record?"chosen":""))}
 <h4>最近の作業</h4>
 ${btn("note:1","<strong>通知の重複を除外</strong><small>T-192　·　完了</small>","entry "+(record?"chosen":""))}
 <div class="row wrap">${jump("nav:work","全作業") }${jump("commitList","変更履歴")}</div></aside>
 <article class="folio">
 ${record?`<div class="eyeline">OBJ-022　/　T-192</div><h1>通知の重複を除外</h1><p>12/18 検証済み。同一レビューの通知を集約しました。</p>${jump("notify","作業記録へ")}`:
 `<div class="row wrap">${tag(is("noPlan")?"v1.8 · 評価不能":"v1.8 · 検証が"+lateLabel,"warn")}<small>${topic.id}　·　${observedAt}　模擬データ</small></div>
 <h1>${question}</h1>
 <div class="narrative"><div class="eyeline">${icon("spark")} AIの解釈　·　${s.stale?"古い情報":sample.briefing}</div>
 <p>再試行で0.7秒短縮しましたが、目標はまだ満たせません。先読みの範囲を絞り、再計測することを勧めます。</p></div>
 <div class="proof">
 <section><small>01　リリース計画 · v1.8</small><h3>公開目標 ${when("12/24")}　/　検証期限 ${when("12/19")}</h3>
 <p>1万行の差分を開く時間の95パーセンタイルを、1秒以内に収める。</p>${jump("road","計画の全体")}</section>
 <section><small>02　試行記録 · T-184</small><h3>差分の初期描画を短縮</h3>
 <div class="measure"><span>#01　失敗</span><i style="width:96%"></i><b>2.4秒</b>
 <span>#02　再試行</span><i style="width:68%"></i><b>1.7秒</b>
 <span>目標</span><i style="width:40%"></i><b>1.0秒</b></div>
 ${jump("workFocus","作業の全体")}</section>
 <section><small>03　変更内容 · e71bc28</small>
 <h3>差分の先頭200行を先に描画</h3>
 ${btn("expose",(s.exposed?"差分を閉じる":"3ファイルの差分を開く")+icon("down"),"link",'aria-expanded="'+!!s.exposed+'"')}
 ${s.exposed?`<div class="notediff"><div class="row wrap">${gitFiles().map((p,i)=>btn("file:"+i,p,"chip",`aria-pressed="${s.file===i}"`)).join("")}</div>${diffView()}
 ${jump("notetop","案件ノートの先頭へ")}</div>`:""}</section></div>`}
 </article></div>`
}

// コードの文字列や行の折り返しを変えず、模擬差分の字句に色を付ける。
function markSyntax(){
 if(!CSS.highlights)return;
 const marks={keyword:new Highlight(),number:new Highlight(),comment:new Highlight()};
 for(const name in marks)CSS.highlights.delete(name);
 if(theme!=="lagoon")return;
 for(const code of app.querySelectorAll(".code code")){
   const text=code.firstChild;
   for(const match of text.data.matchAll(/\/\/.*|\b(?:export|function|const|return|let|\d+)\b/g)){
     const kind=match[0].startsWith("//")?"comment":/^\d/.test(match[0])?"number":"keyword";
     const range=new Range();
     range.setStart(text,match.index);
     range.setEnd(text,match.index+match[0].length);
     marks[kind].add(range);
   }
 }
 for(const name in marks)CSS.highlights.set(name,marks[name]);
}
