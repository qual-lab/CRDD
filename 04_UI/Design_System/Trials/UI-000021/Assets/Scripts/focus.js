// 関係先は対象で決める。進む・戻るは、このタブで実際に開いた順だけを使う。
function visit(id){
 if(shown(0).id===id)return;
 state.stack.splice(state.cursor+1,Infinity,view(id));
 state.cursor++;
}
function readingTitle(v){
 if(v.id.startsWith("attempt"))return "T-184　"+labels[v.id];
 if(v.id.startsWith("diff"))return "変更差分　"+labels[v.id];
 return directory[v.id]||labels[v.id];
}
function visitList(){
 const items=state.stack.map((v,i)=>btn("visit:"+i,
   `<small>${i===state.cursor?"現在":i<state.cursor?"戻る":"進む"}</small>${app.hasAttribute("data-edition")?leafNumber(i)+"　":""}${readingTitle(v)}`,
   "visit-row",i===state.cursor?'disabled aria-current="page"':""));
 modal("閲覧履歴",`<p>このタブで開いた順に表示しています。</p>${items.join("")}`);
}
function relatedTo(v){
 const id=v.id;
 if(is("lost"))return [["work","ほかの作業"]];
 if(id.startsWith("obj"))return [["work","全作業とほかの目標"]];
 if(app.hasAttribute("data-edition")&&id.startsWith("task")){
  const parents=tasks[Number(id.slice(4))].owners.map(i=>["obj"+i,"所属する目標"]);
  return [...parents,...(tasks[Number(id.slice(4))].related?[["obj"+objectiveIds.indexOf(tasks[Number(id.slice(4))].related),"関連する目標"]]:[]),["work",parents.length?"ほかの作業を探す":"目標未所属の作業"],...(id==="task0"?[["decision","この作業が影響する判断"]]:[])];
 }
 if(id.startsWith("diff"))return [
  [sourceOwner(v.commit),"変更のもとになった作業・試行"],["history","前後の変更を探す"]];
 if(id.startsWith("attempt"))return [["road","性能の合格条件"],["decision","結果を使う判断"]];
 if(id.startsWith("task"))return tasks[Number(id.slice(4))].owners.length?
   [["work","ほかの作業を探す"],...(id==="task0"?[["decision","この作業が影響する判断"]]:[])]:
   [["work","目標に属さない作業も含む一覧"]];
 return ({
 home:[["road","公開条件と遅れ"],beforeMeasurement?["task1","実行中の作業"]:["attempt1","直近の計測記録"],["actions","次に確認すること"]],
 decision:[["road","公開の条件"],beforeMeasurement?["task1","実行中の作業"]:["attempt1","直近の計測記録"],["actions","担当と期限"]],
 road:[["decision","この計画に関する判断"],["work","関連する作業を探す"]],
 work:[["road","リリースの目標"],["actions","対応の依頼"]],
 actions:[["work","対象の作業を探す"],["decision","公開の条件を確認"]],
 tree:[["history","確定した版を調べる"]],history:[["tree","未確定の差分を見る"]]
 })[id]||[["home","案件の状況"]];
}
function readingHome(){
 if(is("lost"))return content(shown(0));
 return `<small>公開目標　${when("12/24")}　 /　 v1.8</small>
 <h1>${is("quiet")?"追加検証の進み具合":topic.title}</h1>
 <p>1万行の差分でも、1秒以内にレビューを始められることが目標です。</p>
 <div class="ruling">${is("quiet")?"判断待ちなし　·　追加検証中":`<small>${topic.id}　判断待ち　·　${topic.deadline}</small>${block("decision","判断材料を読む"+icon("go"))}`}</div>
 <h3>初期描画時間　<span>1万行 · 95パーセンタイル</span></h3>
 ${timing()}<div class="essay">${aiText()}</div>${is("quiet")?"":"<h3>ほかの判断待ち</h3>"+otherDecisions()}`;
}
function objectiveIndex(v){
 const filter=v.roadFilter||"all";
 return group("Roadmap",choose("roadFilter",roadFilters,filter,"Roadmap で目標を絞り込む"))+
  objectiveRoad.map((release,i)=>matchesRoad(i,filter)?
   block("obj"+i,line("road",objectives[i]+" · "+objectiveStatus(i),release||"未所属"),"wide"):"").join("");
}
function readingBody(v){
 if(v.id.startsWith("obj")){
  const i=Number(v.id.slice(3));
  return `<small>OBJECTIVE　/　${objectiveIds[i]}</small><h1>${objectives[i]}</h1>${chip8(objectiveStatus(i))}
   ${group("Roadmap",objectiveRoad[i]==="v1.8"?link("road",objectiveRoad[i]+"　リリース計画"):objectiveRoad[i]||"未所属")}
   <h3>所属する作業</h3>${taskRows(i)||emptyList("所属する作業はありません。")}`;
 }
 if(v.id==="home")return readingHome();
 if(v.id!=="decision"||is("lost")||is("quiet"))return content(v);
 return `<small>${topic.id}　 /　 ${topic.deadline}</small>
 <h1>公開の条件と選択肢</h1>
 <p>目標は初期描画 1 秒以内。${beforeMeasurement?"現在は未計測です。":"直近の記録は "+measure.retry+" 秒で、条件を満たしていません。"}</p>
 <h3>予定どおり公開する場合</h3>
 ${beforeMeasurement?`<p>目標の達成可否は未確認です。性能を確認せずに公開できるか判断します。</p>
 <h3>初回計測を待つ場合</h3>
 <p>計測ログの準備が終わり次第、初期描画にかかる時間を測り、公開時期を見直します。</p>`:`
 <p>目標未達による影響と、例外を認められるかの確認が必要です。</p>
 <h3>再検証を待つ場合</h3>
 <p>追加の作業と計測に必要な時間を確認します。再計測の結果と公開できる時期はまだ分かりません。</p>`}
 ${group(link("road","公開計画"),link("task0","作業 T-184"),beforeMeasurement?link("task1","計測準備"):link("attempt1","再試行の記録"))}
 <h3>対応事項</h3>${actions8()}`;
}
// 背表紙は訪問した記録だけ。直接開いた対象の前に経路を補わない。
const leafNumber=i=>String(i+1).padStart(2,"0");
function leafKind(id){
 if(id.startsWith("obj"))return "目標";
 if(id.startsWith("task"))return "作業";
 if(id.startsWith("attempt"))return "計測";
 if(id.startsWith("diff"))return "差分";
 return ({home:"案件",road:"計画",work:"一覧",decision:"判断",actions:"対応",tree:"変更",history:"履歴",settings:"環境"})[id];
}
function bindings(){
 const i=state.cursor,start=Math.max(0,i-3);
 return state.stack.slice(start,i).map((t,k)=>{
  const n=start+k,title=readingTitle(t),kind=leafKind(t.id);
  const full="履歴 "+(n+1)+" に戻る："+kind+"　"+title;
  return btn("visit:"+n,`<b>${leafNumber(n)}</b><small>${kind}</small><span>${title}</span>${icon("back",16)}`,
    "binding",`title="${full}" aria-label="${full}"`);
 }).join("");
}
function reader(){
 const edition=app.hasAttribute("data-edition");
 const v=shown(0),i=state.cursor,prev=state.stack[i-1],next=state.stack[i+1];
 const go=(t,j,dir,name)=>btn("visit:"+j,icon(dir,18),"turn",t?
    `aria-label="${name}：${readingTitle(t)}" title="${name}：${readingTitle(t)}"`:`disabled aria-label="${name}"`);
 const refs=relatedTo(v).map(([id,why])=>block(id,`<small>${why}</small><strong>${readingTitle({id})} ${icon("go",15)}</strong>`,"ref")).join("");
 return `<nav aria-label="${edition?"機能":"移動先"}">${btn("search",icon("menu")+"索引・検索","jump")}${nav8()}</nav>
 <div class="book">${edition?bindings():""}<section>
 <div class="folio">${edition?`<span class="leaf-id">現在　${leafNumber(i)} / ${leafNumber(state.stack.length-1)}</span>`:""}<span class="subject" aria-live="polite">${readingTitle(v)}</span>
 <div class="push">${go(prev,i-1,"back","戻る")}${go(next,i+1,"go","進む")}
 ${btn("visited",icon("time",16)+(edition?"閲覧履歴":"履歴"),"jump",'aria-label="閲覧履歴"')}</div></div>
 <div class="page" data-scroll="0" tabindex="-1" aria-label="${readingTitle(v)}">
 <article>${readingBody(v)}</article>
 <aside aria-label="関連資料"><h3>関連資料</h3>${refs}
 ${v.id==="home"&&!is("lost")?"<h3>v1.8の進捗</h3>"+progress8():""}</aside>
 </div></section></div>`;
}
