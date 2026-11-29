/**
 * 既存採用記録から品質受入への相関条件を有限Snapshotで反証する。
 * @packageDocumentation
 * @scope 保存読取り代役と本番相関判定。Git変更・Providerなし。
 * @responsibility Hash形式、対象、欠測と過去失敗の区別。
 * @trace CPR-UT-009
 * @trace RFD-UT-030
 * @level UT
 * @boundary 保存読取りだけを代役にし、本番判定本文を実行する。Git／Providerなし。
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import test from "node:test";
import { assertWorkspaceDirectoryAvailable } from "../../../src/service/workspace.ts";
import { prepareWorkspaceOperation } from "../../../src/service/workspace-request.ts";

/** マージを待機列に積まず、取消済み要求は処置を開始しない。 @trace RFD-UT-030 */
test("マージは要求を待機列に積まず、開始前の取消を区別する", async () => {
  const input = {
    operation: "merge",
    projectId: "project",
    queueId: "queue",
    workspaceId: "11111111-1111-4111-8111-111111111111",
    sourceCommit: "a".repeat(40),
  };
  const calls: string[] = [];
  const first = new AbortController();
  const waiting = new AbortController();
  const third = new AbortController();
  const cancelled = Error("test_queue_cancelled");
  const a = await prepareWorkspaceOperation(input, first.signal, () => {
    calls.push("first");
    waiting.abort(cancelled);
  });
  const b = await prepareWorkspaceOperation(input, waiting.signal, () =>
    calls.push("cancelled"),
  );
  const c = await prepareWorkspaceOperation(input, third.signal, () =>
    calls.push("third"),
  );
  assert.ok(a && b && c);
  const owner = process.cwd();
  const deny = () => false;
  const pending = [
    a.executeWorkspace(owner, input.projectId, a.command, deny, first.signal),
    b.executeWorkspace(owner, input.projectId, b.command, deny, waiting.signal),
    c.executeWorkspace(owner, input.projectId, c.command, deny, third.signal),
  ];
  assert.deepEqual(calls, ["first", "third"]);
  const result = await Promise.allSettled(pending);
  assert.equal(result[1]?.status === "rejected" && result[1].reason, cancelled);
});

/**
 * 本番判定を有限の既存保存結果へ接続する。
 * @trace CPR-UT-009
 * @precondition 判定関数の境界をSourceから一意に抽出できる。
 * @stimulus 正常採用と不正長・対象差・欠測。
 * @observation boolean。保存や外部Effectは発行しない。
 * @oracle 40／64桁だけを許容し、不明・不一致は拒否する。
 * @cleanup N/A: Process内の合成値だけ。
 * @responsibility 本番判定を有限の既存保存結果へ接続する。
 * @boundary 本番判定本文と保存読取り代役。Git・Provider処置は発行しない。
 */
test("採用記録はexactなCommit長と計画相関を要求し過去失敗を消さない", () => {
  const source = fs.readFileSync(
    new URL(
      "../../../../coordinator/src/lifecycle/workspace.ts",
      import.meta.url,
    ),
    "utf8",
  );
  const start = source.indexOf(
    "export function workspacePlanReadyForAcceptance(",
  );
  const end = source.indexOf("\n/**", start);
  assert.ok(start >= 0 && end > start);
  const code = stripTypeScriptTypes(
    source.slice(start, end).replace("export ", ""),
  );
  let snapshot: unknown;
  const verifiedRoot = Object.freeze({});
  const ready = new Function(
    "readWorkspaceState",
    "resolveExecutionStorageDirectory",
    `${code}; return workspacePlanReadyForAcceptance;`,
  )(
    (root: unknown, binding: unknown) => {
      assert.equal(root, verifiedRoot);
      assert.equal(binding, "binding");
      return { status: "completed", value: snapshot };
    },
    (root: unknown) => {
      assert.equal(root, "root");
      return verifiedRoot;
    },
  ) as (...args: string[]) => boolean;
  const base = "a".repeat(40),
    head = "b".repeat(40);
  const workspaceId = "11111111-1111-4111-8111-111111111111";
  const operationId = "22222222-2222-4222-8222-222222222222";
  const original = {
    projects: [
      {
        projectId: "project",
        milestoneId: "milestone",
        repositoryRevision: base,
        queueId: "queue",
      },
    ],
    queueEntries: [
      {
        queueId: "queue",
        projectId: "project",
        milestoneId: "milestone",
        repositoryRevision: base,
        state: "integration_pending",
        ownerGeneration: null,
        workspaceId,
      },
    ],
    results: [
      {
        kind: "adoption",
        repositoryBindingId: "binding",
        projectId: "project",
        milestoneId: "milestone",
        queueId: "queue",
        identity: `workspace-candidate-${operationId}`,
        value: {
          recordKind: "workspace-candidate",
          disposition: "adopted",
          candidateCommit: "c".repeat(40),
          mergeCommit: head,
          primaryFailure: "previous_failure",
          request: {
            workspaceId,
            operationId,
            baseCommit: base,
            expectedWorkspaceHead: base,
            workspaceName: null,
            candidateName: null,
            relatedChangeIds: [],
            selection: [
              { path: "source.txt", mode: "100644", blobId: "d".repeat(40) },
            ],
          },
          target: { targetBranch: "main", expectedTargetHead: base },
        },
      },
    ],
  };
  for (const field of ["candidateCommit", "expectedTargetHead"] as const) {
    for (const length of [40, 41, 63, 64]) {
      const value = structuredClone(original);
      const entry = value.results[0];
      assert.ok(entry);
      if (field === "candidateCommit")
        entry.value.candidateCommit = "c".repeat(length);
      else entry.value.target.expectedTargetHead = "a".repeat(length);
      snapshot = value;
      assert.equal(
        ready("root", "binding", "project", "milestone", base, head),
        length === 40 || length === 64,
        `${field}:${length}`,
      );
    }
  }
  snapshot = original;
  const ownPlan = original.projects[0];
  const ownQueue = original.queueEntries[0];
  assert.ok(ownPlan && ownQueue);
  snapshot = {
    ...original,
    projects: [{ ...ownPlan, queueId: "other-queue" }, ownPlan],
    queueEntries: [
      {
        ...ownQueue,
        queueId: "other-queue",
        workspaceId: "33333333-3333-4333-8333-333333333333",
      },
      ownQueue,
    ],
  };
  assert.equal(
    ready("root", "binding", "project", "milestone", base, head),
    false,
  );
  assert.equal(
    ready("root", "binding", "project", "milestone", base, head, "queue"),
    true,
  );
  assert.equal(
    ready("root", "binding", "project", "milestone", base, head, "other-queue"),
    false,
  );
  snapshot = original;
  assert.equal(
    ready("root", "binding", "project", "milestone", base, base),
    false,
  );
  assert.equal(
    ready("root", "binding", "other", "milestone", base, head),
    false,
  );
  snapshot = { ...original, results: [] };
  assert.equal(
    ready("root", "binding", "project", "milestone", base, head),
    false,
  );
  snapshot = {
    ...original,
    results: original.results.map((entry) => ({ ...entry, queueId: "other" })),
  };
  assert.equal(
    ready("root", "binding", "project", "milestone", base, head),
    false,
  );
});

