/**
 * coordinator:integration:task-integration-record-adapterの検証範囲を定義する。
 *
 * @packageDocumentation
 * @responsibility coordinator:integration:task-integration-record-adapterが所有する検証責務を実行する。
 * @trace PRL-IT-005
 * @level IT
 * @scope project、runtime、integration、record、adapter
 * @boundary PRL-IT-005=Related 2 Blocks: Task State→Authority Gate→Runtime
 */

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  beginWorkspaceOperation,
  createQueue,
  initializeExecutionStore,
  readQueueEntry,
  readWorkspaceState,
  selectNextQueueEntry,
  updateQueue,
  type WorkspaceRecord,
} from "@qual-lab/crdd-execution-model";
import {
  projectExecutionFixture,
  initialExecutionInput,
} from "../../../execution-model/tests/fixtures/execution-plan.ts";
import { workspaceMergeReceiptFixture } from "../../../execution-model/tests/fixtures/stored-execution.ts";
import {
  ensureRepositoryExecutionDataAreaFromWorkingDirectory,
  requireReadyRepositoryExecutionDataArea,
  resolveExecutionStorageDirectory,
} from "../../src/lifecycle/host.ts";
import { createTestPersistence } from "../fixtures/task-persistence-fixture.ts";
import { taskExecutionSelections } from "../fixtures/ai-selection.ts";
import { canonicalJson } from "../support/contract-assertions.ts";

/**
 * 外部の選択関数を評価せず、固定優先順で選び短期Ownerを解放する。
 * @responsibility 旧callbackの注入と、差分がない選択での保存を防ぐ。
 * @trace PRL-IT-005
 * @precondition 自己生成Rootの実Snapshot・Kernel・Reader。任意Snapshot callbackは使用しない。
 * @stimulus 固定Stateのopenを一回失敗させ、復旧後は旧引数位置へthrowする関数を渡す。
 * @observation Reader拒否、選択ID、外部関数の呼出し数、state/history bytes、後続再取得。
 * @oracle 観測不明では保存せず、再取得後も外部関数を呼ばず対話Queueを選ぶ。
 * @cleanup 既存fixture hookが今回Rootだけを回収する。
 * @boundary 実短期Storeと用途固定の選択観測。実行・回収・全codec成立の証拠にはしない。
 */
