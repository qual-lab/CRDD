/**
 * EM公開契約の独立したModule読込みを新品Nodeで確認する。
 * @packageDocumentation
 * @responsibility AD／DIなしの保存契約ロードと、保存層なしの純粋資源操作を確認する。
 * @trace RCM-IT-005
 * @trace ERB-IT-014
 * @level IT
 * @scope 実Node Module解決。保存・技術実行・外部AI・Dockerは対象外。
 * @boundary EM公開Rootと実Node子Process。試験一時物は作成しない。
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { dockerProcessControllerPublicCompletionReasons } from "../../src/index.ts";

const workOperationModules = [
  "attempt/continuation",
  "attempt/crud",
  "attempt/delivery",
  "attempt/handoff",
  "attempt/query",
  "attempt/settlement",
  "decision/crud",
  "definition/crud",
  "definition/write",
  "objective/control",
  "objective/coordination",
  "objective/crud",
  "task/crud",
];

/**
 * 現行の主体・記録値・相対パスの検査を確認する。
 * @responsibility 値Ownerの移管を名前だけの変更にしない。
 * @trace RCM-IT-005
 * @precondition 新品Nodeと合成主体だけを使用する。
 * @stimulus 主体、記録値、相対パスを検査する。
 * @observation 子のerror・signal・exitと固定完了文字列。
 * @oracle 主体IDの既存規則を維持し、キー順が揃ったJSONを作る。getterを呼ばず不正な記録値・相対パスを拒否する。
 * @cleanup 子の終了を確認する。一時物なし。
 * @boundary 値検査とModule解決のみ。認証や保存成功の証明ではない。
 */
test("主体・記録値・相対パスは現在の値検査を使う", () => {
  const value = new URL("../../src/store/value.ts", import.meta.url).href;
  const repository = new URL("../../src/store/layout.ts", import.meta.url).href;
  const code = `import assert from "node:assert/strict";
import { registerHooks } from "node:module";
registerHooks({resolve(specifier,context,next){
  const result=next(specifier,context);
  const permitted=["node:util","node:path",${JSON.stringify(value)},${JSON.stringify(repository)}];
  if(!permitted.includes(result.url)) throw Error("value_io_dependency_forbidden");
  return result;
}});
const api=await import(${JSON.stringify(value)});
const repository=await import(${JSON.stringify(repository)});
assert.equal(api.createLocalPrincipalId("Alice+dev@Example.invalid"),"local.email.Alice+dev@Example.invalid");
assert.equal(api.isPrincipalId("local.email.Alice+dev@Example.invalid"),true);
assert.equal(api.isPrincipalId("operator-a"),true);
assert.equal(api.isPrincipalId("local.email.invalid"),false);
assert.equal(api.isPrincipalId("a@b"),false);
assert.equal(api.createLocalPrincipalId(null),null);
assert.equal(api.isResourceId("A"+"0".repeat(127)),true);
for(const invalid of ["A"+"0".repeat(128),".first","valid\\n","",null,128]){
 assert.equal(api.isResourceId(invalid),false);
}
assert.equal(api.encodeStateValue({z:[1,2],a:true}),'{"a":true,"z":[1,2]}');
let getterCalls=0;
const recordWithGetter=Object.defineProperty({},"value",{enumerable:true,get(){getterCalls++;return 1}});
assert.equal(api.snapshotStateRecord(recordWithGetter,new Set(["value"])),null);
assert.throws(()=>api.encodeStateValue(recordWithGetter),{message:"coordinator_state_value_invalid"});
assert.equal(getterCalls,0);
assert.equal(repository.normalizeRepositoryRelativePath("../outside"),null);
assert.equal(repository.repositoryPathWithin("SRC/code.ts",["src"]),true);
console.log("PURE_PRINCIPAL");`;
  const result = spawnSync(
    process.execPath,
    ["--input-type=module", "-e", code],
    {
      encoding: "utf8",
      timeout: 15000,
      windowsHide: true,
    },
  );
  assert.equal(result.error, undefined);
  assert.equal(result.signal, null);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), "PURE_PRINCIPAL");
});

