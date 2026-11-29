/**
 * Workspace操作を実Git・実Snapshot・既存Leaseで結合検証する。
 * @packageDocumentation
 * @responsibility 複数Task継続、Root分離、明示破棄と再入場。
 * @trace PRL-IT-011
 * @trace PRL-IT-013
 * @trace CPR-IT-001
 * @trace CPR-IT-004
 * @trace CPR-IT-006
 * @trace PRL-IT-012
 * @trace RFD-IT-029
 * @level IT
 * @scope CoordinatorとVersion Control。AIは合成作業のみ。
 * @boundary 実Filesystem／Git／既存操作Lease。Provider・Dockerなし。
 */

import assert from "node:assert/strict";
import { getRepository } from "@qual-lab/crdd-version-control";
import { prepareFixtureRecovery } from "../../../coordinator/tests/support/recovery-repository.ts";
import childProcess, {
  execFile,
  execFileSync,
  spawn,
} from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs";
import {
  parseStoredExecutionFixture,
  readStoredExecutionFixture,
} from "../../../execution-model/tests/fixtures/stored-execution.ts";
import {
  initialExecutionInput,
  withCallerPlan,
} from "../../../execution-model/tests/fixtures/execution-plan.ts";
import { stripTypeScriptTypes, syncBuiltinESMExports } from "node:module";
import path from "node:path";
import test, { mock, type TestContext } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";
import {
  beginWorkspaceOperation,
  createQueue,
  leaseAcquisitionRecoveryId,
  readObjectiveAdmission,
  readState,
  readWorkspaceState,
  retireStateRecords,
  saveIntegrationRecord,
  saveProjectExecutionState,
} from "@qual-lab/crdd-execution-model";
import { acceptResult } from "../../../coordinator/src/lifecycle/decision.ts";
import { runTestSingleTaskAttempt } from "../../../coordinator/tests/support/task-requests.ts";
import { acquireCoordinatorSnapshotLease } from "../../../coordinator/src/lifecycle/host.ts";
import { resolveExecutionStorageDirectory } from "../../../coordinator/src/lifecycle/host.ts";
import {
  executeWorkspace,
  manageWorkspace,
  observeWorkspaceExecutionTarget,
  prepareWorkspaceExecutionTarget,
  type WorkspaceManagementRequest,
  type WorkspaceView,
} from "../../src/service/workspace.ts";
import { queryState } from "@qual-lab/crdd-coordinator";
import { runTestCoordinatorOperation } from "../../../coordinator/tests/fixtures/task-persistence-fixture.ts";
import {
  confirmPreparedWorkspaceTarget,
  workspacePlanReadyForAcceptance,
} from "../../../coordinator/src/lifecycle/workspace.ts";
import {
  fixture as prepareFixture,
  git,
  readFixtureSnapshot,
} from "../../../coordinator/tests/fixtures/workspace-surface.ts";
import { canonicalJson } from "../../../coordinator/tests/support/contract-assertions.ts";

/** 共有FixtureにServer所有の操作だけを接続する。 @trace CPR-IT-001 */
function fixture(t: TestContext, independent = false) {
  const prepared = prepareFixture(t, independent);
  return {
    ...prepared,
    operate: (
      operation: Omit<
        WorkspaceManagementRequest,
        keyof typeof prepared.common
      > &
        Record<string, unknown>,
    ) =>
      manageWorkspace({
        ...prepared.common,
        ...(operation.operation === "create" ? { baseBranch: "main" } : {}),
        ...operation,
      } as WorkspaceManagementRequest),
  };
}

/** 同じProjectに独立したWorkspaceとQueueを二組用意する。 @trace PRL-IT-012 */
function seedWorkspacePair(f: ReturnType<typeof fixture>) {
  const startState = f
    .snapshot()
    .projects.find(({ queueId }) => queueId === f.common.queueId);
  assert.ok(startState);
  const ids = [randomUUID(), randomUUID()] as const;
  const registerWorkspace = (workspaceId: string, index: number) => {
    const queueId = `workspace-setup-${index}`;
    const seeded: { status: string; reason: string } = createQueue(
      f.ports.repository,
      f.binding,
      {
        kind: "scheduled",
        input: [
          {
            queueId,
            projectId: f.common.projectId,
            milestoneId: startState.milestoneId,
            repositoryRevision: f.base,
            requestHash: String(index + 1).repeat(64),
            scopeHash: "e".repeat(64),
            originLane: "scheduled",
          },
          initialExecutionInput(startState),
        ],
      },
    );
    assert.equal(seeded.status, "completed", seeded.reason);
    const created = f.operate({
      operation: "create",
      queueId,
      workspaceId,
      baseCommit: f.base,
    });
    assert.equal(created.status, "completed", created.reason);
  };
  for (const [index, workspaceId] of ids.entries())
    registerWorkspace(workspaceId, index);
  return { startState, ids, registerWorkspace };
}

/** 同じ短期保存排他から管理・実行双方の競合を検証する。 @trace PRL-IT-012 */
test("Workspace管理は別Workspaceで重なり共有採用とDirectとは相互に排他する", (t) => {
  const f = fixture(t);
  const { ids } = seedWorkspacePair(f);
  const begin = (
    index: number,
    operation: Parameters<typeof beginWorkspaceOperation>[5],
  ) =>
    beginWorkspaceOperation(
      f.ports.repository,
      f.binding,
      f.common.projectId,
      `workspace-setup-${index}`,
      index === 0 ? ids[0] : ids[1],
      operation,
      operation === "merge" ? randomUUID() : undefined,
    );
  const first = begin(0, "discard");
  assert.ok(first.value, first.reason);
  try {
    const other = begin(1, "discard");
    assert.ok(other.value, other.reason);
    try {
      assert.equal(
        begin(0, "discard").reason,
        "workspace_operation_lock_present",
      );
      assert.equal(
        begin(1, "merge").reason,
        "workspace_operation_lock_present",
      );
      const direct = acquireCoordinatorSnapshotLease(
        f.root,
        f.binding,
        f.common.projectId,
        f.common.queueId,
        "project-operation",
      );
      assert.equal(direct.reason, "coordinator_lease_preexisting_resource");
      const own = acquireCoordinatorSnapshotLease(
        f.root,
        f.binding,
        f.common.projectId,
        "workspace-setup-0",
        "project-operation",
      );
      assert.equal(own.reason, "coordinator_lease_preexisting_resource");
    } finally {
      assert.equal(other.value.release().status, "completed");
    }
    const different = acquireCoordinatorSnapshotLease(
      f.root,
      f.binding,
      f.common.projectId,
      "workspace-setup-1",
      "project-operation",
    );
    assert.ok(different.value, different.reason);
    assert.equal(different.value.release().status, "completed");
  } finally {
    assert.equal(first.value.release().status, "completed");
  }
  const adoption = begin(0, "merge");
  assert.ok(adoption.value, adoption.reason);
  try {
    const before = f.snapshot();
    const concurrentMerge = f.operate({
      operation: "merge",
      queueId: "workspace-setup-1",
      workspaceId: ids[1],
      sourceCommit: f.base,
      authorize: () => true,
    });
    assert.equal(concurrentMerge.status, "blocked");
    assert.equal(concurrentMerge.reason, "workspace_operation_lock_present");
    assert.equal(concurrentMerge.mergeResult, null);
    assert.deepEqual(f.snapshot(), before);
    assert.equal(
      begin(1, "discard").reason,
      "workspace_operation_lock_present",
    );
  } finally {
    assert.equal(adoption.value.release().status, "completed");
  }
  const discard = begin(0, "discard");
  assert.ok(discard.value, discard.reason);
  try {
    assert.equal(discard.value.beginGitRegistration().status, "completed");
    const before = f.snapshot();
    const blocked = f.operate({
      operation: "discard",
      queueId: "workspace-setup-1",
      workspaceId: ids[1],
      expectedHead: f.base,
    });
    assert.equal(blocked.reason, "workspace_operation_lock_present");
    assert.equal(blocked.gitResult, null);
    assert.deepEqual(f.snapshot(), before);
    const other = begin(1, "discard");
    assert.ok(other.value, other.reason);
    try {
      assert.equal(
        other.value.beginGitRegistration().reason,
        "workspace_operation_lock_present",
      );
      discard.value.endGitRegistration();
      assert.equal(other.value.beginGitRegistration().status, "completed");
    } finally {
      assert.equal(other.value.release().status, "completed");
    }
  } finally {
    assert.equal(discard.value.release().status, "completed");
  }
});

