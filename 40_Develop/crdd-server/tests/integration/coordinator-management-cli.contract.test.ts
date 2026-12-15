/**
 * crdd-serverへ移したCoordinatorの管理CLIの受付・取消・表示を検証する。
 *
 * @packageDocumentation
 * @responsibility 管理サブコマンドの引数受付・能力表示・取消通知の単一配送とlistenerの解放を確認する。管理CLIの回復照会・回復処理を、実保存とDocker代役で確認し、回復結果を表示用の項目・元の回復参照・終了値へ写像することを確かめる。回復の事後条件そのものはCoordinatorの試験が所有する。
 * @trace PRL-IT-011
 * @trace PRL-IT-012
 * @trace PRL-IT-013
 * @trace ERB-IT-003
 * @trace ERB-IT-004
 * @level IT
 * @scope cli、options、cancellation、Docker・Hostの回復
 * @boundary PRL-IT-011=Related 2 Blocks: 管理CLIのHost回復→Coordinatorの回復→実行モデルの試行保存
 * @boundary PRL-IT-012=Related 2 Blocks: crdd-serverの管理CLI→Coordinatorの正式API
 * @boundary PRL-IT-013=Related 2 Blocks: 管理CLIの回復→Coordinatorの回復→実行モデルの保存・排他
 * @boundary ERB-IT-003=Related 2 Blocks: 管理CLIの取消→Coordinatorの正式API
 * @boundary ERB-IT-004=Related 2 Blocks: 別プロセスの管理CLI→Coordinatorの回復→実行モデルの保存
 */
import assert from "node:assert/strict";
import childProcess, { execFileSync, spawnSync } from "node:child_process";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  admitAuthorizedWorkAttempt,
  advanceAuthorizedWorkObjective,
  createAuthorizedWorkDefinition,
  prepareAuthorizedWorkHandoff,
} from "@qual-lab/crdd-execution-model";
import { acquireLock } from "@qual-lab/crdd-lock";
import { createRepositoryTestDirectory } from "../support/repository-test-directory.ts";

import {
  bindCliCancellationSignalsToSource,
  createCliCancellationLatch,
  parseDoctorArguments,
  renderDockerRecoveryDoctorReport,
  renderDoctorCommandFailure,
} from "../../src/cli/admin.ts";
import { assertPresent } from "../support/contract-assertions.ts";
import { prepareFixtureWorkStorage } from "../support/work-storage.ts";

const repositoryRoot = path.resolve(import.meta.dirname, "../../../..");
const serverExecutable = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../bin/crdd-server.ts",
);

const publicServerLauncher = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../../template/tools/crdd-server.ts",
);

/** 管理CLIが回復結果を表示用に写像する項目。 */
const PROJECTED_RECOVERY_KEYS = new Set([
  "status",
  "reason",
  "recoveryId",
  "workRecoveryId",
  "taskRecoveryReason",
  "hostCleanupCompleted",
  "technicalRecoveryCompleted",
  "taskRecoveryCompleted",
  "cliCleanupConfirmed",
  "cliCleanupReason",
]);

/**
 * 管理CLIの回復結果の写像を確かめる。
 *
 * @responsibility 正式回復APIの結果を表示用の項目だけへ絞り、元の回復参照・取消listenerの解除・終了値を対応付けることを確認する。
 * @trace ERB-IT-004
 * @input response: 回復CLIの終了値とJSON出力。recoveryId: 指定した回復参照。
 * @oracle 写像外の項目を出さず、回復参照を変えず、解除確認済みのrecoveredだけを終了値0にする。
 */
function assertProjectedRecovery(
  response: Readonly<{ code: number | null; result: Record<string, unknown> }>,
  recoveryId: string,
) {
  for (const key of Object.keys(response.result))
    assert.ok(PROJECTED_RECOVERY_KEYS.has(key), key);
  assert.equal(response.result.recoveryId, recoveryId);
  assert.match(String(response.result.reason), /^[a-z0-9_]{1,160}$/u);
  assert.equal(response.result.cliCleanupConfirmed, true);
  assert.equal(response.result.cliCleanupReason, null);
  assert.equal(response.code, response.result.status === "recovered" ? 0 : 2);
}

/**
 * 検証付き再起動と通常回復はexact Taskを指定する別操作を検証する。
 *
 * @responsibility 現在の二入口を受理し、未知のオプションは拒否する。
 * @trace PRL-IT-012
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus exact Taskの再起動・通常回復と、未知のオプションを比較する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary PRL-IT-012=Direct Boundary: crdd-server Test Source→管理CLI
 */
test("検証付き再起動と通常回復はexact Taskを指定する", () => {
  const id = "docker-task.11111111-2222-4333-8444-555555555555";
  const restart = parseDoctorArguments(
    ["recovery", "resume", id, "--restart-docker", "--json"],
    undefined,
  );
  assert.equal(restart.status, "ok");
  assert.equal(restart.value?.recoveryId, id);
  const recover = parseDoctorArguments(["recovery", "resume", id], undefined);
  assert.equal(recover.status, "ok");
  assert.equal(recover.value?.recoveryId, id);
  const invalid = parseDoctorArguments(
    ["recovery", "resume", id, "--unknown-option"],
    undefined,
  );
  assert.equal(invalid.status, "blocked");
  assert.equal(invalid.reason, "doctor_arguments_invalid");
  assert.equal(invalid.value, null);
});

/**
 * 再起動結果はTask回復を成功へ混同せずcleanup不明を拒否するを検証する。
 *
 * @responsibility 再起動結果はTask回復を成功へ混同せずcleanup不明を拒否するの合否判定を所有する。
 * @trace PRL-IT-012
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 再起動結果はTask回復を成功へ混同せずcleanup不明を拒否するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary PRL-IT-012=Direct Boundary: crdd-server Test Source→管理CLI
 */
test("再起動結果はTask回復を成功へ混同せずcleanup不明を拒否する", () => {
  const id = "docker-task.11111111-2222-4333-8444-555555555555";
  const base = {
    status: "completed",
    reason: "docker_restart_settled",
    recoveryId: id,
    request: "confirmed",
    effectOutcomeUnknown: false,
    restartCompleted: true,
    taskRecoveryCompleted: false,
    cleanupConfirmed: true,
  };
  assert.equal(
    renderDockerRecoveryDoctorReport(base, true, "restart-docker", id).exitCode,
    0,
  );
  assert.match(
    renderDockerRecoveryDoctorReport(base, false, "restart-docker", id).stdout,
    /Taskの復旧・再実行は行っていません/u,
  );
  for (const patch of [
    { cleanupConfirmed: false },
    { restartCompleted: false },
    { taskRecoveryCompleted: true },
    { status: "blocked" },
  ]) {
    assert.equal(
      renderDockerRecoveryDoctorReport(
        { ...base, ...patch },
        true,
        "restart-docker",
        id,
      ).exitCode,
      2,
    );
  }
  const extra = {
    ...base,
    contract: "unknown",
    lockGeneration: "private-value",
  };
  const safe = renderDockerRecoveryDoctorReport(
    extra,
    true,
    "restart-docker",
    id,
  );
  assert.deepEqual(JSON.parse(safe.stdout), base);
  for (const recoveryId of [
    null,
    "docker-task.11111111-2222-4333-8444-555555555556",
  ])
    assert.throws(
      () =>
        renderDockerRecoveryDoctorReport(
          { ...base, recoveryId },
          true,
          "restart-docker",
          id,
        ),
      /diagnostic_failed/u,
    );
  for (const conflict of [
    { request: "not_issued" },
    { delivery: "unknown" },
    { effectOutcomeUnknown: true },
    { stopFailure: "docker_restart_stop_failed" },
    { primaryFailure: "docker_restart_failed" },
    { reason: "docker_restart_record_recovered" },
    { reason: "docker_restart_failed" },
  ])
    assert.throws(
      () =>
        renderDockerRecoveryDoctorReport(
          { ...base, ...conflict },
          true,
          "restart-docker",
          id,
        ),
      /diagnostic_failed/u,
    );
  for (const request of ["issued", "unknown", "confirmed"]) {
    assert.throws(
      () =>
        renderDockerRecoveryDoctorReport(
          {
            status: "blocked",
            reason: "docker_restart_record_recovered",
            restartCompleted: false,
            cleanupConfirmed: true,
            recoveryId: id,
            request,
          },
          false,
          "restart-docker",
          id,
        ),
      /diagnostic_failed/u,
    );
  }
});