/**
 * Domainの保存契約が技術Packageなしで開始できることを確認する。
 * @responsibility 旧AD試験の独立ロード検証を保存契約Ownerへ移す。
 * @trace RCM-IT-005
 * @precondition 現在のEM公開Rootを新品Nodeで評価する。
 * @stimulus AD／DIの解決を拒否して公開理由集合を取得する。
 * @observation 子のerror・signal・exitとJSON文字列配列。
 * @oracle 技術Packageをロードせず、親の同公開集合とexactに一致する。
 * @cleanup spawnSyncの正常終了を確認する。永続資源なし。
 * @boundary 保存・外部AI・Dockerは起動しない。
 */
test("Domain保存契約はAI Adapterを解決せず同じ拒否理由を保持する", () => {
  const entry = new URL("../../src/index.ts", import.meta.url).href;
  const source = `import { registerHooks } from 'node:module';
    registerHooks({resolve(s,c,next){const r=next(s,c);if(['/ai-adapter/','/docker-isolation/'].some(name=>r.url.includes(name)))throw Error('technical_package_forbidden');return r;}});
    const api=await import(${JSON.stringify(entry)});
    console.log(JSON.stringify(api.dockerProcessControllerPublicCompletionReasons));`;
  const result = spawnSync(
    process.execPath,
    ["--input-type=module", "-e", source],
    { encoding: "utf8", timeout: 15000, windowsHide: true },
  );
  assert.equal(result.error, undefined);
  assert.equal(result.signal, null);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(
    JSON.parse(result.stdout),
    dockerProcessControllerPublicCompletionReasons,
  );
});

/**
 * DIなしでEM自身をロードする旧相互独立試験のモデル側を保持する。
 * @responsibility 下位Packageの試験から上位Rootの起動を取り除く。
 * @trace ERB-IT-014
 * @precondition 新品NodeのModule解決だけを使用する。
 * @stimulus Docker Isolationの読込みを拒否しEM公開Rootを起動する。
 * @observation 子のerror・signal・exit・固定marker。
 * @oracle 元の四観測が成立し、保存やParserを呼ばない。
 * @cleanup 子Processの正常終了を確認する。試験一時物なし。
 * @boundary 純粋なModuleロードであり保存耐久性の証明ではない。
 */
test("EMはDocker Isolationなしで公開Rootを開始する", () => {
  const target = new URL("../../src/index.ts", import.meta.url).href;
  const code = `import {registerHooks} from "node:module";
 const blocked=["docker-isolation"];
 registerHooks({resolve(s,c,next){const r=next(s,c);if(blocked.some(name=>r.url.includes("/"+name+"/")))throw Error("owner_forbidden");return r;}});
 await import(${JSON.stringify(target)});
 console.log("OWNER_INDEPENDENT");`;
  const result = spawnSync(
    process.execPath,
    ["--input-type=module", "-e", code],
    { encoding: "utf8", timeout: 15000, windowsHide: true },
  );
  assert.equal(result.error, undefined);
  assert.equal(result.signal, null);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), "OWNER_INDEPENDENT");
});

/**
 * 資源記録の値更新はState候補・CRUD・Storageのロードなしで成立する。
 * @responsibility 名前だけの移動で保存依存が残る反証を新品Processで検出する。
 * @trace RCM-IT-005
 * @precondition 新品Nodeと非秘密の合成資源情報だけを使う。
 * @stimulus 保存／全体候補のModule解決を拒否しIntentと清掃不明を適用する。
 * @observation 子のerror・signal・exit、更新した有限checkpoint。
 * @oracle Intentが保存候補となり、清掃不明を不存在へ変換しない。
 * @cleanup 子Processの正常終了を確認する。一時File・実資源は作らない。
 * @boundary Module解決と純粋な値操作。保存・Docker・外部AIは対象外。
 */