/** @trace PRL-IT-012 正式Server受付で同一Project・Milestoneの別Workspaceを実行し、別親から元Queueへ戻る。 */
test("Serverの別Workspace実行は同時に進み、片側の異常終了で相手の所有を失わない", async (t) => {
  const f = fixture(t);
  const { startState, ids, registerWorkspace } = seedWorkspacePair(f);
  const shutdownWorkspace = randomUUID();
  const [treeA, treeB] = ids.map((id) =>
    path.join(f.root, ".crdd", "workspaces", id, "worktree"),
  );
  assert.ok(treeA && treeB);
  const targetB = prepareWorkspaceExecutionTarget(
    f.root,
    f.common.projectId,
    ids[1],
  );
  assert.ok(targetB);
  await t.test("別IDが同じ実体を指すWorktreeを拒否する", (aliasTest) => {
    const confirmB = () =>
      confirmPreparedWorkspaceTarget(
        f.root,
        f.binding,
        "workspace-setup-1",
        targetB,
      );
    assert.equal(confirmB().status, "completed");
    const beforeAlias = f.snapshot();
    const displacedB = path.join(
      path.dirname(treeB),
      "fixture-displaced-worktree",
    );
    for (const tree of [treeA, treeB]) {
      assert.equal(fs.realpathSync.native(tree), tree);
      assert.ok(fs.lstatSync(tree).isDirectory());
    }
    fs.renameSync(treeB, displacedB);
    let aliasCreated = false;
    try {
      try {
        fs.symlinkSync(
          treeA,
          treeB,
          process.platform === "win32" ? "junction" : "dir",
        );
      } catch (error) {
        if (
          !["EPERM", "EACCES"].includes(
            (error as NodeJS.ErrnoException).code ?? "",
          )
        )
          throw error;
        aliasTest.skip("実リンクを作成できない実行環境");
        return;
      }
      aliasCreated = true;
      assert.equal(fs.realpathSync.native(treeB), treeA);
      const alias = confirmB();
      assert.equal(alias.status, "blocked");
      assert.equal(alias.reason, "coordinator_workspace_target_changed");
      assert.deepEqual(f.snapshot(), beforeAlias);
    } finally {
      if (aliasCreated) {
        assert.ok(fs.lstatSync(treeB).isSymbolicLink());
        assert.equal(fs.realpathSync.native(treeB), treeA);
        fs.unlinkSync(treeB);
      }
      fs.renameSync(displacedB, treeB);
      assert.equal(confirmB().status, "completed");
    }
  });
  const control = path.join(f.root, ".crdd", "parallel-fixture");
  fs.mkdirSync(control);
  fs.writeFileSync(path.join(control, `${ids[0]}.before-start`), "", {
    flag: "wx",
  });
  const workerUrl = new URL(
    "../../src/service/execution-child.ts",
    import.meta.url,
  );
  const workerEntry = fileURLToPath(workerUrl);
  const preload = new URL(
    "../support/workspace-graph-child.ts",
    import.meta.url,
  ).href;
  const children: ReturnType<typeof spawn>[] = [];
  const closed: Promise<void>[] = [];
  const errors = new Map<number, string>();
  const intercept = t.mock.module("node:child_process", {
    namedExports: {
      spawn: (
        executable: string,
        argv: readonly string[],
        options: Parameters<typeof spawn>[2],
      ) => {
        assert.equal(executable, process.execPath);
        assert.deepEqual(argv, [workerEntry]);
        const child = spawn(
          executable,
          ["--experimental-test-module-mocks", "--import", preload, ...argv],
          {
            ...options,
            stdio: ["ignore", "ignore", "pipe", "ipc"],
            env: {
              ...(options?.env ?? process.env),
              CRDD_GRAPH_FIXTURE_DIRECTORY: control,
            },
          },
        );
        children.push(child);
        closed.push(
          new Promise((resolve) => child.once("close", () => resolve())),
        );
        child.stderr?.on("data", (chunk: Buffer) => {
          if (child.pid !== undefined)
            errors.set(
              child.pid,
              (errors.get(child.pid) ?? "") + chunk.toString(),
            );
        });
        return child;
      },
    },
  });
  const loaded = await import(
    new URL("?workspace-parallel-fixture", workerUrl).href
  );
  const bridge = t.mock.module(workerUrl.href, {
    namedExports: { runObjectiveInChild: loaded.runObjectiveInChild },
  });
  const { createObjectiveRuns, executeCoordinatorOperation } = await import(
    "../../src/service/execution.ts"
  );
  const requests = ids.map((workspaceId, index) => {
    const request = withCallerPlan({
      operation: "start",
      requestId: `request-parallel-${index}`,
      projectId: f.common.projectId,
      milestoneId: startState.milestoneId,
      repositoryRevision: f.base,
      objective: "Execute the workspace fixture.",
      acceptanceCriteria: ["done"],
      allowedPaths: ["source.txt"],
      readPaths: ["source.txt"],
      maximumConcurrency: 1,
      maximumReplans: 0,
      originLane: "interactive",
      adoptResult: false,
      workspaceId,
    } as const);
    if (index === 0) return request;
    const first = request.plan.tasks[0];
    assert.ok(first);
    return withCallerPlan(request, {
      ...request.plan,
      tasks: [first, { ...first, id: "task-b", dependencies: [first.id] }],
    });
  });
  const execution = {
    scope: "local",
    repositoryRoot: f.root,
    objectiveRuns: createObjectiveRuns(),
  } as const;
  const execute = (request: unknown, signal = new AbortController().signal) =>
    executeCoordinatorOperation("objective", request, execution, signal);
  const launchFreshServer = (request: unknown, unknownPid?: number) => {
    const server = fileURLToPath(
      new URL("../support/workspace-graph-server.ts", import.meta.url),
    );
    const command = promisify(execFile)(
      process.execPath,
      [
        "--experimental-test-module-mocks",
        server,
        f.root,
        control,
        JSON.stringify(request),
        ...(unknownPid === undefined ? [] : [String(unknownPid)]),
      ],
      { encoding: "utf8", windowsHide: true, timeout: 15_000 },
    );
    const result = command.then(({ stdout }) => {
      const response = JSON.parse(stdout) as {
        pid: number;
        outcome: Awaited<ReturnType<typeof execute>>;
      };
      assert.equal(response.pid, command.child.pid);
      assert.notEqual(response.pid, process.pid);
      return response.outcome;
    });
    return { process: command.child, result };
  };
  const executeFromFreshServer = (request: unknown, unknownPid?: number) =>
    launchFreshServer(request, unknownPid).result;
  // 起動が止まった時だけ自己生成Fixtureを観測し、取得未確定の段階を絞る。
  const startFailure = (id: string) => {
    const root = path.join(f.root, ".crdd");
    try {
      const stored = parseStoredExecutionFixture(
        fs.readFileSync(
          path.join(root, "execution-model", "state.json"),
          "utf8",
        ),
      );
      const queues = stored.queueEntries.filter(
        (queue) => queue.workspaceId === id,
      );
      const scope = createHash("sha256").update(id).digest("hex").slice(0, 40);
      return {
        revision: stored.revision,
        physicalLeasePresent: fs
          .readdirSync(path.join(root, "lock"))
          .some(
            (file) =>
              file.startsWith("coordinator.lease.") &&
              file.endsWith(`-workspace-${scope}.lock`),
          ),
        queues: queues.map(({ queueId, state, ownerGeneration }) => ({
          queueId,
          state,
          ownerPresent: ownerGeneration !== null,
          pendingPhases: stored.leaseIntents
            .filter((intent) => intent.queueId === queueId)
            .map(({ phase }) => phase),
          evidence: stored.leaseEvidence
            .filter(({ content }) => content.queueId === queueId)
            .map(({ content }) => content.disposition),
        })),
      };
    } catch (error) {
      return {
        observation: "unavailable",
        code: (error as NodeJS.ErrnoException).code ?? null,
      };
    }
  };
  const ready = async (id: string) => {
    const until = performance.now() + 14_000;
    while (performance.now() < until) {
      const file = fs
        .readdirSync(control)
        .find((name) => name.startsWith(`${id}.`) && name.endsWith(".ready"));
      if (file) {
        const processId = Number(file.split(".")[1]);
        const child = children.find(({ pid }) => pid === processId);
        assert.ok(child);
        return child;
      }
      if (
        children.length >= 2 &&
        children.every(
          (child) => child.exitCode !== null || child.signalCode !== null,
        )
      )
        break;
      await delay(30);
    }
    throw Error(
      `fixture_workspace_not_started: ${JSON.stringify({ errors: [...errors.values()], observed, failedScope: startFailure(id) })}`,
    );
  };
  const jobs: ReturnType<typeof execute>[] = [];
  const observed: Awaited<ReturnType<typeof execute>>[] = [];
  const assertAdoptionRequired = (
    outcome: Awaited<ReturnType<typeof execute>> | undefined,
    queueId: string,
  ) => {
    assert.equal(outcome?.kind, "result", JSON.stringify(outcome));
    assert.ok(outcome?.kind === "result");
    assert.equal(outcome.value.status, "blocked");
    assert.equal(
      outcome.value.reason,
      "coordinator_workspace_adoption_required",
    );
    assert.equal(outcome.value.effectState, "settled");
    assert.equal(outcome.value.cleanupConfirmed, true);
    assert.equal(outcome.value.manualRecoveryRequired, false);
    assert.ok("queueId" in outcome.value);
    assert.equal(outcome.value.queueId, queueId);
    assert.equal(outcome.value.projectId, f.common.projectId);
    assert.equal(outcome.value.milestoneId, startState.milestoneId);
    assert.deepEqual(outcome.value.recoveryIds, []);
  };
  try {
    jobs.push(
      ...requests.map(async (request) => {
        const result = await execute(request);
        observed.push(result);
        return result;
      }),
    );
    const [a, b] = await Promise.all(ids.map(ready));
    assert.ok(a && b && a.pid !== b.pid);
    const before = f.snapshot();
    const owned = ids.map((workspaceId) =>
      before.queueEntries.find(
        (q) => q.workspaceId === workspaceId && q.state === "running",
      ),
    );
    const [queueA, queueB] = owned;
    assert.ok(queueA?.ownerGeneration && queueB?.ownerGeneration);
    assert.notEqual(queueA.queueId, queueB.queueId);
    assert.equal(
      before.projects.find((p) => p.queueId === queueA.queueId)?.tasks[0]
        ?.startPhase,
      "handoff_prepared",
    );
    assert.equal(
      before.projects.find((p) => p.queueId === queueB.queueId)?.tasks[0]
        ?.state,
      "running",
    );
    const liveSourceB = fs.readFileSync(path.join(treeB, "source.txt"));
    const discard = f.operate({
      operation: "discard",
      queueId: queueB.queueId,
      workspaceId: ids[1],
      expectedHead: f.base,
      discardChanges: true,
    });
    assert.equal(discard.status, "blocked");
    assert.equal(discard.reason, "coordinator_lease_unavailable");
    assert.equal(discard.gitResult, null);
    assert.deepEqual(
      fs.readFileSync(path.join(treeB, "source.txt")),
      liveSourceB,
    );
    assert.deepEqual(f.snapshot(), before);
    // Gitの共有排他は維持し、別ScopeのWorkspace準備自体は止めない。
    registerWorkspace(shutdownWorkspace, 2);
    const afterCreate = f.snapshot();
    for (const q of [queueA, queueB]) {
      assert.deepEqual(
        afterCreate.queueEntries.find((item) => item.queueId === q.queueId),
        q,
      );
      assert.deepEqual(
        afterCreate.leaseIntents.find((item) => item.queueId === q.queueId),
        before.leaseIntents.find((item) => item.queueId === q.queueId),
      );
    }
    const originalB = requests[1];
    assert.ok(originalB);
    const competitor = execute({
      ...originalB,
      requestId: "same-workspace-competitor",
    });
    jobs.push(competitor);
    const rejected = await competitor;
    assert.equal(rejected.kind, "result", JSON.stringify(rejected));
    assert.equal(rejected.value.status, "blocked");
    assert.equal(rejected.value.effectState, "no_effect");
    assert.equal(rejected.value.manualRecoveryRequired, false);
    const replay = { ...originalB, operation: "resume" };
    const prior = f.snapshot();
    const live = await executeFromFreshServer(replay);
    assert.equal(live.kind, "result", JSON.stringify(live));
    assert.equal(live.value.reason, "coordinator_objective_already_running");
    assert.equal(live.value.effectState, "no_effect");
    assert.equal(live.value.manualRecoveryRequired, false);
    assert.ok("queueId" in live.value);
    assert.equal(live.value.queueId, queueB.queueId);
    assert.deepEqual(f.snapshot(), prior);
    assert.ok(b.pid);
    const unknown = await executeFromFreshServer(replay, b.pid);
    assert.equal(unknown.kind, "result", JSON.stringify(unknown));
    assert.equal(
      unknown.value.reason,
      "coordinator_lease_owner_observation_unknown",
    );
    assert.equal(unknown.value.effectState, "unknown");
    assert.equal(unknown.value.manualRecoveryRequired, true);
    assert.equal(unknown.value.cleanupConfirmed, false);
    assert.ok("recoveryIds" in unknown.value);
    assert.deepEqual(unknown.value.recoveryIds, [
      leaseAcquisitionRecoveryId(
        f.binding,
        f.common.projectId,
        queueB.queueId,
        "project-operation",
      ),
    ]);
    assert.deepEqual(f.snapshot(), prior);
    assert.ok(a.kill("SIGKILL"));
    assert.deepEqual(await jobs[0], { kind: "result_unconfirmed" });
    const retained = f.snapshot();
    assert.deepEqual(
      retained.queueEntries.find((q) => q.queueId === queueB.queueId),
      queueB,
    );
    assert.ok(
      retained.leaseIntents.some((lease) => lease.queueId === queueB.queueId),
    );
    const originalLease = retained.leaseIntents.find(
      (lease) => lease.queueId === queueA.queueId,
    );
    assert.ok(originalLease);
    assert.equal(
      originalLease.recoveryId,
      leaseAcquisitionRecoveryId(
        f.binding,
        f.common.projectId,
        queueA.queueId,
        "project-operation",
      ),
    );
    const originalA = requests[0];
    assert.ok(originalA);
    const cancelRecovery = new AbortController();
    const recoveryArm = path.join(control, "cancel-after-recovery.arm");
    const attemptMarkers = () =>
      fs
        .readdirSync(control)
        .filter(
          (name) => name.endsWith(".ready") && name.startsWith(`${ids[0]}.`),
        );
    const originalAttempts = attemptMarkers();
    fs.writeFileSync(recoveryArm, queueA.queueId, { flag: "wx" });
    try {
      const interruptedRecovery = execute(
        { ...originalA, operation: "resume" },
        cancelRecovery.signal,
      );
      jobs.push(interruptedRecovery);
      const deadline = Date.now() + 8_000;
      while (
        !fs.existsSync(path.join(control, "cancel-after-recovery.ready"))
      ) {
        assert.ok(
          Date.now() < deadline,
          "fixture_waiting_for_durable_recovery",
        );
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      cancelRecovery.abort();
      fs.writeFileSync(path.join(control, "cancel-after-recovery.sent"), "", {
        flag: "wx",
      });
      // 受付が切れた応答には回復情報を返さず、保存済みの事実は別に照合する。
      assert.deepEqual(await interruptedRecovery, {
        kind: "publication_denied",
      });
      const after = f.snapshot();
      assert.deepEqual(
        after.queueEntries.find((q) => q.queueId === queueB.queueId),
        queueB,
      );
      assert.deepEqual(
        after.projects.find((item) => item.queueId === queueB.queueId),
        retained.projects.find((item) => item.queueId === queueB.queueId),
      );
      assert.deepEqual(
        after.leaseIntents.filter((item) => item.queueId === queueB.queueId),
        retained.leaseIntents.filter((item) => item.queueId === queueB.queueId),
      );
      assert.deepEqual(
        after.leaseEvidence.filter(
          (item) => item.content.queueId === queueB.queueId,
        ),
        retained.leaseEvidence.filter(
          (item) => item.content.queueId === queueB.queueId,
        ),
      );
      assert.equal(
        after.queueEntries.find((q) => q.queueId === queueA.queueId)?.state,
        "recovery_required",
      );
      assert.equal(
        after.leaseIntents.some((lease) => lease.queueId === queueA.queueId),
        false,
      );
      assert.deepEqual(
        after.leaseEvidence
          .filter(
            ({ content }) =>
              content.queueId === queueA.queueId &&
              content.disposition === "recovered_after_owner_loss",
          )
          .map(({ content }) => content),
        [
          {
            kind: originalLease.kind,
            queueId: queueA.queueId,
            ownerGeneration: originalLease.ownerGeneration,
            ownerProcessId: originalLease.ownerProcessId,
            disposition: "recovered_after_owner_loss",
          },
        ],
      );
      assert.deepEqual(attemptMarkers(), originalAttempts);
      assert.equal(
        fs.existsSync(
          path.join(f.root, ".crdd", "lock", "execution-model.state.lock"),
        ),
        false,
      );
    } finally {
      fs.rmSync(recoveryArm, { force: true });
    }
    fs.unlinkSync(path.join(control, `${ids[0]}.before-start`));
    fs.writeFileSync(path.join(control, `${ids[0]}.continue`), "", {
      flag: "wx",
    });
    const resume = executeFromFreshServer({
      ...originalA,
      operation: "resume",
    });
    jobs.push(resume);
    const recovery = await resume;
    assertAdoptionRequired(recovery, queueA.queueId);
    const resumed = f.snapshot();
    assert.deepEqual(
      resumed.queueEntries.find((q) => q.queueId === queueB.queueId),
      queueB,
    );
    assert.equal(
      resumed.projects.find((p) => p.queueId === queueB.queueId)?.tasks[0]
        ?.state,
      "running",
    );
    assert.equal(
      resumed.projects.find((p) => p.queueId === queueA.queueId)?.tasks[0]
        ?.state,
      "completed",
      JSON.stringify(recovery),
    );
    assert.equal(
      resumed.leaseIntents.some((lease) => lease.queueId === queueA.queueId),
      false,
    );
    // 実開始通知済みの別実行をServerから取り消しても、Bの実行を止めない。
    const cancelWorkspace = randomUUID();
    registerWorkspace(cancelWorkspace, 3);
    const cancelRequest = withCallerPlan({
      ...originalB,
      workspaceId: cancelWorkspace,
      requestId: "cancel-after-start-notification",
    });
    const cancelling = execute(cancelRequest);
    jobs.push(cancelling);
    await ready(cancelWorkspace);
    const beforeCancel = f.snapshot();
    const cancelQueue = beforeCancel.queueEntries.find(
      (q) => q.workspaceId === cancelWorkspace && q.state === "running",
    );
    assert.ok(cancelQueue?.ownerGeneration);
    const findTask = (state: typeof beforeCancel, queueId: string) =>
      state.projects.find((project) => project.queueId === queueId)?.tasks[0];
    assert.equal(
      findTask(beforeCancel, cancelQueue.queueId)?.startPhase,
      "running",
    );
    const { requestId, projectId, repositoryRevision } = cancelRequest;
    const cancellationTarget = await executeCoordinatorOperation(
      "state",
      {
        requestId,
        projectId,
        repositoryRevision,
        queueId: cancelQueue.queueId,
      },
      execution,
      new AbortController().signal,
    );
    assert.equal(
      cancellationTarget.kind,
      "result",
      JSON.stringify(cancellationTarget),
    );
    assert.ok(
      "launchId" in cancellationTarget.value &&
        typeof cancellationTarget.value.launchId === "string",
    );
    assert.deepEqual(
      await executeCoordinatorOperation(
        "cancel",
        { requestId, projectId, launchId: cancellationTarget.value.launchId },
        execution,
        new AbortController().signal,
      ),
      { kind: "cancellation_requested" },
    );
    const cancelled = await cancelling;
    assert.equal(cancelled.kind, "result", JSON.stringify(cancelled));
    assert.equal(
      cancelled.value.status,
      "cancelled",
      JSON.stringify(cancelled),
    );
    assert.equal(cancelled.value.effectState, "settled");
    assert.equal(cancelled.value.cleanupConfirmed, true);
    assert.equal(cancelled.value.manualRecoveryRequired, false);
    assert.ok("queueId" in cancelled.value);
    assert.equal(cancelled.value.queueId, cancelQueue.queueId);
    const afterCancel = f.snapshot();
    const cancelledQueue = afterCancel.queueEntries.find(
      (q) => q.queueId === cancelQueue.queueId,
    );
    assert.equal(cancelledQueue?.state, "cancelled");
    assert.equal(cancelledQueue?.ownerGeneration, null);
    assert.equal(
      findTask(afterCancel, cancelQueue.queueId)?.state,
      "cancelled",
    );
    assert.deepEqual(
      afterCancel.leaseIntents,
      beforeCancel.leaseIntents.filter(
        (lease) => lease.queueId !== cancelQueue.queueId,
      ),
    );
    assert.deepEqual(
      afterCancel.queueEntries.find((q) => q.queueId === queueB.queueId),
      queueB,
    );
    assert.deepEqual(
      findTask(afterCancel, queueB.queueId),
      findTask(beforeCancel, queueB.queueId),
    );
    const historyAccess = {
      root: f.ports.repository,
      historyRetentionDays: 30,
      revalidate: () => true,
    };
    const evidenceB = afterCancel.leaseEvidence.filter(
      ({ content }) => content.queueId === queueB.queueId,
    );
    assert.ok(
      evidenceB.some(({ content }) => content.disposition === "acquired"),
    );
    assert.ok(
      beforeCancel.leaseEvidence.some(
        ({ content }) =>
          content.queueId === cancelQueue.queueId &&
          content.disposition === "acquired",
      ),
    );
    // 正式の取消結果は、同じ経路で履歴出版と退役まで済ませて返る。
    assert.equal(cancelledQueue.historySettled, true);
    assert.deepEqual(
      afterCancel.leaseEvidence,
      beforeCancel.leaseEvidence.filter(
        ({ content }) => content.queueId !== cancelQueue.queueId,
      ),
    );
    const historyPath = path.join(
      f.root,
      ".crdd",
      "execution-model",
      "history.jsonl",
    );
    const historyBytes = fs.readFileSync(historyPath, "utf8");
    const history = historyBytes
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line));
    assert.deepEqual(
      history
        .filter(({ summary }) => summary?.record?.id === cancelQueue.queueId)
        .map(({ summary }) => summary.record.outcome),
      ["cancelled"],
    );
    assert.ok(
      !history.some(({ summary }) => summary?.record?.id === queueB.queueId),
    );
    const repeatRetirement = retireStateRecords(
      historyAccess,
      f.binding,
      Date.now(),
    );
    assert.equal(repeatRetirement.status, "completed", repeatRetirement.reason);
    assert.equal(repeatRetirement.value, 0);
    const taskMarkers = fs
      .readdirSync(control)
      .filter((name) => name.startsWith(`${cancelWorkspace}.`));
    const replayed = await execute(cancelRequest);
    assert.equal(replayed.kind, "result", JSON.stringify(replayed));
    assert.equal(replayed.value.status, "cancelled");
    assert.ok("queueId" in replayed.value);
    assert.equal(replayed.value.queueId, cancelQueue.queueId);
    assert.deepEqual(
      fs
        .readdirSync(control)
        .filter((name) => name.startsWith(`${cancelWorkspace}.`)),
      taskMarkers,
    );
    assert.equal(fs.readFileSync(historyPath, "utf8"), historyBytes);
    assert.deepEqual(f.snapshot(), afterCancel);
    assert.equal(
      fs.readFileSync(
        path.join(
          f.root,
          ".crdd",
          "workspaces",
          cancelWorkspace,
          "worktree",
          "source.txt",
        ),
        "utf8",
      ),
      "base\n",
    );
    fs.writeFileSync(path.join(control, `${ids[1]}.continue`), "", {
      flag: "wx",
    });
    const completion = await jobs[1];
    assertAdoptionRequired(completion, queueB.queueId);
    const fromFirstResult = JSON.parse(
      fs.readFileSync(
        path.join(control, `${ids[1]}.${b.pid}.next-task.json`),
        "utf8",
      ),
    ) as { acquisitions: number; elapsedMs: number };
    assert.ok([2, 3].includes(fromFirstResult.acquisitions));
    t.diagnostic(
      `前Task結果から後続Task引渡し: ${JSON.stringify(fromFirstResult)}`,
    );
    const final = f.snapshot();
    assert.deepEqual(
      final.projects
        .find((p) => p.queueId === queueB.queueId)
        ?.tasks.map(({ state }) => state),
      ["completed", "completed"],
    );
    assert.equal(
      final.projects.find((p) => p.queueId === queueA.queueId)?.tasks[0]?.state,
      "completed",
    );
    assert.equal(
      final.queueEntries.find((q) => q.queueId === queueB.queueId)
        ?.ownerGeneration,
      null,
    );
    assert.ok(
      !final.leaseIntents.some((lease) => lease.queueId === queueA.queueId),
    );
    assert.equal(final.leaseIntents.length, 0);
    assert.equal(
      fs.readFileSync(path.join(f.root, "source.txt"), "utf8"),
      "base\n",
    );
    for (const [index, id] of ids.entries()) {
      const markers = fs
        .readdirSync(control)
        .filter((name) => name.startsWith(`${id}.`) && name.endsWith(".ready"));
      assert.equal(markers.length, index === 0 ? 2 : 1);
      const tree = path.join(f.root, ".crdd", "workspaces", id, "worktree");
      assert.ok(
        markers.every(
          (name) => fs.readFileSync(path.join(control, name), "utf8") === tree,
        ),
      );
      assert.equal(
        fs.readFileSync(path.join(tree, "source.txt"), "utf8"),
        `${id}\n`,
      );
    }
    // 親だけが異常終了する場合も、IPC切断で当該子が未発行のAttemptを閉じる。
    fs.writeFileSync(
      path.join(control, `${shutdownWorkspace}.before-start`),
      "",
      { flag: "wx" },
    );
    const shutdownRequest = {
      ...originalA,
      requestId: "parent-exits-before-provider",
      workspaceId: shutdownWorkspace,
    };
    const oldServer = launchFreshServer(shutdownRequest);
    jobs.push(oldServer.result);
    // 強制終了の失敗は、このProcessの結果を待つ前に合成しない。
    const parentExit = oldServer.result.then(
      () => null,
      (error: unknown) => error,
    );
    const findMarker = (id: string) =>
      fs
        .readdirSync(control)
        .find((name) => name.startsWith(`${id}.`) && name.endsWith(".ready"));
    const until = async (condition: () => boolean) => {
      const end = performance.now() + 8_000;
      while (performance.now() < end) {
        if (condition()) return;
        await delay(25);
      }
      assert.fail("fixture_parent_exit_deadline");
    };
    await until(() => findMarker(shutdownWorkspace) !== undefined);
    const marker = findMarker(shutdownWorkspace);
    assert.ok(marker);
    const childPid = Number(marker.split(".")[1]);
    const active = f.snapshot();
    const queueC = active.queueEntries.find(
      (q) => q.workspaceId === shutdownWorkspace && q.state === "running",
    );
    assert.ok(queueC?.ownerGeneration);
    assert.equal(
      active.projects.find((p) => p.queueId === queueC.queueId)?.tasks[0]
        ?.startPhase,
      "handoff_prepared",
    );
    assert.ok(
      active.leaseIntents.some(
        (lease) =>
          lease.queueId === queueC.queueId && lease.ownerProcessId === childPid,
      ),
    );
    assert.notEqual(childPid, oldServer.process.pid);
    assert.ok(oldServer.process.kill("SIGKILL"));
    const parentFailure = await parentExit;
    assert.ok(parentFailure instanceof Error && "signal" in parentFailure);
    assert.equal(parentFailure.signal, "SIGKILL");
    // 当該PIDは名指しの観測だけ。残存や観測不能を停止済みに丸めない。
    await until(() => {
      try {
        process.kill(childPid, 0);
        return false;
      } catch (error) {
        if ((error as { code?: string }).code === "ESRCH") return true;
        throw error;
      }
    });
    const closedState = f.snapshot();
    const afterExit = closedState.queueEntries.find(
      (q) => q.queueId === queueC.queueId,
    );
    assert.ok(afterExit);
    assert.equal(
      fs.readFileSync(
        path.join(
          f.root,
          ".crdd",
          "workspaces",
          shutdownWorkspace,
          "worktree",
          "source.txt",
        ),
        "utf8",
      ),
      "base\n",
    );
    // OSの強制終了時は子が取消保存まで進む場合と、元世代を残したまま終了する場合を区別する。
    const cancellationPersisted =
      afterExit.state === "cancelled" && afterExit.ownerGeneration === null;
    const cancellationDecided = afterExit.state === "cancelled";
    if (cancellationPersisted) assert.equal(closedState.leaseIntents.length, 0);
    else assert.equal(afterExit.ownerGeneration, queueC.ownerGeneration);
    if (!cancellationDecided) {
      assert.notEqual(afterExit.state, "completed");
      fs.unlinkSync(path.join(control, `${shutdownWorkspace}.before-start`));
      fs.writeFileSync(
        path.join(control, `${shutdownWorkspace}.continue`),
        "",
        { flag: "wx" },
      );
    }
    const replacement = await executeFromFreshServer({
      ...shutdownRequest,
      operation: "resume",
    });
    if (cancellationDecided) {
      assert.equal(replacement.kind, "result", JSON.stringify(replacement));
      assert.equal(replacement.value.status, "cancelled");
      assert.equal(replacement.value.effectState, "no_effect");
      assert.equal(replacement.value.cleanupConfirmed, true);
      assert.ok("queueId" in replacement.value);
      assert.equal(replacement.value.queueId, queueC.queueId);
      if (cancellationPersisted) assert.deepEqual(f.snapshot(), closedState);
      else {
        const recovered = f.snapshot();
        assert.equal(recovered.leaseIntents.length, 0);
        assert.equal(
          recovered.queueEntries.find((q) => q.queueId === queueC.queueId)
            ?.ownerGeneration,
          null,
        );
      }
    } else {
      assertAdoptionRequired(replacement, queueC.queueId);
      const recovered = f.snapshot();
      assert.equal(recovered.leaseIntents.length, 0);
      for (const priorQueue of [queueA, queueB])
        assert.deepEqual(
          recovered.queueEntries.find((q) => q.queueId === priorQueue.queueId),
          closedState.queueEntries.find(
            (q) => q.queueId === priorQueue.queueId,
          ),
        );
    }
    // 固定時の基準は同じでも、別Graphの採用で取込先が進んだ場合はBだけ再判定する。
    fs.writeFileSync(
      path.join(treeB, "second.txt"),
      "second workspace change\n",
      { flag: "wx" },
    );
    const commit = (tree: string, file: string) => {
      git(tree, ["add", "--", file]);
      git(tree, ["commit", "-m", "Workspace change"]);
      return git(tree, ["rev-parse", "HEAD"]);
    };
    const sourceA = commit(treeA, "source.txt");
    const sourceB = commit(treeB, "second.txt");
    const adopt = (
      queueId: string,
      workspaceId: string,
      sourceCommit: string,
    ) =>
      f.operate({
        operation: "merge",
        queueId,
        workspaceId,
        sourceCommit,
        authorize: () => true,
      });
    const beforeAdopt = f.snapshot();
    const first = adopt(queueA.queueId, ids[0], sourceA);
    assert.equal(first.status, "completed", JSON.stringify(first));
    const headA = git(f.root, ["rev-parse", "HEAD"]);
    assert.equal(first.mergeResult?.commitId, headA);
    const readyForAcceptance = (queueId: string | undefined, head: string) =>
      workspacePlanReadyForAcceptance(
        f.root,
        f.binding,
        f.common.projectId,
        startState.milestoneId,
        f.base,
        head,
        queueId,
      );
    assert.equal(readyForAcceptance(queueA.queueId, headA), true);
    assert.equal(readyForAcceptance(queueB.queueId, headA), false);
    assert.equal(readyForAcceptance(undefined, headA), false);
    const afterA = f.snapshot();
    assert.deepEqual(
      afterA.workspaces.find((entry) => entry.workspaceId === ids[1]),
      beforeAdopt.workspaces.find((entry) => entry.workspaceId === ids[1]),
    );
    assert.deepEqual(
      afterA.projects.find((entry) => entry.queueId === queueB.queueId),
      beforeAdopt.projects.find((entry) => entry.queueId === queueB.queueId),
    );
    const second = adopt(queueB.queueId, ids[1], sourceB);
    assert.equal(second.status, "completed", JSON.stringify(second));
    const headB = git(f.root, ["rev-parse", "HEAD"]);
    assert.equal(readyForAcceptance(queueA.queueId, headB), false);
    assert.equal(readyForAcceptance(queueB.queueId, headB), true);
    assert.equal(
      git(f.root, ["rev-list", "--parents", "-n", "1", "HEAD"]),
      `${headB} ${headA} ${sourceB}`,
    );
    const afterB = f.snapshot();
    assert.deepEqual(
      afterB.workspaces.find((entry) => entry.workspaceId === ids[0]),
      afterA.workspaces.find((entry) => entry.workspaceId === ids[0]),
    );
    assert.deepEqual(afterB.leaseEvidence, afterA.leaseEvidence);
    for (const [queue, operationId] of [
      [queueA, first.workspace?.merge?.operationId],
      [queueB, second.workspace?.merge?.operationId],
    ] as const)
      assert.equal(
        afterB.results.find(
          (entry) => entry.identity === `workspace-merge-${operationId}`,
        )?.queueId,
        queue.queueId,
      );
    for (const result of afterA.results)
      assert.ok(
        afterB.results.some(
          (entry) =>
            entry.identity === result.identity &&
            JSON.stringify(entry) === JSON.stringify(result),
        ),
      );
  } finally {
    for (const child of children)
      if (child.exitCode === null && child.signalCode === null)
        child.kill("SIGKILL");
    await Promise.all(closed);
    await Promise.allSettled(jobs);
    bridge.restore();
    intercept.restore();
  }
});