/**
 * doctorは診断と復旧に必要な引数だけを受理するを検証する。
 *
 * @responsibility doctorは診断と復旧に必要な引数だけを受理するの合否判定を所有する。
 * @trace PRL-IT-012
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus doctorは診断と復旧に必要な引数だけを受理するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary PRL-IT-012=Direct Boundary: crdd-server Test Source→管理CLI
 */
test("doctorは診断と復旧に必要な引数だけを受理する", () => {
  assert.equal(parseDoctorArguments(["doctor"], undefined).status, "ok");
  assert.equal(
    parseDoctorArguments(
      ["recovery", "resume", "host.safe", "--json"],
      undefined,
    ).status,
    "ok",
  );
  for (const argumentValues of [
    ["--json", "--json"],
    ["--unknown"],
    ["extra"],
    ["--recover-isolation", "host.safe", "--isolation"],
    ["--enable-runtime"],
    ["--runtime-root", path.resolve("runtime-root")],
  ]) {
    assert.equal(
      parseDoctorArguments(argumentValues, undefined).status,
      "blocked",
    );
  }
});

/**
 * Docker Desktop最終復旧は単独の明示doctor処置としてだけ受理するを検証する。
 *
 * @responsibility Docker Desktop最終復旧は単独の明示doctor処置としてだけ受理するの合否判定を所有する。
 * @trace PRL-IT-012
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus Docker Desktop最終復旧は単独の明示doctor処置としてだけ受理するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary PRL-IT-012=Direct Boundary: crdd-server Test Source→管理CLI
 */
test("Docker Desktop最終復旧は単独の明示doctor処置としてだけ受理する", () => {
  const repair = parseDoctorArguments(
    ["maintenance", "repair", "--json"],
    undefined,
  );
  assert.equal(repair.status, "ok");
  assertPresent(repair.value);
  assert.equal(repair.value.action, "repair-docker");

  assert.equal(
    parseDoctorArguments(
      ["--repair-docker-desktop-runtime", "--isolation"],
      undefined,
    ).reason,
    "doctor_arguments_invalid",
  );
});

/**
 * 明示保持の入力をexact修復IDだけに限定する。
 * @responsibility 他処置との混在・欠測から保持判断を推測しない。
 * @trace PRL-IT-012
 * @precondition 純粋parserと現在形式の修復参照。
 * @stimulus 正常、全doctor操作との両順序混在、不正・重複・欠測。
 * @observation status・reason・固定ID・他操作field。
 * @oracle 単独保持だけ受理し、拒否では処置DTOを返さない。
 * @cleanup N/A: 値の解析だけ。
 * @boundary 引数と明示保持判断。
 */
test("修復保持はexact IDの単独操作だけを受理する", () => {
  const id = `docker-repair.${"a".repeat(64)}.${"b".repeat(64)}`;
  const task = "docker-task.11111111-2222-4333-8444-555555555555";
  const old = `docker-desktop-repair.${"c".repeat(32)}`;
  const flag = "--retain-docker-runtime-repair";
  const parsed = parseDoctorArguments(
    ["maintenance", "repair", "--retain", id, "--json"],
    "ignored-environment-root",
  );
  assert.equal(parsed.status, "ok");
  assert.equal(parsed.value?.recoveryId, id);
  assert.equal(parsed.value?.action, "retain-repair");
  assert.equal(parsed.value?.recoveryId, id);
  for (const other of [
    ["--isolation"],
    ["--recover-isolation", id],
    ["--repair-docker-desktop-runtime"],
    ["--close-docker-desktop-runtime-repair", old],
    [
      "--adopt-docker-desktop-repair",
      old,
      "--repair-release-root",
      "C:\\fixed",
    ],
    [
      "--after-docker-desktop-repair",
      old,
      "--repair-release-root",
      "C:\\fixed",
    ],
    ["--repair-release-root", "C:\\fixed"],
    ["--restart-docker-for-recovery", task],
  ])
    for (const args of [
      [flag, id, ...other],
      [...other, flag, id],
    ]) {
      const denied = parseDoctorArguments(args, undefined);
      assert.equal(denied.status, "blocked", JSON.stringify(args));
      assert.equal(
        denied.reason,
        args.some((argument) =>
          [
            "--close-docker-desktop-runtime-repair",
            "--adopt-docker-desktop-repair",
            "--after-docker-desktop-repair",
            "--repair-release-root",
          ].includes(argument),
        )
          ? "doctor_arguments_invalid"
          : "doctor_arguments_invalid",
      );
      assert.equal(denied.value, null);
    }
  for (const args of [
    [flag],
    [flag, task],
    [flag, old],
    [flag, id.toUpperCase()],
    [flag, "invalid"],
    [flag, id, flag, id],
  ]) {
    const denied = parseDoctorArguments(args, id);
    assert.equal(denied.status, "blocked");
    assert.equal(denied.reason, "doctor_arguments_invalid");
    assert.equal(denied.value, null);
  }
  for (const args of [[flag], [flag, id, "--isolation"]]) {
    const result = spawnSync(process.execPath, ["-"], {
      input: `const assert=(await import('node:assert/strict')).default;
const cp=(await import('node:child_process')).default;
const {syncBuiltinESMExports}=await import('node:module');let calls=0;
for(const key of ['spawnSync','spawn','exec','execSync','execFile','execFileSync','fork']) cp[key]=()=>{calls++;throw Error('retention_rejection_effect_forbidden');};
syncBuiltinESMExports();process.argv=[process.execPath,${JSON.stringify(serverExecutable)},'doctor',...${JSON.stringify(args)},'--json'];
await import(${JSON.stringify(new URL("../../bin/crdd-server.ts", import.meta.url).href)});assert.equal(calls,0);assert.equal(process.exitCode,64);`,
      encoding: "utf8",
      windowsHide: true,
      timeout: 10_000,
    });
    assert.equal(result.error, undefined);
    assert.equal(result.signal, null);
    assert.equal(result.status, 64, result.stderr);
    assert.equal(
      JSON.parse(result.stdout).reason,
      args.length === 1
        ? "doctor_arguments_invalid"
        : "doctor_arguments_invalid",
    );
  }
});

/**
 * 公開Capability表示はLocal Personalの成立済み入口だけを返すを検証する。
 *
 * @responsibility 公開Capability表示はLocal Personalの成立済み入口だけを返すの合否判定を所有する。
 * @trace PRL-IT-012
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 公開Capability表示はLocal Personalの成立済み入口だけを返すの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary PRL-IT-012=Direct Boundary: crdd-server Test Source→管理CLI
 */
test("公開Capability表示はLocal Personalの成立済み入口だけを返す", () => {
  const result = spawnSync(
    process.execPath,
    [serverExecutable, "capabilities", "--json"],
    { encoding: "utf8", windowsHide: true },
  );
  assert.equal(result.status, 0, result.stderr);
  const value = JSON.parse(result.stdout);
  assert.deepEqual(Object.keys(value).sort(), [
    "commands",
    "executionAuthorityIssued",
    "operations",
    "profile",
  ]);
  assert.equal(value.profile, "local_personal");
  assert.equal(value.executionAuthorityIssued, false);
  assert.deepEqual(value.operations, [
    "diagnoseEnvironment",
    "recoverExecution",
    "readRecovery",
    "restartDockerForRecovery",
    "repairDockerRuntime",
    "retainRepair",
    "getAuthenticationStatus",
    "authenticateProvider",
  ]);
  assert.deepEqual(
    value.commands.map((c: { invocation: string }) => c.invocation),
    [
      "doctor [--isolation] [--json]",
      "recovery resume <id> [--restart-docker] [--json]",
      "recovery finish-direct-initialization [--json]",
      "recovery inspect <id> [--json]",
      "maintenance repair [--retain <id>] [--json]",
      "auth status codex|claude [--json]",
      "auth login codex|claude",
      "capabilities --json",
    ],
  );
  for (const args of [[], ["--json", "--extra"]]) {
    const rejected = spawnSync(
      process.execPath,
      [serverExecutable, "capabilities", ...args],
      { encoding: "utf8", windowsHide: true },
    );
    assert.equal(rejected.status, 64, rejected.stderr);
    assert.equal(rejected.stdout, "");
    assert.match(rejected.stderr, /Usage: crdd-server capabilities --json/u);
  }
});

