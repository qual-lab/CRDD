// D 案の模擬記録。会議の本文は開催時の写し、確認と完了は記録への追記。
function createTopicDesk({saveEntry,B,bar,body,gap,h,search,line,input,val,ask,applyNow,opt,can,blocked,move,redraw,remember,view,showFile,context,problem,at,restore}){
 const typeLabels={News:"お知らせ",Discussion:"議論",Idea:"提案","Action Item":actionItemsLabel,Report:"進捗報告",Decision:"決定事項"};
 const types=Object.keys(typeLabels);
 const typeNames=Object.values(typeLabels);
 const states=["検討中","判断待ち","決定あり","保留中"];
 const users=["Yuki","Mio","Ren","Kai"],people=opt(users);
 const pad=n=>String(n).padStart(2,"0"),ref=(type,n)=>type+"-"+String(n).padStart(6,"0");
 const tid=n=>ref("TOPIC",n),mid=n=>ref("MTG",n);
 const day=d=>"2026-12-"+pad(d),stamp=(day,time)=>"12/"+day+" "+time;
 const base=tid(37),other=tid(36),first=mid(12),next=mid(13);
 const active=()=>["topics","actions","meet"].includes(s.page);
 const key=(id,n)=>id+"/E"+pad(n),promise=key(base,3);
 const agenda=(m,i)=>m+"/G"+pad(i);
 const topic=(n,title,owner,status,when,summary)=>({id:tid(n),title,owner,status,when,summary,entries:[],rev:1});
 const meet=(n,date,title,who,summary,notes)=>({id:mid(n),date,title,who,summary,notes:notes.map(([name,text,no])=>({id:agenda(mid(n),no),name,text})),rev:1,history:[],carry:[]});
 function append(t,kind,text,by,when,meta={}){
  t.lastNumber=(t.lastNumber??Math.max(0,...t.entries.map(e=>+e.id.split("/E")[1])))+1;
  const entry={id:key(t.id,t.lastNumber),topic:t.id,kind,text,by,when,...meta};
  t.entries.push(entry);t.when=when;t.rev++;return entry;
 }
 function seed(){
  const a=topic(37,"Workbench で設計書をどうレビューするか","Yuki","決定あり","","v0.22 では Explorer から Markdown を閲覧する。工程別の Documents は索引の仕組みと合わせて時期未定の候補に残す。");
  const b=topic(36,"Visual Design Viewer の表示方式","Mio","検討中","","ローカルでの HTML プレビューの検証範囲を整理する。");
  const c=topic(32,"開発環境の認証方針が変更された","Yuki","検討中","","新しい認証方針が各環境での開発に与える影響を調べる。");
  const release={...topic(0,sample.topic.title,"Yuki","判断待ち","",sample.topic.reason),id:sample.topic.id};
  append(release,1,sample.topic.reason,"Yuki",comparisonTime.cutoff+" "+comparisonTime.limit,{link:"work"});
  const list=[a,b,c,release];
  const meetings=[
   meet(13,day(23)+"T10:00","第 13 回　Workbench 設計レビュー",users.slice(0,3),a.summary+" HTML プレビューの検証範囲は次回確認する。",[
    ["設計書の閲覧方式","Mio　文書タイトルの横断検索には索引が必要で、更新時の負荷が課題になる。\n決定　Explorer を先行。Documents の着手時期は未定。",1],
    ["HTML プレビューの検証範囲","宿題　Ren が次回までに対象ブラウザーを整理する。",2]]),
   meet(12,day(16)+"T10:00","第 12 回　Workbench 設計レビュー",users.slice(0,3),"取得可能な範囲を先に確かめる。",[["設計書の閲覧方式","Yuki から Mio へ、ファイル取得 API の調査を依頼。12/22 までに調べ、次回説明する。",1]]),
   meet(11,day(9)+"T10:00","第 11 回　Workbench 設計レビュー",["Mio","Ren"],"閲覧方式を検討する。",[["操作環境","まず利用場面を確認する。",1]]),
   meet(10,"2026-11-30T14:00","移行前の開発定例",["Yuki","Ren"],"旧記録の参照例。",[["配布","配布経路を調査する。",1]])];
  meetings[0].carry=[{from:first,id:promise,then:"Mio が 12/22 までに調査し、今回の会議で説明する。"}];
  meetings[3].legacy=true;
  append(a,1,"設計書を編集環境の外でも読みたい。","Yuki","12/14 09:00");
  append(a,2,"工程ごとに索引を作る案と、ファイルから直接開く案を検討する。","Ren","12/15 11:00");
  append(a,3,"ファイル取得 API の対応範囲を調査する","Yuki","12/16 10:38",{requester:"Yuki",owner:"Mio",due:day(22),condition:"既存 API で可能な範囲と追加開発が必要な点を整理し、次回の会議で説明する。",source:agenda(first,1)});
  append(a,4,"対象の API を特定。未追跡ファイルの扱いを確認中。","Mio","12/18 14:35",{target:promise,no:1,ack:"Yuki　12/18 15:10"});
  append(a,4,"本文取得とフォルダ単位の一覧は既存 API で対応できる。工程をまたぐタイトル検索には追加調査が必要。","Mio","12/22 16:20",{target:promise,no:2});
  append(a,5,"Explorer を先行し、Documents は時期未定とする。","Yuki","12/23 10:42",{reason:"全ファイルの索引を毎回作る負荷と、更新時の整合性を検証する必要がある。",scope:"v0.22",judge:"Yuki",source:agenda(next,1),link:"chg"});
  append(b,3,"HTML プレビューの検証対象を整理する","Yuki","12/23 10:38",{owner:"Ren",requester:"Yuki",due:day(25),condition:"対象ブラウザーと確認範囲を次回共有する。",source:agenda(next,2)});
  append(c,0,"開発方針の周知：試験環境でも本人認証を必須とする。","Yuki","12/17 09:00");
  const audit=append(c,3,"実行環境ごとの認証条件を整理する","Yuki","12/17 10:00",{requester:"Yuki",owner:"Ren",due:day(23),condition:"差異のある環境と必要な対応を示す。"});
  append(c,3,"影響を受ける自動試験を調べる","Ren","12/18 10:00",{requester:"Ren",owner:"Mio",condition:"対象を列挙する。"});
  append(c,4,"認証方式が異なる環境を特定。","Ren","12/21 10:00",{target:audit.id,no:1});
  append(c,4,"環境別の一覧を共有。","Ren","12/22 16:54",{target:audit.id,no:2});
  const inboxIds=inbox(true).actions.map(([d,from,text,by,num],i)=>{
   const t=topic(num,from+" · "+text,by,"検討中","","依頼元："+from);
   list.push(t);
   return append(t,3,text,by,"12/20 10:"+pad(i),{requester:by,owner:"Yuki",origin:from,due:day(+d.slice(3)||22),condition:"依頼元に結果を共有する。",inbox:i}).id;
  });
  const size=sample.extraTopics;
  for(let i=0;i<size;i++){
   const t=topic(100+i,"設計レビュー · 表示条件 "+(i+1),users[i%3],"検討中","","確認結果の共有");
   list.push(t);
   append(t,3,"操作環境 "+(i+1)+" の差を整理する","Mio","12/19 10:00",{owner:"Ren",requester:"Mio",condition:"比較表を提出する。"});
   meetings.push(meet(100+i,day(1+i%8)+"T11:00","設計確認 "+(i+1),["Ren"],"操作性を確認。",[["確認事項","差分を共有。",1]]));
  }
  return {list,meetings,inboxIds,user:"Yuki",limit:sampleKey==="busy"?12:3,clock:0,serial:300};
 }
 let data;
 const db=()=>data??=seed(),user=()=>db().user;
 const now=()=>business.day+" "+business.clock.time;
 const topics=()=>db().list,meetings=()=>db().meetings;
 const find=id=>topics().find(t=>t.id===id);
 const entry=id=>find(id?.split("/")[0])?.entries.find(x=>x.id===id);
 const meeting=id=>meetings().find(m=>m.id===id?.split("/")[0]);
 const visibleTopics=()=>topics().filter(t=>!(t.entries[0]?.inbox>=db().limit)||t.rev>2);
 const actions=()=>visibleTopics().flatMap(t=>t.entries.filter(e=>e.kind===3));
 const reports=a=>find(a.topic).entries.filter(r=>r.target===a.id).reverse();
 const unavailable=()=>["権限不足","取得不能"].includes(problem())||is("lost");
 const unknown=()=>problem()==="連携不足";
 const status=a=>a.done?"完了":!reports(a).length?"未着手":unknown()?"確認状況不明":reports(a)[0].ack?"確認済み":"確認待ち";
 const progress=a=>status(a)+(a.done?"":(a.due&&a.due<business.clock.date?" · 期限超過":"")+(reports(a).length?" · 継続中":""));
 const groups=["確認待ち","対応中","確認済み","確認状況不明","完了"];
 const group=a=>status(a)==="未着手"?"対応中":status(a);
 const caption=x=>x.title||x.text;
 const btn=(cmd,label,cls="link",off=false)=>B("jr:"+cmd,label,cls,off);
 const go=(id,name,anchor="")=>btn("go:"+id+":"+anchor,h(name)+" ↗");
 const reportName=r=>"報告 #"+pad(r.no);
 const label=id=>id.replace("/E"," / 宿題 #").replace("/G"," / 議題 ");
 function options(items,value){return Object.entries(items).map(([k,n])=>'<option value="'+h(k)+'" '+(value===k?'selected':'')+'>'+h(n)+'</option>').join("")}
 const filterBox=(k,title,items,value)=>listChoice(title,'<select aria-label="'+title+'" data-val="jr-'+k+'">'+options(items,value)+'</select>',!!value,["order","old"].includes(k));
 const actor=()=>user();
 const pick=(name,k,items,value)=>'<label>'+name+'<select data-field="'+k+'">'+options(items,value)+'</select></label>';
 const para=(s,cls="")=>'<p class="'+cls+'">'+h(s)+'</p>';
 const badge=s=>'<span class="jr-state '+(/待ち|不明/.test(s)?"jr-warn":"")+'">● '+h(s.replace(" · 期限超過",""))+'</span>'+(s.includes("期限超過")?'<strong class="rx-del">期限超過</strong>':"");
 const row=(l,r)=>'<div class="jr-flex">'+l+gap+r+'</div>';
 const section=(id,title,html,extra="")=>html?'<section class="jr-section" data-anchor="'+id+'">'+row("<h3>"+title+"</h3>",extra)+html+'</section>':"";
 const linked=m=>topics().flatMap(t=>t.entries.filter(x=>x.source?.startsWith(m.id+"/")));
 const related=a=>meetings().filter(m=>m.carry.some(c=>c.id===a.id)||a.source?.startsWith(m.id+"/"));
 const source=e=>e.source?go(meeting(e.source).id,label(e.source),e.source):"";
 const owned=a=>h(a.requester+" → "+(a.owner||"未定"));
 const canWrite=()=>can()&&!unavailable();
 function listing(v){
  const a=s.page==="actions",m=s.page==="meet";
  const scope=filterBox("scope","担当範囲",{"":"全担当者",own:"自分が担当",ask:"自分が依頼",...(user()!=="Yuki"||v.scope==="askYuki"?{askYuki:"Yuki が依頼"}:{}),...people},v.scope);
  const term=v.query.trim().toLowerCase();
  const who=v.owner;
  const rows=(m?meetings():a?actions():visibleTopics()).filter(x=>{

   if(!business.matches(term,x.id,label(x.id),caption(x),x.summary,x.owner,x.requester,...(x.notes||[]).flatMap(n=>[label(n.id),n.name])))return false;
   if(m)return (!who||x.who.includes(who))&&(!v.month||x.date.startsWith(v.month));
   if(!a)return (!who||who===x.owner)&&(!v.state||x.status===v.state);
   return (!v.scope||(v.scope==="askYuki"?x.requester==="Yuki":v.scope==="ask"?x.requester===user():x.owner===(v.scope==="own"?user():v.scope)));
  });
  const choices=a?{...(v.state==="empty"?{empty:"宿題なし（表示例）"}:{}),pending:"未完了 "+rows.filter(x=>!x.done).length,...Object.fromEntries(groups.map(g=>[g,g+" "+rows.filter(x=>group(x)===g).length]))}:opt(states);
  const filters=[search("query",m?"会議名・議題・ID":a?"ID・宿題・担当者":"ID・タイトル・概要"),
    m?filterBox("month","開催月",{"":"すべて",...opt([...new Set(meetings().map(x=>x.date.slice(0,7)))].sort().reverse())},v.month):"",
    a?scope:filterBox("owner",m?"参加者":"担当者",{"":"すべて",...(m?opt(meetings().flatMap(item=>item.who)):people)},v.owner),
    m?"":filterBox("state","状態",{"":"すべて",...choices},v.state),
    filterBox("order","並べ替え",{"":m?"開催日順":a?"期限順":"更新順",reverse:m?"古い順":a?"新着順":"作成順"},v.order)].join("");
  const list=rows.filter(x=>!a||!v.state||(v.state==="empty"?false:v.state==="pending"?!x.done:v.state===group(x))).sort((x,y)=>{
   if(m)return (v.order?-1:1)*y.date.localeCompare(x.date);
   if(a)return groups.indexOf(group(x))-groups.indexOf(group(y))||(v.order?y.when.localeCompare(x.when):(x.due||"z").localeCompare(y.due||"z"));
   return v.order?x.id.localeCompare(y.id):y.when.localeCompare(x.when);
  });
  if(!v.selected&&!draftGuard.editing())v.selected=list[0]?.id;
  const current=list.find(x=>x.id===v.selected);
  const retained=current?null:draftGuard.editing()?(a?entry(v.selected):m?meeting(v.selected):find(v.selected)):a&&v.keep===v.selected?entry(v.selected):null;
  const selected=current||retained;
  let last;
  const html=list.map(x=>{
   const g=m?x.date.slice(0,10):a?group(x):v.order?"作成順":"最近更新したトピック";
   const heading=g===last?"":'<div class="jr-group">'+h(g)+(a?"　"+rows.filter(item=>group(item)===g).length:"")+"</div>";last=g;
   const state=m?x.legacy?"旧記録":"記録済み":a?progress(x):x.status;
   const detail=m?business.display(x.id)+"　"+h(x.date.slice(11)+"　"+x.who.join("、")):a?owned(x)+"　"+business.display(label(x.id))+(x.source?"　"+business.display(label(x.source)):""):business.display(x.id)+"　"+h(x.owner)+"　会議 "+new Set(x.entries.filter(e=>e.source).map(e=>e.source.split("/")[0])).size+" 件　宿題 "+x.entries.filter(e=>e.kind===3).length+" 件";
   const date=m?"新規宿題 "+linked(x).filter(e=>e.kind===3).length+" 件":a?"期限 "+h(x.due||"未定"):x.when;
   return heading+btn("select:"+x.id,'<span><span class="jr-flex"><b>'+h(caption(x))+'</b>'+gap+badge(state)+'</span><span class="jr-flex jr-meta"><span>'+detail+"</span>"+gap+date+"</span></span>","rx-row jr-row "+(x===selected?"on":""));
  }).join("");
  const filtered=["query","state","owner","month","scope"].some(k=>v[k]);
  const total=(m?meetings():a?actions():visibleTopics()).length;
  return {conditions:listFilters(filters,list.length,total,filtered?btn("resetList","解除","link"):""),left:body("jrList",html||emptyList(total?"条件に一致する記録はありません":"登録された記録はありません")),selected,retained};
 }
 function detail(x,sub,links,content,tools=""){
  return '<div class="jr-heading">'+row('<span class="jr-meta">'+business.display(label(x.id),true)+'</span>'+badge(x.status||(x.title?x.legacy?"旧記録":"記録済み":progress(x))),tools)+
   '<h2>'+h(caption(x))+'</h2><span class="jr-meta">'+h(sub)+'</span></div>'+
   '<div class="jr-nav">'+Object.entries(links).map(([k,t])=>btn("jump:"+k,t)).join("")+'</div>'+body("jrBody",content,"jr-content");
 }
 const ack=r=>unknown()?"確認状況不明":r.ack?"✓ "+r.ack+" 確認":"依頼者の確認待ち";
 const timeline=(x,content)=>'<article class="jr-event k'+x.kind+'" data-anchor="'+x.id+'">'+
  row("<b>"+(x.kind===4?reportName(x):typeNames[x.kind])+"</b>　"+h(x.by),'<time>'+x.when+'</time>')+para(x.text)+content+"</article>";
 function topicView(t,v){
  const jobs=t.entries.filter(e=>e.kind===3),decisions=t.entries.filter(e=>e.kind===5);
  const last=meetings().filter(m=>linked(m).some(e=>e.topic===t.id)).sort((a,b)=>b.date.localeCompare(a.date))[0];
  const list=t.entries.filter(x=>!v.type||types[x.kind]===v.type);
  if(!v.old)list.reverse();
  const refs={chg:"CHG-000083",work:business.id("T-184"),goal:business.id("OBJ-021")};
  const link=x=>x.link?btn(x.link,refs[x.link]+" ↗"):"";
  const feed=list.map(x=>timeline(x,(x.kind===5?para(x.judge+"　·　"+x.scope+"　·　"+x.reason):"")+source(x)+link(x)+
   (x.kind===3?go(x.id,(x.requester+" → "+(x.owner||"未定"))+"　"+progress(x)):x.kind===4?go(x.target,entry(x.target).text+" · "+ack(x),x.id):""))).join("");
  return detail(t,"維持責任者　"+t.owner+"　 ·　 更新 "+t.when+"　 ·　 改訂 "+t.rev,
   {now:"概要",events:"経緯",jobs:"宿題",decisions:"決定事項",refs:"関連情報"},
   section("now","現在の状況",para(t.summary)+(last?'<div class="jr-band">'+go(last.id,last.title)+(jobs.length>1?btn("jump:jobs","宿題 "+jobs.length+" 件 ↓"):jobs.length?go(jobs[0].id,"宿題 1 件 · "+status(jobs[0])):"")+"</div>":""))+
   section("events","経緯　"+list.length+" 件",feed||emptyList("該当する記録はありません"),filterBox("type","記録種別",{"":"全種別",...typeLabels},v.type)+filterBox("old","記録順",{"":"新しい順",yes:"古い順"},v.old))+
   section("jobs","宿題",jobs.map(x=>row(go(x.id,x.text),badge(progress(x)))).join("")||emptyList("宿題はありません"))+
   section("decisions","決定事項",decisions.map(x=>row(go(t.id,x.text,x.id),source(x))).join("")||emptyList("決定事項はありません"))+
   section("refs","関連情報",t.entries.map(link).join("")||emptyList("関連文書はありません")),
   canWrite()?(t.id===sample.topic.id&&t.status==="判断待ち"&&user()===t.owner?btn("decide","判断を記録","primary",blocked()):"")+creationButton("record",blocked())+btn("edit","編集","",blocked()):"");
 }
 function actionView(a,retained){
  const rs=reports(a),t=find(a.topic);
  const add=canWrite()&&!a.done&&a.owner===user()?creationButton("report",blocked()):"";
  const done=canWrite()&&!a.done&&a.requester===user()?btn("finish","宿題を完了","",blocked()):"";
  const earlier=rs.slice(1).filter(r=>!r.ack).length;
  return detail(a,(retained?"更新により一覧条件の対象外　 ·　 ":actionItemsLabel+"　 ·　 ")+a.when+"　 ·　 進捗報告 "+rs.length+" 件",
   {promise:"約束",reports:"報告履歴",meetings:"関連会議"},
   section("promise","引き受けた約束",line("依頼者 → 担当",owned(a))+line("期限",h(a.due||"未定"))+line("完了条件",h(a.condition||"未定"))+
    line("発生元",source(a)||h(a.origin||"会議外"))+line("関連するトピック",go(t.id,t.title,a.id))+(a.done?line("完了",h(a.done)):""),done)+
   section("reports","進捗報告",(!unknown()&&earlier?para("過去の未確認報告 "+earlier+" 件","rx-call"):"")+
    (rs.map(r=>timeline(r,'<div class="jr-band '+(r.ack?"":"pending")+'">'+ack(r)+
    (!unknown()&&!r.ack&&canWrite()&&a.requester===user()?btn("confirm:"+r.id,reportName(r)+" を確認","primary",blocked()):"")+"</div>"+source(r))).join("")||emptyList("報告はありません")),add)+
   section("meetings","関連会議",related(a).map(m=>go(m.id,m.title)).join("")||emptyList("関連会議はありません")),go(t.id,"トピックを開く",a.id));
 }
 function meetingView(m){
  const all=linked(m);
  const carry=m.carry.map(c=>{
   const a=entry(c.id),r=a&&reports(a)[0],from=meeting(c.from);
   if(!a||!from)return para("引き継ぎ先を参照できません");
   return '<div class="jr-band">'+go(a.id,label(a.id)+"　"+a.text)+badge(progress(a))+source(a)+'</div>'+line("前回の宿題",h(c.then))+
    (r?line("最新報告",go(a.id,reportName(r),r.id)+h(r.text)+"<br>"+h(ack(r))):"")+
    (m.carry.length>1?go(from.id,from.title):"");
  }).join("");
  const minutes=m.notes.map((n,i)=>{
   const entries=all.filter(e=>e.source===n.id);
   const links=[...new Set(entries.map(e=>e.topic))].map(id=>go(id,id,entries.find(e=>e.topic===id).id)).join("");
   return '<article data-anchor="'+n.id+'">'+row("<b>"+business.display(label(n.id),true)+"　"+h(n.name)+"</b>",links)+para(n.text)+
    entries.map(e=>e.kind===3?go(e.id,"宿題 · "+progress(e)):go(e.topic,typeNames[e.kind],e.id)).join("")+"</article>";
  }).join("");
  const refs=[...new Set(all.map(e=>e.topic))].map(id=>go(id,find(id).title)).join("");
  return detail(m,m.date.replace("T","　")+"　 ·　 参加者　"+m.who.join("、")+"　 ·　 改訂 "+m.rev,
   {now:"要約",...(carry?{previous:"引き継ぎ"}:{}),notes:"議事録",...(refs?{refs:"関連情報"}:{})},
   section("now","会議の要約",para(m.summary)+(m.legacy?para("旧記録 · recorded ／ OUT-001 pending · 議題 1 配布（参照のみ）"):""))+
   section("previous","前回からの引き継ぎ",carry,m.carry.length===1&&meeting(m.carry[0].from)?go(m.carry[0].from,meeting(m.carry[0].from).title):"")+
   section("notes","議事録",minutes,btn("full","全文を開く ↗"))+
   section("refs","関連情報",refs),canWrite()&&!m.legacy?btn("edit","議事録を編集","",blocked()):"");
 }
 function display(v){
  const m=s.page==="meet",a=s.page==="actions";
  const tabs=m?"":btn("topics","一覧",a?"":"on")+btn("actions",actionItemsLabel,a?"on":"");
  const create=canWrite()?creationButton(m?"meeting":a?"homework":"topic",blocked()):"";
  let panes,conditions="";
  if(outsideTrial()||unavailable()){
   const msg=outsideTrial()?"この作業領域は試作対象外です":"参照不能 · "+(is("lost")?"対象消失":problem());
   panes=[body("none",para(msg,"rx-pad")),body("blocked",para("別の記録には移動しません。","rx-pad"))];
  }else{
   const {left,selected:x,retained,conditions:strip}=listing(v);
   conditions=strip;
   panes=[left,!x?body("none",emptyList("一覧から対象を選んでください")):m?meetingView(x):a?actionView(x,retained):topicView(x,v)];
  }
  return {panes,conditions,tabs,title:m?names.meet:names.topics,create:outsideTrial()?"":create};
 }
 const text=k=>val(k).trim();
 const memo=(label,k,content="")=>'<label>'+label+'<textarea rows="3" data-field="'+k+'">'+h(content)+'</textarea></label>';
 const choose=(xs)=>Object.fromEntries(xs.map(x=>[x.id,label(x.id)+"　"+caption(x)]));
 // 新規の独立した対象だけDialog。既存対象は表示中の詳細と保存規則を共有する。
 function editHere(title,html,submit,fn){
  const v=view(),who=user(),scope=context(),id=v.selected,page=s.page;
  const long=title==="議事録を編集",whole=long||title==="トピックを編集";
  const target=()=>page==="meet"?meeting(id):page==="topics"?find(id):entry(id);
  const subject=target(),parent=subject?.topic?find(subject.topic):subject,revision=parent?.rev;
  const placeBefore=title==="報告を追加"?"reports":page==="actions"?"promise":"events";
  const actions='<button data-cancel>キャンセル</button><button class="primary" data-apply>'+submit+'</button>';
  const pane=()=>app.querySelector(".rx-grid>.rx-pane:last-child");
  const targetName=id?label(id):"";
  const fieldsHTML='<div class="rx-form">'+html+'</div>';
  const valid=()=>who===user()&&scope===context()&&page===s.page&&view().selected===id&&!unavailable()&&!outsideTrial();
  let reading;
  const node=draftGuard.start({
   restore(node){
    if(whole&&node.isConnected&&valid()&&reading)pane().replaceChildren(...reading);
   },
   title:long?"議事録":title,detail:targetName+"　"+title+"の未保存の入力全体を破棄します。保存済みの記録は残ります。",
   html:whole?'<div class="jr-heading">'+row(business.display(targetName,true)+'<strong>'+(long?"議事録":"トピック")+'編集中</strong>','<span class="jr-controls">'+actions+B("wide",paneIcon("maximize","詳細を最大化"),"rx-pc")+'</span>')+'</div><div role="alert"></div><div class="rx-scroll" data-posx="editor">'+fieldsHTML+'</div>':
    '<strong>'+title+'</strong>'+fieldsHTML+'<div role="alert"></div>'+row("",actions),
   place(node){
    if(!valid()||!pane())return false;
    node.querySelector("[data-apply]").disabled=!canWrite()||!!blocked()||parent?.rev!==revision;
    if(whole){
     reading=Array.from(pane().childNodes);
     pane().replaceChildren(node);
     node.querySelector("[data-r=wide]").innerHTML=paneSize(v.wide?"right":"both");
    }else{
     const before=pane().querySelector('[data-anchor="'+placeBefore+'"]');
     if(!before&&page==="actions"&&!id)pane().querySelector('[data-posx=none]')?.remove();
     if(before)before.before(node);else pane().prepend(node);
    }
    return true;
   },
   save(node){
    if(!valid()||!canWrite()||subject!==target()||parent?.rev!==revision)return "対象または権限が変わりました。入力を保持しています。";
    return saveEntry(fn,node);
   },cancel:()=>redraw("")
  });
  node.dataset.subject=id||"";
  node.classList.add(whole?"jr-editor":"jr-inline");
  if(long)node.classList.add("jr-minutes");
  v.phone=1;v.hideDetail=false;redraw("");
  if(!whole){
   const box=node.closest(".rx-scroll");
   if(box)box.scrollTop+=node.getBoundingClientRect().top-box.getBoundingClientRect().top-Math.max(0,Math.min(190,box.clientHeight-node.offsetHeight-8));
  }
 }
 function modifyMeeting(m){
  const previous=m?.carry||[];
  const offers=actions().filter(a=>a.source&&meeting(a.source)?.id!==m?.id);
  const carry=offers.map(a=>'<label><input type="checkbox" data-carry="'+a.id+'" '+(previous.some(c=>c.id===a.id)?"checked":"")+'>'+label(a.source)+"　"+h(a.text)+'</label>').join("");
  const notes=m?.notes||[{name:"",text:""}];
  const form=(n,i)=>input(n.id?label(n.id):"新しい議題 "+(i+1),"name"+i,n.name)+memo("議事録","text"+i,n.text);
  (m?editHere:ask)(m?"議事録を編集":"会議を登録",'<div class="jr-info">'+(m?'<details><summary>改訂履歴を参照</summary>'+[m,...m.history.slice().reverse()].map(x=>"<h3>改訂 "+x.rev+" · "+h(x.title)+"</h3>"+para(x.summary)+x.notes.map(n=>para(n.name)+para(n.text)).join("")).join("")+"</details>":"")+input("会議名","title",m?.title)+
   '<label>開催日時<input type="datetime-local" data-field="time" value="'+h(m?.date||day(23)+"T13:00")+'"></label>'+
   input("参加者（読点区切り）","who",m?.who.join("、")||user())+memo("要約","summary",m?.summary)+(carry?"<details><summary>前回から引き継ぐ宿題を指定</summary>"+carry+"</details>":"")+
   '</div><div class="jr-notes">'+notes.map(form).join("")+form({},notes.length)+'</div>',"保存",()=>{
    const date=val("time"),title=text("title"),who=text("who").split(/[,、]/).map(x=>x.trim()).filter(Boolean);
    const items=notes.map((_,i)=>[text("name"+i),text("text"+i)]);
    if(text("name"+notes.length)||text("text"+notes.length))items.push([text("name"+notes.length),text("text"+notes.length)]);
    if(!title||!date||!who.length||items.flat().some(x=>!x))return "会議名・開催日時・参加者と各議題の件名・本文を入力してください。";
    const ids=[...app.querySelectorAll("[data-carry]:checked")].map(x=>x.dataset.carry);
    if(ids.some(id=>meeting(entry(id).source).date>=date))return "開催より前の会議から選択してください。";
    let lastAgenda=m?.lastAgenda??Math.max(0,...notes.map(n=>Number(n.id?.split("/G")[1]||0)));
    items.forEach((item,i)=>item.push(notes[i]?.id?Number(notes[i].id.split("/G")[1]):++lastAgenda));
    const fresh=meet(m?Number(m.id.slice(4)):db().serial++,date,title,who,text("summary")||items[0][0],items);
    fresh.lastAgenda=lastAgenda;
    fresh.carry=ids.map(id=>previous.find(c=>c.id===id)||{id,from:meeting(entry(id).source).id,then:entry(id).condition||entry(id).text});
    if(m){
     const {history,...old}=m;
     fresh.history=[...history,old];fresh.rev=m.rev+1;Object.assign(m,fresh);
    }else meetings().push(fresh);
    select(fresh.id,true);
   });
 }
 function modifyTopic(t){
  const request=t?.id===sample.topic.id;
  (t?editHere:ask)(t?"トピックを編集":"トピックを作成",input("タイトル","title",t?.title)+memo("現在の状況","summary",t?.summary)+
   (request?para("維持責任者："+t.owner+"　"+t.status+"（判断記録に連動）"):pick("維持責任者","owner",people,t?.owner||user())+pick("トピックの状態","state",opt(states),t?.status)),"保存",()=>{
   if(!text("title"))return "タイトルを入力してください。";
   const fresh=topic(db().serial,text("title"),request?t.owner:val("owner"),request?t.status:val("state"),now(),text("summary"));
   if(t){
    const {entries,history,...old}=t;
    Object.assign(t,{...fresh,id:t.id,entries,rev:t.rev+1,history:[...history||[],old]});
   }else{db().serial++;topics().push(fresh)}
   select((t||fresh).id,true);
  });
 }
 function compose(t,fixed,a){
  const sources=Object.fromEntries(meetings().filter(m=>!m.legacy).flatMap(m=>m.notes.map(n=>[n.id,label(n.id)+" "+n.name])));
  const writable=t.entries.filter(x=>x.kind===3&&x.owner===user()&&!x.done);
  const form=(n,html)=>'<div data-kind="'+n+'">'+html+'</div>';
  editHere(a?"報告を追加":fixed===5?"判断を記録":fixed?"宿題を追加":"記録を追加",
   (fixed===3?pick("所属するトピック","topic",choose(visibleTopics()),t.id):para(t.id+"　"+t.title))+
   (fixed?"":pick("種別","kind",Object.fromEntries(typeNames.map((v,i)=>[i,v])),"1"))+
   memo(a?"報告内容":"内容","body")+
   form(3,pick("依頼者","requester",people,user())+pick("担当者","assignee",{"":"未定",...people})+
    '<label>期限（任意）<input type="date" data-field="due"></label>'+input("完了条件","condition"))+
   form(4,a?para(a.text):pick("自分が担当する未完了の宿題","job",{"":"選択してください",...choose(writable)}))+
   form(5,(fixed===5?para("判断者："+user()):pick("判断者","judge",people,user()))+input("理由","reason")+input("適用範囲","scope")+
    pick("関連先（計画・実行は変更しません）","link",{"":"なし",chg:"既存 CHG-000083",goal:business.id("OBJ-021"),work:business.id("T-184")}))+
   pick("出所","source",{"":"会議外",...sources}),"追加",()=>{
    const kind=fixed||+val("kind"),meta={source:val("source")};
    const parent=fixed===3?find(val("topic")):t;
    if(!text("body")||!parent||fixed===3&&!visibleTopics().includes(parent))return "内容と所属を確認してください。";
    if(kind===3)Object.assign(meta,{requester:val("requester"),owner:val("assignee"),due:val("due"),condition:text("condition")});
    if(kind===4){
     const job=a||writable.find(x=>x.id===val("job"));
     if(!job||job.owner!==user()||job.done)return "自分が担当する未完了の宿題を選択してください。";
     Object.assign(meta,{target:job.id,no:1+Math.max(0,...reports(job).map(x=>x.no))});
    }
    if(kind===5){
     if(!text("reason")||!text("scope"))return "判断理由と適用範囲を入力してください。";
     Object.assign(meta,{judge:fixed===5?user():val("judge"),scope:text("scope"),reason:text("reason"),link:val("link")});
    }
    if(fixed===5){
     if(parent.id!==sample.topic.id||parent.owner!==user()||parent.status!=="判断待ち")return "判断対象と担当者を確認してください。";
     meta.answers=parent.id;
    }
    const x=append(parent,kind,text("body"),user(),now(),meta);
    if(meta.answers){
     parent.status="決定あり";parent.summary=x.text;
    }
    select(a?a.id:fixed===3?x.id:t.id,true);
    revealId=fixed===3?"promise":x.id;
   });
  const field=app.querySelector('[data-field=kind]');
  const sync=()=>app.querySelectorAll("[data-kind]").forEach(el=>el.hidden=+el.dataset.kind!==(fixed||+field.value));
  if(field)field.onchange=sync;
  sync();
 }
 function select(id,clear=false){
  const v=view();
  if(clear)Object.assign(v,{query:"",scope:"",state:"",month:"",owner:"",type:"",old:""});
  if(v.selected!==id||clear){
   const detail=app.querySelector('[data-posx=jrBody]');
   if(detail)detail.scrollTop=0;
   v.pos.jrBody=[0,0];
  }
  v.selected=id;v.phone=1;delete v.keep;
 }
 function jump(anchor){
  const b=app.querySelector('[data-posx=jrBody]');
  const node=[...app.querySelectorAll("[data-anchor]")].find(x=>x.dataset.anchor===anchor);
  if(!b||!node)return;
  b.scrollTop+=node.getBoundingClientRect().top-b.getBoundingClientRect().top-4;
  node.tabIndex=-1;node.focus({preventScroll:true});
 }
 function open(id,anchor=""){
  if(unavailable()||outsideTrial())return modal("参照不能","対象・権限・取得状態を確認してください。");
  const x=entry(id)||find(id)||meeting(id);
  if(!x||x.id!==id)return modal("参照不能","対象がありません。");
  const dest=x.kind===3?"actions":id.startsWith("MTG-")?"meet":"topics";
  remember();
  if(dest===s.page)deskHistory.push(snapshot());
  const v=at(dest);
  Object.assign(v,{selected:id,query:"",type:"",owner:"",state:"",scope:"",month:"",phone:1,pos:{},wide:false,hideDetail:false});
  if(dest===s.page)render();else move(dest);
  app.querySelector(".jr-row.on")?.scrollIntoView({block:"nearest"});
  if(anchor)jump(anchor);
 }
 function filter(k,value){
  view()[k]=value;
  delete view().keep;
  redraw("");
  app.querySelector('[data-val="jr-'+k+'"]')?.focus({preventScroll:true});
 }
 function dispatch(command){
  const [k,id,anchor]=command.split(":");
  if(k==="topics"||k==="actions"){
   if(k===s.page)return;
   remember();s.page=k;return render();
  }
  if(outsideTrial()||unavailable())return;
  if(k==="go")return open(id,anchor);
  if(k==="jump")return jump(id);
  if(k==="resetList"){Object.assign(view(),{query:"",scope:"",month:"",state:"",owner:""});return redraw("")}
  if(k==="select"){select(id);return redraw("")}
  if(k==="chg")return showFile("99_Roadmap/Changes/CHG-000083/change.md");
  if(k==="work"||k==="goal"){move("work",{dailyTarget:{id:k==="work"?"T-184":"OBJ-021"}});delete s.dailyTarget;return}
  const selected=view().selected,m=meeting(selected),t=find(selected),a=entry(selected);
  if(k==="full")return modal(h(m.title),[m,...m.history.slice().reverse()].map(x=>"<h3>改訂 "+x.rev+" · "+h(x.title)+"</h3>"+para(x.summary)+x.notes.map(n=>"<b>"+h(n.name)+"</b>"+para(n.text)).join("")).join(""));
  if(!canWrite()||blocked())return;
  if(k==="new")return s.page==="meet"?modifyMeeting():s.page==="actions"?compose(find(a?.topic)||topics()[0],3):modifyTopic();
  if(k==="edit")return t?modifyTopic(t):modifyMeeting(m);
  if(k==="add")return compose(t);
  if(k==="decide"&&t?.id===sample.topic.id&&t.owner===user()&&t.status==="判断待ち")return compose(t,5);
  if(k==="report")return compose(find(a.topic),4,a);
  if(a?.requester!==user())return;
  const r=reports(a).find(r=>r.id===id);
  function touch(){view().keep=a.id;const parent=find(a.topic);parent.rev++;return parent.when=now()}
  if(k==="confirm"&&r&&!r.ack&&!unknown())return applyNow(()=>{r.ack=user()+"　"+touch()});
  if(k==="finish"&&!a.done)return applyNow(()=>{a.done=user()+"　"+touch()});
 }
 let revealId;
 return {active,unavailable,reveal(){if(revealId)jump(revealId);revealId=null},
  reference(id){const x=entry(id);return x?label(id)+(x.source?" ← "+label(x.source):""):""},
  inbox(empty){
   if(unavailable())return;
   Object.assign(at("actions"),{scope:"own",state:empty?"empty":"pending",selected:null,keep:null,query:"",order:"",phone:0,pos:{},wide:false,hideDetail:false});
   move("actions");
  },decided:id=>find(id)?.entries.some(e=>e.kind===5&&e.answers===id&&e.by===e.judge),render:display,dispatch,filter,actor,people,setActor(value){db().user=value;delete view().keep},open,reset:()=>{data=null},load:x=>{data=x},snapshot:()=>data,
  save:()=>{if(active()){remember();return structuredClone(view())}},resume:v=>{if(v)restore(v)},
  latest:id=>reports(entry(id))[0]?.id||"",
  assigned:count=>{
   db().limit=count;
   return unavailable()?[]:actions().filter(a=>a.owner===user()&&!a.done);
  },
  requested:()=>unavailable()?[]:actions().filter(a=>a.requester==="Yuki"&&!a.done).map(a=>[business.due(a.due)+" · "+progress(a).replace(" · 期限超過",""),a.topic,h(a.text),h(a.owner||"未定"),a.id])};
}