/** 選択Branchの固定、未コミット除外の確認と作成Effectの境界を実Gitで検証する。 @trace CPR-IT-001 */
test("Workspace作成は選択ブランチのHEADを照合し未コミット変更を持ち込まない", (t) => {
  const f = fixture(t);
  const alias = "views/selected";
  const branch = `refs/heads/${alias}`;
  const selected = git(f.root, [
    "commit-tree",
    "HEAD^{tree}",
    "-p",
    f.base,
    "-m",
    "selected",
  ]);
  git(f.root, ["update-ref", branch, selected]);
  const original = path.join(f.root, "source.txt");
  fs.writeFileSync(original, "staged\n");
  git(f.root, ["add", "source.txt"]);
  fs.writeFileSync(original, "unstaged\n");
  fs.writeFileSync(path.join(f.root, "new.txt"), "untracked\n");
  const index = path.join(f.root, ".git", "index");
  const bytes = fs.readFileSync(index);
  const create = {
    operation: "create" as const,
    baseBranch: alias,
    baseCommit: selected,
  };
  const confirmed = { ...create, acceptUncommittedChangesExcluded: true };
  const commands: string[][] = [];
  const spawn = childProcess.spawnSync;
  let warnStatus = false;
  const probe = t.mock.method(childProcess, "spawnSync", ((
    ...args: Parameters<typeof spawn>
  ) => {
    if (args[0] === "git" && Array.isArray(args[1]))
      commands.push([...args[1]]);
    const result = Reflect.apply(spawn, childProcess, args);
    if (
      warnStatus &&
      Array.isArray(args[1]) &&
      args[1].includes("--untracked-files=normal")
    )
      return {
        ...result,
        stdout: Buffer.alloc(0),
        stderr: Buffer.from("warning: unavailable fixture directory\n"),
      };
    return result;
  }) as typeof spawn);
  const open = fs.openSync;
  const snapshotLock = path.join(
    f.root,
    ".crdd",
    "lock",
    "execution-model.state.lock",
  );
  let snapshotLockAcquisitions = 0;
  const operationLeaseAcquisitions: string[] = [];
  const countSnapshotLock = t.mock.method(
    fs,
    "openSync",
    (...args: Parameters<typeof open>) => {
      if (args[1] === "wx+" && typeof args[0] === "string") {
        if (args[0] === snapshotLock) snapshotLockAcquisitions++;
        if (
          path.dirname(args[0]) === path.dirname(snapshotLock) &&
          path.basename(args[0]).startsWith("coordinator.lease.")
        )
          operationLeaseAcquisitions.push(path.basename(args[0]));
      }
      return open(...args);
    },
  );
  syncBuiltinESMExports();
  try {
    const stateFile = path.join(
      f.root,
      ".crdd",
      "execution-model",
      "state.json",
    );
    const state = fs.readFileSync(stateFile);
    try {
      fs.writeFileSync(stateFile, "{");
      const previous = readWorkspaceState(
        { directory: f.root },
        f.common.repositoryBindingId,
      );
      assert.equal(previous.status, "blocked");
      const beforeInvalid = snapshotLockAcquisitions;
      const invalid = f.operate(confirmed);
      assert.equal(snapshotLockAcquisitions - beforeInvalid, 1);
      assert.deepEqual(operationLeaseAcquisitions, []);
      assert.equal(invalid.status, "blocked");
      assert.equal(invalid.reason, previous.reason);
      assert.equal(
        invalid.manualRecoveryRequired,
        previous.manualRecoveryRequired,
      );
      assert.equal(invalid.recoveryId, null);
      assert.equal(invalid.gitResult, null);
      assert.equal(commands.length, 0);
      assert.equal(fs.existsSync(f.tree), false);
      assert.equal(fs.readFileSync(stateFile, "utf8"), "{");
    } finally {
      fs.writeFileSync(stateFile, state);
    }

    const wrongGeneration = f.operate({ ...confirmed, expectedGeneration: 1 });
    assert.equal(
      wrongGeneration.reason,
      "coordinator_workspace_generation_conflict",
    );
    assert.equal(wrongGeneration.leaseReleased, true);
    assert.equal(wrongGeneration.gitResult, null);
    assert.equal(commands.length, 0);
    assert.equal(fs.existsSync(f.tree), false);

    const warning = f.operate(create);
    const warningCount = commands.length;
    assert.equal(warningCount, 3);
    assert.equal(warning.reason, "workspace_creation_confirmation_required");
    assert.equal(warning.workspace, null);
    assert.equal(warning.gitResult, null);
    assert.equal(fs.existsSync(f.tree), false);
    assert.equal(
      commands.some(
        (args) => args.includes("add") || args.includes("update-ref"),
      ),
      false,
    );
    git(f.root, ["update-ref", branch, f.base]);
    commands.length = 0;
    const stale = f.operate(confirmed);
    const staleCount = commands.length;
    assert.equal(staleCount, 3);
    assert.equal(stale.reason, "workspace_creation_branch_head_changed");
    assert.equal(stale.gitResult, null);
    assert.equal(fs.existsSync(f.tree), false);
    git(f.root, ["update-ref", branch, selected]);
    git(f.root, ["update-ref", "refs/heads/actual", selected]);
    git(f.root, ["symbolic-ref", branch, "refs/heads/actual"]);
    const symbolic = f.operate(confirmed);
    assert.equal(symbolic.reason, "workspace_creation_branch_head_changed");
    assert.equal(symbolic.gitResult, null);
    assert.equal(fs.existsSync(f.tree), false);
    git(f.root, ["update-ref", "--no-deref", branch, selected]);
    warnStatus = true;
    const unavailable = f.operate(confirmed);
    warnStatus = false;
    assert.equal(unavailable.reason, "working_tree_status_unavailable");
    assert.equal(unavailable.gitResult, null);
    assert.equal(fs.existsSync(f.tree), false);
    git(f.root, ["config", "filter.fixture.smudge", "unused-fixture-filter"]);
    commands.length = 0;
    const filtered = f.operate(confirmed);
    assert.equal(filtered.reason, "working_tree_status_unavailable");
    assert.equal(filtered.gitResult, null);
    assert.equal(commands.length, 1);
    assert.equal(fs.existsSync(f.tree), false);
    git(f.root, ["config", "--unset", "filter.fixture.smudge"]);
    commands.length = 0;
    const beforeCreateLocks = snapshotLockAcquisitions;
    const beforeCreateLeases = operationLeaseAcquisitions.length;
    const created = f.operate(confirmed);
    assert.equal(snapshotLockAcquisitions - beforeCreateLocks, 3);
    const createdLeases = operationLeaseAcquisitions.slice(beforeCreateLeases);
    assert.equal(createdLeases.length, 2);
    assert.match(
      createdLeases[0] ?? "",
      /^coordinator\.lease\.workspace-operation-/u,
    );
    assert.match(
      createdLeases[1] ?? "",
      /^coordinator\.lease\.worktree-registration-/u,
    );
    assert.equal(commands.length, 9);
    assert.equal(
      commands.filter((args) => args.includes("--get-regexp")).length,
      1,
    );
    assert.ok(
      commands.findIndex((args) => args.includes("check-ignore")) <
        commands.findIndex((args) => args.includes("show-ref")),
    );
    assert.equal(
      commands.filter(
        (args) =>
          args.includes("for-each-ref") &&
          args.some((arg) => arg.includes("%(objecttype)")),
      ).length,
      1,
    );
    assert.equal(
      commands.some(
        (args) =>
          args.includes("rev-parse") && args.includes(`${selected}^{commit}`),
      ),
      false,
    );
    assert.equal(
      commands.filter(
        (args) => args.includes("ls-tree") && args.includes(selected),
      ).length,
      0,
    );
    assert.equal(
      commands.filter((args) => args.includes("check-ignore")).length,
      1,
    );
    assert.equal(
      commands.filter(
        (args) => args.includes("show-ref") && args.includes("--exists"),
      ).length,
      1,
    );
    assert.equal(
      commands.filter(
        (args) => args.includes("worktree") && args.includes("list"),
      ).length,
      2,
    );
    assert.equal(
      commands.filter((args) => args.includes("for-each-ref")).length,
      1,
    );
    t.diagnostic(
      `Git起動回数: 作成確認=${warningCount}、HEAD不一致=${staleCount}、了承後作成=${commands.length}`,
    );
    assert.equal(
      commands.filter(
        (args) =>
          args.includes("status") && args.includes("--untracked-files=normal"),
      ).length,
      1,
    );
    assert.equal(created.status, "completed", JSON.stringify(created));
    assert.equal(created.workspace?.head, selected);
    assert.equal(created.workspace?.phase, "ready");
    assert.equal(created.gitResult?.observation?.dirty, null);
  } finally {
    countSnapshotLock.mock.restore();
    probe.mock.restore();
    syncBuiltinESMExports();
  }
  assert.deepEqual(fs.readFileSync(index), bytes);
  assert.equal(fs.readFileSync(original, "utf8"), "unstaged\n");
  assert.equal(git(f.root, ["show", ":source.txt"]), "staged");
  assert.equal(git(f.root, ["rev-parse", "HEAD"]), f.base);
  assert.equal(git(f.root, ["-C", f.tree, "rev-parse", "HEAD"]), selected);
  assert.equal(
    fs.readFileSync(path.join(f.tree, "source.txt"), "utf8").trim(),
    "base",
  );
  assert.equal(fs.existsSync(path.join(f.tree, "new.txt")), false);
});