/**
 * template toolsのServer入口は管理サブコマンドへ同一Processで接続するを検証する。
 *
 * @responsibility template toolsのServer入口から管理サブコマンドへ接続することの合否判定を所有する。
 * @trace PRL-IT-012
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus template toolsのServer入口で能力表示を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary PRL-IT-012=Direct Boundary: crdd-server Test Source→管理CLI
 */
test("template toolsのServer入口は管理サブコマンドへ同一Processで接続する", () => {
  const result = spawnSync(
    process.execPath,
    [publicServerLauncher, "capabilities", "--json"],
    { encoding: "utf8", windowsHide: true },
  );
  assert.equal(result.status, 0, result.stderr);
  const development = spawnSync(
    process.execPath,
    [serverExecutable, "capabilities", "--json"],
    { encoding: "utf8", windowsHide: true },
  );
  assert.equal(development.status, 0, development.stderr);
  assert.deepEqual(JSON.parse(result.stdout), JSON.parse(development.stdout));
});

/**
 * 未知のcommandと不正な復旧引数の拒否を検証する。
 *
 * @responsibility 未知のcommandと、現行commandの不正入力を区別して拒否する。
 * @trace PRL-IT-012
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 未知のcommandと、不正な引数を持つ現行の復旧commandを起動する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary PRL-IT-012=Direct Boundary: crdd-server Test Source→管理CLI
 */
test("未知のcommandと不正な復旧引数を拒否する", () => {
  const unknown = spawnSync(
    process.execPath,
    [serverExecutable, "unknown-command", "--json"],
    { encoding: "utf8", windowsHide: true },
  );
  // 管理サブコマンド以外の語はServerの起動オプションとして拒否される。
  assert.equal(unknown.status, 64);
  assert.equal(unknown.stdout, "");
  assert.match(unknown.stderr, /使い方: crdd-server/u);
  for (const args of [
    ["recovery", "resume", "invalid", "--restart-docker"],
    ["maintenance", "repair", "--retain", "invalid"],
  ]) {
    const rejected = spawnSync(
      process.execPath,
      [serverExecutable, ...args, "--json"],
      {
        encoding: "utf8",
        windowsHide: true,
      },
    );
    assert.equal(rejected.status, 64, rejected.stderr);
    assert.equal(
      JSON.parse(rejected.stdout).reason,
      "doctor_arguments_invalid",
    );
  }
});

/**
 * helpは能力一覧と同じ管理commandだけを案内する。
 *
 * @responsibility help の案内が能力一覧（閉じた集合）と一致し、それ以外のcommandを案内しないことを確認する。
 * @trace PRL-IT-012
 * @precondition 実binを子Processで起動する。
 * @stimulus help と capabilities --json を実行する。
 * @observation help の案内行と能力一覧のcommand。
 * @oracle 案内行の集合と能力一覧のinvocationの集合が一致する。
 * @cleanup 子Process終了。
 * @boundary PRL-IT-012=Direct Boundary: crdd-server Test Source→管理CLI
 */
test("helpは能力一覧と同じ管理commandだけを案内する", () => {
  const help = spawnSync(process.execPath, [serverExecutable, "help"], {
    encoding: "utf8",
    windowsHide: true,
  });
  assert.equal(help.status, 0, help.stderr);
  const capabilities = spawnSync(
    process.execPath,
    [serverExecutable, "capabilities", "--json"],
    { encoding: "utf8", windowsHide: true },
  );
  assert.equal(capabilities.status, 0, capabilities.stderr);
  const listed = help.stdout
    .split(/\r?\n/u)
    .filter((line) => line.startsWith("  crdd-server "))
    .map((line) => line.slice("  crdd-server ".length));
  assert.deepEqual(
    listed,
    JSON.parse(capabilities.stdout).commands.map(
      (c: { invocation: string }) => c.invocation,
    ),
  );
});

/**
 * 未登録のcommandは、標準入力を読む前に使い方の表示で拒否する。
 * @responsibility 公開入口（binと配布入口）が未登録のcommandを受付前に止めることを確認する。
 * @trace PRL-IT-012
 * @precondition 不正なJSONを標準入力に置く。
 * @stimulus 未登録のcommandと、標準入力から要求を読む形の引数を渡す。
 * @observation 終了値・標準出力・標準エラー。
 * @oracle 64、標準出力なし、使い方の表示（標準入力の解析の理由を出さない）。
 * @cleanup 子Process終了。
 * @boundary PRL-IT-012=Direct Boundary: crdd-server Test Source→管理CLI
 */
test("未登録のcommandは公開入口で標準入力を解析する前に拒否する", () => {
  for (const executable of [serverExecutable, publicServerLauncher]) {
    const child = spawnSync(
      process.execPath,
      [executable, "unregistered-fixture", "--request-stdin", "--json"],
      {
        input: "{",
        encoding: "utf8",
        windowsHide: true,
        timeout: 15000,
      },
    );
    assert.equal(child.error, undefined);
    assert.equal(child.status, 64, child.stderr);
    assert.equal(child.stdout, "");
    assert.match(child.stderr, /使い方: crdd-server/u);
  }
});

/**
 * CLI取消latchは重複signalを同じPromiseと一つのobserverへ収束するを検証する。
 *
 * @responsibility CLI取消latchは重複signalを同じPromiseと一つのobserverへ収束するの合否判定を所有する。
 * @trace ERB-IT-003
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus CLI取消latchは重複signalを同じPromiseと一つのobserverへ収束するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary ERB-IT-003=Direct Boundary: crdd-server Test Source→管理CLI
 */
test("CLI取消latchは重複signalを同じPromiseと一つのobserverへ収束する", async () => {
  let cancelEffects = 0;
  const receipt = Object.freeze({ status: "requested" });
  const latch = createCliCancellationLatch(() => {
    cancelEffects += 1;
    return Promise.resolve(receipt);
  });
  const first = latch.request();
  const duplicate = latch.request();
  assert.strictEqual(duplicate, first);
  assert.strictEqual(await first, receipt);
  assert.equal(cancelEffects, 1);
  assert.equal(latch.observerCount(), 1);
});

/**
 * CLI取消latchは同期throwと非同期rejectを未処理rejectionへ流さないを検証する。
 *
 * @responsibility CLI取消latchは同期throwと非同期rejectを未処理rejectionへ流さないの合否判定を所有する。
 * @trace ERB-IT-003
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus CLI取消latchは同期throwと非同期rejectを未処理rejectionへ流さないの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary ERB-IT-003=Direct Boundary: crdd-server Test Source→管理CLI
 */
test("CLI取消latchは同期throwと非同期rejectを未処理rejectionへ流さない", async () => {
  for (const requestCancellation of [
    () => {
      throw new Error("fixed_sync_throw");
    },
    () => Promise.reject(new Error("fixed_async_reject")),
  ]) {
    const latch = createCliCancellationLatch(requestCancellation);
    const observed = latch.request();
    assert.strictEqual(latch.request(), observed);
    await assert.rejects(observed);
    await new Promise<void>((resolve) => setImmediate(resolve));
    assert.equal(latch.observerCount(), 1);
  }
});

/**
 * CLI取消latchはnever receiptも重複Effectなしで保持するを検証する。
 *
 * @responsibility CLI取消latchはnever receiptも重複Effectなしで保持するの合否判定を所有する。
 * @trace ERB-IT-003
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus CLI取消latchはnever receiptも重複Effectなしで保持するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary ERB-IT-003=Direct Boundary: crdd-server Test Source→管理CLI
 */
