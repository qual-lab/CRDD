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
  projectWorkspaceGitOutcome,
  workspaceGitBlockedReasons,
} from "../../src/transport/outcome.ts";
import { projectRepositoryActionResult } from "../../src/service/repository.ts";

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
  // 未展開・取得待ちの子は、単発TaskとObjectiveの開始・継続で同じ理由を返す。
  for (const reason of [
    "workspace_submodule_fetch_required",
    "workspace_submodule_unexpanded",
    "workspace_submodule_uncommitted",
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
  assert.deepEqual(projectWorkDecisionOutcome(unavailable, true), {
    kind: "failure",
    http: {
      status: 503,
      error: "execution_definition_unavailable",
      details: unavailable,
    },
    value: unavailable,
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

/** 作業領域どうしの取り込み・取得・プル・子の操作の理由は明示表で分類し、未分類を既知の拒否にしない。 @trace RFD-IT-029 */
test("作業領域のGit操作は明示表で分類し、未分類と結果不明を503で返す", () => {
  const expected = {
    invalid_input: [400, "invalid_request"],
    commit_merge_input_invalid: [400, "invalid_request"],
    retrieval_input_invalid: [400, "invalid_request"],
    workspace_submodule_invalid_input: [400, "invalid_request"],
    not_authorized: [404, "resource_not_found"],
    retrieval_not_authorized: [403, "retrieval_not_authorized"],
    git_commit_identity_unavailable: [403, "git_commit_identity_unavailable"],
    workspace_missing: [404, "resource_not_found"],
    workspace_submodule_not_found: [404, "resource_not_found"],
    workspace_busy: [409, "workspace_conflict"],
    commit_merge_conflict: [409, "workspace_conflict"],
    commit_merge_worktree_changes: [409, "workspace_conflict"],
    retrieval_upstream_not_configured: [409, "workspace_conflict"],
    workspace_submodule_conflict: [409, "workspace_conflict"],
    retrieval_rejected: [422, "repository_action_rejected"],
    retrieval_url_unsupported: [422, "repository_action_rejected"],
    remote_host_unverified: [422, "remote_host_unverified"],
    remote_authentication_failed: [422, "remote_authentication_failed"],
    retrieval_target_unavailable: [503, "workspace_unavailable"],
    workspace_submodule_unconfirmed: [503, "workspace_submodule_unconfirmed"],
  } as const;
  for (const [reason, [status, error]] of Object.entries(expected)) {
    assert.ok(Object.hasOwn(workspaceGitBlockedReasons, reason), reason);
    const value = { status: "blocked", reason } as const;
    const projected = projectWorkspaceGitOutcome(value);
    assert.equal(projected.kind, "failure");
    assert.equal(projected.http.status, status, reason);
    assert.equal(projected.http.error, error, reason);
    assert.deepEqual(projected.value, {
      ...value,
      reason: reason === "invalid_input" ? "invalid_request" : reason,
    });
    assert.equal(projected.toolError, true);
  }
  // 片付けの撤去（H1）と理由名の統一（H4）で、旧い理由は表に残さない。
  for (const reason of [
    "workspace_submodule_unsent_commits",
    "workspace_submodule_input_invalid",
  ])
    assert.equal(Object.hasOwn(workspaceGitBlockedReasons, reason), false);
  // 表にない拒否と結果不明は、既知の拒否にせず503で返す。
  // 表にない拒否は、MCPでもstatus: unconfirmedとして返す（F4）。
  for (const value of [
    { status: "blocked", reason: "future_unclassified_reason" },
    { status: "unconfirmed", reason: "commit_merge_outcome_unknown" },
    { status: "unconfirmed", reason: "retrieval_outcome_unknown" },
  ] as const) {
    const expectedValue = { status: "unconfirmed", reason: value.reason };
    const projected = projectWorkspaceGitOutcome(value);
    assert.deepEqual(projected.http, {
      status: 503,
      error: "workspace_outcome_unconfirmed",
      details: expectedValue,
    });
    assert.deepEqual(projected.value, expectedValue);
    assert.equal(projected.toolError, true);
  }
  // 衝突した既存の子は、workspace_submodule_conflictの拒否にだけ添えて返す（M2）。
  const conflict = {
    status: "blocked",
    reason: "workspace_submodule_conflict",
    details: { name: "deps/lib", path: null },
  } as const;
  assert.deepEqual(projectWorkspaceGitOutcome(conflict).http, {
    status: 409,
    error: "workspace_conflict",
    details: conflict,
  });
  assert.deepEqual(
    projectWorkspaceGitOutcome({
      status: "blocked",
      reason: "workspace_submodule_changed",
      details: { name: "deps/lib", path: null },
    }).value,
    { status: "blocked", reason: "workspace_submodule_changed" },
  );
  // 単体の送信でホストを確認できない・認証できないことも、送信していない既知の拒否として区別する。
  for (const reason of [
    "remote_host_unverified",
    "remote_authentication_failed",
  ] as const)
    assert.deepEqual(
      classifyRepositoryActionFailure({ status: "blocked", reason }),
      { status: 422, error: reason, includeDetails: true },
    );
  assert.equal(
    classifyRepositoryActionFailure({
      status: "blocked",
      reason: "workspace_busy",
    }).status,
    409,
  );
  const merged = {
    status: "merged",
    workspaceId: "direct",
    head: "a".repeat(40),
    retiredSubmodules: [
      { name: "deps/lib", path: "deps/lib", result: "kept_uncommitted" },
    ],
  } as const;
  assert.deepEqual(projectWorkspaceGitOutcome(merged), {
    kind: "completed",
    http: { status: 200 },
    value: merged,
    toolError: false,
  });
});

/** コミットで宣言から外れた子の処置は、閉じた形のときだけコミットの結果に写す（H8）。 @trace RFD-IT-029 */
test("コミットの結果は宣言から外れた子の処置を閉じた形だけで写す", () => {
  const request = {
    operation: "create_commit",
    workspaceId: "direct",
    message: "Remove child",
  } as const;
  const completed = {
    status: "completed",
    reason: "commit_created",
    effectIssued: true,
    revisionIdentity: "b".repeat(40),
  } as const;
  const retired = [
    { name: "deps/lib", path: "deps/lib", result: "removed" },
    { name: "deps/kept", path: "deps/kept", result: "kept_uncommitted" },
    { name: "deps/other", path: "deps/other", result: "kept_unauthorized" },
  ] as const;
  assert.deepEqual(
    projectRepositoryActionResult(request, {
      ...completed,
      retiredSubmodules: retired,
    }),
    { ...completed, retiredSubmodules: retired },
  );
  // 欄がなければ省く。
  assert.deepEqual(
    projectRepositoryActionResult(request, completed),
    completed,
  );
  // 閉じた形でない処置は公開しない（結果を確かめられない）。
  for (const retiredSubmodules of [
    [],
    [{ name: "deps/lib", path: "deps/lib", result: "deleted" }],
    [{ name: "deps/lib", path: "../lib", result: "removed" }],
    [{ name: "deps/lib", path: "deps/lib", result: "removed", url: "x" }],
  ])
    assert.throws(
      () =>
        projectRepositoryActionResult(request, {
          ...completed,
          retiredSubmodules: retiredSubmodules as never,
        }),
      /repository_action_result_mismatch/u,
    );
});
