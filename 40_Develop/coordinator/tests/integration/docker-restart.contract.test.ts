/**
 * 上位の保存・許可とDI固定再起動の本番組立てを確認する。
 * @packageDocumentation
 * @responsibility 生NativeやOS条件を上位へ戻さず、要求前保存・受付・終端・回収の順を検証する。
 * @trace ERB-IT-014
 * @trace PRL-IT-013
 * @level IT
 * @scope 現在checkpoint、公開DI入力、通知保存と外側排他。
 * @boundary ERB-IT-014=Related 2 Blocks: 本番組立て→DI公開入口の代役。実driver・実Machineの結果はDocker Isolation試験が所有する。
 */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";

import fs from "node:fs";
import path from "node:path";
import test, { type TestContext } from "node:test";
import type {
  DockerEnvironmentRequest,
  DockerEnvironmentRestartEvent,
  DockerEnvironmentResult,
} from "@qual-lab/crdd-docker-isolation";
import type { ExecutionOperationRecord } from "@qual-lab/crdd-execution-model";
import { createDockerRestartFixture } from "../support/docker-restart-fixture.ts";

/**
 * production facadeとpackage exportsはcaller Root／observer／runner seamを閉じるを検証する。
 *
 * @responsibility production facadeとpackage exportsはcaller Root／observer／runner seamを閉じるの合否判定を所有する。
 * @trace PRL-IT-013
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus production facadeとpackage exportsはcaller Root／observer／runner seamを閉じるの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary PRL-IT-013=Direct Boundary: coordinator Test Source→対象契約
 */
test("Host Process: production facadeとpackage exportsはcaller Root／observer／runner seamを閉じる", () => {
  const packageJson = JSON.parse(
    fs.readFileSync(path.resolve("package.json"), "utf8"),
  );
  // 管理CLIはcrdd-serverへ移したため、CLIのexportはない。
  assert.deepEqual(packageJson.exports, {
    ".": "./src/index.ts",
  });
  // Private Native接続の有無は公開結果から区別できないため、依存だけは静的に確認する。
  const composition = fs.readFileSync(
    path.resolve("src/lifecycle/environment.ts"),
    "utf8",
  );
  assert.match(
    composition,
    /import\s*\{[^}]*\brestartDockerEnvironment\b[^}]*\}\s*from ["']@qual-lab\/crdd-docker-isolation["']/u,
  );
  assert.doesNotMatch(composition, /["'](?:\.\.\/)+docker-isolation\/src\//u);
  const blocked = spawnSync(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      'await import("@qual-lab/crdd-coordinator/src/lifecycle/environment.ts")',
    ],
    { cwd: path.resolve("."), encoding: "utf8", windowsHide: true },
  );
  assert.notEqual(blocked.status, 0);
  assert.match(blocked.stderr, /ERR_PACKAGE_PATH_NOT_EXPORTED/u);
});

/** Docker Isolationの公開再起動結果のうち、要求IDと配送状態を除く技術観測。 */
type RestartObservationFields = Omit<
  DockerEnvironmentResult<"restart">,
  "requestId" | "delivery"
>;

/**
 * Docker Isolationの実Machine結合が返す公開結果の固定値。
 * docker-isolation/tests/integration/desktop-restart.contract.test.ts
 * 「実Machine結合の公開結果と通知列を固定する」が同じ値を実driver・実Machineで確認する。
 */
