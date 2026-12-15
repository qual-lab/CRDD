/**
 * coordinator:system:verification-result-recordの検証範囲を定義する。
 *
 * @packageDocumentation
 * @responsibility coordinator:system:verification-result-recordが所有する検証責務を実行する。
 * @trace ERP-ST-004
 * @level ST
 * @scope verification、result、record
 * @boundary ERP-ST-004=System/E2E: Producer→Writer→公開結果→再観測入口
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import test, { type TestContext } from "node:test";
import { pathToFileURL } from "node:url";
import { deflateSync } from "node:zlib";
import { SIGNED_GENERAL_TASK_PUBLIC_REASONS } from "../support/verification-result-reasons.ts";
import {
  isCanonicalVerificationRecoveryId,
  projectVerificationResult,
  runRecordedVerification,
} from "../support/verification-result-record.ts";
import { createRepositoryTestDirectory } from "../support/repository-test-directory.ts";
import { coordinatorTaskPublicReasons } from "../../src/lifecycle/validation.ts";

const packageRoot = path.resolve(import.meta.dirname, "../..");
/**
 * fixtureのTest準備責務を実行する。
 *
 * @responsibility fixtureがTest Caseへ渡す前提状態または観測値を決定論的に構築する。
 * @trace ERP-ST-004
 * @precondition 呼出し元Test Caseが必要な入力を渡す。
 * @stimulus fixtureを呼び出す。
 * @observation 返却値、生成fixtureまたは観測値を取得する。
 * @oracle 呼出し元Test Caseが期待条件を判定できる形で結果を返す。
 * @cleanup 呼出し元Test Caseまたは登録済みhookが作成資源を清掃する。
 * @boundary ERP-ST-004=Direct Boundary: coordinator Test Source→対象契約
 */
function fixture(t: TestContext) {
  // 試験領域は実体を確かめた`.crdd-tmp/tests`の直下にだけ作り、同じ実体だけを片付ける。
  // 片付けは実体の識別子を読むため、先にこの試験の差替えを戻す。
  const area = createRepositoryTestDirectory("verification-record-");
  const root = area.path;
  t.after(() => {
    t.mock.restoreAll();
    area.cleanup();
  });
  const git = path.join(root, ".git");
  for (const directory of [
    path.join(git, "info"),
    path.join(git, "objects", "info"),
    path.join(git, "objects", "pack"),
    path.join(git, "refs", "heads"),
    path.join(git, "refs", "tags"),
  ])
    fs.mkdirSync(directory, { recursive: true });
  fs.writeFileSync(
    path.join(git, "config"),
    "[core]\nrepositoryformatversion = 0\nbare = false\n",
  );
  /**
   * objectのTest準備責務を実行する。
   *
   * @responsibility objectがTest Caseへ渡す前提状態または観測値を決定論的に構築する。
   * @trace ERP-ST-004
   * @precondition 呼出し元Test Caseが必要な入力を渡す。
   * @stimulus objectを呼び出す。
   * @observation 返却値、生成fixtureまたは観測値を取得する。
   * @oracle 呼出し元Test Caseが期待条件を判定できる形で結果を返す。
   * @cleanup 呼出し元Test Caseまたは登録済みhookが作成資源を清掃する。
   * @boundary ERP-ST-004=Direct Boundary: coordinator Test Source→対象契約
   */
  function object(type: string, body: string) {
    const bytes = Buffer.from(`${type} ${Buffer.byteLength(body)}\0${body}`);
    const hash = createHash("sha1").update(bytes).digest("hex");
    const target = path.join(git, "objects", hash.slice(0, 2), hash.slice(2));
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, deflateSync(bytes));
    return hash;
  }
  const tree = object("tree", "");
  const commit = object(
    "commit",
    `tree ${tree}\nauthor Test <test@example.invalid> 0 +0000\ncommitter Test <test@example.invalid> 0 +0000\n\nfixture\n`,
  );
  fs.writeFileSync(path.join(git, "HEAD"), `${commit}\n`);
  fs.writeFileSync(path.join(root, ".gitignore"), "/.crdd/\n/.crdd-tmp/\n");
  return root;
}
/**
 * storeのTest準備責務を実行する。
 *
 * @responsibility storeがTest Caseへ渡す前提状態または観測値を決定論的に構築する。
 * @trace ERP-ST-004
 * @precondition 呼出し元Test Caseが必要な入力を渡す。
 * @stimulus storeを呼び出す。
 * @observation 返却値、生成fixtureまたは観測値を取得する。
 * @oracle 呼出し元Test Caseが期待条件を判定できる形で結果を返す。
 * @cleanup 呼出し元Test Caseまたは登録済みhookが作成資源を清掃する。
 * @boundary ERP-ST-004=Direct Boundary: coordinator Test Source→対象契約
 */
function store(root: string) {
  return path.join(root, ".crdd-tmp", "tests");
}
/**
 * resultPathのTest準備責務を実行する。
 *
 * @responsibility resultPathがTest Caseへ渡す前提状態または観測値を決定論的に構築する。
 * @trace ERP-ST-004
 * @precondition 呼出し元Test Caseが必要な入力を渡す。
 * @stimulus resultPathを呼び出す。
 * @observation 返却値、生成fixtureまたは観測値を取得する。
 * @oracle 呼出し元Test Caseが期待条件を判定できる形で結果を返す。
 * @cleanup 呼出し元Test Caseまたは登録済みhookが作成資源を清掃する。
 * @boundary ERP-ST-004=Direct Boundary: coordinator Test Source→対象契約
 */