test("Queueは外部選択を呼ばず実Storeの優先順と解放を維持する", (t) => {
  const { root } = fixture(t);
  const stateFile = path.join(root, ".crdd", "execution-model", "state.json");
  const historyFile = path.join(
    root,
    ".crdd",
    "execution-model",
    "history.jsonl",
  );
  const before = fs.readFileSync(stateFile);
  const historyBefore = fs.existsSync(historyFile)
    ? fs.readFileSync(historyFile)
    : null;
  const directory = resolveExecutionStorageDirectory(root);
  const originalOpen = fs.openSync;
  let readFailures = 0;
  const opening = t.mock.method(
    fs,
    "openSync",
    (...args: Parameters<typeof fs.openSync>) => {
      if (args[0] === stateFile && readFailures === 0) {
        readFailures++;
        throw new Error("synthetic_queue_state_unavailable");
      }
      return originalOpen(...args);
    },
  );
  try {
    for (const args of [
      [directory, "binding-a"],
      [directory, "binding-a", ""],
      [directory, "binding-a", "other/repository"],
    ]) {
      const invalid = Reflect.apply(selectNextQueueEntry, undefined, args);
      assert.equal(invalid.status, "blocked");
      assert.equal(invalid.reason, "coordinator_snapshot_input_invalid");
    }
    assert.equal(readFailures, 0);
    const refused = selectNextQueueEntry(directory, "binding-a", "queue-a");
    assert.equal(refused.status, "blocked");
    assert.equal(refused.reason, "coordinator_state_read_unconfirmed");
    assert.equal(refused.value, null);
    assert.equal(refused.manualRecoveryRequired, true);
    assert.equal(refused.recoveryId, null);
    assert.equal(readFailures, 1);
  } finally {
    opening.mock.restore();
  }
  assert.deepEqual(fs.readFileSync(stateFile), before);
  let callbackCalls = 0;
  const invalid = Reflect.apply(selectNextQueueEntry, undefined, [
    directory,
    "binding-a",
    () => {
      callbackCalls++;
      throw new Error("synthetic_selection_failure");
    },
  ]);
  assert.equal(invalid.status, "blocked");
  assert.equal(invalid.reason, "coordinator_snapshot_input_invalid");
  assert.equal(callbackCalls, 0);
  const selected = selectNextQueueEntry(directory, "binding-a", "queue-a");
  assert.equal(selected.status, "completed");
  assert.equal(selected.reason, "coordinator_interactive_queue_selected");
  assert.equal(selected.value?.queueId, "queue-a");
  assert.equal(callbackCalls, 0);
  assert.deepEqual(fs.readFileSync(stateFile), before);
  if (historyBefore === null) assert.equal(fs.existsSync(historyFile), false);
  else assert.deepEqual(fs.readFileSync(historyFile), historyBefore);
  assert.equal(
    readWorkspaceState(resolveExecutionStorageDirectory(root), "binding-a")
      .status,
    "completed",
  );
  assert.deepEqual(fs.readFileSync(stateFile), before);
  finishFixtureQueue(root);
  const after = readWorkspaceState(
    resolveExecutionStorageDirectory(root),
    "binding-a",
  );
  assert.equal(after.status, "completed");
  assert.equal(
    after.value?.snapshotRevision,
    JSON.parse(before.toString("utf8")).revision + 1,
  );
});

/**
 * Workspace時計例外を固定保存操作と実Storeへ接続する。
 * @responsibility 元のWorkspace削除候補のthrow・無書込み・解放後再取得を維持する。
 * @trace PRL-IT-005
 * @precondition 自己生成Rootと操作専用Lockを使用し、Workspace値だけを合成する。
 * @stimulus 用途限定操作でWorkspaceを保存後、削除候補の時計を一回throwさせる。
 * @observation 固定拒否、時計回数、state/history bytes、後続Readerと保存。
 * @oracle 例外で元本文を変更せず、短期Owner解放後の操作が成功する。
 * @cleanup finallyで今回の操作専用Lockを解放後、fixtureが今回Rootを清掃する。
 * @boundary 固定Workspace操作と実Filesystem。合成結果を実Git回収の証明にしない。
 */
