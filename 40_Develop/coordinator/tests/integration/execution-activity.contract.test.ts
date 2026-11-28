/**
 * 実保存からの活動投影と出所・継続位置を検証する。
 * @packageDocumentation
 * @responsibility 模擬Readerを使わず状態保存とEI履歴の読取りを反証する。
 * @trace PPR-IT-012
 * @level IT
 * @scope Coordinator活動Owner、実Filesystem、Git、状態保存、EI
 * @boundary PPR-IT-012=Adjacent 1 Block: 実Store Reader→活動投影。
 */

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import type { Execution } from "@qual-lab/crdd-execution-intelligence";
import { acquireLock } from "@qual-lab/crdd-lock";
import {
  createQueue,
  initializeExecutionStore,
} from "@qual-lab/crdd-execution-model";
import {
  initialExecutionInput,
  projectExecutionFixture,
} from "../../../execution-model/tests/fixtures/execution-plan.ts";
import { getRepository } from "@qual-lab/crdd-version-control";
import {
  ensureRepositoryExecutionDataArea,
  requireReadyRepositoryExecutionDataArea,
  resolveExecutionStorageDirectory,
} from "../../src/lifecycle/host.ts";
import { queryActivity, queryState } from "../../src/index.ts";
import { deriveCoordinatorRepositoryBindingId } from "../../src/lifecycle/validation.ts";
import {
  executionSelection,
  taskExecutionSelections,
} from "../fixtures/ai-selection.ts";
import {
  activityId,
  storeFixtureExecution,
} from "../fixtures/execution-intelligence.ts";
import { canonicalJson } from "../support/contract-assertions.ts";

const projectId = "project-a";

/**
 * 実Git Repositoryを今回試験領域へ作る。
 * @responsibility 既存Root検証と試験終了後の清掃を一つのFixtureへ閉じる。
 * @trace PPR-IT-012
 * @precondition 検証済みRepository内の自己生成Fixtureだけを使用する。
 * @stimulus 対象操作へ固定入力と境界反例を渡す。
 * @observation 状態・履歴・出所・継続位置と終了後条件を取得する。
 * @oracle 本文のassertionで不明・競合・不存在の区別を確認する。
 * @cleanup 登録済みhookで今回Fixtureを削除し不存在を確認する。
 * @boundary PPR-IT-012=Adjacent 1 Block: 実Store Reader→活動投影。
 */
function repository(t: test.TestContext, repositoryId: string, commit = true) {
  const base = path.resolve(import.meta.dirname, "../../../..");
  const checked = getRepository(base);
  assert.equal(checked.status, "completed");
  if (checked.status !== "completed") throw new Error("fixture_root_invalid");
  const area = requireReadyRepositoryExecutionDataArea(
    ensureRepositoryExecutionDataArea(checked.capability, "tests"),
    "fixture_area_invalid",
  );
  const root = fs.mkdtempSync(path.join(area.directory, "runtime-activity-"));
  t.after(() => {
    assert.ok(
      path.resolve(root).startsWith(path.resolve(area.directory) + path.sep),
    );
    fs.rmSync(root, { recursive: true, force: true });
    assert.equal(fs.existsSync(root), false);
  });
  execFileSync("git", ["init", "--quiet", root], { windowsHide: true });
  if (commit)
    execFileSync(
      "git",
      [
        "-C",
        root,
        "-c",
        "user.name=Activity Fixture",
        "-c",
        "user.email=activity@example.invalid",
        "commit",
        "--allow-empty",
        "--quiet",
        "-m",
        "fixture",
      ],
      { windowsHide: true },
    );
  const verification = getRepository(root);
  assert.equal(verification.status, "completed");
  if (verification.status !== "completed")
    throw new Error("fixture_root_invalid");
  const input: ActivityRepository = Object.freeze({
    projectId,
    repositoryId,
    root: verification.capability,
  });
  return {
    root,
    input,
    revision: commit
      ? execFileSync("git", ["-C", root, "rev-parse", "HEAD"], {
          encoding: "utf8",
          windowsHide: true,
        }).trim()
      : null,
  };
}

/**
 * 実現在状態を保存する。
 * @responsibility 初回の実Queue受付と同時にProject状態を準備する。
 * @trace PPR-IT-012
 * @precondition 検証済みRepository内の自己生成Fixtureだけを使用する。
 * @stimulus 対象操作へ固定入力と境界反例を渡す。
 * @observation 状態・履歴・出所・継続位置と終了後条件を取得する。
 * @oracle 本文のassertionで不明・競合・不存在の区別を確認する。
 * @cleanup 登録済みhookで今回Fixtureを削除し不存在を確認する。
 * @boundary PPR-IT-012=Adjacent 1 Block: 実Store Reader→活動投影。
 */