test("資源の純粋操作はState候補と保存層を解決しない", () => {
  const entry = new URL("../../src/recovery/transition.ts", import.meta.url)
    .href;
  const validation = new URL(
    "../../src/recovery/validation.ts",
    import.meta.url,
  ).href;
  const persistence = [
    "store/lock",
    "store/codec",
    "store/observation",
    ...workOperationModules,
  ].map((name) => new URL(`../../src/${name}.ts`, import.meta.url).href);
  const code = `import assert from "node:assert/strict";
import { registerHooks } from "node:module";
const forbidden = new Set(${JSON.stringify(persistence)});
registerHooks({resolve(s,c,next){
  const result=next(s,c);
  if(["node:fs","node:fs/promises"].includes(result.url)||
    forbidden.has(result.url))
    throw Error("persistence_dependency_forbidden");
  return result;
}});
const api=await import(${JSON.stringify(entry)});
const checks=await import(${JSON.stringify(validation)});
const snapshot={resources:[{key:"one",identity:{kind:"container",dockerId:null,name:"fixed",ownershipLabel:"fixed=owner"},request:"not_issued",configuration:{image:null,command:null,environmentNames:null,mounts:null,networks:null,internal:null}}]};
const cleanup={cleanupOrder:["one"],setupTimeoutMs:1000,unreceiptedAbsence:"observe",verifyLabelAbsence:true};
const book=api.applyResourceEvent(null,{event:"submission",key:"one",snapshot,cleanup});
assert.ok(book);
assert.equal(checks.validateResourceBook(book),true);
assert.equal(checks.validateResourceBookTransition(null,book),true);
assert.equal(book.checkpoints[0].submission,"intent_saved");
const changed=api.applyResourceCleanup(book,snapshot,[{key:"one",observation:"unknown"}],{recoveryId:"same",previousPayloadSha256:"b".repeat(64)});
assert.ok(changed);
assert.equal(changed.checkpoints[0].observation,"unknown");
assert.equal(changed.checkpoints[0].absenceEvidenceSha256,null);
assert.equal(api.dockerAuthenticationAbsenceChanged(book,changed),false);
const absence={...book,checkpoints:[{...book.checkpoints[0],observation:"absent"}]};
assert.equal(api.dockerAuthenticationAbsenceChanged(book,absence),true);
assert.equal(api.dockerAuthenticationAbsenceChanged(absence,absence),false);
console.log("PURE_RESOURCES");`;
  const result = spawnSync(
    process.execPath,
    ["--input-type=module", "-e", code],
    { encoding: "utf8", timeout: 15000, windowsHide: true },
  );
  assert.equal(result.error, undefined);
  assert.equal(result.signal, null);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), "PURE_RESOURCES");
});

/** 試行の値遷移は保存を読み込まず、既存の本文と判断待ちの区別を維持する。 @trace RCM-IT-005 */
test("試行の状態遷移は保存を読み込まず、同じ出版候補を組み立てる", () => {
  const entry = new URL("../../src/attempt/transition.ts", import.meta.url)
    .href;
  const code = `import assert from "node:assert/strict";
import { registerHooks } from "node:module";
registerHooks({resolve(specifier,context,next){
  const result=next(specifier,context);
  if(result.url!==${JSON.stringify(entry)}) throw Error("attempt_transition_dependency_forbidden");
  return result;
}});
const api=await import(${JSON.stringify(entry)});
const first={taskId:"first",attemptId:"attempt-1"};
const previous={taskId:"previous",attemptId:"attempt-2"};
const requester={kind:"local",principalId:"test-work-owner"};
const base={id:"attempt-3",workspaceId:"direct",requester};
const bytes=(actual,expected)=>assert.equal(JSON.stringify(actual),JSON.stringify(expected));
bytes(api.createAcceptedWorkAttempt(base.id,base.workspaceId,requester),{...base,state:"accepted",origin:"task"});
bytes(api.createAcceptedWorkAttempt(base.id,base.workspaceId,requester,first),{...base,state:"accepted",origin:"objective",coordination:first});
const accepted=api.createAcceptedWorkAttempt(base.id,base.workspaceId,requester,first,previous);
bytes(accepted,{...base,origin:"objective",coordination:first,predecessor:previous,state:"accepted"});
const process={pid:123,host:"a".repeat(64),boot:"100",started:"101"};
const wait={review:{decision:"changes_requested",findingCount:1,roundCount:3},reviewSummary:"latest",findings:[]};
const dispatching=Object.freeze({...accepted,state:"dispatching",launchGeneration:"first",launchProcess:process});
const paused=api.settleWorkAttempt(dispatching,{outcome:"paused",reviewWait:wait});
bytes(paused,{...dispatching,state:"paused",reviewWait:wait});
const resumed=api.resumeWorkAttempt(paused,{wait,previousLaunchGeneration:"first",ready:true});
assert.equal(resumed.state,"accepted");
assert.equal(Object.hasOwn(resumed,"reviewWait"),false);
const nextProcess={...process,started:"102"};
const claimed=api.claimWorkAttempt(resumed,"next",nextProcess);
const {reviewResume:_,...claimedWithoutResume}=claimed;
bytes(claimed,{...resumed,state:"dispatching",launchGeneration:"next",launchProcess:nextProcess});
bytes(api.claimWorkAttempt(resumed,"next",undefined),{...claimed,launchProcess:undefined});
bytes(api.settleWorkAttempt(claimed,{outcome:"completed"}),{...claimedWithoutResume,state:"terminal",outcome:"completed"});
bytes(api.settleRecoveredWorkAttempt(claimed,"interrupted"),{...claimedWithoutResume,state:"terminal",outcome:"interrupted"});
bytes(api.settleRecoveredWorkAttempt(claimed,"failed"),{...claimed,state:"terminal",outcome:"failed"});
const cancelled=api.cancelWorkAttempt(resumed);
assert.equal(Object.hasOwn(cancelled,"reviewResume"),false);
assert.equal(cancelled.review,wait.review);
assert.equal(cancelled.reviewDetails.summary,wait.reviewSummary);
assert.equal(cancelled.outcome,"cancelled");
console.log("PURE_ATTEMPT");`;
  const result = spawnSync(
    process.execPath,
    ["--input-type=module", "-e", code],
    { encoding: "utf8", timeout: 15000, windowsHide: true },
  );
  assert.equal(result.error, undefined);
  assert.equal(result.signal, null);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), "PURE_ATTEMPT");
});

