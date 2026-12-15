/**
 * 通常Attemptの共通DI接続を有限の技術境界で反証する。
 * @responsibility 五資源・九操作・通知・一次失敗・元結果相関の搬送を確認する。
 * @trace ERB-UT-023
 * @level UT
 * @scope 実入力構築とAdapter本文。実Process・Docker・AIは使用しない。
 * @boundary DI共通Owner自体の保証はDIの共通Lifecycle試験で確認する。
 * @packageDocumentation
 */

import assert from "node:assert/strict";
import test from "node:test";
import type * as di from "@qual-lab/crdd-docker-isolation";
import { isPrimaryFailureDiagnostic } from "../support/provider-diagnostic.ts";
import {
  type AttemptDiagnosticNotice,
  type AttemptTerminalObservation,
  type CancelResult,
  readReleasedAttemptFailureSummary,
  readReleasedAttemptReviewSummary,
  verifyAttemptHomeRelease,
  verifyAttemptResourcesClosed,
  verifyReleasedAttemptCompletion,
} from "../../src/index.ts";
import * as boundary from "../../src/lifecycle/attempt.ts";
import { PURPOSES } from "../../src/lifecycle/attempt.ts";
import {
  finalizeAttemptCompletion,
  releaseAttemptHome,
} from "../../src/lifecycle/cleanup.ts";
import { createAttemptExecutionFixture } from "../fixtures/attempt-execution.ts";
import {
  attemptPlan,
  attemptTarget,
  SYNTHETIC_TASK_WORKLOAD,
  SYNTHETIC_WORKSPACE_PROTECTION,
} from "../fixtures/attempt-plan.ts";

/**
 * Providerの非0終了を用途別の固定理由へ搬送し、標準出力と標準エラーの本文を返さない。
 * @responsibility 実行・停止と元の診断、清掃・Home解放・公開結果が同じ試行に属することを確認する。
 * @trace ERB-UT-023
 * @precondition 公開DI通知の有限代役と元のAI Adapterを使う。
 * @stimulus 既知の運用失敗、通常回答に似た出力、未知・過長・制御文字の入力を非0終了と組み合わせる。
 * @observation 終了理由、元回復参照、清掃、公開結果と信頼された診断の各フィールド。
 * @oracle 固定理由、終了値とバイト数以外に入力本文を記録せず、成功結果と混同しない。
 * @cleanup 試行完了まで待つ。実ファイル・Docker・AI・ネットワークは使用しない。
 * @boundary ExecutorとAI Adapterの実解析、有限のDI観測。
 */
test("Providerの非0終了は現行Executorで固定理由へ閉じ、出力本文を返さない", async () => {
  for (const [stdout, stderr, expected] of [
    [
      "",
      "You've hit your current usage limit",
      "provider_subscription_quota_exhausted",
    ],
    [
      "",
      "OAuth token expired; please login",
      "provider_authentication_expired",
    ],
    [
      JSON.stringify({ type: "result", subtype: "error_max_budget_usd" }),
      "",
      "provider_operation_budget_exceeded",
    ],
    [
      JSON.stringify({ type: "result", subtype: "error_max_turns" }),
      "",
      "provider_turn_limit_exceeded",
    ],
    [
      JSON.stringify({
        type: "result",
        subtype: "error_max_structured_output_retries",
      }),
      "",
      "provider_structured_output_retry_exhausted",
    ],
    ["", "Unknown option --future-flag", "provider_invocation_rejected"],
    ["", "proxy connection failed: ECONNRESET", "provider_network_unavailable"],
    ["", "Service unavailable (HTTP 503)", "provider_service_unavailable"],
    ["", "unclassified provider failure", "provider_process_exit_nonzero"],
    [
      JSON.stringify({
        type: "result",
        subtype: "error_during_execution",
        is_error: true,
        errors: ["authentication failed synthetic-opaque-marker"],
      }),
      "",
      "provider_authentication_expired",
    ],
    [
      JSON.stringify({
        type: "result",
        subtype: "error_during_execution",
        is_error: true,
        errors: ["proxy connection failed synthetic-opaque-marker"],
      }),
      "",
      "provider_network_unavailable",
    ],
    [
      JSON.stringify({
        type: "result",
        subtype: "success",
        is_error: true,
        result: "API Error: 401 synthetic-opaque-marker",
      }),
      "",
      "provider_authentication_expired",
    ],
    [
      JSON.stringify({
        type: "result",
        subtype: "success",
        is_error: false,
        result: "authentication failed synthetic-opaque-marker",
      }),
      "",
      "provider_process_exit_nonzero",
    ],
    [
      "The task says usage limit and OAuth token expired",
      "",
      "provider_process_exit_nonzero",
    ],
    ["", "Service unavailable\0", "provider_process_exit_nonzero"],
    ["", "x".repeat(8_193), "provider_process_exit_nonzero"],
  ] as const) {
    const fixture = createAttemptExecutionFixture();
    fixture.setProviderNonzeroExit({ stdout, stderr });
    const observations: AttemptTerminalObservation[] = [];
    const notices: AttemptDiagnosticNotice[] = [];
    const recoveryId = "docker-task.8fe79988-91a4-4ad2-85b7-62391eefff59";
    const result = await fixture.run(
      {
        onDiagnostic: (notice) => {
          notices.push(notice);
        },
        onCleanupCompleted: (observation) => {
          observations.push(observation);
        },
      },
      undefined,
      recoveryId,
    );
    assert.equal(result.status, "blocked");
    assert.equal(result.reason, expected);
    assert.equal(result.recoveryId, recoveryId);
    assert.equal(result.providerRequestStarted, true);
    assert.equal(result.rawOutputReported, false);
    assert.equal(result.normalizedResult, null);
    assert.equal(result.cleanupConfirmed, true);
    assert.equal(fixture.releases(), 1);
    assert.equal(fixture.issuedSteps().at(-1), "start_provider_attached");
    assert.equal(observations.length, 1);
    assert.ok(verifyReleasedAttemptCompletion(result, observations[0]));
    const firstFailure = observations[0]?.primaryFailure;
    assert.equal(firstFailure?.purpose, "start_provider_attached");
    assert.equal(firstFailure?.reason, expected);
    assert.deepEqual(firstFailure?.commandObservation, {
      exitCode: 1,
      stdoutBytes: Buffer.byteLength(stdout),
      stderrBytes: Buffer.byteLength(stderr),
    });
    const serialized = JSON.stringify([result, observations, notices]);
    for (const text of [stdout, stderr]) {
      if (text.length > 0)
        assert.equal(
          serialized.includes(JSON.stringify(text).slice(1, -1)),
          false,
        );
    }
    assert.equal(serialized.includes("synthetic-opaque-marker"), false);
  }
});

/**
 * 計画の診断と、終了値127・資源回収の観測を別々に搬送する。
 * @responsibility 構成・終了の通知の相関と本文の非開示を確認する。
 * @trace ERB-UT-023
 * @boundary 現行Executorの実行と有限DI観測。実Docker・AIは使わない。
 */
test("終了値127と回収の観測は計画の診断と分けて本文なしで返す", async () => {
  const fixture = createAttemptExecutionFixture("OP-654321");
  const stdout = "synthetic-stdout-payload";
  const stderr = "synthetic-stderr-payload";
  fixture.setProviderNonzeroExit({ status: 127, stdout, stderr });
  const notices: AttemptDiagnosticNotice[] = [];
  const cleanup: AttemptTerminalObservation[] = [];
  const recoveryId = "docker-task.8fe79988-91a4-4ad2-85b7-62391eefff59";
  const result = await fixture.run(
    {
      onDiagnostic(notice) {
        notices.push(notice);
      },
      onCleanupCompleted(observation) {
        cleanup.push(observation);
      },
    },
    undefined,
    recoveryId,
  );
  assert.equal(result.status, "blocked");
  assert.equal(result.reason, "provider_process_exit_nonzero");
  assert.equal(result.recoveryId, recoveryId);
  assert.equal(result.cleanupConfirmed, true);
  assert.equal(result.rawOutputReported, false);
  assert.equal(fixture.releases(), 1);
  assert.equal(cleanup.length, 1);
  const primaryFailure: NonNullable<
    AttemptTerminalObservation["primaryFailure"]
  > = {
    purpose: "start_provider_attached",
    stage: "execution_classification",
    reason: "provider_process_exit_nonzero",
    exceptionCode: null,
    commandHandleObtained: true,
    responseObserved: true,
    receiptRecorded: false,
    commandObservation: {
      exitCode: 127,
      stdoutBytes: Buffer.byteLength(stdout),
      stderrBytes: Buffer.byteLength(stderr),
    },
    isolationFailure: {
      stepKey: "start_provider_attached",
      stage: "notification",
      reason: "docker_isolation_notification_failed",
      kind: "threw",
      notification: "onObserved",
      exceptionCode: "unclassified_exception",
      commandHandleObtained: true,
      responseObserved: true,
    },
  };
  assert.deepEqual(cleanup[0]?.primaryFailure, primaryFailure);
  assert.deepEqual(notices, [
    {
      event: "coordinator_provider_boundary_configured",
      taskRole: "reviewer",
      provider: "claude",
      operationId: "OP-654321",
      approvalModeConfigured: "not_applicable",
      sandboxModeConfigured: "not_applicable",
      workspaceMountModeConfigured: "read_only",
      rootFilesystemReadOnlyConfigured: true,
      nonRootUserConfigured: true,
      workdirConfigured: true,
    },
    {
      event: "coordinator_provider_boundary_settled",
      taskRole: "reviewer",
      provider: "claude",
      operationId: "OP-654321",
      recoveryId,
      providerContainerCreatedObserved: true,
      providerProcessStartedObserved: true,
      providerProcessCompletionObserved: true,
      providerProcessExitStatusClass: "one_two_seven",
      processTreeTerminationObserved: true,
      containersAbsentObserved: true,
      networksAbsentObserved: true,
      cleanupConfirmed: true,
      primaryFailure,
    },
  ]);
  const serialized = JSON.stringify([notices, result]);
  for (const value of [stdout, stderr, fixture.plan.providerHomeSourcePath])
    assert.equal(serialized.includes(value), false);
});

