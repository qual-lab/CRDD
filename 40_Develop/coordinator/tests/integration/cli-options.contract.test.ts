/**
 * coordinator:integration:cli-optionsの検証範囲を定義する。
 *
 * @packageDocumentation
 * @responsibility coordinator:integration:cli-optionsが所有する検証責務を実行する。
 * @trace PRL-IT-012
 * @trace ERB-IT-003
 * @level IT
 * @scope cli、options
 * @boundary PRL-IT-012=Related 2 Blocks: CLI・MCP Adapter→Coordinator Application Port→Core
 * @boundary ERB-IT-003=Direct Boundary: CLIの実private読取り本文→Reader故障注入。実Kernel・実CLI搬送は現在状態ITで別確認する。
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  parseDoctorArguments,
  renderDockerRecoveryDoctorReport,
} from "../../src/cli/command.ts";

import { assertPresent } from "../support/contract-assertions.ts";

const coordinatorExecutable = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../bin/coordinator.ts",
);

const publicCoordinatorLauncher = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../../template/tools/crdd-coordinator.ts",
);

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
 * @boundary PRL-IT-012=Direct Boundary: coordinator Test Source→対象契約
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
 * @boundary PRL-IT-012=Direct Boundary: coordinator Test Source→対象契約
 */
test("再起動結果はTask回復を成功へ混同せずcleanup不明を拒否する", () => {
  const base = {
    contract: "crdd-coordinator/docker-restart-for-recovery",
    status: "completed",
    reason: "docker_restart_settled",
    restartCompleted: true,
    taskRecoveryCompleted: false,
    cleanupConfirmed: true,
  };
  assert.equal(renderDockerRecoveryDoctorReport(base, true).exitCode, 0);
  assert.match(
    renderDockerRecoveryDoctorReport(base, false).stdout,
    /Taskの復旧・再実行は行っていません/u,
  );
  for (const patch of [
    { cleanupConfirmed: false },
    { restartCompleted: false },
    { taskRecoveryCompleted: true },
    { status: "blocked" },
  ]) {
    assert.equal(
      renderDockerRecoveryDoctorReport({ ...base, ...patch }, true).exitCode,
      2,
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
 * @boundary PRL-IT-012=Direct Boundary: coordinator Test Source→対象契約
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
 * @boundary PRL-IT-012=Direct Boundary: coordinator Test Source→対象契約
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
syncBuiltinESMExports();process.argv=[process.execPath,${JSON.stringify(coordinatorExecutable)},'doctor',...${JSON.stringify(args)},'--json'];
await import(${JSON.stringify(new URL("../../bin/coordinator.ts", import.meta.url).href)});assert.equal(calls,0);assert.equal(process.exitCode,64);`,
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
 * @boundary PRL-IT-012=Direct Boundary: coordinator Test Source→対象契約
 */
test("公開Capability表示はLocal Personalの成立済み入口だけを返す", () => {
  const result = spawnSync(
    process.execPath,
    [coordinatorExecutable, "capabilities", "--json"],
    { encoding: "utf8", windowsHide: true },
  );
  assert.equal(result.status, 0, result.stderr);
  const value = JSON.parse(result.stdout);
  assert.equal(value.contract, "crdd-coordinator/capabilities");
  assert.equal(value.contractRevision, 14);
  assert.equal(value.executionAuthorityIssued, false);
  assert.deepEqual(value.operations, [
    "queryActivity",
    "readRepositoryNetworkHosts",
    "diagnoseEnvironment",
    "recoverExecution",
    "readRecovery",
    "restartDockerForRecovery",
    "repairDockerRuntime",
    "retainRepair",
    "getAuthenticationStatus",
    "authenticateProvider",
  ]);
  assert.equal(value.operations.includes("getCapabilities"), false);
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
});

/**
 * template toolsの安定入口はCoordinator共通Launcherへ同一Processで接続するを検証する。
 *
 * @responsibility template toolsの安定入口はCoordinator共通Launcherへ同一Processで接続するの合否判定を所有する。
 * @trace PRL-IT-012
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus template toolsの安定入口はCoordinator共通Launcherへ同一Processで接続するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary PRL-IT-012=Direct Boundary: coordinator Test Source→対象契約
 */
test("template toolsの安定入口はCoordinator共通Launcherへ同一Processで接続する", () => {
  const result = spawnSync(
    process.execPath,
    [publicCoordinatorLauncher, "capabilities", "--json"],
    { encoding: "utf8", windowsHide: true },
  );
  assert.equal(result.status, 0, result.stderr);
  const output = JSON.parse(result.stdout);
  assert.equal(output.contract, "crdd-coordinator/capabilities");
  assert.equal(output.contractRevision, 14);
  assert.equal(
    output.commands.some(
      (entry: { command?: string }) => entry.command === "mcp",
    ),
    false,
  );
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
 * @boundary PRL-IT-012=Direct Boundary: coordinator Test Source→対象契約
 */
test("未知のcommandと不正な復旧引数を拒否する", () => {
  const unknown = spawnSync(
    process.execPath,
    [coordinatorExecutable, "unknown-command", "--json"],
    { encoding: "utf8", windowsHide: true },
  );
  assert.equal(unknown.status, 64);
  assert.equal(unknown.stdout, "");
  assert.match(unknown.stderr, /coordinator_launch_mode_invalid/u);
  for (const args of [
    ["recovery", "resume", "invalid", "--restart-docker"],
    ["maintenance", "repair", "--retain", "invalid"],
  ]) {
    const rejected = spawnSync(
      process.execPath,
      [coordinatorExecutable, ...args, "--json"],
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
 * helpは通常Taskと現在利用可能なcommandだけを案内するを検証する。
 *
 * @responsibility helpは通常Taskと現在利用可能なcommandだけを案内するの合否判定を所有する。
 * @trace PRL-IT-012
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus helpは通常Taskと現在利用可能なcommandだけを案内するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary PRL-IT-012=Direct Boundary: coordinator Test Source→対象契約
 */
test("helpは通常Taskと現在利用可能なcommandだけを案内する", () => {
  const result = spawnSync(process.execPath, [coordinatorExecutable, "help"], {
    encoding: "utf8",
    windowsHide: true,
  });
  assert.equal(
    result.stdout.includes("maintenance repair [--retain <id>]"),
    true,
  );
  assert.equal(result.stdout.includes("recovery resume"), true);
  assert.equal(result.status, 0);
  assert.equal(
    result.stdout.includes("coordinator run task --request-stdin --json"),
    false,
  );
  assert.equal(result.stdout.includes("coordinator capabilities --json"), true);
  assert.equal(result.stdout.includes("--repair-release-root"), false);
  assert.equal(
    result.stdout.includes("it is not the Docker task origin"),
    false,
  );
  assert.equal(result.stdout.includes("--from-release"), false);
  assert.equal(result.stdout.includes("coordinator activate"), false);
  assert.equal(result.stdout.includes("coordinator disable"), false);
  assert.equal(result.stdout.includes("coordinator provision"), false);
  assert.equal(result.stdout.includes("coordinator mcp"), false);
});

test("旧単発Taskコマンドは公開入口で標準入力を解析する前に拒否する", () => {
  for (const executable of [coordinatorExecutable, publicCoordinatorLauncher]) {
    const child = spawnSync(
      process.execPath,
      [
        executable,
        "run",
        "task",
        "--request-stdin",
        "--json",
        "--principal-id",
        "local.email.fixture@example.invalid",
      ],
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
    assert.match(child.stderr, /coordinator_launch_(mode|arguments)_invalid/u);
  }
});