function state(root: string, revision: string, queueId = "queue-a") {
  const binding = `binding-${createHash("sha256").update(root).digest("hex").slice(0, 40)}`;
  assert.equal(
    initializeExecutionStore(resolveExecutionStorageDirectory(root), binding)
      .status,
    "completed",
  );
  const created = projectExecutionFixture({
    taskExecutionSelections: taskExecutionSelections(),
    projectId,
    milestoneId: "milestone-a",
    repositoryRevision: revision,
    maximumConcurrency: 1,
    milestoneAcceptanceCriteria: ["accepted"],
    objectives: [{ id: "objective-a", acceptanceCriteria: ["accepted"] }],
    tasks: [
      {
        id: "task-a",
        objectiveId: "objective-a",
        dependencies: [],
        allowedPaths: ["result.txt"],
        conflictKeys: [],
      },
    ],
    ownerGeneration: "owner-a",
  });
  assert.ok(created.state);
  assert.equal(
    createQueue(resolveExecutionStorageDirectory(root), binding, {
      kind: "scheduled",
      input: [
        {
          queueId,
          projectId,
          milestoneId: "milestone-a",
          requestHash: createHash("sha256")
            .update(`activity-request:${queueId}`)
            .digest("hex"),
          originLane: "interactive",
          repositoryRevision: revision,
          scopeHash: createHash("sha256")
            .update("activity-scope")
            .digest("hex"),
        },
        initialExecutionInput(created.state),
      ],
    }).status,
    "completed",
  );
}

/**
 * 非秘密Eventを実Storeへ記録する。
 * @responsibility EI正本の既存WriterでProject絞込み・出所反例を準備する。
 * @trace PPR-IT-012
 * @precondition 検証済みRepository内の自己生成Fixtureだけを使用する。
 * @stimulus 対象操作へ固定入力と境界反例を渡す。
 * @observation 状態・履歴・出所・継続位置と終了後条件を取得する。
 * @oracle 本文のassertionで不明・競合・不存在の区別を確認する。
 * @cleanup 登録済みhookで今回Fixtureを削除し不存在を確認する。
 * @boundary PPR-IT-012=Adjacent 1 Block: 実Store Reader→活動投影。
 */
function event(
  root: string,
  taskId: string,
  occurredAt: string,
  project = projectId,
) {
  const value = {
    executionId: `execution-${
      {
        projectId: project,
        milestoneId: "milestone-a",
        objectiveId: "objective-a",
        taskId,
        attemptId: `attempt-${taskId}`,
        operationId: `operation-${taskId}`,
      }.operationId
    }`,
    application: "CRDD",
    operation: "task_attempt",
    startedAt: occurredAt,
    metadata: {
      projectId: project,
      milestoneId: "milestone-a",
      objectiveId: "objective-a",
      taskId,
      attemptId: `attempt-${taskId}`,
      operationId: `operation-${taskId}`,
    },
    state: "closed",
    completion: {
      endedAt: occurredAt,
      elapsedMs: {
        state: "not_observed",
        reason: "fixture_duration_not_observed",
      },
      outcome: {
        status: {
          status: "completed",
          reason: "task_completed",
          effectState: "settled",
          cleanupConfirmed: true,
          manualRecoveryRequired: false,
          processRestartRequired: false,
        }.status,
        reason: {
          status: "completed",
          reason: "task_completed",
          effectState: "settled",
          cleanupConfirmed: true,
          manualRecoveryRequired: false,
          processRestartRequired: false,
        }.reason,
      },
      diagnostic: {
        cleanupConfirmed: {
          status: "completed",
          reason: "task_completed",
          effectState: "settled",
          cleanupConfirmed: true,
          manualRecoveryRequired: false,
          processRestartRequired: false,
        }.cleanupConfirmed,
        manualRecoveryRequired: {
          status: "completed",
          reason: "task_completed",
          effectState: "settled",
          cleanupConfirmed: true,
          manualRecoveryRequired: false,
          processRestartRequired: false,
        }.manualRecoveryRequired,
      },
      retention: "standard",
    },
  } as Execution;
  const verified = getRepository(root);
  assert.equal(verified.status, "completed");
  if (verified.status !== "completed")
    throw new Error("fixture_ei_root_invalid");
  assert.equal(
    storeFixtureExecution(verified.capability, value).status,
    "completed",
  );
  return value;
}