test("Workspace時計例外は実Storeの固定拒否と解放へ閉じる", (t) => {
  const { root } = fixture(t);
  const repository = resolveExecutionStorageDirectory(root);
  const id = "22222222-2222-2222-2222-222222222222";
  const creation = beginWorkspaceOperation(
    repository,
    "binding-a",
    "project-a",
    "queue-a",
    id,
    "create",
  );
  assert.equal(creation.status, "completed");
  assert.ok(creation.value);
  const workspace: WorkspaceRecord = {
    workspaceId: id,
    name: null,
    generation: 1,
    baseCommit: "a".repeat(40),
    head: "a".repeat(40),
    phase: "creating",
    holdUntil: null,
    pending: {
      operationId: id,
      kind: "create",
      expectedHead: "a".repeat(40),
      discardChanges: false,
    },
    primaryFailure: null,
    lastResult: null,
  };
  assert.equal(creation.value.save(0, workspace).status, "completed");
  assert.equal(creation.value.release().status, "completed");
  const lease = beginWorkspaceOperation(
    repository,
    "binding-a",
    "project-a",
    "queue-a",
    id,
    "discard",
  );
  assert.equal(lease.status, "completed");
  assert.ok(lease.value);
  try {
    assert.equal(
      lease.value.save(1, {
        ...workspace,
        generation: 2,
        phase: "discarding",
        pending: {
          operationId: id,
          kind: "discard",
          expectedHead: workspace.head,
          discardChanges: false,
        },
      }).status,
      "completed",
    );
    const saved = lease.value.saveObservation(2, {
      status: "completed",
      reason: "worktree_removed",
      workspaceId: id,
      relativePath: null,
      branch: null,
      expectedCommit: null,
      effectIssued: true,
      worktreeRemoved: true,
      branchRemoved: true,
      workspaceDirectoryRetained: false,
      observation: null,
    });
    assert.equal(saved.status, "completed", saved.reason);
    const stateFile = path.join(root, ".crdd", "execution-model", "state.json");
    const historyFile = path.join(
      root,
      ".crdd",
      "execution-model",
      "history.jsonl",
    );
    const before = fs.readFileSync(stateFile);
    const historyBefore = fs.existsSync(historyFile)
      ? fs.readFileSync(historyFile)
      : null;
    let clockCalls = 0;
    const clock = t.mock.method(Date, "now", () => {
      clockCalls++;
      throw Error("synthetic_clock_failure");
    });
    let rejected: ReturnType<typeof lease.value.save>;
    try {
      rejected = lease.value.save(3, null);
    } finally {
      clock.mock.restore();
    }
    assert.deepEqual(rejected, {
      status: "blocked",
      reason: "coordinator_snapshot_operation_invalid_or_unconfirmed",
      value: null,
      manualRecoveryRequired: false,
      recoveryId: null,
    });
    assert.equal(clockCalls, 1);
    assert.deepEqual(fs.readFileSync(stateFile), before);
    if (historyBefore === null) assert.equal(fs.existsSync(historyFile), false);
    else assert.deepEqual(fs.readFileSync(historyFile), historyBefore);
    assert.equal(
      readWorkspaceState(repository, "binding-a").status,
      "completed",
    );
    assert.deepEqual(fs.readFileSync(stateFile), before);
    finishFixtureQueue(root);
    const after = readWorkspaceState(repository, "binding-a");
    assert.equal(after.status, "completed");
    assert.equal(
      after.value?.snapshotRevision,
      JSON.parse(before.toString("utf8")).revision + 1,
    );
  } finally {
    assert.equal(lease.value.release().status, "completed");
  }
});

/**
 * fixtureのTest準備責務を実行する。
 * @responsibility fixtureがTest Caseへ渡す前提状態または観測値を決定論的に構築する。
 * @trace PRL-IT-005
 * @precondition 呼出し元Test Caseが必要な入力を渡す。
 * @stimulus fixtureを呼び出す。
 * @observation 返却値、生成fixtureまたは観測値を取得する。
 * @oracle 呼出し元Test Caseが期待条件を判定できる形で結果を返す。
 * @cleanup 呼出し元Test Caseまたは登録済みhookが作成資源を清掃する。
 * @boundary PRL-IT-005=Direct Boundary: coordinator Test Source→対象契約
 */