/**
 * 認証照会の診断と実行許可を分け、後続失敗へ認証の診断を持ち越さない。
 * @responsibility 認証照会の終了値と診断、作業役の未起動、回収を確認する。
 * @trace ERB-UT-023
 * @boundary 現行Executorと有限の隔離層。実資格・Docker・AIは使用しない。
 */
test("認証照会の診断は起動拒否を変えず、後続操作へ持ち越さない", async () => {
  const signedIn = JSON.stringify({
    loggedIn: true,
    authMethod: "claude.ai",
    apiProvider: "firstParty",
    forcedLoginMethod: "claudeai",
    subscriptionType: "max",
  });
  const signedOut = JSON.stringify({ loggedIn: false });
  const unknownOutput = "synthetic-auth-output-must-not-escape";
  const authPurpose = "start_subscription_auth_probe_attached";
  const laterPurpose = "create_internal_network";
  for (const { status, stdout, expected, purpose } of [
    { status: 1, stdout: signedIn, expected: "unknown", purpose: authPurpose },
    {
      status: 1,
      stdout: signedOut,
      expected: "unconfirmed",
      purpose: authPurpose,
    },
    {
      status: 1,
      stdout: unknownOutput,
      expected: "unknown",
      purpose: authPurpose,
    },
    {
      status: 0,
      stdout: signedOut,
      expected: "unconfirmed",
      purpose: authPurpose,
    },
    {
      status: 0,
      stdout: unknownOutput,
      expected: "unknown",
      purpose: authPurpose,
    },
    { status: 0, stdout: signedIn, expected: undefined, purpose: laterPurpose },
  ] as const) {
    const fixture = createAttemptExecutionFixture();
    fixture.setSubscriptionAuthObservation({ status, stdout });
    if (purpose === laterPurpose)
      fixture.observeCreate({
        purpose: laterPurpose,
        failure: {
          reason: "docker_isolation_command_failed",
          result: {
            observation: {
              status: 1,
              signal: null,
              stdout: "",
              stderr: "",
              outputExceeded: false,
            },
            classification: {
              category: "nonzero_exit",
              stdoutBytes: 0,
              stderrBytes: 0,
            },
            exitClass: "one",
            errorCode: null,
            elapsedMs: 1,
          },
        },
      });
    const notices: AttemptDiagnosticNotice[] = [];
    const result = await fixture.run({
      onDiagnostic(notice) {
        notices.push(notice);
      },
    });
    assert.equal(result.status, "blocked");
    assert.equal(
      result.reason,
      purpose === laterPurpose
        ? "docker_setup_create_internal_network_failed"
        : status === 0
          ? "provider_subscription_auth_not_confirmed"
          : "docker_setup_start_subscription_auth_probe_attached_failed",
    );
    assert.equal(result.providerRequestStarted, false);
    assert.equal(result.cleanupConfirmed, true);
    assert.equal(fixture.releases(), 1);
    assert.deepEqual(
      fixture.issuedSteps(),
      purpose === authPurpose
        ? ["create_subscription_auth_probe", authPurpose]
        : ["create_subscription_auth_probe", authPurpose, laterPurpose],
    );
    const settled = notices[1];
    assert.ok(settled?.event === "coordinator_provider_boundary_settled");
    assert.equal(settled.recoveryId, result.recoveryId);
    assert.equal(settled.providerProcessStartedObserved, false);
    assert.ok(settled.primaryFailure);
    assert.equal(settled.primaryFailure.purpose, purpose);
    assert.equal(settled.primaryFailure.reason, result.reason);
    assert.deepEqual(settled.primaryFailure.commandObservation, {
      exitCode: purpose === laterPurpose ? 1 : status,
      stdoutBytes: purpose === laterPurpose ? 0 : Buffer.byteLength(stdout),
      stderrBytes: 0,
    });
    assert.equal(
      settled.primaryFailure.stage,
      status === 0 && purpose === authPurpose
        ? "subscription_auth_verification"
        : "execution_classification",
    );
    assert.equal(settled.primaryFailure.authenticationStatus, expected);
    assert.equal(
      Object.hasOwn(settled.primaryFailure, "authenticationStatus"),
      expected !== undefined,
    );
    assert.equal(
      JSON.stringify([notices, result]).includes(unknownOutput),
      false,
    );
  }
});

/**
 * 終了値が欠けた応答を、期限切れ・出力超過や処理成功と混同しないことを確認する。
 * @trace ERB-UT-023
 * @boundary Executorの現行九操作と、応答を受け取った有限DI代役。実Dockerの回収は扱わない。
 */
test("九つの隔離操作は観測済みの終了値欠落を用途固有の失敗として扱う", async () => {
  for (const [purpose, expected] of [
    [
      "create_subscription_auth_probe",
      "docker_setup_create_subscription_auth_probe_failed",
    ],
    [
      "start_subscription_auth_probe_attached",
      "docker_setup_start_subscription_auth_probe_attached_failed",
    ],
    ["create_internal_network", "docker_setup_create_internal_network_failed"],
    ["create_egress_network", "docker_setup_create_egress_network_failed"],
    ["create_proxy", "docker_setup_create_proxy_failed"],
    ["connect_proxy_egress", "docker_setup_connect_proxy_egress_failed"],
    ["create_provider", "docker_setup_create_provider_failed"],
    ["start_proxy", "docker_setup_start_proxy_failed"],
    ["start_provider_attached", "provider_process_exit_nonzero"],
  ] as const) {
    const fixture = createAttemptExecutionFixture();
    fixture.reportMissingCommandExitStatus(purpose);
    const terminal: AttemptTerminalObservation[] = [];
    const result = await fixture.run({
      onCleanupCompleted(observation) {
        terminal.push(observation);
      },
    });
    assert.equal(result.status, "blocked", purpose);
    assert.equal(result.reason, expected, purpose);
    assert.equal(result.cleanupConfirmed, true, purpose);
    assert.equal(result.rawOutputReported, false, purpose);
    assert.equal(result.normalizedResult, null, purpose);
    assert.equal(fixture.issuedSteps().at(-1), purpose);
    assert.equal(fixture.releases(), 1, purpose);
    assert.equal(terminal.length, 1, purpose);
    assert.ok(verifyReleasedAttemptCompletion(result, terminal[0]), purpose);
    const failure = terminal[0]?.primaryFailure;
    assert.equal(failure?.responseObserved, true, purpose);
    assert.equal(failure?.purpose, purpose);
    assert.deepEqual(failure?.commandObservation, {
      exitCode: null,
      stdoutBytes: 0,
      stderrBytes: 0,
    });
  }
});

/**
 * DIの停止理由・観測段階を上位理由と分離して保持する。
 * @responsibility 後着の通知拒否で一次技術診断を消さず、検証Toolも同じ値を受理する。
 * @trace ERB-UT-023
 * @precondition 有限DI結果のみ。実Docker・AI・保持物は使用しない。
 * @stimulus JSON／Identity／Image／構成拒否を表す元失敗と後着の終了通知拒否。
 * @observation 上位理由と元failure全field、検証Toolの受理・不正値拒否。
 * @oracle 異なるDI理由を復元でき、自由文と余剰fieldは受理しない。
 * @cleanup 有限Completionまで待つ。
 * @boundary DI共通Owner自体の保証はDIの共通Lifecycle試験で確認する。
 */
test("DIの元失敗を診断に保持し検証Toolへ欠落なく搬送する", async () => {
  for (const reason of [
    "docker_isolation_execution_failed",
    "docker_isolation_identity_mismatch",
    "docker_isolation_image_unconfirmed",
    "docker_isolation_root_readonly_mismatch",
    "docker_isolation_mount_source_unconfirmed",
  ]) {
    const f = createAttemptExecutionFixture();
    const failure: NonNullable<di.IsolationExecutionResult["failure"]> =
      Object.freeze({
        stepKey: "create_subscription_auth_probe",
        stage: "observation",
        reason,
        notification: null,
        kind: "command_failed",
        exceptionCode: "unclassified_exception",
        commandHandleObtained: true,
        responseObserved: true,
      });
    f.fail(failure);
    let diagnostic:
      | import("../../src/index.ts").PrimaryFailureDiagnostic
      | null = null;
    const result = await f.run({
      onDiagnostic: (notice) => {
        if (notice.event === "coordinator_provider_boundary_settled")
          diagnostic = notice.primaryFailure;
      },
      onCleanupCompleted: () => {
        throw Error("late_notification_failure");
      },
    });
    assert.equal(result.reason, "executor_attempt_failed_closed");
    assert.ok(diagnostic);
    const captured =
      diagnostic as import("../../src/index.ts").PrimaryFailureDiagnostic;
    assert.deepEqual(captured.isolationFailure, failure);
    assert.equal(isPrimaryFailureDiagnostic(captured), true);
    for (const changed of [
      { reason: "private exception text" },
      { stage: "unknown" },
      { extra: "raw-output" },
      { exceptionCode: "secret-value" },
    ])
      assert.equal(
        isPrimaryFailureDiagnostic({
          ...captured,
          isolationFailure: { ...failure, ...changed },
        }),
        false,
      );
  }
});

/**
 * 最初のIntentと作成Receiptへ同じDI由来の保存断面を搬送する。
 * @responsibility 初期Snapshot・更新Snapshot・元回収方針を再構成しない。
 * @trace ERB-UT-023
 * @precondition 実executeAttemptと有限DIの元準備・完了を使用する。
 * @stimulus 通常の作成前通知と作成Receipt通知を順に実行する。
 * @observation Snapshot参照、ID相関、回収順序と固定条件。
 * @oracle 初回は元準備Snapshot、Receiptは元観測Snapshot、回収方針は元Requestと一致。
 * @cleanup 試験Promiseを完了する。Filesystem・実Docker・AIは使用しない。
 * @boundary Executor通知の搬送。耐久保存の成立は別のDomain結合試験で確認する。
 */