/** 保留と廃棄が短期排他と操作Lockを用途別に取得することを実測する。 @trace PRL-IT-013 */
test("Workspaceの保留は短期Lock一回で廃棄はWorkspaceとGit登録の物理Lockを使う", (t) => {
  const f = fixture(t);
  assert.equal(
    f.operate({ operation: "create", baseCommit: f.base }).status,
    "completed",
  );
  const previousEvidence = f.snapshot().leaseEvidence;
  const open = fs.openSync;
  const lockDirectory = path.join(f.root, ".crdd", "lock");
  const counts = { state: 0, operation: 0, registration: 0 };
  const probe = t.mock.method(
    fs,
    "openSync",
    (...args: Parameters<typeof open>) => {
      if (
        args[1] === "wx+" &&
        typeof args[0] === "string" &&
        path.dirname(args[0]) === lockDirectory
      ) {
        const name = path.basename(args[0]);
        if (name === "execution-model.state.lock") counts.state++;
        if (name.startsWith("coordinator.lease.workspace-operation-"))
          counts.operation++;
        if (name.startsWith("coordinator.lease.worktree-registration-"))
          counts.registration++;
      }
      return open(...args);
    },
  );
  syncBuiltinESMExports();
  try {
    for (const until of ["2099-01-01T00:00:00Z", null]) {
      const start = counts.state;
      const held = f.operate({ operation: "hold", until });
      assert.equal(held.status, "completed", held.reason);
      assert.equal(held.workspace?.holdUntil, until);
      assert.equal(held.leaseReleased, null);
      assert.equal(held.gitResult, null);
      assert.equal(counts.state - start, 1);
      assert.equal(counts.operation, 0);
      assert.equal(counts.registration, 0);
    }
    const start = counts.state;
    const discarded = f.operate({
      operation: "discard",
      expectedHead: f.base,
      discardChanges: true,
    });
    assert.equal(discarded.status, "completed", discarded.reason);
    assert.equal(counts.state - start, 4);
    assert.equal(counts.operation, 1);
    assert.equal(counts.registration, 1);
  } finally {
    probe.mock.restore();
    syncBuiltinESMExports();
  }
  const after = f.snapshot();
  assert.equal(after.workspaces.length, 0);
  assert.equal(after.leaseIntents.length, 0);
  assert.deepEqual(after.leaseEvidence, previousEvidence);
  assert.equal(fs.existsSync(f.tree), false);
});

/** 選択による所属の保存と同じQueueの再観測を分ける。 @trace PRL-IT-013 */
test("Workspaceの再観測はQueueを割り当てず選択だけが割り当てる", (t) => {
  const f = fixture(t);
  assert.equal(
    f.operate({ operation: "create", baseCommit: f.base }).status,
    "completed",
  );
  const queueId = "queue-b";
  assert.equal(
    createQueue({ directory: f.root }, f.binding, {
      kind: "scheduled",
      input: [
        {
          queueId,
          projectId: f.common.projectId,
          milestoneId: "milestone-a",
          requestHash: "c".repeat(64),
          originLane: "interactive",
          repositoryRevision: f.base,
          scopeHash: "b".repeat(64),
        },
      ],
    }).status,
    "completed",
  );
  const before = f.snapshot();
  assert.equal(
    f.operate({ operation: "observe", queueId }).reason,
    "coordinator_workspace_target_mismatch",
  );
  assert.deepEqual(f.snapshot(), before);

  const selectWorkspace = () =>
    executeWorkspace(
      f.root,
      f.common.projectId,
      {
        operation: "select",
        projectId: f.common.projectId,
        queueId,
        workspaceId: f.common.workspaceId,
        expectedGeneration: before.workspaces[0]?.generation,
      },
      () => true,
    );
  git(f.root, ["worktree", "lock", f.tree]);
  try {
    const rejected = selectWorkspace();
    assert.equal((rejected.data as { status: string }).status, "blocked");
    assert.deepEqual(f.snapshot(), before);
  } finally {
    git(f.root, ["worktree", "unlock", f.tree]);
  }

  const open = fs.openSync;
  const lockDirectory = path.join(f.root, ".crdd", "lock");
  let stateLocks = 0;
  let operationLocks = 0;
  const count = t.mock.method(
    fs,
    "openSync",
    (...args: Parameters<typeof open>) => {
      if (
        args[1] === "wx+" &&
        typeof args[0] === "string" &&
        path.dirname(args[0]) === lockDirectory
      ) {
        const name = path.basename(args[0]);
        if (name === "execution-model.state.lock") stateLocks++;
        if (name.startsWith("coordinator.lease.")) operationLocks++;
      }
      return open(...args);
    },
  );
  syncBuiltinESMExports();
  try {
    const select = selectWorkspace();
    assert.equal(
      (select.data as { status: string }).status,
      "completed",
      JSON.stringify(select),
    );
    assert.equal(stateLocks, 3); // 認可済み入口の読取り1＋管理処理2
    assert.equal(operationLocks, 1);
    stateLocks = 0;
    operationLocks = 0;
    assert.equal(
      f.operate({ operation: "observe", queueId }).status,
      "completed",
    );
    assert.equal(stateLocks, 2);
    assert.equal(operationLocks, 1);
  } finally {
    count.mock.restore();
    syncBuiltinESMExports();
  }
  const after = f.snapshot();
  assert.equal(
    after.queueEntries.find((entry) => entry.queueId === queueId)?.workspaceId,
    f.common.workspaceId,
  );
  assert.deepEqual(after.leaseIntents, before.leaseIntents);
  assert.deepEqual(after.leaseEvidence, before.leaseEvidence);
});

/** 廃止時点の旧候補記録とRefを、現行マージ・廃棄で変更しない。 @trace CPR-IT-006 */
test("退役前の候補記録とRefを読み込み、マージ・破棄しても上書きしない", (t) => {
  const f = fixture(t);
  const created = f.operate({ operation: "create", baseCommit: f.base });
  assert.ok(created.workspace, created.reason);
  const statePath = path.join(f.root, ".crdd", "execution-model", "state.json");
  const before = JSON.parse(fs.readFileSync(statePath, "utf8"));
  const operationId = randomUUID();
  const legacyRef = `refs/heads/crdd/candidate/${f.common.workspaceId}/${operationId}`;
  git(f.root, ["update-ref", legacyRef, f.base]);
  before.workspaces[0].candidate = {
    request: {
      workspaceId: f.common.workspaceId,
      operationId,
      baseCommit: f.base,
      expectedWorkspaceHead: f.base,
      workspaceName: null,
      candidateName: null,
      relatedChangeIds: [],
      selection: [
        {
          path: "source.txt",
          blobId: git(f.tree, ["rev-parse", "HEAD:source.txt"]),
          mode: "100644",
        },
      ],
    },
    phase: "freezing",
    candidateCommit: null,
    target: null,
    mergeCommit: null,
    disposition: null,
    primaryFailure: null,
    cleanupFailure: null,
    lastResult: null,
  };
  fs.writeFileSync(statePath, `${canonicalJson(before)}\n`);
  const retained = fs.readFileSync(statePath);
  const target = {
    projectId: f.common.projectId,
    queueId: f.common.queueId,
    workspaceId: f.common.workspaceId,
  };
  const access = () => true;
  const read = executeWorkspace(
    f.root,
    target.projectId,
    { ...target, operation: "get" },
    access,
  ).data as { workspace: WorkspaceView };
  assert.equal(read.workspace.legacyCandidateRetained, true);
  assert.equal(Object.hasOwn(read.workspace, "candidate"), false);
  const queue = f
    .snapshot()
    .queueEntries.find((entry) => entry.queueId === target.queueId);
  assert.ok(queue);
  for (const recordKind of [
    "workspace-candidate",
    "workspace-candidate-close",
  ]) {
    const forbidden = saveIntegrationRecord(
      resolveExecutionStorageDirectory(f.root),
      f.binding,
      {
        repositoryBindingId: f.binding,
        projectId: target.projectId,
        queueId: target.queueId,
        milestoneId: queue.milestoneId,
      },
      {
        kind: "adoption",
        identity: `${recordKind}-${operationId}`,
        value: { recordKind },
      },
    );
    assert.equal(forbidden.reason, "coordinator_result_binding_invalid");
  }
  for (const result of [
    f.operate({
      operation: "merge",
      operationId: randomUUID(),
      sourceCommit: f.base,
      targetBranch: "main",
      expectedTargetHead: f.base,
      authorize: access,
    }),
    f.operate({
      operation: "discard",
      expectedHead: f.base,
      discardChanges: true,
    }),
  ]) {
    assert.equal(result.status, "blocked", result.reason);
    assert.equal(
      result.reason,
      "coordinator_workspace_legacy_candidate_retained",
    );
    assert.equal(result.mergeResult, null);
    assert.equal(result.gitResult, null);
  }
  assert.deepEqual(fs.readFileSync(statePath), retained);
  assert.equal(git(f.root, ["rev-parse", legacyRef]), f.base);
  assert.equal(fs.existsSync(f.tree), true);
  // 同じ旧Ref・保存形でも、完了済みで正本がOIDを包含する場合だけ自動退役する。
  Object.assign(before.workspaces[0].candidate, {
    phase: "fixed",
    candidateCommit: f.base,
    lastResult: {
      status: "completed",
      reason: "commit_create_completed",
      candidateRef: legacyRef,
      candidateCommit: f.base,
      mergeCommit: null,
      effectIssued: true,
      cleanupConfirmed: true,
      temporary: null,
      changedPaths: ["source.txt"],
    },
  });
  fs.writeFileSync(statePath, `${canonicalJson(before)}\n`);
  fs.writeFileSync(
    path.join(f.tree, "source.txt"),
    "after legacy retirement\n",
  );
  git(f.tree, ["add", "--", "source.txt"]);
  git(f.tree, ["commit", "-m", "ordinary revision"]);
  const sourceCommit = git(f.tree, ["rev-parse", "HEAD"]);
  const candidate = before.workspaces[0].candidate;
  const lastResult = candidate.lastResult;
  git(f.root, ["update-ref", legacyRef, sourceCommit, f.base]);
  candidate.candidateCommit = lastResult.candidateCommit = sourceCommit;
  fs.writeFileSync(statePath, `${canonicalJson(before)}\n`);
  assert.equal(
    f.operate({ operation: "merge", sourceCommit, authorize: access }).reason,
    "coordinator_workspace_legacy_candidate_retained",
  );
  assert.equal(git(f.root, ["rev-parse", legacyRef]), sourceCommit);
  assert.equal(
    f.snapshot().workspaces[0]?.candidate?.candidateCommit,
    sourceCommit,
  );
  git(f.root, ["update-ref", legacyRef, f.base, sourceCommit]);
  candidate.candidateCommit = lastResult.candidateCommit = f.base;
  fs.writeFileSync(statePath, `${canonicalJson(before)}\n`);
  const retired = f.operate({
    operation: "merge",
    sourceCommit,
    authorize: access,
  });
  assert.equal(retired.status, "completed", retired.reason);
  assert.equal(f.snapshot().workspaces[0]?.candidate, null);
  assert.equal(git(f.root, ["for-each-ref", legacyRef]), "");
  assert.equal(
    git(f.root, ["merge-base", "--is-ancestor", f.base, "HEAD"]),
    "",
  );
});

/** 通常コミットの前進だけを固定差分として観測し、保存状態は変更しない。 @trace CPR-IT-006 */
test("Workspaceの前進後はコミット差分を読み、書換えでは拒否する", (t) => {
  const f = fixture(t);
  const created = f.operate({ operation: "create", baseCommit: f.base });
  assert.ok(created.workspace, created.reason);
  const command = (input: object) =>
    executeWorkspace(
      f.root,
      f.common.projectId,
      {
        projectId: f.common.projectId,
        queueId: f.common.queueId,
        workspaceId: f.common.workspaceId,
        ...input,
      },
      () => true,
    ).data;
  fs.writeFileSync(path.join(f.tree, "source.txt"), "committed-only\n");
  git(f.tree, ["add", "--", "source.txt"]);
  git(f.tree, ["commit", "-m", "ordinary revision"]);
  const head = git(f.tree, ["rev-parse", "HEAD"]);
  fs.writeFileSync(path.join(f.tree, "source.txt"), "unstaged-only\n");
  fs.writeFileSync(path.join(f.tree, "scratch.txt"), "not committed\n");
  const list = command({ operation: "get" }) as {
    changedPaths: string[];
    observedHead: string;
    workspace: WorkspaceView;
  };
  assert.equal(list.observedHead, head);
  assert.equal(list.workspace.head, f.base);
  assert.deepEqual(list.changedPaths, ["source.txt"]);
  const preview = command({ operation: "inspect", path: "source.txt" }) as {
    committed: boolean;
    head: string;
    patch: string;
    content: string | null;
  };
  assert.equal(preview.committed, true);
  assert.equal(preview.head, head);
  assert.equal(preview.content, null);
  assert.match(preview.patch, /committed-only/u);
  assert.doesNotMatch(preview.patch, /unstaged-only/u);
  const replacement = git(f.tree, [
    "commit-tree",
    "HEAD^{tree}",
    "-m",
    "unrelated root",
  ]);
  const branch = git(f.tree, ["symbolic-ref", "HEAD"]);
  git(f.tree, ["update-ref", branch, replacement, head]);
  for (const input of [
    { operation: "get" },
    { operation: "inspect", path: "source.txt" },
  ])
    assert.throws(() => command(input), {
      message: "coordinator_workspace_target_changed",
      status: 409,
    });
  assert.equal(f.snapshot().workspaces[0]?.head, f.base);
  assert.equal(
    f.snapshot().workspaces[0]?.generation,
    created.workspace.generation,
  );
});