/**
 * 不存在・一現在Owner・競合を実保存から区別する。
 * @responsibility 同じSnapshotの投影と全Sourceの現在状態判定を確認する。
 * @trace PPR-IT-012
 * @precondition 検証済みRepository内の自己生成Fixtureだけを使用する。
 * @stimulus 対象操作へ固定入力と境界反例を渡す。
 * @observation 状態・履歴・出所・継続位置と終了後条件を取得する。
 * @oracle 本文のassertionで不明・競合・不存在の区別を確認する。
 * @cleanup 登録済みhookで今回Fixtureを削除し不存在を確認する。
 * @boundary PPR-IT-012=Adjacent 1 Block: 実Store Reader→活動投影。
 */
test("AI成功後のTask清掃失敗を活動の成功へ読み替えない", async (t) => {
  const a = repository(t, "repo-final");
  const verified = getRepository(a.root);
  if (verified.status !== "completed")
    throw Error("fixture_repository_invalid");
  storeFixtureExecution(verified.capability, {
    executionId: "execution-final-cleanup",
    application: "CRDD",
    operation: "task_attempt",
    startedAt: "2026-11-11T00:00:00.000Z",
    metadata: {
      projectId,
      objectiveId: "objective-a",
      taskId: "task-a",
      attemptId: "attempt-a",
    },
    state: "closed",
    completion: {
      endedAt: "2026-11-11T00:00:01.000Z",
      elapsedMs: { state: "observed", value: 1000, source: "fixture" },
      outcome: { status: "completed", reason: "provider_completed" },
      diagnostic: {
        taskStatus: "blocked",
        taskReason: "host_cleanup_failed",
        cleanupConfirmed: false,
        manualRecoveryRequired: true,
      },
      retention: "unresolved",
    },
  });
  const observed = await queryActivity({
    projectId,
    repositories: [a.input],
    limit: 10,
  });
  assert.equal(observed.events.length, 1);
  assert.equal(observed.events[0]?.status, "blocked");
  assert.equal(observed.events[0]?.reason, "host_cleanup_failed");
  assert.equal(observed.events[0]?.cleanupConfirmed, false);
  assert.equal(observed.events[0]?.manualRecoveryRequired, true);
});