test("必須通知は元Snapshotと回収方針を同じ実行から搬送する", async () => {
  const f = createAttemptExecutionFixture();
  let submissions = 0;
  let receipts = 0;
  await f.run({
    onCommandSubmitting: (_purpose, resources) => {
      const request = f.request();
      assert.ok(request);
      if (submissions++ === 0)
        assert.equal(resources.snapshot, f.initialSnapshot());
      assert.equal(resources.cleanup.cleanupOrder, request.cleanupOrder);
      assert.equal(resources.cleanup.setupTimeoutMs, request.setupTimeoutMs);
      assert.equal(
        resources.cleanup.unreceiptedAbsence,
        request.unreceiptedAbsence,
      );
      assert.equal(
        resources.cleanup.verifyLabelAbsence,
        request.verifyLabelAbsence,
      );
    },
    onResourceCreated: (purpose, id, resources) => {
      receipts++;
      assert.equal(resources.snapshot, f.snapshot());
      assert.equal(
        resources.snapshot.resources.find((r) => r.key === purpose)?.identity
          .dockerId,
        id,
      );
    },
  });
  assert.ok(submissions > 0);
  assert.equal(receipts, 5);
});

/**
 * Executor外側の未知例外をDIの技術失敗と取り違えない。
 * @responsibility 外側catchの固定診断と生例外非公開を確認する。
 * @trace ERB-UT-023
 * @precondition 本番executeAttempt本文と有限の実行・回収境界を使用する。
 * @stimulus code/messageの読取りを禁止した例外を実行代役から投げる。
 * @observation blocked結果、固定例外分類、例外Property読取り数。
 * @oracle unclassified_exceptionとなり、Property読取りは0回。
 * @cleanup N/A: 値とPromiseだけ。実Process・Docker・AIは使用しない。
 * @boundary Executor外側catch。DI内部の分類はDI試験で検証する。
 */
test("Executor外側の未知例外はDIとして再分類せず生値を公開しない", async () => {
  let reads = 0;
  const thrown = Object.defineProperties(
    {},
    {
      code: {
        get() {
          reads++;
          throw Error("must_not_read");
        },
      },
      message: {
        get() {
          reads++;
          throw Error("must_not_read");
        },
      },
    },
  );
  const f = createAttemptExecutionFixture();
  f.failInvocation(thrown);
  const notices: AttemptDiagnosticNotice[] = [];
  const result = await f.run({
    onDiagnostic(notice) {
      notices.push(notice);
    },
  });
  assert.equal(f.calls(), 1);
  assert.equal(f.releases(), 0);
  assert.equal(result.reason, "executor_attempt_cleanup_unconfirmed");
  assert.equal(result.cleanupConfirmed, false);
  assert.ok(result.recoveryId);
  assert.equal(result.status, "blocked");
  assert.equal(
    notices.find(
      (notice) => notice.event === "coordinator_provider_boundary_settled",
    )?.primaryFailure?.exceptionCode,
    "unclassified_exception",
  );
  assert.equal(reads, 0);
});

/**
 * 入力構築が既存のpayload・環境・Path条件を維持する。
 * @responsibility 構成Ownerの拒否条件を有限入力で確認する。
 * @trace ERB-UT-023
 * @precondition 本番の純粋構築から合成Planを取得する。
 * @stimulus 件数・Path境界と旧容量を超える構成を渡す。
 * @observation 受理又はnull。
 * @oracle 形式違反は拒否し、元のJSON表現の量では拒否しない。
 * @cleanup N/A: 値検査だけ。
 * @boundary Executorの入力構築。
 */
test("Request構築はJSON容量だけで拒否せず件数・予約名・Pathを検査する", () => {
  const { plan } = createAttemptExecutionFixture();
  const execution = boundary.resolveProviderExecution(plan);
  assert.ok(execution);
  const build = (
    argv: readonly string[],
    environment: Readonly<Record<string, string>>,
  ) =>
    boundary.resolveIsolationCommandInput(
      plan,
      "C:/synthetic/tmp",
      "a".repeat(64),
      { ...execution, argv, environment } as typeof execution,
    );
  assert.ok(build(Array(256).fill("arg"), {}));
  assert.equal(build(Array(257).fill("arg"), {}), null);
  assert.ok(
    build(
      execution.argv,
      Object.fromEntries(
        Array.from({ length: 64 }, (_, i) => [`SAFE_${i}`, "value"]),
      ),
    ),
  );
  assert.equal(
    build(
      execution.argv,
      Object.fromEntries(
        Array.from({ length: 65 }, (_, i) => [`SAFE_${i}`, "value"]),
      ),
    ),
    null,
  );
  for (const name of [
    "HOME",
    "TMPDIR",
    "HTTPS_PROXY",
    "HTTP_PROXY",
    "ALL_PROXY",
    "NO_PROXY",
  ])
    assert.equal(build(execution.argv, { [name]: "untrusted" }), null);
  const argv = Array.from({ length: 17 }, () => "x".repeat(8 * 1024));
  const large = build(argv, {});
  assert.ok(large);
  assert.deepEqual(large.execution.argv, argv);
  for (const temporary of [
    "relative",
    "C:/bad,path",
    "C:/bad\npath",
    "C:/bad\0path",
  ])
    assert.equal(
      boundary.resolveIsolationCommandInput(plan, temporary, "a".repeat(64)),
      null,
    );
});

/**
 * DI終了不明・回収不明と要求前拒否を区別してHome解放条件を反証する。
 * @responsibility 元DI結果を直接解釈し、未確認から不存在を推測しない。
 * @trace ERB-UT-023
 * @precondition 実行要求の代役だけを使用し実Docker・AIは起動しない。
 * @stimulus 終了不明、回収不明、部分観測、純粋準備拒否、要求時例外。
 * @observation 元回復ID、Snapshot、Home解放回数と最終結果。
 * @oracle 要求前拒否以外の未確認ではHomeを保持し、自動再要求しない。
 * @cleanup メモリ内のPromiseだけ。実Home・資源を取得しない。
 * @boundary DI共通Owner自体の保証はDIの共通Lifecycle試験で確認する。
 */
test("DIの未確認結果はHomeを保持し準備拒否と要求時例外を区別する", async () => {
  for (const transform of [
    (r: di.IsolationExecutionResult) => ({
      ...r,
      processTerminationConfirmed: false,
    }),
    (r: di.IsolationExecutionResult) => ({
      ...r,
      cleanup: { ...r.cleanup, confirmed: false },
    }),
    (r: di.IsolationExecutionResult) => ({
      ...r,
      cleanup: {
        ...r.cleanup,
        confirmed: false,
        configCleanupConfirmed: false,
      },
    }),
    (r: di.IsolationExecutionResult) => ({
      ...r,
      cleanup: { ...r.cleanup, confirmed: false, observations: [] },
    }),
    (r: di.IsolationExecutionResult) => ({
      ...r,
      resources: { resources: r.resources.resources.slice(1) },
    }),
  ]) {
    const f = createAttemptExecutionFixture();
    f.transform(transform);
    const result = await f.run();
    assert.equal(f.calls(), 1);
    assert.equal(f.releases(), 0);
    assert.equal(result.cleanupConfirmed, false);
    assert.equal(result.homeLeaseReleased, false);
    assert.ok(result.recoveryId);
  }
  const before = createAttemptExecutionFixture();
  before.rejectPrepare();
  const rejected = await before.run();
  assert.equal(before.calls(), 0);
  assert.equal(before.releases(), 1);
  assert.equal(rejected.status, "blocked");
  assert.equal(rejected.resourceSnapshot, null);
  const after = createAttemptExecutionFixture();
  after.failInvocation();
  const unknown = await after.run();
  assert.equal(after.calls(), 1);
  assert.equal(after.releases(), 0);
  assert.equal(unknown.cleanupConfirmed, false);
  assert.equal(unknown.resourceSnapshot, after.initialSnapshot());
  assert.ok(
    unknown.resourceSnapshot?.resources.every(
      (r) => r.identity.dockerId === null,
    ),
  );
  assert.equal(unknown.recoveryId, rejected.recoveryId);
});

/**
 * 作成Receipt通知へ到達しなくてもDIの元実IDによる観測を保持する。
 * @responsibility 作成事実と回収成否を別の事実として扱う。
 * @trace ERB-UT-023
 * @precondition 元Snapshotに実IDがある有限の失敗結果。
 * @stimulus create後、onCreated通知前の中断を再現する。
 * @observation 作成観測、回復ID、Cleanup未確認とHome保持。
 * @oracle 元実IDがあれば作成観測true。不明な回収を成功にしない。
 * @cleanup 実資源なし。
 * @boundary DI共通Owner自体の保証はDIの共通Lifecycle試験で確認する。
 */
test("作成通知前の中断でも最終SnapshotのProvider実IDを観測する", async () => {
  const f = createAttemptExecutionFixture();
  f.fail({
    stepKey: "create_provider",
    stage: "wait",
    reason: "fixed_failure",
    kind: "threw",
    notification: null,
    commandHandleObtained: true,
    responseObserved: false,
    exceptionCode: "unknown",
  });
  f.transform((r) => ({ ...r, cleanup: { ...r.cleanup, confirmed: false } }));
  let created: boolean | null = null;
  let receipts = 0;
  const result = await f.run({
    onResourceCreated: () => {
      receipts++;
    },
    onDiagnostic: (notice) => {
      if (notice.event === "coordinator_provider_boundary_settled")
        created = notice.providerContainerCreatedObserved;
    },
  });
  assert.equal(receipts, 0);
  assert.equal(created, true);
  assert.equal(result.cleanupConfirmed, false);
  assert.equal(f.releases(), 0);
  assert.ok(result.recoveryId);
});

/**
 * 必須通知とHome解放の実順序を確認し、通知失敗でも確認済み技術事実を保持する。
 * @trace ERB-UT-023
 * @responsibility 資源終了通知→Home→最終通知の三段を区別する。
 * @precondition 有限DI完了だけを使用。
 * @stimulus 正常と各通知の拒否。
 * @observation 三段の実順序と元回復ID・結果。
 * @oracle 通知失敗はblocked、確認済みHome解放は保持。
 * @cleanup 実資源なし。
 * @boundary DI共通Owner自体の保証はDIの共通Lifecycle試験で確認する。
 */
test("資源終了通知とHome解放と最終通知の三段順序を維持する", async () => {
  for (const mode of ["normal", "closed", "completed"]) {
    const f = createAttemptExecutionFixture();
    const result = await f.run({
      onResourcesClosed: () => {
        f.events.push("closed");
        if (mode === "closed") throw Error("synthetic");
      },
      onCleanupCompleted: () => {
        f.events.push("completed");
        if (mode === "completed") throw Error("synthetic");
      },
    });
    assert.deepEqual(f.events, ["closed", "home", "completed"]);
    assert.equal(result.status, mode === "normal" ? "completed" : "blocked");
    assert.equal(result.homeLeaseReleased, true);
    assert.equal(result.cleanupConfirmed, true);
    assert.ok(result.recoveryId);
  }
});

