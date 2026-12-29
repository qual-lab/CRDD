// 登録するのは模擬条件と操作だけ。Viewer は製品の状態や入力値を受け取らない。
(()=>{
 const d=plan==="D";
 const problemIds=["normal","active","denied","unknown","partial","changed","missing","unlinked","merged","conflict","empty","failed","forbidden","no-base","no-diff","unmanaged"];
 const problems=d?Object.fromEntries(problemIds.map((key,i)=>[key,reviewDesk.problems[i]])):{};
 const pending=()=>app.querySelector('dialog[open] [data-act^="confirm:"]')?.dataset.act.split(":")[2];
 const blocked=()=>d&&(draftGuard.formDirty()||workDesk.hasDraft()||!!app.querySelector(".discard-question"));
 function read(){
  const fields=[],actions={};
  const add=(id,label,options,value,base=Object.keys(options)[0],local=[])=>fields.push({id,label,options,value,base,local});
  const common=d?{standard:"標準",read:"閲覧のみ",offline:"オフライン",unknown:"状態不明"}:scenarios;
  add("scenario","確認条件",common,s.scenario);
  if(d){
   const a=accessDesk.trialValues(),day=dailySummary.trialValues();
   add("scope","利用環境",{shared:"共有環境",solo:"単体利用"},a.scope);
   if(a.scope==="shared"){
    add("condition","管理と連携",{normal:"通常",view:"設定は閲覧のみ",denied:"管理権限なし",expired:"管理セッション失効",stale:"確定前に対象変更",revoke:"外部の失効未確認"},a.condition);
    add("clock","サーバー時刻",{start:"登録時点",before:"期限の1秒前",end:"期限ちょうど"},a.clock);
    add("entry","開始地点",{page:"選択した画面",login:"共通URL（ログイン前）"},a.entry);
    add("loginAs","本人確認の模擬結果",accessDesk.loginOptions,a.loginAs,"owner",["recent","again"]);
   }
   add("config","AI選択",{normal:"通常",missing:"未設定",failed:"取得失敗",conflict:"保存時に競合",unknown:"保存結果不明"},a.config);
   add("net","通信先",{normal:"設定あり",none:"未設定",empty:"追加先なし",error:"取得失敗"},a.net);
   add("actor","トピック・会議の本人",reviewDesk.journal.people,reviewDesk.journal.actor());
   add("problem","管理・ソースの操作",problems,problemIds[reviewDesk.problems.indexOf(reviewDesk.trialProblem())]);
   add("amount","本人宛ての宿題",{dataset:"データセットに従う",none:"宿題なし"},day.amount);
   add("ai","AIによる要約",{ok:"通常",first:"初回",long:"長文",loading:"生成中",failed:"生成失敗",old:"未更新"},day.ai);
   add("plan","計画の例",{ok:"通常",none:"現在の節目なし",empty:"対象0件",error:"取得不能",undated:"予定日なし",unplanned:"計画未構成",missing:"重み・履歴なし"},day.plan);
   add("sample","計画と作業の状態分布",{real:"実データ例",zero:"0件",one:"1件",hundred:"100件",thousand:"1,000件",unknown:"観測不能"},sampleId(),"real");
   if(s.page==="work"&&app.querySelector('[data-w="apply"]:not(:disabled)'))actions.fail="回答の適用失敗を模擬";
  }
  if(is("offline")||is("unknown"))actions.reconnect="接続を復旧";
  else if(!managementSample&&!app.querySelector(".ac-login"))actions.arrival="更新を模擬";
  if(!d&&pending())actions.changed="確認中の版更新を模擬";
  return {fields,actions,dirty:!!(d&&(draftGuard.dirty()||reviewDesk.hasDraft())),
    hint:"復旧は確認条件の「標準」へ。"+(d?"多件と実行中は上部のデータセットで選択。分布の標本は詳細表示だけを変更し、登録件数には影響しません。サマリーの更新は取得時刻を進め、前回確認時点を保ちます。":"")};
 }
 const samples={real:"real",zero:"0",one:"1",hundred:"100",thousand:"1000",unknown:"unknown"};
 const sampleId=()=>Object.keys(samples).find(k=>samples[k]===workDesk.trialSample());
 function apply(x,initial){
  if(!initial){
   if(blocked()||d&&((x.scope||x.entry||x.actor||(x.config&&accessDesk.requiresSettingsReload(x.config)))&&accessDesk.dirty()||x.entry&&reviewDesk.hasDraft()))
    return "未保存の入力があります。保存または編集を終了してから変更してください。条件は変更していません。";
   if(app.querySelector("dialog[open]"))return "開いている操作を完了してから適用してください。";
   if(d){if(s.page==="work")workDesk.remember();reviewDesk.remember()}
   else if(plan!=="A")remember();
  }
  if(x.scenario)s.scenario=x.scenario;
  if(d){
   accessDesk.trialApply(x);
   if(x.actor)reviewDesk.journal.setActor(x.actor);
   if(x.problem)reviewDesk.setProblem(problems[x.problem]);
   if(x.sample)workDesk.setTrialSample(samples[x.sample]);
   if(x.ai)s.stale=false;
   dailySummary.trialApply(x);
  }
  render();
 }
 function run(key){
  if(key==="changed"){
   if(plan==="A")act("changed:"+pending());else act8("changed",current().active);
   return;
  }
  if(key==="reconnect")return apply({scenario:"standard"});
  if(blocked()||app.querySelector("dialog[open]"))return "入力または確認を終えてから実行してください。";
  if(key==="fail")return workDesk.trialFailure();
  if(key==="arrival"){
   s.stale=true;
   apply({});
   return "更新を受信しました。この枠の要約だけを未更新にしました。";
  }
 }
 window.installTrialSettings({read,apply,run});
})();