/** @trace PPR-IT-012 同じ保存版の同Project・同MilestoneをQueue別に返す。 */
test("実保存の同一Milestoneにある2つのGraphを活動照会で区別する", async (t) => {
  const bound = repository(t, "repo-a");
  assert.ok(bound.revision);
  state(bound.root, bound.revision, "queue-a");
  state(bound.root, bound.revision, "queue-b");
  const storage = resolveExecutionStorageDirectory(bound.root);
  const binding = deriveCoordinatorRepositoryBindingId(bound.root);
  for (const [offset, queueId] of [
    "queue-unknown",
    "queue-retired",
  ].entries()) {
    const created: Readonly<{ status: string; reason: string }> = createQueue(
      storage,
      binding,
      {
        kind: "scheduled",
        input: [
          {
            queueId,
            projectId,
            milestoneId: "milestone-a",
            requestHash: String(3 + offset).repeat(64),
            originLane: "scheduled",
            repositoryRevision: bound.revision,
            scopeHash: String(5 + offset).repeat(64),
          },
        ],
      },
    );
    assert.equal(created.status, "completed", created.reason);
  }
  const single = createQueue(storage, binding, {
    kind: "single",
    input: [
      {
        historySettled: false,
        queueId: "request-advice",
        projectId,
        milestoneId: null,
        requestHash: "1".repeat(64),
        originLane: "interactive",
        repositoryRevision: bound.revision,
        scopeHash: "2".repeat(64),
        state: "queued",
        generation: 1,
        ownerGeneration: null,
        resumeCondition: null,
        resultReference: null,
        workspaceId: null,
        singleTask: {
          principalId: "local-user",
          mode: "read_only_advice",
          executionSelection: executionSelection("advice"),
          taskId: "task-advice",
          attemptId: "attempt-advice",
          operationId: "operation-advice",
          phase: "accepted",
          status: "pending",
          reason: null,
          cleanupConfirmed: false,
          recoveryIds: [],
        },
      },
    ],
  });
  assert.equal(single.status, "completed", single.reason);
  const wsA = "11111111-1111-4111-8111-111111111111";
  const wsB = "22222222-2222-4222-8222-222222222222";
  const file = path.join(bound.root, ".crdd", "execution-model", "state.json");
  const payload = JSON.parse(fs.readFileSync(file, "utf8"));
  // Workspaceの登録と履歴退役後の行だけを合成し、活動は正規Readerで観測する。
  fs.writeFileSync(
    file,
    `${canonicalJson({
      ...payload,
      workspaces: [wsA, wsB].map((workspaceId) => ({
        workspaceId,
        name: null,
        candidate: null,
        generation: 1,
        baseCommit: bound.revision,
        head: bound.revision,
        phase: "ready",
        holdUntil: null,
        pending: null,
        lastResult: null,
        primaryFailure: null,
      })),
      queueEntries: payload.queueEntries.map((entry: { queueId: string }) =>
        entry.queueId === "queue-retired"
          ? {
              ...entry,
              historySettled: true,
              generation: 2,
              state: "cancelled",
            }
          : {
              ...entry,
              workspaceId:
                entry.queueId === "queue-a"
                  ? wsA
                  : entry.queueId === "queue-b"
                    ? wsB
                    : null,
            },
      ),
    })}\n`,
  );
  const observed = await queryActivity({
    projectId,
    repositories: [bound.input],
    limit: 20,
  });
  assert.equal(observed.state, "unknown", "旧単数投影では暗黙に選ばない");
  assert.equal(observed.projection, null);
  assert.equal(observed.eventState, "observed");
  assert.deepEqual(
    observed.graphs?.map((entry) => [
      entry.queueId,
      entry.milestoneId,
      entry.workspaceId,
      entry.progress?.milestoneState ?? null,
    ]),
    [
      ["queue-a", "milestone-a", wsA, "planned"],
      ["queue-b", "milestone-a", wsB, "planned"],
      ["queue-unknown", "milestone-a", null, null],
    ],
  );
  assert.ok(observed.graphs?.every((entry) => entry.repositoryId === "repo-a"));
  assert.deepEqual(
    observed.singleTasks?.map((entry) => entry.requestId),
    ["request-advice"],
  );
  const after = JSON.parse(fs.readFileSync(file, "utf8"));
  fs.writeFileSync(
    file,
    `${canonicalJson({
      ...after,
      queueEntries: after.queueEntries.map((entry: { queueId: string }) =>
        entry.queueId === "queue-b"
          ? {
              ...entry,
              historySettled: false,
              generation: 2,
              state: "cancelled",
            }
          : entry,
      ),
    })}\n`,
  );
  const remaining = await queryActivity({
    projectId,
    repositories: [bound.input],
    limit: 20,
  });
  assert.equal(
    remaining.state,
    "observed",
    "取消済み実行は履歴退役前でも現在Graphに含めない",
  );
  assert.equal(remaining.projection?.milestoneState, "planned");
  assert.deepEqual(
    remaining.graphs?.map((entry) => entry.queueId),
    ["queue-a", "queue-unknown"],
  );
  const request = {
    requestId: "state-observation",
    projectId,
    repositoryRevision: bound.revision,
  };
  const stateOf = (queueId: string, repositoryRevision = bound.revision) =>
    queryState({ ...request, repositoryRevision, queueId }, bound.root, {
      principalId: "local-user",
    });
  const cancelled = stateOf("queue-b");
  assert.equal(cancelled.reason, "coordinator_state_queue_cancelled");
  assert.ok("projection" in cancelled);
  assert.equal(cancelled.status, "completed");
  assert.equal(cancelled.observationState, "absent");
  assert.equal(cancelled.projection, null);
  execFileSync(
    "git",
    [
      "-C",
      bound.root,
      "-c",
      "user.name=Activity Fixture",
      "-c",
      "user.email=activity@example.invalid",
      "commit",
      "--allow-empty",
      "--quiet",
      "-m",
      "advance main",
    ],
    { windowsHide: true },
  );
  const current = execFileSync("git", ["-C", bound.root, "rev-parse", "HEAD"], {
    encoding: "utf8",
    windowsHide: true,
  }).trim();
  assert.notEqual(current, bound.revision);
  const isolated = stateOf("queue-a");
  assert.equal(isolated.reason, "coordinator_state_observed");
  assert.ok("projection" in isolated);
  assert.equal(isolated.projection?.queueId, "queue-a");
  assert.equal(
    stateOf("queue-a", current).reason,
    "coordinator_state_revision_mismatch",
  );
  assert.equal(stateOf("queue-b").reason, "coordinator_state_queue_cancelled");
  const blocker = acquireLock({
    directory: path.join(bound.root, ".crdd", "lock"),
    name: "execution-model.state.lock",
    identity: "snapshot-read-conflict-fixture",
  });
  assert.equal(blocker.status, "acquired");
  try {
    const unobserved = stateOf("queue-a");
    assert.equal(unobserved.reason, "coordinator_state_observation_unknown");
    assert.ok("projection" in unobserved);
    assert.equal(unobserved.projection, null);
    assert.equal(unobserved.manualRecoveryRequired, false);
  } finally {
    assert.equal(blocker.lock.release(), true);
  }
  assert.equal(
    stateOf("queue-unknown").reason,
    "coordinator_state_revision_mismatch",
  );
  assert.equal(
    queryState(request, bound.root, { principalId: "local-user" }).reason,
    "coordinator_state_revision_mismatch",
  );
});