function resultPath(root: string, id: string | null) {
  assert.ok(id);
  return path.join(store(root), id, "result.json");
}
const SUCCESS = Object.freeze({
  status: "completed",
  reason: "signed_recovery_matrix_verified",
  cleanupConfirmed: true,
  manualRecoveryRequired: false,
});

/**
 * 保持Workspaceの元UUIDを非Authorityの診断として保存する。
 * @responsibility 新しい保存台帳なしで終了未確認の対象を追跡する。
 * @trace ERP-ST-004
 * @precondition 元UUIDと固定の保持理由。
 * @stimulus 正常値、不正値、getterと子結果を既存投影へ渡す。
 * @observation 記録用fieldと自由文非混入。
 * @oracle UUIDだけをそのまま保持し、欠測を完了へ変換しない。
 * @cleanup 純粋投影のみ。
 * @boundary 検証結果→既存記録。処置Authorityは発行しない。
 */
test("Workspace保持情報は元UUIDと固定理由だけを記録し削除Authorityにしない", () => {
  const id = "11111111-1111-4111-8111-111111111111";
  const valid = {
    workspaceId: id,
    workspaceCleanupConfirmed: false,
    workspaceCleanupReason: "verification_workspace_retained",
  };
  const summary = projectVerificationResult({ ...valid, results: [valid] });
  assert.equal(summary.workspaceId, id);
  assert.equal(summary.workspaceCleanupConfirmed, false);
  assert.equal(summary.workspaceCleanupReason, valid.workspaceCleanupReason);
  assert.equal(
    (summary.results as Record<string, unknown>[])[0]?.workspaceId,
    id,
  );
  let called = false;
  const missing = projectVerificationResult({
    get workspaceId() {
      called = true;
      return id;
    },
    workspaceCleanupReason: "PRIVATE_PATH",
  });
  assert.equal(called, false);
  assert.equal(missing.workspaceId, null);
  assert.equal(missing.workspaceCleanupConfirmed, null);
  assert.equal(missing.workspaceCleanupReason, null);
  assert.equal(
    projectVerificationResult({ workspaceId: "C:/PRIVATE" }).workspaceId,
    null,
  );
});
/**
 * failureのTest準備責務を実行する。
 *
 * @responsibility failureがTest Caseへ渡す前提状態または観測値を決定論的に構築する。
 * @trace ERP-ST-004
 * @precondition 呼出し元Test Caseが必要な入力を渡す。
 * @stimulus failureを呼び出す。
 * @observation 返却値、生成fixtureまたは観測値を取得する。
 * @oracle 呼出し元Test Caseが期待条件を判定できる形で結果を返す。
 * @cleanup 呼出し元Test Caseまたは登録済みhookが作成資源を清掃する。
 * @boundary ERP-ST-004=Direct Boundary: coordinator Test Source→対象契約
 */
const failure = () => ({
  status: "blocked",
  reason: "signed_recovery_matrix_failed_closed",
  cleanupConfirmed: false,
  manualRecoveryRequired: true,
  effectStateUnknown: true,
});

/**
 * 既知値だけ保存し、自由文・秘密風文字列・getter・proxyを実行しないを検証する。
 *
 * @responsibility 既知値だけ保存し、自由文・秘密風文字列・getter・proxyを実行しないの合否判定を所有する。
 * @trace ERP-ST-004
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 既知値だけ保存し、自由文・秘密風文字列・getter・proxyを実行しないの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary ERP-ST-004=Direct Boundary: coordinator Test Source→対象契約
 */
test("既知値だけ保存し、自由文・秘密風文字列・getter・proxyを実行しない", () => {
  let wasGetterCalled = false;
  const id = "docker-task.00000000-0000-4000-8000-aaaaaaaaaaaa";
  const projected = projectVerificationResult({
    status: "completed",
    reason: "secret_password_value",
    message: "PRIVATE_MESSAGE",
    dockerRecoveryId: id,
    dockerRecoveryIds: [id, "PRIVATE_TOKEN"],
    get cleanupConfirmed() {
      wasGetterCalled = true;
      return true;
    },
    attemptedRouteCount: Infinity,
    reviewerDecision: "changes_requested",
    reviewerFindingCount: 1,
    reviewerProjectedTargetExact: false,
    reviewerProjectedTargetClassification: "missing_lf",
    results: [
      {
        status: "blocked",
        reason: "provider_turn_limit_exceeded",
        output: "PRIVATE_OUTPUT",
      },
    ],
  });
  assert.equal(projected.reason, "unknown");
  assert.equal(projected.cleanupConfirmed, null);
  assert.equal(projected.attemptedRouteCount, null);
  assert.equal(projected.reviewerDecision, "changes_requested");
  assert.equal(projected.reviewerFindingCount, 1);
  assert.equal(projected.reviewerProjectedTargetExact, false);
  assert.equal(projected.reviewerProjectedTargetClassification, "missing_lf");
  assert.equal(projected.recoveryFieldsComplete, false);
  assert.deepEqual(projected.dockerRecoveryIds, [id]);
  assert.equal(wasGetterCalled, false);
  assert.doesNotMatch(JSON.stringify(projected), /PRIVATE|secret_password/u);
  assert.equal(
    projectVerificationResult(
      new Proxy(
        {},
        {
          getPrototypeOf() {
            throw new Error("must not execute");
          },
        },
      ),
    ).status,
    "unknown",
  );
  assert.equal(
    projectVerificationResult({ results: Array(13).fill(SUCCESS) })
      .resultsComplete,
    false,
  );
});