/** 通常マージ後の保存失敗では、事前記録なしでGit履歴を再確認する。 @trace CPR-IT-006 */
test("通常Workspaceコミットを候補Refなしで採用し記録不明から二重Mergeせず回復する", (t) => {
  const f = fixture(t);
  const created = f.operate({ operation: "create", baseCommit: f.base });
  assert.ok(created.workspace, created.reason);
  fs.writeFileSync(path.join(f.tree, "source.txt"), "ordinary revision\n");
  git(f.tree, ["add", "--", "source.txt"]);
  git(f.tree, ["commit", "-m", "ordinary revision"]);
  const sourceCommit = git(f.tree, ["rev-parse", "HEAD"]);
  const request = {
    operation: "merge" as const,
    sourceCommit,
    authorize: () => true,
  };
  const spawnGit = childProcess.spawnSync;
  const open = fs.openSync;
  const stateLock = path.join(
    f.root,
    ".crdd",
    "lock",
    "execution-model.state.lock",
  );
  let mergeCommits = 0;
  let previews = 0;
  let crossBranchReads = 0;
  let lost = false;
  const observeGit = t.mock.method(
    childProcess,
    "spawnSync",
    (...args: Parameters<typeof spawnGit>) => {
      if (Array.isArray(args[1]) && args[1].includes("merge-tree")) previews++;
      if (Array.isArray(args[1]) && args[1].includes("--reflog"))
        crossBranchReads++;
      const outcome = Reflect.apply(spawnGit, childProcess, args);
      if (
        Array.isArray(args[1]) &&
        args[1].includes("merge") &&
        args[1].includes("--commit") &&
        args[1].includes("-m") &&
        outcome.status === 0
      )
        mergeCommits++;
      return outcome;
    },
  );
  const observeState = t.mock.method(
    fs,
    "openSync",
    (...args: Parameters<typeof open>) => {
      if (
        mergeCommits > 0 &&
        !lost &&
        args[0] === stateLock &&
        args[1] === "wx+"
      ) {
        lost = true;
        throw Object.assign(new Error("synthetic contention"), {
          code: "EEXIST",
        });
      }
      return Reflect.apply(open, fs, args);
    },
  );
  syncBuiltinESMExports();
  try {
    const first = f.operate(request);
    assert.equal(lost, true);
    assert.equal(first.status, "blocked");
    assert.equal(
      first.reason,
      "coordinator_workspace_merge_record_unconfirmed",
    );
    const mergeCommit = first.mergeResult?.commitId;
    assert.ok(mergeCommit);
    const current = f.snapshot().workspaces[0];
    assert.ok(current);
    assert.equal(current.candidate, null);
    assert.equal(current.merge ?? null, null);
    assert.equal(current.generation, created.workspace.generation);
    assert.equal(
      f
        .snapshot()
        .results.some((entry) => entry.identity.startsWith("workspace-merge-")),
      false,
    );
    git(f.root, ["switch", "-c", "other-primary", f.base]);
    const wrongTarget = f.operate(request);
    assert.equal(wrongTarget.reason, "commit_merge_target_changed");
    assert.equal(wrongTarget.mergeResult?.effectIssued, false);
    assert.equal(git(f.root, ["rev-parse", "HEAD"]), f.base);
    git(f.root, ["switch", "main"]);
    const resumed = f.operate({
      ...request,
      expectedGeneration: current.generation,
    });
    assert.equal(resumed.status, "completed", resumed.reason);
    assert.equal(resumed.mergeResult?.commitId, mergeCommit);
    assert.equal(mergeCommits, 1);
    assert.equal(
      git(f.root, ["rev-list", "--parents", "-1", "HEAD"]),
      `${mergeCommit} ${f.base} ${sourceCommit}`,
    );
    assert.equal(
      git(f.root, [
        "for-each-ref",
        "--format=%(refname)",
        "refs/heads/crdd/candidate",
      ]),
      "",
    );
    const after = f.snapshot();
    const operationId = after.workspaces[0]?.merge?.operationId;
    assert.ok(operationId);
    git(f.root, ["switch", "-c", "same-merge-head"]);
    const sameHistory = f.operate(request);
    assert.equal(sameHistory.status, "completed", sameHistory.reason);
    assert.equal(sameHistory.mergeResult?.commitId, mergeCommit);
    assert.equal(sameHistory.mergeResult?.effectIssued, false);
    assert.deepEqual(f.snapshot(), after);
    git(f.root, ["switch", "main"]);
    assert.equal(after.workspaces[0]?.merge?.mergeCommit, mergeCommit);
    assert.ok(
      after.results.some(
        (entry) => entry.identity === `workspace-merge-${operationId}`,
      ),
    );
    git(f.root, ["switch", "other-primary"]);
    const repeatedOnAnotherBranch = f.operate(request);
    assert.equal(repeatedOnAnotherBranch.reason, "commit_merge_target_changed");
    assert.equal(repeatedOnAnotherBranch.mergeResult?.effectIssued, false);
    assert.equal(git(f.root, ["rev-parse", "HEAD"]), f.base);
    git(f.root, ["switch", "main"]);
    const settled = after.workspaces[0];
    assert.ok(settled);
    assert.equal(settled.head, sourceCommit);
    fs.writeFileSync(path.join(f.tree, "source.txt"), "next revision\n");
    git(f.tree, ["add", "--", "source.txt"]);
    git(f.tree, ["commit", "-m", "next revision"]);
    const second = f.operate({
      ...request,
      operationId: randomUUID(),
      sourceCommit: git(f.tree, ["rev-parse", "HEAD"]),
      expectedTargetHead: mergeCommit,
      expectedGeneration: settled.generation,
    });
    assert.equal(second.status, "completed", second.reason);
    const latest = f.snapshot().workspaces[0];
    assert.ok(latest);
    const commitsBeforeReplay = mergeCommits;
    const replay = f.operate({
      ...request,
      expectedGeneration: latest.generation,
    });
    assert.equal(replay.status, "completed", replay.reason);
    assert.equal(replay.mergeResult?.effectIssued, false);
    assert.equal(replay.mergeResult?.commitId, mergeCommit);
    assert.equal(mergeCommits, commitsBeforeReplay);
    assert.equal(previews, 0);
    assert.equal(
      git(f.root, ["rev-parse", "HEAD"]),
      second.mergeResult?.commitId,
    );
    const file = path.join(f.root, ".crdd", "execution-model", "state.json");
    const raw = JSON.parse(fs.readFileSync(file, "utf8"));
    const legacy = raw.results.find(
      (entry: { identity: string }) =>
        entry.identity === `workspace-merge-${operationId}`,
    );
    assert.ok(legacy);
    const legacyId = randomUUID();
    legacy.identity = `workspace-merge-${legacyId}`;
    legacy.value.operationId = legacyId;
    legacy.contentHash = createHash("sha256")
      .update(canonicalJson(legacy.value))
      .digest("hex");
    fs.writeFileSync(file, `${canonicalJson(raw)}\n`);
    assert.ok(
      f.snapshot().results.some((entry) => entry.identity === legacy.identity),
    );
    git(f.root, ["switch", "other-primary"]);
    const beforeLegacyCheck = crossBranchReads;
    const legacyRequest = f.operate(request);
    assert.equal(legacyRequest.reason, "commit_merge_target_changed");
    assert.equal(legacyRequest.mergeResult?.effectIssued, false);
    assert.equal(crossBranchReads, beforeLegacyCheck);
  } finally {
    observeState.mock.restore();
    observeGit.mock.restore();
    syncBuiltinESMExports();
  }
});

/** 過去の未確定値を、現在Gitに途中状態がない操作の停止条件にしない。 @trace CPR-IT-006 */
test("旧途中記録だけでは改名・廃棄とDirect実行の受付を止めない", (t) => {
  const f = fixture(t);
  const created = f.operate({ operation: "create", baseCommit: f.base });
  assert.ok(created.workspace, created.reason);
  const plan = f.snapshot().projects[0];
  assert.ok(plan);
  const directQueue = "direct-after-old-intent";
  const direct = createQueue(f.ports.repository, f.binding, {
    kind: "scheduled",
    input: [
      {
        queueId: directQueue,
        projectId: f.common.projectId,
        milestoneId: plan.milestoneId,
        repositoryRevision: f.base,
        requestHash: "c".repeat(64),
        scopeHash: "e".repeat(64),
        originLane: "scheduled",
      },
      initialExecutionInput(plan),
    ],
  });
  assert.equal(direct.status, "completed", direct.reason);
  const file = path.join(f.root, ".crdd", "execution-model", "state.json");
  const old = JSON.parse(fs.readFileSync(file, "utf8"));
  old.workspaces[0].merge = {
    operationId: randomUUID(),
    queueId: f.common.queueId,
    sourceCommit: f.base,
    targetBranch: "main",
    expectedTargetHead: f.base,
    mergeCommit: null,
  };
  fs.writeFileSync(file, `${canonicalJson(old)}\n`);
  assert.equal(f.snapshot().workspaces[0]?.merge?.mergeCommit, null);
  const lease = acquireCoordinatorSnapshotLease(
    f.root,
    f.binding,
    f.common.projectId,
    directQueue,
    "project-operation",
  );
  assert.ok(lease.value, lease.reason);
  assert.equal(lease.value.release().status, "completed");
  assert.equal(
    confirmPreparedWorkspaceTarget(f.root, f.binding, directQueue).reason,
    "coordinator_direct_target",
  );
  const renamed = f.operate({
    operation: "rename",
    name: "old intake is inert",
    expectedGeneration: created.workspace.generation,
  });
  assert.equal(renamed.status, "completed", renamed.reason);
  assert.equal(renamed.workspace?.merge, null);
  // 改名を通さず旧保存形のまま破棄する経路も別に確認する。
  const beforeDiscard = JSON.parse(fs.readFileSync(file, "utf8"));
  beforeDiscard.workspaces[0].merge = old.workspaces[0].merge;
  fs.writeFileSync(file, `${canonicalJson(beforeDiscard)}\n`);
  const discarded = f.operate({
    operation: "discard",
    expectedHead: f.base,
    discardChanges: false,
  });
  assert.equal(discarded.status, "completed", discarded.reason);
  assert.equal(fs.existsSync(f.tree), false);
});

/** Git標準の競合を残し、CRDDが事前記録・巻戻し・再実行をしない。 @trace CPR-IT-006 */
test("通常マージの内容競合はGitに残り、再要求で再実行しない", (t) => {
  const f = fixture(t);
  const created = f.operate({ operation: "create", baseCommit: f.base });
  assert.ok(created.workspace, created.reason);
  const plan = f.snapshot().projects[0];
  assert.ok(plan);
  const directQueue = "direct-merge-conflict";
  const direct = createQueue(f.ports.repository, f.binding, {
    kind: "scheduled",
    input: [
      {
        queueId: directQueue,
        projectId: f.common.projectId,
        milestoneId: plan.milestoneId,
        repositoryRevision: f.base,
        requestHash: "a".repeat(64),
        scopeHash: "e".repeat(64),
        originLane: "scheduled",
      },
      initialExecutionInput(plan),
    ],
  });
  assert.equal(direct.status, "completed", direct.reason);
  for (const [root, text] of [
    [f.tree, "workspace change"],
    [f.root, "primary change"],
  ] as const) {
    fs.writeFileSync(path.join(root, "source.txt"), `${text}\n`);
    git(root, ["add", "--", "source.txt"]);
    git(root, ["commit", "-m", text]);
  }
  const sourceCommit = git(f.tree, ["rev-parse", "HEAD"]);
  const before = f.snapshot();
  const head = git(f.root, ["rev-parse", "HEAD"]);
  const request = {
    operation: "merge" as const,
    sourceCommit,
    authorize: () => true,
  };
  const result = f.operate(request);
  assert.equal(result.reason, "commit_merge_conflict");
  assert.equal(result.mergeResult?.effectIssued, true);
  assert.equal(git(f.root, ["rev-parse", "HEAD"]), head);
  assert.equal(git(f.root, ["rev-parse", "MERGE_HEAD"]), sourceCommit);
  assert.match(
    fs.readFileSync(path.join(f.root, "source.txt"), "utf8"),
    /^<<<<<<< /mu,
  );
  assert.match(git(f.root, ["ls-files", "--unmerged"]), /source\.txt/u);
  assert.equal(
    confirmPreparedWorkspaceTarget(f.root, f.binding, directQueue).reason,
    "coordinator_workspace_not_ready",
  );
  const repeated = f.operate(request);
  assert.equal(repeated.reason, "commit_merge_in_progress");
  assert.equal(repeated.mergeResult?.effectIssued, false);
  assert.deepEqual(f.snapshot(), before);
  fs.writeFileSync(path.join(f.root, "source.txt"), "resolved manually\n");
  git(f.root, ["add", "--", "source.txt"]);
  git(f.root, ["commit", "--no-edit"]);
  const resolved = git(f.root, ["rev-parse", "HEAD"]);
  const confirmed = f.operate(request);
  assert.equal(confirmed.status, "completed", confirmed.reason);
  assert.equal(confirmed.mergeResult?.effectIssued, false);
  assert.equal(confirmed.mergeResult?.commitId, resolved);
  assert.equal(f.snapshot().workspaces[0]?.merge?.mergeCommit, resolved);
  assert.equal(
    confirmPreparedWorkspaceTarget(f.root, f.binding, directQueue).reason,
    "coordinator_direct_target",
  );
});

/** Taskと新規Workspace作成は同じ操作Lockを使い、予約と物理取得の順序にかかわらず競合を拒否する。 @trace CPR-IT-001 */
test("Workspace作成の操作LockはTaskのLeaseと双方向に競合する", (t) => {
  const f = fixture(t);
  const acquireTask = () =>
    acquireCoordinatorSnapshotLease(
      f.root,
      f.binding,
      f.common.projectId,
      f.common.queueId,
      "project-operation",
    );
  const task = acquireTask();
  assert.equal(task.status, "completed", task.reason);
  assert.ok(task.value);
  try {
    const rejected = f.operate({ operation: "create", baseCommit: f.base });
    assert.equal(rejected.reason, "coordinator_lease_unavailable");
    assert.equal(rejected.gitResult, null);
    assert.equal(fs.existsSync(f.tree), false);
  } finally {
    assert.equal(task.value.release().status, "completed");
  }
  const previousEvidence = f.snapshot().leaseEvidence;
  let observedTaskConflict = false;
  const created = f.operate({
    operation: "create",
    baseCommit: f.base,
    authorize() {
      if (!observedTaskConflict) {
        observedTaskConflict = true;
        const competing = acquireTask();
        assert.equal(competing.status, "blocked", competing.reason);
        assert.equal(
          competing.reason,
          "coordinator_lease_preexisting_resource",
        );
      }
      return true;
    },
  });
  assert.equal(created.status, "completed", created.reason);
  assert.equal(observedTaskConflict, true);
  assert.equal(f.snapshot().leaseIntents.length, 0);
  assert.deepEqual(f.snapshot().leaseEvidence, previousEvidence);
});

/** 作成意図の保存後に操作Lockを失った場合はGitの作成へ進まない。 @trace PRL-IT-013 */
test("Workspace作成はGit直前に操作Lockを失うと作成しない", (t) => {
  const f = fixture(t);
  const lockDirectory = path.join(f.root, ".crdd", "lock");
  let lost = false;
  const result = f.operate({
    operation: "create",
    baseCommit: f.base,
    authorize() {
      if (!lost && f.snapshot().workspaces[0]?.phase === "creating") {
        const lock = fs
          .readdirSync(lockDirectory)
          .find((name) =>
            name.startsWith("coordinator.lease.workspace-operation-"),
          );
        assert.ok(lock);
        fs.rmSync(path.join(lockDirectory, lock));
        lost = true;
      }
      return true;
    },
  });
  assert.equal(lost, true);
  assert.equal(result.status, "blocked");
  assert.equal(
    result.reason,
    "workspace_operation_lock_requires_manual_review",
  );
  assert.equal(result.gitResult, null);
  assert.equal(fs.existsSync(f.tree), false);
  const snapshot = f.snapshot();
  assert.equal(snapshot.workspaces[0]?.phase, "creating");
  assert.equal(snapshot.leaseIntents.length, 0);
});

/** 短期排他の解放不明では操作Lockを解放し、Gitへ進まない。 @trace CPR-IT-001 */
test("Workspace作成の受付で短期Lock解放不明なら作成しない", (t) => {
  const f = fixture(t);
  const lockDirectory = path.join(f.root, ".crdd", "lock");
  const stateLock = path.join(lockDirectory, "execution-model.state.lock");
  const remove = fs.rmSync;
  const spawn = childProcess.spawnSync;
  let releaseFailures = 0;
  let gitStarts = 0;
  const release = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      if (args[0] === stateLock) {
        releaseFailures++;
        throw new Error("fixture_state_lock_release_unconfirmed");
      }
      return remove(...args);
    },
  );
  const commands = t.mock.method(childProcess, "spawnSync", ((
    ...args: Parameters<typeof spawn>
  ) => {
    if (args[0] === "git") gitStarts++;
    return Reflect.apply(spawn, childProcess, args);
  }) as typeof spawn);
  syncBuiltinESMExports();
  const result = (() => {
    try {
      return f.operate({
        operation: "create",
        baseCommit: f.base,
        acceptUncommittedChangesExcluded: true,
      });
    } finally {
      release.mock.restore();
      commands.mock.restore();
      syncBuiltinESMExports();
    }
  })();
  assert.equal(releaseFailures, 1);
  assert.equal(result.status, "blocked");
  assert.equal(result.reason, "coordinator_snapshot_lock_release_unconfirmed");
  assert.equal(result.manualRecoveryRequired, true);
  assert.equal(result.recoveryId, null);
  assert.equal(result.gitResult, null);
  assert.equal(gitStarts, 0);
  assert.equal(fs.existsSync(f.tree), false);
  assert.deepEqual(fs.readdirSync(lockDirectory), [
    "execution-model.state.lock",
  ]);
  // 解放故障を注入した試験所有のLockだけを片付け、予約を作っていないことを観測する。
  remove(stateLock);
  const snapshot = f.snapshot();
  assert.equal(snapshot.leaseIntents.length, 0);
  assert.equal(snapshot.workspaces.length, 0);
});

