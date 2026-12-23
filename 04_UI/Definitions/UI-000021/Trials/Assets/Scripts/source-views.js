// D案の模擬データ。作業ツリー・追跡先とは別に、共通祖先とHEADの差を保持する。
function createSourceViews({B,h,has,bar,gap,body,search,line,can,blocked,refusal,redraw,problem,context,ws,view,data}){
 function snapshot(w){
  const delta=w.id!=="ui-perf"?{}:beforeMeasurement?{[commitPaths(0)[0]]:changes[0][0]}:{
   "src/diff/render.ts":["view.append(lines);","const chunk = 200;\nview.append(lines.slice(0, chunk));\nif (lines.length > chunk) {\n  appendNextChunk(view, lines, chunk);\n}"],
   "src/diff/chunk.ts":["","export function next(lines, offset) {\n  return lines.slice(offset, offset + 200);\n}"],
   "src/preview/render.ts":["paint(rows);","paint(visibleRows(rows));"],
   "src/work/work-views.ts":["render(list);","render(filter(list));\nrestoreSelection();"],
   "tests/initial.spec.ts":["expect(count).toBe(5000);","expect(count).toBe(200);"],
   "src/diff/legacy.ts":["export const eager = true;",""]
  };
  const kinds={"src/diff/chunk.ts":"A","src/diff/legacy.ts":"D"};
  const deltaKinds=Object.fromEntries(Object.keys(delta).map(p=>[p,kinds[p]||"M"]));
  return {delta,deltaKinds,review:Object.keys(delta),base:w.id==="ui-perf"?"4a92f10":w.id==="docs"?"f81acb2":null,
   tracking:({direct:"origin/main","ui-perf":"origin/feature/ui-perf",docs:"origin/docs"})[w.id],
   ignore:["**/node_modules/","/40_Develop/platform-access/target/"]};
 }
 function advance(d,patch,kinds){
  for(const [path,[prev,next]] of Object.entries(patch)){
   const base=d.delta[path]?.[0]??prev;
   if(base===next){delete d.delta[path];delete d.deltaKinds[path]}
   else{
    d.delta[path]=[base,next];
    if(d.deltaKinds[path]!=="A")d.deltaKinds[path]=kinds[path];
   }
  }
  d.review=Object.keys(d.delta);
 }
 function unavailable(){
  if(["拒否","権限不足"].includes(problem()))return "閲覧権限がありません。";
  if(problem()==="取得不能"||is("offline")||is("unknown"))return "取得失敗 · 接続と権限を確認して更新してください。";
  return "";
 }
 function reviewError(d){
  if(ws().kind==="Direct")return "Isolation を選択すると Direct との共通祖先から比較できます。";
  return unavailable()||(!d.base||problem()==="共通祖先なし"?"比較元を確定できません。共通祖先が一意に取得できません。":"");
 }
 function comparison(d){
  const error=reviewError(d);
  return bar(icon("git"),"<b>比較元</b>",error?"未確定":"Direct との共通祖先 <code>"+d.base+"</code> → <b>"+h(ws().branch)+"</b> <code>"+h(ws().head)+"</code>",gap,"コミット済みの変更のみ",B("tab:tree","未コミットは作業ツリーへ","link"));
 }
 const {folds}=sourceButtons(B);
 // 標準区画の一覧と行番号は提案例。使用中のリポジトリを参照しない。
 const standard=["!/.crdd/","/.crdd/*","/.crdd-tmp/","/.env","/.env-crdd","!/.crdd/config/","/.crdd/config/*",
  ...["repository-manifest","ai-selection","execution-intelligence","coordinator","mcp-server"].map(name=>"!/.crdd/config/"+name+".json")];
 const origins=["利用者設定","CRDD標準"];
 const lock=icon("lock",15)+" 読み取り専用";
 const failure=()=>unavailable()||(problem()==="管理区画不備"?"管理区画が不正です。設定を読み取れません。":"");
 const deny=()=>failure()||blocked()||refusal(true)||(!can()?"変更権限がありません。":["一部反映","結果不明"].includes(problem())?"反映可否を確認できません。":"");
 function rules(d){
  return [d.ignore,standard].flatMap((list,kind)=>list.map((raw,i)=>({kind,raw,key:kind+":"+i,line:(kind?d.ignore.length+6:2)+i})));
 }
 function validate(raw){
  if(!raw.trim()||raw.length>4096||/^#|[\x00-\x1f\x7f]/.test(raw))return "コメント・空行・制御文字を除いた4096文字以内の規則を入力してください。";
  if(raw.startsWith("!")){
   const path=raw.slice(1),first=/^\/?([A-Za-z0-9._-]+)(?:\/|$)/.exec(path)?.[1];
   if(!first||!path.startsWith("/")&&!path.replace(/\/$/,"").includes("/")||/^\.(?:\.?|crdd|crdd-tmp|git)$/i.test(first)||first.endsWith("."))return "内部の保護対象を再包含しないことが確認できません。";
  }
 }
 // 単純な固定パス・名前・単一セグメントの * だけを模擬。未対応の規則は否定判定にしない。
 function parse(raw){
  const value=raw.replace(/^!/,""),folder=value.endsWith("/"),path=value.replace(/\/$/,"");
  const any=path.startsWith("**/")||!path.includes("/");
  const pattern=path.replace(/^(?:\*\*)?\//,"");
  if(!pattern||(pattern.match(/\*/g)||[]).length>1||/[^\p{L}\p{N}._*/-]/u.test(pattern)||pattern.includes("**")||any&&pattern.includes("/"))return null;
  const match=new RegExp("^"+pattern.replaceAll(".","\\.").replaceAll("*","[^/]*")+"$");
  return {folder,any,pattern,match};
 }
 function judge(path,list){
  const parts=path.split("/");
  if(path.length>4096||/^(?:[:/]|[A-Za-z]:)|[\\\x00-\x1f\x7f]/.test(path)||parts.some(x=>!x||x==="."||x===".."))return "判定不能 · 直下からの相対ファイルパスを入力してください。";
  const compiled=list.map(r=>({...r,test:parse(r.raw)}));
  if(compiled.some(r=>!r.test))return "判定不能 · この規則には実際の照合結果が必要です。";
  for(let i=0;i<parts.length;i++){
   const name=parts.slice(0,i+1).join("/"),parent=i<parts.length-1;
   const found=compiled.findLast(({test:t})=>(parent||!t.folder)&&t.match.test(t.any?parts[i]:name));
   const excluded=found&&!found.raw.startsWith("!");
   if(excluded||!parent)return "<b>"+(excluded?"除外対象です":found?"再包含されます":"除外されません")+"</b>"+
    (parent?"<p>親フォルダ "+h(name)+"/ が除外されています。</p>":"")+
    (found?line("適用ルール","<code>"+h(found.raw)+"</code>　"+origins[found.kind]+" · "+found.line+" 行目"):line("適用ルール","一致なし"));
  }
 }
 function ignoreBar(v){
  return bar(icon("git"),h(ws().branch)," / .gitignore",gap,can()?creationButton("pattern",deny()):"閲覧のみ");
 }
 function ignore(v,d){
  const list=rules(d),selected=list.find(r=>r.key===v.rule)??list[0],error=failure();
  const left=bar(search("query","パターンを検索"),v.query?B("clearQuery","解除","link"):"",folds("ruleGroups"))+
   body("rules",error?emptyList(error):origins.map((name,i)=>{
    const group=list.filter(r=>r.kind===i),visible=group.filter(r=>has(r.raw,v.query)),open=!v.fold.includes(i);
    return B("group:"+i,icon(open?"down":"right",15)+"<b>"+name+"</b> "+(v.query?visible.length+" / ":"")+group.length+gap+(i?lock:""),"rx-row rule-group").replace("<button ",'<button aria-expanded="'+open+'" ')+
     (!open?"":visible.map(r=>B("rule:"+r.key,"<code>"+h(r.raw)+"</code>","rx-row rule-item"+(r===selected?" on":"")).replace("<button ",'<button aria-pressed="'+(r===selected)+'" ')).join("")||'<p class="rule-empty">'+(group.length?"一致する設定はありません":"利用者設定はありません")+'</p>');
   }).join(""));
  const head=bar("<b>パターン詳細</b>",gap);
  if(error)return [left,head+body("ruleDetail",emptyList("判定不能 · "+error))];
  const {raw,kind}=selected,t=parse(raw);
  const add=v.addRule?'<section><label>利用者設定に追加<input data-rule="pattern" placeholder="例：/build/" value="'+h(v.pattern)+'"></label>'+bar(B("cancelRule","閉じる"),B("saveRule","追加","primary",deny()))+(v.ruleError?'<p role="alert">'+h(v.ruleError)+'</p>':"")+"</section>":"";
  return [left,head+body("ruleDetail",'<div class="rules-detail">'+add+'<section>'+
   bar("<strong><code>"+h(raw)+"</code></strong>",gap,kind?lock:can()?B("deleteRule:"+selected.key,"削除","danger",deny()):"閲覧のみ")+
   line("設定元",origins[kind]+"　.gitignore　"+selected.line+" 行目")+
   line("対象",t?(t.any?"すべての階層の ":"直下の ")+h(t.pattern)+(t.folder?" フォルダ配下":" に一致する項目"):"記述を参照してください")+
   line("動作",raw.startsWith("!")?"再包含する（親フォルダの除外を優先）":"除外する")+
   '</section><section><h3>パスの除外判定</h3><p>リポジトリ直下からの相対パスを、全ルールで判定します。</p>'+
   bar('<input aria-label="相対パス" data-rule="path" value="'+h(v.checkPath)+'" placeholder="例：web/node_modules/vite/package.json">',B("checkPath","判定する","primary"))+
   (v.checked?'<div class="rule-result" role="status">'+judge(v.checkPath,list)+'</div>':"")+'</section></div>')];
 }
 function act(k,id,v,d){
  const reveal=()=>{v.phone=1;v.hideDetail=false;v.pos.ruleDetail=[0,0]};
  if(k==="ruleGroups")v.fold=id==="0"?[]:[0,1];
  if(k==="group")toggleGroup(+id);
  function toggleGroup(i){v.fold=v.fold.includes(i)?v.fold.filter(x=>x!==i):[...v.fold,i]}
  if(k==="rule"){v.rule=id;reveal()}
  if(k==="checkPath")v.checked=true;
  if(k==="addRule"){v.addRule=true;reveal()}
  if(k==="cancelRule")v.addRule=false;
  if(k==="saveRule"){
   const raw=v.pattern||"";
   v.ruleError=deny()||validate(raw)||(d.ignore.includes(raw)?"同じパターンが登録済みです。":"");
   if(!v.ruleError){
    d.ignore.push(raw);v.rule="0:"+(d.ignore.length-1);v.pattern="";v.addRule=false;
    if(v.fold.includes(0))toggleGroup(0);
    v.query="";redraw("利用者設定に追加しました。");
    app.querySelector(".rule-item.on")?.scrollIntoView({block:"nearest"});return;
   }
  }
  if(k==="deleteRule"){
   const item=rules(d).find(r=>r.key===id&&!r.kind);
   if(!item||deny())return;
   const target=context();
   return draftGuard.ask("除外パターンを削除しますか？",item.raw+" を利用者設定から削除します。ファイルと標準設定は残ります。",()=>{
    if(context()!==target||data()!==d||view()!==v||deny()||d.ignore[+id.slice(2)]!==item.raw)return redraw("削除を保留しました。権限と対象を確認してください。");
    d.ignore=d.ignore.filter(raw=>raw!==item.raw);v.rule=null;redraw("利用者設定から削除しました。");
   },"削除する");
  }
  redraw("");
  if(k==="addRule")app.querySelector('[data-rule="pattern"]')?.focus();
 }
 return {snapshot,advance,folds,reviewError,comparison,ignoreBar,ignore,act};
}
