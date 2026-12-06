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
  const value = new URL("../../src/identity/validation.ts", import.meta.url)
    .href;
  const record = new URL("../../src/record/values.ts", import.meta.url).href;
  const repository = new URL("../../src/repository/path.ts", import.meta.url)
    .href;
  const code = `import assert from "node:assert/strict";
const api=await import(${JSON.stringify(value)});
const record=await import(${JSON.stringify(record)});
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
assert.equal(record.encodeStateValue({z:[1,2],a:true}),'{"a":true,"z":[1,2]}');
let getterCalls=0;
const recordWithGetter=Object.defineProperty({},"value",{enumerable:true,get(){getterCalls++;return 1}});
assert.equal(record.snapshotStateRecord(recordWithGetter,new Set(["value"])),null);
assert.throws(()=>record.encodeStateValue(recordWithGetter),{message:"coordinator_state_value_invalid"});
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
  const entry = new URL("../../src/attempt/transition.ts", import.meta.url)
    .href;
  const validation = new URL("../../src/attempt/validation.ts", import.meta.url)
    .href;
  const code = `import assert from "node:assert/strict";
import { registerHooks } from "node:module";
registerHooks({resolve(s,c,next){
  const result=next(s,c);
  if(["/src/storage/","/src/work/storage.ts"].some(target=>result.url.includes(target)))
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
