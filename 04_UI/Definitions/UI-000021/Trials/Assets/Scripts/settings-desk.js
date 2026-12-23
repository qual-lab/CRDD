// 設定の編集はタブ内の標本のみ。実行中の選択・ファイル・利用権限は変更しない。
function createSettingsDesk({h,B,row,line,select,input,msg,confirm,redraw,access,dialog,close}){
 const tabs={general:"一般",ai:"AI選択",tools:"ツール",network:"ネットワーク"};
 const roles={executor:"実行担当",independent_reviewer:"独立レビュー担当"};
 // task 用カタログの抜粋。サービスの利用可否とは別。
 const models={codex:["gpt-6.1-sol","gpt-5.5"],claude:["claude-opus-5-5","opus"]};
 const levels={low:"低",medium:"中",high:"高"};
 const preset=(model,effort="high")=>({provider:"codex",model,effort});
 function sample(){
  return {roleDefaults:{executor:preset("gpt-6.1-sol"),independent_reviewer:preset("gpt-6.1-sol","medium")},
   workTypes:{design:{label:"設計"},coding:{label:"コーディング"},docs:{label:"ドキュメント修正"}},
   overrides:{executor:{design:preset("gpt-5.5"),coding:preset("gpt-5.5")},independent_reviewer:{design:{provider:"claude",model:"claude-opus-5-5",effort:"medium"}}}};
 }
 const blank=()=>({roleDefaults:{},workTypes:{},overrides:{}});
 const validKey=k=>/^[a-z0-9][a-z0-9._-]*$/.test(k)&&!Object.hasOwn(Object.prototype,k);
 const record=x=>x&&typeof x==="object"&&!Array.isArray(x);
 const only=(x,allowed)=>record(x)&&Object.keys(x).every(k=>Object.hasOwn(allowed,k));
 function invalid(c){
  if(!only(c,blank())||!only(c.roleDefaults,roles)||!record(c.workTypes)||!only(c.overrides,roles))return "roleDefaults、workTypes、overrides と役割名を確認してください。";
  for(const [k,v] of Object.entries(c.workTypes)){
   if(!validKey(k)||!only(v,{label:true})||typeof v.label!=="string"||!v.label.trim())return "分類のIDまたは名前を確認してください。";
  }
  for(const [k,label] of Object.entries(roles)){
   const choices=c.overrides[k];
   if(choices!==undefined&&!only(choices,c.workTypes))return label+"：未登録の分類を指定しています。";
   for(const [id,x] of [["",c.roleDefaults[k]],...Object.entries(choices||{})]){
    if(!only(x,preset(""))||!Object.hasOwn(models,x.provider)||!models[x.provider].includes(x.model)||!Object.hasOwn(levels,x.effort)||[x.provider,x.model,x.effort].some(v=>typeof v!=="string"))
     return label+"（"+(id||"既定値")+"）：提供元・モデル・推論の強さを対応する組で指定してください。";
   }
  }
 }
 const store=new Map();
 let tab="ai",key="coding",repo,base,draft,problem="",data="normal",net="normal";
 const overridesBeforeReset=new Map();
 const dirty=()=>!!draft&&changed()>0;
 function load(){
  overridesBeforeReset.clear();repo=s.repo;problem="";
  const saved=data==="missing"?blank():store.get(repo)??sample();
  draft=structuredClone(saved);base=JSON.stringify(saved);
  if(key&&!Object.hasOwn(draft.workTypes,key))key=Object.keys(draft.workTypes)[0]||"";
 }
 function context(){
  if(repo!==s.repo)load();
  return tabs;
 }
 function chooseTab(id){tab=id;problem="";if(tab==="ai")load()}
 const options=arr=>Object.fromEntries(arr.map(x=>[x,x]));
 const describe=x=>x?.model&&x.effort?[x.provider,x.model,levels[x.effort]].map(h).join("　/　"):"未設定";
 function fields(role,id=""){
  const x=(id?draft.overrides[role]?.[id]:draft.roleDefaults[role])||{};
  const field=(attr,label,opts)=>select(["choice",role,id,attr].join(":"),label,{"":"未設定",...opts},x[attr]||"",!access().write||!!problem);
  return '<div class="ac-fields">'+field("provider","提供元",options(Object.keys(models)))+
   field("model","モデル",options(models[x.provider]||[]))+field("effort","推論の強さ",levels)+'</div>';
 }
 function left(){
  const read=!access().write||!!problem;
  function entry(id,label){
   const cells=Object.keys(roles).map(role=>{
    const value=id?draft.overrides[role]?.[id]:draft.roleDefaults[role];
    const inherited=id&&!value;
    const model=(value||draft.roleDefaults[role])?.model;
    return '<span'+(inherited?' class="ac-inherit" title="リポジトリ既定値を継承"':'')+'>'+(inherited?'<span aria-label="継承">↳ </span>':'')+h(model||"未設定")+'</span>';
   });
   return B("class:"+id,"<strong>"+(changes().some(c=>c.id===id)?'<span class="ac-dirty" title="未保存" aria-label="未保存">● </span>':"")+h(label)+"</strong>"+cells.join(""),"ac-item"+(id===key?" on":""));
  }
  return '<small>↳ リポジトリ既定値を継承　／　● 未保存</small><div class="ac-columns"><b>設定対象</b><b>実行担当</b><b>独立レビュー担当</b></div>'+
   '<div class="ac-list">'+entry("","リポジトリ既定値")+
   row('<h3>作業分類</h3>',access().write?creationButton("category",read):"")+
   Object.entries(draft.workTypes).map(([id,item])=>entry(id,item.label)).join("")+'</div>'+
   B("json","JSONで詳細を"+(read?"表示":"編集"),"ac-text");
 }
 function right(){
  const read=!access().write||!!problem,item=draft.workTypes[key];
  return (dirty()?'<details open class="draft-summary"><summary>保存する変更 · '+changed()+'件</summary>'+confirmation(repo)+'</details>':"")+row('<h2>'+(item?h(item.label)+' <small>'+h(key)+'</small>':"リポジトリ既定値")+'</h2>',
   item&&access().write?B("rename","名称変更","",read)+B("removeClass","分類を削除","danger",read):"")+
   '<section><h3>'+(dirty()?"保存後の構成（未保存のプレビュー）":"適用される構成")+'</h3>'+
   Object.entries(roles).map(([r,label])=>{
    const x=item&&draft.overrides[r]?.[key];
    return line(label,describe(x||draft.roleDefaults[r])+"　<small>"+(x?"個別設定":"既定値")+"</small>");
   }).join("")+'<p>実行時に個別指定がない場合に使用します。保存後の新しい実行だけが対象です。</p></section>'+
   Object.entries(roles).map(([r,label])=>{
    const own=item&&draft.overrides[r]?.[key];
    return '<section>'+row('<h3>'+label+'</h3>',item&&access().write?B("override:"+r,own?"既定値に戻す":overridesBeforeReset.has(key+":"+r)?"個別設定を復元":"個別設定","",read):"")+
      (!item||own?fields(r,key):'<p>↳ リポジトリ既定値　'+describe(draft.roleDefaults[r])+'</p>')+'</section>';
   }).join("")+'<small>提供元・モデル・推論の強さは一組です。候補は抜粋で、認証・利用枠は未確認です。</small>';
 }
 function changes(){
  const old=JSON.parse(base),out=[];
  for(const id of new Set(["",...Object.keys(old.workTypes),...Object.keys(draft.workTypes)])){
   const name=id?(draft.workTypes[id]||old.workTypes[id]).label:"リポジトリ既定値";
   if(id&&JSON.stringify(old.workTypes[id])!==JSON.stringify(draft.workTypes[id]))
    out.push({id,name,role:"作業分類",diff:[old,draft].map(x=>h(x.workTypes[id]?.label||"なし"))});
   for(const [key,role] of Object.entries(roles)){
    const values=[old,draft].map(x=>id?x.overrides[key]?.[id]:x.roleDefaults[key]);
    if(JSON.stringify(values[0])===JSON.stringify(values[1]))continue;
    const diff=[old,draft].map((x,i)=>id&&!x.workTypes[id]?"分類なし":
     (!id?"既定値":values[i]?"個別指定":"既定値を継承")+"："+describe(values[i]||x.roleDefaults[key]));
    const inherited=id?[]:Object.keys(draft.workTypes).filter(k=>old.workTypes[k]&&!old.overrides[key]?.[k]&&!draft.overrides[key]?.[k]).map(k=>draft.workTypes[k].label);
    out.push({id,name,role,diff,inherited});
   }
  }
  return out;
 }
 const changed=()=>changes().length;
 function confirmation(owner){
  const list=changes();
  return line("リポジトリ",h(owner))+line("直接変更",list.length+"件")+
   list.map(x=>'<section><strong>'+h(x.name)+" · "+x.role+"</strong>"+line("変更前",x.diff[0])+line("変更後",x.diff[1])+
    (x.inherited?.length?line("継承による波及",x.inherited.map(h).join("、")):"")+"</section>").join("")+
   "<p>保存後の新規実行に適用します。進行中の実行は変わりません。</p>";
 }
 function single(){
  if(tab==="general")return '<h2>リポジトリの識別情報</h2>'+line("プロジェクトID",h(s.repo.toLowerCase()+"-project"))+line("リポジトリID",h(s.repo))+line("役割","primary")+'<p>登録先の定義から読み取る値です。</p>';
  if(tab==="tools")return '<h2>実行情報</h2>'+line("履歴保持期間","30 日")+'<section><h2>実行調整</h2>'+line("履歴保持期間","30 日")+line("独立レビューの是正・再レビュー上限","3 回")+line("技術記録の保持期間","14 日")+'</section>';
  return '<h2>外部通信の追加許可先</h2><p>このリポジトリの隔離実行が対象です。提供元の必須接続先とは別に扱います。</p>'+
    (net==="error"?msg("取得できません。接続を確認して再取得してください。"):
     net==="empty"?emptyList("追加の許可先はありません。"):net==="none"?msg("未設定のため既定の追加先を使用します。")+["registry.npmjs.org","pypi.org","files.pythonhosted.org"].map(h=>line("既定",h)).join(""):line("許可ホスト","packages.example.invalid"));
 }
 function build(panes){
  context();
  const can=access();
  if(!can.read)return msg("設定を表示できません。操作権限と接続を確認してください。");
  if(tab!=="ai")return '<div class="ac-single"><small>読み取り専用</small>'+single()+'</div>';
  if(data==="failed")return msg("AI設定を取得できません。未設定かどうかは不明です。");
  const alert=problem?msg(problem):!can.write?msg("閲覧のみ。保存には編集権限が必要です。"):data==="missing"?msg("未設定です。両方の役割に既定値を指定してください。"):"";
  const actions=(can.write?B("discard","変更を破棄","danger",!dirty())+B("save","保存","primary",!dirty()||readOnly()||draftGuard.editing()):dirty()?B("discard","変更を破棄","danger"):"");
  return alert+panes(left(),right())+'<footer class="ac-save">'+row('<span class="ac-state" role="status">'+(dirty()?"未保存 "+changed()+" 件":"変更なし")+'</span>',actions)+'</footer>';
 }
 function readOnly(){return !access().write||!!problem||data==="failed"}
 function change([,role,id,field],value){
  if(readOnly())return;
  const obj=id?draft.overrides[role]:draft.roleDefaults,k=id||role;
  const x=obj[k]??={};x[field]=value;
  if(field==="provider"){delete x.model;delete x.effort}
  if(field==="model")delete x.effort;
  redraw();
 }
 function save(next){
  const error=invalid(draft);
  if(error||readOnly()||repo!==s.repo)return dialog("保存できません",h(error||"対象と権限、保存結果を確認してください。"));
  const owner=repo;
  {
   if(owner!==s.repo||readOnly())return redraw("対象か権限が変わりました。保存していません。");
   if(data==="conflict"||data==="unknown"){
    problem=data==="conflict"?"他の変更と競合しました。再取得して確認してください。":"保存結果が不明です。再送せず、再取得して確認してください。";
    return redraw();
   }
   store.set(owner,structuredClone(draft));data="normal";load();redraw("保存した設定を確認しました。");next?.();
  }
 }
 function guard(next){
  if(!dirty())return next();
  draftGuard.ask("AI設定の変更を破棄しますか？",repo+" の未保存の変更 "+changed()+" 件をすべて破棄します。保存済みの設定と進行中の実行は変わりません。",()=>{
   load();redraw();next();
  });
 }
 function act(k,id,detail){
  if(k==="discard")return guard(()=>redraw("変更を破棄しました。"));
  if(k==="save")return draftGuard.editing()?undefined:save();
  if(k==="refresh"){
   if(tab==="ai"&&(dirty()||draftGuard.editing()))return redraw("入力を維持しています。保存または破棄してから更新してください。");
   if(tab==="ai"){data="normal";load()}
   if(tab==="network")net="normal";
   return redraw("設定を更新しました。");
  }
  if(k==="class"){key=id;return detail()}
  if(k==="json"||k==="addClass"||k==="rename"){
   const json=k==="json",add=k==="addClass",read=readOnly(),owner=repo,target=key;
   if(read&&!json)return;
   const title=json?"AI設定のJSON":add?"作業分類を追加":"分類名を変更";
   const form=json?'<textarea spellcheck="false" aria-label="AI設定のJSON" '+(read?"readonly":"")+'>'+h(JSON.stringify(draft,null,2))+'</textarea>':
     (add?input("code","分類ID（半角英小文字・数字等）",""):"")+input("label","分類名",add?"":draft.workTypes[key].label);
   const node=draftGuard.start({
    title,detail:owner+"　"+(json?"未反映のJSON":"入力中の分類情報")+"だけを破棄します。反映済みの下書きと保存済みの設定は残ります。",
    html:row("<strong>"+title+"</strong>",'<button data-cancel>'+(read?"閉じる":"キャンセル")+'</button>'+(read?"":'<button data-apply>反映</button>'))+'<div role="alert"></div>'+form,
    place(node){
     if(!access().read||repo!==owner||key!==target||!read&&!access().write)return false;
     const list=$(".ac-list"),body=$(".ac-body");
     if(!body||!list)return false;
     if(json)body.replaceChildren(node);
     else if(add)list.querySelector("[data-ac=addClass]").parentElement.parentElement.after(node);
     else list.querySelector(".ac-item.on").after(node);
     return true;
    },
    save(node){
     if(readOnly()||owner!==repo||key!==target)return "対象と編集権限を確認してください。";
     if(json){
      let value;
      try{value=JSON.parse(node.querySelector("textarea").value)}catch{return "JSONの構文を確認してください。"}
      const error=invalid(value);if(error)return error;
      overridesBeforeReset.clear();draft=value;if(!Object.hasOwn(value.workTypes,key))key=Object.keys(value.workTypes)[0]||"";
     }else{
      const code=add?node.querySelector("#code").value.trim():key,label=node.querySelector("#label").value.trim();
      if(!validKey(code)||add&&Object.hasOwn(draft.workTypes,code)||!label)return "未使用の分類IDと分類名を指定してください。";
      key=code;draft.workTypes[key]={label};
     }
     draftGuard.end();redraw("入力を反映しました。保存はまだです。");
    },cancel:()=>redraw()
   });
   node.classList.add(json?"ai-json":"ai-name");
   detail(json?"detail":"list");
   return;
  }
  if(readOnly())return;
  if(k==="removeClass")return confirm("分類を削除",h(draft.workTypes[key].label)+" と以下の個別設定を削除します。保存前なら設定全体を破棄して戻せます。"+Object.entries(roles).map(([r,label])=>line(label,(draft.overrides[r]?.[key]?describe(draft.overrides[r][key]):"個別設定なし")+" → 既定値 "+describe(draft.roleDefaults[r]))).join(""),"削除",()=>{
   for(const id of Object.keys(roles))overridesBeforeReset.delete(key+":"+id);
   delete draft.workTypes[key];for(const r of Object.values(draft.overrides))delete r[key];
   key=Object.keys(draft.workTypes)[0]||"";redraw();
  });
  if(k==="override"&&key&&Object.hasOwn(draft.workTypes,key)){
   const group=draft.overrides[id]??={};
   if(group[key]){
    overridesBeforeReset.set(key+":"+id,group[key]);
    delete group[key];
   }else group[key]=overridesBeforeReset.get(key+":"+id)??{...draft.roleDefaults[id]};
   redraw();
  }
 }
 const needsReload=v=>["failed","missing"].includes(v)||!!problem||data==="missing";
 return {capture:()=>({tab,key}),resume(v){
   context();tab=v.tab;
   if(Object.hasOwn(draft.workTypes,v.key))key=v.key;
  },context,build,chooseTab,change,act,guard,dirty,needsReload,get tab(){return tab},
  trialValues:()=>({config:data,net}),
  scenario(k,v){if(k==="net")net=v;
   else{const reload=needsReload(v);data=v;if(reload)load()}},
  reset(){store.clear();tab="ai";key="coding";repo=draft=undefined;data=net="normal";problem=""}};
}