const SETTLED: RestartObservationFields = Object.freeze({
  status: "completed",
  reason: "docker_restart_settled",
  request: "confirmed",
  primaryFailure: null,
  stopFailure: null,
  startFailure: null,
  cleanupFailure: null,
  cleanupConfirmed: true,
  restartCompleted: true,
  effectOutcomeUnknown: false,
  startupElapsedMs: 0,
});
const RESTART_OBSERVATIONS: Readonly<Record<string, RestartObservationFields>> =
  Object.freeze({
    record_refused: {
      ...SETTLED,
      status: "blocked",
      reason: "docker_restart_record_unconfirmed",
      request: "not_issued",
      primaryFailure: "docker_restart_record_unconfirmed",
      restartCompleted: false,
      startupElapsedMs: null,
    },
    accepted_refused: {
      ...SETTLED,
      status: "blocked",
      reason: "docker_restart_notification_unconfirmed",
      request: "issued",
      stopFailure: "boundary_unconfirmed",
      restartCompleted: false,
      effectOutcomeUnknown: true,
      startupElapsedMs: null,
    },
    stop_unknown: {
      ...SETTLED,
      status: "blocked",
      reason: "docker_restart_stop_unconfirmed",
      request: "unknown",
      primaryFailure: "docker_restart_stop_unconfirmed",
      stopFailure: "stop_request_unconfirmed",
      restartCompleted: false,
      effectOutcomeUnknown: true,
      startupElapsedMs: null,
    },
    cleanup_unknown: {
      ...SETTLED,
      status: "blocked",
      reason: "docker_restart_cleanup_unconfirmed",
      cleanupFailure: "docker_restart_cleanup_unconfirmed",
      cleanupConfirmed: false,
      restartCompleted: false,
    },
    cancel_after_stop: {
      ...SETTLED,
      status: "blocked",
      reason: "docker_restart_cancelled",
      request: "issued",
      primaryFailure: "docker_restart_cancelled",
      stopFailure: "boundary_unconfirmed",
      restartCompleted: false,
      effectOutcomeUnknown: true,
      startupElapsedMs: null,
    },
    start_guard: {
      ...SETTLED,
      status: "blocked",
      reason: "docker_restart_start_unconfirmed",
      request: "issued",
      primaryFailure: "docker_restart_start_unconfirmed",
      startFailure: "desktop_status_unconfirmed",
      restartCompleted: false,
      startupElapsedMs: null,
    },
  });

/**
 * Docker Isolationの公開再起動入口の代役として、固定した操作順・通知・結果を再生する。
 * @responsibility 上位の保存通知と境界確認の応答だけで分岐し、下位の技術結果はDocker Isolation試験と同じ固定値を返す。
 * @trace ERB-IT-014
 * @precondition 入力は本番組立てが渡す公開入力。故障名は下位の技術故障だけを選ぶ。
 * @stimulus 要求前通知、境界確認、受付通知、終端通知を下位と同じ順で呼ぶ。
 * @observation 呼出し列（取得・停止・起動・Desktop回収）と通知の成否。
 * @oracle 通知の例外は下位と同じく固定の公開結果と配送不明へ変換し、上位へ再送出しない。
 * @cleanup N/A: メモリ内の代役だけ。実Docker・Nativeへの要求なし。
 * @boundary ERB-IT-014=Direct Boundary: Coordinator組立て→Docker Isolation公開入口の代役。
 */
async function replayRestart(
  input: DockerEnvironmentRequest<"restart">["input"],
  fault: string,
  controller: AbortController,
  calls: string[],
): Promise<DockerEnvironmentResult<"restart">> {
  assert.deepEqual(Object.keys(input).sort(), [
    "onEvent",
    "onRequesting",
    "requestId",
    "signal",
    "verifyBoundary",
  ]);
  assert.equal(input.signal, controller.signal);
  const observe = (name: string) =>
    Object.freeze({
      requestId: input.requestId,
      ...(name === "settled" ? SETTLED : RESTART_OBSERVATIONS[name]),
    }) as Omit<DockerEnvironmentResult<"restart">, "delivery">;
  // 本番組立ては必ず通知先を渡す。欠落は試験失敗とする。
  const onEvent = input.onEvent;
  assert.ok(onEvent);
  const notify = (event: DockerEnvironmentRestartEvent) => {
    try {
      onEvent(event);
      return true;
    } catch {
      return false;
    }
  };
  const settle = (name: string): DockerEnvironmentResult<"restart"> => {
    const observation = observe(name);
    const delivered = notify({ event: "settled", observation });
    return Object.freeze({
      ...observation,
      delivery: delivered ? "confirmed" : "unknown",
    });
  };
  const accept = () =>
    notify({
      event: "request_accepted",
      requestId: input.requestId,
      request: "issued",
    });
  try {
    await input.onRequesting();
  } catch {
    return settle("record_refused");
  }
  assert.equal(input.verifyBoundary(), true);
  calls.push("acquire", "stop");
  if (fault === "stop_unknown") {
    calls.push("desktop_close");
    return settle("stop_unknown");
  }
  if (fault === "cancel_after_stop") {
    controller.abort();
    calls.push("desktop_close");
    assert.equal(accept(), true);
    return settle("cancel_after_stop");
  }
  if (!accept()) {
    // 受付通知を保存できなければ、上位の境界確認も拒否へ変わる。
    assert.equal(input.verifyBoundary(), false);
    calls.push("desktop_close");
    return Object.freeze({
      ...observe("accepted_refused"),
      delivery: "unknown",
    });
  }
  if (fault === "start_guard") {
    calls.push("desktop_close");
    return settle("start_guard");
  }
  calls.push("start", "desktop_close");
  return settle(fault === "cleanup_unknown" ? "cleanup_unknown" : "settled");
}