test("通常のExecutor通知は元のHome解放が成功した場合だけ証拠になる", async () => {
  const clone = (value: object) =>
    Object.defineProperties({}, Object.getOwnPropertyDescriptors(value));
  const proxy = (value: object) =>
    new Proxy(value, {
      get: () => assert.fail("reference check must not read the Proxy"),
      getPrototypeOf: () =>
        assert.fail("reference check must not read the Proxy"),
      getOwnPropertyDescriptor: () =>
        assert.fail("reference check must not read the Proxy"),
    });
  for (const release of [false, true, "throws"] as const) {
    const released = release === true;
    const f = createAttemptExecutionFixture();
    const home = f.plan.stableLogicalHomeBindingHash;
    let before: AttemptTerminalObservation | undefined;
    let after: AttemptTerminalObservation | undefined;
    let notifiedCompletion: unknown;
    let notifiedObservation: unknown;
    let releases = 0;
    const checks: boolean[] = [];
    const result = await f.run(
      {
        onResourcesClosed: (notice) => {
          before = notice;
          checks.push(
            verifyAttemptResourcesClosed(
              notice,
              notice.operationId,
              notice.recoveryId,
              home,
            ),
          );
          checks.push(
            verifyAttemptResourcesClosed(
              { ...notice },
              notice.operationId,
              notice.recoveryId,
              home,
            ),
          );
          for (const alternate of [clone, proxy]) {
            checks.push(
              verifyAttemptResourcesClosed(
                alternate(notice),
                notice.operationId,
                notice.recoveryId,
                home,
              ),
            );
          }
        },
        onCleanupCompleted: (notice) => {
          after = notice;
          checks.push(
            verifyAttemptHomeRelease(
              notice,
              before,
              notice.operationId,
              notice.recoveryId,
              home,
            ),
          );
          checks.push(
            verifyAttemptHomeRelease(
              notice,
              before,
              notice.operationId,
              notice.recoveryId,
              "a different home",
            ),
          );
        },
        onCompleted: (completion, observation) => {
          notifiedCompletion = completion;
          notifiedObservation = observation;
        },
      },
      () => ({
        status: "acquired",
        lock: {
          assertLive: () => true,
          release: () => {
            releases++;
            if (release === "throws")
              throw Error("synthetic_home_release_failed");
            return release;
          },
        },
      }),
    );
    assert.deepEqual(checks, [true, false, false, false, released, false]);
    assert.ok(before);
    assert.ok(after);
    assert.equal(
      verifyAttemptResourcesClosed(
        before,
        before.operationId,
        before.recoveryId,
        home,
      ),
      false,
    );
    assert.equal(Object.getPrototypeOf(before), Object.prototype);
    assert.equal(Object.getPrototypeOf(after), Object.prototype);
    assert.equal(Object.getPrototypeOf(result), Object.prototype);
    assert.ok(
      Object.isFrozen(before) &&
        Object.isFrozen(after) &&
        Object.isFrozen(result),
    );
    assert.equal(result.homeLeaseReleased, released);
    assert.equal(result.cleanupConfirmed, released);
    assert.equal(result.manualRecoveryRequired, !released);
    assert.equal(result.recoveryId, before.recoveryId);
    assert.equal(after.recoveryId, before.recoveryId);
    if (!released)
      assert.equal(result.reason, "executor_attempt_cleanup_unconfirmed");
    assert.equal(notifiedCompletion, result);
    assert.equal(notifiedObservation, after);
    assert.equal(releaseAttemptHome(before).homeLeaseReleased, false);
    assert.equal(f.abandon(), false);
    assert.equal(releases, 1);
    assert.equal(verifyReleasedAttemptCompletion(result, after), released);
    assert.equal(verifyReleasedAttemptCompletion({ ...result }, after), false);
    assert.equal(verifyReleasedAttemptCompletion(result, { ...after }), false);
    const summary = "Synthetic review summary.";
    const reviewed = finalizeAttemptCompletion(
      {
        ...result,
        normalizedResult: {
          decision: "approved",
          findingCount: 0,
          findingDiagnostics: [],
        },
      },
      after,
      summary,
    );
    assert.equal(
      readReleasedAttemptReviewSummary(reviewed, after),
      released ? summary : null,
    );
    assert.equal(Object.hasOwn(reviewed, "reviewSummary"), false);
    assert.equal(JSON.stringify(reviewed).includes(summary), false);
    assert.equal(readReleasedAttemptFailureSummary(reviewed, after), null);
    // 実行役が報告した失敗の理由は、失敗の結果にだけ付き、完了・レビューには付かない。
    const reason = "Synthetic executor failure reason.";
    const failed = finalizeAttemptCompletion(
      {
        ...result,
        normalizedResult: {
          status: "failed",
          changedPaths: [],
          verificationCount: 0,
        },
      },
      after,
      undefined,
      reason,
    );
    assert.equal(
      readReleasedAttemptFailureSummary(failed, after),
      released ? reason : null,
    );
    assert.equal(readReleasedAttemptReviewSummary(failed, after), null);
    assert.equal(JSON.stringify(failed).includes(reason), false);
    assert.equal(readReleasedAttemptFailureSummary({ ...failed }, after), null);
    const completedExecutor = finalizeAttemptCompletion(
      {
        ...result,
        normalizedResult: {
          status: "completed",
          changedPaths: [],
          verificationCount: 0,
        },
      },
      after,
      undefined,
      reason,
    );
    assert.equal(
      readReleasedAttemptFailureSummary(completedExecutor, after),
      null,
    );
    assert.equal(
      readReleasedAttemptFailureSummary(
        finalizeAttemptCompletion(
          { ...result, normalizedResult: reviewed.normalizedResult },
          after,
          undefined,
          reason,
        ),
        after,
      ),
      null,
    );
    for (const alternate of [clone, proxy]) {
      assert.equal(
        verifyAttemptHomeRelease(
          alternate(after),
          before,
          after.operationId,
          after.recoveryId,
          home,
        ),
        false,
      );
      assert.equal(
        verifyReleasedAttemptCompletion(alternate(result), after),
        false,
      );
      assert.equal(
        verifyReleasedAttemptCompletion(result, alternate(after)),
        false,
      );
      assert.equal(
        readReleasedAttemptReviewSummary(alternate(reviewed), after),
        null,
      );
      assert.equal(
        readReleasedAttemptReviewSummary(reviewed, alternate(after)),
        null,
      );
    }
  }
});

/**
 * 通信故障と正規期限超過を元DI観測から別々に分類する。
 * @responsibility 任意の後続通知故障で一次失敗理由を上書きしない。
 * @trace ERB-UT-023
 * @precondition DIの有限Command観測のみ。
 * @stimulus Provider/setupのETIMEDOUTとProviderのPROCESS_FAILURE。
 * @observation 固定理由、同じ回復ID、内容非公開とHome終了。
 * @oracle 期限理由を一般例外へ変換しない。
 * @cleanup 実資源なし。
 * @boundary DI共通Owner自体の保証はDIの共通Lifecycle試験で確認する。
 */
test("DIの正規Timeoutと通信失敗を分け後着通知で上書きしない", async () => {
  for (const [key, code, reason] of [
    [
      "start_provider_attached",
      "PROCESS_FAILURE",
      "executor_attempt_failed_closed",
    ],
    ["start_provider_attached", "ETIMEDOUT", "provider_deadline_exceeded"],
    [
      "start_subscription_auth_probe_attached",
      "ETIMEDOUT",
      "docker_setup_deadline_exceeded",
    ],
  ] as const) {
    const f = createAttemptExecutionFixture();
    f.commandFailure(key, code);
    const diagnostics: AttemptDiagnosticNotice[] = [];
    const result = await f.run({
      onDiagnostic: (notice) => {
        diagnostics.push(notice);
      },
      onCleanupCompleted: () => {
        throw Error("late");
      },
    });
    assert.equal(result.status, "blocked");
    assert.equal(result.reason, reason);
    const settled = diagnostics.find(
      (n) => n.event === "coordinator_provider_boundary_settled",
    );
    assert.ok(
      settled?.event === "coordinator_provider_boundary_settled" &&
        settled.primaryFailure,
    );
    assert.equal(isPrimaryFailureDiagnostic(settled.primaryFailure), true);
    assert.equal(
      isPrimaryFailureDiagnostic({
        ...settled.primaryFailure,
        exceptionCode: "unknown free text",
      }),
      false,
    );
    if (code === "PROCESS_FAILURE")
      assert.equal(settled.primaryFailure.exceptionCode, "PROCESS_FAILURE");
    assert.ok(result.recoveryId);
    assert.equal(result.normalizedResult, null);
    assert.equal(result.cleanupConfirmed, true);
    assert.equal(f.releases(), 1);
  }
});

/**
 * 作成の前後で起きた技術失敗と、後続の回収を別々に搬送する。
 * @responsibility 同じ作成用途・停止点・回復参照を最後まで維持することを確かめる。
 * @trace ERB-UT-023
 * @boundary Executorと有限の隔離観測。例外から固定コードへの分類は隔離層が所有する。
 */