test("実状態の不存在・単一Owner・複数競合を区別しHEAD変更後も状態を読む", async (t) => {
  const a = repository(t, "repo-a"),
    b = repository(t, "repo-b");
  let result = await queryActivity({
    projectId,
    repositories: [b.input, a.input],
    limit: 20,
  });
  assert.equal(result.state, "absent");
  assert.equal(result.currentSourceRepositoryId, null);
  assert.deepEqual(
    result.sources.map((source) => source.repositoryId),
    ["repo-a", "repo-b"],
  );
  assert.ok(a.revision);
  state(a.root, a.revision);
  result = await queryActivity({
    projectId,
    repositories: [a.input, b.input],
    limit: 20,
  });
  assert.equal(result.state, "observed");
  assert.equal(result.currentSourceRepositoryId, "repo-a");
  assert.equal(result.projection?.projectId, projectId);
  assert.ok(b.revision);
  state(b.root, b.revision);
  result = await queryActivity({
    projectId,
    repositories: [a.input, b.input],
    limit: 20,
  });
  assert.equal(result.state, "unknown");
  assert.equal(result.projection, null);
  execFileSync(
    "git",
    [
      "-C",
      a.root,
      "-c",
      "user.name=Activity Fixture",
      "-c",
      "user.email=activity@example.invalid",
      "commit",
      "--allow-empty",
      "--quiet",
      "-m",
      "next",
    ],
    { windowsHide: true },
  );
  result = await queryActivity({
    projectId,
    repositories: [a.input],
    limit: 20,
  });
  assert.equal(result.state, "observed");
  assert.equal(result.sources[0]?.revision, a.revision);
  assert.equal(result.eventState, "observed");
});

/**
 * 全Source履歴を合成してからページ上限を適用する。
 * @responsibility 出所・時刻順・異Project非透過・Cursor相関を確認する。
 * @trace PPR-IT-012
 * @precondition 検証済みRepository内の自己生成Fixtureだけを使用する。
 * @stimulus 対象操作へ固定入力と境界反例を渡す。
 * @observation 状態・履歴・出所・継続位置と終了後条件を取得する。
 * @oracle 本文のassertionで不明・競合・不存在の区別を確認する。
 * @cleanup 登録済みhookで今回Fixtureを削除し不存在を確認する。
 * @boundary PPR-IT-012=Adjacent 1 Block: 実Store Reader→活動投影。
 */
test("実履歴は集合変更を拒否しHEAD変更後も全体ページングする", async (t) => {
  const a = repository(t, "repo-a"),
    b = repository(t, "repo-b");
  event(a.root, "task-old", "2026-10-12T00:00:01.000Z");
  event(b.root, "task-new", "2026-10-12T00:00:03.000Z");
  event(a.root, "task-other", "2026-10-12T00:00:04.000Z", "other-project");
  const request = { projectId, repositories: [b.input, a.input], limit: 1 };
  const first = await queryActivity(request);
  assert.equal(first.events.length, 1);
  assert.equal(first.events[0]?.repositoryId, "repo-b");
  assert.ok(first.eventContinuation);
  const second = await queryActivity({
    ...request,
    cursor: first.eventContinuation,
  });
  assert.equal(second.events[0]?.taskId, "task-old");
  assert.equal(second.eventContinuation, null);
  await assert.rejects(
    queryActivity({
      ...request,
      repositories: [a.input],
      cursor: first.eventContinuation,
    }),
    /runtime_activity_cursor_invalid/,
  );
  execFileSync(
    "git",
    [
      "-C",
      b.root,
      "-c",
      "user.name=Activity Fixture",
      "-c",
      "user.email=activity@example.invalid",
      "commit",
      "--allow-empty",
      "--quiet",
      "-m",
      "next",
    ],
    { windowsHide: true },
  );
  const afterCommit = await queryActivity({
    ...request,
    cursor: first.eventContinuation,
  });
  assert.deepEqual(afterCommit.events, second.events);
  const firstEvent = first.events[0];
  assert.ok(firstEvent);
  const previousCursor = Buffer.from(
    JSON.stringify([
      firstEvent.occurredAt,
      firstEvent.eventId,
      createHash("sha256")
        .update(JSON.stringify([projectId, first.sources]))
        .digest("hex"),
    ]),
    "utf8",
  ).toString("base64url");
  await assert.rejects(
    queryActivity({ ...request, cursor: previousCursor }),
    /runtime_activity_cursor_invalid/,
  );
  await assert.rejects(
    queryActivity({
      ...request,
      repositories: [{ ...b.input, root: {} as typeof b.input.root }, a.input],
      cursor: first.eventContinuation,
    }),
    /runtime_activity_cursor_invalid/,
  );
  assert.ok(parseExecutionActivityObservation(first));
  assert.equal(
    parseExecutionActivityObservation({ ...first, extra: "forbidden" }),
    null,
  );
});