/**
 * 本番組立てをDocker Isolation公開再起動入口の代役へ結合する。
 * @responsibility 上位保存と下位固定処置の相関・失敗・終端を確認する。
 * @trace ERB-IT-014
 * @precondition 本番組立ての実モジュールと、Docker Isolation試験と同じ固定結果を返す公開入口の代役を使用する。
 * @stimulus 固定故障と現在要求記録を構成する。
 * @observation 保存順、Native要求、通知、一次／cleanupと外側解放。
 * @oracle 要求前checkpointがNative取得より先、同じrequestだけ保存。
 * @cleanup 合成Sessionと排他だけ。実Docker・外部AI・FilesystemのEffectなし。
 * @boundary ERB-IT-014=Related 2 Blocks: Coordinator組立て→DI公開入口の代役（実driver／Machineの結果はDocker Isolation試験が所有）。
 */
async function compose(t: TestContext, fault: string = "normal") {
  const calls: string[] = [];
  const controller = new AbortController();
  type Checkpoint = NonNullable<ExecutionOperationRecord["dockerRestart"]>;
  const checkpoints: Checkpoint[] = [];
  const terminalWrites: Checkpoint[] = [];
  const f = await createDockerRestartFixture(t, {
    alreadyRequested: fault === "already_requested",
    onPrepare: () => calls.push("prepare"),
    onRelease: () => calls.push("lock_release"),
    canSave: (checkpoint) => {
      if (checkpoint.result) {
        terminalWrites.push(checkpoint);
        calls.push("finalize");
        if (fault === "final_save") return false;
        calls.push("final_save");
        return true;
      }
      const count = checkpoints.push(checkpoint);
      calls.push(`save:${count}`);
      return (
        fault !==
        ["initial_save", "intent_save", "accepted_save", "terminal_save"][
          count - 1
        ]
      );
    },
    restart: (request) => {
      calls.push("lower");
      return replayRestart(request.input, fault, controller, calls);
    },
  });
  if (fault === "lock_false") f.releaseFault = "false";
  if (fault === "lock_throw") f.releaseFault = "throw";
  const scope = f.currentScope(f.token);
  assert.equal(scope.status, "observed");
  const result = await f.api.execute(f.token, controller.signal, f.root);
  assert.ok(
    "cleanupFailure" in result,
    `この条件では保存先の再確認まで成立する: ${result.reason}`,
  );

  const expectedStates = [
    "not_issued",
    "unknown",
    fault === "stop_unknown" ? "unknown" : "issued",
    fault === "cancel_after_stop" || fault === "start_guard"
      ? "issued"
      : "confirmed",
  ] as const;
  const requestedCount =
    fault === "already_requested"
      ? 0
      : fault === "initial_save"
        ? 1
        : fault === "intent_save"
          ? 2
          : fault === "accepted_save" || fault === "stop_unknown"
            ? 3
            : 4;
  assert.deepEqual(
    checkpoints,
    expectedStates.slice(0, requestedCount).map((request, index) => ({
      requestId: scope.requestId,
      scopeSha256: scope.scopeSha256,
      request,
      cleanup: index === 0 ? "not_required" : "pending",
      result: null,
    })),
    `${fault}: ${result.reason}; ${calls.join(" → ")}`,
  );
  assert.deepEqual(f.released, [...f.acquired].reverse());
  const saveRefused = [
    "initial_save",
    "intent_save",
    "accepted_save",
    "terminal_save",
  ].includes(fault);
  assert.equal(
    terminalWrites.length,
    saveRefused || fault === "already_requested" ? 0 : 1,
  );
  const terminal = terminalWrites[0];
  if (terminal) {
    const request = expectedStates[requestedCount - 1];
    const recovered = !["cleanup_unknown", "lock_false", "lock_throw"].includes(
      fault,
    );
    const reason = !recovered
      ? "docker_restart_cleanup_unconfirmed"
      : fault === "stop_unknown"
        ? "docker_restart_stop_unconfirmed"
        : fault === "cancel_after_stop"
          ? "docker_restart_cancelled"
          : fault === "start_guard"
            ? "docker_restart_start_unconfirmed"
            : "docker_restart_settled";
    assert.deepEqual(terminal, {
      requestId: scope.requestId,
      scopeSha256: scope.scopeSha256,
      request,
      cleanup: recovered ? "confirmed" : "unknown",
      result: {
        status: reason === "docker_restart_settled" ? "completed" : "blocked",
        reason,
        request,
        effectOutcomeUnknown:
          fault === "stop_unknown" || fault === "cancel_after_stop",
      },
    });
    assert.ok(calls.indexOf("lock_release") < calls.indexOf("finalize"));
  }
  const checkpoint = f.operations[0]?.dockerRestart ?? null;
  assert.deepEqual(
    checkpoint,
    fault === "already_requested"
      ? scope.checkpoint
      : fault === "initial_save"
        ? null
        : saveRefused
          ? checkpoints.at(-2)
          : fault === "final_save"
            ? checkpoints.at(-1)
            : terminal,
  );
  const after = [...calls];
  controller.abort();
  await Promise.resolve();
  assert.deepEqual(calls, after);
  return { result, calls, checkpoint };
}
/**
 * 現在の保存確認後に一回だけ下位処置を開始する。
 * @responsibility 上位保存と下位固定処置の相関・失敗・終端を確認する。
 * @trace ERB-IT-014
 * @precondition 本番組立ての実モジュールと、Docker Isolation試験と同じ固定結果を返す公開入口の代役を使用する。
 * @stimulus 全境界を正常に終了する。
 * @observation 保存順、Native要求、通知、一次／cleanupと外側解放。
 * @oracle 初期→unknown保存後だけ取得・停止・起動、受付と終端保存、下位回収後外側解放。
 * @cleanup 合成Sessionと排他だけ。実Docker・外部AI・FilesystemのEffectなし。
 * @boundary ERB-IT-014=Related 2 Blocks: Coordinator組立て→DI公開入口の代役（実driver／Machineの結果はDocker Isolation試験が所有）。
 */
