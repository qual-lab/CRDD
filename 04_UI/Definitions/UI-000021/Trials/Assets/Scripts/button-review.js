// 表は実物のクラス、属性と強調指定を使う。操作欄だけに見本の状態を持たせる。
const B=sourceButton(v=>v),parts=sourceButtons(B);
const rows=[
 ...Object.entries(creationEntries).map(([key,[place]])=>["主操作 · "+place,creationButton(key)]),
 ["主操作 · 設定",'<button data-ac="save" class="primary">保存</button>'],
 ["主操作 · 作業ツリー",B("compose","コミット "+icon("up",14),"primary")],
 ["補助 · トピック",B("jr:edit","編集")],
 ["破棄 · 設定",'<button data-ac="discard" class="danger">変更を破棄</button>']
];
for(const k of ["changes","index"]){
 const tmp=document.createElement("div");tmp.innerHTML=parts.actions(k,false);
 for(const b of tmp.querySelectorAll("button"))rows.push([b.classList.contains("danger")?"破棄 · 作業ツリー":"主操作 · 作業ツリー",b.outerHTML,"rx-actions"]);
}
for(const [key,label] of [["split","左右比較"],["wrap","折り返し"],["multi","複数選択"]]){
 for(const on of [false,true])rows.push([label+" · "+(on?"ON":"OFF"),parts.toggle(key,label,on)]);
}
for(const [id,label] of Object.entries({refresh:"更新",openDetail:"詳細を開く",hideDetail:"詳細を閉じる",maximize:"詳細を全幅で表示",split:"分割に戻す",detach:"別タブで開く",expandAll:"すべて展開",collapseAll:"すべて折り畳み"})){
 rows.push([label,B(id,paneIcon(id,label))]);
}
const tbody=document.querySelector("tbody");
tbody.innerHTML=rows.map(([use,html,cls=""])=>'<tr><th>'+use+'<small></small></th>'+["normal","hover","focus","press","disabled"].map(state=>
 '<td><div class="rx"><div class="'+cls+'">'+html.replace("<button ",'<button data-demo="'+state+'" '+(state==="disabled"?"disabled ":""))+'</div></div></td>').join("")+'</tr>').join("");
function measure(){
 for(const row of tbody.rows){
  const b=row.querySelector("button");
  row.querySelector("small").textContent=b.offsetWidth+" × "+b.offsetHeight+" px";
 }
}
document.fonts.ready.then(measure);
document.fonts.addEventListener("loadingdone",measure);
const metrics=new ResizeObserver(measure);
for(const row of tbody.rows)metrics.observe(row.querySelector("button"));
window.addEventListener("resize",measure);
document.querySelector("#theme").onchange=e=>{document.querySelector("main").dataset.theme=e.target.value;measure()};
for(const id of ["pc","compact"]){
 const band=document.createElement("div");
 band.className="band";
 document.getElementById("live").append(band);
 let count=3,multi=true,split=false,wrap=false;
 function draw(){
  band.innerHTML='<div class="rx-group">'+parts.group("未ステージの変更","changes",false,count+" / 10 件選択",parts.selection(id,multi,count,10)+parts.actions("changes",!count))+'</div>'+
   '<div class="rx-bar"><b>差分</b>'+parts.diff(split,wrap)+'</div>';
 }
 band.onclick=e=>{
  const btn=e.target.closest("[data-r]");
  if(!btn)return;
  const k=btn.dataset.r.split(":")[0];
  if(k==="multi"){multi=!multi;if(!multi)count=Math.min(1,count)}
  if(k==="all")count=10;
  if(k==="none")count=0;
  if(k==="split")split=!split;
  if(k==="wrap")wrap=!wrap;
  document.querySelector("output").textContent="操作見本 · "+btn.textContent+"（実データは変更しません）";
  if(!["multi","all","none","split","wrap"].includes(k))return;
  draw();
  band.querySelector(["all","none"].includes(k)?".rx-arrow":'[data-r="'+btn.dataset.r+'"]').focus({preventScroll:true});
 };
 draw();
}

// 見本の選択状態と検索語は各パネル内だけで保持する。
const states=["通常","ホバー","選択","選択中のホバー","キーボードフォーカス"];
const fixedRow=(kind,name,i)=>changeRow("sample","src/diff/render.ts",kind,i===2||i===3,'<small>'+name+'</small>')
 .replace("<button ",'<button tabindex="-1" data-demo="'+["normal","hover","normal","hover","focus"][i]+'" ');
document.getElementById("row-states").innerHTML=
 '<div class="list-panel" inert><div class="list-head">行の状態</div>'+states.map((name,i)=>fixedRow("M",name,i)).join("")+'</div>'+
 '<div class="list-panel"><div class="list-head">変更種別と補助記号</div><div class="marks">'+
 Object.entries(changeTypes).map(([key,[label]])=>'<span>'+changeMark(key)+label+'</span>').join("")+'</div>'+
 '<div class="marks">! は競合の試作記号。S は作業ツリーではサブモジュール、ファイルツリーではステージ済みを示します。名前変更は見本のみです。</div></div>';
for(const outside of [true,false]){
 const host=document.createElement("div");
 document.getElementById("placements").append(host);
 const items=outside?["計画の確認","設計のレビュー","公開判断の準備"]:["src/diff/render.ts","src/diff/chunk.ts","src/diff/legacy.ts"];
 let selected=0,term="",status="";
 function render(){
  const search=listSearch(outside?"会議名で検索":"ファイル名・パス",term);
  const list=items.flatMap((label,i)=>label.includes(term)&&(!status||i===0)?[i]:[]);
  const clear=term||status?B("reset","解除","link"):"";
  const choice=listChoice("状態",'<select aria-label="状態"><option value="">すべて</option><option '+(status?'selected':'')+'>完了</option></select>',!!status);
  const header=outside?"会議":search+'<span class="list-count">'+list.length+' / '+items.length+' 件</span>'+clear;
  host.innerHTML='<b>'+(outside?"パネル外 · 一覧共通":"見出し内 · この一覧のみ")+'</b>'+
   (outside?listFilters(search+choice,list.length,items.length,clear):"")+
   '<div class="list-panel"><div class="rx-bar list-head">'+header+'</div><div class="rx-scroll">'+
   (list.map(i=>outside?B(i,items[i]+"<small>"+(i?"予定":"完了")+"</small>","rx-row"+(i===selected?" on":"")).replace("<button ",'<button aria-pressed="'+(i===selected)+'" '):
     changeRow(i,items[i],["M","A","D"][i],selected===i)).join("")||'<div class="rx-empty">一致する項目はありません</div>')+"</div></div>";
 }
 host.oninput=e=>{
  if(e.isComposing)return;
  const field=e.target,pos=field.selectionStart;
  if(field.tagName==="SELECT")status=field.value;else term=field.value;
  render();
  const next=host.querySelector(field.tagName);next.focus({preventScroll:true});
  if(pos!=null)next.setSelectionRange(pos,pos);
 };
 host.onclick=e=>{
  const row=e.target.closest("[data-r]");if(!row)return;
  if(row.dataset.r==="reset")term=status="";else selected=Number(row.dataset.r);
  render();(host.querySelector(".on")||host.querySelector("input")).focus({preventScroll:true});
 };
 render();
}