/**
 * 一履歴の観測不能と重複Eventを部分成功にしない。
 * @responsibility 現在状態とEvent不成立を独立に保持する。
 * @trace PPR-IT-012
 * @precondition 検証済みRepository内の自己生成Fixtureだけを使用する。
 * @stimulus 対象操作へ固定入力と境界反例を渡す。
 * @observation 状態・履歴・出所・継続位置と終了後条件を取得する。
 * @oracle 本文のassertionで不明・競合・不存在の区別を確認する。
 * @cleanup 登録済みhookで今回Fixtureを削除し不存在を確認する。
 * @boundary PPR-IT-012=Adjacent 1 Block: 実Store Reader→活動投影。
 */
test("履歴一件不明・出所重複と状態pendingを独立判定する", async (t) => {
  const a = repository(t, "repo-a"),
    b = repository(t, "repo-b");
  event(a.root, "task-same", "2026-10-12T00:00:01.000Z");
  event(b.root, "task-same", "2026-10-12T00:00:01.000Z");
  let result = await queryActivity({
    projectId,
    repositories: [a.input, b.input],
    limit: 20,
  });
  assert.equal(result.state, "absent");
  assert.equal(result.eventState, "unknown");
  assert.equal(result.events.length, 0);
  fs.writeFileSync(
    path.join(b.root, ".crdd", "execution-intelligence", "history.jsonl"),
    "broken\n",
  );
  result = await queryActivity({
    projectId,
    repositories: [a.input, b.input],
    limit: 20,
  });
  assert.equal(result.eventState, "unknown");
  assert.equal(result.events.length, 0);
  assert.ok(a.revision);
  state(a.root, a.revision);
  fs.writeFileSync(
    path.join(a.root, ".crdd", "execution-model", "state.pending.json"),
    "broken",
  );
  result = await queryActivity({
    projectId,
    repositories: [a.input],
    limit: 20,
  });
  assert.equal(result.state, "unknown");
  assert.equal(result.eventState, "observed");
  assert.equal(result.events.length, 1);
});

/**
 * 改訂不明でも既存履歴をページ送りできる。
 * @responsibility 履歴の継続条件を現在HEADと混同しない。
 * @trace PPR-IT-012
 * @precondition 検証済みRepository内の自己生成Fixtureだけを使用する。
 * @stimulus 対象操作へ固定入力と境界反例を渡す。
 * @observation 状態・履歴・出所・継続位置と終了後条件を取得する。
 * @oracle 本文のassertionで不明・競合・不存在の区別を確認する。
 * @cleanup 登録済みhookで今回Fixtureを削除し不存在を確認する。
 * @boundary PPR-IT-012=Adjacent 1 Block: 実Store Reader→活動投影。
 */
test("HEADがなくても履歴をページ送りする", async (t) => {
  const a = repository(t, "repo-a", false);
  event(a.root, "task-1", "2026-10-12T00:00:01.000Z");
  event(a.root, "task-2", "2026-10-12T00:00:02.000Z");
  const request = { projectId, repositories: [a.input], limit: 1 };
  const result = await queryActivity(request);
  assert.equal(result.sources[0]?.revision, null);
  assert.equal(result.state, "absent");
  assert.equal(result.eventState, "observed");
  assert.equal(result.events.length, 1);
  assert.ok(result.eventContinuation);
  const next = await queryActivity({
    ...request,
    cursor: result.eventContinuation,
  });
  assert.equal(next.events[0]?.taskId, "task-1");
  assert.equal(next.eventContinuation, null);
});

/**
 * 入力拒否・開始前取消を実Readerの前で止める。
 * @responsibility 空集合、余分認可field、異Project、偽Rootと取消を拒否する。
 * @trace PPR-IT-012
 * @precondition 検証済みRepository内の自己生成Fixtureだけを使用する。
 * @stimulus 対象操作へ固定入力と境界反例を渡す。
 * @observation 状態・履歴・出所・継続位置と終了後条件を取得する。
 * @oracle 本文のassertionで不明・競合・不存在の区別を確認する。
 * @cleanup 登録済みhookで今回Fixtureを削除し不存在を確認する。
 * @boundary PPR-IT-012=Adjacent 1 Block: 実Store Reader→活動投影。
 */