/** Gitが成功して登録Lock解放だけ失敗しても結果を保存する。 @trace PRL-IT-013 */
test("Workspace作成でGit登録Lock解放が失敗しても結果を保存しreadyを維持する", (t) => {
  const f = fixture(t);
  const spawn = childProcess.spawnSync;
  const remove = fs.rmSync;
  let worktreesCreated = 0;
  let releaseFailures = 0;
  const gitProbe = t.mock.method(childProcess, "spawnSync", ((
    ...args: Parameters<typeof spawn>
  ) => {
    const outcome = Reflect.apply(spawn, childProcess, args);
    if (
      args[0] === "git" &&
      Array.isArray(args[1]) &&
      args[1].includes("worktree") &&
      args[1].includes("add") &&
      outcome.status === 0
    )
      worktreesCreated++;
    return outcome;
  }) as typeof spawn);
  const fault = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      if (
        worktreesCreated > 0 &&
        typeof args[0] === "string" &&
        path
          .basename(args[0])
          .startsWith("coordinator.lease.worktree-registration-")
      ) {
        releaseFailures++;
        throw Object.assign(new Error("fixture_workspace_lock_release"), {
          code: "EACCES",
        });
      }
      return remove(...args);
    },
  );
  syncBuiltinESMExports();
  let result: ReturnType<typeof f.operate>;
  try {
    result = f.operate({ operation: "create", baseCommit: f.base });
  } finally {
    fault.mock.restore();
    gitProbe.mock.restore();
    syncBuiltinESMExports();
  }
  assert.equal(worktreesCreated, 1);
  assert.equal(releaseFailures, 1);
  assert.equal(result.status, "blocked");
  assert.equal(
    result.reason,
    "workspace_operation_lock_requires_manual_review",
  );
  assert.equal(result.gitResult?.status, "completed");
  assert.equal(result.workspace?.phase, "ready");
  assert.equal(result.leaseReleased, false);
  assert.equal(result.manualRecoveryRequired, true);
  assert.equal(result.releaseRecoveryId, null);
  assert.equal(result.recoveryId, null);
  const snapshot = f.snapshot();
  assert.equal(snapshot.workspaces[0]?.phase, "ready");
  assert.equal(snapshot.workspaces[0]?.pending, null);
  assert.equal(snapshot.leaseIntents.length, 0);
  assert.equal(snapshot.leaseEvidence.length, 0);
  assert.equal(
    fs
      .readdirSync(path.join(f.root, ".crdd", "lock"))
      .filter((name) => name.startsWith("coordinator.lease.")).length,
    1,
  );
  assert.equal(fs.existsSync(f.tree), true);
});

/**
 * 独立Taskも同じTreeでは順番に実行し、明示Git採用と品質受入を分離する。
 * @trace CPR-IT-001
 * @trace CPR-IT-004
 * @trace CPR-IT-006
 * @precondition 自己生成Gitと実Writer。Provider／Dockerは使わない。
 * @stimulus Direct／Isolated、最大並行数3、依存なし二Task、取消と失敗。
 * @observation 稼働最大数、後続の前変更読取り、HEAD／index、品質判断。
 * @oracle 一件終端後だけ次開始、自動Commit0、Isolatedは採用前拒否・Ref終了後も別Process受入。
 * @cleanup fixtureのexact Rootだけ回収する。
 * @responsibility 同Workspaceの逐次Taskと別採用後の明示品質受入を結合する。
 * @boundary 実Git・実Writer・有限Task代役。実Provider成功や公開E2Eは主張しない。
 */
test("計画の独立二Taskは同じWorkspaceで直列実行し明示採用後だけ品質受入する", async (t) => {
  for (const isolated of [false, true]) {
    for (const stop of ["none", "cancel", "failure"]) {
      const f = fixture(t, true);
      if (isolated)
        assert.equal(
          f.operate({ operation: "create", baseCommit: f.base }).status,
          "completed",
        );
      const tree = isolated ? f.tree : f.root;
      const indexBefore = fs.readFileSync(path.join(f.root, ".git", "index"));
      const controller = new AbortController();
      let calls = 0,
        active = 0,
        maximum = 0;
      const result = await runTestCoordinatorOperation(
        {
          persistence: f.ports,
          ...(isolated
            ? {
                workspaceTarget: prepareWorkspaceExecutionTarget(
                  f.root,
                  "project-a",
                  f.common.workspaceId,
                ),
              }
            : {}),
          runSingleTaskAttempt: async (input) => {
            const call = ++calls;
            active++;
            maximum = Math.max(maximum, active);
            assert.equal(input.workspaceTarget?.executionTree, tree);
            assert.equal(await input.observeStarted?.(), undefined);
            await Promise.resolve();
            if (call === 2)
              assert.equal(
                fs.readFileSync(path.join(tree, "task-a.txt"), "utf8"),
                "first\n",
              );
            fs.writeFileSync(
              path.join(tree, call === 1 ? "task-a.txt" : "task-b.txt"),
              call === 1 ? "first\n" : "second\n",
            );
            if (stop === "cancel") controller.abort();
            active--;
            return {
              contract: "crdd-coordinator/single-task-adapter",
              attemptId: input.attemptId,
              operationId: input.operationId,
              authorityBindingId: input.authorityBindingId,
              repositoryRevision: input.repositoryRevision,
              status: stop === "failure" ? "blocked" : "completed",
              reason:
                stop === "failure" ? "synthetic_failure" : "task_completed",
              effectState: "settled",
              cleanupConfirmed: true,
              manualRecoveryRequired: false,
              processRestartRequired: false,
              candidateId: null,
              recoveryIds: [],
              workspaceResult: {
                workspaceId: input.workspaceTarget?.workspaceId ?? null,
                changedPaths: [call === 1 ? "task-a.txt" : "task-b.txt"],
                canonicalRepositoryChanged: !isolated,
                changeAttribution: "unattributed",
                workspaceDeletionIssued: false,
              },
            };
          },
        },
        {
          projectId: "project-a",
          milestoneId: "milestone-a",
          queueId: "queue-a",
          cancellationSignal: controller.signal,
          taskExecutions: ["task-a", "task-b"].map((taskId) => ({
            taskId,
            authorityBindingId: `authority-${taskId}`,
            taskRequest: {},
            repositoryRoot: f.root,
          })),
        },
      );
      assert.equal(maximum, 1);
      assert.equal(calls, stop === "none" ? 2 : 1);
      assert.equal(git(f.root, ["rev-parse", "HEAD"]), f.base);
      assert.deepEqual(
        fs.readFileSync(path.join(f.root, ".git", "index")),
        indexBefore,
      );
      if (stop !== "none") {
        assert.notEqual(result.status, "completed");
        continue;
      }
      assert.equal(result.status, "completed", JSON.stringify(result));
      /**
       * 保存済み対象へ明示品質受入を同Processか別Processで届ける。
       * @responsibility 保存済み対象へ明示品質受入を同Processか別Processで届ける。
       * @trace CPR-IT-001
       * @trace CPR-IT-004
       * @trace CPR-IT-006
       * @precondition 同じ計画Revisionと現在Workspace採用記録。
       * @stimulus 最新保存状態から受入入力を作り公開処理へ渡す。
       * @observation 未採用時拒否、採用後受入と元Revision。
       * @oracle Task完了だけでは受け入れず同じ採用証拠へ相関する。
       * @cleanup 所有子の終了後にfixtureを正式終了・回収する。
       * @boundary 実Snapshotと公開受入。Task代役を実AIとみなさない。
       */
      const decide = async (separate = false) => {
        const plan = f.snapshot().projects[0];
        assert.ok(plan);
        const input = {
          contract: "crdd-coordinator/acceptance-decision/v1",
          decisionId: "quality-objective",
          blockerId: "blocker-quality-objective",
          sourceSpecId: "SPEC-000002",
          projectId: "project-a",
          milestoneId: "milestone-a",
          repositoryRevision: f.base,
          expectedGeneration: plan.generation,
          target: "objective",
          targetId: "objective-a",
          decision: "accept",
          criterionEvidenceIds: ["evidence-synthetic"],
          principalId: "principal-a",
        };
        if (!separate)
          return acceptResult(input, f.root, {
            principalId: "principal-a",
          });
        const entry = pathToFileURL(
          path.resolve(
            import.meta.dirname,
            "../../../coordinator/src/lifecycle/decision.ts",
          ),
        ).href;
        return JSON.parse(
          (
            await promisify(childProcess.execFile)(
              process.execPath,
              [
                "-e",
                `import {acceptResult} from ${JSON.stringify(entry)}; console.log(JSON.stringify(acceptResult(${JSON.stringify(input)},${JSON.stringify(f.root)},{principalId:'principal-a'})));`,
              ],
              { encoding: "utf8", windowsHide: true, timeout: 30_000 },
            )
          ).stdout,
        );
      };
      if (isolated) {
        assert.equal((await decide()).status, "blocked");
        assert.equal(
          workspacePlanReadyForAcceptance(
            f.root,
            f.binding,
            "project-a",
            "milestone-a",
            f.base,
            f.base,
          ),
          false,
        );
        git(f.tree, ["add", "--", "task-a.txt", "task-b.txt"]);
        git(f.tree, ["commit", "-m", "Task changes"]);
        const adopted = f.operate({
          operation: "merge",
          operationId: randomUUID(),
          sourceCommit: git(f.tree, ["rev-parse", "HEAD"]),
          targetBranch: "main",
          expectedTargetHead: f.base,
          authorize: () => true,
        });
        assert.equal(adopted.status, "completed", JSON.stringify(adopted));
        assert.equal(
          workspacePlanReadyForAcceptance(
            f.root,
            f.binding,
            "project-a",
            "milestone-a",
            f.base,
            git(f.root, ["rev-parse", "HEAD"]),
          ),
          true,
        );
        assert.equal(f.snapshot().workspaces[0]?.candidate, null);
        assert.equal(
          workspacePlanReadyForAcceptance(
            f.root,
            f.binding,
            "project-a",
            "milestone-a",
            f.base,
            f.base,
          ),
          false,
        );
        assert.equal(
          workspacePlanReadyForAcceptance(
            f.root,
            f.binding,
            "other",
            "milestone-a",
            f.base,
            git(f.root, ["rev-parse", "HEAD"]),
          ),
          false,
        );
      }
      assert.equal(
        workspacePlanReadyForAcceptance(
          f.root,
          f.binding,
          "project-a",
          "milestone-a",
          f.base,
          git(f.root, ["rev-parse", "HEAD"]),
        ),
        true,
        JSON.stringify(f.snapshot().results),
      );
      const accepted = await decide(isolated);
      assert.equal(accepted.status, "completed", JSON.stringify(accepted));
      const query = queryState(
        {
          requestId: "query-after-adoption",
          projectId: "project-a",
          repositoryRevision: f.base,
        },
        f.root,
        { principalId: "principal-a" },
      );
      assert.equal(query.status, "completed", JSON.stringify(query));
      assert.equal(f.snapshot().projects[0]?.repositoryRevision, f.base);
      assert.equal(f.snapshot().projects[0]?.objectives[0]?.state, "accepted");
      assert.equal(
        f.snapshot().projects[0]?.milestone.state === "accepted",
        false,
      );
    }
  }
});

/**
 * 別Processで同じ保存・操作入口へ再入場する。
 * @responsibility 長期Sessionの記憶に依存しない現在状態の確認。
 * @trace PRL-IT-013
 * @precondition 固定fixtureの同一結合だけを渡す。
 * @stimulus 新Node Processと同じWorkspace操作。
 * @observation 構造化結果。
 * @oracle 秘密・Source本文を送信せず同対象だけへ到達。
 * @cleanup 子Process終了を待ちfixtureで回収。
 * @boundary ローカル子Processのみ。
 */
function reenter(
  f: ReturnType<typeof fixture>,
  operation: "observe" | "discard",
) {
  const module = pathToFileURL(
    path.resolve(import.meta.dirname, "../../src/service/workspace.ts"),
  ).href;
  const script = `import(${JSON.stringify(module)}).then(({manageWorkspace})=>process.stdout.write(JSON.stringify(manageWorkspace(JSON.parse(process.argv[1])))));`;
  return JSON.parse(
    execFileSync(
      process.execPath,
      [
        "-e",
        script,
        JSON.stringify({
          ...f.common,
          operation,
          expectedHead: f.base,
          discardChanges: true,
        }),
      ],
      {
        cwd: operation === "observe" && fs.existsSync(f.tree) ? f.tree : f.root,
        encoding: "utf8",
        windowsHide: true,
        timeout: 30_000,
        maxBuffer: 1024 * 1024,
      },
    ),
  ) as { status: string; reason: string };
}

/**
 * 二Taskの状態遷移を実Writerへ保存し同Treeで継続する。
 * @responsibility Task終端とWorkspace寿命の分離・実行Treeだけの変更。
 * @trace PRL-IT-013
 * @precondition 実保存されたQueueとWorkspace。
 * @stimulus 有限Task作業、開始・結果保存、不採用破棄。
 * @observation 所属state、Tree、Ref、履歴、元dirty。
 * @oracle 第一Task後もTreeあり、最終破棄後は不要資源なし。
 * @cleanup fixtureのafter。
 * @boundary AIは合成作業、Gitと保存は実物。
 */
test("同Workspaceを二Taskで継続し保存Rootを分けて不採用後に回収する", (t) => {
  const f = fixture(t);
  fs.writeFileSync(path.join(f.root, "source.txt"), "human dirty\n");
  const created = f.operate({
    operation: "create",
    baseCommit: f.base,
    acceptUncommittedChangesExcluded: true,
  });
  assert.equal(created.status, "completed", JSON.stringify(created));
  for (const taskId of ["task-a", "task-b"]) {
    const target = confirmPreparedWorkspaceTarget(
      f.root,
      f.binding,
      "queue-a",
      prepareWorkspaceExecutionTarget(
        f.root,
        "project-a",
        f.common.workspaceId,
      ),
    );
    assert.equal(target.status, "completed");
    if (target.status !== "completed") return;
    assert.equal(target.value.ownerRepositoryRoot, f.root);
    assert.equal(target.value.executionTree, f.tree);
    const initialState = f.snapshot().projects[0];
    assert.ok(initialState);
    let state = initialState;
    for (const command of [
      {
        kind: "task_start" as const,
        projectId: state.projectId,
        taskId,
        attemptId: `attempt-${taskId}`,
        authorityBindingId: `authority-${taskId}`,
      },
      {
        kind: "task_handoff" as const,
        projectId: state.projectId,
        taskId,
        attemptId: `attempt-${taskId}`,
        operationId: `operation-${taskId}`,
      },
      {
        kind: "task_started" as const,
        projectId: state.projectId,
        taskId,
        attemptId: `attempt-${taskId}`,
        operationId: `operation-${taskId}`,
      },
    ]) {
      const next = saveProjectExecutionState(
        resolveExecutionStorageDirectory(f.root),
        f.binding,
        command,
        state.generation,
        f.ports.intake,
      );
      assert.equal(next.status, "completed", next.reason);
      if (next.status !== "completed")
        throw new Error("fixture_task_update_failed");
      state = next.value;
    }
    assert.equal(
      f.operate({
        operation: "discard",
        expectedHead: f.base,
        discardChanges: true,
      }).status,
      "blocked",
    );
    fs.writeFileSync(
      path.join(target.value.executionTree, "source.txt"),
      `${taskId}\n`,
    );
    const terminal = saveProjectExecutionState(
      resolveExecutionStorageDirectory(f.root),
      f.binding,
      {
        kind: "task_settle",
        projectId: state.projectId,
        taskId,
        attemptId: `attempt-${taskId}`,
        operationId: `operation-${taskId}`,
        authorityBindingId: `authority-${taskId}`,
        outcome: "completed",
        cleanupConfirmed: true,
        recoveryUnresolved: false,
        recoveryObligations: [],
        resultUnresolved: false,
      },
      state.generation,
      f.ports.intake,
    );
    assert.equal(terminal.status, "completed", terminal.reason);
    assert.equal(fs.existsSync(f.tree), true);
    assert.equal(f.snapshot().workspaces.length, 1);
  }
  fs.writeFileSync(path.join(f.tree, ".env"), "SYNTHETIC=not-a-credential\n");
  const held = f.operate({ operation: "hold", until: "2026-10-01T00:00:00Z" });
  assert.equal(held.status, "completed", JSON.stringify(held));
  assert.equal(
    f.operate({
      operation: "discard",
      expectedHead: f.base,
      discardChanges: true,
    }).reason,
    "coordinator_workspace_held",
  );
  assert.equal(
    f.operate({ operation: "hold", until: null }).status,
    "completed",
  );
  const discarded = f.operate({
    operation: "discard",
    expectedHead: f.base,
    discardChanges: true,
  });
  assert.equal(discarded.status, "completed", JSON.stringify(discarded));
  assert.equal(fs.existsSync(f.tree), false);
  assert.equal(f.snapshot().workspaces.length, 0);
  assert.equal(f.snapshot().historyPending.length, 1);
  assert.equal(
    fs.readFileSync(path.join(f.root, "source.txt"), "utf8"),
    "human dirty\n",
  );
  assert.equal(git(f.root, ["branch", "--show-current"]), "main");
});