test("本番組立ては再起動の意図を保存してから停止を発行する", async (t) => {
  const { result, calls, checkpoint } = await compose(t);
  assert.equal(result.status, "completed");
  assert.equal(result.cleanupConfirmed, true);
  assert.equal(result.taskRecoveryCompleted, false);
  assert.equal(result.primaryFailure, null);
  assert.equal(result.cleanupFailure, null);
  assert.deepEqual(calls, [
    "prepare",
    "lower",
    "save:1",
    "save:2",
    "acquire",
    "stop",
    "save:3",
    "start",
    "desktop_close",
    "save:4",
    "lock_release",
    "finalize",
    "final_save",
  ]);
  assert.equal(checkpoint?.request, "confirmed");
  assert.equal(checkpoint?.cleanup, "confirmed");
});
/**
 * 保存不明後の追加Effectを拒否し元要求を保持する。
 * @responsibility 上位保存と下位固定処置の相関・失敗・終端を確認する。
 * @trace ERB-IT-014
 * @precondition 本番組立ての実モジュールと、Docker Isolation試験と同じ固定結果を返す公開入口の代役を使用する。
 * @stimulus initial_saveで保存確認を拒否する。
 * @observation 保存順、Native要求、通知、一次／cleanupと外側解放。
 * @oracle record_unconfirmed、元相関保持、回収一回、失敗後の要求を発行しない。
 * @cleanup 合成Sessionと排他だけ。実Docker・外部AI・FilesystemのEffectなし。
 * @boundary ERB-IT-014=Related 2 Blocks: Coordinator組立て→DI公開入口の代役（実driver／Machineの結果はDocker Isolation試験が所有）。
 */