/** 通常マージの閉入力と作業中差分のPath検査を維持する。 @trace RFD-UT-030 */
test("Workspace入力は型変換せず不正なマージ入力とPathを拒否する", () => {
  assert.throws(
    () => assertWorkspaceDirectoryAvailable("not-a-repository", "../invalid"),
    { message: "worktree_id_invalid" },
  );
  const common = {
    projectId: "project",
    queueId: "queue",
    workspaceId: "11111111-1111-4111-8111-111111111111",
  };
  const command = {
    ...common,
    operation: "merge",
    sourceCommit: "a".repeat(40),
  };
  const captured = inspectWorkspaceCommand(command);
  assert.ok(captured);
  assert.deepEqual({ ...captured }, command);
  let conversions = 0;
  const wrong = {
    toString() {
      conversions++;
      return "a".repeat(40);
    },
  };
  for (const update of [
    { sourceCommit: wrong },
    { operationId: "../escape" },
    { targetBranch: "../escape" },
    { expectedTargetHead: "short" },
    { selection: [] },
  ])
    assert.equal(inspectWorkspaceCommand({ ...command, ...update }), null);
  assert.equal(conversions, 0);
  assert.ok(
    inspectWorkspaceCommand({
      ...common,
      operation: "inspect",
      path: "src/file.ts",
    }),
  );
  for (const path of [
    "../file",
    ".git/config",
    ".crdd/state",
    "a//b",
    "a/../b",
    "/a",
  ])
    assert.equal(
      inspectWorkspaceCommand({ ...common, operation: "inspect", path }),
      null,
    );
});

import { inspectWorkspaceCommand } from "../../../src/service/workspace.ts";
import { inspectCoordinatorWorkspaceResults } from "../../../../coordinator/src/lifecycle/validation.ts";

/**
 * Task別Workspace観測の旧1024件上限を超える集合を検査する。
 * @responsibility 観測量では拒否せず対象相関・一意性・不明状態を維持する。
 * @trace CPR-UT-009
 * @precondition 一つのWorkspaceに属する1025件の合成観測を用意する。
 * @stimulus 正常集合、重複Operation、別対象と欠測を渡す。
 * @observation 返却件数と不正集合のnull。
 * @oracle 旧上限超過だけは受理し、不正観測を空集合や正常へ補完しない。
 * @cleanup N/A: 値検査だけ。
 * @boundary 公開結果の純粋検査。Gitや削除を発行しない。
 */
test("Task別Workspace観測は旧1024件を超えても対象相関を検査する", () => {
  const WORKSPACE_ID = "00000000-0000-0000-0000-000000000001";
  const values = Array.from({ length: 1025 }, (_, index) => ({
    taskId: `task-${index}`,
    attemptId: `attempt-${index}`,
    operationId: `operation-${index}`,
    result: {
      workspaceId: WORKSPACE_ID,
      changedPaths: [],
      canonicalRepositoryChanged: false,
      changeAttribution: "unattributed",
      workspaceDeletionIssued: false,
    },
  }));
  assert.equal(
    inspectCoordinatorWorkspaceResults(values, WORKSPACE_ID)?.length,
    1025,
  );
  assert.equal(
    inspectCoordinatorWorkspaceResults([...values, values[0]], WORKSPACE_ID),
    null,
  );
  assert.equal(
    inspectCoordinatorWorkspaceResults(
      values,
      "00000000-0000-0000-0000-000000000002",
    ),
    null,
  );
  assert.equal(
    inspectCoordinatorWorkspaceResults(
      values.map(({ result, ...entry }) => entry),
      WORKSPACE_ID,
    ),
    null,
  );
});