test("最初の作成の発行・待機失敗を保持し、実IDなしの回収を確定しない", async (t) => {
  const purpose = "create_subscription_auth_probe";
  for (const [stage, exceptionCode] of [
    ["start", "docker_effect_plan_invalid"],
    ["start", "unclassified_exception"],
    ["wait", "PROCESS_FAILURE"],
  ] as const)
    for (const mode of ["unknown", "observation_unavailable"] as const) {
      await t.test(`${stage}:${exceptionCode}:${mode}`, async () => {
        const f = createAttemptExecutionFixture();
        f.reportCreateTransportFailure(
          stage === "start"
            ? { purpose, stage, exceptionCode }
            : { purpose, stage },
        );
        f.transform((value) => ({
          ...value,
          cleanup: {
            confirmed: false,
            configCleanupConfirmed: mode !== "observation_unavailable",
            observations:
              mode === "observation_unavailable"
                ? []
                : value.resources.resources.map(({ key, request }) => ({
                    key,
                    observation:
                      request === "not_issued" ? "not_requested" : "unknown",
                  })),
          },
        }));
        const cleanup: AttemptTerminalObservation[] = [];
        const diagnostics: AttemptDiagnosticNotice[] = [];
        const outcome = await f.run({
          onDiagnostic(notice) {
            diagnostics.push(notice);
          },
          onCleanupCompleted(notice) {
            cleanup.push(notice);
          },
        });
        const settled = diagnostics[1];
        assert.ok(settled?.event === "coordinator_provider_boundary_settled");
        assert.equal(cleanup.length, 1);
        const first = cleanup[0];
        assert.ok(first);
        assert.equal(first.recoveryId, outcome.recoveryId);
        assert.equal(settled.recoveryId, outcome.recoveryId);
        assert.equal(first.primaryFailure, settled.primaryFailure);
        assert.deepEqual(
          first.resources?.toSorted((left, right) =>
            left.key.localeCompare(right.key),
          ),
          mode === "observation_unavailable"
            ? []
            : createPurposes
                .map((key) => ({
                  key,
                  observation: key === purpose ? "unknown" : "not_requested",
                }))
                .sort((left, right) => left.key.localeCompare(right.key)),
        );
        const failure = settled.primaryFailure;
        assert.ok(failure);
        assert.equal(failure.purpose, purpose);
        assert.equal(
          failure.stage,
          stage === "start" ? "command_start" : "command_wait",
        );
        assert.equal(failure.reason, "executor_attempt_failed_closed");
        assert.equal(failure.exceptionCode, exceptionCode);
        assert.equal(failure.commandHandleObtained, stage === "wait");
        assert.equal(failure.responseObserved, false);
        assert.equal(failure.receiptRecorded, false);
        assert.equal(failure.commandObservation, null);
        assert.deepEqual(f.issuedSteps(), [purpose]);
        const owned = outcome.resourceSnapshot?.resources.find(
          ({ key }) => key === purpose,
        );
        assert.ok(owned);
        assert.equal(owned.request, stage === "start" ? "unknown" : "issued");
        assert.equal(owned.identity.dockerId, null);
        assert.equal(outcome.status, "blocked");
        assert.equal(outcome.reason, "executor_attempt_cleanup_unconfirmed");
        assert.equal(outcome.cleanupConfirmed, false);
        assert.equal(settled.cleanupConfirmed, false);
        assert.equal(outcome.manualRecoveryRequired, true);
        assert.equal(f.releases(), 0);
      });
    }
});

/** 一つの試験通知の到着を、テスト側で成功・失敗として確定する。 @trace ERB-UT-023 */
function createNotificationGate() {
  let resolve!: () => void;
  let reject!: (reason: Error) => void;
  const promise = new Promise<void>((completed, failed) => {
    resolve = completed;
    reject = failed;
  });
  return { promise, resolve, reject };
}

const isolationPurposes = [
  "create_subscription_auth_probe",
  "start_subscription_auth_probe_attached",
  "create_internal_network",
  "create_egress_network",
  "create_proxy",
  "connect_proxy_egress",
  "create_provider",
  "start_proxy",
  "start_provider_attached",
] as const;

const createPurposes = [
  "create_subscription_auth_probe",
  "create_internal_network",
  "create_egress_network",
  "create_proxy",
  "create_provider",
] as const;

/**
 * 作成の応答待ち・受領通知待ちの取消を現行Executorへ届ける。
 * @trace ERB-UT-023
 * @boundary 取消・受領と終端は本番Executor。Processと資源回収は有限DI。耐久保存はCoordinatorの試験で確認する。
 */
test("五つの作成操作は取消と競合しても元実IDを渡し回収の確認を待つ", async (t) => {
  for (const purpose of createPurposes) {
    for (const mode of [
      "observation",
      "receipt",
      "rejected_receipt",
      "rejected_after_confirmed_cleanup",
    ] as const) {
      await t.test(`${purpose}:${mode}`, async () => {
        const fixture = createAttemptExecutionFixture();
        const ready = createNotificationGate();
        const next = createNotificationGate();
        const events: Array<"receipt" | "cleanup"> = [];
        const receipts: Array<
          Readonly<{ id: string; snapshot: di.ResourceSnapshot }>
        > = [];
        const terminal: AttemptTerminalObservation[] = [];
        const expectedId = "e".repeat(64);
        const receiptRejected = mode.startsWith("rejected_");
        fixture.observeCreate({
          purpose,
          dockerId: expectedId,
          ...(mode === "observation"
            ? {
                beforeObservation: () => {
                  ready.resolve();
                  return next.promise;
                },
              }
            : {}),
        });
        if (receiptRejected)
          fixture.reportNotificationFailureWithUnconfirmedCleanup();
        fixture.transform((result) => {
          events.push("cleanup");
          if (mode === "rejected_after_confirmed_cleanup")
            return {
              ...result,
              cleanup: {
                ...result.cleanup,
                confirmed: true,
                observations: result.resources.resources.map(
                  ({ key, request }) => ({
                    key,
                    observation:
                      request === "not_issued" ? "not_requested" : "absent",
                  }),
                ),
              },
            };
          return result;
        });
        const recoveryId = "docker-task.8fe79988-91a4-4ad2-85b7-62391eefff59";
        const pending = fixture.run(
          {
            async onResourceCreated(key, id, resources) {
              if (key !== purpose) return;
              receipts.push({ id, snapshot: resources.snapshot });
              events.push("receipt");
              if (mode !== "observation") {
                ready.resolve();
                await next.promise;
              }
              if (receiptRejected) throw Error("synthetic_receipt_rejected");
            },
            onCompleted(_result, observation) {
              terminal.push(observation);
            },
          },
          undefined,
          recoveryId,
        );
        try {
          assert.equal(
            await Promise.race([
              ready.promise.then(() => "waiting"),
              pending.then(() => "finished"),
            ]),
            "waiting",
          );
          assert.deepEqual(events, mode === "observation" ? [] : ["receipt"]);
          assert.equal((await fixture.cancel()).status, "requested");
        } finally {
          next.resolve();
          await pending;
        }
        const outcome = await pending;
        const confirmed = mode !== "rejected_receipt";
        assert.equal(outcome.status, receiptRejected ? "blocked" : "cancelled");
        assert.equal(
          outcome.reason,
          !confirmed
            ? "executor_attempt_cleanup_unconfirmed"
            : receiptRejected
              ? "docker_resource_receipt_unavailable"
              : "provider_operation_cancelled",
        );
        assert.equal(outcome.cancellationRequested, true);
        assert.equal(outcome.providerRequestStarted, false);
        assert.equal(outcome.recoveryId, recoveryId);
        assert.equal(outcome.normalizedResult, null);
        assert.equal(outcome.cleanupConfirmed, confirmed);
        assert.equal(outcome.homeLeaseReleased, confirmed);
        assert.equal(outcome.manualRecoveryRequired, !confirmed);
        assert.equal(fixture.releases(), confirmed ? 1 : 0);
        assert.deepEqual(
          fixture.issuedSteps(),
          isolationPurposes.slice(0, isolationPurposes.indexOf(purpose) + 1),
        );
        assert.deepEqual(events, ["receipt", "cleanup"]);
        assert.equal(receipts.length, 1);
        assert.equal(receipts[0]?.id, expectedId);
        assert.equal(receipts[0]?.snapshot, outcome.resourceSnapshot);
        assert.equal(
          outcome.resourceSnapshot?.resources.find(
            (resource) => resource.key === purpose,
          )?.identity.dockerId,
          expectedId,
        );
        assert.equal(terminal.length, 1);
        assert.equal(
          verifyReleasedAttemptCompletion(outcome, terminal[0]),
          confirmed,
        );
        assert.equal(
          terminal[0]?.primaryFailure?.reason ?? null,
          receiptRejected ? "docker_resource_receipt_unavailable" : null,
        );
      });
    }
  }
});

/**
 * 作成応答の失敗と取消の競合で、一次理由・回復参照と清掃結果を分ける。
 * @trace ERB-UT-023
 * @boundary 受領不能の技術観測は有限DI。分類・通知・同じHomeの終結は本番Executor。
 */