test("本番組立てのinitial_save拒否で後続Effectを止める", async (t) => {
  const { result, calls } = await compose(t, "initial_save");
  assert.equal(result.status, "blocked");
  assert.equal(result.reason, "docker_restart_record_unconfirmed");
  assert.equal(result.primaryFailure, "docker_restart_record_unconfirmed");
  assert.equal(result.cleanupFailure, null);
  assert.equal(calls.filter((call) => call === "lock_release").length, 1);
  assert.equal(calls.includes("acquire"), false);
  assert.equal(calls.includes("finalize"), false);
});
/**
 * 保存不明後の追加Effectを拒否し元要求を保持する。
 * @responsibility 上位保存と下位固定処置の相関・失敗・終端を確認する。
 * @trace ERB-IT-014
 * @precondition 本番組立ての実モジュールと、Docker Isolation試験と同じ固定結果を返す公開入口の代役を使用する。
 * @stimulus intent_saveで保存確認を拒否する。
 * @observation 保存順、Native要求、通知、一次／cleanupと外側解放。
 * @oracle record_unconfirmed、元相関保持、回収一回、失敗後の要求を発行しない。
 * @cleanup 合成Sessionと排他だけ。実Docker・外部AI・FilesystemのEffectなし。
 * @boundary ERB-IT-014=Related 2 Blocks: Coordinator組立て→DI公開入口の代役（実driver／Machineの結果はDocker Isolation試験が所有）。
 */
test("本番組立てのintent_save拒否で後続Effectを止める", async (t) => {
  const { result, calls } = await compose(t, "intent_save");
  assert.equal(result.status, "blocked");
  assert.equal(result.reason, "docker_restart_record_unconfirmed");
  assert.equal(result.primaryFailure, "docker_restart_record_unconfirmed");
  assert.equal(result.cleanupFailure, null);
  assert.equal(calls.filter((call) => call === "lock_release").length, 1);
  assert.equal(calls.includes("acquire"), false);
});
/**
 * 保存不明後の追加Effectを拒否し元要求を保持する。
 * @responsibility 上位保存と下位固定処置の相関・失敗・終端を確認する。
 * @trace ERB-IT-014
 * @precondition 本番組立ての実モジュールと、Docker Isolation試験と同じ固定結果を返す公開入口の代役を使用する。
 * @stimulus accepted_saveで保存確認を拒否する。
 * @observation 保存順、Native要求、通知、一次／cleanupと外側解放。
 * @oracle record_unconfirmed、元相関保持、回収一回、失敗後の要求を発行しない。
 * @cleanup 合成Sessionと排他だけ。実Docker・外部AI・FilesystemのEffectなし。
 * @boundary ERB-IT-014=Related 2 Blocks: Coordinator組立て→DI公開入口の代役（実driver／Machineの結果はDocker Isolation試験が所有）。
 */
test("本番組立てのaccepted_save拒否で後続Effectを止める", async (t) => {
  const { result, calls } = await compose(t, "accepted_save");
  assert.equal(result.status, "blocked");
  assert.equal(result.reason, "docker_restart_record_unconfirmed");
  assert.equal(result.primaryFailure, "docker_restart_record_unconfirmed");
  assert.equal(result.cleanupFailure, null);
  assert.equal(calls.filter((call) => call === "lock_release").length, 1);
  assert.equal(calls.includes("acquire"), true);
  assert.equal(calls.includes("start"), false);
  assert.equal(calls.filter((call) => call === "desktop_close").length, 1);
});
/**
 * 保存不明後の追加Effectを拒否し元要求を保持する。
 * @responsibility 上位保存と下位固定処置の相関・失敗・終端を確認する。
 * @trace ERB-IT-014
 * @precondition 本番組立ての実モジュールと、Docker Isolation試験と同じ固定結果を返す公開入口の代役を使用する。
 * @stimulus terminal_saveで保存確認を拒否する。
 * @observation 保存順、Native要求、通知、一次／cleanupと外側解放。
 * @oracle record_unconfirmed、元相関保持、回収一回、失敗後の要求を発行しない。
 * @cleanup 合成Sessionと排他だけ。実Docker・外部AI・FilesystemのEffectなし。
 * @boundary ERB-IT-014=Related 2 Blocks: Coordinator組立て→DI公開入口の代役（実driver／Machineの結果はDocker Isolation試験が所有）。
 */
test("本番組立てのterminal_save拒否で後続Effectを止める", async (t) => {
  const { result, calls } = await compose(t, "terminal_save");
  assert.equal(result.status, "blocked");
  assert.equal(result.reason, "docker_restart_record_unconfirmed");
  assert.equal(result.primaryFailure, "docker_restart_record_unconfirmed");
  assert.equal(result.cleanupFailure, null);
  assert.equal(calls.filter((call) => call === "lock_release").length, 1);
  assert.equal(calls.includes("acquire"), true);
  assert.equal(calls.filter((call) => call === "desktop_close").length, 1);
});

