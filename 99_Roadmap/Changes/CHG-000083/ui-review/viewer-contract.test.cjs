const fs=require('fs'),p=require('path'),{pathToFileURL}=require('url'),{spawn}=require('child_process'),assert=require("assert");
// リポジトリ直下から実行する。ブラウザの一時プロファイル以外は書き込まない。
assert.equal(p.resolve(__dirname),p.resolve("99_Roadmap/Changes/CHG-000083/ui-review"));
const edge="C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
assert(fs.existsSync(edge),"検査にはローカルの Edge が必要です");
const scratch=p.resolve(".crdd-tmp/tests");
fs.mkdirSync(scratch,{recursive:true});
const profile=fs.mkdtempSync(p.join(scratch,"viewer-"));
const chrome=spawn(edge,['--headless=new','--window-size=1440,900','--disable-background-networking','--disable-extensions','--disable-component-update','--no-first-run','--disable-sync','--disable-gpu','--remote-debugging-pipe','--user-data-dir='+profile,'about:blank'],{stdio:['ignore','ignore','ignore','pipe','pipe'],windowsHide:true});
let id=0,sessionId,buf='',pending=new Map,errors=[];
chrome.stdio[4].setEncoding('utf8').on('data',chunk=>{let parts=(buf+chunk).split('\0');buf=parts.pop();for(const line of parts){if(!line)continue;const m=JSON.parse(line);if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description);if(pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id)}}});
function send(method,params={}){return new Promise((ok,fail)=>{pending.set(++id,m=>m.error?fail(Error(JSON.stringify(m.error))):ok(m.result));chrome.stdio[3].write(JSON.stringify({id,sessionId,method,params})+'\0')})}
async function run(fn,...args){let r=await send('Runtime.evaluate',{expression:'('+fn+')(...'+JSON.stringify(args)+')',returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception.description);return r.result.value}
const paint=()=>run(async()=>{await document.fonts.ready; await new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)))});
async function main(){
  console.log((await send('Browser.getVersion')).userAgent);
  let {targetId}=await send('Target.createTarget',{url:'about:blank'});
  sessionId=(await send('Target.attachToTarget',{targetId,flatten:true})).sessionId;
  await send('Runtime.enable');await send('Network.enable');
  await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
  const viewer="04_UI/02_Visual_Design.html",template="99_Roadmap/Changes/CHG-000083/ui-review/template/04_UI/02_Visual_Design.html";
  async function open(file=viewer){
  const [path,query=""]=file.split("?"),url=pathToFileURL(p.resolve(path)).href+(query?"?"+query:"");
  await send("Page.navigate",{url});for(let i=0;i<160;i++){if(await run(u=>location.href===u&&document.readyState==="complete",url))break;await new Promise(r=>setTimeout(r,25))}await paint();await paint()}
  async function sel(name,v){await run((k,v)=>{const el=document.querySelector(".trialPanel [name="+k+"]");if(!el)throw Error(k+" not found");el.value=v;if(el.value!==v)throw Error("unknown "+v);el.dispatchEvent(new Event('change',{bubbles:true}))},name,v);await paint()}
  const press=async (name,i=0)=>{await run((n,i)=>{let b=[...document.querySelectorAll(".trialPanel button")].filter(x=>x.textContent===n)[i];if(!b)throw Error(n);b.click()},name,i);await paint()};
  async function fixture(kind){
    const {identifier}=await send("Page.addScriptToEvaluateOnNewDocument",{source:"("+inject+")("+JSON.stringify(kind)+")"});
    try{await open(viewer+"?fixture="+kind)}finally{await send("Page.removeScriptToEvaluateOnNewDocument",{identifier})}
  }
  // 検査用の登録差分はメモリ上でだけ適用する。製品の登録・試作を編集しない。
  function inject(kind){
    if(self!==top)return;
    document.addEventListener("readystatechange",()=>{
      if(document.readyState!=="interactive")return;
      const node=document.querySelector(".trialSources"), units=JSON.parse(node.textContent);
      const u=units[0], d=u.plans.at(-1);
      if(kind==="unknown")u.toolbar="製品固有の操作";
      if(kind==="duplicate")units.push(u);
      if(kind==="override")document.querySelector(".trialPanel").dataset.theme="lagoon";
      if(kind==="version")d.versions=[{}];
      if(kind==="empty")units.length=0;
      if(kind==="broken")d.entry="missing.html";
      if(kind==="add"||kind==="revision"){
        d.intent="更新した案";
        if(kind==="add"){
          u.plans.push({...u.plans[0],id:"E",name:"E"});
          u.screens.extra="追加画面";u.datasets.extra="追加標本";
          let palette;
          Object.defineProperty(window,"designThemes",{get:()=>palette,set:x=>{palette={...x,extra:"追加テーマ"}}});
        }
      }
      node.textContent=JSON.stringify(units);
    });
  }
  const signature=()=>run(()=>[...document.querySelectorAll(".trialTools label:has(select),.trialTools [role=tablist],.trialTools .position>button")].map(n=>n.ariaLabel||n.firstChild.textContent));
  const count=()=>run(()=>document.querySelectorAll(".trialGrid .viewer").length);
  const note=()=>run(()=>document.querySelector(".trialNote").textContent);

  for(const file of [template,viewer]){
    const html=fs.readFileSync(file,"utf8");
    const units=JSON.parse(html.match(/<script class="trialSources" type="application\/json">([\s\S]*?)<\/script>/)[1]);
    for(const unit of units)for(const fileRef of Object.values(unit.references||{})){
      const [name,anchor]=fileRef.split("#");
      const doc=fs.readFileSync(p.join(p.dirname(file),"Design_System",name),"utf8");
      if(anchor)assert(doc.includes('id="'+anchor+'"'),fileRef);
    }
    for(const plan of units.flatMap(u=>u.plans)){
      for(const k of ["intent","flow","returnPath","tradeoff","design","layout","hierarchy","adaptation"])assert(plan[k],plan.id+" "+k);
      const target=p.join(p.dirname(file),plan.entry);
      const source=fs.readFileSync(target,"utf8");
      assert.match(source,/data-version="[^"]+"/);
      if(plan.revision)assert(source.includes('data-version="'+plan.revision+'"'));
      assert(!("previous" in plan));
      if(file===viewer){
        assert(source.includes('data-plan="'+plan.id+'"'));
        const version=source.match(/data-version="([^"]+)"/)[1];
        assert(plan.history[0][0].startsWith(version+" · "),plan.id+" 最新の変更履歴");
      }
    }
  }
  for(const path of ["Scripts/docs.js","Styles/docs.css"]){
    const source=file=>fs.readFileSync(p.join(p.dirname(file),"Assets/Viewer",path),"utf8");
    assert.equal(source(template),source(viewer),path);
  }
  const labels=["対象","表示モード","案","テーマ","画面","検証データセット","並べ方","表示幅","倍率","初期化"];
  const fixed=async n=>{
    assert.deepStrictEqual(await signature(),labels);
    assert.equal(await count(),n);
    assert.deepStrictEqual(await run(()=>Array.from(document.querySelectorAll(".modeTabs button"),e=>e.innerText)),["案比較","テーマ比較","単体表示"]);
  };
  await send("Page.enable");
  // 入口やレイアウトが異なっても、同じ標本なら観測・所属・状態・変更は一致する。
  const [wb]=JSON.parse(fs.readFileSync(viewer,"utf8").match(/<script class="trialSources" type="application\/json">([\s\S]*?)<\/script>/)[1]);
  const baselines=new Map();
  let checked=0;
  assert.deepStrictEqual(Object.keys(wb.datasets),["standard","busy","load","running","waiting","admin-only","no-repos"]);
  for(const data of Object.keys(wb.datasets))for(const proposal of wb.plans)for(const [screen,scene] of Object.entries(proposal.previews)){
    assert.equal(typeof scene,"string");
    const entry=p.join(p.dirname(viewer),proposal.entry);
    await open(entry+"?mode=preview&scene="+scene+"&data="+data);
    const label=[data,proposal.id,screen].join(" ");
    assert(await run(()=>!document.querySelector('[data-act=lab],[data-ac=loginLab],[data-w=test],.trialSetup,.doc')),label);
    if(["admin-only","no-repos"].includes(data)){
      const status=await run(()=>[sampleKey,s.repo,s.space,visibleRuns().length,document.body.innerText,
        !!document.querySelector(".monitor,.dy-main,.ws-items,.dy-item,.panes,[data-choice=space],[data-r='menu:space']")]);
      assert.deepStrictEqual(status.slice(0,4),[data,"","",0],label);
      assert(!status[5]&&!/(?:T-184|TSK-000184|TOPIC-000038|TOP-37|ui-perf)/.test(status[4])&&(screen==="repos"||!status[4].includes("Atlas")),label);
      if(screen==="repos"){
        assert(!status[4].includes("本人確認")&&!(await run(()=>!!document.querySelector("dialog[open]"))),label);
        const list=await run(()=>[document.querySelectorAll('[data-r^="inspect:"]').length,!!document.querySelector('[data-r="switch"]')]);
        assert.deepStrictEqual(list,[data==="admin-only"?3:0,false],label);
      }else assert(status[4].includes(data==="admin-only"?"利用できるリポジトリがありません":"リポジトリが登録されていません"),label);
      checked++;continue;
    }
    const facts=await run(()=>{
      const rows=window.workDesk?.data().rows||sample.rows;
      const {goals,work}=currentPlan(rows);
      return {dataset:sampleKey,rows,measure,series,observedAt,actual,planned,goals:goals.length,work:work.length,
        counts:sample.states.map(k=>work.filter(t=>t.state===k).length),
        decisions:myDecisions,actions:sample.actions,commits,topic:sample.topic,topics:sample.topicCount,plan:sample.planAt,brief:sample.briefing,
        monitor:visibleRuns().map(r=>[r.id,r.state,r.space]),tasks:tasks.map(t=>[t.id,t.state,t.owners.map(i=>objectiveIds[i])])};
    });
    checked++;
    assert.equal(facts.dataset,data,label);
    assert.equal(facts.observedAt,"12/23 11:00",label);
    assert.equal(facts.topic.deadline,"期限超過 12/22 17:00",label);
    assert.equal(facts.actions[0][0],"12/22",label);
    if(!baselines.has(data))baselines.set(data,facts);
    const expected=structuredClone(baselines.get(data));
    if(proposal.id==="D"){
      if(screen==="work"){
        const ids=await run(()=>workDesk.data().rows.map(r=>business.id(r.id)));
        assert.equal(new Set(ids).size,ids.length,label);
        assert(ids.every(id=>/^(MLS|OBJ|TSK)-[0-9]{6}$/.test(id)),label);
        if(data==="standard"){
          assert.deepStrictEqual(await run(()=>workDesk.data().rows.flatMap(r=>
            business.history(r,false).filter(n=>n===2).map(n=>business.attempt(r.id,n))).sort()),
            ["TSK-000184 / ATM-000002","TSK-000192 / ATM-000002"]);
        }
      }
      if(scene==="topics"){
        const list=await run(()=>reviewDesk.journal.snapshot().list.map(t=>[t.id,t.title]));
        assert.equal(new Set(list.map(x=>x[0])).size,list.length,label);
        assert.equal(Object.fromEntries(list)["TOPIC-000037"],"Workbench で設計書をどうレビューするか");
        assert.equal(Object.fromEntries(list)["TOPIC-000038"],"描画の改善を待って公開するか");
      }
    }
    assert.deepStrictEqual(facts,expected,label);
    const text=await run(()=>document.body.innerText.replace(/\s+/g,""));
    assert(text.length>40,label);
    assert(!/undefined|NaN/.test(text),label);
    if(data==="running")assert(!/1\.7秒|試行#02|e71bc28|8fd230c|c18ae70|継続を判断/.test(text),label+" 計測前");
    if(screen==="decision"&&proposal.id==="C"&&data==="running"){
      assert(text.includes("初回計測を待つ")&&!/目標未達|再計測/.test(text),label);
    }
    if(screen==="summary"){
      if(proposal.id==="A")assert(await run(()=>!!(document.querySelector(".summary > .attention")&&document.querySelector(".brief > .metrics"))),label);
      const releaseId="TOPIC-000038";
      for(const value of data==="running"?["未算出","計測ログ",releaseId]:["80%","68%","1.7秒",releaseId])assert(text.includes(value),label+" "+value);
      if(data==="busy"){
        assert(text.includes("追加計測を委任するか"),label);
        if(proposal.id==="C")await run(()=>document.querySelector('[data-act="nav:actions"]').click());
        assert(await run(()=>document.body.innerText.includes("次回確認日を連絡する")),label);
      }
    }
    if(screen==="work"){
      if(data==="waiting")assert(text.includes("実行待ち"),label);
      if(data==="running")assert(text.includes(proposal.id==="D"?"TSK-000185":"T-185")&&text.includes("実行中"),label);
      if(data==="load"){
        await run(()=>{document.querySelector(".monitor").click();document.querySelector('[data-act="run:L-998"]').click()});
        await paint();
        assert(await run(()=>document.body.innerText.includes(plan==="D"?"TSK-100998":"L-998")&&document.body.innerText.includes("読み上げ順")),label);
        await open(entry+"?mode=preview&scene="+scene+"&data="+data);
        assert.equal(await run(()=>(window.workDesk?.data().rows||sample.rows).length),1046,label);
      }
    }
    if(screen==="work"&&["standard","running"].includes(data)){
      const result=await run((proposal)=>{
        const click=selector=>{
          const node=[...document.querySelectorAll(selector)].find(e=>!e.disabled);
          if(!node)throw Error(proposal+" "+selector);
          node.click();
        };
        const task=tasks.findIndex(t=>t.id==="T-192");
        if(proposal==="A"){
          click('[data-act="obj:'+tasks[task].owners[0]+'"]');
          click('[data-act="task:'+task+'"]');
        }else if(proposal==="D")click('[data-w="pick:T-192"]');
        else {
          click('[data-act="'+(proposal==="B"?"pick":"search")+'"]');
          click('[data-act^="pickItem:task'+task+':"]');
        }
        const d=proposal==="D",selector=d?".ws-reading [data-log]":".attempt-history [data-attempt]";
        const history=[...document.querySelectorAll(selector)];
        const summaries=history.map(e=>e.querySelector("summary").textContent.trim()).sort();
        const first=history.find(el=>el.textContent.includes("要再確認"));
        const latest=history.find(el=>el.textContent.includes("完了")&&!el.textContent.includes("要再確認"));
        if(!first||!latest)return {summaries};
        first.open=true;
        const link=first.querySelector(d?'[data-w^="diff:"]':'[data-act*="diff"]');
        const result={summaries,opened:latest.open,commit:commits[attemptCommit(task,0)][0],second:attemptCommit(task,1)??null,linked:!!link};
        link?.click();
        return result;
      },proposal.id);
      assert.equal(result.summaries.length,2,label);
      assert.match(result.summaries[0],/01.*要再確認/,label);
      assert.match(result.summaries[1],/02\s*完了/,label);
      assert(result.opened&&result.linked&&result.commit==="bea9403"&&result.second===null,label);
      await paint();
      assert(await run(()=>document.body.innerText.includes("bea9403")),label);
      if(data==="standard")await open(entry+"?mode=preview&scene="+scene+"&data="+data);
    }
    if(data!=="standard")continue;
    if(screen==="work"){
      if(proposal.id==="A"){
        await run(()=>{
          const pick=key=>document.querySelector('[data-act="'+key+'"]').click();
          const filter=document.querySelector("[data-choice=roadFilter]");
          filter.value="v1.8";filter.dispatchEvent(new Event("change",{bubbles:true}));
          pick("task:1");pick("related:1");
          if(s.roadFilter!=="all"||objectiveIds[s.obj]!=="OBJ-022")throw Error("関連目標");
          pick("back");
          if(s.roadFilter!=="v1.8"||tasks[s.task].id!=="T-185")throw Error("関連からの復帰");
          pick("nav:summary");
        });
        await open(entry+"?mode=preview&scene="+scene);
        await run(()=>{
          const pick=key=>document.querySelector('[data-act="'+key+'"]').click();
          pick("obj:"+objectiveIds.indexOf("OBJ-023"));pick("road:v1.9");
          if(s.release!==2||s.page!=="road")throw Error("v1.9");
          pick("back");pick("obj:"+objectiveIds.indexOf("OBJ-024"));
          if(!document.querySelector(".detail").innerText.includes("Pilot")||document.querySelector('.detail [data-act^="road"]'))throw Error("Pilot");
        });
      }
      if(proposal.id==="C"){
        await run(()=>{
          for(const id of ["OBJ-023","OBJ-024"]){
            const i=objectiveIds.indexOf(id),body=readingBody({id:"obj"+i});
            if(!body.includes(objectiveRoad[i])||body.includes('data-act="open:road"'))throw Error(id);
          }
        });
      }
      await run(()=>{document.querySelector(".monitor").click();document.querySelector('[data-act="run:T-223"]').click()});
      await paint();
      assert(await run(()=>document.body.innerText.includes("権限照合")&&document.body.innerText.includes(plan==="D"?"TSK-000223":"T-223")));
    }
  }
  assert.equal(checked,161);
  const baseline=baselines.get("standard");
  const busy=baselines.get("busy"),large=baselines.get("load"),active=baselines.get("running"),waiting=baselines.get("waiting");
  assert.deepStrictEqual([busy.decisions.length,busy.actions.length],[8,12]);
  assert.deepStrictEqual([baseline.topics,busy.topics,large.topics],[7,36,127]);
  assert.deepStrictEqual([baseline.plan,baseline.brief],["12/22 18:00","12/22 17:50"]);
  assert.equal(large.tasks.length,1034);
  assert.equal(large.work,30);
  assert.equal(large.tasks.at(-1)[0],"L-1000");
  assert.deepStrictEqual(active.counts,[18,5,1,1,5]);
  assert.deepStrictEqual([active.actual,active.planned,active.measure.times.length],[null,null,0]);
  assert.equal(active.decisions.length,2);
  assert.deepStrictEqual(active.commits.map(c=>c[0]),["bea9403"]);
  assert(active.monitor.some(([id,status])=>id==="T-185"&&status==="実行中"));
  assert.equal(waiting.rows.find(r=>r.id==="OBJ-023").state,"待機中");
  assert.deepStrictEqual([baseline.observedAt,baseline.actual,baseline.planned,baseline.goals,baseline.work],["12/23 11:00",68,80,4,30]);
  assert.deepStrictEqual(baseline.counts,[19,4,2,1,4]);
  assert.deepStrictEqual(baseline.tasks.find(t=>t[0]==="T-185"),["T-185","完了",["OBJ-021"]]);
  assert(!baseline.monitor.some(r=>r[0]==="T-185"));
  assert.equal(baseline.tasks.length,34);
  assert.equal(baseline.decisions.length,3);
  assert.equal(baseline.actions.length,3);
  await open(template);
  await fixed(1);
  await sel("data","long");
  const longUrl=await run(()=>document.querySelector(".trialGrid iframe").src);
  assert.equal(new URL(longUrl).searchParams.get("data"),"long");
  await open(require("url").fileURLToPath(longUrl)+new URL(longUrl).search);
  assert(await run(()=>document.body.innerText.includes("長い名称の折り返し")));
  await open(template);
  await press("単体表示");
  assert(await run(()=>!document.querySelector("[name=history]")));
  await open("04_UI/Definitions/UI-000021/Trials/D/index.html?mode=preview&spacing=original");
  assert.equal(await run(()=>document.querySelector("main.product").dataset.density),"standard");
  const workView=()=>run(()=>document.querySelector(".ws-items").dataset.display);
  assert.equal(await workView(),"Explorer");
  for(const scene of ["explorer","large","graph","timeline","board"]){
    await open("04_UI/Definitions/UI-000021/Trials/D/index.html?mode=preview&scene="+scene);
    assert.equal(await workView(),scene==="large"?"Explorer":scene[0].toUpperCase()+scene.slice(1));
  }
  for(const [scene,key] of Object.entries({busy:"busy",large:"load",running:"running",waiting:"waiting"})){
    const url="04_UI/Definitions/UI-000021/Trials/D/index.html?mode=preview&scene="+scene;
    await open(url);
    assert.equal(await run(()=>workDesk.data().dataset),key);
    await open(url+"&data=standard");
    assert.equal(await run(()=>workDesk.data().dataset),"standard");
  }
  await open();
  const waitFor=async(fn,...args)=>{
    for(let i=0;i<80;i++){if(await run(fn,...args))return;await new Promise(r=>setTimeout(r,25))}
    throw Error("応答なし: "+fn+" "+args)
  };
  const ready=n=>waitFor(n=>document.querySelectorAll(".trialGrid .trialSetup").length===n,n);
  const setup=async(i=0)=>{await press("試作設定",i);await waitFor(()=>!!document.querySelector(".trialSettings"))};
  const apply=async(key,value)=>{
    await run((key,value)=>{
      const el=document.querySelector('.trialSettings select[name="'+key+'"]');
      el.value=value;if(el.value!==value)throw Error(key+":"+value);
      document.querySelector(".trialApply").click();
    },key,value);
    await waitFor(()=>!document.querySelector(".trialSettings"));
  };
  const scenario=()=>run(()=>[...document.querySelectorAll(".trialGrid .caption a")].map(a=>new URL(a.href).searchParams.get("test.scenario")));
  await ready(4);
  await setup(3);await apply("scenario","offline");
  assert.deepStrictEqual(await scenario(),[null,null,null,"offline"]);
  await setup(3);await press("接続を復旧");
  assert.deepStrictEqual(await scenario(),[null,null,null,null]);
  await setup(3);await press("更新を模擬");
  assert(await run(()=>Array.from(document.querySelectorAll(".trialGrid .caption a")).every(a=>!a.href.includes("test."))));
  await setup(3);await press("この枠を初期化");await ready(4);
  await press("テーマ比較");await sel("plan","D");await ready(6);
  await setup(1);await apply("scenario","offline");
  assert.deepStrictEqual(await scenario(),[null,"offline",null,null,null,null]);
  await setup(1);await press("接続を復旧");await paint();
  await press("単体表示",6);await ready(1);
  await setup();await apply("scenario","read");
  const independent=await run(()=>document.querySelector(".trialGrid .caption a").href);
  assert.equal(new URL(independent).searchParams.get("test.scenario"),"read");
  await setup();await apply("scenario","standard");
  assert.deepStrictEqual(await scenario(),[null]);
  await setup();await apply("entry","login");
  await setup();await apply("loginAs","developer");
  assert(await run(()=>document.querySelector(".trialGrid .caption a").href.includes("test.loginAs=developer")));
  await setup();await press("キャンセル");
  assert(await run(()=>document.activeElement.matches(".trialSetup")));
  await open();
  await fixed(4);
  assert.deepStrictEqual(await run(()=>Array.from(document.querySelector("[name=screen]").options,o=>o.text)),["Summary","Roadmap","Work","Topic","SourceControl","Files","リポジトリ管理","ワークスペース管理","Action Items","Meetings"]);
  assert.equal(await run(()=>document.querySelector("[name=screen]").value),"summary");
  // 画面や検証データによって同じ案の古い実物へ戻らない。
  const paths=await run(()=>JSON.parse(document.querySelector(".trialSources").textContent)[0].plans.map(plan=>plan.entry.split("/Trials/")[1]));
  assert.deepStrictEqual(paths,["A/index.html","B/index.html","C/index.html","D/index.html"]);
  assert(await run(()=>!document.querySelector(".trialGrid dialog,.trialNotes")&&[...document.querySelectorAll(".trialGrid iframe")].every(e=>e.src.endsWith("theme=default"))));
  await sel("theme","sky");
  await sel("layout","pair");
  await sel("first","D");
  await sel("zoom","1");
  await run(()=>document.querySelector(".trialGrid .stage").scrollTo(112,0));
  await press("単体表示",1);
  await fixed(1);
  assert.deepStrictEqual(await run(()=>Array.from(document.querySelectorAll(".viewer + .trialNotes h3"),n=>n.innerText)),["設計意図","デザインシステム案","変更履歴"]);
  assert(await run(()=>[...document.querySelectorAll(".trialRecord:not([hidden])")].every(n=>n.dataset.log==="D")));
  assert(await run(()=>!document.querySelector("[name=snapshot]")&&document.querySelector(".viewer a").href===document.querySelector(".trialGrid iframe").src));
  await press("案比較");
  assert(await run(()=>![...document.querySelectorAll(".trialGrid iframe")].some(f=>f.src.includes("/History/"))));
  assert(await run(()=>!!document.querySelector(".trialRecord:not([hidden]):not([data-log])")&&!document.querySelector(".trialRecord[data-log]:not([hidden])")));
  assert.equal(await run(()=>document.querySelector(".trialGrid .stage").scrollLeft),112);
  await press("テーマ比較");
  await sel("plan","D");await sel("layout","all");
  await sel("screen","summary");await sel("data","busy");
  await fixed(6);
  await press("単体表示",6);
  assert.equal(await run(()=>new URL(document.querySelector(".trialGrid iframe").src).searchParams.get("data")),"busy");
  assert(await run(()=>document.querySelector(".trialGrid iframe").src.endsWith("theme=lagoon")));
  await sel("data","standard");await sel("screen","work");
  assert(await run(()=>document.querySelector(".trialGrid iframe").src.includes("D/index.html?scene=explorer&")));
  await open(viewer+"?theme=lagoon");
  await press("初期化");
  assert(await run(()=>!location.search&&document.querySelector(".trialGrid iframe").src.endsWith("theme=default")));
  await sel("data","busy");await press("初期化");
  assert.equal(await run(()=>document.querySelector('[name=data]').value),"standard");
  for(const data of Object.keys(wb.datasets)){
    await sel("data",data);
    for(const screen of Object.keys(wb.screens)){
      await sel("screen",screen);
      const entries=await run(()=>Array.from(document.querySelectorAll(".trialGrid .viewer"),box=>{
        const frame=box.querySelector("iframe");
        if(!frame)return box.querySelector(".unavailable")?.textContent;
        const url=new URL(frame.src);
        return [url.pathname.split("/").at(-2),url.searchParams.get("scene"),url.searchParams.get("data"),box.querySelector("a").href===url.href];
      }));
      assert.deepStrictEqual(entries,wb.plans.map(p=>p.previews[screen]?[p.id,p.previews[screen],data,true]:"画面無し"));
    }
  }
  await fixture("revision");await fixed(4);await press("単体表示",4);
  assert(await run(()=>document.querySelector(".trialNotes").innerText.includes("更新した案")));
  await fixture("add");await fixed(5);
  await press("テーマ比較");await fixed(7);
  await fixture("empty");await fixed(0);assert.match(await note(),/未登録/);
  for(const [kind,reason] of Object.entries({unknown:/未定義/,duplicate:/重複/,override:/上書き/,version:/未定義/})){
    await fixture(kind);
    assert.match(await note(),reason);
    assert.equal(await count(),0);
  }
  await fixture("broken");
  await new Promise(ok=>setTimeout(ok,8500));
  assert.deepStrictEqual(await run(()=>Array.from(document.querySelectorAll(".trialGrid .unavailable"),n=>n.innerText.slice(0,4))),["読込失敗"]);
  assert.deepStrictEqual(errors,[]);
  console.log("Viewer: OK");
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(errors.length)process.exitCode=1;await send('Browser.close');});