test("作成応答の失敗は取消に丸めず回収の可否と元の理由を分ける", async (t) => {
  const output = {
    status: 0,
    signal: null,
    stdout: "",
    stderr: "",
    outputExceeded: false,
  };
  const base = { elapsedMs: 1, errorCode: null };
  const observations = [
    {
      id: "invalid_id",
      command: {
        ...base,
        observation: { ...output, stdout: "not an id" },
        classification: {
          category: "completed",
          stdoutBytes: 9,
          stderrBytes: 0,
        },
        exitClass: "zero",
      },
      publicReason: "executor_attempt_failed_closed",
      isolationReason: "docker_isolation_receipt_missing",
      purposes: createPurposes,
    },
    {
      id: "deadline",
      command: {
        ...base,
        observation: null,
        classification: { category: "deadline_exceeded" },
        exitClass: "not_observed",
      },
      publicReason: "docker_setup_deadline_exceeded",
      isolationReason: "docker_isolation_command_failed",
      purposes: ["create_provider", "create_subscription_auth_probe"],
    },
    {
      id: "nonzero",
      command: {
        ...base,
        observation: { ...output, status: 1 },
        classification: {
          category: "nonzero_exit",
          stdoutBytes: 0,
          stderrBytes: 0,
        },
        exitClass: "one",
      },
      publicReason: "docker_setup_create_provider_failed",
      isolationReason: "docker_isolation_command_failed",
      purposes: ["create_provider"],
    },
    {
      id: "initial_auth_nonzero",
      command: {
        ...base,
        observation: {
          ...output,
          status: 1,
          stdout: "a".repeat(64),
          stderr: "synthetic-create-stderr-must-not-escape",
        },
        classification: {
          category: "nonzero_exit",
          stdoutBytes: 64,
          stderrBytes: Buffer.byteLength(
            "synthetic-create-stderr-must-not-escape",
          ),
        },
        exitClass: "one",
      },
      publicReason: "docker_setup_create_subscription_auth_probe_failed",
      isolationReason: "docker_isolation_command_failed",
      purposes: ["create_subscription_auth_probe"],
    },
    {
      id: "signal",
      command: {
        ...base,
        observation: { ...output, status: null, signal: "SIGTERM" },
        classification: {
          category: "signalled",
          stdoutBytes: 0,
          stderrBytes: 0,
        },
        exitClass: "signal",
      },
      publicReason: "provider_process_signalled",
      isolationReason: "docker_isolation_command_failed",
      purposes: ["create_provider"],
    },
    {
      id: "output_limit",
      command: {
        ...base,
        errorCode: "ENOBUFS",
        observation: { ...output, outputExceeded: true },
        classification: {
          category: "output_limit_exceeded",
          stdoutBytes: 0,
          stderrBytes: 0,
        },
        exitClass: "zero",
      },
      publicReason: "provider_output_limit_exceeded",
      isolationReason: "docker_isolation_command_failed",
      purposes: ["create_provider"],
    },
  ] as const satisfies readonly Readonly<{
    id: string;
    command: di.IsolationCommandResult;
    publicReason: string;
    isolationReason:
      | "docker_isolation_receipt_missing"
      | "docker_isolation_command_failed";
    purposes: readonly (typeof createPurposes)[number][];
  }>[];
  for (const scenario of observations) {
    for (const purpose of scenario.purposes) {
      for (const confirmed of [true, false]) {
        await t.test(`${purpose}:${scenario.id}:${confirmed}`, async () => {
          const fixture = createAttemptExecutionFixture();
          const ready = createNotificationGate();
          const next = createNotificationGate();
          const technicalId = "e".repeat(64);
          const recoveryId = "docker-task.8fe79988-91a4-4ad2-85b7-62391eefff59";
          const terminal: AttemptTerminalObservation[] = [];
          const receipts: string[] = [];
          const discoveries: Array<
            Readonly<{ key: string; id: string | null | undefined }>
          > = [];
          fixture.observeCreate({
            purpose,
            beforeObservation: () => {
              ready.resolve();
              return next.promise;
            },
            failure: {
              result: scenario.command,
              reason: scenario.isolationReason,
              ...(confirmed ? { discoveredId: technicalId } : {}),
            },
          });
          fixture.transform((result) => ({
            ...result,
            cleanup: {
              ...result.cleanup,
              confirmed,
              observations: result.resources.resources.map(
                ({ key, request }) => ({
                  key,
                  observation:
                    request === "not_issued"
                      ? "not_requested"
                      : key === purpose && !confirmed
                        ? "unknown"
                        : "absent",
                }),
              ),
            },
          }));
          const pending = fixture.run(
            {
              onResourceCreated(key) {
                receipts.push(key);
              },
              onResourceIdentified(key, preparation) {
                discoveries.push({
                  key,
                  id: preparation.snapshot.resources.find(
                    (resource) => resource.key === key,
                  )?.identity.dockerId,
                });
              },
              onCompleted(_result, observation) {
                terminal.push(observation);
              },
            },
            undefined,
            recoveryId,
          );
          try {
            assert.equal(
              await Promise.race([
                ready.promise.then(() => "waiting"),
                pending.then(() => "finished"),
              ]),
              "waiting",
            );
            assert.equal((await fixture.cancel()).status, "requested");
          } finally {
            next.resolve();
            await pending;
          }
          const outcome = await pending;
          assert.equal(outcome.status, "blocked");
          assert.equal(
            outcome.reason,
            confirmed
              ? scenario.publicReason
              : "executor_attempt_cleanup_unconfirmed",
          );
          assert.equal(outcome.cancellationRequested, true);
          assert.equal(outcome.providerRequestStarted, false);
          assert.equal(outcome.recoveryId, recoveryId);
          assert.equal(outcome.normalizedResult, null);
          assert.equal(outcome.cleanupConfirmed, confirmed);
          assert.equal(outcome.homeLeaseReleased, confirmed);
          assert.equal(outcome.manualRecoveryRequired, !confirmed);
          assert.equal(fixture.releases(), confirmed ? 1 : 0);
          assert.deepEqual(
            fixture.issuedSteps(),
            isolationPurposes.slice(0, isolationPurposes.indexOf(purpose) + 1),
          );
          assert.equal(receipts.includes(purpose), false);
          assert.deepEqual(
            discoveries,
            confirmed ? [{ key: purpose, id: technicalId }] : [],
          );
          assert.equal(
            outcome.resourceSnapshot?.resources.find(
              (resource) => resource.key === purpose,
            )?.identity.dockerId,
            confirmed ? technicalId : null,
          );
          assert.equal(terminal.length, 1);
          assert.equal(
            verifyReleasedAttemptCompletion(outcome, terminal[0]),
            confirmed,
          );
          assert.equal(
            terminal[0]?.primaryFailure?.reason,
            scenario.publicReason,
          );
          assert.equal(terminal[0]?.primaryFailure?.purpose, purpose);
        });
      }
    }
  }
});

/** 隔離の清掃待ちでの取消は、成功予定を止めるが先着した技術失敗は変えない。 @trace ERB-UT-023 */
test("清掃待ちの取消は内容を公開せず、先に確定した失敗理由は保持する", async () => {
  for (const hasFailure of [false, true]) {
    const f = createAttemptExecutionFixture();
    const cleaning = createNotificationGate();
    const allowCleanup = createNotificationGate();
    f.beforeCleanupCompletion(() => {
      cleaning.resolve();
      return allowCleanup.promise;
    });
    if (hasFailure) f.commandFailure("start_provider_attached", "ETIMEDOUT");
    const completion = f.run();
    try {
      assert.equal(
        await Promise.race([
          cleaning.promise.then(() => true),
          completion.then(() => false),
        ]),
        true,
      );
      assert.equal(f.releases(), 0);
      assert.equal((await f.cancel()).status, "requested");
    } finally {
      allowCleanup.resolve();
      await completion;
    }
    const result = await completion;
    assert.equal(f.calls(), 1);
    assert.equal(f.releases(), 1);
    assert.equal(result.cleanupConfirmed, true);
    assert.equal(result.cancellationRequested, true);
    assert.equal(result.status, hasFailure ? "blocked" : "cancelled");
    assert.equal(
      result.reason,
      hasFailure
        ? "provider_deadline_exceeded"
        : "provider_operation_cancelled",
    );
    assert.ok(result.recoveryId);
    assert.equal(result.normalizedResult, null);
    assert.equal(result.reviewFindings, null);
  }
});

/** 開始通知と隔離の待機エラーの到着順にかかわらず、最初の失敗を清掃結果と分けて保つ。 @trace ERB-UT-023 */
test("開始通知と待機エラーの先着理由を、清掃の確認可否と分けて保持する", async () => {
  for (const order of [
    "technical",
    "notification_throw",
    "notification_reject",
  ] as const) {
    for (const clean of [true, false]) {
      const f = createAttemptExecutionFixture();
      const providerObserved = createNotificationGate();
      const cleanupEntered = createNotificationGate();
      const cancellationIssued = createNotificationGate();
      const notification = createNotificationGate();
      f.beforeProviderObservation(() => providerObserved.promise);
      f.beforeCleanupCompletion(async () => cleanupEntered.resolve());
      f.onCancellation(() => cancellationIssued.resolve());
      f.commandFailure("start_provider_attached", "PROCESS_FAILURE");
      if (!clean)
        f.transform((value) => ({
          ...value,
          cleanup: {
            ...value.cleanup,
            confirmed: false,
            observations: value.cleanup.observations.map(({ key }) => ({
              key,
              observation: "unknown",
            })),
          },
        }));
      const started = createNotificationGate();
      const notices: AttemptDiagnosticNotice[] = [];
      let completionCount = 0;
      const completion = f.run({
        onStarted() {
          started.resolve();
          if (order === "notification_throw")
            throw Error("synthetic_notification_failure");
          return notification.promise;
        },
        onDiagnostic(notice) {
          notices.push(notice);
        },
        onCompleted() {
          completionCount++;
        },
      });
      try {
        assert.equal(
          await Promise.race([
            started.promise.then(() => true),
            completion.then(() => false),
          ]),
          true,
        );
        if (order === "technical") {
          providerObserved.resolve();
          await cleanupEntered.promise;
          notification.reject(Error("synthetic_late_notification"));
        } else {
          if (order === "notification_reject")
            notification.reject(Error("synthetic_early_notification"));
          await cancellationIssued.promise;
        }
      } finally {
        notification.resolve();
        providerObserved.resolve();
        await completion;
      }
      const result = await completion;
      const reason =
        order === "technical"
          ? "executor_attempt_failed_closed"
          : "executor_provider_start_observation_failed";
      const observed = notices.find(
        ({ event }) => event === "coordinator_provider_boundary_settled",
      );
      assert.equal(result.status, "blocked");
      assert.equal(
        result.reason,
        clean ? reason : "executor_attempt_cleanup_unconfirmed",
      );
      assert.equal(result.cleanupConfirmed, clean);
      assert.equal(result.manualRecoveryRequired, !clean);
      assert.equal(result.normalizedResult, null);
      assert.equal(
        result.recoveryId,
        "docker-task.11111111-2222-4333-8444-555555555555",
      );
      assert.equal(completionCount, 1);
      assert.equal(f.calls(), 1);
      assert.equal(f.releases(), clean ? 1 : 0);
      assert.ok(
        observed?.event === "coordinator_provider_boundary_settled" &&
          observed.primaryFailure,
      );
      assert.equal(observed.primaryFailure.purpose, "start_provider_attached");
      assert.equal(observed.primaryFailure.reason, reason);
      assert.equal(
        observed.primaryFailure.stage,
        order === "technical" ? "command_wait" : "provider_start_observation",
      );
      assert.equal(
        observed.primaryFailure.isolationFailure?.exceptionCode,
        "PROCESS_FAILURE",
      );
    }
  }
});

/** 実構成と元結果だけを共通DIの一生涯へ結合する。
 * @responsibility 当該Caseの入力・通知・技術結果の対応を確認する。
 * @trace ERB-UT-023
 * @precondition 当該Caseの有限代役又はRepository内の新品試験領域だけを使用する。
 * @stimulus Case名に示す正常・境界・失敗条件を同じ実装へ与える。
 * @observation 同じ呼出しの返却値・元実ID・要求順序と終了条件を観測する。
 * @oracle Case内の独立期待値と一致し、未確認を成功へ補完しない。
 * @cleanup 登録した代役を復元し、所有するPromiseと新品試験資源の終了を確認する。
 * @boundary ERB-UT-023=Direct Boundary: 明示したSource接続と有限技術境界。実AI・Dockerの成立を主張しない。
 */
