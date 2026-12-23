function directions(){
const main=document.querySelector("main"),q=new URLSearchParams(location.search);
const scene=q.get("scene")==="standalone"?"task":["task","diff"].includes(q.get("scene"))?q.get("scene"):"overview";
const task=scene==="task",diff=scene==="diff",home=scene==="overview",desk=main.dataset.design==="B";
main.dataset.theme=Object.hasOwn(window.designThemes,q.get("theme"))?q.get("theme"):"default";
const title=home?"Atlas Review":task?"依存関係の棚卸し":"差分の初期描画を短縮";
const file="src/diff/render.ts",edition=home?"v1.8":task?"T-203":"T-184";
const chip=(x,c="")=>`<span class="badge ${c}">${x}</span>`;
const header=`<header><img src="../../../../Assets/Brand/crdd-brand-icon-512x512.jpg" alt="CRDD">
<b>Atlas</b>${icon("down",14)}<i></i><b>ui-perf</b>${icon("down",14)}
${desk?`<span class="center">Atlas Review　 /　 作業デスク</span>`:`<span class="center">${icon("repo")} 対象を探す　　作業、会議、ファイル…</span>`}
<span class="push">${icon("signal",19)} 実行中　│　実行 3　 判断待ち 1</span><i></i>YK</header>`;
const footer=`<footer>${icon("workspace",14)} Isolation　/　レビュー担当 <span class="push">第3回　${desk?"B　並列作業":"C　焦点移動"}　 ·　 静止表示　 /　 模擬データ　12/21 15:30</span></footer>`;
const code=`<div class="code">${[
["37","export function renderDiff(diff: DiffRow[]) {"],["38","  const start = performance.now();"],["39","  const view = getActiveView();"],["40","  view.clear();"],["41",""],["42","  // Prepare the first visible rows"],["43","− const rows = buildRows(diff);","red"],["43","+ const rows = buildRows(diff.slice(0, 200));","green"],["44","+ queueRemaining(diff, 200);","green"],["45","  view.render(rows);"],["46","  measure('initial', performance.now() - start);"],["47","  return view;"],["48","}"]].map(([n,line,c])=>`<code class="${c||""}"><span>${n}</span>${line}</code>`).join("")}</div>`;
const records=[
 ["T-184","差分の初期描画を短縮","判断待ち","12/19","warn"],
 ["T-185","計測ログの共通化","実行中","12/21","good"],
 ["T-192","通知の重複を除外","完了","12/18",""],
 ["T-203","依存関係の棚卸し","未着手","12/25",""]
];
const line=(k,title,other="")=>`<div class="line">${icon(k)}${title}<span class="push">${other}</span></div>`;
const rows=records.map(([id,t,status,date,c])=>`<div class="record ${id===edition?"sel":""}"><small>${id}</small><b>${t}</b>${chip(status,c)}<time>${date}</time></div>`).join("");
const spark=`<div class="ai"><small>${icon("spark",17)} AIの提案　15:20　 /　根拠 T-184 #02</small>先読みの範囲を絞り、再計測する。</div>`;
const note=`<small>TOP-37　 /　判断待ち　·　本日 17:00</small><h2>描画の改善を待って公開するか</h2><p>目標未達のまま公開するか、再検証の時間を確保するか。</p>`;
const progress=`<div class="ratio"><b>64<span>%</span></b> 計画 76%　 /　差 −12 pt</div><div class="meter"></div>`;
const tree=["概要","計画","作業","論点","会議","変更案件","ファイル","ソース管理"].map((n,i)=>`<div class="${i===(home?0:task?2:7)?"current":""}">${icon(["summary","road","work","topics","meet","changes","files","git"][i],18)}${n}</div>`).join("");
const attempts=`<div class="attempts"><div><small>初回　#01</small><strong>2.4 秒</strong><s></s></div><div><small>再試行　#02</small><strong>1.7 秒</strong><s></s></div><div><small>目標</small><strong>1.0 秒</strong><s></s></div></div>`;
const taskInfo=`<small>正式な作業　 /　T-203</small><h1>${title}</h1><p>単発の正式な依頼。探索中の調査メモとは別に扱う。</p>
${line("time","期限","12月25日")}${line("flag","状態","未着手")}${line("pin","所属目標","なし")}${line("refresh","試行","まだありません")}`;
const tabs=(k,n,other)=>`<div class="tabs"><b>${icon(k)}${n}${icon("close",13)}</b><span>${other}</span><span class="push">＋　 ⋯</span></div>`;
const files=`<div class="paths"><b>${file}</b><span>src/preview/render.ts</span><span>tests/initial.spec.ts</span></div>`;

if(desk){
const left=home?`<small>PROJECT　 /　v1.8</small><h1>Atlas Review</h1><p>大規模な変更でも、差分を1秒以内に開く。</p>
${progress}<div class="meta">公開目標　12/24　　完了予測　評価不能</div>
<h3>進行中の計画</h3>${line("road","初期描画の性能検証",chip("2日遅延","warn"))}${line("flag","公開判断","本日 17:00")}
<h3>関連する作業</h3>${rows}`:task?`<small>WORK　 /　作業一覧</small><h1>すべての作業</h1><p>目標未所属を含む　 /　 関連する4件を抜粋</p><div class="filter">すべて　⌄　　 状態　⌄　　 並び　作業番号 ↑</div>${rows}
<h3>目標から探す</h3>${line("road","大容量差分の表示を高速化","2件")}${line("road","レビュー通知を整理","2件")}${line("work","未所属の作業","1件")}`:`<small>T-184　 /　性能検証</small><h1>${title}</h1><p>1万行の差分　·　95パーセンタイル</p><h3>試行別の実測　 ${chip("基準未達","warn")}</h3>${attempts}
${line("time","11:40　 #01","8fd230c")}${line("time","15:12　 #02","e71bc28")}${spark}`;
const right=home?`${note}<h3>初期描画時間</h3>${attempts}${spark}<h3>対応事項</h3>${line("work","再試行の計測結果を確認","本日")}${line("work","計測ログの集計を確認","12/22")}${line("work","通知テストの結果を共有","12/23")}`:task?taskInfo:`<small>8fd230c　 →　 e71bc28　 /　 Mio　15:12</small><h2>差分の先頭200行を先に描画</h2>${files}${code}`;
main.innerHTML=header+`<div class="desk"><aside><strong>ナビゲーター</strong>${tree}
<strong>開いている組</strong>${["概要 ＋ 公開判断","全作業 ＋ T-203","試行 ＋ 差分"].map((n,i)=>`<div class="${i===(home?0:task?1:2)?"current":""}">${icon("workspace",15)}${n}</div>`).join("")}
<div class="settings">${icon("settings")}設定・管理</div></aside>
<section>${home?tabs("summary","概要","リリース計画"):tabs("work",task?"作業一覧":"T-184","概要")}<article>${left}</article></section>
<section>${home?tabs("topics","公開判断","会議記録"):task?tabs("work","T-203","公開判断"):tabs("git","e71bc28","手元の変更")}<article>${right}</article></section>
<div class="log">${icon("signal")}実行モニター　 │　 ui-perf　 <b>T-185</b>　計測ログの共通化　 ·　 Mio　 <span class="good">実行中</span><span class="push">08:24　 ⌃</span></div></div>`+footer;
return;
}

const trail=home?["全対象","Atlas"]:task?["全対象","作業一覧","目標未所属"]:["全対象","Atlas Review","T-184","試行 #02"];
const backs=trail.map((t,i)=>`<div class="spine"><b>0${i+1}</b><span>${t}</span>${icon("back")}</div>`).join("");
const label=home?"案件概要　 /　v1.8":task?"単発の作業　 /　T-203":"変更履歴　 /　e71bc28";
const article=home?`<h1>${title}</h1><p>大規模な変更でも、差分を1秒以内に開いてレビューを始める。</p>
<div class="essay"><small>${icon("spark")} AIの解釈　 /　15:20　 ·　 T-184 #02</small>
<h2>あと0.7秒を縮められるか。</h2>
<p>1万行の初期描画は2.4秒から1.7秒へ。目標にはまだ届かず、<br>12月24日の公開に影響します。先読みの範囲を絞り、再計測を。</p></div>
<div class="path">${chip("判断待ち","warn")}　 TOP-37　 /　本日 17:00<h3>描画の改善を待って公開するか　↗</h3><p>目標未達のまま公開するか、再検証の時間を確保するか。</p></div>`:task?`${taskInfo}<h3>実行記録</h3><p>試行が始まると、ここから結果をたどれます。</p>`:
`<h1>差分の先頭200行を先に描画</h1><p>8fd230c　 →　 e71bc28　　 Mio　 /　15:12</p><h3>${file}</h3>${code}`;
const margin=home?`<h3>01　計画を読む　↗</h3>${progress}<p>公開目標　12/24<br>完了予測　評価不能</p>
<h3>02　試行をたどる　↗</h3><p>T-184　初期描画を短縮<br>#02　1.7秒　 /　目標 1秒</p>
<h3>03　対応事項　↗</h3><p>再試行の計測結果を確認<br>計測ログの集計を確認<br>通知テストの結果を共有</p>`:task?`<h3>01　戻り先</h3><p>目標未所属の作業<br>T-203を選択中</p>
<h3>02　すべての作業　↗</h3><p>目標に関係なく探す</p><h3>03　案件の概要　↗</h3><p>Atlas Review　 /　v1.8</p>`:
`<h3>01　この版の変更</h3>${files}<h3>02　計測の記録　↗</h3><p>T-184　試行 #02<br>初期描画　1.7秒</p><h3>03　公開判断　↗</h3><p>TOP-37　 /　本日 17:00</p>`;
main.innerHTML=header+`<nav>${icon("menu")} 全対象の索引　　｜　　計画　　 作業　　 論点　　 会議　　 変更案件　　 ファイル　　 ソース管理<span class="push">${icon("settings")} 設定・管理</span></nav>
<div class="book">${backs}<section><div class="folio"><b>0${trail.length+1}　　${label}</b><span class="push">←　${trail.at(-1)} へ戻る</span></div>
<div class="page"><article>${article}</article><aside>${margin}</aside></div></section></div>`+footer;

}
directions();
