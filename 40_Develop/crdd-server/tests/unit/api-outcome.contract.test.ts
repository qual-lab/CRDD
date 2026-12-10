/**
 * REST書込みと分割試行の通信結果の固定コード対応を検証する。
 * @responsibility HTTPとMCPの固定理由を維持し、ロックの内部参照を公開しないことを確認する。
 * @trace RFD-UT-036
 * @level UT
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  classifyAiSelectionFailure,
  classifyManagementWriteFailure,
  classifyRepositoryActionFailure,
  projectWorkAttemptOutcome,
  projectWorkDecisionOutcome,
  projectWorkDefinitionOutcome,
} from "../../src/transport/outcome.ts";

test("判断の既知競合・保存済み本文の公開不能・処置不明を区別する", () => {
  const blocked = { status: "blocked", reason: "workspace_busy" } as const;
  const conflict = projectWorkDecisionOutcome(blocked, true);
  assert.deepEqual(conflict.http, {
    status: 409,
    error: "work_decision_conflict",
    details: blocked,
  });
  assert.deepEqual(conflict.value, blocked);
  const restricted = {
    status: "blocked",
    reason: "decision_content_not_permitted",
  } as const;
  assert.equal(projectWorkDecisionOutcome(restricted, true).http.status, 400);
  assert.equal(projectWorkDecisionOutcome(restricted, false).http.status, 503);
  const unknown = {
    status: "unconfirmed",
    decisionId: "10000000-0000-4000-8000-000000000001",
  } as const;
  const pending = projectWorkDecisionOutcome(unknown, true);
  assert.deepEqual(pending.http, {
    status: 503,
    error: "execution_definition_unavailable",
    details: unknown,
  });
  assert.deepEqual(pending.value, unknown);
});

test("認可済みの保存拒否と処置未確定は同じ503でも両入口で区別する", () => {
  for (const input of [
    { status: "blocked", reason: "storage_unavailable" },
    { status: "unconfirmed" },
  ] as const) {
    const result = projectWorkDefinitionOutcome(input);
    assert.equal(result.kind, "failure");
    assert.equal(result.http.status, 503);
    assert.deepEqual(result.value, input);
    assert.ok("details" in result.http);
    assert.deepEqual(result.http.details, result.value);
  }
});

test("試行の結果を同じ分類からHTTPとMCPへ返し、HTTPの回復詳細を限定する", () => {
  const blocked = {
    status: "blocked",
    reason: "attempt_not_cancellable",
  } as const;
  const cancellation = projectWorkAttemptOutcome(blocked, "cancel");
  assert.deepEqual(cancellation, {
    kind: "failure",
    http: {
      status: 409,
      error: "work_attempt_not_cancellable",
      details: blocked,
    },
    value: blocked,
    toolError: true,
  });
  assert.deepEqual(projectWorkAttemptOutcome(blocked, "task").http, {
    status: 409,
    error: "work_attempt_not_ready",
    details: blocked,
  });
  const retryable = { status: "blocked", reason: "lock_contended" } as const;
  const retryHttp = {
    status: 503,
    error: "lock_contended",
    retryAfterSeconds: 1,
    details: retryable,
  };
  for (const reason of ["lock_contended", "work_contended"] as const) {
    const input = { status: "blocked", reason } as const;
    assert.deepEqual(projectWorkAttemptOutcome(input, "cancel"), {
      kind: "failure",
      http: retryHttp,
      value: retryable,
      toolError: true,
    });
    assert.deepEqual(projectWorkDecisionOutcome(input, true).http, retryHttp);
  }
  assert.deepEqual(projectWorkDefinitionOutcome(retryable).http, retryHttp);
  // 子の版・取得の待ちは、単発TaskとObjectiveの開始・継続で同じ理由を返す。
  for (const reason of [
    "workspace_submodule_fetch_required",
    "workspace_submodule_version_mismatch",
    "workspace_submodule_head_missing",
  ] as const) {
    const input = { status: "blocked", reason } as const;
    for (const kind of ["task", "objective"] as const)
      assert.deepEqual(projectWorkAttemptOutcome(input, kind), {
        kind: "failure",
        http: { status: 409, error: "work_attempt_not_ready", details: input },
        value: input,
        toolError: true,
      });
  }
  for (const reason of ["attempt_in_progress", "workspace_busy"] as const) {
    const input = { status: "blocked", reason } as const;
    assert.deepEqual(projectWorkAttemptOutcome(input, "task").http, {
      status: 409,
      error: "work_attempt_not_ready",
      details: input,
    });
  }
  const unavailable = {
    status: "blocked",
    reason: "attempt_dispatch_unavailable",
  } as const;
  assert.deepEqual(projectWorkAttemptOutcome(unavailable, "task").http, {
    status: 503,
    error: "execution_definition_unavailable",
    details: unavailable,
  });
  assert.deepEqual(
    projectWorkAttemptOutcome({ status: "missing" }, "objective").http,
    {
      status: 404,
      error: "work_definition_not_found",
    },
  );
  assert.deepEqual(
    projectWorkAttemptOutcome({ status: "missing" }, "task").http,
    {
      status: 404,
      error: "work_attempt_not_found",
    },
  );
  assert.deepEqual(
    projectWorkAttemptOutcome({ status: "unconfirmed" }, "task").http,
    {
      status: 503,
      error: "execution_definition_unavailable",
    },
  );
  const uncertain = {
    status: "unconfirmed",
    reason: "publication_unconfirmed",
    recoveryId: "work-write.fixture",
  } as const;
  assert.deepEqual(projectWorkAttemptOutcome(uncertain, "task"), {
    kind: "failure",
    http: {
      status: 503,
      error: "execution_definition_unavailable",
      details: uncertain,
    },
    value: uncertain,
    toolError: true,
  });
  const queueUnknown = {
    status: "unconfirmed",
    reason: "queue_unconfirmed",
    taskId: "task-a",
    attemptId: "attempt-a",
  } as const;
  const queueOutcome = projectWorkAttemptOutcome(queueUnknown, "task");
  assert.equal(queueOutcome.kind, "failure");
  assert.deepEqual(queueOutcome.value, queueUnknown);
  assert.equal("details" in queueOutcome.http, true);
  if ("details" in queueOutcome.http)
    assert.deepEqual(queueOutcome.http.details, queueUnknown);
  const queued = {
    status: "queued",
    taskId: "task-a",
    attemptId: "attempt-a",
  } as const;
  assert.deepEqual(projectWorkAttemptOutcome(queued, "objective"), {
    kind: "attempt_accepted",
    http: { status: 202 },
    value: queued,
  });
});

test("試行の受付・取消・不存在・回復の公開結果に内部ロック情報を引き継がない", () => {
  const pair = { taskId: "task-a", attemptId: "attempt-a" } as const;
  const internal = {
    reference: { directory: "C:/not-public/locks", generation: "fixture" },
  };
  for (const value of [
    { status: "saved", state: "paused" },
    { status: "cancelled", ...pair },
    { status: "continuation_accepted" },
    { status: "queued", ...pair },
    { status: "cancellation_requested", ...pair },
    { status: "missing" },
    {
      status: "unconfirmed",
      reason: "lock_unconfirmed",
      recoveryId: "work-write.fixture",
      ...pair,
    },
  ] as const) {
    const result = { ...value, ...internal };
    const outcome = projectWorkAttemptOutcome(result, "task");
    assert.deepEqual(outcome.value, value);
    if ("details" in outcome.http)
      assert.deepEqual(outcome.http.details, value);
  }
});

test("AI選定は失敗状態から公開可能な詳細を区別する", () => {
  assert.equal(
    classifyAiSelectionFailure(
      "blocked",
      "ai_selection_config_invalid",
      false,
      false,
    ),
    undefined,
  );
  assert.equal(
    classifyAiSelectionFailure(
      "blocked",
      "ai_selection_config_invalid",
      true,
      false,
    )?.status,
    400,
  );
  assert.equal(
    classifyAiSelectionFailure(
      "blocked",
      "ai_selection_boundary_unconfirmed",
      false,
      false,
    )?.status,
    503,
  );
  assert.equal(
    classifyAiSelectionFailure(
      "blocked",
      "ai_selection_access_unconfirmed",
      true,
      true,
    )?.includeDetails,
    false,
  );
});

test("Gitの確認済み拒否・競合・観測不明を認可拒否と区別する", () => {
  for (const reason of [
    "prepare_rejected",
    "unprepare_rejected",
    "revision_creation_rejected",
    "publication_rejected",
  ])
    assert.equal(
      classifyRepositoryActionFailure({ status: "blocked", reason }).status,
      422,
    );
  assert.equal(
    classifyRepositoryActionFailure({
      status: "blocked",
      reason: "publication_revision_changed",
    }).status,
    409,
  );
  assert.equal(
    classifyRepositoryActionFailure({
      status: "unknown",
      reason: "publication_result_unknown",
    }).status,
    503,
  );
  assert.equal(
    classifyRepositoryActionFailure({
      status: "blocked",
      reason: "prepare_external_filter_unavailable",
    }).status,
    503,
  );
  assert.equal(
    classifyManagementWriteFailure({
      status: "rejected",
      reason: "management_revision_conflict",
    }).status,
    409,
  );
  assert.equal(
    classifyManagementWriteFailure({
      status: "rejected",
      reason: "management_request_rejected",
    }).status,
    403,
  );
});