/**
 * 新しいSource観測を安全な固定投影へ接続する。
 * @responsibility 新版Source値と未移行Producerの旧配布値を混同せず保存する。
 * @trace ERP-ST-004
 * @precondition 正常Hash、Git値と固定Scopeを使用する。
 * @stimulus 正常値、各不正値、getter、秘密風自由文と子結果を渡す。
 * @observation 保存用結果の四fieldと状態、非公開fieldの不存在。
 * @oracle 不正値はnullで、内部実体や自由文は保存せず、旧ProducerのHash投影を壊さない。
 * @cleanup N/A: 局所投影のみでFilesystemを書き換えない。
 * @boundary 検証Producer→共有記録用投影。
 */
test("Source観測は固定語彙とHashで投影し旧Producerの配布情報を保つ", () => {
  assert.equal(
    projectVerificationResult({ reviewerFindingCount: 65 })
      .reviewerFindingCount,
    65,
  );
  for (const count of [-1, 0.5, Number.MAX_SAFE_INTEGER + 1])
    assert.equal(
      projectVerificationResult({ reviewerFindingCount: count })
        .reviewerFindingCount,
      null,
    );
  // Scopeを出すProducerはないため、投影に含めない。
  assert.equal(
    Object.hasOwn(
      projectVerificationResult({
        sourceScope: "crdd-development-source-snapshot",
      }),
      "sourceScope",
    ),
    false,
  );
  const valid = {
    sourceSha256: "a".repeat(64),
    crddCommit: "b".repeat(40),
    crddTree: "c".repeat(40),
    sourceObservationStatus: "matched",
    signatureRequired: false,
  };
  const normal = projectVerificationResult({
    ...valid,
    manifestHash: "d".repeat(64),
    sourceIdentitySha256: "PRIVATE_IDENTITY",
    root: "PRIVATE_ROOT",
    results: [valid],
  });
  for (const [key, value] of Object.entries(valid))
    assert.equal(normal[key], value, key);
  assert.equal(normal.manifestHash, "d".repeat(64));
  assert.doesNotMatch(JSON.stringify(normal), /PRIVATE/u);
  const child = (normal.results as Array<Record<string, unknown>>)[0];
  assert.ok(child);
  assert.equal(child.sourceSha256, valid.sourceSha256);
  for (const [key, value] of [
    ["sourceSha256", "secret_value"],
    ["sourceObservationStatus", "PRIVATE_STATE"],
  ] as const) {
    assert.equal(
      projectVerificationResult({ ...valid, [key]: value })[key],
      key === "sourceObservationStatus" ? "unknown" : null,
    );
  }
  let calls = 0;
  for (const key of ["sourceSha256", "sourceObservationStatus"]) {
    const value = Object.defineProperty({}, key, {
      enumerable: true,
      get() {
        calls += 1;
        throw new Error("must_not_read");
      },
    });
    assert.equal(
      projectVerificationResult(value)[key],
      key === "sourceObservationStatus" ? "unknown" : null,
    );
  }
  assert.equal(calls, 0);
});

/**
 * Provider境界の固定診断理由を自由文へ戻さず保存することを検証する。
 *
 * @responsibility 署名E2Eで発生し得る固定Provider理由と未知の自由文を区別して記録する。
 * @trace ERP-ST-004
 * @precondition Runtime所有の固定理由と、許可されていない秘密風文字列を入力する。
 * @stimulus projectVerificationResultで記録用投影を生成する。
 * @observation 投影後のreasonを観測する。
 * @oracle 固定理由は保持し、未知の自由文はunknownへ閉じる。
 * @cleanup N/A: Process内の値だけを使用する。
 * @boundary ERP-ST-004=Direct Boundary: coordinator Test Source→対象契約
 */
test("Provider境界の固定診断理由を安全に保存する", () => {
  for (const reason of [
    "provider_task_executor_shape_invalid",
    ...SIGNED_GENERAL_TASK_PUBLIC_REASONS,
    ...coordinatorTaskPublicReasons,
  ]) {
    assert.equal(
      projectVerificationResult({ status: "blocked", reason }).reason,
      reason,
    );
  }
  assert.equal(
    projectVerificationResult({
      status: "blocked",
      reason: "provider_secret_password_value",
    }).reason,
    "unknown",
  );
});

/** 模擬Providerの公開理由は保存し、未知の理由は同じ接頭辞でも保存しない。 @trace ERP-ST-004 */
test("回復Matrixの固定失敗理由だけを検証記録に保存する", () => {
  const cases = [
    ["timeout", "executor_probe_deadline_exceeded"],
    ["output_limit", "executor_probe_output_limit_exceeded"],
    ["invalid_output", "docker_isolation_probe_invalid_output"],
    ["nonzero_exit", "executor_probe_execution_envelope_invalid"],
  ];
  const result = projectVerificationResult({
    status: "verified",
    scenarios: [
      ...cases.map(([scenario, reason]) => ({
        status: "blocked",
        scenario,
        reason,
      })),
      {
        status: "blocked",
        scenario: "timeout",
        reason: "executor_probe_private_value",
      },
    ],
  });
  assert.equal(result.scenariosComplete, true);
  assert.ok(Array.isArray(result.scenarios));
  assert.deepEqual(
    result.scenarios.map(({ scenario, reason }) => [scenario, reason]),
    [...cases, ["timeout", "unknown"]],
  );
});