/**
 * 専用Branchの通常Commit後や未Commit変更があるときも、同じWorkspaceで実行できる。
 * @responsibility 実行対象を過去のHEADや作業途中の変更へ拘束しない。
 * @trace PRL-IT-013
 * @precondition WorktreeとQueueを実Storeに作成する。
 * @stimulus 準備済み対象の専用Branchで通常Commitを作り、Stage済みと未Stageの変更を加える。
 * @observation 実行先、現在Commit、保存済みWorkspace。
 * @oracle 準備済み対象は不変で、Gitと保存記録を書き換えず同じ対象を選択する。
 * @cleanup fixtureが所有するGit・保存領域だけを回収する。
 * @boundary CRDD Serverの準備、Coordinatorの確認、実GitとEM。
 */
test("専用WorkspaceのHEADが進み未コミット変更があっても実行先にできる", (t) => {
  const f = fixture(t);
  const created = f.operate({ operation: "create", baseCommit: f.base });
  assert.equal(created.status, "completed", JSON.stringify(created));
  const prepared = prepareWorkspaceExecutionTarget(
    f.root,
    "project-a",
    f.common.workspaceId,
  );
  assert.ok(prepared);
  assert.equal(Object.hasOwn(prepared, "head"), false);
  const admission = readObjectiveAdmission(
    { directory: f.root },
    f.binding,
    f.common.projectId,
    f.common.queueId,
    f.common.workspaceId,
  );
  assert.equal(admission.status, "completed", admission.reason);
  const workspace = admission.value?.workspace;
  assert.ok(workspace);
  const collision = readObjectiveAdmission(
    { directory: f.root },
    f.binding,
    "other-project",
    f.common.queueId,
    f.common.workspaceId,
  );
  assert.equal(collision.status, "completed", collision.reason);
  assert.equal(
    collision.value?.replay.queueEntries[0]?.queueId,
    f.common.queueId,
  );
  assert.deepEqual(collision.value?.replay.projects, []);
  assert.equal(collision.value?.acquisition.status, "blocked");
  assert.equal(collision.value?.workspace, null);
  const projectTarget = (record: typeof workspace | null) =>
    observeWorkspaceExecutionTarget(
      f.root,
      f.common.projectId,
      f.common.workspaceId,
      { workspace: record },
    ).value;
  assert.deepEqual(projectTarget(workspace), prepared);
  assert.equal(projectTarget(null), null);
  assert.equal(
    projectTarget({ ...workspace, projectId: "other-project" }),
    null,
  );
  assert.equal(projectTarget({ ...workspace, branch: "wrong-branch" }), null);
  assert.equal(
    projectTarget({ ...workspace, holdUntil: new Date(0).toISOString() }),
    null,
  );
  fs.writeFileSync(path.join(f.tree, "source.txt"), "task commit\n");
  git(f.tree, ["add", "--", "source.txt"]);
  git(f.tree, ["commit", "-m", "fixture task"]);
  const commit = git(f.tree, ["rev-parse", "HEAD"]);
  assert.notEqual(commit, f.base);
  fs.writeFileSync(path.join(f.tree, "source.txt"), "staged work\n");
  git(f.tree, ["add", "--", "source.txt"]);
  fs.writeFileSync(path.join(f.tree, "source.txt"), "unstaged work\n");
  const before = git(f.tree, ["status", "--porcelain=v1"]);
  assert.match(before, /^MM /u);
  const commands: string[][] = [];
  const spawn = childProcess.spawnSync;
  const spy = t.mock.method(childProcess, "spawnSync", ((
    ...args: Parameters<typeof spawn>
  ) => {
    if (args[0] === "git" && Array.isArray(args[1]))
      commands.push([...args[1]]);
    return Reflect.apply(spawn, childProcess, args);
  }) as typeof spawn);
  syncBuiltinESMExports();
  let target: ReturnType<typeof confirmPreparedWorkspaceTarget>;
  try {
    const fresh = prepareWorkspaceExecutionTarget(
      f.root,
      "project-a",
      f.common.workspaceId,
    );
    assert.deepEqual(fresh, prepared);
    const serverCommands = commands.length;
    assert.equal(serverCommands, 0, "Serverは保存記録の照合だけを行う");
    target = confirmPreparedWorkspaceTarget(
      f.root,
      f.binding,
      "queue-a",
      prepared,
    );
    const observations = commands.filter(
      (args) => args.includes("worktree") && args.includes("list"),
    );
    assert.equal(observations.length, 1);
    assert.equal(commands.length - serverCommands, 1);
    t.diagnostic(
      `Git起動回数: Server準備=${serverCommands}、Coordinator確認=${commands.length - serverCommands}、worktree list合計=${observations.length}`,
    );
  } finally {
    spy.mock.restore();
    syncBuiltinESMExports();
  }
  assert.equal(target.status, "completed", JSON.stringify(target));
  assert.equal(target.value?.executionTree, f.tree);
  assert.equal(target.value?.head, commit);
  assert.equal(f.snapshot().workspaces[0]?.head, f.base);
  assert.equal(git(f.tree, ["status", "--porcelain=v1"]), before);
  assert.equal(git(f.root, ["rev-parse", "HEAD"]), f.base);
  git(f.root, ["worktree", "lock", f.tree]);
  try {
    assert.deepEqual(
      prepareWorkspaceExecutionTarget(
        f.root,
        "project-a",
        f.common.workspaceId,
      ),
      prepared,
    );
    const locked = confirmPreparedWorkspaceTarget(
      f.root,
      f.binding,
      "queue-a",
      prepared,
    );
    assert.equal(locked.status, "blocked");
    assert.equal(locked.reason, "coordinator_workspace_not_ready");
  } finally {
    git(f.root, ["worktree", "unlock", f.tree]);
  }
  const other = ".crdd/other-worktree";
  git(f.root, ["worktree", "add", "-b", "other-worktree", other, commit]);
  const mismatched = confirmPreparedWorkspaceTarget(
    f.root,
    f.binding,
    "queue-a",
    {
      ...prepared,
      executionTree: path.join(f.root, other),
      worktree: { relativePath: other, branch: "other-worktree" },
    },
  );
  assert.equal(mismatched.status, "blocked");
  assert.equal(mismatched.reason, "coordinator_workspace_target_changed");
});

/**
 * 部分削除と既存Lease競合を実Storeから再入場する。
 * @responsibility Git成功・保存とLeaseの状態を別々に確認する。
 * @trace PRL-IT-011
 * @trace PRL-IT-013
 * @precondition 新品Workspaceと実操作Lease。
 * @stimulus Ref削除だけ失敗、Lease保持中の重複操作。
 * @observation 同UUIDの現在意図と再読取り。
 * @oracle 別対象処置0、再入場後Ref／Treeなし。
 * @cleanup Process差替え復元とfixture回収。
 * @boundary 実Git／Writer／Lease＋Ref失敗通知代役。
 */
test("Branchだけ残る失敗を同対象で回収し既存Leaseで二重操作を拒否する", (t) => {
  const f = fixture(t);
  assert.equal(
    f.operate({ operation: "create", baseCommit: f.base }).status,
    "completed",
  );
  const lease = acquireCoordinatorSnapshotLease(
    f.root,
    f.binding,
    "project-a",
    "queue-a",
    "project-operation",
  );
  assert.equal(lease.status, "completed");
  if (lease.status !== "completed") return;
  assert.equal(f.operate({ operation: "observe" }).status, "blocked");
  assert.equal(reenter(f, "observe").status, "blocked");
  const lockDirectory = path.join(f.root, ".crdd", "lock");
  const physicalLease = fs
    .readdirSync(lockDirectory)
    .find((name) => name.startsWith("coordinator.lease."));
  assert.ok(physicalLease);
  const duringLease = f.snapshot();
  assert.equal(
    f.operate({ operation: "rename", name: "競合中" }).reason,
    "coordinator_lease_unavailable",
  );
  assert.deepEqual(f.snapshot(), duringLease);
  assert.equal(lease.value.release().status, "completed");
  const beforeRename = f.snapshot();
  const residue = path.join(lockDirectory, physicalLease);
  fs.writeFileSync(residue, "synthetic orphan", { flag: "wx" });
  try {
    assert.equal(
      f.operate({ operation: "rename", name: "残存中" }).reason,
      "coordinator_lease_preexisting_resource",
    );
    assert.deepEqual(f.snapshot(), beforeRename);
    assert.equal(fs.readFileSync(residue, "utf8"), "synthetic orphan");
  } finally {
    fs.unlinkSync(residue);
  }
  const open = fs.openSync;
  const stateFile = path.join(f.root, ".crdd", "execution-model", "state.json");
  const gitConfig = path.join(f.root, ".git", "config");
  let stateRead = false;
  let configReads = 0;
  let configReadsDuringSave = 0;
  const openSpy = t.mock.method(
    fs,
    "openSync",
    (...args: Parameters<typeof open>) => {
      if (args[0] === stateFile) stateRead = true;
      if (args[0] === gitConfig) {
        configReads++;
        if (stateRead) configReadsDuringSave++;
      }
      return Reflect.apply(open, fs, args);
    },
  );
  let renamed: ReturnType<typeof f.operate>;
  try {
    renamed = f.operate({ operation: "rename", name: "改名後" });
  } finally {
    openSpy.mock.restore();
  }
  assert.equal(stateRead, true);
  assert.equal(configReads, 1, "入口のGit配置を一回だけ観測する");
  assert.equal(
    configReadsDuringSave,
    0,
    "状態ファイルを読み始めた後はGitを再観測しない",
  );
  assert.equal(renamed.status, "completed");
  assert.equal(renamed.leaseReleased, null);
  assert.equal(renamed.gitResult, null);
  assert.deepEqual(f.snapshot(), {
    ...beforeRename,
    snapshotRevision: beforeRename.snapshotRevision + 1,
    workspaces: beforeRename.workspaces.map((workspace) => ({
      ...workspace,
      name: "改名後",
      generation: workspace.generation + 1,
    })),
    queueEntries: beforeRename.queueEntries.map((queue) =>
      queue.queueId === "queue-a"
        ? { ...queue, generation: queue.generation + 1 }
        : queue,
    ),
  });
  const marker = path.join(f.root, ".git");
  const retiredMarker = path.join(f.root, ".git-rename-observation-fixture");
  const published = fs.readFileSync(stateFile);
  assert.equal(
    f.operate({
      operation: "rename",
      name: "連結先を変更",
      ownerRepositoryRoot: f.tree,
    }).reason,
    "coordinator_workspace_input_invalid",
  );
  assert.deepEqual(fs.readFileSync(stateFile), published);
  fs.renameSync(marker, retiredMarker);
  try {
    assert.equal(
      f.operate({ operation: "rename", name: "配置なし" }).reason,
      "coordinator_workspace_input_invalid",
    );
    assert.deepEqual(fs.readFileSync(stateFile), published);
  } finally {
    fs.renameSync(retiredMarker, marker);
  }
  const original = childProcess.spawnSync;
  t.after(() => {
    childProcess.spawnSync = original;
    syncBuiltinESMExports();
  });
  childProcess.spawnSync = ((
    ...args: Parameters<typeof childProcess.spawnSync>
  ) =>
    Array.isArray(args[1]) && args[1].includes("update-ref")
      ? {
          pid: 0,
          output: [],
          stdout: "",
          stderr: "synthetic",
          status: 1,
          signal: null,
        }
      : Reflect.apply(
          original,
          childProcess,
          args,
        )) as typeof childProcess.spawnSync;
  syncBuiltinESMExports();
  const failed = f.operate({
    operation: "discard",
    expectedHead: f.base,
    discardChanges: true,
  });
  childProcess.spawnSync = original;
  syncBuiltinESMExports();
  assert.equal(failed.status, "blocked");
  assert.equal(failed.gitResult?.worktreeRemoved, true);
  assert.equal(f.snapshot().workspaces[0]?.phase, "discarding");
  assert.equal(
    f.snapshot().workspaces[0]?.primaryFailure,
    "worktree_branch_remove_failed",
  );
  const retried = reenter(f, "discard");
  assert.equal(retried.status, "completed", JSON.stringify(retried));
  assert.equal(f.snapshot().workspaces.length, 0);
  assert.equal(f.snapshot().historyPending[0]?.primaryFailure, "cleanup");
});

/**
 * 本番Dispatcherから有限AI代役へ選択Treeと所属Rootを搬送する。
 * @responsibility 新型を置くだけでなく実Task搬送箇所を結合する。
 * @trace PRL-IT-012
 * @trace PRL-IT-013
 * @precondition 実Git・実state・既存Lease。
 * @stimulus 既存の二Task実行と不完全なWorkspace入力の拒否。
 * @observation 代役入力、状態、Tree、Provider依存への接触。
 * @oracle 二Taskが同Tree、保存は所属Root、実Provider依頼0。
 * @cleanup fixtureのafter。
 * @boundary Dispatcherは実装、外部AIだけ有限代役。
 */
test("本番Task搬送は所属Rootと選択Treeを分離し不正入力ではProviderを起動しない", async (t) => {
  const f = fixture(t);
  assert.equal(
    f.operate({ operation: "create", baseCommit: f.base }).status,
    "completed",
  );
  let calls = 0;
  const outcome = await runTestCoordinatorOperation(
    {
      persistence: f.ports,
      workspaceTarget: prepareWorkspaceExecutionTarget(
        f.root,
        "project-a",
        f.common.workspaceId,
      ),
      runSingleTaskAttempt: async (input) => {
        calls++;
        const target = input.workspaceTarget;
        assert.ok(target);
        assert.deepEqual(target, {
          workspaceId: f.common.workspaceId,
          ownerRepositoryRoot: f.root,
          executionTree: f.tree,
          head: f.base,
          baseCommit: f.base,
        });
        assert.equal(await input.observeStarted?.(), undefined);
        fs.writeFileSync(
          path.join(target.executionTree, "source.txt"),
          `task-${calls}\n`,
        );
        return {
          contract: "crdd-coordinator/single-task-adapter",
          attemptId: input.attemptId,
          operationId: input.operationId,
          authorityBindingId: input.authorityBindingId,
          repositoryRevision: input.repositoryRevision,
          status: "completed",
          reason: "task_completed",
          effectState: "settled",
          cleanupConfirmed: true,
          manualRecoveryRequired: false,
          processRestartRequired: false,
          candidateId: null,
          recoveryIds: [],
          workspaceResult: {
            workspaceId: target.workspaceId,
            changedPaths: ["source.txt"],
            canonicalRepositoryChanged: false,
            changeAttribution: "unattributed",
            workspaceDeletionIssued: false,
          },
        };
      },
    },
    {
      projectId: "project-a",
      milestoneId: "milestone-a",
      queueId: "queue-a",
      cancellationSignal: new AbortController().signal,
      taskExecutions: ["task-a", "task-b"].map((taskId) => ({
        taskId,
        authorityBindingId: `authority-${taskId}`,
        taskRequest: { synthetic: true },
        repositoryRoot: f.root,
      })),
    },
  );
  assert.equal(outcome.status, "completed", JSON.stringify(outcome));
  assert.equal(calls, 2);
  assert.equal(outcome.workspaceResults?.length, 2);
  for (const observation of outcome.workspaceResults ?? []) {
    assert.ok(["task-a", "task-b"].includes(observation.taskId));
    assert.equal(observation.result.workspaceId, f.common.workspaceId);
    assert.deepEqual(observation.result.changedPaths, ["source.txt"]);
    assert.ok(
      observation.attemptId.length > 0 && observation.operationId.length > 0,
    );
  }
  assert.equal(f.snapshot().queueEntries[0]?.state, "integration_pending");
  assert.equal(
    fs.readFileSync(path.join(f.root, "source.txt"), "utf8"),
    "base\n",
  );
  assert.equal(
    fs.existsSync(path.join(f.tree, ".crdd", "orchestrator")),
    false,
  );
  const unavailable = await runTestSingleTaskAttempt(
    new Proxy({} as Parameters<typeof runTestSingleTaskAttempt>[0], {
      get() {
        throw new Error("provider_dependency_touched");
      },
    }),
    {
      attemptId: "attempt-a",
      operationId: "operation-a",
      authorityBindingId: "authority-a",
      repositoryRevision: f.base,
      taskRequest: {},
      repositoryRoot: f.root,
      workspaceTarget: {
        workspaceId: f.common.workspaceId,
        executionTree: f.tree,
        ownerRepositoryRoot: f.root,
        baseCommit: null,
        head: null,
      },
      cancellationSignal: new AbortController().signal,
    },
  );
  assert.equal(unavailable.reason, "single_task_workspace_target_invalid");
  assert.equal(unavailable.effectState, "no_effect");
  const prior = f.snapshot();
  const terminalQueues = ["completed", "cancelled"].map((state) => ({
    ...prior.queueEntries[0],
    queueId: `prior-${state}`,
    state,
  }));
  // 既存の終了Queue二件は今回fixtureの値準備。破棄操作自体は以降の正式入口で検証する。
  const physical = readState(
    prepareFixtureRecovery(getRepository(f.root).capability),
    {
      scope: "recovery",
    },
  );
  assert.equal(physical.status, "completed");
  assert.ok(physical.value);
  const fixtureBytes = Buffer.from(
    `${canonicalJson({ ...readStoredExecutionFixture(f.root, physical.value.payloadSha256), revision: physical.value.snapshot.revision + 1, previous: { revision: physical.value.snapshot.revision, payloadSha256: physical.value.payloadSha256 }, queueEntries: [...prior.queueEntries, ...terminalQueues] })}\n`,
  );
  fs.writeFileSync(
    path.join(f.root, ".crdd", "execution-model", "state.json"),
    fixtureBytes,
  );
  assert.equal(readFixtureSnapshot(f.root, f.binding).status, "completed");
  assert.equal(
    f.operate({
      operation: "discard",
      expectedHead: f.base,
      discardChanges: true,
    }).status,
    "completed",
  );
  assert.equal(f.snapshot().queueEntries[0]?.state, "cancelled");
  for (const state of ["completed", "cancelled"])
    assert.equal(
      f
        .snapshot()
        .queueEntries.find((entry) => entry.queueId === `prior-${state}`)
        ?.state,
      state,
    );
});