test("通常Attemptは五資源・九操作を共通DIへ一回接続し元Snapshotを返す", async () => {
  const f = createAttemptExecutionFixture();
  const events: string[] = [];
  const result = await f.run({
    onCommandSubmitting: (key) => {
      events.push(key);
    },
  });
  assert.equal(f.calls(), 1);
  assert.strictEqual(f.request(), f.plan.isolationRequest);
  assert.equal("commands" in f.plan, false);
  assert.ok(Object.isFrozen(f.plan.isolationRequest));
  assert.ok(Object.isFrozen(f.plan.isolationRequest.resources));
  assert.ok(Object.isFrozen(f.plan.isolationRequest.resources[0]));
  assert.throws(() => {
    (f.plan.isolationRequest.resources as unknown as unknown[]).push({});
  }, TypeError);
  assert.equal(f.request()?.resources.length, 5);
  assert.deepEqual(
    Array.from(f.request()?.steps.map((step) => step.key) ?? []),
    Array.from(PURPOSES),
  );
  assert.deepEqual(events, Array.from(PURPOSES));
  assert.strictEqual(result.resourceSnapshot, f.snapshot());
  assert.equal(result.resourceSnapshot?.resources.length, 5);
  assert.equal(result.cleanupConfirmed, true);
  const primary = f.request()?.steps.at(-1);
  assert.equal(primary?.action, "run");
  if (primary?.action === "run") {
    assert.equal(primary.timeoutMs, 300_000);
    assert.equal(primary.deadlineOrigin, "started");
  }
});

/** Handle取得と応答観測は技術Ownerが報告した実際の段階を保持する。
 * @responsibility 当該Caseの入力・通知・技術結果の対応を確認する。
 * @trace ERB-UT-023
 * @precondition 当該Caseの有限代役又はRepository内の新品試験領域だけを使用する。
 * @stimulus Case名に示す正常・境界・失敗条件を同じ実装へ与える。
 * @observation 同じ呼出しの返却値・元実ID・要求順序と終了条件を観測する。
 * @oracle Case内の独立期待値と一致し、未確認を成功へ補完しない。
 * @cleanup 登録した代役を復元し、所有するPromiseと新品試験資源の終了を確認する。
 * @boundary ERB-UT-023=Direct Boundary: 明示したSource接続と有限技術境界。実AI・Dockerの成立を主張しない。
 */
test("通常Attemptは共通DIの一次失敗と未発行通知名を推測で変更しない", async () => {
  for (const stage of ["start", "wait", "notification"] as const) {
    const f = createAttemptExecutionFixture();
    f.fail({
      stepKey: "create_provider",
      stage,
      reason: "fixed_failure",
      kind: "threw",
      notification: stage === "notification" ? "onNotIssued" : null,
      commandHandleObtained: stage !== "start",
      responseObserved: stage === "notification",
      exceptionCode: "unknown",
    });
    let diagnostic:
      | import("../../src/lifecycle/types.ts").PrimaryFailureDiagnostic
      | null = null;
    let notIssued = 0;
    const result = await f.run({
      onCommandNotIssued: () => {
        notIssued++;
      },
      onDiagnostic: (notice) => {
        if (notice.event === "coordinator_provider_boundary_settled")
          diagnostic = notice.primaryFailure;
      },
    });
    const observed = diagnostic as
      | import("../../src/lifecycle/types.ts").PrimaryFailureDiagnostic
      | null;
    assert.equal(result.status, "blocked");
    assert.equal(
      observed?.stage,
      stage === "notification"
        ? "submission_record"
        : stage === "start"
          ? "command_start"
          : "command_wait",
    );
    assert.equal(observed?.commandHandleObtained, stage !== "start");
    assert.equal(observed?.responseObserved, stage === "notification");
    assert.equal(notIssued, stage === "notification" ? 1 : 0);
  }
});

/** 準備の入口で、固定namespaceと乱数・Home識別の形式を照合する。 @trace ERB-UT-023 */
test("Executorの準備は正規の資源名だけを構成し、乱数やHome識別の不正を拒否する", () => {
  const base = attemptPlan();
  const paths = {
    tmp: "C:/synthetic/tmp",
  };
  for (const provider of ["codex", "claude"] as const) {
    const request = {
      kind: "attempt",
      purpose: "task",
      taskRole: "executor",
      input: "Synthetic edit.",
      taskWorkload: SYNTHETIC_TASK_WORKLOAD,
      additionalHosts: [],
      selection: {
        provider,
        modelIdentifier: provider === "codex" ? "gpt-6.1-sol" : "opus",
        identifierKind: provider === "codex" ? "exact" : "alias",
        reasoningEffort: "medium",
        purpose: "task",
      },
      target: {
        ...attemptTarget(base, "C:/synthetic/work", paths.tmp),
        provider,
        workspaceProtection: SYNTHETIC_WORKSPACE_PROTECTION,
      },
    } as const;
    const expectedCalls: number[] = [];
    const normal = {
      randomBytes(size: number) {
        expectedCalls.push(size);
        return Buffer.alloc(size, 0x1a);
      },
    };
    const plan = boundary.prepareAttempt(normal, request, paths);
    assert.ok(plan);
    const suffix = "1a".repeat(8);
    assert.equal(
      plan.providerContainerName,
      `crdd-${provider}-${"a".repeat(16)}`,
    );
    assert.equal(plan.ownershipLabel, `crdd.executor.runtime=${suffix}`);
    assert.deepEqual(
      [
        plan.internalNetworkName,
        plan.egressNetworkName,
        plan.proxyContainerName,
        plan.authContainerName,
      ],
      ["internal", "egress", "proxy", "auth"].map(
        (name) => `crdd-${name}-${suffix}`,
      ),
    );
    assert.ok(
      plan.isolationRequest.resources.every(({ name }) => name.length <= 63),
    );
    assert.equal(plan.isolationRequest.proxy?.token, "1a".repeat(32));
    assert.deepEqual(expectedCalls, [8, 32]);
    for (const identity of [
      "",
      "a".repeat(63),
      "a".repeat(65),
      "A".repeat(64),
      "g".repeat(64),
    ]) {
      assert.equal(
        boundary.prepareAttempt(
          normal,
          {
            ...request,
            target: { ...request.target, providerHomeIdentityHash: identity },
          },
          paths,
        ),
        null,
      );
    }
    assert.equal(
      boundary.prepareAttempt(
        normal,
        {
          ...request,
          target: { ...request.target, provider: "CODEX" },
        },
        paths,
      ),
      null,
    );
    for (const bytes of [8, 32]) {
      for (const delta of [-1, 1]) {
        const wrongSize = {
          randomBytes: (size: number) =>
            Buffer.alloc(size === bytes ? size + delta : size),
        };
        assert.equal(boundary.prepareAttempt(wrongSize, request, paths), null);
      }
      const failure = Error("exact_random_failure");
      assert.throws(
        () =>
          boundary.prepareAttempt(
            {
              randomBytes(size) {
                if (size === bytes) throw failure;
                return Buffer.alloc(size);
              },
            },
            request,
            paths,
          ),
        (error: unknown) => error === failure,
      );
    }
    const wrongType = {
      randomBytes: (size: number) => new Uint8Array(size) as unknown as Buffer,
    };
    assert.equal(boundary.prepareAttempt(wrongType, request, paths), null);
  }
});

/**
 * 不正な資源名・Label・DigestをHome排他より前に拒否する。
 * @responsibility Executorが所有する五資源の生成・開始文法を固定する。
 * @trace ERB-UT-023
 * @precondition 本番準備から得た合成Plan。技術接続は呼ばれると失敗する。
 * @stimulus 名の欠測・不正文法・重複、LabelとDigestの変異を渡す。
 * @observation 開始拒否と技術接続の呼出し回数。
 * @oracle 全変異を拒否し、Home取得・DI要求は0。
 * @cleanup N/A: メモリ内の有限値のみ。
 * @boundary Executor開始入力。実資源観測は行わない。
 */
test("資源Identityと開始参照の不正はHome取得・DI要求より前に拒否する", () => {
  const { plan } = createAttemptExecutionFixture();
  assert.equal(boundary.isAttemptPlanValid(plan), true);
  const nameKeys = [
    "authContainerName",
    "providerContainerName",
    "proxyContainerName",
    "internalNetworkName",
    "egressNetworkName",
  ] as const;
  const reference = {
    recoveryId: "docker-task.11111111-2222-4333-8444-555555555555",
    homeBinding: plan.stableLogicalHomeBindingHash,
    recoveryCapability: {},
  };
  const cases = [
    ...[
      ...nameKeys.flatMap((key, index) =>
        nameKeys.slice(index + 1).map((other) => ({ [key]: plan[other] })),
      ),
      ...nameKeys.map((key) => ({ [key]: "invalid" })),
      { authContainerName: "" },
      { providerContainerName: "crdd-codex-invalid" },
      { internalNetworkName: plan.authContainerName },
      { ownershipLabel: "crdd.executor.runtime=invalid" },
      { providerImageDigest: "sha256:invalid" },
      { proxyImageDigest: "sha256:invalid" },
    ].map((change) => ({
      plan: { ...plan, ...change },
      management: {},
      reference,
    })),
    { plan, management: null, reference },
    {
      plan,
      management: {},
      reference: { ...reference, homeBinding: "f".repeat(64) },
    },
  ];
  for (const candidate of cases) {
    let technicalCalls = 0;
    const state = {
      controls: new WeakMap(),
      callbacks: {},
      acquireHomeLease: () => {
        technicalCalls++;
        throw Error("must_not_call");
      },
      prepareIsolation: () => {
        technicalCalls++;
        throw Error("must_not_call");
      },
      executeIsolation: () => {
        technicalCalls++;
        throw Error("must_not_call");
      },
    };
    const result = boundary.start(
      state,
      candidate.plan,
      candidate.management,
      candidate.reference,
    );
    assert.equal(result.status, "blocked");
    assert.equal(result.reason, "executor_attempt_plan_invalid");
    assert.equal(result.recoveryId, reference.recoveryId);
    assert.equal(technicalCalls, 0);
  }
});

