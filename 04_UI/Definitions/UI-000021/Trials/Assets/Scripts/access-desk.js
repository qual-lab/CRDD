// D案だけで使う架空の共有環境。認証・設定・登録の実サービスやブラウザ保存領域には接続しない。
window.accessDesk=(()=>{
 const h=x=>String(x??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
 const B=(k,label,cls="",off=false)=>'<button type="button" data-ac="'+h(k)+'" class="'+cls+'" '+(off?"disabled":"")+'>'+label+'</button>';
 const row=(a,b)=>'<div class="ac-row">'+a+'<div class="ac-actions">'+b+'</div></div>';
 const line=(k,v)=>'<div class="ac-line"><span>'+k+'</span><div>'+v+'</div></div>';
 const msg=t=>'<p class="ac-msg" role="status">'+h(t)+'</p>';
 const select=(id,name,list,val,off=false)=>'<label>'+name+'<select aria-label="'+h(name||(id==="role"?"ロール":"状態"))+'" data-acfield="'+h(id)+'" '+(off?"disabled":"")+'>'+
  Object.entries(list).map(([k,v])=>'<option value="'+h(k)+'" '+(k===val?"selected":"")+'>'+h(v)+'</option>').join("")+'</select></label>';
 const input=(id,label,val,type="text")=>'<label>'+label+'<input id="'+id+'" autocomplete="off" type="'+type+'" maxlength="'+(type==="email"?254:64)+'" value="'+h(val)+'"></label>';
 const roles={Administrator:"管理者",Manager:"管理担当",Developer:"開発者"};
 const states={pending:"初回ログイン待ち",expired:"登録期限切れ",active:"利用中"};
 const start=Date.parse("2026-12-23T10:00:00+09:00"),week=168*3600000;
 const date=n=>new Date(n+9*3600000).toISOString().slice(0,16).replaceAll("-","/").replace("T","　")+"（JST）";
 const logo='<img width="32" height="32" src="../../../../Assets/Brand/crdd-brand-icon-512x512.jpg" alt="">';
 const url="https://workbench.example.invalid/";
 const narrow=matchMedia("(max-width:880px)");
 let users,actorId,now,registered,loginAs,condition,scope,confirmed,selected,filter,editing,draft,layouts,notice,events,loginNote,links,revision;
 let ok,drop,repoActor;
 const who=()=>users.find(u=>u.id===actorId);
 const actor=()=>h(who().name)+" · "+(scope==="solo"?"単体利用":roles[who().role])+"（模擬）";
 const initials=name=>h(name.split(/\s+/).slice(0,2).map(x=>Array.from(x)[0]).join("").toUpperCase());
 const avatar=()=>initials(who().name);
 const admin=()=>scope==="shared"&&condition!=="denied"&&["Administrator","Manager"].includes(who()?.role);
 const offline=()=>is("offline")||is("unknown");
 const authorized=()=>admin()&&!is("read")&&!offline()&&condition!=="expired"&&condition!=="denied";
 const verified=()=>authorized()&&confirmed===actorId;
 const settingsAccess=()=>({read:!offline()&&condition!=="expired",write:!is("read")&&!offline()&&(scope==="solo"||authorized()&&condition!=="view")});
 const settings=createSettingsDesk({h,B,row,line,select,input,msg,confirm,redraw,access:settingsAccess,dialog,close});
 const title=()=>({users:"ユーザー管理",settings:"設定",welcome:"利用開始"})[s.page];
 const layout=()=>layouts[s.page]??={ratio:50,pane:"both",phone:"list"};
 const picked=()=>users.find(u=>u.id===selected);
 const status=u=>u.sub?"active":now>=u.expires?"expired":"pending";
 const clearFilters=()=>filter={q:"",role:"",status:""};
 function reset(){
  users=["Yuki K.","Mio S.","Haru N.","Sora A.","Aoi K.","Kai I.","Nao M."].map((name,i)=>({
   id:i+1,name,role:i===0?"Administrator":i===1?"Manager":"Developer",sub:i===2?null:"google:"+i,
   email:name.split(" ")[0].toLowerCase()+"@example.com",created:start-2*week,expires:start-week,by:"Yuki K."}));
  actorId=selected=1;now=start;revision=0;scope="shared";confirmed=registered=repoActor=null;loginAs="owner";
  links=new Set([1]);condition="normal";events=[];layouts={};clearFilters();editing=draft=null;notice=loginNote="";settings.reset();
 }
 reset();
 function close(){$("dialog")?.close();ok=drop=null}
 function dialog(name,content,apply,label="反映",discard,disabled=false){
  ok=apply;drop=discard;
  modal(name,'<div class="ac-dialog">'+content+'<p role="alert"></p>'+
    (apply?row(B("cancel","キャンセル"),(discard?B("drop","変更を破棄","danger"):"")+B("ok",label,"primary",disabled)):"")+'</div>');
  const pane=$(".dialog-body");pane.scrollTop=0;pane.querySelector("input,textarea,button")?.focus();
 }
 function confirm(name,body,label,apply,discard,disabled){
  dialog(name,body,()=>{close();apply()},label,discard,disabled);
 }
 function rail(phone=false){
  const entry=(key,label,symbol)=>btn(key,phone?label:icon(symbol,20),phone?"entry":"railbtn",
    'aria-label="'+label+'" data-tip="'+label+'" '+(key===s.page?'aria-current="page"':""));
  return (admin()?entry("users","ユーザー管理","users"):"")+(managementSample?"":entry("settings","設定","settings"))+(phone?entry("profile","プロフィール"):"");
 }
 function trialValues(){
  return {scope,condition,clock:now===start?"start":now%60000?"before":"end",loginAs,entry:actorId===null?"login":"page",...settings.trialValues()};
 }
 function trialApply(x){
  if(x.scope&&scope!==x.scope){
   scope=x.scope;confirmed=repoActor=null;actorId=selected=1;editing=draft=null;condition="normal";historySteps=[];
   if(s.page==="welcome")s.page="summary";
  }
  if(x.condition&&scope==="shared")condition=x.condition;
  if(!authorized())confirmed=repoActor=null;
  if(x.clock){
   const u=users.find(item=>item.id===registered);
   now=x.clock==="start"?start:(u?.expires??start+week)-(x.clock==="before"?1000:0);
  }
  if(x.config)settings.scenario("config",x.config);
  if(x.net)settings.scenario("net",x.net);
  if(x.loginAs)loginAs=x.loginAs;
  if(x.entry==="login"&&scope==="shared"&&actorId!==null){
   deskHistory.reset();lastId=actorId;actorId=confirmed=repoActor=null;historySteps=[];editing=draft=null;loginNote="";
  }else if(x.entry==="page"&&actorId===null){
   actorId=selected=1;if(s.page==="welcome")s.page="summary";loginNote="";
  }
  notice="";
 }
 function open(page){
  close();
  if(page==="users"&&!verified()){
   if(!authorized())return dialog("ユーザー管理を開けません","本人の管理権限とセッションを再確認してください。");
   confirmed=actorId;
  }
  if(s.page!==page){navigate(page)}else redraw();
 }
 function panes(left,right,footer=""){
  const v=layout();
  return '<div class="ws-split" data-pane="'+(narrow.matches?"both":v.pane)+'" data-phone="'+v.phone+'" style="--split:'+v.ratio+'%">'+
   '<section class="ws-left">'+left+'</section><div class="ws-grip" tabindex="0" role="separator" aria-label="一覧の幅" aria-valuemin="30" aria-valuemax="70" aria-valuenow="'+v.ratio+'" aria-orientation="vertical"></div>'+
   '<section class="ws-panel"><div class="ac-pane-head"><small>'+(s.page==="users"?"共有環境":"設定対象")+'</small>'+(narrow.matches||v.pane==="left"?"":B("width:right",paneSize(v.pane)))+'</div><div class="ac-body" tabindex="0">'+right+'</div>'+(footer?'<footer>'+footer+'</footer>':"")+'</section></div>';
 }
 function show(){
  if(!title())return false;
  document.title=title()+" · "+(s.page==="settings"?s.repo:"CRDD Workbench");
  const config=s.page==="settings",manage=s.page==="users",v=layout();
  if(manage&&authorized()&&(!editing||editor===actorId&&editTarget===selected))confirmed=actorId;
  const tabs=config?'<nav aria-label="設定の分類">'+Object.entries(settings.context()).map(([id,name])=>B("tab:"+id,name,id===settings.tab?"on":"")).join("")+'</nav>':"";
  const body=config?(!s.repo?repositoryStart():settings.build(panes)):manage?administration():
   '<div class="ac-single"><h2>ログインしました</h2><p>この利用者のリポジトリ利用権限は未確認です。プロフィールで連携状態を確認してください。</p>'+B("account","プロフィール")+"</div>";
  const split=body.includes('class="ws-split"');
  const control=split?(narrow.matches?B("phone:list",v.phone==="detail"?"一覧へ":"一覧",v.phone==="list"?"on":"")+B("phone:detail","詳細",v.phone==="detail"?"on":""):
    paneControl(v.pane,label=>B("width:left",label))+B("tabCopy",paneIcon("detach","別タブで開く"))):config&&!narrow.matches?B("tabCopy",paneIcon("detach","別タブで開く")):"";
  $(".canvas").innerHTML='<div class="ac"><div class="ac-title"><strong>'+title()+'</strong>'+tabs+'<div class="spacer"></div>'+(manage&&verified()&&!editing?creationButton("user"):"")+((split||config)?B("refresh",paneIcon("refresh","更新")):"")+control+'</div>'+
   (notice?msg(notice):"")+body+'</div>';
  if(split)workDesk.bindSplit(v);
  if(v.restore){
   for(const [key,y] of Object.entries(v.restore))$(key)?.scrollTo(0,y);
   delete v.restore;
  }
  if(config)draftGuard.mount();
  return true;
 }
 function redraw(text="",resetRight=false){
  notice=text;
  if(!$(".ac"))return render();
  const saved=layout().scroll??={};
  const selectors=[".ws-left",".ac-body",".ac-list"];
  for(const key of selectors)if($(key)?.clientHeight)saved[key]=$(key).scrollTop;
  if(resetRight)saved[".ac-body"]=0;
  show();
  for(const key of selectors)if($(key)?.clientHeight)$(key).scrollTop=saved[key]||0;
 }
 function detail(phone="detail"){const v=layout();v.phone=phone;if(v.pane!=="both"&&v.pane!==(phone==="list"?"left":"right"))v.pane="both";redraw("",true)}
 const allowed=role=>Object.hasOwn(roles,role)&&verified()&&(role!=="Administrator"||who().role==="Administrator");
 const badge=u=>'<span class="ac-person">'+initials(u.name)+'</span>';
 function administration(){
  if(editing&&(editor!==actorId||editTarget!==selected))return msg("編集中の対象が異なります。元の利用者と対象を確認してください。");
  if(!verified())return msg("管理権限または管理セッションを確認できません。一覧を開く前に本人確認をやり直してください。")+B("verify","管理権限を確認");
  const visible=users.filter(u=>(!filter.role||u.role===filter.role)&&(!filter.status||status(u)===filter.status)&&u.name.toLowerCase().includes(filter.q.trim().toLowerCase()));
  const left='<div class="ac-filters"><input type="search" id="userQuery" placeholder="⌕　表示名で検索" aria-label="表示名で検索" value="'+h(filter.q)+'">'+
   select("role","",{"":"全ロール",...roles},filter.role)+select("status","",{"":"全状態",...states},filter.status)+'</div>'+
   row("ユーザー　"+visible.length+" / "+users.length+" 名"+(filter.q||filter.role||filter.status?B("clear","条件を解除","ac-text"):""),["pending","expired"].map(k=>states[k]+" "+visible.filter(u=>status(u)===k).length).join("　·　"))+
   '<div class="ac-list">'+(visible.map(u=>B("person:"+u.id,badge(u)+'<b>'+h(u.name)+(actorId===u.id?"　<small>自分</small>":"")+'</b><span>'+roles[u.role]+'</span>'+stateLabel(u),
    "ac-user"+(selected===u.id&&!editing?" on":""))).join("")||emptyList("条件に一致するユーザーはいません。",B("clear","条件を解除")))+'</div>';
  if(editing){
   const create=editing==="new",list=Object.fromEntries(Object.entries(roles).filter(([k])=>allowed(k)));
   const fields='<h2>'+(create?"ユーザーを登録":"表示名とロールを変更")+'</h2><p>共有環境の模擬登録です。架空の情報だけを入力してください。</p>'+
    input("display","表示名",draft.name)+select("grant","ロール",list,draft.role)+
    (create?input("email","Google アカウントのメールアドレス",draft.email,"email")+
      '<p>Gmail または Google Workspace。例：ren.t@example.com</p><section><h3>初回ログイン</h3>'+
      line("登録の有効期間","7日間")+msg("登録したアドレスで初めてログインするときに紐付けます。メールは送信しません。共通URLをお伝えください。")+'</section>':line("登録アドレス",h(draft.email)));
   return panes(left,fields,row(B("abort","キャンセル"),B("check",create?"登録":"保存","primary")));
  }
  const u=picked();
  if(!u)return panes(left,emptyList("ユーザーを選択してください。"));
  const active=!!u.sub, renew=who().role==="Administrator";
  const info=(!visible.includes(u)?msg("選択中のユーザーは絞り込みの対象外です。"):"")+
   row('<h2>'+badge(u)+h(u.name)+'　'+stateLabel(u)+'</h2>',active&&allowed(u.role)?B("edit","編集"):"")+
   line("ロール",roles[u.role])+line("登録アドレス",h(u.email))+line("登録者",h(u.by))+line("登録日時",date(u.created))+
   '<section><h3>'+(active?"本人確認":"初回ログイン")+'</h3>'+
   (active?line("Google アカウント","紐付け済み"):line("登録期限",date(u.expires))+line("Google アカウント","未紐付け")+
     (now>=u.expires?msg("登録期限が切れています。宛先とロールを確認し、期限を更新してください。"):""))+'</section>'+
   (!active?'<section><h3>Workbench の共通URL</h3><p>全員が同じ入口からログインできます。</p>'+
    row('<input readonly aria-label="共通URL" value="'+url+'">',B("copy","URLをコピー"))+
    (renew?"":msg("期限の更新と取消は管理者に依頼してください。"))+'</section>':"")+
   (events.some(e=>e.id===u.id)?'<section><h3>操作記録</h3>'+events.filter(e=>e.id===u.id).map(e=>line(e.op,h(e.by)+" · "+date(e.time))).join("")+"</section>":"");
  return panes(left,info,!active&&renew?row(B("cancelUser","事前登録を取り消す","danger"),B("renew","登録期限を更新")):"");
 }
 const stateLabel=u=>'<span class="ac-status '+status(u)+'">● '+states[status(u)]+'</span>';
 function record(u,op){events.unshift({id:u.id,by:who().name,time:now,op});revision++}
 let initialUser,editor,editTarget;
 const userDirty=()=>!!editing&&JSON.stringify(draft)!==initialUser;
 function userGuard(next){
  if(!userDirty())return next();
  draftGuard.ask("ユーザーの入力を破棄しますか？",(verified()&&editor===actorId?draft.name||draft.email||"新規ユーザー":"ユーザー1件")+" の未保存の入力だけを破棄します。登録済みの情報は残ります。",()=>{editing=draft=null;next()});
 }
 function startEdit(create){
  if(!verified()||!create&&(!picked()?.sub||!allowed(picked().role)))return;
  draft=create?{name:"",role:"Developer",email:""}:{...picked()};initialUser=JSON.stringify(draft);editor=actorId;editTarget=selected;editing=create?"new":"edit";detail();$("#display")?.focus();
 }
 function check(op){
  const create=op==="check"&&editing==="new",user=create?null:picked(),change=op==="check";
  if(!verified()||!create&&!user||change&&(editor!==actorId||editTarget!==selected))return;
  const {name,role,email}=change?draft:user;
  const identity=actorId,stamp=revision;
  const permit=()=>identity===actorId&&verified()&&allowed(role)&&(create||picked()===user&&allowed(user.role)&&
   (change?!!user.sub:!user.sub&&who().role==="Administrator"));
  if(!permit())return redraw("管理権限と対象を再確認してください。");
  if(!name.trim()||!/^\S+@[^@\s]+\.[^@\s]+$/.test(email)||create&&!$("#email").validity.valid)return redraw("表示名とメールアドレスを確認してください。");
  if(create&&users.some(u=>u.email===email))return redraw("同じアドレスの登録があります。既存の登録を確認してください。");
  if(user?.role==="Administrator"&&role!==user.role&&users.filter(u=>u.role==="Administrator"&&u.sub).length<=1)
   return redraw("最後の利用可能な管理者は変更できません。後任のログインを先に確認してください。");
  const title=change?create?"ユーザーを登録":"ユーザーを変更":op==="renew"?"登録期限を更新":"事前登録を取り消す";
  const apply=()=>{
   if(!permit()||stamp!==revision||condition==="stale")return redraw("確認後に対象または権限が変わりました。操作せず、再確認に戻りました。");
   if(create){
    const u={id:100+revision,name:name.trim(),email,role,created:now,expires:now+week,by:who().name};
    users.splice(2,0,u);registered=u.id;loginAs="recent";selected=u.id;clearFilters();record(u,title);
   }else{
    record(user,title);
    if(change)Object.assign(user,{name:name.trim(),role});
    else if(op==="renew"){user.expires=now+week;registered=user.id;loginAs="recent"}
    else{users.splice(users.indexOf(user),1);selected=null}
   }
   editing=draft=null;
   if(!verified())confirmed=null;
   notice=title+"：完了";render();
  };
  const grant=change&&(create?role!=="Developer":role!==user.role);
  if(!grant&&op!=="cancelUser")return apply();
  confirm(title,line("表示名",h(name))+line("登録アドレス",h(email))+
    (grant?line("ロール",(user?roles[user.role]:"未登録")+" → "+roles[role])+msg("共有環境の操作権限が変わります。リポジトリやGitホストの権限は付与しません。"):
    msg("事前登録を削除し、このアドレスでは初回ログインできなくなります。他の利用者は変わりません。")),title,apply);
 }
 function profile(){
  const linked=links.has(actorId);
  dialog("プロフィール",row('<h2>'+badge(who())+h(who().name)+'</h2>',scope==="solo"?"単体利用":roles[who().role])+
   '<section><h3>Gitホスト連携</h3>'+line("GitHub",linked?"● 連携済み":"未連携")+
   (linked?line("連携アカウント",actorId===1?"@yuki-k":"@demo-"+actorId):"")+
   msg("Gitホストの連携は本人のログインとは別です。")+
   B("link",linked?"連携を解除":"連携する")+'</section>'+(scope==="shared"?'<section>'+B("logout","ログアウト")+'</section>':""));
  $("dialog").classList.add("ac-profile");
  $("dialog").addEventListener("close",e=>e.target.classList.remove("ac-profile"),{once:true});
 }
 function link(){
  const linked=links.has(actorId);
  confirm(linked?"Gitホスト連携を解除":"Gitホスト連携",linked?"Google の本人登録は維持します。":"架空のGitHubアカウントをこの利用者に連携します。",linked?"解除":"連携",()=>{
   if(linked)links.delete(actorId);else links.add(actorId);
   profile();if(linked&&condition==="revoke")$(".ac-dialog").insertAdjacentHTML("beforeend",msg("外部側の失効は未確認です。Gitホスト側の接続を確認してください。"));
  });
 }
 const loginOptions={owner:"管理者の例",manager:"管理担当の例",developer:"開発者の例",recent:"直近の事前登録",again:"前回と同じ本人",wrong:"別アカウント",unknown:"未登録",invalid:"本人確認不能",race:"紐付け直前に変更"};
 let lastId=null;
 function leave(){
  if(reviewDesk.hasDraft())return draftGuard.ask("ログアウトして下書きを破棄しますか？","このタブにある全作業領域の"+reviewDesk.draftNames()+"を破棄します。保存済みの設定と確定した履歴は残ります。",()=>{reviewDesk.clearDrafts();leave()});
  close();deskHistory.reset();lastId=actorId;actorId=confirmed=repoActor=null;historySteps=[];editing=draft=null;
  loginNote="ログアウトしました。"+(condition==="revoke"?"外部の失効は未確認です。連携先を確認してください。":"外部アカウントのログイン状態とは別です。");
  render();
 }
 function login(){
  // ここでは確認済みという架空の応答だけを生成する。入力アドレスから所属を推定しない。
  const partner=users.find(x=>x.id===({owner:1,manager:2,developer:4,recent:registered,again:lastId})[loginAs]);
  const pending=users.find(x=>x.id===registered&&!x.sub);
  const subject=partner?.sub||"google:new-"+(partner?.id??registered);
  // 例の組織は example.com のみ。その他の独自ドメインに組織確認済みの応答を補わない。
  const proof={subject,email:partner?.email??pending?.email,verified:loginAs!=="invalid",hd:"example.com"};
  if(loginAs==="wrong")proof.subject="google:other";
  if(loginAs==="unknown")proof.email="unregistered@example.invalid";
  const domain=proof.email?.split("@")[1];
  const bound=users.find(u=>u.sub===proof.subject);
  const candidates=users.filter(u=>!u.sub&&u.email===proof.email&&u.expires>now);
  const matched=bound||(candidates.length===1&&candidates[0]);
  const sameRequest=partner&&matched===partner&&loginAs!=="race";
  if(!proof.verified||!(domain==="gmail.com"||domain===proof.hd)||!sameRequest||offline()){
   loginNote="ログインできませんでした。アカウントと接続を確認し、解決しない場合は管理者にお問い合わせください。";
   return render();
  }
  actorId=matched.id;
  if(!bound){matched.sub=proof.subject;record(matched,"初回ログイン")}
  confirmed=null;selected=actorId;loginAs="again";clearFilters();layouts={};notice=loginNote="";
  s.page=actorId===1?"summary":"welcome";render();
 }
 function gate(){
  if(actorId!==null&&actorId!==1){
   if(!["welcome","users"].includes(s.page))s.page="welcome";
   app.innerHTML='<aside class="rail"><img src="../../../../Assets/Brand/crdd-brand-icon-512x512.jpg" alt="CRDD"><div class="spacer"></div>'+ (admin()?btn("users",icon("users"),"railbtn",'aria-label="ユーザー管理" data-tip="ユーザー管理"'):"")+btn("profile",avatar(),"avatar",'aria-label="プロフィール"')+'</aside>'+
    '<header class="bar">'+(admin()?btn("users","ユーザー管理","chip mobile"):"")+btn("profile","プロフィール","chip mobile")+'<div class="spacer"></div>'+B("logout","ログアウト","chip")+'</header><div class="canvas" tabindex="-1"></div><dialog></dialog>';
   show();return true;
  }
  if(actorId!==null)return false;
  document.title="ログイン · CRDD Workbench";
  app.innerHTML='<div class="ac-login"><header>'+logo+' CRDD Workbench</header>'+
   '<div><section><h2>ログイン</h2>'+
   '<p>管理者が登録したメールアドレスの Google アカウントでログインしてください。</p>'+
   B("google","Google でログイン","primary")+'<p>Gmail または Google Workspace に対応</p>'+
   (loginNote?msg(loginNote):"")+'<h3>初めて利用する方へ</h3><p>初回ログイン時に登録情報と Google アカウントを紐付けます。登録期限が切れた場合は管理者にお問い合わせください。</p>'+
   '<small>操作試作 · 外部への接続はありません</small></section></div></div><dialog></dialog>';
  return true;
 }
 function change(e){
  const el=e.target,k=el.dataset.acfield;
  if(!k)return;
  const value=el.value;
  if(k.startsWith("choice:"))return settings.change(k.split(":"),value);
  if(k==="grant"){draft.role=value;return}
  if(["role","status"].includes(k)){filter[k]=value;return redraw()}
 }
 function dispatch(k,id){
  if(k==="ok"&&ok){
   const error=ok();if(typeof error==="string"&&$(".ac-dialog [role=alert]"))$(".ac-dialog [role=alert]").textContent=error;
   return;
  }
  if(k==="cancel")return close();
  if(k==="drop"){const fn=drop;close();return fn?.()}
  if(actorId===null)return k==="google"?login():undefined;
  if(k==="account")return profile(); // 下書きは保持
  if(k==="logout"||k==="toLogin")return settings.guard(leave);
  if(k==="link")return link();
  if(k==="verify")return open("users");
  if(k==="tab")return id===settings.tab?close():settings.guard(()=>{settings.chooseTab(id);layout().phone="list";layout().pane="both";redraw("",true)});
  if(k==="refresh"){
   if(offline()||condition==="expired"||s.page==="settings"&&!s.repo)return redraw("更新に失敗しました。入力と前回の表示を維持します。");
   if(s.page==="settings")return settings.act("refresh",id,detail);
   return redraw("ユーザー一覧を更新しました。");
  }
  if(k==="width"){
   const v=layout();v.pane=v.pane===id?"both":id;
   redraw();return $('[data-ac="width:'+id+'"]')?.focus({preventScroll:true});
  }
  if(k==="phone"){layout().phone=id;return redraw()}
  if(k==="tabCopy"){
   const dest=new URL(location.href);
   dest.search="";dest.hash="";
   for(const [name,val] of Object.entries({mode:"preview",scene:s.page,theme,data:sampleKey,view:settings.tab}))dest.searchParams.set(name,val);
   return dialog("別タブで開く","同じ画面の初期例を開きます。本人確認・ユーザー情報・下書き・操作結果は引き継ぎません。<p><a target=\"_blank\" rel=\"noopener\" href=\""+h(dest.href)+"\">初期例を開く ↗</a></p>");
  }
  if(s.page==="settings")return settings.act(k,id,detail);
  if(!verified())return;
  if(k==="person"){selected=Number(id);editing=draft=null;return detail()}
  if(k==="register"||k==="edit")return startEdit(k==="register");
  if(k==="abort"){editing=draft=null;layout().phone="list";return redraw()}
  if(k==="clear"){clearFilters();return redraw()}
  if(["check","renew","cancelUser"].includes(k))return check(k);
  if(k==="copy"){
   const field=$('.ac [readonly]');field.select();
   try{if(document.execCommand("copy"))return redraw("共通URLをコピーしました。")}catch{}
   dialog("共通URLをコピー",'<input readonly value="'+url+'">選択されたURLを手動でコピーしてください。');
   $(".ac-dialog input").select();
  }
 }
 function click(e){
  const b=e.target.closest("button");
  if(!b||b.disabled||!app.contains(b))return;
  const op=b.dataset.act,r=b.dataset.r;
  if(s.page==="work"&&workDesk.hasDraft()&&(op==="users"||b.dataset.ac==="logout")){
   e.stopImmediatePropagation();return workDesk.guard(()=>b.click());
  }
  if(userDirty()&&(/^(person:|abort$|register$|logout$|toLogin$)/.test(b.dataset.ac)||/^(settings$|nav:|back$|run:|reset$)/.test(op)||/^(use:|manage:)/.test(r))){
   e.stopImmediatePropagation();return userGuard(()=>b.click());
  }
  if(b.dataset.ac){
   e.stopImmediatePropagation();
   const key=b.dataset.ac;
   dispatch(...key.split(":"));
   if(!b.isConnected&&!$("dialog")?.open&&!document.activeElement.closest(".inline-editor"))[...app.querySelectorAll("[data-ac]")].find(el=>el.dataset.ac===key&&el.offsetWidth)?.focus({preventScroll:true});
   return;
  }
  if(op==="users"){e.stopImmediatePropagation();return settings.guard(()=>open("users"))}
  if(s.page!=="settings"||!settings.dirty())return;
  if(op&&/^(nav:|back$|run:|reset$)/.test(op)||r&&/^(use:|manage:)/.test(r)){
   e.stopImmediatePropagation();
   settings.guard(op?()=>act(op):reviewDesk.pendingSwitch(r));
  }
 }
 function init(scene){
  document.addEventListener("click",click,true);
  app.addEventListener("input",e=>{
   const f=e.target;
   if(f.id==="userQuery"){
    filter.q=f.value;
    if(e.isComposing)return;
    const at=f.selectionStart;redraw();$("#userQuery").focus();$("#userQuery").setSelectionRange(at,at);
   }
   if(editing&&f.id==="display")draft.name=f.value;
   if(editing&&f.id==="email")draft.email=f.value.trim();
  });
  app.addEventListener("change",change);
  narrow.addEventListener("change",()=>{if(title()&&actorId)redraw()});
  if(scene==="settings"){
   s.page="settings";
   const tab=new URLSearchParams(location.search).get("view");
   if(Object.hasOwn(settings.context(),tab))settings.chooseTab(tab);
  }
  if(scene==="users"){s.page="users";if(authorized())confirmed=actorId}
  if(scene==="login")actorId=null;
 }
 const canManageRepo=()=>scope==="solo"?!offline()&&!is("read"):authorized();
 function capture(){
  if(!["users","settings"].includes(s.page))return;
  const {ratio,pane,phone,scroll}=layout(),restore={...scroll};
  for(const key of [".ws-left",".ac-body",".ac-list"])if($(key)?.clientHeight)restore[key]=$(key).scrollTop;
  const state=s.page==="users"?{selected,filter}:{settings:settings.capture()};
  return structuredClone({state,ratio,pane,phone,restore});
 }
 function resume(saved){
  if(!saved||!title())return;
  const {state,...position}=structuredClone(saved);
  Object.assign(layout(),position);
  if(s.page==="users"&&authorized()){
   editing=draft=null;filter=state.filter;
   selected=users.some(u=>u.id===state.selected)?state.selected:null;
  }
  if(s.page==="settings"&&settingsAccess().read)settings.resume(state.settings);
 }
 return {capture,resume,requiresSettingsReload:settings.needsReload,dirty:()=>userDirty()||settings.dirty(),guard:next=>userGuard(()=>settings.guard(next)),init,open,show,trialValues,trialApply,loginOptions,profile,rail,avatar,title,gate,reset,actor,canManageRepo,
  confirmRepo(){if(!canManageRepo())return false;repoActor=actorId;return true},
  repoVerified:()=>canManageRepo()&&repoActor===actorId,
  linked:()=>links.has(actorId),isolated:()=>actorId!==1};
})();