/**
 * 配布Identityと作業対象Execution Identityと経路不一致分類を別々に保存するを検証する。
 *
 * @responsibility 配布Identityと作業対象Execution Identityと経路不一致分類を別々に保存するの合否判定を所有する。
 * @trace ERP-ST-004
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 配布Identityと作業対象Execution Identityと経路不一致分類を別々に保存するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary ERP-ST-004=Direct Boundary: coordinator Test Source→対象契約
 */
test("配布Identityと作業対象Execution Identityと経路不一致分類を別々に保存する", () => {
  const projected = projectVerificationResult({
    status: "blocked",
    reason: "signed_reviewer_boundary_integration_incomplete",
    validationFailure: "execution_identity_mismatch",
    crddCommit: "a".repeat(40),
    crddTree: "b".repeat(40),
    executionCommit: "c".repeat(40),
    executionTree: "d".repeat(40),
    results: [
      {
        status: "blocked",
        reason: "signed_general_task_execution_repository_changed",
        executionCommit: "c".repeat(40),
        executionTree: "d".repeat(40),
      },
    ],
  });
  assert.equal(projected.validationFailure, "execution_identity_mismatch");
  assert.equal(projected.crddCommit, "a".repeat(40));
  assert.equal(projected.crddTree, "b".repeat(40));
  assert.equal(projected.executionCommit, "c".repeat(40));
  assert.equal(projected.executionTree, "d".repeat(40));
  const child = (projected.results as readonly Record<string, unknown>[])[0];
  assert.equal(
    child?.reason,
    "signed_general_task_execution_repository_changed",
  );
  assert.equal(child?.executionCommit, "c".repeat(40));
  assert.equal(child?.executionTree, "d".repeat(40));
});

/**
 * subdirectoryからも最寄りRepositoryへ開始・終了を別記録し、元結果を変更しないを検証する。
 *
 * @responsibility subdirectoryからも最寄りRepositoryへ開始・終了を別記録し、元結果を変更しないの合否判定を所有する。
 * @trace ERP-ST-004
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus subdirectoryからも最寄りRepositoryへ開始・終了を別記録し、元結果を変更しないの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary ERP-ST-004=Direct Boundary: coordinator Test Source→対象契約
 */
test("subdirectoryからも最寄りRepositoryへ開始・終了を別記録し、元結果を変更しない", async (t) => {
  const root = fixture(t);
  const cwd = path.join(root, "package");
  fs.mkdirSync(cwd);
  const outcome = await runRecordedVerification(
    "recovery",
    cwd,
    async () => SUCCESS,
    failure,
  );
  assert.equal(outcome.exitCode, 0);
  assert.equal(outcome.result, SUCCESS);
  assert.equal(outcome.recordingOutcome, "saved");
  assert.equal(fs.existsSync(path.join(cwd, ".crdd")), false);
  const target = resultPath(root, outcome.recordId);
  const record = JSON.parse(fs.readFileSync(target, "utf8"));
  assert.equal(record.summary.cleanupConfirmed, true);
  assert.equal(record.authorityConferred, false);
  assert.equal(record.repositoryRevisionIsExecutionVersion, false);
  assert.equal(record.executionOutcome, "returned");
  const completion = JSON.parse(
    fs.readFileSync(path.join(path.dirname(target), "complete.json"), "utf8"),
  );
  assert.equal(completion.recordId, record.recordId);
  assert.equal(completion.startedAt, record.startedAt);
  assert.equal(
    completion.resultSha256,
    createHash("sha256").update(fs.readFileSync(target)).digest("hex"),
  );
  assert.equal(
    fs.existsSync(path.join(path.dirname(target), "started.json")),
    true,
  );
  assert.doesNotMatch(fs.readFileSync(target, "utf8"), /PRIVATE|test@example/u);
});

/**
 * 実formatter由来のprobe／hostとTaskの回復IDを値を変えずに記録するを検証する。
 *
 * @responsibility 実formatter由来のprobe／hostとTaskの回復IDを値を変えずに記録するの合否判定を所有する。
 * @trace ERP-ST-004
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 実formatter由来のprobe／hostとTaskの回復IDを値を変えずに記録するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary ERP-ST-004=Direct Boundary: coordinator Test Source→対象契約
 */