/**
 * Directの対象解決と途中失敗まで観測を搬送する。
 * @responsibility Workspace ID省略をnullと照合し既得観測を落とさない。
 * @trace PRL-IT-012
 * @trace PRL-IT-013
 * @precondition Workspace未作成の実QueueとGit。
 * @stimulus 二Taskの正常、二件目失敗。
 * @observation 受けた対象と最終workspaceResults。
 * @oracle 所属Rootを直接渡し二Attempt分を保持する。
 * @cleanup fixtureが自己生成Repositoryを回収する。
 * @boundary 実Dispatcher／Writerと有限Task代役。
 */
test("DirectのTask搬送はID省略と途中失敗でも変更観測を保持する", async (t) => {
  for (const failSecond of [false, true]) {
    const f = fixture(t);
    let calls = 0;
    const outcome = await runTestCoordinatorOperation(
      {
        persistence: f.ports,
        runSingleTaskAttempt: async (input) => {
          calls++;
          assert.equal(input.workspaceTarget?.workspaceId, null);
          assert.equal(input.workspaceTarget?.executionTree, f.root);
          assert.equal(await input.observeStarted?.(), undefined);
          fs.writeFileSync(path.join(f.root, "source.txt"), `direct-${calls}`);
          return {
            contract: "crdd-coordinator/single-task-adapter",
            attemptId: input.attemptId,
            operationId: input.operationId,
            authorityBindingId: input.authorityBindingId,
            repositoryRevision: input.repositoryRevision,
            status: failSecond && calls === 2 ? "blocked" : "completed",
            reason:
              failSecond && calls === 2 ? "synthetic_failure" : "completed",
            effectState: "settled",
            cleanupConfirmed: true,
            manualRecoveryRequired: false,
            processRestartRequired: false,
            candidateId: null,
            recoveryIds: [],
            workspaceResult: {
              workspaceId: null,
              changedPaths: ["source.txt"],
              canonicalRepositoryChanged: true,
              changeAttribution: "unattributed",
              workspaceDeletionIssued: false,
            },
          };
        },
      },
      {
        projectId: "project-a",
        milestoneId: "milestone-a",
        queueId: "queue-a",
        cancellationSignal: new AbortController().signal,
        taskExecutions: ["task-a", "task-b"].map((taskId) => ({
          taskId,
          authorityBindingId: `authority-${taskId}`,
          taskRequest: {},
          repositoryRoot: f.root,
        })),
      },
    );
    assert.equal(outcome.status, failSecond ? "blocked" : "completed");
    assert.equal(calls, 2);
    assert.equal(outcome.workspaceResults?.length, 2);
    assert.ok(
      outcome.workspaceResults?.every(
        (item) => item.result.canonicalRepositoryChanged === true,
      ),
    );
    assert.equal(
      fs.readFileSync(path.join(f.root, "source.txt"), "utf8"),
      "direct-2",
    );
  }
});

/**
 * Git作成後の保存要求失敗を別Processから同UUIDで再観測する。
 * @responsibility 作成済みを未作成へ巻き戻さず意図を保全する。
 * @trace PRL-IT-013
 * @precondition 実Writerへ一回だけ保存前拒否を注入する。
 * @stimulus Git作成成功→結果保存用pendingのopen失敗→別Process観測。
 * @observation 現在意図、実Tree、次Process結果。
 * @oracle 別Worktreeを作らず同対象がreadyになり保存Rootは一つ。
 * @cleanup fs/Process差替え復元とfixture回収。
 * @boundary 実Git／Writer、保存前失敗のみ代役。全保存障害の実証ではない。
 */
test("Git作成後の保存失敗は意図を残して別Processで再観測する", (t) => {
  const f = fixture(t);
  const spawn = childProcess.spawnSync;
  const open = fs.openSync;
  let gitCompleted = false;
  let injected = false;
  t.after(() => {
    childProcess.spawnSync = spawn;
    fs.openSync = open;
    syncBuiltinESMExports();
  });
  childProcess.spawnSync = ((
    ...args: Parameters<typeof childProcess.spawnSync>
  ) => {
    const outcome = Reflect.apply(spawn, childProcess, args);
    if (
      Array.isArray(args[1]) &&
      args[1].includes("worktree") &&
      args[1].includes("add") &&
      outcome.status === 0
    )
      gitCompleted = true;
    return outcome;
  }) as typeof childProcess.spawnSync;
  fs.openSync = ((...args: Parameters<typeof fs.openSync>) => {
    if (
      gitCompleted &&
      !injected &&
      String(args[0]).endsWith("state.pending.json") &&
      String(args[1]).includes("w")
    ) {
      injected = true;
      throw Object.assign(new Error("synthetic storage failure"), {
        code: "EACCES",
      });
    }
    return Reflect.apply(open, fs, args);
  }) as typeof fs.openSync;
  syncBuiltinESMExports();
  const failed = f.operate({ operation: "create", baseCommit: f.base });
  childProcess.spawnSync = spawn;
  fs.openSync = open;
  syncBuiltinESMExports();
  assert.equal(injected, true);
  assert.equal(failed.status, "blocked");
  assert.equal(failed.gitResult?.status, "completed");
  assert.equal(f.snapshot().workspaces[0]?.phase, "creating");
  assert.equal(fs.existsSync(f.tree), true);
  /**
   * 作成中Workspaceの不適合観測が意図を維持することを確認する。
   * @responsibility 作成中Workspaceの不適合観測が意図を維持することを確認する。
   * @trace PRL-IT-013
   * @precondition dirty・locked・別HEAD・prunableの各反例。
   * @stimulus 作成再入場を呼び現在Snapshotを読む。
   * @observation blocked、固定Baseとpending/headの内容。
   * @oracle 正常readyへ進まず元の作成意図を変えない。
   * @cleanup 各反例の状態を戻してfixtureを回収する。
   * @boundary 実Git観測と既存Writer。新回復機構は作らない。
   */
  const checkStillCreating = () => {
    const refused = f.operate({ operation: "observe" });
    assert.equal(refused.status, "blocked", JSON.stringify(refused));
    assert.equal(f.snapshot().workspaces[0]?.phase, "creating");
    assert.equal(f.snapshot().workspaces[0]?.baseCommit, f.base);
    assert.equal(f.snapshot().workspaces[0]?.pending?.expectedHead, f.base);
  };
  fs.writeFileSync(path.join(f.tree, "source.txt"), "unexpected dirty\n");
  checkStillCreating();
  fs.writeFileSync(path.join(f.tree, "source.txt"), "base\n");
  git(f.root, ["worktree", "lock", f.tree]);
  checkStillCreating();
  git(f.root, ["worktree", "unlock", f.tree]);
  git(f.tree, ["commit", "--allow-empty", "-m", "unexpected head"]);
  checkStillCreating();
  git(f.root, [
    "update-ref",
    `refs/heads/crdd/workspace/${f.common.workspaceId}`,
    f.base,
  ]);
  const movedTree = `${f.tree}-held`;
  fs.renameSync(f.tree, movedTree);
  try {
    checkStillCreating();
  } finally {
    fs.renameSync(movedTree, f.tree);
  }
  const resumed = reenter(f, "observe");
  assert.equal(resumed.status, "completed", JSON.stringify(resumed));
  assert.equal(f.snapshot().workspaces[0]?.phase, "ready");
  assert.equal(
    fs.existsSync(path.join(f.tree, ".crdd", "orchestrator")),
    false,
  );
  const disposed = reenter(f, "discard");
  assert.equal(disposed.status, "completed", JSON.stringify(disposed));
});

/**
 * 実行前の対象拒否は未委譲として終了する。
 * @responsibility 対象不成立を外部実行不明へ昇格しない。
 * @trace PRL-IT-012
 * @trace PRL-IT-013
 * @precondition 実WorkspaceとQueue。
 * @stimulus 未準備対象・hold・別Branch・対象欠測・Reader拒否。
 * @observation 下位呼出し、回復ID、Process破棄要求。
 * @oracle 実行0、回復0、Process破棄0、清掃確認。
 * @cleanup 自己生成Rootだけをfixtureで回収。
 * @boundary 実Dispatcher／Writer／Git、Reader拒否だけ代役。
 */
test("Workspace対象拒否はProvider委譲も架空の回復も発行しない", async (t) => {
  for (const mode of [
    "unprepared",
    "hold",
    "branch",
    "missing",
    "reader",
  ] as const) {
    const f = fixture(t);
    const created = f.operate({ operation: "create", baseCommit: f.base });
    assert.equal(
      created.status,
      "completed",
      `${mode}: ${JSON.stringify(created)}`,
    );
    const workspaceTarget = prepareWorkspaceExecutionTarget(
      f.root,
      "project-a",
      f.common.workspaceId,
    );
    assert.ok(workspaceTarget);
    if (mode === "hold")
      assert.equal(
        f.operate({ operation: "hold", until: "2099-01-01T00:00:00Z" }).status,
        "completed",
      );
    if (mode === "branch")
      git(f.tree, ["switch", "-c", "fixture-other-branch"]);
    if (mode === "missing") fs.renameSync(f.tree, `${f.tree}-missing`);
    let calls = 0;
    let readerCalls = 0;
    const original = await import(
      "../../../coordinator/src/lifecycle/workspace.ts"
    );
    const reader =
      mode === "reader"
        ? mock.module(
            new URL(
              "../../../coordinator/src/lifecycle/workspace.ts",
              import.meta.url,
            ).href,
            {
              namedExports: {
                ...original,
                confirmPreparedWorkspaceTarget: (
                  root: string,
                  binding: string,
                  queueId: string,
                ) => {
                  readerCalls++;
                  assert.equal(root, f.ports.workingDirectory);
                  assert.equal(binding, f.ports.repositoryBindingId);
                  assert.equal(queueId, "queue-a");
                  return {
                    status: "blocked",
                    reason: "synthetic_reader_blocked",
                    value: null,
                    manualRecoveryRequired: false,
                    recoveryId: null,
                  };
                },
              },
            },
          )
        : null;
    let outcome: Awaited<ReturnType<typeof runTestCoordinatorOperation>>;
    try {
      const dispatch = runTestCoordinatorOperation;
      outcome = await dispatch(
        {
          persistence: f.ports,
          workspaceTarget: mode === "unprepared" ? null : workspaceTarget,
          runSingleTaskAttempt: async () => {
            calls++;
            throw new Error("must_not_delegate");
          },
        },
        {
          projectId: "project-a",
          milestoneId: "milestone-a",
          queueId: "queue-a",
          cancellationSignal: new AbortController().signal,
          taskExecutions: ["task-a", "task-b"].map((taskId) => ({
            taskId,
            authorityBindingId: `authority-${taskId}`,
            taskRequest: {},
            repositoryRoot: f.root,
          })),
        },
      );
    } finally {
      reader?.restore();
    }
    assert.equal(readerCalls, mode === "reader" ? 1 : 0);
    assert.equal(calls, 0, mode);
    assert.equal(outcome.status, "blocked", JSON.stringify(outcome));
    assert.equal(outcome.effectState, "no_effect", JSON.stringify(outcome));
    assert.equal(outcome.cleanupConfirmed, true, JSON.stringify(outcome));
    assert.equal(
      outcome.processRestartRequired,
      false,
      JSON.stringify(outcome),
    );
    assert.deepEqual(outcome.recoveryIds, [], mode);
  }
});

/**
 * 一次保存失敗とLease解放失敗の結果合成だけを反証する。
 * @responsibility 実処理本文で既存回復参照を失わないことを確認する。
 * @trace PRL-IT-013
 * @precondition 本番関数本文を型除去し、境界を有限代役へ接続する。
 * @stimulus 保存拒否Aと解放拒否B、解放拒否単独。
 * @observation 元理由と両参照。
 * @oracle Aを上書きせずBも解放結果として追跡できる。
 * @cleanup N/A: 局所値だけ。
 * @boundary 結果合成の代役試験。実保存・実Leaseの成立根拠にしない。
 */
test("Workspaceの保存失敗と解放失敗は元理由と両回復参照を保持する", () => {
  const source = stripTypeScriptTypes(
    fs.readFileSync(
      new URL("../../src/service/workspace.ts", import.meta.url),
      "utf8",
    ),
  );
  const start = source.indexOf("class WorkspaceOperationFailure extends Error");
  const end = source.indexOf("export function workspaceWorktreeTarget(", start);
  assert.ok(start >= 0 && end > start);
  const body = source.slice(start, end).replace("export function", "function");
  for (const saveOutcome of ["blocked", "completed", "throws"] as const) {
    let locations = 0;
    let observations = 0;
    /**
     * 保存または解放失敗のexact回復参照を返す。
     * @responsibility 保存または解放失敗のexact回復参照を返す。
     * @trace PRL-IT-013
     * @precondition 有限reasonと固有recoveryId。
     * @stimulus manualRecoveryRequired付きの保存拒否結果を構築する。
     * @observation 元reason、一次回復IDと解放側回復ID。
     * @oracle 一次失敗を上書きせず副次参照も脱落しない。
     * @cleanup N/A: 故障結果の局所生成だけ。
     * @boundary 既存Store/Lease Portの代役。実回復要求なし。
     */
    const blocked = (reason: string, recoveryId: string) => ({
      status: "blocked",
      reason,
      value: null,
      manualRecoveryRequired: true,
      recoveryId,
    });
    const execute = new Function(
      "getRepository",
      "getWorktree",
      "workspaceWorktreeTarget",
      "workspaceWorktreeResult",
      "beginWorkspaceOperation",
      `${body}\nreturn manageWorkspace;`,
    )(
      (root: string, observation: string) => {
        assert.equal(root, "synthetic");
        assert.equal(observation, "placement");
        locations++;
        return {
          status: "completed",
          capability: {},
          placement: { directory: "confirmed", linked: false },
        };
      },
      () => ({}),
      () => ({}),
      () => ({ status: "completed", observation: null }),
      (directory: { directory: string }) => {
        assert.equal(directory.directory, "confirmed");
        return {
          status: "completed",
          value: {
            generation: 1,
            linkedToProject: true,
            record: { workspaceId: "same-id", generation: 1, phase: "ready" },
            isHeld: () => true,
            save: () => assert.fail("Workspace intent write"),
            saveObservation: () => {
              observations++;
              if (saveOutcome === "throws")
                throw new Error("synthetic_private_exception");
              return saveOutcome === "blocked"
                ? blocked("save_failed", "recovery-a")
                : { status: "completed", value: {} };
            },
            release: () => blocked("release_failed", "recovery-b"),
          },
        };
      },
    );
    const result = execute({
      operation: "observe",
      ownerRepositoryRoot: "synthetic",
      projectId: "project-a",
      queueId: "queue-a",
      workspaceId: "same-id",
    });
    assert.equal(observations, 1);
    assert.equal(locations, 1);
    assert.equal(
      result.reason,
      saveOutcome === "blocked"
        ? "save_failed"
        : saveOutcome === "completed"
          ? "release_failed"
          : "coordinator_workspace_operation_unconfirmed",
    );
    assert.equal(
      result.recoveryId,
      saveOutcome === "blocked" ? "recovery-a" : "recovery-b",
    );
    assert.equal(result.releaseRecoveryId, "recovery-b");
    assert.equal(result.releaseFailure, "release_failed");
    assert.equal(result.manualRecoveryRequired, true);
    assert.equal(result.leaseReleased, false);
  }
});