/**
 * 外側解放後の終端保存拒否を処置成功へ畳まない。
 * @responsibility 回収済みの技術結果と耐久保存不明を分離する。
 * @trace ERB-IT-014
 * @precondition 本番組立てと、DI公開入口の代役・合成Writerを使用する。
 * @stimulus 外側解放後のfinal_saveだけを拒否する。
 * @observation 公開結果、保存checkpoint、要求と終端保存の発行数。
 * @oracle blocked、記録不明、cleanup確認を維持し、pendingと未確定結果を保持する。
 * @cleanup 合成Sessionのみ。実Docker・外部AIへのEffectなし。
 * @boundary ERB-IT-014=Related 2 Blocks: 同要求Owner→終端保存。
 */
test("外側解放後の終端保存拒否はpendingを保持する", async (t) => {
  const { result, calls, checkpoint } = await compose(t, "final_save");
  assert.equal(result.status, "blocked");
  assert.equal(result.reason, "docker_restart_record_unconfirmed");
  assert.equal(result.cleanupConfirmed, true);
  assert.equal(checkpoint?.cleanup, "pending");
  assert.equal(checkpoint?.result, null);
  assert.equal(calls.filter((call) => call === "finalize").length, 1);
  assert.equal(calls.filter((call) => call === "start").length, 1);
});

/**
 * 下位一次失敗・回収不明と外側解放を区別する。
 * @responsibility 上位保存と下位固定処置の相関・失敗・終端を確認する。
 * @trace ERB-IT-014
 * @precondition 本番組立ての実モジュールと、Docker Isolation試験と同じ固定結果を返す公開入口の代役を使用する。
 * @stimulus stop_unknownを固定境界へ注入する。
 * @observation 保存順、Native要求、通知、一次／cleanupと外側解放。
 * @oracle blocked、一次理由を保持し、cleanup不明だけ別field、実処置二重発行0。
 * @cleanup 合成Sessionと排他だけ。実Docker・外部AI・FilesystemのEffectなし。
 * @boundary ERB-IT-014=Related 2 Blocks: Coordinator組立て→DI公開入口の代役（実driver／Machineの結果はDocker Isolation試験が所有）。
 */
test("本番組立てはstop_unknownの技術結果を上書きしない", async (t) => {
  const { result, calls } = await compose(t, "stop_unknown");
  assert.equal(result.status, "blocked");
  assert.equal(result.primaryFailure, "docker_restart_stop_unconfirmed");
  assert.equal(result.cleanupConfirmed, true);
  assert.equal(result.cleanupFailure, null);
  assert.equal(calls.filter((call) => call === "desktop_close").length, 1);
  assert.equal(calls.filter((call) => call === "lock_release").length, 1);
  assert.equal(calls.includes("start"), false);
});
/**
 * 下位一次失敗・回収不明と外側解放を区別する。
 * @responsibility 上位保存と下位固定処置の相関・失敗・終端を確認する。
 * @trace ERB-IT-014
 * @precondition 本番組立ての実モジュールと、Docker Isolation試験と同じ固定結果を返す公開入口の代役を使用する。
 * @stimulus cleanup_unknownを固定境界へ注入する。
 * @observation 保存順、Native要求、通知、一次／cleanupと外側解放。
 * @oracle blocked、一次理由を保持し、cleanup不明だけ別field、実処置二重発行0。
 * @cleanup 合成Sessionと排他だけ。実Docker・外部AI・FilesystemのEffectなし。
 * @boundary ERB-IT-014=Related 2 Blocks: Coordinator組立て→DI公開入口の代役（実driver／Machineの結果はDocker Isolation試験が所有）。
 */
test("本番組立てはcleanup_unknownの技術結果を上書きしない", async (t) => {
  const { result, calls } = await compose(t, "cleanup_unknown");
  assert.equal(result.status, "blocked");
  assert.equal(result.primaryFailure, null);
  assert.equal(result.cleanupConfirmed, false);
  assert.equal(result.cleanupFailure, "docker_restart_cleanup_unconfirmed");
  assert.equal(calls.filter((call) => call === "desktop_close").length, 1);
  assert.equal(calls.filter((call) => call === "lock_release").length, 1);
});
/**
 * 下位一次失敗・回収不明と外側解放を区別する。
 * @responsibility 上位保存と下位固定処置の相関・失敗・終端を確認する。
 * @trace ERB-IT-014
 * @precondition 本番組立ての実モジュールと、Docker Isolation試験と同じ固定結果を返す公開入口の代役を使用する。
 * @stimulus cancel_after_stopを固定境界へ注入する。
 * @observation 保存順、Native要求、通知、一次／cleanupと外側解放。
 * @oracle blocked、一次理由を保持し、cleanup不明だけ別field、実処置二重発行0。
 * @cleanup 合成Sessionと排他だけ。実Docker・外部AI・FilesystemのEffectなし。
 * @boundary ERB-IT-014=Related 2 Blocks: Coordinator組立て→DI公開入口の代役（実driver／Machineの結果はDocker Isolation試験が所有）。
 */