test("固定Host参照とTaskの回復IDを値を変えずに記録し旧Tokenを拒否する", () => {
  const nonce = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
  const digest = "a".repeat(64);
  const manyIds = Array.from(
    { length: 257 },
    (_, index) =>
      `docker-task.00000000-0000-4000-8000-${index.toString(16).padStart(12, "0")}`,
  );
  const many = projectVerificationResult({ dockerRecoveryIds: manyIds });
  assert.deepEqual(many.dockerRecoveryIds, manyIds);
  assert.equal(many.recoveryFieldsComplete, true);
  const first = manyIds[0];
  const last = manyIds[256];
  const unreadableList = [last, first];
  let arrayGetterCalls = 0;
  let propertyGetterCalls = 0;
  Object.defineProperty(unreadableList, "1", {
    enumerable: true,
    get: () => {
      arrayGetterCalls++;
      return first;
    },
  });
  for (const [input, expected, complete] of [
    [{ dockerRecoveryId: null, dockerRecoveryIds: [] }, [], true],
    [{ dockerRecoveryId: first, dockerRecoveryIds: [first] }, [first], true],
    [{ dockerRecoveryId: null, dockerRecoveryIds: manyIds }, manyIds, true],
    [{ dockerRecoveryIds: [...manyIds, last] }, manyIds, false],
    [{ dockerRecoveryId: first, dockerRecoveryIds: manyIds }, manyIds, false],
    [
      { dockerRecoveryId: first, dockerRecoveryIds: [last] },
      [first, last],
      false,
    ],
    [{ dockerRecoveryId: null, dockerRecoveryIds: [first] }, [first], false],
    [{ dockerRecoveryId: first, dockerRecoveryIds: [] }, [first], false],
    [
      { dockerRecoveryId: first, dockerRecoveryIds: unreadableList },
      [first],
      false,
    ],
    [
      { dockerRecoveryIds: [...manyIds, "PRIVATE_RECOVERY_SECRET"] },
      manyIds,
      false,
    ],
    [
      Object.defineProperty({ dockerRecoveryId: first }, "dockerRecoveryIds", {
        enumerable: true,
        get: () => {
          propertyGetterCalls++;
          return [last];
        },
      }),
      [first],
      false,
    ],
  ] as const) {
    const result = projectVerificationResult(input);
    assert.deepEqual(result.dockerRecoveryIds, expected);
    assert.equal(result.recoveryFieldsComplete, complete);
    assert.doesNotMatch(JSON.stringify(result), /PRIVATE_RECOVERY_SECRET/u);
  }
  assert.equal(arrayGetterCalls, 0);
  assert.equal(propertyGetterCalls, 0);
  const probe = "host-operation.OP-123456";
  assert.equal(isCanonicalVerificationRecoveryId(probe, "host"), true);
  for (const id of [
    probe,
    "host-operation.OP-654321",
    `docker-task.00000000-0000-4000-8000-${digest.slice(0, 12)}`,
  ]) {
    const result = projectVerificationResult({ recoveryId: id });
    assert.equal(result.recoveryId, id);
    assert.equal(result.recoveryFieldsComplete, true);
  }
  for (const id of [
    "PRIVATE_RECOVERY_SECRET",
    `docker.${"a".repeat(2048)}`,
    probe.replace("OP-", "UNKNOWN-"),
    `host.crdd-coordinator-doctor-test.${nonce}.${digest}`,
    `docker.crdd-coordinator-doctor-test.${nonce}.${nonce}.${digest}`,
  ]) {
    const result = projectVerificationResult({ recoveryId: id });
    assert.equal(result.recoveryId, null);
    assert.equal(result.recoveryFieldsComplete, false);
    assert.equal(isCanonicalVerificationRecoveryId(id, "host"), false);
  }
});

/**
 * 実行が停止・例外でも記録し、保存成功を実行成功へ変えないを検証する。
 *
 * @responsibility 実行が停止・例外でも記録し、保存成功を実行成功へ変えないの合否判定を所有する。
 * @trace ERP-ST-004
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 実行が停止・例外でも記録し、保存成功を実行成功へ変えないの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary ERP-ST-004=Direct Boundary: coordinator Test Source→対象契約
 */
test("実行が停止・例外でも記録し、保存成功を実行成功へ変えない", async (t) => {
  const root = fixture(t);
  const blocked = { ...failure(), effectStateUnknown: false };
  const returned = await runRecordedVerification(
    "recovery",
    root,
    async () => blocked,
    failure,
  );
  assert.equal(returned.exitCode, 2);
  assert.equal(returned.recordingOutcome, "saved");
  let wasFailureHandled = false;
  const thrown = await runRecordedVerification(
    "recovery",
    root,
    async () => {
      throw new Error("PRIVATE_EXCEPTION");
    },
    () => {
      wasFailureHandled = true;
      return failure();
    },
  );
  assert.equal(wasFailureHandled, true);
  assert.equal(thrown.executionOutcome, "threw");
  const text = fs.readFileSync(resultPath(root, thrown.recordId), "utf8");
  assert.doesNotMatch(text, /PRIVATE_EXCEPTION/u);
  assert.equal(JSON.parse(text).summary.effectStateUnknown, true);
});

/**
 * 不正Git境界・保存先link・開始書込み失敗なら検証callbackを呼ばないを検証する。
 *
 * @responsibility 不正Git境界・保存先link・開始書込み失敗なら検証callbackを呼ばないの合否判定を所有する。
 * @trace ERP-ST-004
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 不正Git境界・保存先link・開始書込み失敗なら検証callbackを呼ばないの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary ERP-ST-004=Direct Boundary: coordinator Test Source→対象契約
 */