function fixture(t: test.TestContext) {
  const repository = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "../../../..",
  );
  const area = requireReadyRepositoryExecutionDataArea(
    ensureRepositoryExecutionDataAreaFromWorkingDirectory(repository, "tmp"),
    "fixture_repository_root_invalid",
  );
  const parent = fs.realpathSync.native(area.directory);
  const root = fs.mkdtempSync(
    path.join(parent, "crdd-project-integration-record-"),
  );
  execFileSync("git", ["init", "--quiet", root], { windowsHide: true });
  t.after(() => {
    assert.equal(fs.realpathSync.native(root), root);
    assert.equal(path.dirname(root), parent);
    fs.rmSync(root, { recursive: true, force: true });
    assert.equal(fs.existsSync(root), false);
  });
  const created = projectExecutionFixture({
    taskExecutionSelections: taskExecutionSelections(),
    projectId: "project-a",
    milestoneId: "milestone-a",
    repositoryRevision: "a".repeat(40),
    maximumConcurrency: 1,
    milestoneAcceptanceCriteria: ["accepted"],
    objectives: [{ id: "objective-a", acceptanceCriteria: ["done"] }],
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
  assert.equal(created.status, "completed");
  if (created.status !== "completed") throw new Error("fixture_state_invalid");
  assert.equal(
    initializeExecutionStore(
      resolveExecutionStorageDirectory(root),
      "binding-a",
    ).status,
    "completed",
  );
  const ports = createTestPersistence(root, "binding-a");
  assert.equal(
    createQueue(ports.repository, ports.repositoryBindingId, {
      kind: "scheduled",
      input: [
        {
          queueId: "queue-a",
          projectId: "project-a",
          milestoneId: "milestone-a",
          requestHash: "b".repeat(64),
          originLane: "interactive",
          repositoryRevision: "a".repeat(40),
          scopeHash: "c".repeat(64),
        },
        initialExecutionInput(created.state),
      ],
    }).status,
    "completed",
  );
  return { root };
}

/** 現行Queueの終了書込みで短期Ownerを再取得する。 @trace PRL-IT-005 */
function finishFixtureQueue(root: string) {
  const repository = resolveExecutionStorageDirectory(root);
  const current = readQueueEntry(repository, "binding-a", "queue-a");
  assert.ok(current.value, current.reason);
  const saved = updateQueue(repository, "binding-a", {
    kind: "operation",
    input: [
      "queue-a",
      current.value.generation,
      {
        state: "cancelled",
        resumeCondition: null,
        resultReference: null,
        leasePresent: false,
        leaseIsNull: true,
      },
      {
        borrowActiveLease: () => undefined,
        isActiveLeaseObserved: () => false,
      },
    ],
  });
  assert.equal(saved.status, "completed", saved.reason);
}

/**
 * 未知欄・結果Hash・Queue結合の破損を現在保存から拒否する。
 * @responsibility 外側Hashだけの一致を結果契約の証明にしないことを確認する。
 * @trace PRL-IT-005
 * @precondition 対象Queueに結合した確定マージ結果が単一状態に保存済みである。
 * @stimulus 結果の未知欄、内容Hash、Queue結合を個別に破損する。
 * @observation 読取りの状態と保存bytesを確認する。
 * @oracle 観測不能として停止し不正保存を置換しない。
 * @cleanup 登録済みhookが自己所有Repositoryを回収する。
 * @boundary 結果Port→現在Snapshotの内容検査。
 */
test("現行結果保存は未知欄・Hash・Queue結合破損を拒否して保全する", (t) => {
  const { root } = fixture(t);
  const file = path.join(root, ".crdd", "execution-model", "state.json");
  const original = `${canonicalJson({
    ...JSON.parse(fs.readFileSync(file, "utf8")),
    results: [workspaceMergeReceiptFixture()],
  })}\n`;
  fs.writeFileSync(file, original);
  const baseline = readWorkspaceState(
    resolveExecutionStorageDirectory(root),
    "binding-a",
  );
  assert.equal(baseline.status, "completed", baseline.reason);
  assert.deepEqual(baseline.value?.results, [workspaceMergeReceiptFixture()]);
  for (const change of [
    { unexpected: true },
    { contentHash: "f".repeat(64) },
    { milestoneId: "milestone-mismatch" },
  ]) {
    const saved = JSON.parse(original);
    Object.assign(saved.results[0], change);
    fs.writeFileSync(file, `${canonicalJson(saved)}\n`);
    const before = fs.readFileSync(file);
    const observed = readWorkspaceState(
      resolveExecutionStorageDirectory(root),
      "binding-a",
    );
    assert.equal(observed.status, "blocked", JSON.stringify(change));
    assert.equal(observed.reason, "coordinator_state_read_unconfirmed");
    assert.equal(observed.manualRecoveryRequired, true);
    assert.deepEqual(fs.readFileSync(file), before);
  }
});