test("CLI取消latchはnever receiptも重複Effectなしで保持する", () => {
  let cancelEffects = 0;
  const never = new Promise<never>(() => undefined);
  const latch = createCliCancellationLatch(() => {
    cancelEffects += 1;
    return never;
  });
  assert.strictEqual(latch.request(), never);
  assert.strictEqual(latch.request(), never);
  assert.equal(cancelEffects, 1);
  assert.equal(latch.observerCount(), 1);
});

/**
 * CLI signal bindingは同一listenerを両signalへ結合して冪等に解除するを検証する。
 *
 * @responsibility CLI signal bindingは同一listenerを両signalへ結合して冪等に解除するの合否判定を所有する。
 * @trace ERB-IT-003
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus CLI signal bindingは同一listenerを両signalへ結合して冪等に解除するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary ERB-IT-003=Direct Boundary: crdd-server Test Source→管理CLI
 */
test("CLI signal bindingは同一listenerを両signalへ結合して冪等に解除する", () => {
  const emitter = new EventEmitter();
  const registrations: Array<readonly [string, () => void]> = [];
  const removals: Array<readonly [string, () => void]> = [];
  let cancellationEffects = 0;
  const binding = bindCliCancellationSignalsToSource(
    {
      on: (signal, listener) => {
        registrations.push([signal, listener]);
        emitter.on(signal, listener);
      },
      removeListener: (signal, listener) => {
        removals.push([signal, listener]);
        emitter.removeListener(signal, listener);
      },
    },
    () => {
      cancellationEffects += 1;
      return Promise.resolve();
    },
  );
  assert.equal(binding.status, "bound");
  assert.equal(registrations.length, 2);
  assert.strictEqual(registrations[0]?.[1], registrations[1]?.[1]);
  emitter.emit("SIGINT");
  emitter.emit("SIGTERM");
  assert.equal(cancellationEffects, 1);
  assert.equal(binding.cancellation.observerCount(), 1);
  assert.deepEqual(binding.unbind(), {
    status: "released",
    failedSignals: [],
  });
  assert.equal(removals.length, 2);
  assert.strictEqual(removals[0]?.[1], registrations[0]?.[1]);
  assert.strictEqual(removals[1]?.[1], registrations[0]?.[1]);
  assert.deepEqual(binding.unbind(), {
    status: "released",
    failedSignals: [],
  });
  assert.equal(removals.length, 2);
  emitter.emit("SIGINT");
  emitter.emit("SIGTERM");
  assert.equal(cancellationEffects, 1);
});

/**
 * CLI signal bindingは登録中signalも単一取消Effectへ収束するを検証する。
 *
 * @responsibility CLI signal bindingは登録中signalも単一取消Effectへ収束するの合否判定を所有する。
 * @trace ERB-IT-003
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus CLI signal bindingは登録中signalも単一取消Effectへ収束するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary ERB-IT-003=Direct Boundary: crdd-server Test Source→管理CLI
 */
test("CLI signal bindingは登録中signalも単一取消Effectへ収束する", () => {
  let cancellationEffects = 0;
  let firstListener: (() => void) | null = null;
  const binding = bindCliCancellationSignalsToSource(
    {
      on: (signal, listener) => {
        if (signal === "SIGINT") {
          firstListener = listener;
          listener();
        } else {
          assert.strictEqual(listener, firstListener);
          listener();
        }
      },
      removeListener: () => undefined,
    },
    () => {
      cancellationEffects += 1;
      return Promise.resolve();
    },
  );
  assert.equal(binding.status, "bound");
  assert.equal(cancellationEffects, 1);
  assert.equal(binding.cancellation.observerCount(), 1);
  assert.equal(binding.unbind().status, "released");
});

/**
 * CLI signal bindingは各登録失敗を取消と登録済みlistenerのrollbackへ閉じるを検証する。
 *
 * @responsibility CLI signal bindingは各登録失敗を取消と登録済みlistenerのrollbackへ閉じるの合否判定を所有する。
 * @trace ERB-IT-003
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus CLI signal bindingは各登録失敗を取消と登録済みlistenerのrollbackへ閉じるの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary ERB-IT-003=Direct Boundary: crdd-server Test Source→管理CLI
 */
test("CLI signal bindingは各登録失敗を取消と登録済みlistenerのrollbackへ閉じる", () => {
  for (const failAt of [1, 2]) {
    const removals: string[] = [];
    let registrations = 0;
    let cancellationEffects = 0;
    const binding = bindCliCancellationSignalsToSource(
      {
        on: () => {
          registrations += 1;
          if (registrations === failAt) throw new Error("fixed_bind_failure");
        },
        removeListener: (signal) => removals.push(signal),
      },
      () => {
        cancellationEffects += 1;
        return Promise.resolve();
      },
    );
    assert.equal(binding.status, "binding_failed");
    assert.equal(cancellationEffects, 1);
    assert.equal(binding.cancellation.observerCount(), 1);
    assert.deepEqual(removals, failAt === 1 ? [] : ["SIGINT"]);
    assert.equal(binding.unbind().status, "released");
  }
});

/**
 * CLI signal bindingはrollback・解除の片側失敗でも全signalを試行し非成功を保持するを検証する。
 *
 * @responsibility CLI signal bindingはrollback・解除の片側失敗でも全signalを試行し非成功を保持するの合否判定を所有する。
 * @trace ERB-IT-003
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus CLI signal bindingはrollback・解除の片側失敗でも全signalを試行し非成功を保持するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary ERB-IT-003=Direct Boundary: crdd-server Test Source→管理CLI
 */
test("CLI signal bindingはrollback・解除の片側失敗でも全signalを試行し非成功を保持する", () => {
  const rollbackAttempts: string[] = [];
  let registrations = 0;
  const failedBinding = bindCliCancellationSignalsToSource(
    {
      on: () => {
        registrations += 1;
        if (registrations === 2) throw new Error("fixed_second_bind_failure");
      },
      removeListener: (signal) => {
        rollbackAttempts.push(signal);
        throw new Error("fixed_rollback_failure");
      },
    },
    () => Promise.resolve(),
  );
  assert.equal(failedBinding.status, "binding_failed");
  assert.deepEqual(rollbackAttempts, ["SIGINT"]);
  assert.equal(failedBinding.unbind().status, "failed");
  assert.deepEqual(rollbackAttempts, ["SIGINT", "SIGINT"]);

  const releaseAttempts: string[] = [];
  const bound = bindCliCancellationSignalsToSource(
    {
      on: () => undefined,
      removeListener: (signal) => {
        releaseAttempts.push(signal);
        if (signal === "SIGINT") throw new Error("fixed_release_failure");
      },
    },
    () => Promise.resolve(),
  );
  assert.equal(bound.unbind().status, "failed");
  assert.deepEqual(releaseAttempts, ["SIGINT", "SIGTERM"]);
  assert.equal(bound.unbind().status, "failed");
  assert.deepEqual(releaseAttempts, ["SIGINT", "SIGTERM"]);
});

/**
 * CLI相当のvoid取消はstrict独立Processで未処理rejectionを作らないを検証する。
 *
 * @responsibility CLI相当のvoid取消はstrict独立Processで未処理rejectionを作らないの合否判定を所有する。
 * @trace ERB-IT-003
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus CLI相当のvoid取消はstrict独立Processで未処理rejectionを作らないの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary ERB-IT-003=Direct Boundary: crdd-server Test Source→管理CLI
 */
test("CLI相当のvoid取消はstrict独立Processで未処理rejectionを作らない", () => {
  const fixture = path.join(
    import.meta.dirname,
    "..",
    "fixtures",
    "task-cli-cancellation-strict-probe.ts",
  );
  for (const scenario of ["sync_throw", "async_reject", "malformed", "never"]) {
    const child = spawnSync(
      process.execPath,
      ["--unhandled-rejections=strict", fixture, scenario],
      {
        cwd: path.resolve(import.meta.dirname, "../.."),
        encoding: "utf8",
        timeout: 10_000,
      },
    );
    assert.equal(child.error, undefined, scenario);
    assert.equal(child.status, 0, `${scenario}: ${child.stderr}`);
    assert.equal(child.signal, null, scenario);
    assert.equal(child.stderr, "", scenario);
    const lines = child.stdout.trimEnd().split("\n");
    assert.equal(lines.length, 1, scenario);
    assert.deepEqual(JSON.parse(lines[0] ?? "null"), {
      scenario,
      cancellationEffects: 1,
      observerCount: 1,
      sigintListeners: 0,
      sigtermListeners: 0,
      outputCount: 1,
    });
  }
});