test("不正Git境界・保存先link・開始書込み失敗なら検証callbackを呼ばない", async (t) => {
  const root = fixture(t);
  const foreign = path.join(root, "foreign");
  fs.mkdirSync(foreign);
  fs.symlinkSync(foreign, path.join(root, ".crdd-tmp"), "junction");
  let wasVerificationCalled = false;
  /**
   * executeVerificationのTest準備責務を実行する。
   *
   * @responsibility executeVerificationがTest Caseへ渡す前提状態または観測値を決定論的に構築する。
   * @trace ERP-ST-004
   * @precondition 呼出し元Test Caseが必要な入力を渡す。
   * @stimulus executeVerificationを呼び出す。
   * @observation 返却値、生成fixtureまたは観測値を取得する。
   * @oracle 呼出し元Test Caseが期待条件を判定できる形で結果を返す。
   * @cleanup 呼出し元Test Caseまたは登録済みhookが作成資源を清掃する。
   * @boundary ERP-ST-004=Direct Boundary: coordinator Test Source→対象契約
   */
  const executeVerification = async () => {
    wasVerificationCalled = true;
    return SUCCESS;
  };
  assert.equal(
    (
      await runRecordedVerification(
        "recovery",
        root,
        executeVerification,
        failure,
      )
    ).recordingOutcome,
    "start_failed",
  );
  assert.deepEqual(fs.readdirSync(foreign), []);
  fs.unlinkSync(path.join(root, ".crdd-tmp"));
  fs.writeFileSync(path.join(foreign, ".git"), "invalid");
  assert.equal(
    (
      await runRecordedVerification(
        "recovery",
        foreign,
        executeVerification,
        failure,
      )
    ).recordingOutcome,
    "start_failed",
  );
  const original = fs.writeFileSync;
  const mock = t.mock.method(
    fs,
    "writeFileSync",
    (...args: Parameters<typeof fs.writeFileSync>) => {
      if (typeof args[0] === "number") throw new Error("injected_disk_failure");
      return original(...args);
    },
  );
  assert.equal(
    (
      await runRecordedVerification(
        "recovery",
        root,
        executeVerification,
        failure,
      )
    ).recordingOutcome,
    "start_failed",
  );
  mock.mock.restore();
  assert.equal(wasVerificationCalled, false);
});

/**
 * 実行成功後の保存衝突・directory置換は上書きせず、実行結果と区別するを検証する。
 *
 * @responsibility 実行成功後の保存衝突・directory置換は上書きせず、実行結果と区別するの合否判定を所有する。
 * @trace ERP-ST-004
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 実行成功後の保存衝突・directory置換は上書きせず、実行結果と区別するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary ERP-ST-004=Direct Boundary: coordinator Test Source→対象契約
 */
test("実行成功後の保存衝突・directory置換は上書きせず、実行結果と区別する", async (t) => {
  const root = fixture(t);
  const outcome = await runRecordedVerification(
    "recovery",
    root,
    async () => {
      const id = fs.readdirSync(store(root))[0];
      assert.ok(id);
      fs.writeFileSync(path.join(store(root), id, "result.json"), "existing");
      return SUCCESS;
    },
    failure,
  );
  assert.equal(outcome.exitCode, 2);
  assert.equal(outcome.recordingOutcome, "finish_failed");
  assert.equal(outcome.result?.cleanupConfirmed, true);
  assert.equal(
    fs.readFileSync(resultPath(root, outcome.recordId), "utf8"),
    "existing",
  );
  const other = fixture(t);
  const replaced = await runRecordedVerification(
    "recovery",
    other,
    async () => {
      const id = fs.readdirSync(store(other))[0];
      assert.ok(id);
      const target = path.join(store(other), id);
      fs.renameSync(target, `${target}-retained`);
      fs.mkdirSync(target);
      return SUCCESS;
    },
    failure,
  );
  assert.equal(replaced.recordingOutcome, "finish_failed");
  assert.equal(fs.existsSync(resultPath(other, replaced.recordId)), false);
});

/**
 * 終了記録の短読・読戻し差・file同定差は実行結果を保持して保存失敗にするを検証する。
 *
 * @responsibility 終了記録の短読・読戻し差・file同定差は実行結果を保持して保存失敗にするの合否判定を所有する。
 * @trace ERP-ST-004
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 終了記録の短読・読戻し差・file同定差は実行結果を保持して保存失敗にするの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary ERP-ST-004=Direct Boundary: coordinator Test Source→対象契約
 */
test("終了記録の短読・読戻し差・file同定差は実行結果を保持して保存失敗にする", async (t) => {
  for (const mutation of ["short_read", "readback_bytes", "file_identity"]) {
    const root = fixture(t);
    const openSync = fs.openSync;
    const readSync = fs.readSync;
    const lstatSync = fs.lstatSync;
    const closeSync = fs.closeSync;
    let resultDescriptor: number | null = null;
    let injectionCalls = 0;
    let closeCalls = 0;
    let startedBytes: Buffer | null = null;
    let restoreMocks = () => {};
    let outcome: Awaited<ReturnType<typeof runRecordedVerification>>;
    try {
      outcome = await runRecordedVerification(
        "recovery",
        root,
        async () => {
          const id = fs.readdirSync(store(root))[0];
          assert.ok(id);
          startedBytes = fs.readFileSync(
            path.join(store(root), id, "started.json"),
          );
          const openMock = t.mock.method(
            fs,
            "openSync",
            (...args: Parameters<typeof fs.openSync>) => {
              const descriptor = openSync(...args);
              if (args[0] === path.join(store(root), id, "result.json"))
                resultDescriptor = descriptor;
              return descriptor;
            },
          );
          const readMock = t.mock.method(
            fs,
            "readSync",
            (...readArguments: unknown[]) => {
              if (
                readArguments[0] !== resultDescriptor ||
                mutation === "file_identity"
              )
                return Reflect.apply(readSync, fs, readArguments) as number;
              injectionCalls += 1;
              if (mutation === "short_read") return 0;
              const count = Reflect.apply(
                readSync,
                fs,
                readArguments,
              ) as number;
              const buffer = readArguments[1];
              assert.ok(Buffer.isBuffer(buffer));
              assert.ok(count > 0);
              buffer[0] = (buffer[0] ?? 0) ^ 1;
              return count;
            },
          );
          const statMock = t.mock.method(
            fs,
            "lstatSync",
            (...statArguments: unknown[]) => {
              const stats = Reflect.apply(lstatSync, fs, statArguments);
              if (
                mutation === "file_identity" &&
                statArguments[0] === path.join(store(root), id, "result.json")
              ) {
                injectionCalls += 1;
                Object.defineProperty(stats, "ino", { value: stats.ino + 1n });
              }
              return stats;
            },
          );
          const closeMock = t.mock.method(
            fs,
            "closeSync",
            (descriptor: number) => {
              if (descriptor === resultDescriptor) closeCalls += 1;
              return closeSync(descriptor);
            },
          );
          restoreMocks = () => {
            openMock.mock.restore();
            readMock.mock.restore();
            statMock.mock.restore();
            closeMock.mock.restore();
          };
          return SUCCESS;
        },
        failure,
      );
    } finally {
      restoreMocks();
    }
    assert.equal(injectionCalls, 1, mutation);
    assert.equal(closeCalls, 1, mutation);
    assert.equal(outcome.recordingOutcome, "finish_failed");
    assert.equal(outcome.executionOutcome, "returned");
    assert.equal(outcome.result, SUCCESS);
    assert.equal(outcome.exitCode, 2);
    const directory = path.dirname(resultPath(root, outcome.recordId));
    assert.equal(fs.existsSync(path.join(directory, "complete.json")), false);
    assert.deepEqual(
      fs.readFileSync(path.join(directory, "started.json")),
      startedBytes,
    );
  }
});