/** 回復側だけを新品のNodeで読み、定義更新や調停に依存しないことを確認する。 @trace RCM-IT-005 */
test("技術回復と書込み回復は定義更新・調停を読み込まない", () => {
  const root = new URL("../../src/", import.meta.url);
  const entries = [
    "docker-home",
    "docker-repair",
    "docker-restart-admission",
    "host-record",
    "technical-retention",
    "work-write",
  ].map((name) => new URL(`recovery/${name}.ts`, root).href);
  const writers = workOperationModules.map(
    (name) => new URL(`${name}.ts`, root).href,
  );
  const code = `import assert from "node:assert/strict";
import { registerHooks } from "node:module";
const forbidden=new Set(${JSON.stringify(writers)});
registerHooks({resolve(specifier,context,next){
  const result=next(specifier,context);
  if(forbidden.has(result.url)) throw Error("work_writer_dependency_forbidden");
  return result;
}});
for(const entry of ${JSON.stringify(entries)}) await import(entry);
const write=await import(${JSON.stringify(entries.at(-1))});
assert.deepEqual(write.readWorkWriteRecovery(null,"work-write."+"a".repeat(64)),{status:"unconfirmed"});
console.log("RECOVERY_INDEPENDENT");`;
  const result = spawnSync(
    process.execPath,
    ["--input-type=module", "-e", code],
    { encoding: "utf8", timeout: 15000, windowsHide: true },
  );
  assert.equal(result.error, undefined);
  assert.equal(result.signal, null);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), "RECOVERY_INDEPENDENT");
});

/** 保存先の物理観測は、作業記録の内容やWorkspaceの操作を読み込まない。 @trace RCM-IT-005 */
test("保存先の観測はObjective・Task・試行・Workspaceの処理を読み込まない", () => {
  const entry = new URL("../../src/store/observation.ts", import.meta.url).href;
  const source = `import assert from "node:assert/strict";
import { registerHooks } from "node:module";
registerHooks({resolve(specifier,context,next){
  const result=next(specifier,context);
  if(["objective","task","attempt","workspace","recovery","definition","decision"].some(area=>result.url.includes("/execution-model/src/"+area+"/")))
    throw Error("storage_area_dependency_forbidden");
  return result;
}});
const module=await import(${JSON.stringify(entry)});
assert.equal(typeof module.observeWorkRecords,"function");
assert.equal(typeof module.observePreparedWorkStore,"function");
console.log("STORAGE_AREA_INDEPENDENT");`;
  const result = spawnSync(
    process.execPath,
    ["--input-type=module", "-e", source],
    {
      encoding: "utf8",
      timeout: 15000,
      windowsHide: true,
    },
  );
  assert.equal(result.error, undefined);
  assert.equal(result.signal, null);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), "STORAGE_AREA_INDEPENDENT");
});