test("本番組立てはcancel_after_stopの技術結果を上書きしない", async (t) => {
  const { result, calls } = await compose(t, "cancel_after_stop");
  assert.equal(result.status, "blocked");
  assert.equal(result.primaryFailure, "docker_restart_cancelled");
  assert.equal(result.cleanupConfirmed, true);
  assert.equal(result.cleanupFailure, null);
  assert.equal(calls.filter((call) => call === "desktop_close").length, 1);
  assert.equal(calls.filter((call) => call === "lock_release").length, 1);
  assert.equal(calls.includes("start"), false);
});
/**
 * 下位一次失敗・回収不明と外側解放を区別する。
 * @responsibility 上位保存と下位固定処置の相関・失敗・終端を確認する。
 * @trace ERB-IT-014
 * @precondition 本番組立ての実モジュールと、Docker Isolation試験と同じ固定結果を返す公開入口の代役を使用する。
 * @stimulus lock_falseを固定境界へ注入する。
 * @observation 保存順、Native要求、通知、一次／cleanupと外側解放。
 * @oracle blocked、一次理由を保持し、cleanup不明だけ別field、実処置二重発行0。
 * @cleanup 合成Sessionと排他だけ。実Docker・外部AI・FilesystemのEffectなし。
 * @boundary ERB-IT-014=Related 2 Blocks: Coordinator組立て→DI公開入口の代役（実driver／Machineの結果はDocker Isolation試験が所有）。
 */
test("本番組立てはlock_falseの技術結果を上書きしない", async (t) => {
  const { result, calls, checkpoint } = await compose(t, "lock_false");
  assert.equal(result.status, "blocked");
  assert.equal(result.primaryFailure, null);
  assert.equal(result.cleanupConfirmed, false);
  assert.equal(result.cleanupFailure, "docker_restart_cleanup_unconfirmed");
  assert.equal(checkpoint?.cleanup, "unknown");
  assert.equal(checkpoint?.result?.status, "blocked");
  assert.equal(calls.filter((call) => call === "desktop_close").length, 1);
  assert.equal(calls.filter((call) => call === "lock_release").length, 1);
});
/**
 * 下位一次失敗・回収不明と外側解放を区別する。
 * @responsibility 上位保存と下位固定処置の相関・失敗・終端を確認する。
 * @trace ERB-IT-014
 * @precondition 本番組立ての実モジュールと、Docker Isolation試験と同じ固定結果を返す公開入口の代役を使用する。
 * @stimulus lock_throwを固定境界へ注入する。
 * @observation 保存順、Native要求、通知、一次／cleanupと外側解放。
 * @oracle blocked、一次理由を保持し、cleanup不明だけ別field、実処置二重発行0。
 * @cleanup 合成Sessionと排他だけ。実Docker・外部AI・FilesystemのEffectなし。
 * @boundary ERB-IT-014=Related 2 Blocks: Coordinator組立て→DI公開入口の代役（実driver／Machineの結果はDocker Isolation試験が所有）。
 */
test("本番組立てはlock_throwの技術結果を上書きしない", async (t) => {
  const { result, calls, checkpoint } = await compose(t, "lock_throw");
  assert.equal(result.status, "blocked");
  assert.equal(result.primaryFailure, null);
  assert.equal(result.cleanupConfirmed, false);
  assert.equal(result.cleanupFailure, "docker_restart_cleanup_unconfirmed");
  assert.equal(checkpoint?.cleanup, "unknown");
  assert.equal(checkpoint?.result?.status, "blocked");
  assert.equal(calls.filter((call) => call === "desktop_close").length, 1);
  assert.equal(calls.filter((call) => call === "lock_release").length, 1);
});