/**
 * 同時runと旧件数境界超過の保存を検証する。
 *
 * @responsibility UUIDの分離と既存記録の保全を確認する。
 * @trace ERP-ST-004
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 同時runと256件の既存項目がある保存先への追加を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary ERP-ST-004=Direct Boundary: coordinator Test Source→対象契約
 */
test("同時runは別UUIDへ保存し、旧256件を超えても既存記録を保持する", async (t) => {
  const root = fixture(t);
  const outcomes = await Promise.all(
    Array.from({ length: 4 }, () =>
      runRecordedVerification("recovery", root, async () => SUCCESS, failure),
    ),
  );
  assert.equal(new Set(outcomes.map((value) => value.recordId)).size, 4);
  for (const outcome of outcomes)
    assert.equal(outcome.recordingOutcome, "saved");
  for (let i = 4; i < 256; i++)
    fs.writeFileSync(path.join(store(root), `partial-${i}`), "partial");
  let wasVerificationCalled = false;
  const full = await runRecordedVerification(
    "recovery",
    root,
    async () => {
      wasVerificationCalled = true;
      return SUCCESS;
    },
    failure,
  );
  assert.equal(full.recordingOutcome, "saved");
  assert.equal(wasVerificationCalled, true);
  assert.equal(fs.readdirSync(store(root)).length, 257);
});

/**
 * 実子が開始後に終了してもstartedが残り、成功記録は生成しないを検証する。
 *
 * @responsibility 実子が開始後に終了してもstartedが残り、成功記録は生成しないの合否判定を所有する。
 * @trace ERP-ST-004
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 実子が開始後に終了してもstartedが残り、成功記録は生成しないの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary ERP-ST-004=Direct Boundary: coordinator Test Source→対象契約
 */
test("Host Process: 実子が開始後に終了してもstartedが残り、成功記録は生成しない", (t) => {
  const root = fixture(t);
  const entry = path.join(root, "abrupt-exit.ts");
  const moduleUrl = pathToFileURL(
    path.join(packageRoot, "tests/support/verification-result-record.ts"),
  ).href;
  fs.writeFileSync(
    entry,
    `import { runRecordedVerification } from ${JSON.stringify(moduleUrl)};\nawait runRecordedVerification('recovery', process.cwd(), async () => process.exit(31), () => ({}));\n`,
  );
  const child = spawnSync(process.execPath, [entry], {
    cwd: root,
    encoding: "utf8",
    windowsHide: true,
    timeout: 30_000,
  });
  assert.equal(child.status, 31, child.stderr);
  const ids = fs.readdirSync(store(root));
  assert.equal(ids.length, 1);
  assert.ok(ids[0]);
  assert.deepEqual(fs.readdirSync(path.join(store(root), ids[0])), [
    "started.json",
  ]);
});

/**
 * 終了記録のflush失敗と大容量正常記録を区別する。
 *
 * @responsibility 保存故障を成功にせず、容量だけで正常記録を拒否しない。
 * @trace ERP-ST-004
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus flush失敗と旧32KiBを超える正常記録を渡す。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary ERP-ST-004=Direct Boundary: coordinator Test Source→対象契約
 */
