const fs=require('fs'),p=require('path'),{pathToFileURL}=require('url'),{spawn}=require('child_process'),assert=require("assert");
// リポジトリ直下から実行する。一時プロファイルと展開用ひな型以外は書き込まない。
assert.equal(p.resolve(__dirname),p.resolve("99_Roadmap/Changes/CHG-000083/ui-review"));
const edge="C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
assert(fs.existsSync(edge),"検査にはローカルの Edge が必要です");
const scratch=p.resolve(".crdd-tmp/tests");
fs.mkdirSync(scratch,{recursive:true});
// 空の配布先で、ひな型の個別値と共有値を独立して検証する。
const sampleRoot=fs.mkdtempSync(p.join(scratch,'template-'));
fs.cpSync(p.join(__dirname,'template/04_UI'),sampleRoot,{recursive:true});
const sampleFile=p.join(sampleRoot,'Design_System/Tokens/semantic.html');
const sampleHtml=fs.readFileSync(sampleFile,'utf8');
assert(sampleHtml.includes('直接値')&&sampleHtml.includes('状態継承'));
const fixture={
 'Primitive.Color.Blue':'#1662a0',
 'Primitive.Color.Green':'#226633',
 'Base.Interactive.Focus':'{Primitive.Color.Blue}',
 'Checkbox.Indicator.Focus':'{Base.Interactive.Focus}',
 'Checkbox.Indicator.Color.Default':'{Primitive.Color.Green}',
 'Checkbox.Indicator.Color.Disabled':'{Checkbox.Indicator.Color.Default}',
 'Checkbox.Indicator.Width':14
};
function resolveExample(key,seen=[]){
 assert(Object.hasOwn(fixture,key)&&!seen.includes(key),key);
 const value=fixture[key];
 return typeof value==='string'&&value.startsWith('{')?resolveExample(value.slice(1,-1),seen.concat(key)):value;
}
const indicator=key=>resolveExample('Checkbox.Indicator.'+key);
const example=`<style>.choice-test input{appearance:none;width:${indicator('Width')}px;height:14px;background-color:${indicator('Color.Default')};outline:none}
.choice-test input:focus{outline:2px solid ${indicator('Focus')}}.choice-test input:disabled{background-color:${indicator('Color.Disabled')}}</style>
<label class="choice-test"><input type="checkbox">独立選択</label><label class="choice-test"><input type="checkbox" disabled>無効</label>`;
fs.writeFileSync(sampleFile,sampleHtml.replace('</main>',example+'</main>'));
const record=p.join(sampleRoot,'02_Visual_Design.html');
const summary='<section id="example-result"><h2>選択記号の比較</h2>基準例と候補（標準・無効）：幅14px、色 #226633 は個別、無効色は通常を継承、焦点 #1662a0 は共通。未承認。</section>';
fs.writeFileSync(record,fs.readFileSync(record,'utf8').replace('<div class="boardArea"',summary+'<div class="boardArea"'));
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
  let visits=0;
  async function open(file=viewer){
  // 同じ文書のフラグメント移動ではなく、新しい読み込みを検証する場合だけURLを分ける。
  if(file===viewer)file=viewer+"?visit="+(++visits);
  const [entry,hash]=file.split("#"),[path,query=""]=entry.split("?"),url=pathToFileURL(p.resolve(path)).href+(query?"?"+query:"")+(hash?"#"+hash:path===viewer||path===template?"#trials":"");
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
  for(const path of ["Scripts/docs.js","Styles/docs.css","reader.js","reader.css"]){
    const source=file=>fs.readFileSync(p.join(p.dirname(file),"Assets/Viewer",path),"utf8");
    assert.equal(source(template),source(viewer),path);
    if(path.startsWith("reader."))for(const file of [template,viewer]){
      assert.equal(source(template),fs.readFileSync(p.join(p.dirname(file),"Design_System/Assets",path),"utf8"),path);
    }
  }
  const labels=["対象","表示モード","案","ブランド","テーマ","画面","検証データセット","並べ方","表示幅","倍率","初期化"];
  const fixed=async n=>{
    assert.deepStrictEqual(await signature(),labels);
    assert.equal(await count(),n);
    assert.deepStrictEqual(await run(()=>Array.from(document.querySelectorAll(".modeTabs button"),e=>e.innerText)),["案比較","テーマ比較","ブランド比較","単体表示"]);
  };
  await send("Page.enable");
  await open(viewer+"#concept");
  assert(await run(()=>document.querySelector(".vd-frame").src.includes("Design_System/design_system.html")));
  assert.deepEqual(await run(()=>window.visualPages.filter(p=>!p.parent).map(p=>p.id)),["guidelines","patterns","components","tokens","icons"]);
  await open(viewer+"#principles");
  assert.deepEqual(await run(()=>[...document.querySelectorAll(".vd-row")].filter(n=>n.style.paddingLeft==="0px").map(n=>n.dataset.node)),["system","trials","screens"]);
  assert(await run(()=>document.querySelector(".vd-frame").src.includes("Guidelines/usage.html")));
  await run(()=>location.hash="components");await paint();
  assert(await run(()=>document.querySelector(".vd-frame").src.includes("Components/index.html")));
  // Guidelines は親＋子8ページ。統合した旧ページは統合先の節へ読み替え、旧URLの直接起動も転送する。
  assert.deepEqual(await run(()=>window.visualPages.filter(p=>p.parent==="guidelines").map(p=>p.id)),["concept","structure","layout","map","responsive","principles","brand","combinations"]);
  for(const [old,next] of [["brands","#brand~brands"],["themes","#brand~themes"]]){
    await run(h=>location.hash=h,old);await paint();
    assert.equal(await run(()=>location.hash),next);
    assert(await run(()=>new URL(document.querySelector(".vd-frame").src).pathname.endsWith("Guidelines/brand.html")));
  }
  const until=async fn=>{for(let i=0;i<120;i++){if(await run(fn))return;await new Promise(r=>setTimeout(r,25))}throw Error("応答なし: "+fn)};
  for(const [from,to] of [["Guidelines/brands.html?theme=sky","Guidelines/brand.html?theme=sky#brands"],["Themes/index.html#lagoon","Guidelines/brand.html#lagoon"]]){
    const [f,rest]=from.split(/(?=[?#])/);
    await send("Page.navigate",{url:pathToFileURL(p.resolve("04_UI/Design_System/"+f)).href+rest});
    const want=pathToFileURL(p.resolve("04_UI/Design_System/"+to.split(/[?#]/)[0])).href+to.match(/[?#].*/)[0];
    await until(new Function("return location.href==="+JSON.stringify(want)+"&&document.readyState==='complete'"));
  }
  await until(()=>!!document.getElementById("lagoon"));
  // 構造ページの実例は生成済みの定義から表示し、描いた部品の計算値と一致する。
  await send("Page.navigate",{url:pathToFileURL(p.resolve("04_UI/Design_System/Guidelines/structure.html")).href});
  await until(()=>document.querySelectorAll('[data-live=background] tr[data-theme]').length===6&&!!document.querySelector('[data-live=height] .gl-chain'));
  assert.deepEqual(await run(()=>[...document.querySelectorAll('[data-live=height] .gl-chain code')].map(c=>c.textContent)),["Semantic/Components/Button/Primary/Container/Height","Semantic/Base/Interactive/Control/Height"]);
  assert(await run(()=>[...document.querySelectorAll('[data-live=background] tr[data-theme] small')].every(s=>s.textContent==="一致")));
  assert.deepEqual(await run(()=>[...document.querySelectorAll('[data-live=background] tr[data-theme]')].map(r=>r.dataset.theme)),["default","cosmos","holographic","snow","sky","lagoon"]);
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
  // 組立例は試行の案・比較軸とは別。画面側の利用定義から逆引きする。
  await send("Page.navigate",{url:pathToFileURL(viewer).href+"#assembly"});
  const usage=JSON.parse(fs.readFileSync(p.join(p.dirname(viewer),"Definitions/SCR-000021/usage.json"),"utf8"));
  const frameUsage=JSON.parse(fs.readFileSync(p.join(p.dirname(viewer),"Definitions/"+usage.frame+"/usage.json"),"utf8"));
  await waitFor(()=>document.querySelector(".usage > .uses a"));
  const trace=await run(()=>({
    direct:[...document.querySelectorAll(".usage > .uses:not(.frame) a")].map(a=>a.hash.slice(5)),
    frame:[...document.querySelectorAll(".usage > .uses.frame a")].map(a=>a.hash.slice(5)),
    parts:[...document.querySelectorAll(".usage .part")].map(row=>({
      id:row.id.slice(4),links:[...row.querySelectorAll(":scope>a")].map(a=>a.getAttribute("href")),
      children:[...row.querySelectorAll(".children a")].map(a=>a.hash.slice(5)),users:row.querySelector(".users").textContent
    }))
  }));
  // 共通枠（UI-000021）の中で使う部品は、UI 定義の利用の定義から、画面の直接参照と分けて「共通枠経由」に並ぶ（D10）。
  assert.equal(usage.frame,"UI-000021");
  assert.deepEqual(trace.direct,usage.parts.map(x=>x.id));
  assert.deepEqual(trace.frame,frameUsage.map(x=>x.id));
  // 直接と共通枠の両方で使う部品（Select）は両方の経路を示し、利用画面は一つとして数える。
  const select=trace.parts.find(x=>x.id==='CMP-000010').users;
  assert(select.split("↗　")[1].split("・").includes("直接")&&select.split("↗　")[1].split("・").includes("UI-000021 の共通枠"),select);
  assert.equal(await run(()=>document.querySelectorAll('#ref-CMP-000010 .users a').length),1);
  // 共通枠だけが使う部品（Badge）は直接に含めず、共通枠の経由だけで画面に届く。
  const badge=trace.parts.find(x=>x.id==='CMP-000036').users;
  assert(!badge.split("↗　")[1].split("・").includes("直接")&&badge.split("↗　")[1].split("・").includes("UI-000021 の共通枠"),badge);
  assert(trace.direct.includes('CMP-000064')&&trace.parts.find(p=>p.id==='CMP-000064').users.includes("PAT-000015 経由"));
  // Title Bar・Function Bar は Application / Workbench が組み立てるため、共通枠の直接の部品ではなく Application の構成部品として数える（二重に数えない）。
  for(const id of ['CMP-000067','CMP-000068']){
    const users=trace.parts.find(p=>p.id===id).users;
    const paths=users.split("↗　")[1].split("・");
    assert(paths.includes("UI-000021 の共通枠の PAT-000006 経由")&&!paths.includes("UI-000021 の共通枠"),id+' '+users);
  }
  assert(trace.parts.find(p=>p.id==='PAT-000006').users.includes("UI-000021 の共通枠"));
  assert(await run(()=>['refresh','search'].every((k,i)=>{
    const node=document.querySelector('[data-symbol="'+k+'"]');
    return node.querySelector('a[href="#ref-CMP-00000'+(i?9:6)+'"]')&&node.querySelector('a[href*="SCR-000021"]');
  })));
  const input=trace.parts.find(x=>x.id==='CMP-000009');
  assert(input.users.includes('CMP-000070 経由')&&!input.users.includes('PAT-000012 経由'));
  assert(await run(()=>!document.querySelector('[data-symbol="search"] a[href="#ref-PAT-000012"]')));
  assert(await run(()=>['copy-id','expand-all','collapse-all'].every(k=>{
    const el=document.querySelector('[data-symbol="'+k+'"]')
    // 一括の操作は Accordion（CMP-000066）から利用側へ移し、所有は Expansion Control（CMP-000085）に一つにした。旧所有が残らないことも確かめる。
    return el?.querySelector('a[href="#ref-'+(k==='copy-id'?'CMP-000015':'CMP-000085')+'"]')&&!!el.querySelector('a[href*="SCR-000021/"]')&&!el.querySelector('a[href="#ref-CMP-000066"]')
  })));
  for(const row of trace.parts){
    assert.equal(row.links.length,2);
    for(const link of row.links)assert(fs.existsSync(p.join(p.dirname(viewer),link)),link);
    const def=fs.readFileSync(p.join(p.dirname(viewer),row.links[0]),"utf8");
    assert(def.includes("../../"+row.links[1]));
    if(trace.direct.includes(row.id))assert(row.users.includes("直接"));
    for(const child of row.children){
      assert(trace.parts.some(x=>x.id===child));
      if(trace.direct.includes(row.id)){
        const via=trace.parts.find(x=>x.id===child).users.split("↗　")[1]?.split("・").includes(row.id+" 経由")??false;
        assert.equal(via,!usage.parts.find(x=>x.id===row.id).unused?.includes(child));
      }
    }
  }
  await run(()=>{document.querySelector("#assembly").open=true});
  await waitFor(()=>document.querySelectorAll("#assembly iframe").length===2);
  assert(await run(()=>[...document.querySelectorAll("#assembly iframe")].every(f=>new URL(f.src).searchParams.get("theme")==="default")));
  assert(await run(()=>document.querySelector('[data-materials]').textContent.includes('refresh')&&document.getElementById('ref-CMP-000021').querySelector('.users').textContent.includes('経由')));
  assert(await run(()=>document.querySelector('#brand-proof a').href.includes('combinations.html')));
  assert(await run(()=>document.querySelector('.trialTools [name=brand]').disabled&&document.querySelector('.trialTools [name=brand]').value==='crdd'&&document.querySelectorAll('.modeTabs button')[2].disabled));
  await send("Page.navigate",{url:pathToFileURL(template).href+"#board"});
  await waitFor(()=>document.querySelector(".boardTools input[type=search]"));
  for(const id of ["CMP","PAT"]){
    const urls=await run(id=>{
      const search=document.querySelector('.boardTools input[type=search]'),select=document.querySelector('.boardTools select[name=theme]');
      search.value=id+"-XXXXXX";search.dispatchEvent(new Event("input"));
      select.value='night';select.dispatchEvent(new Event('change'));
      return [...document.querySelectorAll('.tile:not([hidden]) .caption a')].map(x=>x.href)
    },id);
    assert.equal(urls.length,3);
    assert(urls[1].endsWith('.md')&&urls[1].includes(id+'-XXXXXX'));
    assert(urls[2].includes("mode=preview")&&urls[2].includes("theme=night"));
  }
  // 詳細の共通契約。実物だけの表示には閲覧操作を持ち込まない。
  async function detail(expected){
    await waitFor(()=>document.querySelectorAll('.relation-list dt').length===3);
    assert.deepEqual(await run(()=>[
      [...document.querySelectorAll('.doc-section')].map(el=>el.id),
      [...document.querySelectorAll('.review-nav button')].map(el=>el.textContent.trim()),
      [...document.querySelectorAll('.relation-list dt')].map(el=>el.textContent),
      !!document.querySelector('#preview .review-controls'),
      !!document.querySelector('.anatomy-figure'),
    ]),[['preview','variants','tokens','relationships'],['Preview','Variations','Tokens','Relationships'],
      ['構成部品','使用している Components','使用している Patterns'].map((v,i)=>v+'（'+expected[i]+'）'),true,false]);
    for(const i of [1,2,3,0]){
      await run(index=>document.querySelectorAll('.review-nav button')[index].click(),i);
      await paint();await paint();
      assert.deepEqual(await run(index=>[
        document.querySelectorAll('.review-nav button')[index].ariaCurrent,
        document.querySelectorAll('.doc-section')[index].getBoundingClientRect().top>=document.querySelector('#page-tools').getBoundingClientRect().bottom-1
      ],i),['location',true],'章移動 '+i);
    }
  }
  const root=p.dirname(template);
  for(const type of ['Components','Patterns']){
    await open(p.join(root,'Design_System',type,'index.html'));
    assert.deepEqual(await run(()=>{
      const search=document.querySelector('#page-tools input[type=search]');
      const count=()=>document.querySelector('#page-tools output').textContent;
      const initial=count();
      search.value='__no_result__';search.dispatchEvent(new Event('input'));
      const filtered=count();
      document.querySelector('#page-tools button').click();
      return [initial,filtered,count(),!!document.querySelector('article [inert] iframe')];
    }),['1 / 1 件','0 / 1 件','1 / 1 件',true]);
  }
  await open(p.join(root,'Design_System/Components/Checkbox/checkbox.html')+'?mode=preview');
  assert.deepEqual(await run(()=>{
    if(document.querySelector('#page-tools,.doc-section,.vd-path'))throw Error('見本に閲覧操作が混在');
    const items=document.querySelectorAll('input[type=checkbox]');
    items[0].labels[0].click();
    return [items.length,items[0].checked,document.querySelector('output').value]
  }),[1,true,'選択']);
  await open(p.join(root,'Design_System/Components/Checkbox/checkbox.html'));
  await detail([0,0,1]);
  assert.equal(await run(()=>document.querySelector('.relation-list a').textContent),'Main Content');
  assert.deepEqual(await run(()=>{
    const [a,b]=document.querySelectorAll('input[type=checkbox]:disabled');
    a.click();b.click();
    const example=document.querySelector('main.product input');
    example.click();
    const changed=example.checked;
    Array.from(document.querySelectorAll('button')).find(btn=>btn.textContent==='初期状態に戻す').click();
    return [a.checked,b.checked,changed,example.checked,document.querySelector('output').value]
  }),[false,true,true,false,'未選択']);
  await open(p.join(root,'Design_System/Patterns/MainContent/main_content.html'));
  await detail([1,0,0]);
  assert.equal(await run(()=>document.querySelector('.relation-list a').textContent),'Checkbox');
  // 単独目次からの選択は同じ配布先だけに復元し、埋込や実物には渡さない。
  await run(()=>{
    const theme=document.querySelector('#page-tools label:last-child select');
    theme.value='night';theme.dispatchEvent(new Event('change'));
  });
  for(const part of ['Checkbox','MainContent']){
    await send('Page.navigate',{url:await run(()=>document.querySelector('.relation-list a').href)});
    await waitFor(id=>document.body?.dataset.part===id&&!!document.querySelector('.relation-list a'),part);
    assert.equal(await run(()=>document.querySelector('main.product').dataset.theme),'night');
  }
  for(const [query,theme] of [['theme=sand','sand'],['mode=preview','default'],['embed=1','default']]){
    await open(p.join(root,'Design_System/Components/Checkbox/checkbox.html')+'?'+query);
    assert.equal(await run(()=>document.querySelector('main.product').dataset.theme),theme);
  }
  for(const sample of ['Design_System/Patterns/MainContent/main_content.html','Definitions/SCR-XXXXXX/screen_definition.html']){
    await open(p.join(root,sample)+'?mode=preview');
    assert.deepEqual(await run(()=>{
      const form=document.querySelector('form[data-selection]');
      form.closest('details')?.setAttribute('open','');
      form.elements.notes.click();form.elements.dates.click();
      const count=form.querySelector('output').value;
      form.reset();
      return [count,form.elements.notes.checked,form.querySelector('output').value]
    }),['2 件選択',false,'0 件選択']);
  }
  // 選定版・利用画面・単独見本の適用結果を比較する。テーマ値が同じでも継承や合成は違い得る。
  for(const theme of ['default','cosmos','holographic','snow','sky','lagoon']){
    const snapshot=async (target,trial)=>{
      await open('04_UI/Definitions/'+target+'&theme='+theme+'&data=standard');
      await waitFor(()=>!!document.querySelector('.rx-file[aria-pressed=true],.list-item[aria-pressed=true]'));
      return run(trial=>{
        const row=document.querySelector((trial?'.rx-file':'.list-item')+'[aria-pressed=true]');
        const style=el=>{const s=getComputedStyle(el),label=getComputedStyle(el.querySelector('[data-text="BodyMedium"]')??el);return [label.color,s.backgroundColor,label.fontWeight]};
        const btn=name=>[...document.querySelectorAll('button')].find(el=>el.textContent.trim()===name);
        return {row:style(row),path:style(row.querySelector(trial?'small':'.list-item-supporting')),mark:style(row.querySelector(trial?'.change-mark':'.changed-file-status')),
          primary:style(btn('＋ ステージ')),toggle:style(btn('折り返し'))};
      },trial);
    };
    const trial=await snapshot('UI-000021/Trials/D/index.html?mode=preview&scene=diff',true);
    const screen=await snapshot('SCR-000021/screen_definition.html?mode=preview',false);
    const expected=structuredClone(trial);
    if(theme==='default'){
      // 選定版は従来のCSS混合、画面側は混合後の基本色だけを不透明化。
      // 変更記号Mはその後にもう一度混色する。ブラウザの丸めと定義値を区別する。
      const [before,after]=await run(()=>{
        const el=document.createElement('span');
        document.body.append(el);
        const computed=css=>{
          el.style.color=css;
          if(!el.style.color)throw Error(css);
          return getComputedStyle(el).color;
        };
        const frost='rgba(236,248,255,.97)';
        const tone=(a,p,opaque)=>{
          if(!opaque)return 'color-mix(in srgb,rgb('+a+') '+p+'%,'+frost+')';
          const w=(100-p)*.97;
          return 'color(srgb '+a.map((c,i)=>(c*p+[236,248,255][i]*w)/((p+w)*255)).join(' ')+')';
        };
        try{
          return [false,true].map(opaque=>({
            primary:computed(tone([70,210,255],72,opaque)),
            mark:computed('color-mix(in srgb,'+tone([255,198,92],80,opaque)+' 74%,'+frost+')')
          }));
        }finally{el.remove()}
      });
      assert.equal(trial.primary[1],before.primary);
      assert.equal(trial.mark[0],before.mark);
      expected.primary[1]=after.primary;
      expected.mark[0]=after.mark;
    }
    assert.deepEqual(screen,expected,theme);
    await open('04_UI/Design_System/Components/Button/button.html?theme='+theme);
    await waitFor(()=>!!document.querySelector('.review-controls'));
    assert.equal(await run(()=>document.querySelector('.doc-section .demo button').classList.contains('secondary')),true);
    if(theme==='default'){
      // Button を使う Components は、Viewer 4件が内蔵のボタンを外したため 9 から 5 になった。
      // Button を使う Patterns は、Main Content / Base の狭い幅の「戻る」が加わり 1 から 2 になった。
      // その後 Dialog を Patterns から Components へ移した（D4）ため、Components は 6、Patterns は Main Content だけの 1 になった。
      // 構成部品を直接使う部品に限った（§5）ため、確認の操作の Button を画面が渡す Dialog が外れ、Components は 5 になった。
      await detail([1,5,1]);
      await send('Emulation.setDeviceMetricsOverride',{width:390,height:900,deviceScaleFactor:1,mobile:false});
      try{
        await paint();
        // 密度の切替は持たない。選択を持つ Toggle だけ OFF・ON の2行で、Variant の見出しは結合せず各行に示す。
        assert.equal(await run(()=>document.querySelectorAll('#variants .vs-select button').length),0);
        assert.deepEqual(await run(()=>[...document.querySelectorAll('#variants .vs-matrix tbody tr')].map(r=>[r.querySelector('th')?.textContent??'',r.querySelector('th')?.rowSpan??0,r.querySelector('.vs-selection')?.textContent])),
          [['Primary',1,'—'],['Secondary',1,'—'],['Danger',1,'—'],['Toggle',1,'OFF'],['Toggle',1,'ON']])
        const labels=()=>[...document.querySelectorAll('#variants .vs-matrix tbody th')].slice(-3).map(e=>e.getBoundingClientRect().x);
        await run(()=>{document.querySelector('#variants .vs-matrix').scrollLeft=0});
        const left=await run(labels);
        assert(left.every(x=>x===left[0]));
        assert(await run(()=>{const el=document.querySelector('#variants .vs-matrix');el.scrollLeft=el.scrollWidth;return el.scrollLeft>0}));
        await paint();
        assert.deepEqual(await run(labels),left,'Variant の見出しを固定');
        // 焦点は列にせず、切替で重ねる。無効の見本には描かない。
        assert.deepEqual(await run(()=>{const box=document.querySelector('#variants .vs-focus input');box.click();return [...document.querySelectorAll('#variants .vs-matrix thead th')].map(e=>e.textContent)}),['Variant','選択状態','Default','Hover','Pressed','Disabled']);
        await paint();
        assert.equal(await run(()=>document.querySelectorAll('#variants .vs-matrix [aria-disabled=true][data-focus=true]').length),0);
        assert(await run(()=>document.querySelectorAll('#variants .vs-matrix [data-focus=true]').length>0));
        await run(()=>document.querySelector('#variants .vs-focus input').click());
      }finally{await send('Emulation.clearDeviceMetricsOverride');await paint()}
    }
    await run(()=>{const sel=document.querySelector('#preview .review-controls select[aria-label="Variant"]');sel.value='Primary';sel.dispatchEvent(new Event('change',{bubbles:true}))});
    await waitFor(()=>!!document.querySelector('.doc-section:first-child .demo .primary'));
    assert.deepEqual(await run(()=>{const btn=document.querySelector('.doc-section:first-child .demo .primary'),label=getComputedStyle(btn.querySelector('[data-text="BodyMedium"]'));return [label.color,getComputedStyle(btn).backgroundColor,label.fontWeight]}),expected.primary,theme);
    await run(()=>document.querySelector('.review-controls button').click());
    await waitFor(()=>!!document.querySelector('.doc-section:first-child .demo .secondary'));
  }
  // 焦点の重ね：OFF は枠0、ON は操作できる見本ごとに枠1（対象の要素だけ）、無効は枠0。修正した不具合（Radio 0、Segmented 2、Split の左右同時、Identifier 0、Link 無効の Tab 到達）の回帰。
  const rings=async page=>{
    await open('04_UI/Design_System/'+page);
    await waitFor(()=>!!document.querySelector('#variants .vs-fixed'));
    const count=()=>run(()=>[...document.querySelectorAll('#variants td,#variants .vs-item')].filter(td=>td.querySelector('.vs-fixed')).map(td=>{
      const drawn=[...td.querySelectorAll('[data-focus=true]')].filter(e=>{const c=getComputedStyle(e);return c.outlineStyle!=='none'&&parseFloat(c.outlineWidth)>0});
      return {off:!!td.dataset.nofocus,marks:td.querySelectorAll('[data-focus=true]').length,drawn:drawn.length,where:drawn.map(e=>e.tagName.toLowerCase()+(e.closest('label')?.textContent??'')).join()}}));
    const off=await count();
    assert(off.every(c=>c.marks===0),page+' OFF');
    await run(()=>document.querySelector('#variants .vs-focus input').click());await paint();
    const on=await count();
    await run(()=>document.querySelector('#variants .vs-focus input').click());await paint();
    return on;
  };
  for(const page of ['Components/RadioButton/radio_button.html','Components/Button/button.html','Components/TextField/text_field.html','Components/Select/select.html','Components/Checkbox/checkbox.html','Components/Link/link.html','Components/TextArea/text_area.html','Components/DateField/date_field.html','Components/RadioGroup/radio_group.html','Components/CheckboxGroup/checkbox_group.html','Components/FormField/form_field.html','Components/FormGroup/form_group.html']){
    const on=await rings(page);
    for(const c of on)assert.deepEqual([c.marks,c.drawn],c.off?[0,0]:[1,1],page+' '+JSON.stringify(c));
  }
  const segments=await rings('Components/SegmentedControl/segmented_control.html');
  // 排他選択の枠は、選択中で有効な項目（選択中が無効なら最初の有効な項目）に一つだけ描く。
  assert.deepEqual(segments.filter(c=>!c.off).map(c=>c.where).filter((v,i,a)=>a.indexOf(v)===i).sort(),['span中','span小','span日','span週']);
  await run(()=>document.querySelector('#variants .vs-focus input').click());await paint();
  const stops=await run(()=>[...document.querySelectorAll('#variants .vs-fixed')].map(fx=>{const mark=fx.querySelector('[data-focus=true]'),inputs=[...fx.querySelectorAll('input[type=radio]')].filter(i=>!i.disabled),stop=inputs.find(i=>i.checked)??inputs[0];return !mark||!!stop&&(mark.contains(stop)||stop.parentElement.contains(mark))}));
  await run(()=>document.querySelector('#variants .vs-focus input').click());await paint();
  assert(stops.length>0&&stops.every(Boolean),'排他選択の枠の位置 '+JSON.stringify(stops));
  const split=await rings('Components/SplitButton/split_button.html');
  assert(split.every(c=>c.off?c.marks===0:c.marks===1&&c.drawn===1));
  // Split Button：左の行は主操作、右の行はメニューを開くトリガーに枠を描き、開いたメニューは自分のセルの内側に収める。
  await run(()=>document.querySelector('#variants .vs-focus input').click());await paint();
  const splitCells=await run(()=>[...document.querySelectorAll('#variants td')].filter(td=>td.querySelector('.vs-fixed')).map(td=>{
    const mark=td.querySelector('[data-focus=true]'),menu=td.querySelector('.options'),c=td.getBoundingClientRect(),m=menu?.getBoundingClientRect();
    let tr=td.closest('tr');while(tr&&!tr.querySelector('th.vs-target'))tr=tr.previousElementSibling;
    return {target:tr?.querySelector('th.vs-target')?.textContent.trim()??'',off:!!td.dataset.nofocus,side:!mark?'':mark.matches('.bulk>.action:first-child')?'main':mark.matches('.bulk>.arrow')?'menu':'other',open:!!menu,inside:!m||m.left>=c.left&&m.right<=c.right&&m.top>=c.top&&m.bottom<=c.bottom}}));
  await run(()=>document.querySelector('#variants .vs-focus input').click());await paint();
  assert(splitCells.every(c=>c.off||(c.target==='左・主操作'?c.side==='main':c.target==='右・メニュー'&&c.side==='menu')),'Split Button の枠の対象（行の対象と一致） '+JSON.stringify(splitCells));
  assert(splitCells.some(c=>c.side==='main')&&splitCells.some(c=>c.side==='menu'));
  assert(splitCells.filter(c=>c.open&&!c.off).every(c=>c.side==='menu'),'開いたメニューの行はトリガーに枠');
  assert(splitCells.some(c=>c.open)&&splitCells.every(c=>c.inside),'開いたメニューがセルの内側に収まる '+JSON.stringify(splitCells));
  const identifier=await rings('Components/Identifier/identifier.html');
  assert.deepEqual(identifier.map(c=>[c.marks,c.where.startsWith('button')]),[[0,false],[1,true]]);
  // 入力エラーの見本は焦点を重ねても境界のエラー色を保つ。
  await open('04_UI/Design_System/Components/TextField/text_field.html');
  await waitFor(()=>!!document.querySelector('#variants .vs-fixed'));
  const invalid=()=>run(()=>{const f=[...document.querySelectorAll('#variants td')].find(td=>td.querySelector('[aria-invalid=true]'))?.querySelector('.field');return getComputedStyle(f).borderTopColor});
  const before=await invalid();
  await run(()=>document.querySelector('#variants .vs-focus input').click());await paint();
  assert.equal(await invalid(),before);
  // 無効の Link は Tab で通過し、移動先が不明な Link は到達できる（Preview の実物で確かめる）。
  for(const [target,reach] of [['無効',0],['不正なURL',1]]){
    await open('04_UI/Design_System/Components/Link/link.html');
    await waitFor(()=>!!document.querySelector('#preview .review-controls'));
    await run(v=>{const s=[...document.querySelectorAll('#preview .review-controls select')].find(x=>[...x.options].some(o=>o.text===v));s.value=[...s.options].find(o=>o.text===v).value;s.dispatchEvent(new Event('change',{bubbles:true}))},target);
    await paint();
    await run(()=>{document.activeElement?.blur();scrollTo(0,0)});
    let hits=0;
    for(let i=0;i<300;i++){
      await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
      const r=await run(()=>({body:document.activeElement===document.body,hit:!!document.activeElement.closest('#preview .demo .ref-link,#preview .ref-link')}));
      if(r.hit)hits++;
      if(r.body&&i>3)break;
    }
    assert.equal(hits,reach,'Link '+target);
  }
  // Tab が文書の末尾を越えると焦点がページの外へ出るため、後続の検査の前にページへ戻す。
  await send('Page.bringToFront');await run(()=>window.focus());
  await open(sampleFile);
  assert.deepEqual(await run(()=>{
    const [normal,disabled]=document.querySelectorAll('.choice-test input');
    normal.focus();const style=getComputedStyle(normal);
    return [document.activeElement===normal,normal.getBoundingClientRect().width,style.backgroundColor,style.outlineColor,getComputedStyle(disabled).backgroundColor,disabled.disabled];
  }),[true,14,'rgb(34, 102, 51)','rgb(22, 98, 160)','rgb(34, 102, 51)',true]);
  await open(record+'#board');
  assert(await run(()=>{const el=document.getElementById('example-result');return el.getClientRects().length>0&&el.innerText.includes('焦点 #1662a0 は共通')}));
  console.log("Viewer: OK");
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(errors.length)process.exitCode=1;await send('Browser.close');});
