/**
 * 自己生成Repositoryの試行を現行の引渡し・Host・終端へ接続する。
 * @packageDocumentation
 * @responsibility 同じ試行のHostを開き、回収結果と終端を確認してから試験Rootを削除できるようにする。
 * @trace ERB-IT-003
 * @trace EST-IT-004
 * @boundary 試験専用。外部送信・Provider・Dockerの発行はしない。
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  admitAuthorizedWorkAttempt,
  createAuthorizedWorkDefinition,
  prepareAuthorizedWorkHandoff,
  readWorkAttemptState,
  type WorkHandoffAccess,
} from "@qual-lab/crdd-execution-model";
import {
  cleanupOwnedOperationDirectories,
  createOwnedOperationDirectories,
  type HostOperationInput,
  prepareWorkExecutionMount,
  verifyOwnedOperationCleanupOutcome,
} from "../../src/lifecycle/host.ts";
import {
  getTestRepository,
  readTestRepositoryRevision,
  resolveTestRepositoryRoot,
  testWorkspaceWorktreeTarget,
} from "./git-repository.ts";
import {
  registerTestRepositoryIgnore,
  testEnvironmentOf,
} from "./repository-environment.ts";

type FixtureTaskDefinition = NonNullable<HostOperationInput["workDefinition"]>;

/** 指定した作業領域の実試行を引き渡し、借用先を結ぶ前のHostを開く。 @trace ERB-IT-003 */
export async function openFixtureTaskHost(
  root: string,
  title: string,
  onExit: (() => void)[],
  definition: FixtureTaskDefinition = {
    instruction: "作業領域とHostの準備を確認する",
    acceptanceCriteria: ["この試行の作業領域だけを参照できる"],
    allowedPaths: ["result.txt"],
    readPaths: [],
  },
  workspaceId = "direct",
  captureLaunchProcess?: WorkHandoffAccess["captureLaunchProcess"],
) {
  const located = getTestRepository(root);
  assert.equal(located.status, "completed");
  const repository = located.capability;
  const head = readTestRepositoryRevision(repository)?.revisionIdentity;
  assert.ok(head);
  const access = {
    root: { directory: root },
    principalId: "test-owner",
    revalidate: () => resolveTestRepositoryRoot(repository) === root,
  };
  let close: () => void = () => {
    throw Error("試行の受付・引渡しを確認できないため試験領域を残す");
  };
  onExit.push(() => close());
  const created = createAuthorizedWorkDefinition(
    access,
    {
      kind: "task",
      title,
      objectiveId: null,
      definition,
    },
    () => true,
    () => registerTestRepositoryIgnore(repository),
  );
  assert.equal(
    created.status,
    "created",
    "reason" in created ? String(created.reason) : undefined,
  );
  const taskId = created.id;
  const admitted = admitAuthorizedWorkAttempt(
    access,
    {
      requester: { kind: "local", principalId: access.principalId },
      kind: "task",
      taskId,
      workspaceId,
    },
    () => true,
  );
  assert.equal(admitted.status, "queued");
  const handoff = await prepareAuthorizedWorkHandoff(
    {
      ...access,
      confirmWorkspace: access.revalidate,
      ...(captureLaunchProcess && { captureLaunchProcess }),
    },
    workspaceId,
    { taskId, attemptId: admitted.attemptId },
  );
  assert.equal(handoff.status, "prepared");
  let creatingHost = false;
  let settlement: "unissued" | "unconfirmed" | "settled" = "unissued";
  const hold = () => {
    if (settlement !== "unissued") return;
    settlement = "unconfirmed";
    handoff.settle({ cleanup: "unconfirmed" });
  };
  const settle = () => {
    if (settlement === "unconfirmed")
      throw Error("試行の終端を確認できないため試験領域を残す");
    if (settlement === "unissued") {
      settlement = "unconfirmed";
      assert.equal(
        handoff.settle({ cleanup: "confirmed", outcome: "cancelled" }).status,
        "settled",
      );
      settlement = "settled";
    }
    assert.deepEqual(readWorkAttemptState(access, taskId, admitted.attemptId), {
      status: "available",
      value: {
        taskId,
        attemptId: admitted.attemptId,
        workspaceId,
        state: "terminal",
        outcome: "cancelled",
      },
    });
    const { directory, name } = handoff.launch.reference;
    assert.throws(() => fs.lstatSync(path.join(directory, name)), {
      code: "ENOENT",
    });
  };
  close = () => {
    if (creatingHost) {
      hold();
      throw Error("作成結果を確認できないため試験領域を残す");
    }
    settle();
  };
  const cleanup = handoff.bindCleanup(access.revalidate);
  assert.ok(cleanup);
  creatingHost = true;
  const owned = createOwnedOperationDirectories({
    root: testEnvironmentOf(repository),
    purpose: "task",
    workAttempt: {
      ...handoff.item,
      workspaceId,
      launchGeneration: handoff.launch.reference.generation,
    },
    workDefinition: handoff.definition,
    bindWorkHostOperation: cleanup.bindHostOperation,
    recordingCurrent: cleanup.isCurrent,
  });
  let cleaning = false;
  let outcome: ReturnType<typeof cleanupOwnedOperationDirectories> | undefined;
  const finish = () => {
    if (!outcome) {
      if (cleaning) throw Error("清掃結果を確認できないため試験領域を残す");
      cleaning = true;
      try {
        const result = cleanupOwnedOperationDirectories(owned);
        assert.equal(
          verifyOwnedOperationCleanupOutcome(result, owned),
          "completed",
        );
        assert.throws(() => fs.lstatSync(owned.root), { code: "ENOENT" });
        outcome = result;
      } catch (error) {
        hold();
        throw error;
      }
    }
    settle();
    return outcome;
  };
  close = finish;
  return { owned, repository, head, handoff, finish };
}

/** 作成したHostに、同じ試行の作業領域だけを結び付ける。 @trace ERB-IT-003 */
export async function startFixtureTaskHost(
  root: string,
  title: string,
  onExit: (() => void)[],
  definition?: FixtureTaskDefinition,
  workspaceId = "direct",
  captureLaunchProcess?: WorkHandoffAccess["captureLaunchProcess"],
) {
  const host = await openFixtureTaskHost(
    root,
    title,
    onExit,
    definition,
    workspaceId,
    captureLaunchProcess,
  );
  const { owned, head } = host;
  const target = {
    workspaceId,
    ownerRepositoryRoot: root,
    executionTree:
      workspaceId === "direct"
        ? root
        : path.join(
            root,
            testWorkspaceWorktreeTarget(workspaceId).relativePath,
          ),
    baseCommit: head,
    head,
  };
  const execution = getTestRepository(target.executionTree);
  assert.equal(execution.status, "completed");
  const mount = prepareWorkExecutionMount(owned, target, () =>
    readTestRepositoryRevision(execution.capability)?.revisionIdentity === head
      ? target
      : null,
  );
  assert.ok(mount);
  return { ...host, ...mount };
}