/**
 * 保存済みの既要求を新しいNative要求へ変換しない。
 * @responsibility 上位保存と下位固定処置の相関・失敗・終端を確認する。
 * @trace ERB-IT-014
 * @precondition 本番組立ての実モジュールと、Docker Isolation試験と同じ固定結果を返す公開入口の代役を使用する。
 * @stimulus 同じ準備に既要求がある状態で呼ぶ。
 * @observation 保存順、Native要求、通知、一次／cleanupと外側解放。
 * @oracle 下位取得・保存・停止・開始0、外側排他だけ解放。
 * @cleanup 合成Sessionと排他だけ。実Docker・外部AI・FilesystemのEffectなし。
 * @boundary ERB-IT-014=Related 2 Blocks: Coordinator組立て→DI公開入口の代役（実driver／Machineの結果はDocker Isolation試験が所有）。
 */
test("既要求の再入場は旧phaseを再生せず処置0で止まる", async (t) => {
  const { result, calls } = await compose(t, "already_requested");
  assert.equal(
    result.reason,
    "docker_restart_existing_attempt_requires_recovery",
  );
  assert.equal(result.restartCompleted, false);
  assert.equal(result.cleanupConfirmed, true);
  assert.deepEqual(calls, ["prepare", "lock_release"]);
});
/**
 * 開始前取消と不正参照を準備前に拒否する。
 * @responsibility 上位保存と下位固定処置の相関・失敗・終端を確認する。
 * @trace ERB-IT-014
 * @precondition 本番組立ての実モジュールと、Docker Isolation試験と同じ固定結果を返す公開入口の代役を使用する。
 * @stimulus 取消Signalまたは不正回復参照を渡す。
 * @observation 保存順、Native要求、通知、一次／cleanupと外側解放。
 * @oracle cleanup不要、固定拒否、Native処置なし。
 * @cleanup 合成Sessionと排他だけ。実Docker・外部AI・FilesystemのEffectなし。
 * @boundary ERB-IT-014=Related 2 Blocks: Coordinator組立て→DI公開入口の代役（実driver／Machineの結果はDocker Isolation試験が所有）。
 */
test("公開組立ては開始前取消と不正参照を拒否する", async (t) => {
  let preparations = 0;
  const f = await createDockerRestartFixture(t, {
    onPrepare: () => {
      preparations++;
    },
  });
  const controller = new AbortController();
  controller.abort();
  const cancelled = await f.api.execute(f.token, controller.signal, f.root);
  assert.equal(cancelled.reason, "docker_restart_cancelled");
  assert.equal(cancelled.cleanupConfirmed, true);
  const invalid = await f.api.execute(
    "invalid",
    new AbortController().signal,
    f.root,
  );
  assert.equal(invalid.reason, "docker_restart_id_invalid");
  assert.equal(invalid.cleanupConfirmed, true);
  assert.equal(preparations, 0);
  assert.deepEqual(f.acquired, []);
  assert.equal(f.writes, 0);
});

/**
 * 起動前の拒否診断をDI公開結果から上位結果へ搬送する。
 * @responsibility 停止失敗との混同や耐久checkpointへの詳細追加を防ぐ。
 * @trace ERB-IT-014
 * @precondition 本番組立ての実モジュールと、DI公開入口の代役を使用する。
 * @stimulus 停止確認後、起動前のClient観測だけを拒否する。
 * @observation 公開結果、要求列、保存checkpoint。
 * @oracle start未発行、固定start診断、stop診断null、既存checkpoint形を維持する。
 * @cleanup 合成境界のみ。実Docker・外部AIなし。
 * @boundary ERB-IT-014=CoordinatorからDIの結果搬送。
 */
test("起動前拒否の診断を上位へ搬送し保存契約を増やさない", async (t) => {
  const { result, calls, checkpoint } = await compose(t, "start_guard");
  assert.equal(result.status, "blocked");
  assert.equal(result.primaryFailure, "docker_restart_start_unconfirmed");
  assert.equal(result.startFailure, "desktop_status_unconfirmed");
  assert.equal(result.stopFailure, null);
  assert.equal(result.effectOutcomeUnknown, false);
  assert.equal(result.cleanupConfirmed, true);
  assert.equal(calls.includes("start"), false);
  assert.ok(checkpoint);
  assert.equal(Object.hasOwn(checkpoint, "startFailure"), false);
});
