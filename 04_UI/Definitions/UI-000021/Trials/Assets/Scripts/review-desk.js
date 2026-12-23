// D案専用。入力・変更・再照会はこのタブの模擬データに限定する。
window.reviewDesk=(()=>{
 const q=t=>app.querySelector(t), all=t=>[...app.querySelectorAll(t)];
 const h=buttonEscape;
 const B=sourceButton(h);
 const sel=(id,opts,v)=>'<select data-val="'+id+'" aria-label="'+h(id)+'">'+Object.entries(opts).map(([key,x])=>'<option value="'+h(key)+'" '+(v===key?'selected':'')+'>'+h(x)+'</option>').join("")+'</select>';
 const search=(key,title)=>listSearch(title,view()[key],key);
 const line=(label,val)=>'<div class="rx-pair"><small>'+label+'</small><span>'+val+'</span></div>';
 const buttons=sourceButtons(B);
 const bar=(...parts)=>'<div class="rx-bar">'+parts.join("")+'</div>';
 const gap='<span class="spacer"></span>';
 const body=(key,html,cls="")=>'<div class="rx-scroll '+cls+'" tabindex="0" data-posx="'+key+'">'+(html||emptyList(key==="tree"?"読み込んだ範囲に該当するファイルはありません":"条件に一致する項目はありません"))+'</div>';
 const input=(title,k,v="",placeholder="")=>'<label>'+title+'<input autocomplete="off" data-field="'+k+'" value="'+h(v)+'" placeholder="'+h(placeholder)+'"></label>';
 const val=k=>q('[data-field="'+k+'"]')?.value??"";
 const check=(id,title)=>'<label><input type="checkbox" data-field="'+id+'">'+title+'</label>';
 const has=(str,term)=>str.toLowerCase().includes(term.trim().toLowerCase());
 const fileName=f=>f.split("/").at(-1);
 const opt=(list)=>Object.fromEntries(list.map(x=>[x,x]));
 const warning=x=>'<p class="rx-call">'+x+'</p>';
 const blocked=()=>is("offline")?"接続後に再照会してください":is("unknown")?"更新してください":problem==="操作中"?"操作完了後に再照会してください":"";
 const can=()=>!is("read")&&repo()?.write;
 const pages={topics:names.topics,actions:actionItemsLabel,meet:names.meet,repos:"リポジトリ管理",spaces:"ワークスペース管理",files:names.files,git:names.git};
 const space=(id,name,branch,head,count=0,lock="")=>({id,name,branch,head,kind:id==="direct"?"Direct":"Isolation",count,lock});
 const repository=(id,name,access=true)=>({id,name,access,write:access,path:"/srv/git/"+id,spaces:[space("direct","メイン","main","f81acb2")]});
 function seeds(){
  if(sampleKey==="no-repos")return [];
  if(sampleKey==="admin-only")return [repository("Atlas","Atlas Review",false),repository("Orbit","Orbit Notes",false),repository("Archive","Design Archive",false)];
  const a=repository("Atlas","Atlas Review");
  a.spaces[0].lock="実行中";
  a.spaces.push(space("ui-perf","ui-perf","feature/ui-perf",commits[0][0],0,"実行中"),space("docs","docs-rev","docs","3afe215",4,"実行中"),space("scratch","調査メモ","research","51d7861",2),space("hold","受入準備","prepare","510dfaf",0,"調停中"),space("lab","QA Lab","qa","9ba450d",0,"受付済み"),space("retry","Recovery","fix","fb321c0",0,"削除中断"));
  return [a,repository("Orbit","Orbit Notes"),repository("Archive","Design Archive",false)];
 }
 let repos,views,stores,note,problem,revision,confirmAction,seq,menu,prev;
 const findRepo=id=>repos.find(x=>x.id===id),repo=()=>findRepo(s.repo),ws=()=>repo()?.spaces.find(x=>x.id===s.space);
 const context=()=>s.repo+"/"+s.space;
 const active=()=>Object.hasOwn(pages,s.page);
 const admin=()=>["repos","spaces"].includes(s.page);
 const repoAllowed=()=>!is("read")&&(window.accessDesk?.canManageRepo()??true);
 const repoReady=()=>repoAllowed()&&(window.accessDesk?.repoVerified()??true);
 const data=()=>stores[context()]??=gitData(ws());
 const view=()=>views[context()+":"+s.page]??=newView();
 function reset(){
  repos=seeds();journal.reset();views={};stores={};seq=0;revision=0;problem="通常";note="";menu=null;prev=null;confirmAction=null;
 }
 const source=createSourceViews({B,h,has,bar,gap,body,search,line,can,blocked,refusal,redraw,problem:()=>problem,context,ws,view,data});
 const journal=createTopicDesk({saveEntry,B,bar,body,gap,h,search,line,input,val,ask,applyNow,opt,can,blocked,move,redraw,remember,view,showFile,
  context,problem:()=>problem,at:page=>views[context()+":"+page]??=newView(),restore:v=>{views[context()+":"+s.page]=v}});
 reset();
 function remember(){
  const root=q(".rx");
  if(!root)return;
  for(const el of all("[data-posx]"))if(el.clientHeight)prev.pos[el.dataset.posx]=[el.scrollLeft,el.scrollTop];
 }
 function move(page,opts={}){
  remember();menu=null;note="";
  navigate(page,opts);
 }
 function redraw(msg=note){
  remember();
  const v=view();
  if(/一部反映|結果不明|拒否|保留しました|取得を確認できません|コミットできません/.test(msg))v.warning=msg;
  note=msg;render();
 }
 function pickSpace(id,key,page="summary"){
  const r=findRepo(id);
  if(!r?.access||!r.spaces.some(w=>w.id===key))return;
  remember();workDesk.remember();deskHistory.reset();historySteps=[];note="";menu=null;
  Object.assign(s,{repo:id,space:key,page,tree:true,runId:null});
  render();
 }
 const namesOf=()=>[repo()?.id||"未選択",ws()?.name||"未選択"];
 function selectors(){
  if(managementSample)return repoAllowed()?B("menu:repo",icon("repo",16)+" リポジトリ "+icon("down",13),"rx-switch"):"";
  return ["repo","space"].map((k,i)=>'<div class="row selector">'+icon(i?"workspace":"repo")+B("menu:"+k,h(namesOf()[i])+icon("down",13),"rx-switch")+
    (i&&ws()?'<span class="wv-kind">'+ws().kind+'</span>':"")+'</div>').join("<i></i>");
 }
 function dropdown(k){
  menu=k;
  const owner=k==="repo",r=repo();
  const items=owner?repos.filter(x=>x.access):[...r?.spaces||[]].sort((a,b)=>Number(b.kind==="Direct")-Number(a.kind==="Direct"));
  const el=document.createElement("div");el.className="rx-pop";
  el.innerHTML=(!is("read")&&(window.accessDesk?.canManageRepo()??true)&&(owner||r)?B("manage:"+(owner?"repos":"spaces"),icon("settings",16)+(owner?"リポジトリを管理":"ワークスペースを管理")+gap+"›","rx-manage"):"")+
   items.map(x=>B("use:"+x.id,(s[k]===x.id?"✓ ":"")+h(owner?x.id:x.name)+gap+(owner?"":"<small>"+x.kind+"</small>"),s[k]===x.id?"on":"")).join("");
  const b=q('[data-r="menu:'+k+'"]'),box=b.getBoundingClientRect();
  app.append(el);el.style.left=Math.max(4,Math.min(box.x-16,innerWidth-el.offsetWidth-5))+"px";el.style.top=(q(".bar").getBoundingClientRect().bottom+2)+"px";
  el.querySelector("button")?.focus();
 }
 function closeMenu(){
  if(!menu)return;
  q(".rx-pop")?.remove();q('[data-r="menu:'+menu+'"]')?.focus();menu=null;
 }
 const problems=["通常","操作中","拒否","結果不明","一部反映","確認後に変更","追跡先未設定","連携不足","取込済み","競合","候補なし","取得不能","権限不足","共通祖先なし","変更レビュー0件","管理区画不備"];
 function refusal(write,changed=false){
  if(changed||write&&problem==="確認後に変更")return "対象または版が変わりました。最新状態を確認してやり直してください。";
  if(write&&["拒否","連携不足","取得不能","権限不足"].includes(problem))return "拒否 · "+problem+"。権限・連携と対象を確認してください。";
 }
 function written(){
  revision++;
  if(problem==="結果不明"){s.scenario="unknown";note="結果不明 · 再送せず一覧と反映先を照合してください。"}
 }
 function applyNow(fn){
  const reason=!can()?"変更権限がありません。":blocked()||refusal(true);
  if(reason)return redraw(reason);
  fn();written();redraw();
 }
 function saveEntry(fn,node){
  const reason=blocked()||refusal(true);
  if(reason)return reason;
  const result=fn();
  if(typeof result==="string")return result;
  written();
  if(is("unknown")){
   node.querySelector("[data-apply]").disabled=true;
   return note+" 入力を保持しています。更新してください。";
  }
  draftGuard.end();redraw("保存しました。");
  journal.reveal();
 }
 function ask(title,html,label,fn,{match="",tick="",write=true,valid=()=>true}={}){
  const stamp=revision,scope=context(),managementWrite=write&&admin();
  modal(title,'<div class="rx-form">'+html+(match?input("「"+h(match)+"」と完全一致で確定","match"):"")+(tick?check("tick",tick):"")+
    '<p role="alert"></p>'+bar(gap,B("cancel","キャンセル"),B("ok",h(label),match?"danger":"primary"))+'</div>');
  const button=q('[data-r=ok]');
  const ready=()=> !(write&&(is("read")||blocked()))&&(!match||val("match")===match)&&(!tick||q('[data-field=tick]').checked)&&valid();
  const sync=()=>{button.disabled=!ready();q(".rx-form [role=alert]").textContent=write?blocked():""};
  q(".rx-form").oninput=sync;sync();
  confirmAction=()=>{
   if(managementWrite&&(!admin()||!repoReady())){q(".rx-form [role=alert]").textContent="管理権限を確認してください。入力を保持しています。";return}
   if(!ready())return;
   const reason=refusal(write,scope!==context()||stamp!==revision);
   if(reason){q(".rx-form [role=alert]").textContent=reason;return}
   const result=fn();
   if(typeof result==="string"){q(".rx-form [role=alert]").textContent=result;return}
   if(write)written();
   if(write&&is("unknown")&&q(".rx-form textarea,.rx-form input:not([type=checkbox]):not([data-field=match])")){
    q(".rx-form [role=alert]").textContent=note+" 入力を保持しています。閉じた後に更新してください。";
    button.disabled=true;return;
   }
   q("dialog")?.close();
   redraw();
  };
 }
 function management(v){
  const root=s.page==="repos",r=repo();
  const list=root?repos:r?.spaces||[];
  const x=list.find(x=>x.id===v.selected)||(!v.selected&&list.find(x=>x.id===(root?s.repo:s.space)))||(!v.selected&&list[0]);
  if(x)v.selected=x.id;
  const visible=list.filter(t=>has(t.name+" "+t.id,v.query));
  const execution=t=>t.lock==="削除中断"?"なし":t.lock||"なし";
  const changeStatus=t=>{
   const db=stores[r.id+"/"+t.id]??=gitData(t);
   const count=new Set([...db.changes,...db.index,...db.conflicts]).size;
   return count?count+"件":"変更なし";
  };
  const using=t=>root?t===r:t===ws();
  const row=t=>{
   const name=icon(root?"repo":"workspace",16)+"<b>"+h(t.name)+"</b>"+(using(t)?"<small>● 使用中</small>":"");
   const cells=root?name+gap+"<small>qual-lab</small>"+(t.access?"利用可":managementSample?"閲覧権限なし":"未連携"):
    '<span class="rx-space-name">'+name+(t.lock==="削除中断"?"<small>削除中断</small>":"")+"</span><span>"+t.kind+"</span><span>"+execution(t)+"</span><span>"+changeStatus(t)+"</span>";
   return B("inspect:"+t.id,cells,"rx-row "+(root?"":"rx-space-row ")+(x===t?"on":""));
  };
  const left=bar(search("query",root?"名前・登録IDを検索":"ワークスペース名"),visible.length+" / "+list.length+" 件",gap,v.query?B("clearQuery","解除","link"):"")+
   (root?bar("名前",gap,"管理元　　利用状況"):'<div class="rx-space-head"><div class="rx-space-row"><span>名前</span><span>種別</span><span>実行状態</span><span>変更状態</span></div></div>')+
   body("admin",root&&!list.length?emptyList("登録済みのリポジトリはありません"):visible.map(row).join(""),root?"":"rx-spaces");
  const right=!x?emptyList(root&&!list.length?"「リポジトリを登録」から最初の登録を行います。":"対象がありません"):bar("<h2>"+h(x.name)+"</h2>",gap,
   !root?B("rename","表示名を変更","",blocked()):"",
   !using(x)&&(root?x:r).access?B("switch","ここに切り替える","primary",blocked()):"")+
   body("details",root?
    "<h3>登録情報</h3>"+line("登録ID",x.id)+line("管理元","qual-lab / "+x.id)+line("サーバー",h(x.path))+
    "<h3>自分の利用状況</h3>"+line("Gitホスト連携",(managementSample?accessDesk.linked():x.access)?"連携済み":"未連携")+line("内容の権限",x.write?"読み取り・書き込み":"読取不可")+
    "<h3>ワークスペース</h3>"+(x.access?line("Direct",h(x.spaces[0].name))+line("Isolation",x.spaces.length-1+" 件")+(using(x)?B("manageSpaces","ワークスペースを管理　→","link"):""):"内容の権限がありません。")+
    "<h3>登録解除</h3><p>CRDDの利用対象から外します。リポジトリ本体は残ります。</p>"+B("removeRepo","登録を解除…","danger",blocked()):
    "<h3>基本情報</h3>"+line("所属",r.id)+line("ワークスペースID",x.id)+line("種別",x.kind)+line("ブランチ",h(x.branch))+line("HEAD",x.head)+
    "<h3>作業状況</h3>"+line("実行状態",execution(x))+line("判断待ち",x.id==="ui-perf"?sample.rows.filter(t=>t.state==="判断待ち").length:"未取得")+line("変更状態",changeStatus(x))+
    (using(x)?bar(B("work",names.work+"で確認　↗","link"),B("git",names.git+"　↗","link")):"利用先を切り替えると作業を確認できます。")+
    (x.kind==="Direct"?"":"<h3>ワークスペースの削除</h3>"+(x.lock&&x.lock!=="削除中断"?warning(x.lock+" · 実行・受付・調停の終了後に更新してください。"):"")+
     B("removeSpace",x.lock==="削除中断"?"削除を再試行…":"ワークスペースを削除…","danger",blocked()||x.lock&&x.lock!=="削除中断")),"rx-pad");
  return [left,right];
 }
 function manage(k,id,v){
  const root=s.page==="repos",r=repo(),x=(root?repos:r?.spaces||[]).find(y=>y.id===v.selected);
  if(k==="inspect"){v.selected=id;v.phone=1;delete v.pos.details;return redraw("")}
  if(k==="switch")return pickSpace(root?x.id:r.id,root?"direct":x.id);
  if(k==="manageSpaces"){if(root&&x===r&&r?.access)return move("spaces");return}
  if(k==="register")return ask("既存リポジトリを登録",input("登録ID","id")+input("サーバー上の絶対パス","path","","/srv/git/atlas")+
   "<p>許可ルート /srv/git/ 配下。登録と本人の利用権限は別です。</p>","登録",()=>{
    const key=val("id"),p=val("path");
    if(!/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(key)||findRepo(key)||repos.some(t=>t.path===p))return "登録IDとパスの形式・重複を確認してください。";
    if(!/^\/srv\/git\/[\w./-]+$/.test(p)||p.split("/").includes(".."))return "許可されたサーバーのパスを指定してください。";
    repos.push({...repository(key,key,false),path:p});v.selected=key;v.query="";note="登録しました。利用には別途、内容の権限が必要です。";
   },{tick:"本人連携と HTTPS origin を確認済み（模擬）"});
  if(k==="create"||k==="rename"){
   const base=r.spaces[0],create=k==="create";
   return ask(create?"Isolation を追加":"表示名を変更",input("表示名","name",create?"":x.name)+(create?input("基点ブランチ","branch",base.branch)+input("基点コミット（完全ID）","oid",base.head.padEnd(40,"0")):""),create?"作成":"変更",()=>{
    const name=val("name").trim();
    if(!name||/[<>]/.test(name)||name.length>128||r.spaces.some(t=>t.name===name))return "重複しない表示名を1〜128文字で入力してください。";
    if(create){
     if(!val("branch").trim()||!/^([a-f0-9]{40}|[a-f0-9]{64})$/.test(val("oid")))return "基点ブランチと完全なコミットIDを確認してください。";
     v.selected=crypto.randomUUID();r.spaces.push(space(v.selected,name,val("branch"),val("oid")));v.query="";
    }else x.name=name;
    note=create?"Isolation を追加しました。":"表示名だけを変更しました。";
   },{tick:create?"未コミット変更は引き継ぎません":""});
  }
  if(k==="removeSpace"||k==="removeRepo"){
   if(!root&&(x.kind==="Direct"||x.lock&&x.lock!=="削除中断"))return;
   return ask(root?"登録解除":"Isolation の削除",line("対象",h(x.name)+" / "+x.id)+line("所属",root?"共有サーバー":r.id)+warning(root?"登録とこの試作内の対象下書きを削除します。実ファイルとGit履歴は残り、タスクは取消されません。再登録が必要です。":"当該作業領域・コミット下書き・未コミット変更を失い、復旧できません。親リポジトリと確定履歴は残ります。"),root?"登録を解除":"削除",()=>{
    if(!root&&(!r.spaces.includes(x)||x.kind==="Direct"||x.lock&&x.lock!=="削除中断"))return "削除できません。対象と実行状況を再確認してください。";
    if(!root&&problem==="一部反映"){x.lock="削除中断";note="削除中断 · 一覧で状態を確認し再試行してください。";return}
    const current=root?r===x:x===ws();
    const list=root?repos:r.spaces;list.splice(list.indexOf(x),1);v.selected="";note=root?"登録を解除しました。":"削除しました。";
    for(const db of [views,stores])for(const key of Object.keys(db))if(root?key.startsWith(x.id+"/"):key===r.id+"/"+x.id||key.startsWith(r.id+"/"+x.id+":"))delete db[key];
    if(current){deskHistory.reset();historySteps=[];if(root)s.repo="";s.space="";note+=" 使用先がなくなりました。トップバーで選択してください。"}
   },{match:root?x.id:x.name});
  }
 }
 // Files は同じ Workspace の模擬ファイルだけを解決する。外部のHTMLは実行しない。
 const uc="02_UX/Definitions/UC-000023/uc_definition.md",ledger="99_Roadmap/02_Changes.md";
 const documents={
  [uc]:"# UC-000023　作業・変更・根拠・品質を辿る\n\n[要求分析 11](../../Analysis/REQ-000011/ux_analysis.md)　[要求分析 21](../../Analysis/REQ-000021/ux_analysis.md)　[変更記録](../../../99_Roadmap/Changes/CHG-000083/change.md#channel-ux-ia)\n\n## 誰が、どんな結果を得るか\n利用者が作業結果と変更の根拠を同じ版で確認する。\n\n## どう進み、何ができれば成立か\n[変更台帳](../../../99_Roadmap/02_Changes.md)から記録へ移動する。\n\n![シンボル](../../../images/mark.svg)\n\n\x60\x60\x60mermaid\nflowchart LR\n作業 --> 差分 --> 確認\n\x60\x60\x60\n[重複見出し](#確認-1)　[リンク切れ](missing.md)　[権限不足](../../../private.md)\n## 確認\n"+Array.from({length:25},(_,i)=>"確認項目 "+(i+1)+" · 変更した版と根拠を照合する。").join("\n")+"\n## 確認\n二つ目の確認。\n[冒頭へ](#誰がどんな結果を得るか)",
  [ledger]:"# 変更一覧\n|変更|本文|\n|---|---|\n|CHG-000083|[全体ドキュメントの再設計と移行](Changes/CHG-000083/change.md)|",
  "99_Roadmap/Changes/CHG-000083/change.md":"# 全体ドキュメントの再設計と移行\n"+("各工程の設計と検証を照合。\n").repeat(30)+'<a id="channel-ux-ia"></a>\n## 利用経路の改定版\nUX・IAの条件を確認する。',
  "02_UX/Analysis/REQ-000011/ux_analysis.md":"# REQ-000011　要求分析\n変更の起点から根拠へ",
  "02_UX/Analysis/REQ-000021/ux_analysis.md":"# REQ-000021　要求分析\n確認結果と影響",
  "04_UI/02_Visual_Design.html":"<!doctype html>\n<title>Visual Design</title>\n<!-- 模擬原文。スクリプトは実行しません -->",
  "images/mark.svg":"<svg>…</svg>","private.md":"","large.bin":"","movie.dat":"","diagram.md":"# 描画例\n\x60\x60\x60mermaid\n?\n\x60\x60\x60","README.txt":"Atlas Review · 作業領域の例"
 };
 const picture=zoom=>'<svg role="img" aria-label="Atlas" width="'+zoom+'" viewBox="0 0 160 100"><rect width="160" height="100" fill="var(--selected)"/><path d="M12 90L67 18L139 90H105L67 47L36 90" fill="var(--focus)"/></svg>';
 const slug=x=>x.toLowerCase().replace(/[、。・？]/g,"").replace(/ /g,"-");
 function markdown(src){
  const anchors=new Map(),toc=[];
  let fence=null,explicit="",html="";
  const inline=t=>h(t).replace(/(!?)\[([^\]]+)\]\(([^)]+)\)/g,(_,img,label,path)=>img?(path==="../../../images/mark.svg"?picture(140):"画像未取得"):B("follow:"+path,label,"link"));
  let table=false;
  for(const line of src.split("\n")){
   if(line.startsWith("|||"))continue;
   if(line.startsWith("|")){
    if(!table)html+="<table>";
    table=true;
    if(!line.includes("---"))html+="<tr>"+line.slice(1,-1).split("|").map(x=>"<td>"+inline(x)+"</td>").join("")+"</tr>";
    continue;
   }
   if(table){html+="</table>";table=false}
   if(line.startsWith("\x60\x60\x60")){
    if(!fence){fence={type:line.slice(3),lines:[]};continue}
    if(fence.type==="mermaid"){
     const nodes=fence.lines[1]?.split(" --> ");
     html+=nodes?.length===3?'<figure>'+nodes.map(n=>'<b>'+h(n)+'</b>').join(" → ")+'</figure>':warning("図を描画できません。原文を確認してください。");
    }else html+="<pre>"+h(fence.lines.join("\n"))+"</pre>";
    fence=null;continue;
   }
   if(fence){fence.lines.push(line);continue}
   if(line.startsWith("<a id=")){explicit=line.split('"')[1];continue}
   if(line.startsWith("#")){
    const name=line.replace(/^#+ /,""),base=slug(name),n=anchors.get(base)||0,key=base+(n?"-"+n:"");
    anchors.set(base,n+1);toc.push([key,name]);
    const tag="h"+Math.min(6,line.match(/^#+/)[0].length+1);
    html+='<'+tag+' data-anchor="'+h(key)+'" data-alias="'+h(explicit)+'">'+h(name)+'</'+tag+'>';explicit="";
   }else if(line.startsWith("> "))html+="<blockquote>"+inline(line.slice(2))+"</blockquote>";
   else if(line)html+="<p>"+inline(line)+"</p>";
  }
  return {html:html+(table?"</table>":""),toc};
 }
 function fileset(){
  const db=data(),docs={...documents};
  for(const [i,path] of [...paths,...db.baseFiles,...db.changes,...db.index].entries()){
   if(!(path in docs))docs[path]="// "+path+"\n"+(db.text[path]?.[2]??"const sample = "+i+";").toString();
  }
  if(db.text[uc]?.[2])docs[uc]=docs[uc].replace("\n","\n"+ws().name+" · "+db.text[uc][2]+"\n");
  return docs;
 }
 function fileView(v){
  const docs=fileset();
  v.path??=uc;v.dirs??=["02_UX","02_UX/Definitions","02_UX/Definitions/UC-000023","99_Roadmap"];v.pages??={};v.back??=[];v.next??=[];v.zoom??=160;
  const db=data(),loaded=[];
  let total=0;
  function tree(prefix="",indent=0){
   const paths=Array.from(new Set(Object.keys(docs).filter(p=>p.startsWith(prefix)).map(p=>prefix+p.slice(prefix.length).split("/")[0]))).sort();
   const max=v.pages[prefix]||50;
   return paths.slice(0,max).map(p=>{
    const dir=!Object.hasOwn(docs,p),open=v.dirs.includes(p);
    const state=[db.index.includes(p)?"S":"",db.changes.includes(p)?db.untracked.includes(p)?"?":"M":""].join("");
    const row=B((dir?"dir:":"file:")+p,'<span style="padding-left:'+indent+'px">'+(dir?icon(open?"down":"right",14):"　 ")+'</span>'+icon(dir?"files":"repo",15)+'<span>'+h(v.query?p:fileName(p))+'</span>'+gap+'<small title="S：ステージ済み · M：変更 · ?：未追跡">'+state+'</small>',"rx-row "+(v.path===p?"on":"")).replace("<button ",dir?'<button aria-expanded="'+open+'" ':"<button ");
    total++;
    if(has(p,v.query))loaded.push(row);
    return row+(dir&&open?tree(p+"/",indent+13):"");
   }).join("")+(paths.length>max?B("page:"+prefix,"次の50件　"+max+" / "+paths.length,"link"):"");
  }
  const listing=tree();
  const conditions=listFilters(search("query","名前・パスで検索")+'<span>展開・読込済みのみ</span>'+source.folds("folders"),loaded.length,total,v.query?B("clearQuery","解除","link"):"");
  const left=body("tree",v.query?loaded.join(""):listing);
  const path=v.path,raw=docs[path],md=path.endsWith(".md"),img=path.endsWith(".svg"),code=/\.(ts|js|css)$/.test(path);
  const error=path==="private.md"?"権限不足 · 読取不可":path==="large.bin"?"大容量のため未取得":path.endsWith(".dat")?"非対応のバイナリ形式":raw===undefined?"リンク切れ · ファイルがありません":"";
  const {html,toc}=markdown(md&&!error?raw:"");
  const content=error?warning(error):img?picture(v.zoom):v.raw||!md?((path.endsWith(".html")?warning("HTMLは隔離配信が未対応のため原文のみ。"):"")+'<pre class="'+(v.wrap?"wrap":"")+'">'+(code?h(raw).replace(/\b(const|let|function|return)\b/g,"<b>$1</b>"):h(raw))+"</pre>"):html;
  const hasDiff=db.index.includes(path)||db.changes.includes(path);
  const crumbs=path.split("/").map((part,i,a)=>i===a.length-1?h(part):B("crumb:"+a.slice(0,i+1).join("/"),h(part),"link")).join(" / ");
  const right=bar(B("prevFile",paneIcon("back","前のファイルに戻る"),"",!v.back.length),B("nextFile",paneIcon("right","次のファイルに進む"),"",!v.next.length),'<span class="rx-path">'+crumbs+'</span>',B("copy:"+path,"パスコピー"))+
    bar(md&&!error?B("raw",v.raw?"プレビュー":"原文"):"",img?B("zoom:-1","−")+B("zoom:1","＋"):"",code?buttons.toggle("wrap","折り返し",v.wrap):"",gap,
     !error&&!img?search("other","ページ内検索")+B("find","次へ"):"",md&&!error&&!v.raw?B("toc","目次"):"",hasDiff&&!error?B("toDiff","差分 ↗"):"")+
    '<nav class="rx-toc" hidden>'+toc.map(([key,t])=>B("follow:#"+key,h(t),"entry")).join("")+'</nav>'+body("doc",content,"rx-doc rx-pad");
  v.toc=toc;return {conditions,panes:[left,right]};
 }
 function fileAct(k,id,v){
  function jump(hash){
   const el=all("[data-anchor]").find(x=>x.dataset.anchor===hash||x.dataset.alias===hash);
   if(el){const doc=q(".rx-doc");doc.scrollTop+=el.getBoundingClientRect().top-doc.getBoundingClientRect().top-10;el.tabIndex=-1;el.focus({preventScroll:true})}else if(hash)redraw("参照先の見出しが見つかりません。");
  }
  switch(k){
   case "crumb":{
    v.query="";v.phone=0;v.wide=false;
    const bits=id.split("/");
    bits.forEach((_,i)=>{const dir=bits.slice(0,i+1).join("/");if(!v.dirs.includes(dir))v.dirs.push(dir)});
    redraw("");all(".rx-row").find(b=>b.dataset.r==="dir:"+id)?.focus();return;
   }
   case "dir":toggle(v.dirs,id);break;
   case "page":v.pages[id]=(v.pages[id]||50)+50;break;
   case "folders":v.dirs=+id?[]:[...new Set(Object.keys(fileset()).flatMap(p=>p.split("/").slice(0,-1).map((_,i)=>p.split("/").slice(0,i+1).join("/"))))];break;
   case "zoom":v.zoom=Math.min(1440,Math.max(80,v.zoom+80*Number(id)));break;
   case "raw":v.raw=!v.raw;break;
   case "toc":{const nav=q(".rx-toc");nav.hidden=!nav.hidden;return}
   case "find":{
    const els=all(".rx-doc p,.rx-doc [data-anchor],.rx-doc blockquote,.rx-doc pre,.rx-doc td").filter(x=>v.other&&has(x.innerText,v.other));
    if(!els.length)return redraw("ページ内に該当なし");
    const target=els[(els.indexOf(q(".rx-found"))+1)%els.length];
    q(".rx-found")?.classList.remove("rx-found");target.classList.add("rx-found");target.scrollIntoView({block:"center"});return;
   }
   case "toDiff":{
    const path=v.path,db=data(),g=views[context()+":git"]??=newView();
    switchTab(g,"tree",db);Object.assign(g,{area:db.changes.includes(path)?"changes":"index",picked:[path],query:"",other:"",phone:1,closed:[],fold:[],wide:false,hideDetail:false});g.pos.diff=[0,0];return move("git",{tree:true});
   }
   default:{
    const old={path:v.path,raw:v.raw,pos:q(".rx-doc").scrollTop};
    let hash="",next;
    if(k==="prevFile"||k==="nextFile"){
     const back=k==="prevFile";next=(back?v.back:v.next).pop();(back?v.next:v.back).push(old);
    }else{
     let path=id;
     if(k==="follow"){
      const [rel,anchor]=id.split("#");hash=anchor;
      if(/^(?:\/|\w+:)|\\/.test(rel))return redraw("作業領域外です");
      const parts=v.path.split("/");if(rel)parts.pop();
      for(const key of rel.split("/")){
       if(!key||key===".")continue;
       if(key===".."){if(!parts.pop())return redraw("作業領域外です")}else parts.push(key);
      }
      path=parts.join("/");
     }
     v.back.push(old);v.next=[];next={path,pos:0,raw:false};
    }
    q("dialog").close();remember();
    Object.assign(v,{path:next.path,raw:next.raw,phone:1});render();
    q(".rx-doc").scrollTop=next.pos;if(hash)jump(hash);return;
   }
  }
  redraw("");
 }
 // 差分は同じパスでも HEAD、Index、作業中の内容を別に持つ。
 function gitData(w){
  const home=w.id==="ui-perf",many=home&&["load","busy"].includes(sampleKey);
  const baseFiles=[...paths,"src/work-graph.js","src/work-desk.js","src/work.css","src/work-views.js","tests/work.spec.ts","src/theme.css","preview.md"];
  const items=Array.from({length:many?220:15},(_,i)=>baseFiles[i]||"src/components/entry-"+i+".ts");
  const index=home?items.slice(0,many?105:9):[],local=home?[...items.slice(0,many?110:8),uc,"src/new.ts"]:items.slice(0,w.count);
  const untracked=home?["src/new.ts"]:[];
  const text=Object.fromEntries([...new Set([...local,...index])].map((path,i)=>{
   if(path===uc)return [path,["","","分離環境で変更済み"]];
   const original="const limit = "+(200+i)+";",staged=index.includes(path)?"const limit = "+(120+i)+";":original;
   return [path,untracked.includes(path)?["","","export const draft = true;"]:[original,staged,local.includes(path)?"const limit = "+(80+i)+";":staged]];
  }));
  const history=home?commits.map(([id,title,time,author,task],i)=>({id,title,time,author,task,source:i,files:id==="e71bc28"?[...commitPaths(i),...baseFiles.slice(3,10)]:commitPaths(i),body:"変更の範囲と計測条件を照合してください。"})):[];
  for(const c of history)c.kinds=Object.fromEntries(c.files.map(path=>[path,"M"]));
  return {index,changes:local,text,baseFiles:[...new Set([...baseFiles,...history.flatMap(c=>c.files)])],untracked,history,subs:children(),...source.snapshot(w),up:w.head,conflicts:[],resolved:[],dirty:[],merging:false};
 }
 const toggle=(a,p)=>a.includes(p)?a.splice(a.indexOf(p),1):a.push(p);
 const tally=paths=>paths.length+" ファイル";
 const selPaths=(v,d)=>v.area==="history"?d.history[v.commit]?.files||[]:d[v.area]||[];
 function patchFor(d,area,path,c){
  const [a,b,z]=d.text[path]||["","",""];
  if(area==="review")return d.delta[path];
  if(area==="history")return c.patch?.[path]||changes[c.source]?.[c.files.indexOf(path)]||["const ready = false;","const ready = true;"];
  return area==="index"?[a,b]:[b,z];
 }
 const stats=rows=>[1,0].map(i=>'<span class="'+(i?"rx-add":"rx-del")+'">'+(i?"+":"−")+rows.reduce((n,row)=>n+(row[i]?row[i].split("\n").length:0),0)+'</span>').join(" ");
 function changeKind(d,key,path,commit){
  if(key==="review")return d.deltaKinds[path];
  if(key==="history")return commit?.kinds?.[path];
  if(key==="conflicts")return "!";
  if(d.dirty.includes(path))return "S";
  if(d.untracked.includes(path))return key==="index"?"A":"?";
  return "M"; // この試作の既存追跡ファイルはすべて変更の標本
 }
 function filesList(v,d,key){
  const review=key==="review",history=key==="history",upper=key==="index",conflict=key==="conflicts";
  const title=history||review?"変更ファイル":upper?"ステージ済みの変更":conflict?"競合中の変更":"未ステージの変更";
  const group=history?d.history[v.commit]?.files||[]:d[key];
  const shown=group.filter(p=>has(p,v.query)),picked=key===v.area?v.picked.filter(p=>shown.includes(p)):[],folded=v.fold.includes(key);
  const multi=v.multi===key,hidden=key===v.area?v.picked.length-picked.length:0;
  const disabled=blocked()||(!picked.length?"ファイルを選択してください":"");
  return '<section class="rx-group '+(folded?"rx-fold":"")+'">'+buttons.group(title,key,folded,picked.length+" / "+shown.length+" 件選択",
    (conflict?"":buttons.selection(key,multi,picked.length,shown.length))+
    (!can()||history||review||conflict?"":buttons.actions(key,disabled))+
    (shown.length===group.length?"":'<span class="rx-hidden">表示 '+shown.length+' / '+group.length+' 件 · 非表示の選択 '+hidden+'件（操作対象外）</span>'),
    review?stats(shown.map(p=>d.delta[p])):"")+
    (folded?"":body(key,shown.map(p=>changeRow("choose:"+key+":"+p,p,changeKind(d,key,p,d.history[v.commit]),picked.includes(p),
     review?gap+stats([d.delta[p]]):"",key===v.area&&(v.cursor||picked[0])===p)).join("")||emptyList(group.length?"検索条件に一致するファイルはありません":upper?"ステージ済みの変更はありません":"変更はありません")))+"</section>";
 }
 function commitFoot(v,d){
  if(!can())return "";
  if(d.merging)return bar("未解決 "+d.conflicts.length+" 件",gap,B("finish","マージを完了","primary",d.conflicts.length?"未解決の変更を修正してステージ":blocked()));
  return '<footer>'+bar("ステージ済み "+tally(d.index),stats(d.index.map(p=>patchFor(d,"index",p))),gap,
   B("compose",(v.message&&!v.compose?"コミット（下書き） ":"コミット ")+icon(v.compose?"down":"up",14),"primary",blocked()||!d.index.length&&!v.message))+
   (!v.compose?"":'<textarea data-draft placeholder="コミットメッセージ" aria-label="コミットメッセージ">'+h(v.message)+'</textarea>'+
    bar(v.stamp!==revision?"対象を再確認してください":"",gap,B("cancelCommit","閉じる"),B("commit",v.stamp===revision?"コミットする":"対象を再確認","primary",blocked()||!v.message.trim()||!d.index.length)))+"</footer>";
 }
 function diffLines(row,split){
  const columns=row.map(txt=>txt?txt.split("\n"):[]);
  const cell=(j,line)=>'<pre class="'+(j?"plus":"minus")+'">'+(line===undefined?"":(j?"+ ":"− ")+h(line))+"</pre>";
  if(!split)return columns.map((lines,j)=>lines.map(line=>cell(j,line)).join("")).join("");
  return Array.from({length:Math.max(...columns.map(lines=>lines.length))},(_,i)=>columns.map((lines,j)=>cell(j,lines[i])).join("")).join("");
 }
 function diffPane(v,d){
  const history=v.tab==="history",c=history&&d.history[v.commit];
  const info=c?'<details class="rx-info" '+(v.info?"open":"")+'><summary>コミット詳細　'+c.id+'　'+h(c.author+"　"+c.time)+'</summary>'+
   bar("<b>"+h(c.title)+"</b>",gap,B("copy:"+c.id,"IDコピー"))+'<p>'+h(c.body)+'</p>'+bar(c.task?B("task:"+c.source,business.display(business.reference(c.task)),"link"):"",gap,"変更全体 "+tally(c.files),stats(c.files.map(p=>patchFor(d,"history",p,c))))+"</details>":"";
  const pair=v.tab==="review"?"差分":history?(d.history[v.commit+1]?.id||"親")+" → "+(c?.id||"未選択"):v.area==="index"?"HEAD → ステージ":v.area==="conflicts"?"手元 ↔ 取り込み元":"ステージ → 作業ツリー";
  const visible=v.picked.filter(p=>has(p,v.query));
  const patches=visible.map(p=>{
   const row=patchFor(d,v.area,p,c);
   const conflict=v.area==="conflicts",fold=v.closed.includes(p),ready=d.resolved.includes(p);
   return '<article data-file="'+h(p)+'">'+bar(B("foldFile:"+p,icon(fold?"right":"down",14)+h(fileName(p)),"link").replace("<button ",'<button aria-expanded="'+!fold+'" '),"<small>"+h(p)+"</small>",conflict?"競合":stats([row]),gap,v.tab==="review"?"":B("openFile:"+p,names.files+" ↗","link"))+
    (fold?"":conflict?warning("同じ行が変更されています。外部ツールまたはAIで修正し、再取得してからステージしてください。")+
     '<pre>手元 '+ws().head+'　limit = 80\n相手 '+h(d.from)+'　limit = 120</pre>'+
     (can()?bar(B("resolved:"+p,"修正結果を再取得（模擬）","",blocked()),B("resolve:"+p,"ステージ","primary",blocked()||!ready)):""):
     '<div class="rx-hunk '+(v.split?"split ":"")+(v.wrap?"wrap":"")+'"><code>@@ −1 +1 @@　'+(changeKind(d,v.area,p,c)==="A"?"新規":"")+'</code>'+
     diffLines(row,v.split)+"</div>")+"</article>";
  });
  return info+bar("<b>"+pair+"</b>",gap,buttons.diff(v.split,v.wrap))+
   bar("選択 "+tally(visible),gap,...["前のファイル","次のファイル","前の変更","次の変更"].map((t,i)=>B("jump:"+i,t,"link",!visible.length)))+
   body("diff",patches.join("")||emptyList("比較するファイルを選択してください。"))+(v.tab==="tree"?commitFoot(v,d):"");
 }
 const readyConflicts=(v,d)=>d.conflicts.filter(path=>has(path,v.query)&&d.resolved.includes(path));
 function sourceView(v,d){
  if(v.tab==="ignore")return source.ignore(v,d);
  if(v.tab==="review"){
   const issue=source.reviewError(d)||(!d.review.length||problem==="変更レビュー0件"?"コミット済みの変更はありません":"");
   if(issue)return [bar("<b>変更ファイル</b>")+body("review",emptyList(issue)),bar("<b>差分</b>")+body("diff",emptyList("表示できる差分はありません"))];
   return [bar(search("query","ファイル名・パス"),v.query?B("clearQuery","解除","link"):"")+filesList(v,d,"review"),diffPane(v,d)];
  }
  const list=bar(search("query",v.tab==="tree"?"ステージ済み・未ステージのファイル名・パス":"ファイル名・パス"),v.query?B("clearQuery","解除","link"):"",can()&&v.tab==="tree"&&d.conflicts.length?B("resolveAll","修正済みを一括ステージ","",blocked()||!readyConflicts(v,d).length):"");
  if(v.tab==="history")return [
   bar("<b>コミット</b>",search("other","件名・ID・作成者"),'<span class="rx-count">'+d.history.filter(c=>has([c.id,c.title,c.author].join(" "),v.other)).length+' / '+d.history.length+' 件</span>',v.other?B("clearCommits","解除","link"):"")+body("commits",d.history.map((c,i)=>has([c.id,c.title,c.author].join(" "),v.other)?B("history:"+i,
   '<span class="rx-node">●</span><span>'+h(c.title)+'<br><small>'+h([c.id,c.author,c.time,i===0?"HEAD":""].join("　"))+'</small></span>',"rx-row "+(v.commit===i?"on":"")):"").join("")||emptyList(d.history.length?"検索条件に一致するコミットはありません":"履歴未取得")),
   list+filesList(v,d,"history"),diffPane(v,d)];
  return [list+(d.conflicts.length?filesList(v,d,"conflicts"):"")+
    '<div class="rx-stack" style="grid-template-rows:'+(v.fold.includes("index")?"auto":v.height+"fr")+' 10px '+(v.fold.includes("changes")?"auto":(100-v.height)+"fr")+'">'+filesList(v,d,"index")+grip("height")+filesList(v,d,"changes")+"</div>",diffPane(v,d)];
 }
 function setPicked(v,key,picked){
  if(v.area!==key){v.closed=[];v.pos.diff=[0,0];v.cursor="";v.anchor=null}
  if(!picked.includes(v.cursor))v.cursor=picked[0]||"";
  v.area=key;v.picked=picked;v.closed=v.closed.filter(p=>picked.includes(p));
 }
 function selectRows(v,d,key,path,e){
  const list=(key==="history"?d.history[v.commit]?.files||[]:d[key]).filter(p=>has(p,v.query));
  let picked=v.area===key?[...v.picked]:[];
  if(path&&!list.includes(path))return;
  const hidden=picked.filter(p=>!list.includes(p));
  if(!path)picked=e.clear?hidden:[...hidden,...list];
  else if(key!=="conflicts"&&e.shiftKey&&list.includes(v.anchor)&&v.area===key){
   const a=list.indexOf(v.anchor),b=list.indexOf(path);picked=hidden.concat(list.slice(Math.min(a,b),Math.max(a,b)+1));
  }else if(key!=="conflicts"&&(e.ctrlKey||e.metaKey||v.multi===key))toggle(picked,path);
  else picked=[path];
  if(key!=="conflicts"&&(!path&&!e.clear||e.ctrlKey||e.metaKey||e.shiftKey))v.multi=key;
  setPicked(v,key,picked);
  if(path&&(!e.shiftKey||!v.anchor))v.anchor=path;
  v.cursor=path||picked.find(p=>list.includes(p))||"";
  if(path&&v.multi!==key&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey)v.phone=v.tab==="history"?2:1;
  if(picked.length===1&&q('[data-posx=diff]'))q('[data-posx=diff]').scrollTop=0;
 }
 function updateIndex(v,d,action,files){
  const upper=v.area==="index",discard=action==="discard";
  let batch=files;
  if(problem==="一部反映"&&files.length>1)batch=files.slice(0,1);
  for(const p of batch){
   const row=d.text[p];
   if(discard)row[2]=row[1];
   else row[1]=upper?row[0]:row[2];
   for(const [key,index] of [["index",0],["changes",1]]){
    if((row[index]!==row[index+1])!==d[key].includes(p))toggle(d[key],p);
   }
   if(discard&&d.untracked.includes(p)){toggle(d.untracked,p);delete d.text[p]}
  }
  setPicked(v,v.area,v.picked.filter(p=>!batch.includes(p)));note=(batch.length===files.length?"反映しました":"一部反映 · 残りを再確認")+"　"+batch.length+" / "+files.length;
 }
 function commitIndex(d,v,merging){
  const patch=Object.fromEntries(d.index.map(p=>[p,patchFor(d,"index",p)]));
  const id=(0xb280ee0+revision).toString(16);
  const kinds=Object.fromEntries(d.index.map(path=>[path,changeKind(d,"index",path)]));
  d.history.unshift({id,kinds,title:merging?"Merge "+d.from:v.message.split("\n")[0],body:merging?"":v.message,files:[...d.index],patch,author:"YK",time:"模擬 · 現在"});
  source.advance(d,patch,kinds);
  ws().head=id;
  for(const path of d.index){d.text[path][0]=d.text[path][1];if(d.untracked.includes(path))toggle(d.untracked,path)}
  for(const t of d.subs)if(patch[t.path]){t.record=patch[t.path][1];if(patch[".gitmodules"])t.add=false}
  d.index=[];d.merging=false;d.dirty=d.dirty.filter(p=>!patch[p]||patch[".gitmodules"]==null);
  if(v.tabs?.history)v.tabs.history.commit++;
  if(v.area==="index")v.picked=[];
  if(!merging)v.message="";v.compose=false;note=id+" をコミットしました。プッシュは未実行です。";
 }
 function sourceAct(k,id,v,d,e){
  const area=v.area;
  switch(k){
   case "multi":{
    v.multi=v.multi===id?"":id;
    if(v.picked.length>1&&v.multi!==area){
     // 単一選択に戻すときは表示中の現在行を優先し、隠れた対象を一括操作に残さない。
     const shown=v.picked.filter(p=>has(p,v.query));
     const keep=shown.includes(v.cursor)?v.cursor:shown[0]||v.picked[0];
     setPicked(v,area,[keep]);
    }
    break;
   }
   case "none":selectRows(v,d,id,null,{clear:true});break;
   case "choose":case "all":{const [key,p]=id.split(":");selectRows(v,d,key,p,e);break}
   case "fold":toggle(v.fold,id);break;
   case "foldFile":toggle(v.closed,id);break;
   case "foldAll":v.closed=v.picked.filter(p=>has(p,v.query)?id==="1":v.closed.includes(p));break;
   case "split":v.split=!v.split;break;
   case "history":{
    const c=d.history[+id];
    if(v.commit!==+id){v.closed=[];v.pos.diff=[0,0];v.anchor=null;v.cursor=""}
    v.commit=+id;v.phone=1;
    setPicked(v,"history",v.picked.filter(p=>c.files.includes(p)));
    break;
   }
   case "jump":{
    const pane=q("[data-posx=diff]"),top=pane.getBoundingClientRect().top;
    const elements=all(+id>1?".rx-hunk":"[data-file]");
    const delta=el=>el.getBoundingClientRect().top-top-(+id>1?44:0);
    const target=+id%2?elements.find(x=>delta(x)>3):elements.reverse().find(x=>delta(x)<-3);
    if(target)pane.scrollTop+=delta(target);return;
   }
   case "stage":case "discard":{
    if(!can()||blocked()||k==="stage"&&area!==id||k==="discard"&&area!=="changes")return;
    const paths=v.picked.filter(p=>has(p,v.query)&&d[area].includes(p));
    if(!paths.length)return;
    if(k==="stage"){
     const reason=refusal(true);
     if(reason)return redraw(reason);
     updateIndex(v,d,k,paths);
     written();
     return redraw();
    }
    return ask("未ステージの変更を破棄",warning("ステージ → 作業ツリー · "+tally(paths))+
     paths.map(p=>"<p>"+h(p)+(d.untracked.includes(p)?" — 未追跡ファイルを削除":" — 未ステージ部分だけを戻す")+"</p>").join("")+
     warning("破棄した内容は復元できません。ステージ済み部分は残ります。"),"未ステージの変更を破棄",()=>updateIndex(v,d,k,paths));
   }
   case "compose":v.compose=!v.compose;if(!v.message)v.stamp=revision;break;
   case "cancelCommit":v.compose=false;break;
   case "commit":
    if(!can()||blocked()||!v.message.trim()||!d.index.length)return;
    if(["拒否","取得不能","権限不足","確認後に変更"].includes(problem))return redraw("コミットできません · "+problem+"。更新してください。");
    if(problem==="結果不明"){s.scenario="unknown";return redraw("結果不明 · 再送せず履歴とステージを照合してください。")}
    if(v.stamp!==revision)return ask("ステージ済み全件の再確認",d.index.map(path=>"<h3>"+h(path)+"</h3><pre>− "+h(d.text[path][0])+"\n＋ "+h(d.text[path][1])+"</pre>").join(""),"対象を更新",()=>{v.stamp=revision},{write:false});
    commitIndex(d,v,false);revision++;return redraw();
   case "task":s.tree=false;s.commit=+id;return act("sourceTask");
   case "openFile":return showFile(id);
   default:return gitOp(k,id,v,d);
  }
  redraw("");
 }
 const children=()=>["design-tokens","auth-adapter","editor-core","markdown-renderer","shared-model","test-fixtures"].map((name,i)=>({
  name,path:"packages/"+name,record:"c42a91e",head:["73d91b4","c42a91e","","","c42a91e","c42a91e"][i],missing:i===3,dirty:i===4
 }));
 const state=t=>t.add?"追加":t.missing?"取得が必要":!t.head?"未展開":t.head!==t.record?"版違い":"展開済み";
 function subView(v,d){
  const t=d.subs.find(x=>x.path===v.child);
  const enabled=blocked()||(t?.dirty?"子の未コミット変更を整理して更新してください":"");
  const children=d.subs.filter(x=>has(x.name+" "+x.path,v.query)&&(v.status==="すべて"||state(x)===v.status));
  const left=bar(search("query","名前・パス検索"),listChoice("状態",sel("子の状態",opt(["すべて","展開済み","未展開","版違い","取得が必要","追加"]),v.status),v.status!=="すべて"),children.length+" / "+d.subs.length+" 件",v.query||v.status!=="すべて"?B("clearQuery","解除","link"):"",can()?creationButton("child",blocked()):"")+
    body("subs",children.map(x=>B("child:"+x.path,
     icon("repo",16)+"<span><b>"+h(x.name)+"</b><br><small>"+h(x.path)+"</small></span>"+gap+state(x)+"　"+(x.head||"—"),"rx-row "+(x===t?"on":""))).join(""))+
     bar("追加・削除 "+d.dirty.length);
  if(!t)return [left,emptyList("子を選択してください")];
  return [left,bar("<h2>"+h(t.name)+"</h2>",state(t))+body("subdetail","<p>"+h(t.path)+"</p><h3>参照しているコミット</h3>"+
   line("親に記録した版",t.record||"未記録")+line("子の現在の版",t.head||"未展開")+line("子の変更",t.dirty?"未コミットあり":"なし")+
   (enabled?warning(enabled):"")+(can()?bar(B("align","親の記録に合わせる","primary",enabled||t.missing||!t.record||t.record===t.head),B("version","版を切り替え…","",enabled)):"")+
   B("parent","親の作業ツリー　→","link")+
   (can()?"<h3>子のリポジトリ</h3>"+bar(B("getChild","子の版を取得","",blocked()),B("removeChild","親から外す","danger",enabled)):""),"rx-pad")];
 }
 const refs={Tags:{"v2.5.0-beta.1":"f32a1b0","v2.4.1":"b7f9ae2","v2.4.0":"73d91b4","v2.3.1":"c42a91e","v2.3.0":"a71bc83"},Branches:{"origin/main":"ba39127","origin/stable":"f9712ad"}};
 function childChange(d,t,next,kind){
  for(const path of kind?[t.path,".gitmodules"]:[t.path]){
   const row=d.text[path]??=[path===t.path?t.record:"設定",path===t.path?t.record:"設定",""];
   row[2]=path===t.path?next:"設定 "+kind+" "+t.path;
   if((row[1]!==row[2])!==d.changes.includes(path))toggle(d.changes,path);
  }
  if(kind&&!d.dirty.includes(t.path))d.dirty.push(t.path);
  t.head=next;t.missing=false;
  note="親の変更を確認してください · "+t.path+(kind?" / .gitmodules · 確定までタスク開始不可":"")+"。自動ステージ・コミットなし。";
 }
 function versions(d,t,mode="Tags",updated=false){
  let choice="",oid="";
  const commit=mode==="Commit";
  const items=problem==="候補なし"||problem==="取得不能"?{}:refs[mode]||{};
  ask("サブモジュールの版を切り替え",line(h(t.name),h(t.path))+bar(...Object.entries({Tags:"タグ",Branches:"ブランチ",Commit:"コミット"}).map(([x,label])=>B("mode:"+x,label,x===mode?"on":"")))+
   (commit?input("完全なコミットID","oid"):bar(input("検索","filter"),gap,B("reloadRefs","一覧を再取得"))+
    (updated?"候補を再取得しました":"")+('<div class="rx-refs">'+(Object.entries(items).map(([key,id])=>'<label><input type="radio" name="ref" value="'+key+'">'+key+"　"+id+(t.record===id?"　親の記録":t.head===id?"　子の現在値":"")+'</label>').join("")|| (problem==="取得不能"?"取得不能 · 再取得してください":emptyList("版の候補はありません")))+'</div>'))+
   line("親 / 子",t.record+" / "+t.head)+'<p id="rx-to">切替先を選択してください</p>',
   "切り替える",()=>childChange(d,t,oid),{valid:()=>!!oid&&oid!==t.head});
  q(".rx-form").addEventListener("input",e=>{
   if(e.target.dataset.field==="filter"){
    const choices=all(".rx-refs label");
    for(const el of choices)el.hidden=!has(el.textContent,val("filter"));
    if(choices.length){
     q(".rx-refs .rx-empty")?.remove();
     if(choices.some(el=>el.hidden&&el.querySelector("input").checked)){
      choice=oid="";q(".rx-refs input:checked").checked=false;q("#rx-to").textContent="切替先を選択してください";q("[data-r=ok]").disabled=true;
     }
     if(choices.every(el=>el.hidden))q(".rx-refs").insertAdjacentHTML("beforeend",emptyList("検索条件に一致する版はありません"));
    }
    return;
   }
   choice=commit?val("oid"):e.target.value;
   oid=commit?/^([a-f0-9]{40}|[a-f0-9]{64})$/.test(choice)?choice:"":items[choice];
   q("#rx-to").textContent=oid?"切替先 "+oid+" · 親は未確定":"40または64桁の小文字16進数を入力";
   q("[data-r=ok]").textContent=(commit?choice.slice(0,8):choice)+" に切り替える";
  },true);
  vMode=mode;
 }
 let vMode;
 function childAct(k,id,v,d){
  const t=d.subs.find(x=>x.path===v.child);
  if(k==="child"){v.child=id;v.phone=1;delete v.pos.subdetail;return redraw("")}
  if(k==="parent"){remember();switchTab(v,"tree",d);v.query="";v.fold=[];const area=d.changes.includes(t.path)?"changes":"index";setPicked(v,area,[t.path,".gitmodules"].filter(p=>d[area].includes(p)));note=h(t.path)+" · 親の変更を確認してください。";return render()}
  // 模擬リモートに存在する版と親の記録だけを再取得可能とする。
  if(["version","align","removeChild","mode","reloadRefs"].includes(k)&&(!t||t.dirty||problem!=="通常"||t.head&&t.head!==t.record&&![...Object.values(refs.Tags),...Object.values(refs.Branches)].includes(t.head)))
   return redraw("切替・削除を保留しました。ローカル変更と未送信コミットの有無を確認してください。");
  if(k==="version"||k==="mode"||k==="reloadRefs")return versions(d,t,k==="reloadRefs"?vMode:id||"Tags",k==="reloadRefs");
  if(k==="addChild")return ask("子を追加",input("名前","name")+input("親からの相対パス","path","packages/")+input("取得元（模擬）","remote")+input("ブランチ","branch","main"),"追加",()=>{
   const path=val("path");
   if(!val("name")||!val("remote")||!val("branch")||!/^([a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+$/.test(path)||d.subs.some(x=>x.path===path))return "必須項目とパスの重複を確認してください";
   const x={name:val("name"),path,record:"",add:true};d.subs.push(x);v.child=path;childChange(d,x,"a29ca98","追加");
  });
  if(!t)return;
  if(k==="removeChild")return applyNow(()=>{
   childChange(d,t,"","削除");d.subs.splice(d.subs.indexOf(t),1);v.child="";
  });
  if(k==="align")return applyNow(()=>childChange(d,t,t.record));
  if(k==="getChild")return applyNow(()=>{t.missing=false;note="子のコミットを取得しました。子のHEADは未変更。"});
 }
 const gitLabels={Fetch:"フェッチ",Pull:"プル",Push:"プッシュ",Merge:"マージ"};
 function gitBar(v,d){
  if(v.tab==="review")return source.comparison(d);
  if(v.tab==="ignore")return source.ignoreBar(v);
  const w=ws(),sub=v.tab==="subs",tracking=problem==="追跡先未設定"?null:d.tracking;
  const disabled=blocked()||(!tracking?"追跡先を設定してください":"");
  return bar(sub?"親":"",icon("git",16),h(w.branch),"<small>HEAD "+w.head+"</small>","追跡先　"+h(is("unknown")||problem==="取得不能"?"不明":tracking||"未設定"),gap,
   can()?Object.entries(gitLabels).map(([k,label])=>B(k,label,"",d.pending&&(k==="Push"||k==="Pull")?"結果を照合するまで再実行できません":d.merging?"競合を解消してマージを完了してください":k==="Merge"?blocked():disabled)).join(""):"")+
   (disabled?warning(disabled):"")+(d.dirty.length?warning("子の追加・削除は未確定 · "+d.dirty.map(h).join("、")+" と .gitmodules を確認。タスク開始不可。"):"");
 }
 let from,to;
 function gitOp(k,id,v,d){
  const w=ws(),r=repo();
  if(k==="Fetch"){
   const key=context(),stamp=revision;
   redraw("フェッチ実行中…");
   setTimeout(()=>{
    if(context()!==key||stamp!==revision||!active()||!ws()||data()!==d)return;
    function finishFetch(msg){
     if(!q("dialog[open]")&&!q("textarea:focus"))return redraw(msg);
     note=msg;
     const status=q(".rx-note");
     if(status)status.firstChild.textContent=msg;
     if(problem!=="通常")v.warning=msg;
    }
    if(problem!=="通常")return finishFetch("取得を確認できません。連携と追跡先を再照会してください。");
    d.up="d70a151";finishFetch("フェッチ完了 · "+h(d.tracking)+" → "+d.up+"　手元のHEAD・作業ファイルは未変更。");
   },650);return;
  }
  if(k==="Push"||k==="Pull"){
   if(d.pending)return redraw("先の要求の結果を照合してください。");
   const push=k==="Push",upstream=d.up;
   return ask(push?"プッシュ　コミットを送信":"プル　追跡先の変更を取り込む",
    line("利用先",h(context()))+line("ブランチ / HEAD",h(w.branch)+" / "+w.head)+line(push?"送信先":"取得元",h(r.id+" / "+d.tracking))+line("前回取得",d.up)+
    warning(push?"未コミットの変更は対象外。送信予定一覧は未取得。":"実行時の最新を取得します。未コミット変更 "+new Set([...d.index,...d.changes]).size+" 件 · 上書き時は拒否。"),gitLabels[k],()=>{
     if(d.up!==upstream)return "取得済みの追跡先が変わりました。送受信先を見直してください。";
     if(problem==="結果不明"){d.pending={kind:k,head:w.head,unknown:true};return}
     if(push){note="送信要求を受理 · 追跡先の反映は再照会してください。";d.pending={kind:k,head:w.head,unknown:false}}
     else integrate(d,w,d.tracking,"10bae72");
    });
  }
  if(["Merge","swap","direction"].includes(k)){
   if(k==="Merge"){from=w.id;to=r.spaces.find(x=>x!==w&&!x.lock)?.id}
   if(k==="swap")[from,to]=[to,from];
   const opts=Object.fromEntries(r.spaces.map(x=>[x.id,x.name+" · "+x.kind]));
   const a=r.spaces.find(t=>t.id===from),b=r.spaces.find(t=>t.id===to);
   const meta=x=>{const db=stores[r.id+"/"+x.id];return h(x.branch)+" · "+x.head+" · 変更 "+(db?new Set([...db.index,...db.changes]).size:x.count)+" 件"};
   if(!a||!b)return redraw("別の作業領域が必要です。");
   return ask("マージ　ワークスペース間の取り込み",line("取り込み元",sel("from",opts,from))+meta(a)+bar("↓",gap,B("swap","⇅ 入れ替える"))+line("取り込み先",sel("to",opts,to))+meta(b)+warning(a===b?"同じ領域は指定できません":"確定したコミットだけを取り込みます。競合時は取り込み先に移ります。"),b.name+"へマージ",()=>{
    const target=stores[r.id+"/"+b.id]??=gitData(b);
    integrate(target,b,a.branch,a.head);
   },{valid:()=>a!==b});
  }
  if(k==="resolved"||k==="resolveAll"||k==="resolve"){
   const files=k==="resolveAll"?readyConflicts(v,d):[id];
   if(!files.length)return;
   for(const p of files){
    if(k==="resolved"){if(!d.resolved.includes(p))d.resolved.push(p);continue}
    if(!d.resolved.includes(p))continue;
    d.text[p]=["local","merged","merged"];if(!d.index.includes(p))d.index.push(p);toggle(d.conflicts,p);toggle(d.resolved,p);
   }
   if(k!=="resolved")setPicked(v,"conflicts",d.conflicts.slice(0,1));
   revision++;return redraw(k==="resolved"?"修正を確認しました。ステージしてください。":"残り "+d.conflicts.length+" 件");
  }
  if(k==="finish"&&!d.conflicts.length)return ask("マージの完了",line("取り込み先",h(context()))+warning("ステージ済み全 "+d.index.length+" 件を確定します。"),"完了",()=>commitIndex(d,v,true));
  return childAct(k,id,v,d);
 }
 function integrate(d,w,branch,head){
  if(problem==="取込済み"||w.head===head){note="既に取り込み済みです。";return}
  if(problem!=="競合"){
   w.head=head;d.history=[];d.base=null;const git=views[s.repo+"/"+w.id+":git"];
   if(git){if(git.tabs)delete git.tabs.history;if(git.tab==="history"){git.commit=0;git.picked=[]}}
   note="取り込み完了 · "+h(w.name)+" / "+head;return}
  if(w!==ws()){remember();deskHistory.reset();historySteps=[];s.space=w.id}
  d.merging=true;d.from=head;d.conflicts=Array.from({length:sampleKey==="busy"?24:2},(_,i)=>"src/merge-"+(i+1)+".ts");
  const v=view();switchTab(v,"tree",d);v.fold=[];v.wide=false;v.phone=0;setPicked(v,"conflicts",[d.conflicts[0]]);
  note="競合 · "+h(branch)+" → "+h(w.name)+"　外部修正後に再取得し、ステージしてください。";
 }
 // 同じ作業先の表示だけを履歴ごとに戻す。下書き・権限・変更内容は現在値を使う。
 function capturePanel(){
  if(!admin()&&(!["files","git"].includes(s.page)||!ws()))return;
  const v=view(),keys=["selected","query","other","pos","ratio","third","middle","height","phone","wide","hideDetail",
   "path","dirs","pages","back","next","zoom","raw","wrap","toc","tab","tabs","area","picked","commit",
   "info","closed","fold","multi","cursor","anchor","child","status","split","hideHistory","rule"];
  const fields=structuredClone(Object.fromEntries(keys.map(k=>[k,v[k]])));
  if(s.page==="git"){
   for(const item of [fields,fields.tabs?.history]){
    if(item?.area==="history")item.commit=data().history[item.commit]?.id;
   }
  }
  return {scope:context(),page:s.page,fields};
 }
 function resumePanel(saved){
  if(!saved||saved.scope!==context()||saved.page!==s.page||(!admin()&&!ws()))return;
  const fields=structuredClone(saved.fields);
  if(saved.page==="git"){
   const d=data();
   for(const item of [fields,fields.tabs?.history]){
    if(item?.area==="history")item.commit=d.history.findIndex(x=>x.id===item.commit);
   }
   if(fields.picked)setPicked(fields,fields.area,fields.picked.filter(p=>selPaths(fields,d).includes(p)));
  }
  Object.assign(view(),fields);
 }
 function newView(){return {pattern:"",checkPath:"",message:"",query:"",other:"",pos:{},ratio:50,third:24,middle:28,height:50,phone:0,wide:false}}
 function switchTab(v,tab,d){
  v.tabs??={};
  const keys=["query","other","picked","area","commit","closed","fold","phone","info","child","status","anchor","pos","wide","multi","cursor","hideDetail"];
  if(v.tab)v.tabs[v.tab]=Object.fromEntries(keys.map(k=>[k,v[k]]));
  const history=tab==="history",review=tab==="review";
  Object.assign(v,{tab,area:history?"history":review?"review":"changes",commit:0,query:"",other:"",phone:0,wide:false,multi:history?"history":"",cursor:"",hideDetail:false,info:true,child:d.subs[0]?.path,status:"すべて",anchor:null,pos:{},closed:[],fold:[],picked:(history?d.history[0]?.files||[]:review?d.review:d.changes).slice(0,history?3:1)},v.tabs[tab]);
  v.picked=v.picked.filter(p=>selPaths(v,d).includes(p));
 }
 function showFile(path){
  const x=views[context()+":files"]??=newView();
  if(x.path&&x.path!==path){
   x.back.push({path:x.path,raw:x.raw,pos:x.pos.doc?.[1]||0});x.next=[];x.pos.doc=[0,0];x.raw=false;
  }
  Object.assign(x,{path,phone:1,wide:false,hideDetail:false});move("files");
 }
 const grip=k=>'<div role="separator" aria-label="幅・高さを調整" aria-orientation="'+(k==="height"?"horizontal":"vertical")+'" tabindex="0" data-grip="'+k+'"></div>';
 function show(){
  if(!active())return;
  const v=view(),root=q(".canvas");prev=v;
  if(admin()&&repoAllowed()&&!repoReady())accessDesk.confirmRepo();
  if(admin()&&!repoReady()){
   document.title=pages[s.page];
   root.innerHTML='<div class="rx">'+bar("<strong>"+pages[s.page]+"</strong>")+
    emptyList(is("offline")||is("unknown")?"接続を確認できません。":"管理権限または管理セッションを確認できません。",B("manage:"+s.page,"権限を再確認"))+"</div>";
   return;
  }
  if(s.page==="spaces"&&!repo()?.access){
   document.title=pages[s.page];root.innerHTML='<div class="rx">'+bar("<strong>"+pages[s.page]+"</strong>")+repositoryStart()+"</div>";return;
  }
  if((!admin()&&!ws())||admin()&&is("read") ){root.innerHTML=emptyList("利用先を確認できません。上部から選択してください。");return}
  const git=s.page==="git",d=ws()&&data();
  if(git&&!v.tab)switchTab(v,"tree",d);
  const history=git&&v.tab==="history";
  const j=journal.active()?journal.render(v):null;
  const files=!j&&!admin()&&!git?fileView(v):null;
  const chunks=j?j.panes:admin()?management(v):git?(v.tab==="subs"?subView(v,d):sourceView(v,d)):files.panes;
  const tabs=j?j.tabs:git?["作業ツリー","変更レビュー","コミット履歴","サブモジュール","除外パターン"].map((t,i)=>{const key=["tree","review","history","subs","ignore"][i];return B("tab:"+key,t,v.tab===key?"on":"")}).join(""):"";
  const title=j?j.title:pages[s.page];
  document.title=pages[s.page]+" · "+namesOf().join(" / ");
  const create=s.page==="repos"?creationButton("repo",blocked()):creationButton("space",blocked());
  const labels=history?["履歴","変更","差分"]:[v.phone?"一覧へ":"一覧","詳細"];
  const max=v.hideDetail?"":B("wide",paneSize(v.wide?"right":"both"),"rx-pc");
  const toggle=paneControl(v.wide?"right":v.hideDetail?"left":"both",label=>B("detail",label,"rx-pc"));
  root.innerHTML='<div class="rx">'+bar("<strong>"+title+"</strong>",tabs?'<nav class="rx-tabs">'+tabs+'</nav>':"",gap,
   j?j.create:admin()?create:"",history&&!v.wide?B("foldHistory",v.hideHistory?"履歴を表示":"履歴を畳む","rx-pc"):"",
   B("refresh",paneIcon("refresh","更新")),toggle,B("duplicate",paneIcon("detach","別タブで開く"),"rx-pc"))+
   (git?gitBar(v,d):"")+
   ((j||files)?.conditions||"")+
   (note||v.warning||blocked()||d?.pending?'<div role="status" class="rx-note">'+([v.warning,note!==v.warning&&note,blocked()].filter(Boolean).join("　")||"反映は未確認")+
    (v.warning?"":B("dismiss","×","link"))+'</div>':"")+
   '<div class="rx-mobile">'+labels.map((x,i)=>B("phone:"+i,x,i===v.phone?"on":"")).join("")+"</div>"+
   '<div class="rx-grid '+(history?"three ":"")+(v.wide?"wide":(v.hideDetail?"list-only ":"")+(history&&v.hideHistory?"files-only":""))+'">'+chunks.map((x,i)=>(i?grip(history?i===1?"third":"middle":"ratio"):"")+'<section class="rx-pane '+(v.phone===i?"current":"")+'">'+x+"</section>").join("")+"</div></div>";
  const grid=q(".rx-grid");
  const detailHead=grid.lastElementChild.querySelector(".jr-heading .jr-flex, :scope > .rx-bar");
  if(detailHead)detailHead.insertAdjacentHTML("beforeend",max);
  else if(max)grid.lastElementChild.insertAdjacentHTML("afterbegin",bar(gap,max));
  function layout(){
   for(const k of ["ratio","third","middle"])grid.style.setProperty("--"+k,v[k]+"%");
   const stack=q(".rx-stack");
   if(stack&&!v.fold.length)stack.style.gridTemplateRows=v.height+"fr 10px "+(100-v.height)+"fr";
   for(const el of all("[data-grip]"))el.setAttribute("aria-valuenow",v[el.dataset.grip]);
  }
  layout();
  for(const el of all("[data-grip]")){
   const key=el.dataset.grip,vertical=key==="height";
   let origin,initial;
   const point=e=>vertical?e.clientY:e.clientX;
   function set(n){v[key]=Math.round(Math.max(history?16:25,Math.min(history?68-v[key==="third"?"middle":"third"]:75,n)));layout()}
   el.onpointerdown=e=>{el.setPointerCapture(e.pointerId);origin=point(e);initial=v[key]};
   el.onpointermove=e=>{if(el.hasPointerCapture(e.pointerId))set(initial+100*(point(e)-origin)/(vertical?el.parentElement.clientHeight:grid.clientWidth))};
   el.onkeydown=e=>{if(e.key.startsWith("Arrow")){e.preventDefault();set(v[key]+(/Up|Left/.test(e.key)?-2:2))}};
  }
  for(const el of all("[data-posx]"))el.scrollTo(...(v.pos[el.dataset.posx]||[0,0]));
  if(j)draftGuard.mount();
  const detail=q(".rx-info");if(detail)detail.ontoggle=()=>{v.info=detail.open};
 }
 function duplicate(){
  if(admin()){
   const url=new URL("index.html",location.href);
   url.search=new URLSearchParams({mode:"preview",scene:s.page,theme,data:sampleKey});
   return modal("別タブで開く","独立した初期例を開きます。権限・登録情報・入力は渡しません。再度本人確認が必要です。"+'<p><a href="'+h(url.href)+'" target="_blank" rel="noopener">初期例を開く ↗</a></p>');
  }
  remember();
  const url=new URL("index.html",location.href);
  const token="rx:"+crypto.randomUUID();
  try{
   const snapshot=structuredClone({dataset:sampleKey,journal:journal.snapshot(),repos,views,stores,page:s.page,repo:s.repo,space:s.space,scenario:s.scenario,revision,problem});
   for(const view of Object.values(snapshot.views)){view.message="";view.compose=false;view.pattern="";view.addRule=false;view.checkPath="";view.checked=false}
   localStorage.setItem(token,JSON.stringify(snapshot));
   setTimeout(()=>localStorage.removeItem(token),60000);
   url.search=new URLSearchParams({mode:"preview",scene:s.page,theme,data:sampleKey,review:token});
   window.open(url,"_blank","noopener");
  }catch{redraw("別タブに引き継げません。元の画面で続けてください。")}
 }
 function init(scene,token){
  if(!Object.hasOwn(pages,scene))return;
  s.page=scene;
  if(admin()||!token||!/^rx:[a-f0-9-]{36}$/.test(token))return;
  let snap;
  try{snap=JSON.parse(localStorage.getItem(token))}catch{note="複製条件を読み取れません。";return}
  localStorage.removeItem(token);
  if(!snap){note="複製条件は失効しました。";return}
  if((snap.dataset??"standard")!==sampleKey){note="検証データセットが異なります。";return}
  ({repos,views,stores,revision,problem}=snap);journal.load(snap.journal);
  Object.assign(s,{repo:snap.repo,space:snap.space,scenario:snap.scenario});
 }
 function dispatch(key,e){
  const [k,...rest]=key.split(":"),id=rest.join(":"),v=view();
  if(k==="menu"){const same=menu===id;closeMenu();if(!same)dropdown(id);return}
  if(k==="use"){const space=menu==="space";closeMenu();return pickSpace(space?s.repo:id,space?id:"direct")}
  closeMenu();
  if(k==="manage"){
   if(!repoAllowed()||window.accessDesk&&!accessDesk.confirmRepo())return redraw("管理権限がありません。現在の画面で作業を続けられます。");
   if(s.page!==id)move(id);else redraw();return;
  }
  if(k==="cancel")return q("dialog").close();
  if(k==="ok")return confirmAction();
  if(admin()&&!repoReady())return redraw();
  if(k==="jr")return journal.dispatch(id);
  if(k==="copy"){navigator.clipboard.writeText(id).then(()=>redraw("コピーしました"),()=>modal("コピーする文字列",h(id)));return}
  if(k==="duplicate")return duplicate();
  if(k==="clearCommits"){v.other="";return redraw("")}
  if(k==="clearQuery"){v.query="";if(s.page==="git"&&v.tab==="subs")v.status="すべて";return redraw("")}
  if(k==="foldHistory"){v.hideHistory=!v.hideHistory;return redraw()}
  if(k==="detail"){v.hideDetail=!v.hideDetail;v.wide=false;redraw();return q("[data-r=detail]")?.focus({preventScroll:true})}
  if(k==="wide"){v.wide=!v.wide;v.hideDetail=false;redraw();return q("[data-r=wide]")?.focus({preventScroll:true})}
  if(k==="phone"){v.phone=+id;return redraw()}
  if(k==="dismiss"&&!v.warning)return redraw("");
  if(k==="dismiss")return;
  if(k==="refresh"){
   if(is("offline")||problem==="取得不能"||problem==="権限不足")return redraw("更新に失敗しました。前回の表示と入力を維持します。");
   if(is("unknown"))s.scenario="standard";
   let msg=pages[s.page]+"を更新しました。";
   if(s.page==="git"&&ws()&&data().pending){
    const d=data();
    if(d.pending.unknown)msg=gitLabels[d.pending.kind]+" "+d.pending.head+" · 相手の反映は未確認。再送せず相手側の記録を照合してください。";
    else {d.up=d.pending.head;msg="追跡先を再取得し "+d.up+" の反映を確認しました（模擬）。";delete d.pending}
   }
   if(s.page!=="git"||!ws()||!data().pending?.unknown)delete v.warning;
   return redraw(msg);
  }
  if(k==="work"||k==="git")return move(k,{tree:true});
  if(admin())return manage(k,id,v);
  if(k==="wrap"){v.wrap=!v.wrap;return redraw()}
  if(s.page==="files")return fileAct(k,id,v);
  const d=data();
  if(k==="tab"){if(v.tab===id)return;remember();note="";switchTab(v,id,d);return render()}
  if(v.tab==="ignore")return source.act(k,id,v,d);
  sourceAct(k,id,v,d,e);
 }
 app.addEventListener("click",e=>{
  const b=e.target.closest("[data-r]");
  if(!b){closeMenu();return}
  e.stopImmediatePropagation();
  const box=b.closest("[data-posx]"),focus=b.dataset.r;
  const menuKey=b.closest(".rx-choice")?.id;
  const pane=q("[data-posx=diff]");
  const first=pane&&["wrap","split"].includes(focus)&&all("[data-file]").find(a=>a.getBoundingClientRect().bottom>pane.getBoundingClientRect().top);
  const offset=first&&first.getBoundingClientRect().top;
  const xs=first&&all(".rx-hunk").map(n=>n.scrollLeft);
  dispatch(focus,e);
  if(first){
   const match=all("[data-file]").find(a=>a.dataset.file===first.dataset.file);
   if(match)q("[data-posx=diff]").scrollTop+=match.getBoundingClientRect().top-offset;
   all(".rx-hunk").forEach((n,i)=>n.scrollLeft=xs[i]||0);
  }
  if(menuKey)return q('[popovertarget="'+menuKey+'"]')?.focus({preventScroll:true});
  if(!b.isConnected&&!q("dialog")?.open&&!document.activeElement.closest(".inline-editor")){
   const next=all("[data-r]").find(x=>x.dataset.r===focus&&x.offsetHeight);
   if(next){next.focus({preventScroll:true});if(box&&e.detail===0)next.scrollIntoView({block:"nearest"})}
  }
 },true);
 app.addEventListener("keydown",e=>{
  if(menu&&e.key==="Escape")closeMenu();
  const pane=e.target.closest("[data-posx]"),area=pane?.dataset.posx;
  if(s.page==="git"&&["index","changes","history","review"].includes(area)&&!e.target.closest("textarea,input,select,[contenteditable]")&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="a"){
   e.preventDefault();if(view().multi!==area||!pane.querySelector(".rx-file"))return;
   dispatch("all:"+area,e);q('[data-posx="'+area+'"]')?.focus({preventScroll:true});return;
  }
  const row=e.target.closest(".rx-row");
  if(!row||!["ArrowUp","ArrowDown"].includes(e.key))return;
  const next=e.key==="ArrowUp"?row.previousElementSibling:row.nextElementSibling;
  if(!next?.matches(".rx-row")){
   if(row.classList.contains("jr-row")){
    const rows=all(".jr-row"),target=rows[rows.indexOf(row)+(e.key==="ArrowUp"?-1:1)];
    if(target){e.preventDefault();target.focus();target.click()}
   }
   return;
  }
  e.preventDefault();next.focus();next.click();
 });
 app.addEventListener("change",e=>{
  const key=e.target.dataset.val;
  if(!key)return;
  e.stopImmediatePropagation();const val=e.target.value;
  if(key.startsWith("jr-"))return journal.filter(key.slice(3),val);
  if(key==="from")from=val;
  else if(key==="to")to=val;
  else {view().status=val;return redraw()}
  gitOp("direction","",view(),data());
 },true);
 app.addEventListener("input",e=>{
  const el=e.target,key=el.dataset.query;
  if(el.dataset.rule){
   const v=view();
   if(el.dataset.rule==="path"){v.checkPath=el.value;v.checked=false;q(".rule-result")?.remove()}
   else {v.pattern=el.value;v.ruleError=""}
   return;
  }
  if(el.hasAttribute("data-draft")){view().message=el.value;q('[data-r=commit]').disabled=!el.value.trim()||!!blocked()||!data().index.length;return}
  if(!key||e.isComposing)return;
  const v=view(),n=el.selectionStart;v[key]=el.value;
  if(s.page==="git"&&key==="query")v.pos.diff=[0,0];
  redraw();const field=q('[data-query="'+key+'"]');field.focus();field.setSelectionRange(n,n);
 });
 function route(page,opts){
  remember();
  if(page==="git"&&opts.tree===false&&ws()){
   const v=views[context()+":git"]??=newView(),d=data();
   switchTab(v,"history",d);
   v.commit=d.history.findIndex(c=>c.source===opts.commit);v.phone=2;v.hideDetail=false;v.query=v.other="";v.closed=[];v.pos={};
   setPicked(v,"history",d.history[v.commit]?.files.slice(0,1)||[]);
  }
 }
 function pendingSwitch(key){
  const from=menu;
  closeMenu();
  return ()=>{menu=from;dispatch(key)};
 }
 function draftNames(){
  return [["message","コミットメッセージ"],["pattern","除外パターンの入力"]].filter(([k])=>Object.values(views||{}).some(v=>v[k])).map(([,label])=>label).join("・");
 }
 return {draftNames,clearDrafts(){for(const v of Object.values(views)){v.message="";v.pattern=""}},hasDraft:()=>!!draftNames(),capturePanel,resumePanel,pendingSwitch,journal,registeredCount:()=>repos.length,label:key=>repo()?.spaces.find(x=>x.id===key)?.name||"未選択",exists:key=>!!repo()?.spaces.some(x=>x.id===key),origin:()=>pickSpace("Atlas","ui-perf"),hasHome:()=>!!findRepo("Atlas")?.spaces.some(w=>w.id==="ui-perf"),init,reset,show,selectors,route,active,remember,name:()=>ws()?.name,problems,trialProblem:()=>problem,setProblem(value){problem=value},title:()=>pages[s.page]};
})();