test("入力境界と開始前取消は内容読取りへ進まない", async (t) => {
  const a = repository(t, "repo-a");
  const request = { projectId, repositories: [a.input], limit: 20 };
  await assert.rejects(
    queryActivity({ ...request, repositories: [] }),
    /input_invalid/,
  );
  await assert.rejects(
    queryActivity({
      ...request,
      repositories: [a.input, a.input],
    }),
    /input_invalid/,
  );
  await assert.rejects(
    queryActivity({
      ...request,
      repositories: [{ ...a.input, projectId: "foreign" }],
    }),
    /input_invalid/,
  );
  await assert.rejects(
    queryActivity({
      ...request,
      bindingId: "am-binding",
    } as typeof request),
    /input_invalid/,
  );
  const fake = await queryActivity({
    ...request,
    repositories: [{ ...a.input, root: { contract: a.input.root.contract } }],
  });
  assert.equal(fake.state, "unknown");
  assert.equal(fake.eventState, "unknown");
  assert.equal(fake.events.length, 0);
  const controller = new AbortController();
  controller.abort();
  let reads = 0;
  const original = fs.lstatSync;
  const descriptor = Object.getOwnPropertyDescriptor(fs, "lstatSync");
  assert.ok(descriptor);
  Object.defineProperty(fs, "lstatSync", {
    ...descriptor,
    value: (...args: Parameters<typeof fs.lstatSync>) => {
      reads++;
      return original(...args);
    },
  });
  try {
    await assert.rejects(
      queryActivity(request, controller.signal),
      /runtime_activity_cancelled/,
    );
    assert.equal(reads, 0);
  } finally {
    Object.defineProperty(fs, "lstatSync", descriptor);
  }
});

/**
 * 公開結果の共同不変条件を独立に反証する。
 * @responsibility Project・Source・Owner・Event・Cursor・理由を単独変更して拒否を確認する。
 * @trace PPR-IT-012
 * @precondition 実保存から得た正常観測を基準とする。
 * @stimulus 共同fieldを一つずつ不整合にする。
 * @observation Parser結果、getter呼出し数と固定Binding値。
 * @oracle 不整合はnull、正常値は受理し、旧Bindingのbyteを維持する。
 * @cleanup 登録済みhookで所有Fixtureを削除し不存在を確認する。
 * @boundary PPR-IT-012=Adjacent 1 Block: 公開値検査と活動Reader。
 */
test("公開活動結果はProject・Source・Event・Cursor相関を閉じる", async (t) => {
  const a = repository(t, "repo-a"),
    b = repository(t, "repo-b");
  assert.ok(a.revision);
  state(a.root, a.revision);
  event(a.root, "task-1", "2026-10-12T00:00:01.000Z");
  event(a.root, "task-2", "2026-10-12T00:00:02.000Z");
  const result = await queryActivity({
    projectId,
    repositories: [a.input, b.input],
    limit: 20,
  });
  assert.equal(result.state, "observed");
  assert.ok(result.projection);
  assert.equal(result.projectId, projectId);
  assert.ok(parseExecutionActivityObservation(result));
  const first = result.events[0],
    last = result.events.at(-1);
  assert.ok(first);
  assert.ok(last);
  const hash = createHash("sha256")
    .update(
      JSON.stringify([
        projectId,
        result.sources.map((source) => source.repositoryId),
      ]),
    )
    .digest("hex");
  const cursor = Buffer.from(
    JSON.stringify([last.occurredAt, last.eventId, hash]),
    "utf8",
  ).toString("base64url");
  assert.ok(
    parseExecutionActivityObservation({ ...result, eventContinuation: cursor }),
  );
  const invalid: unknown[] = [
    { ...result, projectId: "foreign-project" },
    {
      ...result,
      projection: { ...result.projection, projectId: "foreign-project" },
    },
    { ...result, projectId: undefined },
    { ...result, sources: [...result.sources, result.sources[0]] },
    { ...result, sources: [...result.sources].reverse() },
    { ...result, currentSourceRepositoryId: "outside" },
    { ...result, currentSourceRepositoryId: null },
    {
      ...result,
      sources: result.sources.map((source) => ({ ...source, revision: null })),
    },
    { ...result, events: [{ ...first, repositoryId: "outside" }] },
    { ...result, events: [first, first] },
    { ...result, events: [...result.events].reverse() },
    {
      ...result,
      eventState: "unknown",
      eventReason: "runtime_activity_events_unknown",
    },
    {
      ...result,
      eventState: "unknown",
      eventReason: "runtime_activity_events_unknown",
      events: [],
      eventContinuation: cursor,
    },
    { ...result, events: [], eventContinuation: cursor },
    { ...result, projection: null },
    {
      ...result,
      state: "absent",
      reason: "runtime_activity_state_absent",
      currentSourceRepositoryId: null,
    },
    { ...result, reason: "wrong_reason" },
    { ...result, eventReason: "wrong_reason" },
    { ...result, events: [{ ...first, reason: "a".repeat(513) }] },
    {
      ...result,
      events: [
        { ...first, occurredAt: `2026-10-12T00:00:00Z${" ".repeat(45)}` },
      ],
    },
    {
      ...result,
      eventContinuation: Buffer.from(
        JSON.stringify([last.occurredAt, last.eventId, "0".repeat(64)]),
      ).toString("base64url"),
    },
    {
      ...result,
      eventContinuation: Buffer.from(
        JSON.stringify([first.occurredAt, first.eventId, hash]),
      ).toString("base64url"),
    },
    new Proxy(result, {}),
    { ...result, sources: new Proxy([...result.sources], {}) },
  ];
  for (const [index, value] of invalid.entries())
    assert.equal(
      parseExecutionActivityObservation(value),
      null,
      `反例${index}`,
    );
  let reads = 0;
  const accessor = Object.defineProperty({ ...result }, "reason", {
    enumerable: true,
    get: () => {
      reads++;
      return result.reason;
    },
  });
  assert.equal(parseExecutionActivityObservation(accessor), null);
  assert.equal(reads, 0);
  assert.ok(
    parseExecutionActivityObservation({
      ...result,
      events: [{ ...first, reason: "a".repeat(512) }],
      eventContinuation: null,
    }),
  );
});

