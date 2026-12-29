// 架空の Atlas / ui-perf。所属は単一。参照と実行の前提は別の辺。
// 画面とは独立した検証条件。従来の直接リンクは data 指定がない場合だけ解釈する。
const sampleKey=(()=>{
 const params=new URLSearchParams(location.search);
 const legacy=new Map([["large","load"],["busy","busy"],["running","running"],["waiting","waiting"]]);
 const key=params.get("data")??legacy.get(params.get("scene"))??"standard";
 if(!["standard","busy","load","running","waiting","admin-only","no-repos"].includes(key)){
   document.querySelector(".product").hidden=true;
   document.body.append("未登録の検証データセットです。");
   throw Error("未登録の検証データセット");
 }
 return key;
})();
// 全案で同じ期限判定を使用。計画集計と要約生成は別の観測時点。
const comparisonTime=(()=>{
 const clock={date:"2026-12-23",time:"11:00",zone:"JST"};
 const day=clock.date.slice(5).replace("-","/");
 const remaining=md=>(Date.parse(clock.date.slice(0,5)+md.replace("/","-"))-Date.parse(clock.date))/86400000;
 const due=value=>{
  if(!value)return "期限未定";
  const date=value.includes("/")?clock.date.slice(0,5)+value.replace("/","-"):value;
  const label=(date.slice(0,4)===clock.date.slice(0,4)?date.slice(5):date).replaceAll("-","/");
  return (date<clock.date?"期限超過 ":date===clock.date?"本日 ":"")+label;
 };
 return {clock,day,remaining,due,release:"TOPIC-000038",cutoff:"12/22",limit:"17:00"};
})();
// 管理者ロールは共通。登録の有無と、本人が内容を読めるかは別の条件。
const managementSample=sampleKey==="admin-only"||sampleKey==="no-repos";
function workSample(){
 const rows=[];
 function add(kind,id,parent,name,state,owner,due,extra={}){
   rows.push({kind,id,parent,name,state,owner,due,requires:[],...extra});
 }
 add("Milestone","v1.8",null,"大容量差分をすぐにレビューできる","計画中","Yuki","12/24",{goal:"大きな差分でも待たずにレビューを始められる状態にする。",scope:"初期描画・計測ログ・再検証",exclude:"共有画面の表示改善",release:"Atlas Web · 1.8.0",publication:"12/24"});
 add("Objective","OBJ-021","v1.8","大容量差分の表示を高速化","一時停止中","Yuki","12/23",{goal:"大きな差分でも、全行の読み込みを待たずにレビューを始められるようにする。",criteria:"1万行の初期描画を1.0秒以内にする（95%点）",limit:"変更行を省略せず表示"});
 add("Task","T-182","OBJ-021","計測条件を定義","完了","Ren","12/15");
 add("Task","T-186","OBJ-021","描画テストの自動化","完了","Mio","12/17");
 add("Task","T-184","OBJ-021","差分の初期描画を短縮","判断待ち","Mio","12/19",{requires:["T-182"],goal:"先頭の行を優先して描画し、残りの行は順次読み込む。",criteria:"1万行・初期描画 1.0秒以内（95%点）",limit:"差分ビューと描画テスト"});
 add("Task","T-185","OBJ-021","計測ログの共通化","完了","Mio","12/21",{related:"OBJ-022"});
 add("Task","T-189","OBJ-021","大容量差分の再検証","未試行","Ren","12/23",{requires:["T-184","T-185"]});
 add("Task","T-190","OBJ-021","公開判断の材料を整理","未試行","Yuki","12/24",{requires:["T-189"]});
 add("Milestone","v1.9",null,"チーム間での共有","計画中","Yuki","",{goal:"共有先でも差分を迷わず照合できる。",scope:"共有用の計測と表示",exclude:"公開先の追加"});
 add("Objective","OBJ-023","v1.9","共有時の表示を改善","未開始","Kai","",{goal:"共有した変更箇所を同じ位置で開けるようにする。",criteria:"共有時の選択位置が一致する"});
 add("Task","T-201","OBJ-023","共有用の計測設定","未試行","Kai","12/23");
 add("Task","T-202","OBJ-023","共有画面の描画検証","未試行","Mio","12/27",{requires:["T-201"]});
 add("Milestone","Pilot",null,"試験導入の準備","計画中","Ren","",{goal:"試験参加者が自分で初期設定を完了できる。",scope:"導入手順",exclude:"外部公開"});
 add("Objective","OBJ-024","Pilot","導入手順を整える","未開始","Ren","",{criteria:"初回の導入手順を独力で完了"});
 add("Objective","OBJ-022",null,"レビュー通知を整理","調停終了","Kai","",{criteria:"全経路で重複通知がない",goal:"確認依頼を一度だけ届ける。"});
 add("Task","T-192","OBJ-022","通知の重複を除外","完了","Kai","12/18");
 add("Task","T-203",null,"依存関係の棚卸し","未試行","Kai","12/25",{criteria:"依存先と版を一覧に記録"});
 // 起動画面によらず、同一の計画と所属を返す。各タブは操作用に独立した行を持つ。
 const group=(id,name,owner,items)=>{
  rows.push({id,kind:"Objective",parent:"v1.8",name,owner,due:"12/24",requires:[],
   state:items.every(x=>x[1]==="完了")?"調停終了":"進行中",criteria:name+"の受入記録を確認"});
  items.forEach(([title,state,key],i)=>rows.push({id:key,
   kind:"Task",parent:id,name:title,owner,state,requires:[],due:i<5?"12/22":"12/24"}));
 };
 group("OBJ-019","レビュー履歴の検索を改善","Mio",[["索引更新","完了","T-210"],["権限別検索","完了","T-211"],["期間指定","完了","T-212"],["作者指定","完了","T-213"],["検索語の強調","完了","T-214"],["並べ替え","完了","T-215"],["履歴の再取得","完了","T-216"],["検索性能の測定","完了","T-217"]]);
 group("OBJ-025","差分の共有リンクを整備","Ren",[
  ["共有範囲の確認","完了","T-218"],["対象の固定","完了","T-219"],["リンク発行","完了","T-220"],["説明の追加","完了","T-221"],["期限指定","完了","T-222"],
  ["権限照合","実行中","T-223"],["表示検証","実行中","T-224"],["委任範囲の確認","判断待ち","T-225"],["接続先の検証","実行阻害","T-226"],["共有手順の確認","未試行","T-227"]]);
 group("OBJ-026","リリース手順を自動化","Kai",[
  ["配布条件の整理","完了","T-228"],["識別子の確認","完了","T-229"],["署名確認","完了","T-230"],["配布物照合","実行中","T-231"],["手順の検証","実行中","T-232"],["手順の共有","未試行","T-233"]]);
 const get=id=>rows.find(r=>r.id===id);
 if(sampleKey==="load"){
   get("T-201").requires=["T-190"];
   add("Milestone","Load",null,"件数と表示範囲の確認","計画中","Ren","");
   add("Objective","OBJ-900","Load","環境ごとの互換性を評価","進行中","Ren","");
   for(let i=1;i<=1000;i++)add("Task","L-"+i,"OBJ-900",
    i===998?"複数のチームと協力して画面の読み上げ順とキーボード操作の互換性を評価し、確認した環境ごとの差を整理する":"環境 "+i+" の照合",
    i===998?"判断待ち":i%3?"完了":"未試行","Ren","");
 }
 if(sampleKey==="waiting")get("OBJ-023").state="待機中";
 const running=sampleKey==="running";
 if(running){
   get("OBJ-021").state="進行中";
   get("T-185").state="実行中";
   get("T-184").state="未試行";
 }
 return {rows,dataset:sampleKey,running,rev:1,answer:"",phase:"open",cancel:false};
}