/**
 * 認証Home環境の既存境界を構成Ownerの実本文で反証する。
 * @responsibility 予約環境名・不正名を拒否し、固定Home以外へ広げない。
 * @trace ERB-UT-023
 * @precondition Source本文だけを用い、実行・保存は行わない。
 * @stimulus 正規名、null、予約名と不正文法。
 * @observation 元環境値又はnull。
 * @oracle 不正値の補完・文字列変換なし。
 * @cleanup 局所VMのみ。実資源なし。
 * @boundary DI共通Owner自体の保証はDIの共通Lifecycle試験で確認する。
 */
test("Executorの認証環境構築は予約名を拒否し固定Homeだけを返す", async (t) => {
  const adapter = await import("@qual-lab/crdd-ai-adapter");
  const { plan } = createAttemptExecutionFixture();
  const execution = boundary.resolveProviderExecution(plan);
  assert.ok(execution);
  let homeVariable: string | null = null;
  t.mock.module(import.meta.resolve("@qual-lab/crdd-ai-adapter"), {
    namedExports: {
      ...adapter,
      getAuthenticationDefinition(provider: "claude" | "codex") {
        return {
          ...adapter.getAuthenticationDefinition(provider),
          homeEnvironmentVariable: homeVariable,
        };
      },
    },
  });
  const isolated: typeof import("../../src/lifecycle/attempt.ts") =
    await import(
      new URL(
        "../../src/lifecycle/attempt.ts?authentication-environment-test",
        import.meta.url,
      ).href
    );
  const configuration = () =>
    isolated.resolveIsolationCommandInput(
      plan,
      "C:/synthetic/tmp",
      "a".repeat(64),
      execution,
    );
  assert.deepEqual(configuration()?.authentication.environment, {});
  homeVariable = "CODEX_HOME";
  assert.deepEqual(configuration()?.authentication.environment, {
    CODEX_HOME: "/provider-home",
  });
  for (const name of [
    "",
    "HOME",
    "TMPDIR",
    "HTTP_PROXY",
    "HTTPS_PROXY",
    "ALL_PROXY",
    "NO_PROXY",
    "bad-name",
    "CODEX_HOME\0",
  ]) {
    homeVariable = name;
    assert.equal(configuration(), null, JSON.stringify(name));
  }
});
/**
 * 最後の受動診断中の取消を最終結果へ反映する。
 * @responsibility 取消受理と内容公開の矛盾を防ぎ、先行失敗と終了後拒否を保持する。
 * @trace ERB-UT-023
 * @boundary 実Attempt本文と有限DIだけ。実AI・Docker・Filesystemなし。
 * @precondition 実入力構築とAdapter本文。実Process・Docker・AIは使用しない。
 * @stimulus 終端診断中の取消は成功内容を公開せず先行失敗と終了後拒否を維持するの対照入力・故障条件を与える。
 * @observation 返却値・例外と、このCaseが捕捉する要求／通知の記録。
 * @oracle 終端診断中の取消は成功内容を公開せず先行失敗と終了後拒否を維持するという条件をassertionで判定する。
 * @cleanup このCaseのmock／hookで今回取得した資源を終了する。合成値だけのCaseは解放不要。
 */
test("終端診断中の取消は成功内容を公開せず先行失敗と終了後拒否を維持する", async () => {
  for (const earlierFailure of [false, true])
    for (const diagnosticThrows of [false, true]) {
      const f = createAttemptExecutionFixture();
      if (earlierFailure)
        f.commandFailure("start_provider_attached", "PROCESS_FAILURE");
      const accepted: Promise<CancelResult>[] = [];
      const afterCompletion: Promise<CancelResult>[] = [];
      let recoveryId: string | null = null;
      const result = await f.run({
        onDiagnostic: (notice) => {
          if (notice.event !== "coordinator_provider_boundary_settled") return;
          recoveryId = notice.recoveryId;
          accepted.push(f.cancel());
          if (diagnosticThrows) throw Error("passive_diagnostic_failure");
        },
        onCompleted: () => {
          afterCompletion.push(f.cancel());
        },
      });
      assert.equal((await accepted[0])?.status, "requested");
      assert.equal((await afterCompletion[0])?.status, "blocked");
      assert.equal(result.status, earlierFailure ? "blocked" : "cancelled");
      assert.equal(
        result.reason,
        earlierFailure
          ? "executor_attempt_failed_closed"
          : "provider_operation_cancelled",
      );
      assert.equal(result.cancellationRequested, true);
      assert.equal(result.normalizedResult, null);
      assert.equal(result.resultSha256, null);
      assert.equal(result.resultBytes, 0);
      assert.equal(result.reviewFindings, null);
      assert.equal(result.recoveryId, recoveryId);
      assert.equal(result.cleanupConfirmed, true);
      assert.equal(f.releases(), 1);
      assert.equal((await f.cancel()).status, "blocked");
    }
});

/** Home取得の失敗分類を開始拒否へ直接搬送し、DI Effectへ進まない。 @trace ERB-UT-023 */
test("Home取得の競合・初期化失敗・descriptor不明は同じ回復参照で開始を拒否する", () => {
  for (const mode of ["busy", "write", "close", "throw"] as const) {
    const f = createAttemptExecutionFixture();
    let acquisitions = 0;
    const result = f.startWithAcquisition(() => {
      acquisitions++;
      if (mode === "throw") throw Error("synthetic_acquisition_failure");
      return {
        status: "blocked",
        reason: mode === "busy" ? "lock_exists" : "lock_initialization_failed",
        reference: null,
        cleanupConfirmed: mode === "busy",
        descriptorClosed: mode !== "close",
      };
    });
    assert.equal(result.status, "blocked");
    assert.ok(result.status === "blocked");
    assert.equal(
      result.reason,
      mode === "write"
        ? "executor_provider_home_lock_initialization_failed"
        : mode === "close"
          ? "executor_provider_home_lock_descriptor_close_unconfirmed"
          : "executor_provider_home_lock_unavailable",
    );
    assert.equal(result.cleanupConfirmed, false);
    assert.equal(result.manualRecoveryRequired, true);
    assert.equal(
      result.recoveryId,
      "docker-task.11111111-2222-4333-8444-555555555555",
    );
    assert.equal(acquisitions, 1);
    assert.equal(f.releases(), 0);
    assert.equal(f.calls(), 0);
  }
});

/** 未確認資源を保全した場合だけ、終了後に元OwnerがHome解放を一回行える。 @trace ERB-UT-023 */
test("未確認で保持したHomeの明示解放は終了後の元Ownerに限る", async () => {
  const f = createAttemptExecutionFixture();
  f.transform((result) => ({
    ...result,
    cleanup: {
      ...result.cleanup,
      confirmed: false,
      observations: result.cleanup.observations.map(({ key }) => ({
        key,
        observation: "unknown",
      })),
    },
  }));
  const completion = f.run();
  assert.equal(f.abandon(), false);
  assert.equal(f.releases(), 0);
  const result = await completion;
  assert.equal(result.status, "blocked");
  assert.equal(result.reason, "executor_attempt_cleanup_unconfirmed");
  assert.equal(result.homeLeaseReleased, false);
  assert.equal(result.manualRecoveryRequired, true);
  assert.equal(
    result.recoveryId,
    "docker-task.11111111-2222-4333-8444-555555555555",
  );
  assert.deepEqual(await f.cancel(), { status: "blocked", reason: "invalid" });
  assert.equal(f.abandon({ managementCapability: {} }), false);
  assert.equal(f.abandon({ recoveryCapability: {} }), false);
  assert.equal(f.releases(), 0);
  assert.equal(f.abandon(), true);
  assert.equal(f.abandon(), false);
  assert.equal(f.releases(), 1);
});

/**
 * Provider Home排他の要求値を公開関数から導けることを確認する。
 * @responsibility 名前とIdentityが従来値と一致し、不正なbinding hashと所在を拒否する。
 * @trace ERB-UT-023
 * @precondition 値の構築と取得関数への受渡しだけを行い、実排他の取得はしない。
 * @stimulus 正規hash、大文字・短いhash、非文字列の所在を渡す。
 * @observation 返却した要求値、取得関数へ渡した要求、または固定拒否。
 * @oracle 既存の名前とIdentityをそのまま取得関数へ渡す。不正値では取得を呼ばない。
 * @cleanup N/A: Filesystemへ書き込まない。
 * @boundary 排他の実取得・解放は共通Lockの試験が所有する。
 */
test("Provider Home排他の要求値は従来の名前とIdentityを返す", async () => {
  const { acquireProviderHomeLock, readProviderHomeLockRequest } = await import(
    "../../src/index.ts"
  );
  const hash = "d".repeat(64);
  const directory = "C:\\synthetic-not-accessed\\homes";
  const expected = {
    directory,
    name: `executor.provider-home.${hash}.lock`,
    identity: `provider-home:${hash}`,
  };
  assert.deepEqual(readProviderHomeLockRequest(hash, directory), expected);
  assert.equal(
    Object.isFrozen(readProviderHomeLockRequest(hash, directory)),
    true,
  );
  const existingLock = Object.freeze({
    status: "blocked",
    reason: "lock_exists",
    reference: null,
    cleanupConfirmed: true,
    descriptorClosed: true,
  });
  const requests: (typeof expected)[] = [];
  const acquire = (request: typeof expected) => {
    requests.push(request);
    return existingLock;
  };
  assert.equal(acquireProviderHomeLock(hash, directory, acquire), existingLock);
  assert.deepEqual(requests, [expected]);
  for (const [bindingHash, place] of [
    ["D".repeat(64), directory],
    ["d".repeat(63), directory],
    [null, directory],
    [hash, null],
    [hash, 7],
  ] as const) {
    assert.equal(readProviderHomeLockRequest(bindingHash, place), null);
    assert.deepEqual(acquireProviderHomeLock(bindingHash, place, acquire), {
      status: "blocked",
      reason: "lock_input_invalid",
      reference: null,
      cleanupConfirmed: true,
      descriptorClosed: true,
    });
  }
  assert.deepEqual(requests, [expected]);
});