/**
 * 保存Bindingの既知byte互換を確認する。
 * @responsibility 期待値を新helperから生成せず固定Goldenと照合する。
 * @trace PPR-IT-012
 * @precondition 実保存から得た正常観測を基準とする。
 * @stimulus 共同fieldを一つずつ不整合にする。
 * @observation Parser結果、getter呼出し数と固定Binding値。
 * @oracle 不整合はnull、正常値は受理し、旧Bindingのbyteを維持する。
 * @cleanup 登録済みhookで所有Fixtureを削除し不存在を確認する。
 * @boundary PPR-IT-012=Adjacent 1 Block: 公開値検査と活動Reader。
 */
test("保存Bindingは既存の固定byte契約を維持する", () => {
  assert.equal(
    deriveCoordinatorRepositoryBindingId("C:/fixture/repository"),
    "binding-d5a79868193da147c72219dac4a616eb24f197c3",
  );
});

/**
 * offset付き時刻を実時刻順で比較し継続する。
 * @responsibility 同じinstant比較規則を並び順・Validator・Cursorへ接続する。
 * @trace PPR-IT-012
 * @precondition EIが受理するoffset付き日時を実Storeへ保存する。
 * @stimulus 文字列順と実時刻順が逆転する二Eventをlimit1で二Page取得する。
 * @observation Event順序・継続位置・ID集合とValidator結果。
 * @oracle 新旧を実時刻で判定し欠落・重複なし、同instantはID降順となる。
 * @cleanup 登録済みhookで所有Fixtureを削除し不存在を確認する。
 * @boundary PPR-IT-012=Adjacent 1 Block: EI実履歴→活動投影と継続。
 */
test("offset日時も実時刻順で並び同じ境界から継続する", async (t) => {
  const a = repository(t, "repo-a");
  const older = event(a.root, "task-offset-old", "2026-10-12T01:00:00+02:00");
  const newer = event(a.root, "task-utc-new", "2026-10-12T00:30:00Z");
  const request = { projectId, repositories: [a.input], limit: 1 };
  const first = await queryActivity(request);
  assert.equal(first.events[0]?.eventId, activityId(newer.executionId));
  assert.ok(first.eventContinuation);
  const second = await queryActivity({
    ...request,
    cursor: first.eventContinuation,
  });
  assert.equal(second.events[0]?.eventId, activityId(older.executionId));
  assert.equal(second.eventContinuation, null);
  assert.equal(
    new Set([...first.events, ...second.events].map((item) => item.eventId))
      .size,
    2,
  );
  const whole = await queryActivity({ ...request, limit: 20 });
  assert.ok(parseExecutionActivityObservation(whole));
  assert.equal(
    parseExecutionActivityObservation({
      ...whole,
      events: [...whole.events].reverse(),
    }),
    null,
  );
  const equivalent = event(
    a.root,
    "task-offset-equal",
    "2026-10-12T01:30:00+01:00",
  );
  const all = await queryActivity({ ...request, limit: 20 });
  assert.deepEqual(
    all.events.slice(0, 2).map((item) => item.eventId),
    [activityId(newer.executionId), activityId(equivalent.executionId)]
      .sort()
      .reverse(),
  );
  assert.equal(all.events[2]?.eventId, activityId(older.executionId));
  assert.ok(parseExecutionActivityObservation(all));
});

import { parseExecutionActivityObservation } from "../../src/lifecycle/query.ts";
import type { ActivityRepository } from "../../src/lifecycle/types.ts";