/** 元のObjective終端回復を公開CLIの別Processから照会する。 @trace ERB-IT-004 */
test("回復CLIは最後のAttemptではなく元のObjectiveの終端を照会する", async (t) => {
  const { path: root, cleanup } = createRepositoryTestDirectory(
    "objective-end-recovery-",
  );
  t.after(cleanup);
  const emptyConfig = path.join(root, ".fixture-gitconfig");
  fs.writeFileSync(emptyConfig, "");
  const env = {
    ...Object.fromEntries(
      Object.entries(process.env).filter(([name]) => !/^git_/iu.test(name)),
    ),
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_CONFIG_GLOBAL: emptyConfig,
  };
  execFileSync("git", ["init", "--quiet", "--template="], {
    cwd: root,
    env,
    windowsHide: true,
  });
  let current = true;
  const access = {
    root: { directory: root },
    principalId: "fixture",
    revalidate: () => current,
  };
  assert.equal(prepareFixtureWorkStorage(access).status, "ready");
  const workspaceId = "direct";
  const objectiveCreated = createAuthorizedWorkDefinition(
    access,
    {
      kind: "objective",
      title: "確認するObjective",
      definition: { purpose: "確認", acceptanceCriteria: ["確認"] },
    },
    () => true,
  );
  assert.equal(objectiveCreated.status, "created");
  const objectiveId = objectiveCreated.id;
  const taskCreated = createAuthorizedWorkDefinition(
    access,
    {
      kind: "task",
      title: "確認するTask",
      objectiveId,
      definition: {
        instruction: "合成試験",
        acceptanceCriteria: ["確認"],
        allowedPaths: ["result.txt"],
        readPaths: [],
      },
    },
    () => true,
  );
  assert.equal(taskCreated.status, "created");
  const taskId = taskCreated.id;
  const admitted = admitAuthorizedWorkAttempt(
    access,
    {
      requester: { kind: "local", principalId: access.principalId },
      kind: "objective",
      objectiveId,
      workspaceId,
    },
    () => true,
  );
  assert.equal(admitted.status, "queued");
  const first = { taskId, attemptId: admitted.attemptId };
  const handoff = await prepareAuthorizedWorkHandoff(
    { ...access, confirmWorkspace: () => true },
    workspaceId,
    first,
  );
  assert.equal(handoff.status, "prepared");
  assert.equal(
    handoff.settle({ cleanup: "confirmed", outcome: "completed" }).status,
    "settled",
  );
  const area = path.join(root, ".crdd");
  const remove = fs.rmSync;
  const fault = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      remove(...args);
      if (
        typeof args[0] === "string" &&
        path.dirname(args[0]) === path.join(area, "lock") &&
        path.basename(args[0]).startsWith("execution-model.dispatch.")
      )
        current = false;
    },
  );
  try {
    assert.deepEqual(
      advanceAuthorizedWorkObjective(
        access,
        { objectiveId, workspaceId, first },
        { ...first, launchGeneration: handoff.launch.reference.generation },
      ),
      { status: "unconfirmed" },
    );
  } finally {
    fault.mock.restore();
  }
  const directory = path.join(area, "recovery");
  const files = fs.readdirSync(directory);
  assert.equal(files.length, 1);
  const [file] = files;
  assert.ok(file);
  const digest = /^work-write\.o-.*\.([a-f0-9]{64})\.json$/u.exec(file)?.[1];
  assert.ok(digest);
  const id = `work-write.${digest}`;
  const before = fs.readFileSync(path.join(directory, file));
  const cli = fileURLToPath(
    new URL("../../bin/crdd-server.ts", import.meta.url),
  );
  const observation = childProcess.spawnSync(
    process.execPath,
    [cli, "recovery", "inspect", id, "--json"],
    { cwd: root, env, encoding: "utf8", windowsHide: true, timeout: 20_000 },
  );
  assert.equal(observation.status, 0, observation.stderr);
  const result = JSON.parse(observation.stdout);
  assert.equal(result.observationState, "recorded");
  assert.deepEqual(result.record, {
    kind: "work_write",
    lockCount: 0,
    gitIgnoreRecoveryRequired: false,
    objectiveControl: { objectiveId, workspaceId, intendedState: "ended" },
  });
  assert.deepEqual(fs.readFileSync(path.join(directory, file)), before);
});