test("終了記録のflush失敗は保存成功にせず、大容量正常記録は保存する", async (t) => {
  const root = fixture(t);
  let restore = () => {};
  const flushFailure = await runRecordedVerification(
    "recovery",
    root,
    async () => {
      const mocked = t.mock.method(fs, "fsyncSync", () => {
        throw new Error("injected_flush_failure");
      });
      restore = () => mocked.mock.restore();
      return SUCCESS;
    },
    failure,
  );
  restore();
  assert.equal(flushFailure.recordingOutcome, "finish_failed");
  assert.equal(flushFailure.result?.cleanupConfirmed, true);
  assert.equal(
    fs.existsSync(
      path.join(
        path.dirname(resultPath(root, flushFailure.recordId)),
        "complete.json",
      ),
    ),
    false,
  );
  const ids = Array.from(
    { length: 257 },
    (_value, i) =>
      `docker-task.00000000-0000-4000-8000-${i.toString(16).padStart(12, "0")}`,
  );
  const large = await runRecordedVerification(
    "recovery",
    root,
    async () => ({
      ...SUCCESS,
      results: Array.from({ length: 12 }, () => ({
        ...SUCCESS,
        dockerRecoveryIds: ids,
      })),
    }),
    failure,
  );
  assert.equal(large.recordingOutcome, "saved");
  const saved = fs.readFileSync(resultPath(root, large.recordId), "utf8");
  assert.ok(Buffer.byteLength(saved) > 32 * 1024);
  const results = JSON.parse(saved).summary.results;
  assert.equal(results.length, 12);
  for (const result of results) {
    assert.deepEqual(result.dockerRecoveryIds, ids);
    assert.equal(result.recoveryFieldsComplete, true);
  }
});

/**
 * 固定Recovery検証入口から試験Producer拒否を実記録と端末出力へ接続する。
 *
 * @responsibility 署名拒否に依存せず、実Dockerを使用しない公開CLIと実Recorderの接続を確認する。
 * @trace ERP-ST-004
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 実子Processの最初のProducerだけを一回拒否し、試験Repositoryを読むGit以外の外部Process要求を禁止する。
 * @observation Producer到達数、外部Process要求数、公開JSON、stderr、開始・結果・完了記録。
 * @oracle Producer一回・Git以外の外部Process要求0、exit2、公開結果と保存summaryの一致を要求する。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary ERP-ST-004=Direct Boundary: coordinator Test Source→対象契約
 */
test("Host Process: 固定Recovery検証入口はProducer拒否を実Dockerなしで最終記録へ接続する", (t) => {
  const root = fixture(t);
  const preload = `
    import cp from "node:child_process";
    import { syncBuiltinESMExports } from "node:module";
    import { mock } from "node:test";
    let producerCalls = 0;
    let processCalls = 0;
    // 試験の記録補助はGit CLIで試験Repositoryを読む。Git以外の外部Process（Docker等）は禁止する。
    const gitFileSync = cp.execFileSync;
    for (const name of ["spawn", "spawnSync", "exec", "execSync", "execFile", "execFileSync", "fork"])
      mock.method(cp, name, (...args) => {
        if (name === "execFileSync" && args[0] === "git") return Reflect.apply(gitFileSync, cp, args);
        processCalls++;
        throw new Error("external_process_forbidden");
      });
    syncBuiltinESMExports();
    mock.module(${JSON.stringify(pathToFileURL(path.join(packageRoot, "tests/system/manual/verify-simulated-provider-failures.ts")).href)}, {
      namedExports: { verifySimulatedProviderFailures: () => {
        producerCalls++;
        throw new Error("signed_recovery_matrix_failed_closed");
      } },
    });
    process.on("exit", () => process.stderr.write("CRDD_RECORD_TEST " + JSON.stringify({ producerCalls, processCalls }) + "\\n"));
  `;
  const child = spawnSync(
    process.execPath,
    [
      "--experimental-test-module-mocks",
      "--import",
      `data:text/javascript,${encodeURIComponent(preload)}`,
      path.join(packageRoot, "tests/system/manual/verify-recovery-matrix.ts"),
    ],
    { cwd: root, encoding: "utf8", windowsHide: true, timeout: 30_000 },
  );
  assert.equal(child.status, 2, child.stderr);
  assert.equal(child.signal, null);
  assert.equal(child.error, undefined);
  const result = JSON.parse(child.stdout);
  assert.equal(result.status, "blocked");
  assert.equal(
    result.contract,
    "crdd-coordinator/signed-recovery-matrix-verification",
  );
  assert.equal(result.reason, "signed_recovery_matrix_failed_closed");
  const observations = [...child.stderr.matchAll(/^CRDD_RECORD_TEST (.+)$/gmu)];
  assert.equal(observations.length, 1);
  assert.deepEqual(JSON.parse(observations[0]?.[1] ?? "null"), {
    producerCalls: 1,
    processCalls: 0,
  });
  assert.match(child.stderr, /一時的に試験結果を保存しました/u);
  assert.doesNotMatch(
    child.stdout,
    /CRDD_RECORD_TEST|一時的に試験結果を保存しました/u,
  );
  const ids = fs.readdirSync(store(root));
  assert.equal(ids.length, 1);
  const target = resultPath(root, ids[0] ?? null);
  assert.deepEqual(fs.readdirSync(path.dirname(target)).sort(), [
    "complete.json",
    "result.json",
    "started.json",
  ]);
  const record = JSON.parse(fs.readFileSync(target, "utf8"));
  assert.deepEqual(record.summary, projectVerificationResult(result));
  assert.equal(record.executionOutcome, "returned");
  const started = JSON.parse(
    fs.readFileSync(path.join(path.dirname(target), "started.json"), "utf8"),
  );
  const complete = JSON.parse(
    fs.readFileSync(path.join(path.dirname(target), "complete.json"), "utf8"),
  );
  assert.equal(record.recordId, started.recordId);
  assert.equal(complete.recordId, record.recordId);
  assert.equal(complete.startedAt, started.startedAt);
  assert.equal(
    complete.resultSha256,
    createHash("sha256").update(fs.readFileSync(target)).digest("hex"),
  );
});