/** 別Processで既に書かれたDirectの空Queueだけを回復する。 @trace ERB-IT-004 */
test("別プロセスの回復CLIは内容が確定したDirectの初期化だけを完了する", (t) => {
  const { path: root, cleanup } = createRepositoryTestDirectory(
    "direct-init-recovery-",
  );
  t.after(cleanup);
  execFileSync("git", ["init", "--quiet", "--template="], {
    cwd: root,
    windowsHide: true,
  });
  const area = path.join(root, ".crdd");
  const cli = fileURLToPath(
    new URL("../../bin/crdd-server.ts", import.meta.url),
  );
  const finish = (cwd = root, preload: readonly string[] = []) =>
    childProcess.spawnSync(
      process.execPath,
      [...preload, cli, "recovery", "finish-direct-initialization", "--json"],
      { cwd, encoding: "utf8", windowsHide: true, timeout: 20_000 },
    );
  assert.equal(finish().status, 2);
  assert.equal(fs.existsSync(area), false);
  fs.mkdirSync(area, { recursive: true });
  assert.equal(finish().status, 2);
  assert.deepEqual(fs.readdirSync(area), []);
  const direct = path.join(area, "workspaces", "direct");
  const pending = `${direct}.pending`;
  const authority = {
    root: { directory: root },
    principalId: "fixture",
    revalidate: () => true,
  };
  const rename = fs.renameSync;
  const failure = t.mock.method(
    fs,
    "renameSync",
    (...[from, to]: Parameters<typeof rename>) => {
      if (from === pending && to === direct)
        throw Error("test_directory_publication_interrupted");
      return rename(from, to);
    },
  );
  try {
    assert.equal(prepareFixtureWorkStorage(authority).status, "unconfirmed");
  } finally {
    failure.mock.restore();
  }
  assert.notEqual(prepareFixtureWorkStorage(authority).status, "ready");
  const pendingQueue = path.join(pending, "queue.json");
  const bytes = fs.readFileSync(pendingQueue);
  const unknown = path.join(area, "works", "unknown");
  fs.writeFileSync(unknown, "preserve");
  assert.equal(finish().status, 2);
  assert.equal(fs.readFileSync(unknown, "utf8"), "preserve");
  assert.deepEqual(fs.readFileSync(pendingQueue), bytes);
  fs.unlinkSync(unknown);
  const lockDirectory = path.join(area, "lock");
  const held = acquireLock({
    directory: lockDirectory,
    name: "execution-model.state.lock",
    identity: "direct-initialization-fixture",
  });
  assert.equal(held.status, "acquired");
  try {
    assert.equal(finish().status, 2);
    assert.equal(held.lock.assertLive(), true);
    assert.equal(fs.existsSync(direct), false);
    assert.deepEqual(fs.readFileSync(pendingQueue), bytes);
  } finally {
    assert.equal(held.lock.release(), true);
  }
  const extra = path.join(pending, "unknown");
  fs.writeFileSync(extra, "preserve");
  const refused = finish();
  assert.equal(refused.status, 2, refused.stderr);
  assert.equal(JSON.parse(refused.stdout).status, "blocked");
  assert.equal(fs.readFileSync(extra, "utf8"), "preserve");
  assert.equal(fs.existsSync(direct), false);
  assert.deepEqual(fs.readFileSync(pendingQueue), bytes);
  const lockFile = path.join(lockDirectory, "execution-model.state.lock");
  const refuseRelease = `import fs from "node:fs";
    const rm = fs.rmSync;
    fs.rmSync = (target, ...args) => {
      if (target === ${JSON.stringify(lockFile)}) throw Error("fixture release interruption");
      return rm(target, ...args);
    };`;
  const uncertain = finish(root, [
    "--import",
    `data:text/javascript,${encodeURIComponent(refuseRelease)}`,
  ]);
  assert.equal(uncertain.status, 2, uncertain.stderr);
  const retained = fs.readFileSync(lockFile);
  assert.deepEqual(JSON.parse(uncertain.stdout), {
    status: "unconfirmed",
    reason: "direct_initialization_unconfirmed",
    lockGeneration: JSON.parse(retained.toString()).generation,
    cliCleanupConfirmed: true,
  });
  assert.equal(finish().status, 2);
  assert.deepEqual(fs.readFileSync(lockFile), retained);
  assert.deepEqual(fs.readFileSync(pendingQueue), bytes);
  fs.unlinkSync(lockFile);
  fs.unlinkSync(extra);

  const recovery = path.join(area, "recovery");
  fs.writeFileSync(recovery, "preserve unexpected data");
  assert.equal(finish().status, 2);
  assert.equal(fs.readFileSync(recovery, "utf8"), "preserve unexpected data");
  assert.equal(fs.existsSync(direct), false);
  fs.unlinkSync(recovery);

  // 空の子領域はひな型と同じく初回の途中として許す。定義の記録が残る場合だけ止める。
  for (const name of ["tasks", "objectives"]) {
    const published = path.join(area, "works", name);
    const record = path.join(
      published,
      "00000000-0000-4000-8000-000000000001.json",
    );
    fs.mkdirSync(published);
    fs.writeFileSync(record, "preserve");
    try {
      assert.equal(finish().status, 2);
      assert.equal(fs.readFileSync(record, "utf8"), "preserve");
      assert.equal(fs.existsSync(direct), false);
      assert.deepEqual(fs.readFileSync(pendingQueue), bytes);
    } finally {
      fs.rmSync(published, { recursive: true });
    }
  }

  const recovered = finish();
  assert.equal(recovered.status, 0, recovered.stderr || recovered.stdout);
  assert.deepEqual(JSON.parse(recovered.stdout), {
    status: "recovered",
    reason: "direct_initialization_recovered",
    cliCleanupConfirmed: true,
  });
  assert.equal(fs.existsSync(pending), false);
  const queue = path.join(direct, "queue.json");
  assert.deepEqual(fs.readFileSync(queue), bytes);
  assert.equal(prepareFixtureWorkStorage(authority).status, "ready");
  assert.equal(finish().status, 2);
  assert.deepEqual(fs.readFileSync(queue), bytes);

  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd: root, windowsHide: true, stdio: "pipe" });
  git(
    "-c",
    "user.name=CRDD Test",
    "-c",
    "user.email=test@example.invalid",
    "commit",
    "--quiet",
    "--allow-empty",
    "-m",
    "linked fixture",
  );
  const linked = path.join(root, "linked");
  git("worktree", "add", "--quiet", "--detach", linked);
  const linkedArea = path.join(linked, ".crdd");
  const linkedPending = path.join(linkedArea, "workspaces", "direct.pending");
  for (const directory of [
    linkedPending,
    path.join(linkedArea, "works"),
    path.join(linkedArea, "lock"),
  ])
    fs.mkdirSync(directory, { recursive: true });
  fs.writeFileSync(path.join(linkedPending, "queue.json"), bytes);
  const linkedResult = finish(linked);
  assert.equal(linkedResult.status, 2, linkedResult.stderr);
  assert.equal(JSON.parse(linkedResult.stdout).status, "blocked");
  assert.deepEqual(fs.readdirSync(path.dirname(linkedPending)), [
    "direct.pending",
  ]);
  assert.deepEqual(
    fs.readFileSync(path.join(linkedPending, "queue.json")),
    bytes,
  );
});

/**
 * Doctor診断失敗は理由コードだけを公開するを検証する。
 *
 * @responsibility Doctor診断失敗は理由コードだけを公開するの合否判定を所有する。
 * @trace PRL-IT-012
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus Doctor診断失敗は理由コードだけを公開するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary PRL-IT-012=Direct Boundary: crdd-server Test Source→管理CLI
 */
test("Doctor診断失敗は理由コードだけを公開する", () => {
  const rendered = renderDoctorCommandFailure(
    new Error("provider_discovery_failed"),
  );
  assert.equal(rendered.exitCode, 2);
  assert.deepEqual(JSON.parse(rendered.json), {
    status: "blocked",
    reason: "provider_discovery_failed",
  });
  assert.equal(rendered.human.includes("provider_discovery_failed"), true);
});

/**
 * 診断失敗の表示はCoordinatorの分類結果だけから回復参照を出す。
 * @responsibility 分類された元エラーだけが回復参照を表示し、開示不可・未分類では参照も原因本文も出さないことを確認する。
 * @trace PRL-IT-012
 * @trace ERB-IT-003
 * @precondition 新しいNode子で、Coordinatorの公開入口の分類だけを固定の代役にする。
 * @stimulus 分類済み・開示不可・未分類のErrorをCLI表示へ渡す。
 * @observation JSON・人向け表示と終了値。
 * @oracle 分類済みは手動回復の案内と回復参照、開示不可は参照なし、未分類は理由コードだけを返す。
 * @cleanup spawnSyncが同じ子の終了を待つ。外部資源は取得しない。
 * @boundary PRL-IT-012=Direct Boundary: 管理CLIの診断失敗表示。分類そのものはCoordinatorの試験が所有する。
 */
test("診断失敗の表示はCoordinatorの分類結果だけから回復参照を出す", () => {
  const coordinator = import.meta.resolve("@qual-lab/crdd-coordinator");
  const report = new URL("../../src/cli/admin.ts", import.meta.url).href;
  const parentCoverage = process.env.NODE_V8_COVERAGE;
  const result = spawnSync(
    process.execPath,
    [
      "--experimental-test-module-mocks",
      "--input-type=module",
      "-e",
      `
import assert from "node:assert/strict";
import { mock } from "node:test";
const recoveryId = "host-operation.OP-123456";
const disclosed = new Error("doctor_operation_initialization_cleanup_unknown", { cause: new Error("private failure detail") });
const hidden = new Error("doctor_operation_initialization_cleanup_unknown");
const actual = await import(${JSON.stringify(coordinator)});
mock.module(${JSON.stringify(coordinator)}, { namedExports: {
  ...actual,
  classifyDoctorOperationInitializationFailure: (error) =>
    error === disclosed || error === hidden
      ? Object.freeze({ reason: "doctor_operation_initialization_cleanup_unknown",
          manualRecoveryRequired: true, hostRecoveryId: error === disclosed ? recoveryId : null })
      : null,
} });
const report = await import(${JSON.stringify(report)});
const shown = report.renderDoctorCommandFailure(disclosed);
assert.equal(shown.exitCode, 2);
assert.deepEqual(JSON.parse(shown.json), { status: "blocked",
  reason: "doctor_operation_initialization_cleanup_unknown",
  manualRecoveryRequired: true, hostRecoveryId: recoveryId });
assert.ok(shown.human.includes(recoveryId));
assert.match(shown.human, /手動回復が必要/);
for (const text of [shown.json, shown.human])
  assert.equal(text.includes("private failure detail"), false);
const withheld = report.renderDoctorCommandFailure(hidden);
assert.equal(withheld.exitCode, 2);
assert.deepEqual(JSON.parse(withheld.json), { status: "blocked",
  reason: "doctor_operation_initialization_cleanup_unknown",
  manualRecoveryRequired: true, hostRecoveryId: null });
assert.match(withheld.human, /手動回復が必要/);
assert.equal(withheld.human.includes(recoveryId), false);
const copy = report.renderDoctorCommandFailure(new Error(disclosed.message));
assert.equal(copy.exitCode, 2);
assert.deepEqual(JSON.parse(copy.json), { status: "blocked",
  reason: "doctor_operation_initialization_cleanup_unknown" });
assert.equal(copy.human.includes(recoveryId), false);
`,
    ],
    {
      encoding: "utf8",
      windowsHide: true,
      timeout: 15_000,
      // 模擬Moduleの評価を製品Sourceの計測には混ぜない。
      env: { ...process.env, NODE_V8_COVERAGE: "" },
    },
  );
  assert.equal(process.env.NODE_V8_COVERAGE, parentCoverage);
  assert.equal(result.error, undefined);
  assert.equal(result.signal, null);
  assert.equal(result.status, 0, result.stderr);
});

/**
 * bin・Package export・配布入口に同じ入力検査を適用する。
 * @responsibility crdd-serverの三つの入口で不正引数と未知コマンドを同じく拒否することを確認する。
 * @trace PRL-IT-012
 * @precondition 合成の不正引数とredirectされた標準入出力だけを使う。
 * @stimulus 三公開入口へTaskの不正引数と未知コマンドを渡す。
 * @observation 終了値と、標準出力を伴わない固定拒否理由。
 * @oracle すべての入口が同じ使い方の表示で実行前に拒否する。
 * @cleanup 子Process終了を待つ。保存・認証・外部AI・Dockerなし。
 * @boundary 実NodeのPackage解決と公開CLI受付。
 */
test("三つの公開CLI入口はTaskの不正引数と未知コマンドを同じ理由で拒否する", () => {
  const packageRoot = path.join(repositoryRoot, "40_Develop/crdd-server");
  const bin = path.join(packageRoot, "bin/crdd-server.ts");
  const template = path.join(repositoryRoot, "template/tools/crdd-server.ts");
  // 未知の語は管理サブコマンドでも起動オプションでもなく、Serverの使い方で拒否する。
  for (const entry of ["bin", "template", "package"] as const) {
    for (const [args, reason] of [
      [["unsupported", "--json"], "使い方: crdd-server"],
    ] as const) {
      const invocation =
        entry === "package"
          ? [
              "--input-type=module",
              "-e",
              `process.argv=[process.execPath,${JSON.stringify(bin)},...${JSON.stringify(args)}];await import("@qual-lab/crdd-server/cli");`,
            ]
          : [entry === "bin" ? bin : template, ...args];
      const result = spawnSync(process.execPath, invocation, {
        cwd: packageRoot,
        input: "",
        encoding: "utf8",
        timeout: 15_000,
        windowsHide: true,
      });
      assert.equal(result.error, undefined);
      assert.equal(
        result.status,
        64,
        `${entry}/${args.join(" ")}: ${result.stderr}`,
      );
      assert.equal(result.stdout, "");
      assert.ok(result.stderr.includes(reason), result.stderr);
    }
  }
});

/**
 * 認証CLIの取消の解除が確認できなくても一次結果を保持する。
 * @responsibility 解除の非成立を副次失敗に閉じ、元の理由と回復参照を消さないことを、公開CLI入口から確認する。
 * @trace PRL-IT-012
 * @precondition 子Processで、Coordinatorの公開入口の認証照会だけを固定結果の代役にし、Processの取消の登録解除を失敗させる。
 * @stimulus 管理CLIの公開入口で `auth status codex --json` を一回実行する。
 * @observation 標準出力の一件JSON、元のfield、終了値と照会の呼出し回数。
 * @oracle 一次reason・回復参照・下位の清掃を保持し、cliCleanupConfirmed=falseで終了2。照会は一回だけで再送しない。
 * @cleanup 子Process終了。実AI・認証・Docker・保存なし。
 * @boundary PRL-IT-012=Related 2 Blocks: CLI→Coordinatorの公開API（代役）→CLIの解除。
 */
test("認証は取消の解除を確認できなくても一次結果と回復参照を保持する", () => {
  const api = import.meta.resolve("@qual-lab/crdd-coordinator");
  const command = pathToFileURL(
    path.join(repositoryRoot, "40_Develop/crdd-server/src/cli/admin.ts"),
  ).href;
  const script = `import {mock} from "node:test";
const actual=await import(${JSON.stringify(api)});
let calls=0;
const result={status:"blocked",reason:"primary_fixture_failure",recoveryId:"same-exact-fixture-id",cleanupConfirmed:false,manualRecoveryRequired:true,recoveryIds:["same-exact-fixture-id"],effectState:"unknown"};
mock.module(${JSON.stringify(api)},{namedExports:{...actual,
  getAuthenticationStatus:async(request,signal,settings)=>{calls++;
    if(request.provider!=="codex"||!(signal instanceof AbortSignal)||settings===undefined)throw Error("incorrect_authentication_binding");
    return result;},
  authenticateProvider:()=>{throw Error("unexpected_login");}}});
// 取消の登録は通常どおり行い、解除だけを失敗させる。
const remove=process.removeListener;
process.removeListener=function(name,...rest){if(name==="SIGINT"||name==="SIGTERM")throw Error("PRIVATE_DETAIL");return Reflect.apply(remove,this,[name,...rest]);};
const {runCoordinatorCommand}=await import(${JSON.stringify(command)});
await runCoordinatorCommand(["auth","status","codex","--json"]);
process.removeListener=remove;
if(calls!==1)throw Error("incorrect_call_count");`;
  const child = spawnSync(
    process.execPath,
    [
      "--experimental-test-module-mocks",
      "--disable-warning=ExperimentalWarning",
      "--input-type=module",
      "-e",
      script,
    ],
    {
      cwd: repositoryRoot,
      encoding: "utf8",
      windowsHide: true,
      timeout: 15000,
    },
  );
  assert.equal(child.status, 2, child.stderr);
  const result = JSON.parse(child.stdout);
  assert.equal(result.reason, "primary_fixture_failure");
  assert.equal(result.recoveryId, "same-exact-fixture-id");
  assert.deepEqual(result.recoveryIds, ["same-exact-fixture-id"]);
  assert.equal(result.cleanupConfirmed, false);
  assert.equal(result.manualRecoveryRequired, true);
  assert.equal(result.effectState, "unknown");
  assert.equal(result.cliCleanupConfirmed, false);
  assert.equal(
    result.cliReason,
    "provider_authentication_signal_release_failed",
  );
  assert.equal(child.stdout.trim().split("\n").length, 1);
  assert.match(child.stderr, /provider_authentication_signal_release_failed/u);
  assert.doesNotMatch(child.stdout + child.stderr, /PRIVATE_DETAIL/);
});

/**
 * 配布CLIから配送した業務入力が既存の不正入力境界で停止することを確認する。
 *
 * @responsibility 入口移管で標準入力の上限・UTF-8・JSONと終了コードが変わらないことを検査する。
 * @trace PRL-IT-012
 * @precondition 未署名Sourceを使い、実行要求として成立しない入力だけを渡す。
 * @stimulus 未対応Nodeを装い、管理操作を別子Processで呼ぶ。
 * @observation 終了コードと安全な公開reasonを取得する。
 * @oracle 未対応Nodeは配送前の終了64となり、管理操作へ進まない。
 * @cleanup 同期子Processは終了まで待ち、保存やDocker操作を発行しない。
 * @boundary PRL-IT-012=Related 2 Blocks: 配布CLI→業務CLI→共通入力Reader。
 */
test("配布CLIの上位配送は入力拒否契約を保持する", () => {
  const launcher = path.join(repositoryRoot, "template/tools/crdd-server.ts");
  // Node拒否は表示形式にかかわらず管理操作の前に停止する。旧Taskの実行入口はない。
  for (const args of [
    ["capabilities", "--json"],
    ["doctor", "--json"],
  ]) {
    const script = `Object.defineProperty(process.versions,"node",{value:"24.11.0"});process.argv=[process.execPath,${JSON.stringify(launcher)},...${JSON.stringify(args)}];await import(${JSON.stringify(pathToFileURL(launcher).href)});`;
    const result = spawnSync(
      process.execPath,
      ["--input-type=module", "-e", script],
      { encoding: "utf8", windowsHide: true, timeout: 15000 },
    );
    assert.equal(result.status, 64, result.stderr);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /coordinator_node_version_unsupported/u);
  }
});

/**
 * crdd-serverの管理CLIはCoordinatorの公開入口だけへ接続する。
 * @responsibility 管理CLIが診断・回復の実処理を所有せず、Coordinatorの内部Sourceを参照しないことを確認する。
 * @trace PRL-IT-012
 * @precondition 現Sourceを読取り可能である。
 * @stimulus 管理CLIのSourceのimportと関数所在を読む。
 * @observation import指定子と保存処理名の有無。
 * @oracle Coordinatorは公開Packageだけから読み、保存の実処理を持たない。
 * @cleanup N/A: Source読取りのみ。
 * @boundary PRL-IT-012=Direct Boundary: 管理CLIとCoordinatorの責務境界。
 */
test("管理CLIは引数受付と表示を所有し、Coordinatorの公開入口だけを使う", () => {
  const command = fs.readFileSync(
    path.join(repositoryRoot, "40_Develop/crdd-server/src/cli/admin.ts"),
    "utf8",
  );
  assert.match(command, /from "@qual-lab\/crdd-coordinator"/u);
  assert.doesNotMatch(command, /coordinator\/src\//u);
  assert.match(command, /classifyDoctorOperationInitializationFailure/u);
  // 未対応Nodeは管理操作の解釈より前に、検証済みの版判定で停止する。
  assert.match(
    command,
    /import \{ isSupportedNodeVersion \} from "\.\/node-version\.ts"/u,
  );
  assert.match(
    command,
    /if \(!isSupportedNodeVersion\(observation\.nodeVersion\)\)/u,
  );
});

/**
 * 管理CLIの回復照会・回復処理はCoordinatorの公開APIの結果を表示用に写像する。
 * @responsibility 回復結果を表示項目だけへ絞り、元の回復参照・取消listenerの解除・終了値を対応付け、照会結果を変えずに完了だけを終了値0にすることを確認する。
 * @trace ERB-IT-004
 * @trace PRL-IT-012
 * @precondition 自己生成Repositoryで、Coordinatorの公開入口の照会・回復だけを固定結果の代役にした管理CLIの子を起動する。
 * @stimulus 回復の三契約と現在の操作不明、照会の完了・観測不能を管理CLIへ渡す。
 * @observation 子の終了値、JSON出力、呼ばれた公開APIと回復参照。
 * @oracle 写像外の項目を出さず、回復参照を変えず、解除確認済みのrecoveredだけを終了値0にする。照会は結果をそのまま表示し、完了だけを0にする。
 * @cleanup 子Processの終了を待ち、自己生成Repositoryを削除する。
 * @boundary ERB-IT-004=Related 2 Blocks: 管理CLIの回復表示→Coordinatorの公開回復API（代役）。回復の事後条件はCoordinatorの試験が所有する。
 */
test("管理CLIは回復APIの結果を表示項目・元の回復参照・終了値へ写像する", (t) => {
  const { path: root, cleanup } = createRepositoryTestDirectory(
    "recovery-projection-",
  );
  t.after(cleanup);
  execFileSync("git", ["init", "--quiet", "--template="], {
    cwd: root,
    windowsHide: true,
  });
  const preload = pathToFileURL(
    path.join(
      import.meta.dirname,
      "..",
      "fixtures",
      "coordinator-recovery-double.ts",
    ),
  ).href;
  const run = (
    action: "resume" | "inspect",
    recoveryId: string,
    planned: Readonly<Record<string, unknown>>,
  ) => {
    const cli = spawnSync(
      process.execPath,
      [
        "--experimental-test-module-mocks",
        "--import",
        preload,
        serverExecutable,
        "recovery",
        action,
        recoveryId,
        "--json",
      ],
      {
        cwd: root,
        encoding: "utf8",
        windowsHide: true,
        timeout: 30_000,
        env: {
          ...process.env,
          CRDD_TEST_COORDINATOR_RECOVERY_RESULT: JSON.stringify(planned),
        },
      },
    );
    assert.equal(cli.error, undefined);
    assert.equal(cli.signal, null);
    const calls = cli.stderr.match(/^fixture_coordinator_call (.+)$/gmu) ?? [];
    assert.deepEqual(
      calls.map((line) =>
        JSON.parse(line.slice("fixture_coordinator_call ".length)),
      ),
      [
        {
          operation: action === "inspect" ? "readRecovery" : "recoverExecution",
          recoveryId,
        },
      ],
      cli.stderr,
    );
    return {
      code: cli.status,
      stdout: cli.stdout,
      result: JSON.parse(cli.stdout) as Record<string, unknown>,
    };
  };
  const dockerTask = "docker-task.11111111-2222-4333-8444-555555555555";
  const hostOperation = "host-operation.OP-123456";
  const privateValue = "fixture-private-lock-generation";
  for (const [recoveryId, planned, expectedStatus] of [
    [
      dockerTask,
      {
        status: "recovered",
        reason: "work_docker_task_recovered",
        recoveryId: dockerTask,
        workRecoveryId: `work-write.${"a".repeat(64)}`,
        hostCleanupCompleted: true,
        technicalRecoveryCompleted: true,
        taskRecoveryCompleted: true,
        lockGeneration: privateValue,
        record: { generation: privateValue },
      },
      "recovered",
    ],
    [
      dockerTask,
      {
        status: "recovered",
        reason: "work_docker_technical_recovered",
        recoveryId: dockerTask,
        hostCleanupCompleted: true,
        technicalRecoveryCompleted: true,
        taskRecoveryCompleted: false,
        taskRecoveryReason: "work_host_attempt_unconfirmed",
        lockGeneration: privateValue,
      },
      "recovered",
    ],
    [
      hostOperation,
      {
        status: "blocked",
        reason: "work_host_cleanup_unconfirmed",
        recoveryId: hostOperation,
        hostCleanupCompleted: false,
        technicalRecoveryCompleted: false,
        taskRecoveryCompleted: false,
        lockGeneration: privateValue,
      },
      "blocked",
    ],
    [
      dockerTask,
      {
        status: "blocked",
        reason: "work_docker_interruption_storage_unconfirmed",
        recoveryId: dockerTask,
        hostCleanupCompleted: false,
        technicalRecoveryCompleted: false,
        taskRecoveryCompleted: false,
        lockGeneration: privateValue,
      },
      "blocked",
    ],
    [
      hostOperation,
      {
        status: "blocked",
        reason: "coordinator_recovery_current_operation_unconfirmed",
        recoveryId: hostOperation,
        hostCleanupCompleted: false,
        lockGeneration: privateValue,
      },
      "blocked",
    ],
  ] as const) {
    const response = run("resume", recoveryId, planned);
    assert.equal(response.result.status, expectedStatus);
    assert.equal(response.stdout.includes(privateValue), false);
    for (const key of Object.keys(response.result))
      assert.ok(PROJECTED_RECOVERY_KEYS.has(key), key);
    for (const [key, value] of Object.entries(planned))
      if (PROJECTED_RECOVERY_KEYS.has(key))
        assert.deepEqual(response.result[key], value, key);
    assert.equal(response.result.recoveryId, recoveryId);
    assert.match(String(response.result.reason), /^[a-z0-9_]{1,160}$/u);
    assert.equal(response.result.cliCleanupConfirmed, true);
    assert.equal(response.result.cliCleanupReason, null);
    assert.equal(response.code, expectedStatus === "recovered" ? 0 : 2);
    assertProjectedRecovery(response, recoveryId);
  }
  for (const [planned, code] of [
    [
      {
        status: "completed",
        observationState: "recorded",
        recoveryId: dockerTask,
        reason: "recovery_recorded",
        record: { kind: "work_docker" },
        dispatch: { status: "missing" },
      },
      0,
    ],
    [
      {
        status: "blocked",
        observationState: "unknown",
        recoveryId: dockerTask,
        reason: "recovery_observation_unavailable",
        record: null,
      },
      2,
    ],
  ] as const) {
    const observed = run("inspect", dockerTask, planned);
    assert.equal(observed.code, code);
    assert.deepEqual(observed.result, planned);
  }
});
