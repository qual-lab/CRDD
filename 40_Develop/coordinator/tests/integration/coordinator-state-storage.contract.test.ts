/**
 * Coordinatorの分割保存の受付・Host・Docker資源記録と終端を検証する。
 * @packageDocumentation
 * @responsibility 元試行、同じ保存版、認可と物理排他を観測する。
 * @trace ERB-IT-003
 * @trace ERB-IT-014
 * @trace PRL-IT-013
 * @level IT
 * @boundary 自己生成Repository・実Filesystem・有限のExecutorとDocker代役。
 */

import assert from "node:assert/strict";
import childProcess, { execFileSync, spawnSync } from "node:child_process";
import crypto, { createHash } from "node:crypto";
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  admitAuthorizedWorkAttempt,
  cancelAuthorizedWorkAttempt,
  createAuthorizedWorkDefinition,
  type DockerOperationCheckpoint,
  prepareAuthorizedWorkHandoff,
  publishPausedWorkReviewDecision,
  readAuthorizedWorkAttempt,
  readAuthorizedWorkAttemptDetail,
  readAuthorizedWorkDecision,
  readAuthorizedWorkObjectiveProgress,
  readLatestAuthorizedWorkAttemptDetail,
  readWorkWriteRecovery,
  saveDockerOperationCheckpoint,
  setAuthorizedWorkObjectivePaused,
  type WorkDecisionResume,
} from "@qual-lab/crdd-execution-model";
import { acquireLock } from "@qual-lab/crdd-lock";
import {
  createWorktree,
  getRepository,
  workspaceWorktreeTarget,
} from "@qual-lab/crdd-version-control";
import { createRepositoryTestDirectory } from "../../../execution-model/tests/support/repository-test-directory.ts";
import {
  createResourceBookFixture,
  createResourceOperationFixture,
} from "../../../execution-model/tests/support/resource-operation.ts";
import { prepareFixtureWorkStorage } from "../../../execution-model/tests/support/work-storage-fixture.ts";
import {
  createAttemptExecutionFixture,
  prepareFixtureAttemptHomeRelease,
} from "../../../executor/tests/fixtures/attempt-execution.ts";
import { executeRepositoryWorkDecision } from "../../src/api.ts";
import { readRecovery } from "../../src/index.ts";
import {
  inspectWindowsProviderHomeCandidate,
  providerHomesDirectoryCandidate,
  registerWorkDockerStart,
} from "../../src/lifecycle/environment.ts";
import {
  EXTERNAL_SEND_POLICY_FILE,
  resolveExternalSendPolicy,
} from "../../src/lifecycle/external-send-policy.ts";
import {
  abandonOwnedHostOperationGenerationLock,
  acquireProviderHomeLock,
  bindWorkExternalSendPolicySource,
  borrowOwnedDockerExecutionPaths,
  classifyOwnedOperationDirectoryCreationFailure,
  cleanupOwnedOperationDirectories,
  createOwnedOperationDirectories,
  finishWorkDockerResources,
  finishWorkDockerStageResources,
  observeWorkDockerRecordFailure,
  observeWorkHostFailure,
  persistWorkDockerCheckpoint,
  persistWorkDockerCompletion,
  persistWorkDockerHomeRelease,
  prepareExecutionStorageIgnore,
  prepareReviewerWorkspace,
  prepareWorkDockerSettlement,
  readOwnedReviewerWorkspace,
  verifyOwnedMountCapability,
  verifyOwnedOperationCleanupOutcome,
  verifyOwnedOperationManagementCapability,
  verifyRepositoryBindingCapability,
} from "../../src/lifecycle/host.ts";
import {
  consumeProviderTaskPacket,
  issueProviderTaskPacket,
  prepareProviderAttempt,
  verifyProviderOperationMount,
} from "../../src/lifecycle/selection.ts";
import { prepareWorkspaceWorkAttempt } from "../../src/lifecycle/workspace.ts";
import {
  executionSelection,
  taskExecutionSelections,
} from "../fixtures/ai-selection.ts";
import { dockerTaskResourceKeys } from "../support/contract-assertions.ts";
import { useFixtureProviderHomeDirectory } from "../support/recovery-repository.ts";

function workHostFixture(
  t: test.TestContext,
  canCleanup: () => boolean = () => true,
) {
  const directory = createRepositoryTestDirectory("work-host-writer-");
  t.after(() => {
    if (canCleanup()) directory.cleanup();
  });
  const root = directory.path;
  execFileSync("git", ["init", "--quiet", "--template="], {
    cwd: root,
    windowsHide: true,
  });
  const info = path.join(root, ".git", "info");
  fs.mkdirSync(info, { recursive: true });
  fs.writeFileSync(path.join(info, "exclude"), "# fixture\n");
  const repository = getRepository(root);
  assert.equal(repository.status, "completed");
  assert.deepEqual(
    prepareFixtureWorkStorage(
      {
        root: { directory: root },
        principalId: "principal-a",
        revalidate: () => true,
      },
      () => prepareExecutionStorageIgnore(repository.capability),
    ),
    { status: "ready" },
  );
  const area = path.join(root, ".crdd");
  let current = true;
  let nextCheck: (() => void) | undefined;
  const input = {
    root: repository.capability,
    purpose: "task",
    recordingCurrent: () => {
      const observe = nextCheck;
      nextCheck = undefined;
      observe?.();
      return current;
    },
  } as const;
  return {
    area,
    input,
    revoke: () => {
      current = false;
    },
    restore: () => {
      current = true;
    },
    onNextCheck: (observe: () => void) => {
      nextCheck = observe;
    },
  };
}

test("Git HEADを確定できないDirectでは最初のAttemptを消費しない", async (t) => {
  const { area, input } = workHostFixture(t);
  const root = path.dirname(area);
  const access = {
    root: { directory: root },
    principalId: "principal-a",
    revalidate: input.recordingCurrent,
  };
  assert.equal(
    createAuthorizedWorkDefinition(
      access,
      {
        kind: "task",
        id: "unborn-task",
        objectiveId: null,
        definition: {
          instruction: "確認",
          acceptanceCriteria: ["完了"],
          allowedPaths: ["src/example.ts"],
          readPaths: [],
        },
      },
      () => true,
    ).status,
    "created",
  );
  assert.equal(
    admitAuthorizedWorkAttempt(access, {
      kind: "task",
      taskId: "unborn-task",
      workspaceId: "direct",
    }).status,
    "queued",
  );
  const files = [
    path.join(area, "workspaces", "direct", "queue.json"),
    path.join(area, "works", "tasks", "unborn-task.json"),
  ];
  const before = files.map((file) => fs.readFileSync(file));
  assert.deepEqual(await prepareWorkspaceWorkAttempt(access, "direct"), {
    status: "blocked",
    reason: "workspace_unavailable",
  });
  assert.deepEqual(
    files.map((file) => fs.readFileSync(file)),
    before,
  );
  assert.deepEqual(fs.readdirSync(path.join(area, "lock")), []);
});

test("分割Work取出しは検証済みのDirectとIsolationに限りWorkspaceごとに一件を渡す", async (t) => {
  const { area, input, revoke, restore } = workHostFixture(t);
  const root = path.dirname(area);
  const authority = {
    root: { directory: root },
    principalId: "principal-a",
    revalidate: input.recordingCurrent,
  };
  const git = (...args: string[]) =>
    execFileSync("git", args, {
      cwd: root,
      windowsHide: true,
      encoding: "utf8",
    }).trim();
  git(
    "-c",
    "user.name=Fixture",
    "-c",
    "user.email=fixture@example.test",
    "commit",
    "--allow-empty",
    "-qm",
    "base",
  );
  const head = git("rev-parse", "HEAD");
  const isolation = "12345678-0000-4000-8000-000000000001";
  const target = workspaceWorktreeTarget(isolation);
  assert.equal(
    createWorktree(input.root, { ...target, baseCommit: head }).status,
    "completed",
  );
  const isolationTree = path.join(root, target.relativePath);
  fs.writeFileSync(
    path.join(path.dirname(isolationTree), "workspace.json"),
    `${JSON.stringify({ name: "試験用Isolation" }, null, 2)}\n`,
  );
  fs.writeFileSync(
    path.join(path.dirname(isolationTree), "queue.json"),
    "[]\n",
  );
  for (const [taskId, workspaceId] of [
    ["direct-task", "direct"],
    ["isolated-task", isolation],
  ] as const) {
    assert.equal(
      createAuthorizedWorkDefinition(
        authority,
        {
          kind: "task",
          id: taskId,
          objectiveId: null,
          definition: {
            instruction: "有限の試験",
            acceptanceCriteria: ["完了"],
            allowedPaths: ["src/example.ts"],
            readPaths: [],
          },
        },
        () => true,
      ).status,
      "created",
    );
    assert.equal(
      admitAuthorizedWorkAttempt(authority, {
        kind: "task",
        taskId,
        workspaceId,
      }).status,
      "queued",
    );
  }
  revoke();
  assert.deepEqual(await prepareWorkspaceWorkAttempt(authority, "direct"), {
    status: "blocked",
    reason: "not_authorized",
  });
  restore();
  const merge = path.join(root, ".git", "MERGE_HEAD");
  fs.writeFileSync(merge, `${head}\n`);
  assert.deepEqual(await prepareWorkspaceWorkAttempt(authority, "direct"), {
    status: "blocked",
    reason: "workspace_unavailable",
  });
  fs.rmSync(merge);
  git("worktree", "lock", isolationTree);
  assert.deepEqual(await prepareWorkspaceWorkAttempt(authority, isolation), {
    status: "blocked",
    reason: "workspace_unavailable",
  });
  git("worktree", "unlock", isolationTree);
  const direct = await prepareWorkspaceWorkAttempt(authority, "direct");
  assert.equal(direct.status, "prepared");
  assert.deepEqual(direct.observeExecutionTarget(), {
    workspaceId: "direct",
    ownerRepositoryRoot: root,
    executionTree: root,
    baseCommit: null,
    head,
  });
  assert.equal(direct.item.taskId, "direct-task");
  revoke();
  assert.equal(direct.observeExecutionTarget(), null);
  restore();
  assert.equal(direct.observeExecutionTarget()?.head, head);
  assert.deepEqual(await prepareWorkspaceWorkAttempt(authority, "direct"), {
    status: "blocked",
    reason: "workspace_busy",
  });
  git(
    "-C",
    isolationTree,
    "-c",
    "user.name=Fixture",
    "-c",
    "user.email=fixture@example.test",
    "commit",
    "--allow-empty",
    "-qm",
    "isolation moved since creation",
  );
  const isolationHead = git("-C", isolationTree, "rev-parse", "HEAD");
  assert.notEqual(isolationHead, head);
  const isolated = await prepareWorkspaceWorkAttempt(authority, isolation);
  assert.equal(isolated.status, "prepared");
  assert.deepEqual(isolated.observeExecutionTarget(), {
    workspaceId: isolation,
    ownerRepositoryRoot: root,
    executionTree: isolationTree,
    baseCommit: null,
    head: isolationHead,
  });
  assert.equal(isolated.item.taskId, "isolated-task");
  assert.equal(isolated.launch.assertLive(), true);
  git("worktree", "lock", isolationTree);
  assert.equal(isolated.observeExecutionTarget(), null);
  git("worktree", "unlock", isolationTree);
  assert.equal(isolated.observeExecutionTarget()?.head, isolationHead);
  const signal = new AbortController().signal;
  assert.equal(isolated.openHost(signal).status, "opened");
  const isolationMount = isolated.prepareExecutionMount();
  assert.equal(isolationMount.status, "prepared");
  const mounted = verifyProviderOperationMount(
    isolationMount.managementCapability,
    isolationMount.mountCapability,
  );
  assert.equal(mounted.mounts.workspace, isolationTree);
  assert.ok(mounted.workspaceProtection);
  assert.equal(
    fs.statSync(mounted.workspaceProtection.gitSourcePath).isFile(),
    true,
  );
  assert.deepEqual(fs.readdirSync(path.join(isolationTree, ".crdd")), []);
  git("worktree", "lock", isolationTree);
  assert.throws(
    () => verifyOwnedMountCapability(isolationMount.mountCapability),
    /work_execution_mount_unavailable/u,
  );
  git("worktree", "unlock", isolationTree);
  assert.equal(
    (await isolated.settle({ cleanup: "confirmed", outcome: "completed" }))
      .status,
    "settled",
  );
  assert.equal(isolated.observeExecutionTarget(), null);
  git(
    "-c",
    "user.name=Fixture",
    "-c",
    "user.email=fixture@example.test",
    "commit",
    "--allow-empty",
    "-qm",
    "new head",
  );
  assert.notEqual(git("rev-parse", "HEAD"), head);
  assert.equal(direct.observeExecutionTarget(), null);
  assert.equal(direct.launch.assertLive(), true);
  assert.equal(
    (await direct.settle({ cleanup: "confirmed", outcome: "completed" }))
      .status,
    "settled",
  );
  assert.equal(
    admitAuthorizedWorkAttempt(authority, {
      kind: "task",
      taskId: "isolated-task",
      workspaceId: isolation,
    }).status,
    "queued",
  );
  const replaced = await prepareWorkspaceWorkAttempt(authority, isolation);
  assert.equal(replaced.status, "prepared");
  assert.equal(replaced.openHost(signal).status, "opened");
  const replacedMount = replaced.prepareExecutionMount();
  assert.equal(replacedMount.status, "prepared");
  fs.renameSync(isolationTree, `${isolationTree}-original`);
  fs.mkdirSync(isolationTree);
  assert.equal(replaced.observeExecutionTarget(), null);
  assert.throws(
    () => verifyOwnedMountCapability(replacedMount.mountCapability),
    /work_execution_mount_unavailable/u,
  );
  assert.equal(replaced.launch.assertLive(), false);
  assert.equal(
    (await replaced.settle({ cleanup: "confirmed", outcome: "completed" }))
      .status,
    "unconfirmed",
  );
  assert.equal(
    fs.existsSync(
      path.join(
        replaced.launch.reference.directory,
        replaced.launch.reference.name,
      ),
    ),
    true,
  );
});

test("分割Directのマウントは一回だけ元のAttemptに発行し、取消後は回収だけを許す", async (t) => {
  const { root, attempt, revoke, restore } = await preparedWorkHost(t);
  const controller = new AbortController();
  assert.equal(attempt.prepareExecutionMount().status, "blocked");
  assert.equal(attempt.openHost(controller.signal).status, "opened");
  const mount = attempt.prepareExecutionMount();
  assert.equal(mount.status, "prepared");
  const { managementCapability, mountCapability } = mount;
  assert.equal(attempt.prepareExecutionMount().status, "blocked");
  const target = verifyProviderOperationMount(
    managementCapability,
    mountCapability,
  );
  assert.equal(target.mounts.workspace, root);
  assert.ok(target.workspaceProtection);
  assert.equal(
    fs.statSync(target.workspaceProtection.gitSourcePath).isDirectory(),
    true,
  );
  assert.throws(
    () => verifyOwnedMountCapability({ ...mountCapability }),
    /mount_capability_required/u,
  );
  assert.throws(
    () => verifyOwnedOperationManagementCapability({ ...managementCapability }),
    /management_binding_required/u,
  );
  revoke();
  assert.throws(
    () => verifyOwnedOperationManagementCapability(managementCapability),
    /work_execution_mount_unavailable/u,
  );
  restore();
  controller.abort();
  assert.throws(
    () => borrowOwnedDockerExecutionPaths(managementCapability),
    /work_execution_mount_unavailable/u,
  );
  assert.throws(
    () => verifyProviderOperationMount(managementCapability, mountCapability),
    /work_execution_mount_unavailable/u,
  );
  assert.equal(
    (await attempt.settle({ cleanup: "confirmed", outcome: "cancelled" }))
      .status,
    "settled",
  );
  assert.equal(fs.existsSync(target.workspaceProtection.gitSourcePath), false);
});

function stageWorkPolicy(root: string, enabled: boolean) {
  const example = JSON.parse(
    fs.readFileSync(
      new URL(
        "../../../../template/.crdd/config/external-send-policy.example.json",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  const file = path.join(root, EXTERNAL_SEND_POLICY_FILE);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(
    file,
    JSON.stringify({
      ...example,
      policyId: "test-work-policy",
      informationClassification: "public",
      enabled,
    }),
  );
  execFileSync("git", ["add", "-f", "--", EXTERNAL_SEND_POLICY_FILE], {
    cwd: root,
    windowsHide: true,
  });
}

async function preparedWorkHost(
  t: test.TestContext,
  options: {
    policy?: boolean;
    isolationPolicy?: boolean;
    instruction?: string;
    coordinated?: boolean;
    canCleanup?: () => boolean;
  } = {},
) {
  const fixture = workHostFixture(t, options.canCleanup);
  const root = path.dirname(fixture.area);
  if (options.policy !== undefined) stageWorkPolicy(root, options.policy);
  execFileSync(
    "git",
    [
      "-c",
      "user.name=Fixture",
      "-c",
      "user.email=fixture@example.test",
      "commit",
      "--allow-empty",
      "-qm",
      "work host",
    ],
    { cwd: root, windowsHide: true },
  );
  const access = {
    root: { directory: root },
    principalId: "principal-a",
    revalidate: fixture.input.recordingCurrent,
  };
  const workspaceId =
    options.isolationPolicy === undefined
      ? "direct"
      : "12345678-0000-4000-8000-000000000003";
  let executionRoot = root;
  if (workspaceId !== "direct") {
    const head = execFileSync("git", ["rev-parse", "HEAD"], {
      cwd: root,
      windowsHide: true,
      encoding: "utf8",
    }).trim();
    const target = workspaceWorktreeTarget(workspaceId);
    assert.equal(
      createWorktree(fixture.input.root, { ...target, baseCommit: head })
        .status,
      "completed",
    );
    executionRoot = path.join(root, target.relativePath);
    fs.writeFileSync(
      path.join(path.dirname(executionRoot), "workspace.json"),
      `${JSON.stringify({ name: "試験用Isolation" }, null, 2)}\n`,
    );
    fs.writeFileSync(
      path.join(path.dirname(executionRoot), "queue.json"),
      "[]\n",
    );
    assert.notEqual(options.isolationPolicy, undefined);
    stageWorkPolicy(executionRoot, options.isolationPolicy === true);
    execFileSync(
      "git",
      [
        "-c",
        "user.name=Fixture",
        "-c",
        "user.email=fixture@example.test",
        "commit",
        "--allow-empty",
        "-qm",
        "isolated policy",
      ],
      { cwd: executionRoot, windowsHide: true },
    );
  }
  const taskId = "attempt-host-task";
  const objectiveId = options.coordinated ? "attempt-host-objective" : null;
  if (objectiveId)
    assert.equal(
      createAuthorizedWorkDefinition(
        access,
        {
          kind: "objective",
          id: objectiveId,
          definition: { purpose: "確認", acceptanceCriteria: ["結果"] },
        },
        () => true,
      ).status,
      "created",
    );
  assert.equal(
    createAuthorizedWorkDefinition(
      access,
      {
        kind: "task",
        id: taskId,
        objectiveId,
        definition: {
          instruction: options.instruction ?? "確認",
          acceptanceCriteria: ["結果"],
          allowedPaths: ["sample.txt"],
          readPaths: [],
        },
      },
      () => true,
    ).status,
    "created",
  );
  assert.equal(
    admitAuthorizedWorkAttempt(
      access,
      objectiveId
        ? { kind: "objective", objectiveId, workspaceId }
        : { kind: "task", taskId, workspaceId },
    ).status,
    "queued",
  );
  const attempt = await prepareWorkspaceWorkAttempt(access, workspaceId);
  assert.equal(attempt.status, "prepared");
  return {
    ...fixture,
    root,
    executionRoot,
    access,
    objectiveId,
    attempt,
    signal: new AbortController().signal,
  };
}

test("分割Taskの実行計画はIsolation側ではなく正本の送信方針で準備する", async (t) => {
  const { area, root, executionRoot, attempt, signal } = await preparedWorkHost(
    t,
    {
      policy: true,
      isolationPolicy: false,
    },
  );
  assert.notEqual(root, executionRoot);
  assert.equal(attempt.openHost(signal).status, "opened");
  const mount = attempt.prepareExecutionMount();
  assert.equal(mount.status, "prepared");
  const source = bindWorkExternalSendPolicySource(mount.managementCapability);
  assert.ok(source);
  assert.equal(
    verifyRepositoryBindingCapability(source, mount.managementCapability),
    null,
  );
  const recorded = attempt.prepareTaskDocker(executionSelection(), {
    provider: "codex",
    providerHomeSourcePath: path.join(area, "fixture-home"),
    providerHomeIdentityHash: "a".repeat(64),
    stableLogicalHomeBindingHash: "d".repeat(64),
  });
  assert.equal(
    recorded.status,
    "recorded",
    "reason" in recorded ? recorded.reason : undefined,
  );
  const notifications = attempt.bindDockerNotifications();
  assert.ok(notifications);
  const recovery = path.join(area, "recovery");
  const docker = fs
    .readdirSync(recovery)
    .find((name) => name.startsWith("docker-task."));
  assert.ok(docker);
  const dockerFile = path.join(recovery, docker);
  const planned = fs.readFileSync(dockerFile);
  assert.equal(
    JSON.parse(planned.toString()).operation.execution.providerStart,
    "not_started",
  );
  execFileSync(
    "git",
    [
      "-c",
      "user.name=Fixture",
      "-c",
      "user.email=fixture@example.test",
      "commit",
      "--allow-empty",
      "-qm",
      "policy root revised after planning",
    ],
    { cwd: root, windowsHide: true },
  );
  assert.throws(
    () => notifications.callbacks.onProviderSubmitting(),
    /work_docker_checkpoint_unconfirmed/u,
  );
  assert.deepEqual(fs.readFileSync(dockerFile), planned);
});

/** 分割Hostの正本と保護済みのWorktreeから読み取り専用のレビュー計画を作る。 @trace ERB-IT-014 */
async function verifyWorkReviewerProjection(
  t: test.TestContext,
  workspace: "direct" | "isolation",
) {
  const { area, root, executionRoot, attempt, signal } = await preparedWorkHost(
    t,
    {
      policy: true,
      ...(workspace === "isolation" ? { isolationPolicy: false } : {}),
    },
  );
  assert.equal(root === executionRoot, workspace === "direct");
  const privateContent = "-----BEGIN PRIVATE KEY-----\nfixture\n";
  fs.writeFileSync(
    path.join(executionRoot, "private-content.txt"),
    privateContent,
  );
  fs.writeFileSync(
    path.join(executionRoot, ".gitignore"),
    "/private-content.txt\n",
  );
  assert.equal(
    execFileSync("git", ["check-ignore", "--", "private-content.txt"], {
      cwd: executionRoot,
      encoding: "utf8",
      windowsHide: true,
    }).trim(),
    "private-content.txt",
  );
  fs.writeFileSync(path.join(executionRoot, ".env"), "ordinary fixture text\n");
  const nested = path.join(executionRoot, "nested");
  fs.mkdirSync(nested);
  fs.writeFileSync(path.join(nested, ".git"), "gitdir: not-an-authority\n");
  fs.writeFileSync(path.join(nested, "document.md"), "fixture\n");
  const observeGit = () =>
    [
      [executionRoot, "rev-parse", "HEAD"],
      [executionRoot, "ls-files", "--stage"],
      [root, "for-each-ref", "--format=%(refname) %(objectname)"],
      [root, "count-objects", "-v"],
    ].map(([cwd, ...args]) =>
      execFileSync("git", args, { cwd, encoding: "utf8", windowsHide: true }),
    );
  const gitBefore = observeGit();
  assert.equal(attempt.openHost(signal).status, "opened");
  const mount = attempt.prepareExecutionMount();
  assert.equal(mount.status, "prepared");
  const { managementCapability, mountCapability } = mount;
  const source = bindWorkExternalSendPolicySource(managementCapability);
  assert.ok(source);
  assert.equal(
    prepareReviewerWorkspace({}, managementCapability, mountCapability),
    null,
  );
  const project = () => {
    const starts: unknown[] = [];
    const intercept =
      <Args extends [string, ...unknown[]], Result>(
        start: (...args: Args) => Result,
      ) =>
      (...args: Args) => {
        if (/^git(?:\.exe)?$/iu.test(path.basename(args[0])))
          starts.push(args[1]);
        return Reflect.apply(start, childProcess, args);
      };
    const spawn = t.mock.method(
      childProcess,
      "spawnSync",
      intercept(childProcess.spawnSync),
    );
    const exec = t.mock.method(
      childProcess,
      "execFileSync",
      intercept(childProcess.execFileSync),
    );
    syncBuiltinESMExports();
    try {
      return prepareReviewerWorkspace(
        source,
        managementCapability,
        mountCapability,
      );
    } finally {
      exec.mock.restore();
      spawn.mock.restore();
      syncBuiltinESMExports();
      // Isolationの配置確認はGitを使う。レビュー対象をGitで絞り込まない。
      const fileSelection = new Set(["ls-files", "ls-tree", "check-ignore"]);
      for (const command of starts) {
        assert.ok(Array.isArray(command));
        assert.ok(command.every((arg) => typeof arg === "string"));
        assert.deepEqual(
          command.filter((arg) => fileSelection.has(arg)),
          [],
        );
      }
    }
  };
  const previous = project();
  assert.equal(previous?.status, "projected");
  assert.deepEqual(previous.files, []);
  const replacement = project();
  assert.equal(replacement?.status, "projected");
  assert.notEqual(
    replacement.candidateSnapshotId,
    previous.candidateSnapshotId,
  );
  assert.equal(replacement.withheldFileCount, 2);
  assert.equal(
    readOwnedReviewerWorkspace(
      managementCapability,
      previous.candidateSnapshotId,
    ),
    null,
  );
  const reviewer = readOwnedReviewerWorkspace(
    managementCapability,
    replacement.candidateSnapshotId,
  );
  assert.equal(reviewer?.directory, executionRoot);
  assert.ok(
    reviewer.masks.some(
      ({ relativePath }) => relativePath === "private-content.txt",
    ),
  );
  assert.ok(reviewer.masks.some(({ relativePath }) => relativePath === ".env"));
  assert.ok(
    reviewer.masks.some(
      ({ relativePath, kind }) =>
        relativePath === "nested/.git" ||
        (relativePath === "nested" && kind === "directory"),
    ),
  );
  const policy = resolveExternalSendPolicy(managementCapability, source);
  assert.equal(policy?.status, "resolved");
  const selection = taskExecutionSelections("claude").reviewer;
  const packet = issueProviderTaskPacket(
    managementCapability,
    source,
    selection.provider,
    "reviewer",
    1,
    policy.capability,
    null,
    selection,
    {
      objective: attempt.definition.instruction,
      acceptanceCriteria: attempt.definition.acceptanceCriteria,
      allowedPaths: attempt.definition.allowedPaths,
      readPaths: attempt.definition.readPaths,
      reviewerReadProjection: replacement,
    },
  );
  assert.equal(packet?.status, "issued");
  const prepared = prepareProviderAttempt(selection.provider, {
    purpose: "task",
    managementCapability,
    mountCapability,
    providerHome: {
      provider: selection.provider,
      providerHomeSourcePath: path.join(area, "fixture-home"),
      providerHomeIdentityHash: "a".repeat(64),
      stableLogicalHomeBindingHash: "d".repeat(64),
    },
    taskAttempt: 1,
    recoveryCorrelationId: attempt.item.attemptId,
    consumer: "coordinator",
    packetCapability: packet.useCapability,
    packetRef: packet.taskPacketRef,
  });
  assert.equal(
    prepared.status,
    "prepared",
    "reason" in prepared ? prepared.reason : undefined,
  );
  assert.equal(prepared.plan.taskRole, "reviewer");
  assert.equal(prepared.plan.workspaceMountMode, "read_only");
  const secretName = path.join(
    executionRoot,
    "OPENAI_API_KEY=synthetic-fixture-value",
  );
  fs.writeFileSync(secretName, "synthetic fixture\n");
  assert.equal(project(), null);
  assert.equal(
    readOwnedReviewerWorkspace(
      managementCapability,
      replacement.candidateSnapshotId,
    ),
    null,
  );
  assert.equal(fs.readFileSync(secretName, "utf8"), "synthetic fixture\n");
  assert.equal(
    fs.readFileSync(path.join(executionRoot, "private-content.txt"), "utf8"),
    privateContent,
  );
  assert.equal(
    fs.readFileSync(path.join(nested, ".git"), "utf8"),
    "gitdir: not-an-authority\n",
  );
  assert.deepEqual(observeGit(), gitBefore);
  assert.equal(
    (await attempt.settle({ cleanup: "confirmed", outcome: "cancelled" }))
      .status,
    "settled",
  );
  assert.deepEqual(observeGit(), gitBefore);
}

test("分割Workのレビューは正本の認可で機密を除外し、読み取り専用の計画だけを使う", async (t) => {
  for (const workspace of ["direct", "isolation"] as const) {
    await t.test(workspace, (s) => verifyWorkReviewerProjection(s, workspace));
  }
});

test("分割Workの発行済みPacketは正本だけが進みIsolationが同じでも消費しない", async (t) => {
  const { root, attempt, signal } = await preparedWorkHost(t, {
    policy: true,
    isolationPolicy: true,
  });
  assert.equal(attempt.openHost(signal).status, "opened");
  const mount = attempt.prepareExecutionMount();
  assert.equal(mount.status, "prepared");
  const { managementCapability } = mount;
  const source = bindWorkExternalSendPolicySource(managementCapability);
  assert.ok(source);
  const policy = resolveExternalSendPolicy(managementCapability, source);
  assert.equal(policy?.status, "resolved");
  const selected = executionSelection();
  const scope = {
    objective: attempt.definition.instruction,
    acceptanceCriteria: attempt.definition.acceptanceCriteria,
    allowedPaths: attempt.definition.allowedPaths,
    readPaths: attempt.definition.readPaths,
    reviewerReadProjection: null,
  };
  const issue = (rawScope: unknown) =>
    issueProviderTaskPacket(
      managementCapability,
      source,
      selected.provider,
      "executor",
      0,
      policy.capability,
      null,
      selected,
      rawScope,
    );
  assert.equal(issue({ ...scope, objective: "別の指示" }), null);
  assert.equal(issue({ ...scope, readPaths: ["another.txt"] }), null);
  assert.equal(issue({ ...scope, allowedPaths: ["another.txt"] }), null);
  assert.equal(issue({ ...scope, acceptanceCriteria: ["別の受入条件"] }), null);
  const packet = issue(scope);
  assert.equal(packet?.status, "issued");
  const head = attempt.observeExecutionTarget()?.head;
  execFileSync(
    "git",
    [
      "-c",
      "user.name=Fixture",
      "-c",
      "user.email=fixture@example.test",
      "commit",
      "--allow-empty",
      "-qm",
      "owner changed",
    ],
    { cwd: root, windowsHide: true },
  );
  assert.ok(head);
  assert.equal(attempt.observeExecutionTarget()?.head, head);
  assert.equal(bindWorkExternalSendPolicySource(managementCapability), null);
  assert.equal(
    consumeProviderTaskPacket(packet.useCapability, managementCapability),
    null,
  );
  assert.equal(
    (await attempt.settle({ cleanup: "confirmed", outcome: "cancelled" }))
      .status,
    "settled",
  );
});

test("分割Taskの保存定義に認識済み秘密があれば計画とDocker記録を作らない", async (t) => {
  const { area, attempt, signal } = await preparedWorkHost(t, {
    policy: true,
    instruction: `合成値 sk-${"A".repeat(24)} は送信しない`,
  });
  assert.equal(attempt.openHost(signal).status, "opened");
  assert.equal(attempt.prepareExecutionMount().status, "prepared");
  assert.deepEqual(
    attempt.prepareTaskDocker(executionSelection(), {
      provider: "codex",
      providerHomeSourcePath: path.join(area, "fixture-home"),
      providerHomeIdentityHash: "a".repeat(64),
      stableLogicalHomeBindingHash: "d".repeat(64),
    }),
    { status: "blocked", reason: "work_task_docker_plan_unavailable" },
  );
  assert.equal(attempt.bindDockerNotifications(), null);
  assert.ok(
    fs
      .readdirSync(path.join(area, "recovery"))
      .every((name) => !name.startsWith("docker-task.")),
  );
  assert.equal(
    (await attempt.settle({ cleanup: "confirmed", outcome: "cancelled" }))
      .status,
    "settled",
  );
});

test("Mountと保護マスクの読取り中に認可を失えば元のパスを返さない", async (t) => {
  const { attempt, signal, revoke, restore } = await preparedWorkHost(t);
  assert.equal(attempt.openHost(signal).status, "opened");
  const mount = attempt.prepareExecutionMount();
  assert.equal(mount.status, "prepared");
  const { mountCapability, managementCapability } = mount;
  const obtained = verifyProviderOperationMount(
    managementCapability,
    mountCapability,
  );
  assert.ok(obtained.workspaceProtection);
  const hostPaths = verifyOwnedMountCapability(mountCapability);
  const lstat = fs.lstatSync;
  let childRead = false;
  const first = t.mock.method(
    fs,
    "lstatSync",
    (...args: Parameters<typeof lstat>) => {
      const result = Reflect.apply(lstat, fs, args);
      if (args[0] === hostPaths.tmp) {
        childRead = true;
        revoke();
      }
      return result;
    },
  );
  try {
    assert.throws(
      () => verifyOwnedMountCapability(mountCapability),
      /work_execution_mount_unavailable/u,
    );
  } finally {
    first.mock.restore();
  }
  assert.equal(childRead, true);
  restore();
  const readdir = fs.readdirSync;
  let maskRead = false;
  const second = t.mock.method(
    fs,
    "readdirSync",
    (...args: Parameters<typeof readdir>) => {
      const result = Reflect.apply(readdir, fs, args);
      if (args[0] === obtained.workspaceProtection?.internalSourcePath) {
        maskRead = true;
        revoke();
      }
      return result;
    },
  );
  try {
    assert.throws(
      () => verifyProviderOperationMount(managementCapability, mountCapability),
      /work_execution_mount_unavailable/u,
    );
  } finally {
    second.mock.restore();
  }
  assert.equal(maskRead, true);
  restore();
  assert.equal(
    (await attempt.settle({ cleanup: "confirmed", outcome: "cancelled" }))
      .status,
    "settled",
  );
});

test("マウント準備の途中で認可を失うと参照を発行せず元Hostの部分作成だけを回収する", async (t) => {
  const { attempt, signal, revoke, restore } = await preparedWorkHost(t);
  const started = attempt.openHost(signal);
  assert.equal(started.status, "opened");
  const mkdir = fs.mkdirSync;
  let partial: string | undefined;
  const fault = t.mock.method(
    fs,
    "mkdirSync",
    (...args: Parameters<typeof mkdir>) => {
      const result = Reflect.apply(mkdir, fs, args);
      if (
        typeof args[0] === "string" &&
        path.basename(args[0]) === "workspace-masks"
      ) {
        partial = args[0];
        revoke();
      }
      return result;
    },
  );
  try {
    assert.deepEqual(attempt.prepareExecutionMount(), {
      status: "blocked",
      reason: "work_execution_mount_unavailable",
    });
  } finally {
    fault.mock.restore();
  }
  assert.ok(partial);
  assert.deepEqual(fs.readdirSync(partial), []);
  restore();
  assert.equal(attempt.prepareExecutionMount().status, "blocked");
  assert.equal(
    (await attempt.settle({ cleanup: "confirmed", outcome: "cancelled" }))
      .status,
    "settled",
  );
  assert.equal(fs.existsSync(partial), false);
});

test("分割Workの元Attemptから一つのHostを作り、同じ回復記録の回収後だけ実行枠を解放する", async (t) => {
  const { area, input, attempt, signal, revoke, restore } =
    await preparedWorkHost(t);
  const recovery = path.join(area, "recovery");
  const cancelled = new AbortController();
  cancelled.abort();
  assert.deepEqual(attempt.openHost(cancelled.signal), {
    status: "blocked",
    reason: "work_execution_target_unavailable",
  });
  assert.deepEqual(fs.readdirSync(recovery), []);
  revoke();
  assert.equal(attempt.openHost(signal).status, "blocked");
  assert.deepEqual(fs.readdirSync(recovery), []);
  restore();
  const opened = attempt.openHost(signal);
  assert.equal(opened.status, "opened");
  assert.ok(opened.recoveryId);
  assert.equal(attempt.openHost(signal).status, "blocked");
  const file = path.join(recovery, `${opened.recoveryId}.json`);
  const moduleRef = { ...attempt.item, workspaceId: attempt.workspaceId };
  const stored = {
    ...moduleRef,
    launchGeneration: attempt.launch.reference.generation,
  };
  assert.deepEqual(JSON.parse(fs.readFileSync(file, "utf8")).attempt, stored);
  const result = readRecovery(
    { recoveryId: opened.recoveryId },
    { rootCapability: input.root },
    signal,
  );
  assert.equal(result.record?.kind, "host_operation");
  assert.deepEqual(result.record.attempt, moduleRef);
  assert.equal(
    (await attempt.settle({ cleanup: "confirmed", outcome: "completed" }))
      .status,
    "settled",
  );
  const terminal = JSON.parse(fs.readFileSync(file, "utf8"));
  assert.deepEqual(terminal.attempt, stored);
  assert.equal(terminal.record.phase, "terminal");
  assert.equal(terminal.record.cleanup, "confirmed");
  assert.equal(
    fs.existsSync(path.join(area, "coordinator", terminal.record.operationId)),
    false,
  );
  assert.deepEqual(fs.readdirSync(path.join(area, "lock")), []);
});

test("分割WorkのHost部分作成失敗は回収の成否を区別する", async (t) => {
  for (const cleanupFails of [false, true]) {
    await t.test(
      cleanupFails ? "回収不明なら元の参照を保持" : "回収済みなら失敗を確定",
      async (s) => {
        const { area, input, access, attempt, signal, revoke, restore } =
          await preparedWorkHost(s);
        const hostParent = path.join(area, "coordinator");
        const recovery = path.join(area, "recovery");
        const lock = path.join(area, "lock");
        const { directory, name } = attempt.launch.reference;
        const dispatchLock = path.join(directory, name);
        const mkdir = fs.mkdirSync;
        const remove = fs.rmSync;
        let ownedRoot: string | undefined;
        function identity(target: string) {
          const observed = fs.lstatSync(target, { bigint: true });
          assert.equal(observed.isDirectory(), true);
          return [observed.dev, observed.ino, observed.birthtimeNs];
        }
        let partialIdentity: bigint[][] | undefined;
        const creationFault = s.mock.method(
          fs,
          "mkdirSync",
          (...args: Parameters<typeof mkdir>) => {
            const target = args[0];
            if (
              typeof target === "string" &&
              path.dirname(target) === hostParent
            )
              ownedRoot = target;
            if (ownedRoot && target === path.join(ownedRoot, "provider-home")) {
              assert.deepEqual(fs.readdirSync(ownedRoot), ["workspace"]);
              partialIdentity = [
                identity(ownedRoot),
                identity(path.join(ownedRoot, "workspace")),
              ];
              throw Error("fixture_work_host_partial_creation");
            }
            return Reflect.apply(mkdir, fs, args);
          },
        );
        let cleanupAttempts = 0;
        const cleanupFault = s.mock.method(
          fs,
          "rmSync",
          (...args: Parameters<typeof remove>) => {
            if (ownedRoot && args[0] === ownedRoot) {
              cleanupAttempts++;
              if (cleanupFails)
                throw Error("fixture_work_host_partial_cleanup");
            }
            return Reflect.apply(remove, fs, args);
          },
        );
        const opened = (() => {
          try {
            return attempt.openHost(signal);
          } finally {
            cleanupFault.mock.restore();
            creationFault.mock.restore();
          }
        })();
        assert.ok(partialIdentity);
        assert.equal(cleanupAttempts, 1);
        const capturedRoot = ownedRoot;
        assert.ok(capturedRoot);
        const recoveryId = `host-operation.${path.basename(capturedRoot)}`;
        const published = fs.readdirSync(recovery);
        assert.deepEqual(
          published.filter((entry) => entry.startsWith("host-operation.")),
          [`${recoveryId}.json`],
        );
        assert.equal(
          published.some((entry) => entry.startsWith("docker-task.")),
          false,
        );
        const record = JSON.parse(
          fs.readFileSync(path.join(recovery, `${recoveryId}.json`), "utf8"),
        );
        assert.equal(record.record.recoveryId, recoveryId);
        assert.deepEqual(record.attempt, {
          ...attempt.item,
          workspaceId: attempt.workspaceId,
          launchGeneration: attempt.launch.reference.generation,
        });
        assert.equal(attempt.prepareExecutionMount().status, "blocked");
        assert.equal(fs.existsSync(dispatchLock), true);
        if (!cleanupFails) {
          assert.deepEqual(opened, {
            status: "blocked",
            reason: "work_host_creation_failed",
          });
          assert.equal(attempt.observeHostRecoveryId(), null);
          assert.throws(() => fs.lstatSync(capturedRoot), { code: "ENOENT" });
          assert.equal(record.record.phase, "terminal");
          assert.equal(record.record.cleanup, "confirmed");
          assert.equal(
            (await attempt.settle({ cleanup: "confirmed", outcome: "failed" }))
              .status,
            "settled",
          );
          assert.deepEqual(fs.readdirSync(lock), []);
          const outcome = readAuthorizedWorkAttempt(
            access,
            attempt.item.taskId,
            attempt.item.attemptId,
          );
          assert.equal(outcome.status, "available");
          assert.equal(outcome.value.state, "terminal");
          assert.equal(outcome.value.outcome, "failed");
        } else {
          assert.equal(opened.status, "unconfirmed");
          assert.equal(opened.settlement.status, "unconfirmed");
          assert.equal(opened.recoveryId, recoveryId);
          assert.equal(record.record.phase, "preparing");
          assert.notEqual(record.record.cleanup, "confirmed");
          assert.deepEqual(
            [
              identity(capturedRoot),
              identity(path.join(capturedRoot, "workspace")),
            ],
            partialIdentity,
          );
          const physical = attempt.observeHostUncertainty()?.physical;
          assert.ok(physical);
          assert.equal(
            JSON.parse(
              fs.readFileSync(
                path.join(physical.directory, physical.name),
                "utf8",
              ),
            ).generation,
            physical.generation,
          );
          revoke();
          assert.equal(attempt.observeHostRecoveryId(), null);
          assert.equal(attempt.observeHostUncertainty(), null);
          restore();
          assert.equal(attempt.observeHostRecoveryId(), recoveryId);
          assert.equal(
            readRecovery({ recoveryId }, { rootCapability: input.root }, signal)
              .record?.kind,
            "host_operation",
          );
          const task = JSON.parse(
            fs.readFileSync(
              path.join(area, "works", "tasks", `${attempt.item.taskId}.json`),
              "utf8",
            ),
          );
          assert.equal(task.attempts[0].state, "dispatching");
        }
      },
    );
  }
});

test("分割WorkのHost回収が止まれば完了を保存せず元のWorkspace実行枠と回復IDを残す", async (t) => {
  const { area, access, attempt, signal } = await preparedWorkHost(t);
  const opened = attempt.openHost(signal);
  assert.equal(opened.status, "opened");
  assert.ok(opened.recoveryId);
  const recoveryFile = path.join(area, "recovery", `${opened.recoveryId}.json`);
  const before = JSON.parse(fs.readFileSync(recoveryFile, "utf8"));
  const ownedRoot = path.join(area, "coordinator", before.record.operationId);
  const remove = fs.rmSync;
  const fault = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      if (args[0] === ownedRoot)
        throw Error("fixture_work_host_cleanup_failed");
      return remove(...args);
    },
  );
  try {
    const settlement = await attempt.settle({
      cleanup: "confirmed",
      outcome: "completed",
    });
    assert.equal(settlement.status, "unconfirmed");
  } finally {
    fault.mock.restore();
  }
  assert.equal(attempt.observeHostRecoveryId(), opened.recoveryId);
  assert.equal(fs.existsSync(ownedRoot), true);
  const retained = JSON.parse(fs.readFileSync(recoveryFile, "utf8"));
  assert.deepEqual(retained.attempt, before.attempt);
  assert.notEqual(retained.record.cleanup, "confirmed");
  assert.equal(
    fs.existsSync(
      path.join(
        attempt.launch.reference.directory,
        attempt.launch.reference.name,
      ),
    ),
    true,
  );
  assert.equal(
    (await prepareWorkspaceWorkAttempt(access, attempt.workspaceId)).status,
    "blocked",
  );
  const task = JSON.parse(
    fs.readFileSync(
      path.join(area, "works", "tasks", `${attempt.item.taskId}.json`),
      "utf8",
    ),
  );
  assert.equal(task.attempts[0].state, "dispatching");
});

test("分割WorkのHost意図を確定できなければ資源を作らず元の回復IDを保持する", async (t) => {
  const { area, root, attempt, signal, revoke, restore } =
    await preparedWorkHost(t);
  const recovery = path.join(area, "recovery");
  const rename = fs.renameSync;
  const fault = t.mock.method(
    fs,
    "renameSync",
    (...args: Parameters<typeof rename>) => {
      const destination = args[1];
      if (
        typeof destination === "string" &&
        path.dirname(destination) === recovery &&
        path.basename(destination).startsWith("host-operation.")
      ) {
        throw Error("fixture_work_host_publication_failed");
      }
      return rename(...args);
    },
  );
  const opened = (() => {
    try {
      return attempt.openHost(signal);
    } finally {
      fault.mock.restore();
    }
  })();
  assert.equal(opened.status, "unconfirmed");
  assert.equal(opened.settlement.status, "unconfirmed");
  assert.ok(opened.recoveryId);
  const pending = path.join(recovery, `${opened.recoveryId}.json.pending`);
  assert.deepEqual(JSON.parse(fs.readFileSync(pending, "utf8")).attempt, {
    ...attempt.item,
    workspaceId: attempt.workspaceId,
    launchGeneration: attempt.launch.reference.generation,
  });
  assert.equal(fs.existsSync(path.join(area, "coordinator")), false);
  assert.equal(attempt.observeHostUncertainty()?.recoveryId, opened.recoveryId);
  revoke();
  assert.equal(attempt.observeHostRecoveryId(), null);
  assert.equal(attempt.observeHostUncertainty(), null);
  restore();
  assert.equal(attempt.observeHostRecoveryId(), opened.recoveryId);
  const moved = `${root}.moved`;
  fs.renameSync(root, moved);
  try {
    fs.mkdirSync(root);
    try {
      execFileSync("git", ["init", "-q"], { cwd: root, windowsHide: true });
      assert.equal(getRepository(root).status, "completed");
      assert.equal(attempt.observeHostRecoveryId(), null);
      assert.equal(attempt.observeHostUncertainty(), null);
    } finally {
      fs.rmSync(path.join(root, ".git"), { recursive: true });
      fs.rmdirSync(root);
    }
  } finally {
    fs.renameSync(moved, root);
  }
  assert.equal(
    (await attempt.settle({ cleanup: "confirmed", outcome: "completed" }))
      .status,
    "blocked",
  );
});

test("分割Host記録は実ディレクトリの作成前から回収後まで同じ回復IDで更新される", (t) => {
  const { area, input } = workHostFixture(t);
  const recovery = path.join(area, "recovery");
  const parent = path.join(area, "coordinator");
  assert.throws(
    () =>
      createOwnedOperationDirectories({
        ...input,
        workAttempt: {
          taskId: "fixture-task",
          attemptId: "fixture-attempt",
          workspaceId: "direct",
          launchGeneration: "fixture-launch",
        },
      }),
    /work_host_operation_not_bound/u,
  );
  assert.deepEqual(fs.readdirSync(recovery), []);
  assert.equal(fs.existsSync(parent), false);
  const mkdir = fs.mkdirSync;
  let verified = false;
  const hook = t.mock.method(
    fs,
    "mkdirSync",
    (...args: Parameters<typeof mkdir>) => {
      if (typeof args[0] === "string" && path.dirname(args[0]) === parent) {
        const [published] = fs
          .readdirSync(recovery)
          .filter((file) => /^host-operation\..*\.json$/u.test(file));
        assert.ok(published);
        const saved = JSON.parse(
          fs.readFileSync(path.join(recovery, published), "utf8"),
        );
        assert.equal(saved.revision, 1);
        assert.equal(saved.record.phase, "preparing");
        assert.equal(saved.record.rootIdentity, null);
        assert.equal(saved.record.operationId, path.basename(args[0]));
        verified = true;
      }
      return Reflect.apply(mkdir, fs, args);
    },
  );
  const owned = (() => {
    try {
      return createOwnedOperationDirectories(input);
    } finally {
      hook.mock.restore();
    }
  })();
  assert.equal(verified, true);
  const file = path.join(recovery, `${owned.hostRecoveryId}.json`);
  const active = JSON.parse(fs.readFileSync(file, "utf8"));
  assert.equal(active.record.recoveryId, owned.hostRecoveryId);
  assert.equal(active.record.phase, "active");
  const observe = () => {
    assert.ok(owned.hostRecoveryId);
    const result = readRecovery(
      { recoveryId: owned.hostRecoveryId },
      { rootCapability: input.root },
      new AbortController().signal,
    );
    assert.equal(result.observationState, "recorded");
    assert.equal(result.record?.kind, "host_operation");
    return result.record.phase;
  };
  assert.equal(observe(), "active");
  assert.equal(Object.keys(active.record.childIdentities).length, 6);
  assert.equal(
    verifyOwnedOperationCleanupOutcome(
      cleanupOwnedOperationDirectories(owned),
      owned,
    ),
    "completed",
  );
  assert.equal(fs.existsSync(owned.root), false);
  const completed = JSON.parse(fs.readFileSync(file, "utf8"));
  assert.equal(completed.record.recoveryId, owned.hostRecoveryId);
  assert.equal(completed.record.phase, "terminal");
  assert.equal(completed.record.cleanup, "confirmed");
  assert.equal(observe(), "terminal");
  assert.ok(completed.revision > active.revision);
  assert.deepEqual(fs.readdirSync(path.join(area, "lock")), []);
});

/** 作成前に拒否された場合と、発行済みIntentを処置なしで閉じた場合を区別する。 @trace ERB-IT-003 */
test("分割Hostは作成前の拒否・取消と作成不能を資源なしで閉じる", async (t) => {
  for (const mode of [
    "invalid_repository",
    "revoked_before_intent",
    "cancelled_before_intent",
    "cancelled_after_intent",
    "mkdir_refused",
  ] as const) {
    await t.test(mode, (s) => {
      const { area, input, revoke } = workHostFixture(s);
      const recovery = path.join(area, "recovery");
      const lock = path.join(area, "lock");
      const parent = path.join(area, "coordinator");
      const originalLocks = fs.readdirSync(lock).sort();
      const controller = new AbortController();
      const mkdir = fs.mkdirSync;
      const rename = fs.renameSync;
      const publications: string[] = [];
      let attemptedRoot: string | undefined;
      let mkdirCalls = 0;
      const write = s.mock.method(
        fs,
        "renameSync",
        (source: fs.PathLike, target: fs.PathLike) => {
          const isRecord =
            typeof target === "string" &&
            path.dirname(target) === recovery &&
            /^host-operation\.OP-[0-9]+\.json$/u.test(path.basename(target));
          rename(source, target);
          if (!isRecord) return;
          publications.push(target);
          if (mode === "cancelled_after_intent" && publications.length === 1)
            controller.abort();
        },
      );
      const create = s.mock.method(
        fs,
        "mkdirSync",
        (...args: Parameters<typeof mkdir>) => {
          const target = args[0];
          if (typeof target === "string" && path.dirname(target) === parent) {
            mkdirCalls++;
            attemptedRoot = target;
            if (mode === "mkdir_refused")
              throw Object.assign(Error("fixture_host_mkdir_refused"), {
                code: "EACCES",
              });
          }
          return Reflect.apply(mkdir, fs, args);
        },
      );
      if (mode === "revoked_before_intent") revoke();
      if (mode === "cancelled_before_intent") controller.abort();
      const reachedIntent =
        mode === "cancelled_after_intent" || mode === "mkdir_refused";
      try {
        assert.throws(
          () =>
            createOwnedOperationDirectories({
              ...input,
              root:
                mode === "invalid_repository"
                  ? (path.dirname(area) as unknown as typeof input.root)
                  : input.root,
              signal: controller.signal,
            }),
          (error: unknown) => {
            assert.ok(error instanceof Error);
            if (mode === "invalid_repository") {
              assert.equal(
                error.message,
                "owned_operation_repository_required",
              );
              return true;
            }
            if (!reachedIntent) {
              assert.equal(
                error.message,
                "owned_operation_creation_cancelled_or_unavailable",
              );
              return true;
            }
            assert.deepEqual(
              classifyOwnedOperationDirectoryCreationFailure(error),
              {
                cleanupConfirmed: true,
                manualRecoveryRequired: false,
                hostRecoveryId: null,
              },
            );
            return true;
          },
        );
      } finally {
        write.mock.restore();
        create.mock.restore();
      }
      assert.equal(mkdirCalls, mode === "mkdir_refused" ? 1 : 0);
      assert.deepEqual(fs.readdirSync(lock).sort(), originalLocks);
      if (!reachedIntent) {
        assert.deepEqual(publications, []);
        assert.deepEqual(fs.readdirSync(recovery), []);
        assert.throws(() => fs.lstatSync(parent), { code: "ENOENT" });
        return;
      }
      const [published] = publications;
      assert.ok(published);
      assert.deepEqual(publications, [published, published]);
      const { record } = JSON.parse(fs.readFileSync(published, "utf8"));
      assert.equal(record.recoveryId, `host-operation.${record.operationId}`);
      assert.equal(record.phase, "terminal");
      assert.equal(record.cleanup, "confirmed");
      assert.equal(record.rootIdentity, null);
      assert.deepEqual(record.childIdentities, {});
      assert.deepEqual(fs.readdirSync(recovery), [`${record.recoveryId}.json`]);
      const candidate = path.join(parent, record.operationId);
      if (mode === "mkdir_refused") assert.equal(attemptedRoot, candidate);
      assert.throws(() => fs.lstatSync(candidate), { code: "ENOENT" });
    });
  }
});

test("分割Hostの開始記録の確定中に認可が切れたら元の回復IDを保全しHostを作らない", (t) => {
  const { area, input, revoke, restore } = workHostFixture(t);
  const recovery = path.join(area, "recovery");
  const rename = fs.renameSync;
  const hook = t.mock.method(
    fs,
    "renameSync",
    (...args: Parameters<typeof rename>) => {
      rename(...args);
      if (typeof args[1] === "string" && path.dirname(args[1]) === recovery)
        revoke();
    },
  );
  let exact: string | null = null;
  try {
    assert.throws(
      () => createOwnedOperationDirectories(input),
      (error) => {
        const failure = classifyOwnedOperationDirectoryCreationFailure(error);
        assert.ok(failure);
        assert.equal(failure.cleanupConfirmed, false);
        assert.equal(failure.manualRecoveryRequired, true);
        exact = failure.hostRecoveryId;
        assert.ok(exact);
        assert.equal(observeWorkHostFailure(input, error), null);
        restore();
        const evidence = observeWorkHostFailure(input, error);
        assert.equal(evidence?.recoveryId, exact);
        assert.equal(evidence?.record?.publication, "unconfirmed");
        return true;
      },
    );
  } finally {
    hook.mock.restore();
  }
  assert.deepEqual(fs.readdirSync(recovery), [`${exact}.json`]);
  assert.equal(fs.existsSync(path.join(area, "coordinator")), false);
  assert.deepEqual(fs.readdirSync(path.join(area, "lock")), []);
});

test("分割Hostの開始記録ロックを解放できなければ、元の記録とロックを残しHostを作らない", (t) => {
  const { area, input } = workHostFixture(t);
  const lock = path.join(area, "lock");
  const recovery = path.join(area, "recovery");
  const remove = fs.rmSync;
  let retained: string | undefined;
  const hook = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      const target = args[0];
      if (
        typeof target === "string" &&
        path.dirname(target) === lock &&
        path.basename(target).startsWith("execution-model.host-record.")
      ) {
        retained = target;
        throw Error("fixture_host_record_lock_release_failed");
      }
      return remove(...args);
    },
  );
  let exact: string | null = null;
  let generation: string | undefined;
  try {
    assert.throws(
      () => createOwnedOperationDirectories(input),
      (error) => {
        const failure = classifyOwnedOperationDirectoryCreationFailure(error);
        assert.ok(failure);
        assert.equal(failure.cleanupConfirmed, false);
        exact = failure.hostRecoveryId;
        assert.ok(exact);
        const evidence = observeWorkHostFailure(input, error);
        assert.equal(evidence?.recoveryId, exact);
        assert.equal(evidence?.record?.publication, "confirmed");
        generation = evidence?.record?.lockReference?.generation;
        assert.ok(generation);
        return true;
      },
    );
  } finally {
    hook.mock.restore();
  }
  assert.ok(retained);
  assert.equal(
    JSON.parse(fs.readFileSync(retained, "utf8")).generation,
    generation,
  );
  assert.deepEqual(fs.readdirSync(recovery), [`${exact}.json`]);
  assert.equal(fs.existsSync(path.join(area, "coordinator")), false);
});

test("分割Hostの物理ロック解放不明では元世代を内部に保持する", (t) => {
  // 物理解放不明は本番と同じくProcessを再利用不可にするので、試験も分離する。
  const childKey = "CRDD_TEST_SPLIT_HOST_PHYSICAL_LOCK";
  if (process.env[childKey] !== "1") {
    const env: NodeJS.ProcessEnv = { ...process.env, [childKey]: "1" };
    delete env.NODE_TEST_CONTEXT;
    const child = spawnSync(
      process.execPath,
      [
        "--experimental-test-module-mocks",
        "--test",
        "--test-reporter=spec",
        "--test-name-pattern=^分割Hostの物理ロック解放不明",
        fileURLToPath(import.meta.url),
      ],
      {
        env,
        encoding: "utf8",
        windowsHide: true,
        timeout: 30_000,
      },
    );
    assert.ifError(child.error);
    assert.equal(child.status, 0, child.stdout + child.stderr);
    assert.match(child.stdout, /pass 1/u);
    return;
  }
  const { area, input, revoke } = workHostFixture(t);
  const other = workHostFixture(t);
  const owned = createOwnedOperationDirectories(input);
  const lock = path.join(area, "lock");
  const remove = fs.rmSync;
  let retained: string | undefined;
  const fault = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      const target = args[0];
      if (
        typeof target === "string" &&
        path.dirname(target) === lock &&
        path.basename(target).startsWith("coordinator.host-operation.")
      ) {
        retained = target;
        throw Error("fixture_physical_lock_release_failed");
      }
      return remove(...args);
    },
  );
  try {
    assert.throws(
      () => cleanupOwnedOperationDirectories(owned),
      (error) => {
        const evidence = observeWorkHostFailure(input, error);
        assert.equal(evidence?.recoveryId, owned.hostRecoveryId);
        assert.equal(evidence?.record, null);
        assert.ok(retained);
        assert.equal(
          evidence?.physical?.generation,
          JSON.parse(fs.readFileSync(retained, "utf8")).generation,
        );
        assert.equal(observeWorkHostFailure(other.input, error), null);
        revoke();
        assert.equal(observeWorkHostFailure(input, error), null);
        return true;
      },
    );
  } finally {
    fault.mock.restore();
  }
});

function workDockerPlan(
  owned: Pick<
    ReturnType<typeof createOwnedOperationDirectories>,
    "hostRecoveryId"
  >,
): Parameters<typeof registerWorkDockerStart>[0] {
  assert.ok(owned.hostRecoveryId);
  const { identity } = createResourceOperationFixture();
  return {
    provider: "claude",
    consumer: "coordinator",
    operationId: owned.hostRecoveryId.slice("host-operation.".length),
    executionSelection: executionSelection("executor", {
      provider: "claude",
      model: "opus",
      effort: "low",
    }),
    taskAttempt: 0,
    stableLogicalHomeBindingHash: identity.stableLogicalHomeBindingHash,
    providerHomeIdentityHash: identity.providerHomeIdentityHash,
    authContainerName: "fixture-auth",
    providerContainerName: "fixture-provider",
    proxyContainerName: "fixture-proxy",
    internalNetworkName: "fixture-internal",
    egressNetworkName: "fixture-egress",
    ownershipLabel: identity.ownershipLabel,
    providerImageDigest: `sha256:${"a".repeat(64)}`,
    proxyImageDigest: `sha256:${"b".repeat(64)}`,
    operationMode: "isolated_task",
    workspaceMountMode: "read_write",
  };
}

function prepareTestWorkDocker(
  attempt: Awaited<ReturnType<typeof preparedWorkHost>>["attempt"],
  area: string,
) {
  return attempt.prepareTaskDocker(
    executionSelection("executor", {
      provider: "claude",
      model: "opus",
      effort: "low",
    }),
    {
      provider: "claude",
      providerHomeSourcePath: path.join(area, "fixture-home"),
      providerHomeIdentityHash: "a".repeat(64),
      stableLogicalHomeBindingHash: "d".repeat(64),
    },
  );
}

function readFixtureWorkDockerIdentity(area: string, recoveryId?: string) {
  const root = path.join(area, "recovery");
  const file = fs
    .readdirSync(root)
    .find(
      (name) =>
        name.startsWith("docker-task.") &&
        name.endsWith(".json") &&
        (!recoveryId ||
          JSON.parse(fs.readFileSync(path.join(root, name), "utf8")).operation
            .recoveryId === recoveryId),
    );
  assert.ok(file);
  return JSON.parse(
    JSON.parse(fs.readFileSync(path.join(root, file), "utf8")).operation
      .identityJson,
  ) as {
    operationId: string;
    operationNonce: string;
    ownershipLabel: string;
    stableLogicalHomeBindingHash: string;
  };
}

/** 分割試行が、現在の段階の解放と元のレビューからだけ完了することを確認する。 @trace ERB-IT-014 */
test("分割試行の古い段階の解放では後続レビューを確定できない", async (t) => {
  await verifyWorkReviewStages(t, 0);
});

test("分割試行は同じ試行IDのまま元の指摘を2周是正する", async (t) => {
  await verifyWorkReviewStages(t, 2);
});

test("最終レビュー要約に機密があれば前周の本文も保存しない", async (t) => {
  await verifyWorkReviewStages(t, 2, { omitReviewSummaryAt: 2 });
});

test("次の編集段階の取消後は古いレビュー本文を復活させずに終端する", async (t) => {
  await verifyWorkReviewStages(t, 2, { cancelNextEdit: true });
});

test("レビュー要約だけに機密があれば安全な所見で継続判断を公開する", async (t) => {
  await verifyWorkReviewStages(t, 2, {
    pauseFault: "after_rename",
    omitReviewSummaryAt: 1,
  });
});

test("分割試行は遮蔽ありの変更要求から是正へ進まない", async (t) => {
  await verifyWorkReviewStages(t, 1, { withheld: true });
});

test("上限で停止した分割試行は同じ継続判断を一度だけ公開する", async (t) => {
  await verifyWorkReviewStages(t, 2, { pauseFault: "after_rename" });
});

test("レビュー待ちの保存後に止まっても通常の判断要求が同じ設問を公開する", async (t) => {
  await verifyWorkReviewStages(t, 2, { pauseFault: "before_decision_open" });
});

test("Objective配下のレビュー待ちは調停の停止とWorkspaceの所有を維持する", async (t) => {
  await verifyWorkReviewStages(t, 2, {
    pauseFault: "before_rename",
    coordinated: true,
  });
});

test("実行枠の解放が未確定なら新しく実行枠を取れても継続判断を公開しない", async (t) => {
  await verifyWorkReviewStages(t, 2, { pauseFault: "after_unlock" });
});

test("レビューの停止判断は各保存中断から復帰し同じ試行だけを失敗にする", async (t) => {
  await verifyWorkReviewStages(t, 2, {
    pauseFault: "after_rename",
    coordinated: true,
    applyStop: true,
  });
});

test("レビュー継続は中断後も同じ判断と試行だけを次周へ再搬送する", async (t) => {
  await verifyWorkReviewStages(t, 2, {
    pauseFault: "after_rename",
    coordinated: true,
    applyResume: true,
  });
});

test("レビュー停止の最終確定で解放を失ったら元の判断とロック世代を保全する", async (t) => {
  await verifyWorkReviewStages(t, 2, {
    pauseFault: "after_rename",
    coordinated: true,
    applyStop: "unlock",
  });
});

test("レビュー停止の最終確定で認可も失ったら回復参照を公開せず保全する", async (t) => {
  await verifyWorkReviewStages(t, 2, {
    pauseFault: "after_rename",
    coordinated: true,
    applyStop: "unlock_revoked",
  });
});

async function verifyWorkReviewStages(
  t: test.TestContext,
  approvedRound: number,
  {
    withheld = false,
    pauseFault,
    coordinated = false,
    applyStop = false,
    applyResume = false,
    omitReviewSummaryAt,
    cancelNextEdit = false,
  }: {
    withheld?: boolean;
    pauseFault?:
      | "before_decision_open"
      | "before_rename"
      | "after_rename"
      | "after_unlock";
    coordinated?: boolean;
    applyStop?: boolean | "unlock" | "unlock_revoked";
    applyResume?: boolean;
    omitReviewSummaryAt?: number;
    cancelNextEdit?: boolean;
  } = {},
) {
  const { area, access, attempt, executionRoot, objectiveId, signal } =
    await preparedWorkHost(t, {
      policy: true,
      coordinated,
    });
  if (withheld) fs.writeFileSync(path.join(executionRoot, ".env"), "fixture\n");
  assert.equal(attempt.openHost(signal).status, "opened");
  assert.equal(attempt.prepareExecutionMount().status, "prepared");
  const selections = taskExecutionSelections("claude");
  const message = "受入条件の結果を確認できない";
  const summaryOf = (round: number) => `レビュー${round}周目の確認結果`;
  const sensitiveSummary = "-----BEGIN PRIVATE KEY----- fixture placeholder";
  const finding = {
    severity: "medium",
    path: "sample.txt",
    category: "acceptance_criterion_not_met",
    criterionNumber: 1,
    messageSha256: createHash("sha256").update(message).digest("hex"),
  } as const;
  const providerHome = (role: "executor" | "reviewer") => ({
    provider: selections[role].provider,
    providerHomeSourcePath: path.join(area, `fixture-${role}-home`),
    providerHomeIdentityHash: "a".repeat(64),
    stableLogicalHomeBindingHash: (role === "executor" ? "d" : "e").repeat(64),
  });
  const finishStage = (role: "executor" | "reviewer", round: number) => {
    const selection = selections[role];
    const registered = attempt.prepareTaskDocker(
      selection,
      providerHome(role),
      {
        round,
        ...(role === "executor" &&
          round === 0 && { initialSelections: selections }),
      },
    );
    assert.equal(registered.status, "recorded");
    const { recoveryId } = registered;
    const plan = readFixtureWorkDockerIdentity(area, recoveryId);
    const stage = attempt.bindDockerNotifications();
    assert.ok(stage);
    const { callbacks } = stage;
    const { snapshot, cleanup } = createResourceBookFixture(
      plan.ownershipLabel,
      "planned",
      dockerTaskResourceKeys,
    );
    callbacks.onCommandSubmitting("create_provider", { snapshot, cleanup });
    const key = "create_provider";
    const dockerId = "8".repeat(64);
    const resourceSnapshot = {
      resources: snapshot.resources.map((resource) =>
        resource.key === key
          ? {
              ...resource,
              request: "issued" as const,
              identity: { ...resource.identity, dockerId },
            }
          : resource,
      ),
    };
    callbacks.onResourceCreated(key, dockerId, {
      snapshot: resourceSnapshot,
      cleanup,
    });
    const before = Object.freeze({
      operationId: plan.operationId,
      recoveryId,
      resourceSnapshot,
      resources: resourceSnapshot.resources.map((resource) => ({
        key: resource.key,
        observation:
          resource.key === key
            ? ("absent" as const)
            : ("not_requested" as const),
      })),
      processTreeTerminationConfirmed: true,
      containersAbsent: true,
      networksAbsent: true,
      primaryFailure: null,
      homeLeaseReleased: false,
    });
    const home = acquireProviderHomeLock(
      plan.stableLogicalHomeBindingHash,
      path.join(area, "lock"),
    );
    assert.equal(home.status, "acquired");
    const release = prepareFixtureAttemptHomeRelease(
      before,
      home.lock,
      plan.stableLogicalHomeBindingHash,
      cancelNextEdit && role === "executor" && round === 1
        ? "cancelled"
        : "completed",
      role === "reviewer"
        ? round === approvedRound
          ? { decision: "approved", findingCount: 0, findingDiagnostics: [] }
          : {
              decision: "changes_requested",
              findingCount: 1,
              findingDiagnostics: [finding],
            }
        : null,
      role === "reviewer" && round < approvedRound
        ? [{ ...finding, message }]
        : null,
      role === "reviewer"
        ? round === omitReviewSummaryAt
          ? sensitiveSummary
          : summaryOf(round)
        : undefined,
    );
    callbacks.onResourcesClosed(before);
    const { after, completion } = release();
    callbacks.onCleanupCompleted(after);
    const proof = stage.finish(completion);
    assert.equal(proof.status, "stage_released");
    return { reference: proof.reference, callbacks };
  };
  const edit = finishStage("executor", 0);
  assert.equal(
    attempt.finishReviewedTask(edit.reference, "completed").status,
    "blocked",
  );
  assert.equal(
    attempt.prepareTaskDocker(
      { ...selections.reviewer, modelIdentifier: "replacement-model" },
      providerHome("reviewer"),
      { round: 0 },
    ).status,
    "blocked",
  );
  let review = finishStage("reviewer", 0);
  if (withheld) {
    assert.equal(
      attempt.prepareTaskDocker(selections.executor, providerHome("executor"), {
        round: 1,
      }).status,
      "blocked",
    );
    assert.equal(
      attempt.finishReviewedTask(review.reference, "paused").status,
      "blocked",
    );
    assert.equal(attempt.launch.assertLive(), true);
    assert.equal(
      attempt.finishReviewedTask(review.reference, "failed").status,
      "settled",
    );
    const task = JSON.parse(
      fs.readFileSync(
        path.join(area, "works", "tasks", `${attempt.item.taskId}.json`),
        "utf8",
      ),
    );
    assert.equal(task.attempts[0].outcome, "failed");
    assert.deepEqual(task.attempts[0].review, {
      decision: "changes_requested",
      findingCount: 1,
      roundCount: 0,
    });
    return;
  }
  for (let round = 1; round <= approvedRound; round++) {
    assert.equal(
      attempt.finishReviewedTask(review.reference, "completed").status,
      "blocked",
    );
    const edited = finishStage("executor", round);
    if (cancelNextEdit) {
      assert.equal(
        attempt.finishReviewedTask(edited.reference, "cancelled").status,
        "settled",
      );
      const read = readAuthorizedWorkAttemptDetail(
        access,
        attempt.item.taskId,
        attempt.item.attemptId,
      );
      assert.equal(read.status, "available");
      assert.equal("outcome" in read.value && read.value.outcome, "cancelled");
      assert.equal(Object.hasOwn(read.value, "reviewDetails"), false);
      return;
    }
    review = finishStage("reviewer", round);
    if (pauseFault) {
      const decide = path.join(area, "works", "decisions");
      const originalRemoval = fs.rmSync;
      const target = {
        ...attempt.item,
        workspaceId: attempt.workspaceId,
        launchGeneration: attempt.launch.reference.generation,
      };
      const question = "利用者が送信した照会用の文言";
      const request = (caller = access, basis = attempt.item) =>
        executeRepositoryWorkDecision(caller, {
          kind: "request",
          input: {
            kind: "continuation",
            target: { kind: "task", id: attempt.item.taskId },
            basis,
            question,
          },
        });
      if (pauseFault === "after_unlock") {
        const dispatchFile = path.join(
          area,
          "lock",
          attempt.launch.reference.name,
        );
        const loss = t.mock.method(
          fs,
          "rmSync",
          (...args: Parameters<typeof originalRemoval>) => {
            originalRemoval(...args);
            if (args[0] === dispatchFile)
              throw Error("fixture_dispatch_release_unconfirmed");
          },
        );
        try {
          assert.equal(
            attempt.finishReviewedTask(review.reference, "paused", 1).status,
            "unconfirmed",
          );
        } finally {
          loss.mock.restore();
        }
        assert.equal(fs.existsSync(dispatchFile), false);
        assert.ok(
          fs
            .readdirSync(path.join(area, "recovery"))
            .some((name) => name.startsWith("work-write.")),
        );
        assert.equal(
          publishPausedWorkReviewDecision(access, target, () => true).status,
          "blocked",
        );
        assert.equal(request().status, "blocked");
        assert.deepEqual(fs.readdirSync(decide), []);
        return;
      }
      const objectiveFile =
        objectiveId &&
        path.join(area, "works", "objectives", `${objectiveId}.json`);
      const runningObjective = objectiveFile
        ? fs.readFileSync(objectiveFile)
        : null;
      const rename = fs.renameSync;
      const open = fs.openSync;
      const faultBeforeOpen =
        pauseFault === "before_decision_open" &&
        t.mock.method(fs, "openSync", (...args: Parameters<typeof open>) => {
          if (args[1] === "wx" && path.dirname(String(args[0])) === decide)
            throw Error("fixture_stopped_before_publishing_decision");
          return open(...args);
        });
      const fault = t.mock.method(
        fs,
        "renameSync",
        (...args: Parameters<typeof rename>) => {
          if (
            pauseFault === "before_rename" &&
            path.dirname(String(args[1])) === decide
          )
            throw Error("fixture_decision_stopped_before_rename");
          rename(...args);
          if (path.dirname(String(args[1])) === decide)
            throw Error("fixture_decision_response_lost");
        },
      );
      try {
        const paused = attempt.finishReviewedTask(
          review.reference,
          "paused",
          1,
        );
        assert.equal(paused.status, "settled");
        assert.equal(paused.state, "paused");
        assert.equal(
          "decisionPublication" in paused && paused.decisionPublication,
          "unconfirmed",
        );
      } finally {
        fault.mock.restore();
        if (faultBeforeOpen) faultBeforeOpen.mock.restore();
      }
      assert.equal(attempt.launch.assertLive(), false);
      const taskFile = path.join(
        area,
        "works",
        "tasks",
        `${attempt.item.taskId}.json`,
      );
      const saved = JSON.parse(fs.readFileSync(taskFile, "utf8")).attempts[0];
      assert.equal(saved.state, "paused");
      assert.equal(saved.outcome, undefined);
      assert.equal(saved.review, undefined);
      assert.equal(saved.reviewWait.review.roundCount, 1);
      assert.equal(
        saved.reviewWait.reviewSummary,
        omitReviewSummaryAt === 1 ? undefined : summaryOf(1),
      );
      if (pauseFault === "before_rename" && objectiveFile && runningObjective) {
        // Taskだけ確定し、Objectiveと判断がrename前で止まった断面を再構成する。
        const paused = fs.readFileSync(objectiveFile);
        const pending = `${objectiveFile}.pending`;
        fs.writeFileSync(objectiveFile, runningObjective);
        fs.writeFileSync(pending, runningObjective, { flag: "wx" });
        assert.equal(
          publishPausedWorkReviewDecision(access, target, () => true).status,
          "unconfirmed",
        );
        assert.deepEqual(fs.readFileSync(objectiveFile), runningObjective);
        assert.deepEqual(fs.readFileSync(pending), runningObjective);
        assert.deepEqual(fs.readdirSync(decide), [
          `${saved.reviewWait.decisionId}.json.pending`,
        ]);
        fs.writeFileSync(pending, paused);
      }
      const publicationBefore = fs.readdirSync(decide);
      if (pauseFault === "before_decision_open")
        assert.deepEqual(publicationBefore, []);
      assert.equal(
        request({ ...access, principalId: "another-principal" }).status,
        "blocked",
      );
      assert.equal(
        request({ ...access, revalidate: () => false }).status,
        "blocked",
      );
      assert.equal(
        request(access, { ...attempt.item, attemptId: "unrelated-attempt" })
          .status,
        "blocked",
      );
      assert.deepEqual(fs.readdirSync(decide), publicationBefore);
      const observed = request();
      if (observed.status !== "created" && observed.status !== "saved")
        assert.fail(`予約済みの判断を公開できなかった: ${observed.status}`);
      assert.equal(
        observed.status,
        pauseFault === "after_rename" ? "saved" : "created",
      );
      assert.equal(observed.decision.id, saved.reviewWait.decisionId);
      assert.equal(observed.decision.kind, "continuation");
      assert.deepEqual(observed.decision.target, {
        kind: "task",
        id: attempt.item.taskId,
      });
      assert.match(
        observed.decision.question,
        /sample\.txt: 受入条件の結果を確認できない/u,
      );
      assert.equal(observed.decision.question.includes(question), false);
      assert.ok(!JSON.stringify(observed).includes(sensitiveSummary));
      assert.equal(fs.readdirSync(decide).length, 1);
      assert.equal(
        publishPausedWorkReviewDecision(
          { ...access, principalId: "another-principal" },
          target,
          () => true,
        ).status,
        "blocked",
      );
      assert.equal(
        publishPausedWorkReviewDecision(
          access,
          { ...target, launchGeneration: "different-launch" },
          () => true,
        ).status,
        "blocked",
      );
      assert.equal(
        readAuthorizedWorkDecision(access, observed.decision.id, "display")
          .status,
        "available",
      );
      assert.deepEqual(request(), {
        status: "saved",
        decision: observed.decision,
      });
      assert.equal(fs.readdirSync(decide).length, 1);
      assert.equal(
        admitAuthorizedWorkAttempt(access, {
          kind: "task",
          taskId: attempt.item.taskId,
          workspaceId: attempt.workspaceId,
        }).status,
        "blocked",
      );
      if (objectiveId) {
        const objectiveFile = path.join(
          area,
          "works",
          "objectives",
          `${objectiveId}.json`,
        );
        const pausedObjective = fs.readFileSync(objectiveFile, "utf8");
        assert.equal(JSON.parse(pausedObjective).state, "paused");
        assert.equal(
          setAuthorizedWorkObjectivePaused(access, objectiveId, false).status,
          "blocked",
        );
        assert.equal(fs.readFileSync(objectiveFile, "utf8"), pausedObjective);
        assert.equal(
          (await prepareWorkspaceWorkAttempt(access, attempt.workspaceId))
            .status,
          "blocked",
        );
      }
      if (applyResume) {
        const id = observed.decision.id;
        const queueFile = path.join(area, "workspaces", "direct", "queue.json");
        const decisionFile = path.join(decide, `${id}.json`);
        assert.equal(
          executeRepositoryWorkDecision(access, {
            kind: "answer",
            id,
            input: { selectedOption: "resume", comment: null },
          }).status,
          "saved",
        );
        const notifications: WorkDecisionResume[] = [];
        const apply = () =>
          executeRepositoryWorkDecision(
            access,
            { kind: "apply", id },
            {
              canQueue: true,
              onQueued: (receipt) => notifications.push(receipt),
            },
          );
        const objectiveFile = path.join(
          area,
          "works",
          "objectives",
          `${objectiveId}.json`,
        );
        const rename = fs.renameSync;
        for (const targetFile of [
          taskFile,
          objectiveFile,
          queueFile,
          decisionFile,
        ]) {
          let injected = false;
          const fault = t.mock.method(
            fs,
            "renameSync",
            (...args: Parameters<typeof rename>) => {
              if (args[1] === targetFile) {
                injected = true;
                throw Error("fixture_review_resume_rename");
              }
              rename(...args);
            },
          );
          try {
            const uncertain = apply();
            assert.equal(
              uncertain.status,
              "unconfirmed",
              `${targetFile}: ${JSON.stringify(uncertain)}`,
            );
          } finally {
            fault.mock.restore();
          }
          assert.equal(injected, true);
          assert.ok(fs.existsSync(`${targetFile}.pending`));
          assert.deepEqual(notifications, []);
        }
        assert.equal(apply().status, "applied");
        assert.equal(apply().status, "applied");
        assert.equal(notifications.length, 2);
        const receipt = notifications[0];
        assert.ok(receipt?.coordination && receipt.reviewDecisionId);
        assert.deepEqual(receipt, notifications[1]);
        assert.deepEqual(JSON.parse(fs.readFileSync(queueFile, "utf8")), [
          attempt.item,
        ]);
        const dispatch = (reviewDecisionId?: string) =>
          prepareAuthorizedWorkHandoff(
            { ...access, confirmWorkspace: () => true },
            receipt.workspaceId,
            attempt.item,
            receipt.coordination,
            undefined,
            receipt.previousLaunchGeneration,
            reviewDecisionId,
          );
        assert.equal((await dispatch()).status, "blocked");
        assert.equal(
          (await dispatch("10000000-0000-4000-8000-000000000000")).status,
          "blocked",
        );
        assert.ok(objectiveId);
        assert.equal(
          setAuthorizedWorkObjectivePaused(access, objectiveId, true).status,
          "saved",
        );
        assert.equal(
          (await dispatch(receipt.reviewDecisionId)).status,
          "blocked",
        );
        assert.equal(apply().status, "applied");
        assert.equal(
          (await dispatch(receipt.reviewDecisionId)).status,
          "blocked",
        );
        assert.equal(
          setAuthorizedWorkObjectivePaused(access, objectiveId, false).status,
          "saved",
        );
        const resumed = await dispatch(receipt.reviewDecisionId);
        assert.equal(resumed.status, "prepared");
        assert.equal(resumed.reviewResume?.nextRound, 2);
        assert.equal(resumed.reviewResume?.roundLimit, 1);
        assert.deepEqual(resumed.reviewResume?.selections, selections);
        assert.deepEqual(resumed.reviewResume?.findings, [
          { ...finding, message },
        ]);
        assert.notEqual(
          resumed.launch.reference.generation,
          receipt.previousLaunchGeneration,
        );
        assert.equal(apply().status, "applied");
        assert.equal(notifications.length, 3);
        assert.equal(
          resumed.bindCleanup(() => true)?.settleBeforeHost("cancelled").result
            .status,
          "settled",
        );
        return;
      }
      if (applyStop) {
        const id = observed.decision.id;
        const decisionFile = path.join(decide, `${id}.json`);
        const readState = (file: string) =>
          JSON.parse(fs.readFileSync(file, "utf8"));
        assert.equal(
          executeRepositoryWorkDecision(access, {
            kind: "answer",
            id,
            input: { selectedOption: "cancel", comment: null },
          }).status,
          "saved",
        );
        const queueFile = path.join(area, "workspaces", "direct", "queue.json");
        const beforeQueue = fs.readFileSync(queueFile);
        let decisionCurrent = true;
        const decisionAccess = {
          ...access,
          revalidate: () => decisionCurrent && access.revalidate(),
        };
        const finishStop = () =>
          executeRepositoryWorkDecision(
            decisionAccess,
            { kind: "apply", id },
            {
              canQueue: false,
              onQueued: () => assert.fail("停止で試行を起動してはならない"),
            },
          );
        if (applyStop === "unlock" || applyStop === "unlock_revoked") {
          const originalRemoval = fs.rmSync;
          const originalRename = fs.renameSync;
          const originalOpen = fs.openSync;
          let coldDecision: Buffer | undefined;
          let restoredUnderLock = false;
          const replaceColdRead = t.mock.method(
            fs,
            "renameSync",
            (...args: Parameters<typeof originalRename>) => {
              originalRename(...args);
              if (applyStop !== "unlock_revoked" || args[1] !== taskFile)
                return;
              coldDecision = fs.readFileSync(decisionFile);
              const applying = JSON.parse(coldDecision.toString("utf8"));
              fs.writeFileSync(
                decisionFile,
                `${JSON.stringify({ ...applying, basis: { ...applying.basis, attemptId: "other-attempt" } }, null, 2)}\n`,
              );
            },
          );
          const restoreBeforeLock = t.mock.method(
            fs,
            "openSync",
            (...args: Parameters<typeof originalOpen>) => {
              if (
                coldDecision &&
                typeof args[0] === "string" &&
                args[1] === "wx+" &&
                path.basename(args[0]).startsWith("execution-model.objective.")
              ) {
                fs.writeFileSync(decisionFile, coldDecision);
                coldDecision = undefined;
                restoredUnderLock = true;
              }
              return originalOpen(...args);
            },
          );
          let generation: string | undefined;
          const injection = t.mock.method(
            fs,
            "rmSync",
            (...args: Parameters<typeof originalRemoval>) => {
              if (
                !generation &&
                typeof args[0] === "string" &&
                path
                  .basename(args[0])
                  .startsWith("execution-model.objective.") &&
                readState(decisionFile).status === "applied"
              ) {
                generation = readState(args[0]).generation;
                if (applyStop === "unlock_revoked") decisionCurrent = false;
                throw Error("fixture_applied_decision_unlock_unconfirmed");
              }
              return originalRemoval(...args);
            },
          );
          const result = (() => {
            try {
              return finishStop();
            } finally {
              injection.mock.restore();
              restoreBeforeLock.mock.restore();
              replaceColdRead.mock.restore();
            }
          })();
          assert.equal(result.status, "unconfirmed");
          assert.ok(generation);
          const recoveryDirectory = path.join(area, "recovery");
          const names = fs
            .readdirSync(recoveryDirectory)
            .filter((name) => name.startsWith("work-write."));
          assert.equal(names.length, 1);
          const [recoveryFile] = names;
          assert.ok(recoveryFile);
          const recoveryId = path.basename(recoveryFile, ".json");
          if (applyStop === "unlock_revoked") {
            assert.equal(restoredUnderLock, true);
            assert.deepEqual(result, { status: "unconfirmed" });
            assert.equal(
              readWorkWriteRecovery(
                { ...decisionAccess, purpose: "recovery" },
                recoveryId,
              ).status,
              "unconfirmed",
            );
            decisionCurrent = true;
          } else
            assert.equal(
              "recoveryId" in result && result.recoveryId,
              recoveryId,
            );
          assert.equal(
            readWorkWriteRecovery(
              { ...decisionAccess, purpose: "recovery" },
              recoveryId,
            ).status,
            "recorded",
          );
          const retained = readState(
            path.join(recoveryDirectory, recoveryFile),
          );
          assert.equal(retained.source.decisionApplicationId, id);
          assert.equal(retained.source.attemptId, attempt.item.attemptId);
          assert.ok(
            retained.locks.some(
              (item: { generation: string }) => item.generation === generation,
            ),
          );
          assert.deepEqual(fs.readFileSync(queueFile), beforeQueue);
          return;
        }
        const interrupted = (file: string, stateKey: string, state: string) => {
          const originalRename = fs.renameSync;
          let hit = false;
          const injection = t.mock.method(
            fs,
            "renameSync",
            (...args: Parameters<typeof originalRename>) => {
              if (
                args[1] === file &&
                (file === taskFile ||
                  readState(`${file}.pending`)[stateKey] === state)
              ) {
                hit = true;
                throw Error("fixture_review_stop_publication_interrupted");
              }
              originalRename(...args);
            },
          );
          try {
            assert.equal(finishStop().status, "unconfirmed");
          } finally {
            injection.mock.restore();
          }
          assert.equal(hit, true);
          assert.ok(fs.existsSync(`${file}.pending`));
        };
        interrupted(decisionFile, "status", "applying");
        assert.equal(readState(decisionFile).status, "answered");
        assert.equal(readState(taskFile).attempts[0].state, "paused");
        interrupted(taskFile, "state", "terminal");
        assert.equal(readState(decisionFile).applicationId, id);
        assert.equal(readState(taskFile).attempts[0].state, "paused");
        interrupted(decisionFile, "status", "applied");
        assert.equal(readState(decisionFile).status, "applying");
        const terminal = readState(taskFile).attempts[0];
        assert.equal(terminal.id, attempt.item.attemptId);
        assert.equal(terminal.outcome, "failed");
        assert.deepEqual(terminal.review, {
          decision: "changes_requested",
          findingCount: 1,
          roundCount: 1,
        });
        assert.equal(terminal.reviewWait, undefined);
        assert.equal(terminal.reviewStop.decisionId, id);
        const decisionPending = `${decisionFile}.pending`;
        const savedPending = fs.readFileSync(decisionPending);
        fs.unlinkSync(decisionPending);
        fs.copyFileSync(
          taskFile,
          `${taskFile}.pending`,
          fs.constants.COPYFILE_EXCL,
        );
        try {
          // 次のTask書込みが観測不能でも、確定済みの元停止を別結果として扱わない。
          assert.equal(finishStop().status, "unconfirmed");
          assert.equal(readState(decisionFile).status, "applying");
          assert.equal(readState(decisionFile).applicationId, id);
        } finally {
          fs.unlinkSync(`${taskFile}.pending`);
          fs.writeFileSync(decisionPending, savedPending, { flag: "wx" });
        }
        const lock = acquireLock({
          directory: path.join(area, "lock"),
          name: attempt.launch.reference.name,
          identity: "fixture-stop-contention",
        });
        assert.equal(lock.status, "acquired");
        try {
          assert.equal(finishStop().status, "blocked");
          assert.equal(readState(decisionFile).status, "applying");
          assert.equal(readState(decisionFile).applicationId, id);
        } finally {
          assert.equal(lock.lock.release(), true);
        }
        assert.equal(finishStop().status, "applied");
        assert.equal(finishStop().status, "applied");
        const resolvedDecision = fs.readFileSync(decisionFile);
        try {
          for (const mismatch of [
            { applicationId: "11f402c9-55f4-4452-8914-ca240cb38ab3" },
            { appliedAt: "2026-01-01T00:00:00.000Z" },
          ]) {
            fs.writeFileSync(
              decisionFile,
              `${JSON.stringify({ ...JSON.parse(resolvedDecision.toString("utf8")), ...mismatch }, null, 2)}\n`,
            );
            assert.equal(finishStop().status, "blocked");
          }
        } finally {
          fs.writeFileSync(decisionFile, resolvedDecision);
        }
        assert.equal(
          readState(decisionFile).appliedAt,
          terminal.reviewStop.stoppedAt,
        );
        assert.equal(
          fs
            .readdirSync(path.join(area, "recovery"))
            .some((entry) => entry.startsWith("work-write.")),
          false,
        );
        assert.deepEqual(fs.readFileSync(queueFile), beforeQueue);
        const published = readAuthorizedWorkAttempt(
          access,
          attempt.item.taskId,
          attempt.item.attemptId,
        );
        assert.equal(published.status, "available");
        assert.equal(published.value.reason, "independent_review_not_approved");
        assert.equal(Object.hasOwn(published.value, "reviewStop"), false);
        if (objectiveId) {
          const progress = readAuthorizedWorkObjectiveProgress(
            access,
            objectiveId,
            () => true,
            true,
          );
          assert.equal(progress.status, "available");
          assert.equal(progress.value.coordinationState, "paused");
          assert.ok(progress.value.availableActions?.includes("resume"));
          const latest = progress.value.tasks[0]?.attempt;
          assert.equal(latest?.state, "terminal");
          assert.equal(latest.reason, "independent_review_not_approved");
        }
        return;
      }
      assert.equal(
        cancelAuthorizedWorkAttempt(access, target).status,
        "cancelled",
      );
      const cancelled = JSON.parse(fs.readFileSync(taskFile, "utf8"))
        .attempts[0];
      assert.equal(cancelled.outcome, "cancelled");
      assert.equal(cancelled.reviewWait, undefined);
      assert.deepEqual(cancelled.review, {
        decision: "changes_requested",
        findingCount: 1,
        roundCount: 1,
      });
      assert.equal(
        publishPausedWorkReviewDecision(access, target, () => true).status,
        "blocked",
      );
      return;
    }
  }
  assert.throws(
    () => edit.callbacks.onProviderSubmitting(),
    /work_docker_checkpoint_unconfirmed/u,
  );
  assert.equal(
    attempt.finishReviewedTask(edit.reference, "failed").status,
    "blocked",
  );
  assert.equal(
    attempt.finishReviewedTask(review.reference, "paused").status,
    "blocked",
  );
  assert.equal(attempt.launch.assertLive(), true);
  assert.equal(
    attempt.finishReviewedTask(review.reference, "completed").status,
    "settled",
  );
  const task = JSON.parse(
    fs.readFileSync(
      path.join(area, "works", "tasks", `${attempt.item.taskId}.json`),
      "utf8",
    ),
  );
  assert.equal(task.attempts[0].outcome, "completed");
  assert.deepEqual(task.attempts[0].review, {
    decision: "approved",
    findingCount: 0,
    roundCount: approvedRound,
  });
  const expectedDetails =
    approvedRound === omitReviewSummaryAt
      ? undefined
      : { summary: summaryOf(approvedRound), findings: [] };
  assert.deepEqual(task.attempts[0].reviewDetails, expectedDetails);
  const reads = [
    readAuthorizedWorkAttemptDetail(
      access,
      attempt.item.taskId,
      attempt.item.attemptId,
    ),
    readLatestAuthorizedWorkAttemptDetail(access, attempt.item.taskId),
  ];
  for (const detail of reads) {
    assert.equal(detail.status, "available");
    assert.deepEqual(
      "reviewDetails" in detail.value ? detail.value.reviewDetails : undefined,
      expectedDetails,
    );
  }
  const general = readAuthorizedWorkAttempt(
    access,
    attempt.item.taskId,
    attempt.item.attemptId,
  );
  assert.equal(general.status, "available");
  assert.equal(Object.hasOwn(general.value, "reviewDetails"), false);
  for (const file of fs.readdirSync(path.join(area, "recovery"))) {
    const body = fs.readFileSync(path.join(area, "recovery", file), "utf8");
    assert.equal(body.includes(sensitiveSummary), false);
    for (let round = 0; round <= approvedRound; round++)
      assert.equal(body.includes(summaryOf(round)), false);
  }
}

test("分割AttemptのDocker準備は同じHostに限り、早すぎる終端で実行枠を失わない", async (t) => {
  const { area, attempt, signal } = await preparedWorkHost(t, { policy: true });
  const stageInvalid = { status: "blocked", reason: "stage_invalid" };
  assert.deepEqual(attempt.prepareExecutionMount(), stageInvalid);
  const opened = attempt.openHost(signal);
  assert.equal(opened.status, "opened");
  assert.ok(opened.recoveryId);
  assert.deepEqual(attempt.openHost(signal), stageInvalid);
  assert.equal(Object.hasOwn(attempt, "prepareDocker"), false);
  assert.equal(attempt.prepareExecutionMount().status, "prepared");
  assert.deepEqual(attempt.prepareExecutionMount(), stageInvalid);
  const started = prepareTestWorkDocker(attempt, area);
  assert.equal(started.status, "recorded");
  const files = fs.readdirSync(path.join(area, "recovery"));
  const dockerRecords = files.filter((file) => file.startsWith("docker-task."));
  assert.equal(dockerRecords.length, 1);
  const [dockerFile] = dockerRecords;
  assert.ok(dockerFile);
  assert.equal(
    JSON.parse(fs.readFileSync(path.join(area, "recovery", dockerFile), "utf8"))
      .operation.recoveryId,
    started.recoveryId,
  );
  assert.deepEqual(prepareTestWorkDocker(attempt, area), stageInvalid);
  assert.deepEqual(
    await attempt.settle({ cleanup: "confirmed", outcome: "completed" }),
    stageInvalid,
  );
  assert.equal(attempt.launch.assertLive(), true);
});

test("分割AttemptのDocker記録の保存後にHEADが変わっても元記録と実行枠を残す", async (t) => {
  const { root, area, attempt, signal, revoke, restore } =
    await preparedWorkHost(t, {
      policy: true,
    });
  const opened = attempt.openHost(signal);
  assert.equal(opened.status, "opened");
  assert.ok(opened.recoveryId);
  assert.equal(attempt.prepareExecutionMount().status, "prepared");
  let changed = false;
  const remove = fs.rmSync;
  const fault = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      const result = remove(...args);
      if (
        !changed &&
        typeof args[0] === "string" &&
        path.basename(args[0]).startsWith("execution-model.docker-home.")
      ) {
        execFileSync(
          "git",
          [
            "-c",
            "user.name=Fixture",
            "-c",
            "user.email=fixture@example.test",
            "commit",
            "--allow-empty",
            "-qm",
            "changed head",
          ],
          { cwd: root, windowsHide: true },
        );
        changed = true;
      }
      return result;
    },
  );
  try {
    assert.deepEqual(prepareTestWorkDocker(attempt, area), {
      status: "blocked",
      reason: "work_execution_target_changed_after_docker_record",
    });
  } finally {
    fault.mock.restore();
  }
  assert.equal(changed, true);
  const recovery = path.join(area, "recovery");
  const file = fs
    .readdirSync(recovery)
    .find((name) => name.startsWith("docker-task."));
  assert.ok(file);
  const recoveryId = JSON.parse(
    fs.readFileSync(path.join(recovery, file), "utf8"),
  ).operation.recoveryId;
  assert.equal(attempt.observeDockerRecoveryId(), recoveryId);
  assert.equal(
    (await attempt.settle({ cleanup: "unconfirmed" })).status,
    "blocked",
  );
  assert.equal(attempt.launch.assertLive(), true);
  revoke();
  assert.equal(attempt.observeDockerRecoveryId(), null);
  restore();
  assert.equal(attempt.observeDockerRecoveryId(), recoveryId);
});

test("分割Attemptの起動はHome取得不明で元記録と実行枠を保持し二度開始しない", async (t) => {
  if (process.platform !== "win32")
    return t.skip("requires Windows Home observation");
  const { area, attempt, signal } = await preparedWorkHost(t, { policy: true });
  assert.equal(attempt.openHost(signal).status, "opened");
  assert.equal(attempt.prepareExecutionMount().status, "prepared");
  useFixtureProviderHomeDirectory(t, area, providerHomesDirectoryCandidate);
  const parent = providerHomesDirectoryCandidate();
  assert.ok(parent);
  fs.mkdirSync(path.join(parent, "claude"));
  const observed = inspectWindowsProviderHomeCandidate("claude");
  assert.equal(observed.status, "candidate");
  assert.ok(observed.providerHome);
  const saved = attempt.prepareTaskDocker(
    executionSelection("executor", {
      provider: "claude",
      model: "opus",
      effort: "low",
    }),
    observed.providerHome,
  );
  assert.equal(saved.status, "recorded");
  const recovery = path.join(area, "recovery");
  const [file] = fs
    .readdirSync(recovery)
    .filter((name) => name.startsWith("docker-task."));
  assert.ok(file);
  const original = fs.readFileSync(path.join(recovery, file));
  const open = fs.openSync;
  let homeAttempts = 0;
  const fault = t.mock.method(
    fs,
    "openSync",
    (...args: Parameters<typeof open>) => {
      if (
        typeof args[0] === "string" &&
        path.basename(args[0]).startsWith("executor.provider-home.")
      ) {
        homeAttempts++;
        throw Object.assign(Error("fixture_home_unavailable"), {
          code: "EACCES",
        });
      }
      return open(...args);
    },
  );
  try {
    assert.deepEqual(attempt.startTaskDocker(), {
      status: "blocked",
      reason: "docker_process_controller_recovery_unavailable",
      recoveryId: saved.recoveryId,
    });
    assert.equal(attempt.startTaskDocker().status, "blocked");
  } finally {
    fault.mock.restore();
  }
  assert.equal(homeAttempts, 1);
  assert.deepEqual(fs.readFileSync(path.join(recovery, file)), original);
  assert.equal(attempt.launch.assertLive(), true);
  assert.equal(
    (await attempt.settle({ cleanup: "confirmed", outcome: "failed" })).status,
    "blocked",
  );
});

test("分割Attemptは正規でないHomeの計画で物理ロックを触らない", async (t) => {
  if (process.platform !== "win32")
    return t.skip("requires Windows Home observation");
  const { area, attempt, signal } = await preparedWorkHost(t, { policy: true });
  assert.equal(attempt.openHost(signal).status, "opened");
  assert.equal(attempt.prepareExecutionMount().status, "prepared");
  useFixtureProviderHomeDirectory(t, area, providerHomesDirectoryCandidate);
  const parent = providerHomesDirectoryCandidate();
  assert.ok(parent);
  fs.mkdirSync(path.join(parent, "claude"));
  const observed = inspectWindowsProviderHomeCandidate("claude");
  assert.equal(observed.status, "candidate");
  const saved = prepareTestWorkDocker(attempt, area);
  assert.equal(saved.status, "recorded");
  const open = fs.openSync;
  let homeAttempts = 0;
  const fault = t.mock.method(
    fs,
    "openSync",
    (...args: Parameters<typeof open>) => {
      if (
        typeof args[0] === "string" &&
        path.basename(args[0]).startsWith("executor.provider-home.")
      ) {
        homeAttempts++;
        throw Object.assign(Error("unexpected_home_lock"), { code: "EACCES" });
      }
      return open(...args);
    },
  );
  try {
    assert.deepEqual(attempt.startTaskDocker(), {
      status: "blocked",
      reason: "work_docker_start_unavailable",
      recoveryId: saved.recoveryId,
    });
  } finally {
    fault.mock.restore();
  }
  assert.equal(homeAttempts, 0);
  assert.equal(attempt.launch.assertLive(), true);
});

test("分割AttemptのDocker保存不明は取消後も元の認可で照会できる", async (t) => {
  const { area, attempt, revoke, restore } = await preparedWorkHost(t, {
    policy: true,
  });
  const controller = new AbortController();
  const opened = attempt.openHost(controller.signal);
  assert.equal(opened.status, "opened");
  assert.ok(opened.recoveryId);
  assert.equal(attempt.prepareExecutionMount().status, "prepared");
  const rename = fs.renameSync;
  let destination: string | undefined;
  const fault = t.mock.method(
    fs,
    "renameSync",
    (...args: Parameters<typeof rename>) => {
      if (
        typeof args[1] === "string" &&
        path.basename(args[1]).startsWith("docker-task.")
      ) {
        destination = args[1];
        controller.abort();
        revoke();
        throw Error("fixture_work_docker_publication_failed");
      }
      return rename(...args);
    },
  );
  const result = (() => {
    try {
      return prepareTestWorkDocker(attempt, area);
    } finally {
      fault.mock.restore();
    }
  })();
  assert.equal(result.status, "unconfirmed");
  assert.equal(result.recoveryId, null);
  assert.equal(attempt.observeDockerUncertainty(), null);
  restore();
  assert.ok(destination);
  const evidence = attempt.observeDockerUncertainty();
  assert.ok(evidence);
  assert.equal(evidence.publication, "unconfirmed");
  assert.equal(
    JSON.parse(fs.readFileSync(`${destination}.pending`, "utf8")).operation
      .recoveryId,
    evidence.recoveryId,
  );
  assert.equal(
    fs.existsSync(
      path.join(
        attempt.launch.reference.directory,
        attempt.launch.reference.name,
      ),
    ),
    true,
  );
  assert.equal(
    fs.existsSync(
      path.join(
        area,
        "coordinator",
        opened.recoveryId.slice("host-operation.".length),
      ),
    ),
    true,
  );
  assert.equal(attempt.launch.assertLive(), false);
});

/** 不正な値を観測・採番・保存より先に拒否する。 @trace PRL-IT-013 */
test("分割Docker開始は不正な計画・利用形態をHost観測前に拒否する", (t) => {
  const { area, input, onNextCheck } = workHostFixture(t);
  const owned = createOwnedOperationDirectories(input);
  const plan = workDockerPlan(owned);
  const recovery = path.join(area, "recovery");
  const names = fs.readdirSync(recovery).sort();
  const before = names.map((name) =>
    fs.readFileSync(path.join(recovery, name)),
  );
  let conversions = 0;
  let hostChecks = 0;
  onNextCheck(() => hostChecks++);
  const opens = t.mock.method(fs, "openSync");
  const stats = t.mock.method(fs, "lstatSync");
  const nonceUnavailable = Error("fixture_nonce_unavailable");
  const nonces = t.mock.method(crypto, "randomBytes", () => {
    throw nonceUnavailable;
  });
  syncBuiltinESMExports();
  const reject = (candidate: unknown) =>
    assert.equal(
      registerWorkDockerStart(candidate as typeof plan, owned),
      null,
    );
  try {
    for (const key of [
      "authContainerName",
      "providerContainerName",
      "proxyContainerName",
      "internalNetworkName",
      "egressNetworkName",
      "ownershipLabel",
      "providerImageDigest",
      "proxyImageDigest",
    ] as const) {
      const field = plan[key];
      reject({ ...plan, [key]: new String(field) });
      reject({
        ...plan,
        [key]: {
          toJSON() {
            conversions++;
            return field;
          },
        },
      });
    }
    reject({
      ...plan,
      get executionSelection() {
        conversions++;
        return plan.executionSelection;
      },
    });
    reject({
      ...plan,
      executionSelection: new Proxy(plan.executionSelection, {
        ownKeys() {
          conversions++;
          return [];
        },
      }),
    });
    const { consumer: _consumer, ...withoutConsumer } = plan;
    reject(withoutConsumer);
    for (const consumer of [undefined, null, "unknown", 1, {}, true])
      reject({ ...plan, consumer });
    reject({ operationId: plan.operationId });
    reject({ ...plan, operationMode: "boolean_probe" });
    reject({ ...plan, operationMode: "workbench_advice" });
    assert.equal(conversions, 0);
    assert.equal(hostChecks, 0);
    assert.equal(opens.mock.callCount(), 0);
    assert.equal(stats.mock.callCount(), 0);
    assert.equal(nonces.mock.callCount(), 0);

    // 同じ本物のHostへ形式上は有効な別操作の計画を渡すとHost照合まで進む。
    const otherOperation =
      plan.operationId === "OP-000001" ? "OP-000002" : "OP-000001";
    reject({ ...plan, operationId: otherOperation });
    assert.equal(hostChecks, 1);
    assert.ok(opens.mock.callCount() > 0);
    assert.equal(nonces.mock.callCount(), 0);
    assert.throws(
      () => registerWorkDockerStart(plan, owned),
      (error) => error === nonceUnavailable,
    );
    assert.equal(nonces.mock.callCount(), 1);
  } finally {
    opens.mock.restore();
    stats.mock.restore();
    nonces.mock.restore();
    syncBuiltinESMExports();
  }
  assert.deepEqual(fs.readdirSync(recovery).sort(), names);
  assert.deepEqual(
    names.map((name) => fs.readFileSync(path.join(recovery, name))),
    before,
  );
  assert.equal(
    verifyOwnedOperationCleanupOutcome(
      cleanupOwnedOperationDirectories(owned),
      owned,
    ),
    "completed",
  );
  assert.throws(() => fs.lstatSync(owned.root), { code: "ENOENT" });
});

test("分割Docker開始は元Work Hostだけに記録し、保存中と保存後はHostを回収しない", (t) => {
  const { area, input, revoke, restore, onNextCheck } = workHostFixture(t);
  const owned = createOwnedOperationDirectories(input);
  const other = workHostFixture(t);
  const otherHost = createOwnedOperationDirectories(other.input);
  const plan = workDockerPlan(owned);
  const recovery = path.join(area, "recovery");
  const initial = fs.readdirSync(recovery);
  assert.equal(registerWorkDockerStart(plan, { ...owned }), null);
  assert.equal(registerWorkDockerStart(plan, otherHost), null);
  revoke();
  assert.equal(registerWorkDockerStart(plan, owned), null);
  restore();
  assert.deepEqual(fs.readdirSync(recovery), initial);
  assert.deepEqual(
    registerWorkDockerStart(
      { ...workDockerPlan(otherHost), ownershipLabel: "invalid" },
      otherHost,
    ),
    { status: "blocked", reason: "invalid_input" },
  );
  assert.equal(
    verifyOwnedOperationCleanupOutcome(
      cleanupOwnedOperationDirectories(otherHost),
      otherHost,
    ),
    "completed",
  );
  let observed = false;
  let checked = false;
  onNextCheck(() => {
    assert.equal(
      registerWorkDockerStart(
        { ...plan, stableLogicalHomeBindingHash: "d".repeat(64) },
        owned,
      ),
      null,
    );
    assert.throws(
      () => cleanupOwnedOperationDirectories(owned),
      /work_host_docker_recovery_required/u,
    );
    checked = true;
  });
  const rename = fs.renameSync;
  const reenter = t.mock.method(
    fs,
    "renameSync",
    (...args: Parameters<typeof rename>) => {
      const target = args[1];
      if (
        typeof target === "string" &&
        path.dirname(target) === recovery &&
        path.basename(target).startsWith("docker-task.")
      ) {
        assert.throws(
          () => cleanupOwnedOperationDirectories(owned),
          /work_host_docker_recovery_required/u,
        );
        assert.ok(fs.statSync(owned.root).isDirectory());
        observed = true;
      }
      return rename(...args);
    },
  );
  const saved = (() => {
    try {
      return registerWorkDockerStart(plan, owned);
    } finally {
      reenter.mock.restore();
    }
  })();
  assert.equal(observed, true);
  assert.equal(checked, true);
  assert.equal(saved?.status, "saved");
  assert.equal(saved.record.operation.execution.providerStart, "not_started");
  assert.equal(saved.record.operation.resources, null);
  assert.equal(
    JSON.parse(saved.record.operation.identityJson).operationId,
    plan.operationId,
  );
  assert.equal(Object.hasOwn(saved, "recoveryCapability"), false);
  assert.equal(registerWorkDockerStart(plan, owned), null);
  assert.throws(
    () => cleanupOwnedOperationDirectories(owned),
    /work_host_docker_recovery_required/u,
  );
  const read = readRecovery(
    { recoveryId: saved.record.operation.recoveryId },
    { rootCapability: input.root },
    new AbortController().signal,
  );
  assert.equal(read.observationState, "recorded");
  assert.equal(read.dockerResourcesObserved, false);
});

test("分割Docker開始の出版後に認可と短期ロック解放が不明なら元を保持する", (t) => {
  const { area, input, revoke, restore } = workHostFixture(t);
  const owned = createOwnedOperationDirectories(input);
  const plan = workDockerPlan(owned);
  const recovery = path.join(area, "recovery");
  let lockedFile: string | undefined;
  const remove = fs.rmSync;
  const fault = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      const target = args[0];
      if (
        typeof target === "string" &&
        path.basename(target).startsWith("execution-model.docker-home.")
      ) {
        lockedFile = target;
        revoke();
        throw Error("fixture_docker_start_release_failed");
      }
      return remove(...args);
    },
  );
  const result = (() => {
    try {
      return registerWorkDockerStart(plan, owned);
    } finally {
      fault.mock.restore();
    }
  })();
  assert.deepEqual(result, {
    status: "unconfirmed",
    reason: "authorization_changed",
  });
  assert.ok(result?.status === "unconfirmed");
  assert.equal(observeWorkDockerRecordFailure(owned, result), null);
  restore();
  const evidence = observeWorkDockerRecordFailure(owned, result);
  assert.ok(evidence);
  assert.equal(evidence.publication, "confirmed");
  assert.ok(lockedFile);
  const generation = JSON.parse(fs.readFileSync(lockedFile, "utf8")).generation;
  assert.equal(evidence.locks[0]?.generation, generation);
  const [docker] = fs
    .readdirSync(recovery)
    .filter((file) => file.startsWith("docker-task."));
  assert.ok(docker);
  assert.equal(
    JSON.parse(fs.readFileSync(path.join(recovery, docker), "utf8")).operation
      .recoveryId,
    evidence.recoveryId,
  );
  assert.equal(observeWorkDockerRecordFailure({ ...owned }, result), null);
  assert.equal(observeWorkDockerRecordFailure(owned, { ...result }), null);
  assert.throws(
    () => cleanupOwnedOperationDirectories(owned),
    /work_host_docker_recovery_required/u,
  );
});

test("分割Docker開始の準備読取りが短期ロックを解放できないと開始記録を書かない", (t) => {
  const { area, input } = workHostFixture(t);
  const owned = createOwnedOperationDirectories(input);
  const recoveryDirectory = path.join(area, "recovery");
  const original = fs.readdirSync(recoveryDirectory);
  const plan = workDockerPlan(owned);
  const remove = fs.rmSync;
  let retained: string | undefined;
  const fault = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      const target = args[0];
      if (
        typeof target === "string" &&
        path.basename(target).startsWith("execution-model.host-record.")
      ) {
        retained = target;
        throw Error("fixture_host_start_preflight_release_failed");
      }
      return remove(...args);
    },
  );
  try {
    assert.throws(
      () => registerWorkDockerStart(plan, owned),
      (error) => {
        const evidence = observeWorkHostFailure(input, error);
        assert.equal(evidence?.recoveryId, owned.hostRecoveryId);
        assert.equal(evidence?.record?.publication, "not_issued");
        assert.ok(retained);
        assert.equal(
          evidence?.record?.lockReference?.generation,
          JSON.parse(fs.readFileSync(retained, "utf8")).generation,
        );
        return true;
      },
    );
  } finally {
    fault.mock.restore();
  }
  assert.deepEqual(fs.readdirSync(recoveryDirectory), original);
  assert.ok(fs.statSync(owned.root).isDirectory());
});

test("分割Dockerの途中記録は同じHostの直前の元応答だけを更新し、終端や解放を確定しない", (t) => {
  const { area, input, onNextCheck, revoke, restore } = workHostFixture(t);
  const owned = createOwnedOperationDirectories(input);
  const plan = workDockerPlan(owned);
  const started = registerWorkDockerStart(plan, owned);
  assert.equal(started?.status, "saved");
  const update = {
    kind: "cleanup",
    value: {
      snapshot: null,
      observations: [{ key: "container", observation: "not_requested" }],
    },
  } as const;
  assert.equal(
    persistWorkDockerCheckpoint({ ...owned }, started, update),
    null,
  );
  assert.equal(
    persistWorkDockerCheckpoint(owned, { ...started }, update),
    null,
  );
  revoke();
  assert.deepEqual(persistWorkDockerCheckpoint(owned, started, update), {
    status: "blocked",
    reason: "not_authorized",
  });
  restore();
  const rechecked = persistWorkDockerCheckpoint(owned, started, update);
  assert.equal(rechecked?.status, "saved");
  assert.notEqual(rechecked, started);
  assert.deepEqual(rechecked.version, started.version);
  assert.equal(persistWorkDockerCheckpoint(owned, started, update), null);
  const { phase, lease, execution, primaryFailure, outcome } =
    rechecked.record.operation;
  const lifecycle = { phase, lease, execution, primaryFailure, outcome };
  for (const value of [
    { ...lifecycle, phase: "terminal" },
    { ...lifecycle, lease: "released" },
  ]) {
    assert.deepEqual(
      persistWorkDockerCheckpoint(owned, rechecked, {
        kind: "lifecycle",
        value,
      }),
      { status: "blocked", reason: "invalid_checkpoint" },
    );
  }
  const { snapshot, cleanup } = createResourceBookFixture(
    plan.ownershipLabel,
    "planned",
    ["container"],
  );
  const submission = {
    kind: "resource",
    value: { key: "container", event: "submission", snapshot, cleanup },
  } as const;
  let reentered = false;
  onNextCheck(() => {
    assert.equal(
      persistWorkDockerCheckpoint(owned, rechecked, submission),
      null,
    );
    reentered = true;
  });
  const submitted = persistWorkDockerCheckpoint(owned, rechecked, submission);
  assert.equal(submitted?.status, "saved");
  assert.equal(reentered, true);
  assert.equal(submitted.version.revision, started.version.revision + 1);
  assert.equal(
    submitted.record.operation.resources?.checkpoints[0]?.submission,
    "intent_saved",
  );
  assert.equal(submitted.record.operation.lease, "held");
  assert.equal(submitted.record.operation.phase, "executing");
  assert.equal(submitted.record.operation.execution.ownerEffect, "active");
  assert.equal(persistWorkDockerCheckpoint(owned, rechecked, submission), null);

  const hostRecoveryId = owned.hostRecoveryId;
  const dockerRecoveryId = submitted.record.operation.recoveryId;
  assert.ok(hostRecoveryId);
  assert.notEqual(hostRecoveryId, dockerRecoveryId);
  const recoveryDirectory = path.join(area, "recovery");
  const dockerFiles = fs
    .readdirSync(recoveryDirectory)
    .filter(
      (name) => name.startsWith("docker-task.") && name.endsWith(".json"),
    );
  assert.equal(dockerFiles.length, 1);
  const [dockerName] = dockerFiles;
  assert.ok(dockerName);
  const dockerFile = path.join(recoveryDirectory, dockerName);
  const persistedOperation = JSON.parse(
    fs.readFileSync(dockerFile, "utf8"),
  ).operation;
  assert.equal(persistedOperation.recoveryId, dockerRecoveryId);
  assert.equal(persistedOperation.execution.ownerEffect, "active");
  const hostLock = path.join(
    area,
    "lock",
    `coordinator.host-operation.${plan.operationId}.lock`,
  );
  const records = [
    path.join(recoveryDirectory, `${hostRecoveryId}.json`),
    dockerFile,
    hostLock,
  ];
  const before = records.map((file) => fs.readFileSync(file));
  const protectedPaths = [
    owned.root,
    path.join(owned.root, "workspace"),
    hostLock,
  ];
  const identities = () =>
    protectedPaths.map((file) => {
      const { dev, ino, birthtimeNs } = fs.lstatSync(file, { bigint: true });
      return { dev, ino, birthtimeNs };
    });
  const originalIdentities = identities();
  let removalCalls = 0;
  const remove = fs.rmSync;
  const observeRemoval = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      if (
        typeof args[0] === "string" &&
        (args[0] === owned.root ||
          args[0].startsWith(`${owned.root}${path.sep}`))
      ) {
        removalCalls += 1;
        throw Error("fixture_host_removal_issued");
      }
      return remove(...args);
    },
  );
  try {
    assert.throws(
      () => cleanupOwnedOperationDirectories(owned),
      /work_host_docker_recovery_required/u,
    );
  } finally {
    observeRemoval.mock.restore();
  }
  assert.equal(removalCalls, 0);
  assert.deepEqual(identities(), originalIdentities);
  assert.deepEqual(
    records.map((file) => fs.readFileSync(file)),
    before,
  );
  const signal = new AbortController().signal;
  for (const [recoveryId, kind] of [
    [hostRecoveryId, "host_operation"],
    [dockerRecoveryId, "docker_task"],
  ] as const) {
    const observed = readRecovery(
      { recoveryId },
      { rootCapability: input.root },
      signal,
    );
    assert.equal(observed.observationState, "recorded");
    assert.equal(observed.recoveryId, recoveryId);
    assert.ok(observed.record);
    assert.equal(observed.record.kind, kind);
    if (observed.record.kind === "host_operation") {
      assert.equal(observed.record.phase, "active");
      assert.equal(observed.record.hostCleanup, "not_requested");
    } else if (observed.record.kind === "docker_task") {
      assert.equal(observed.record.phase, "executing");
      assert.equal(observed.record.lease, "held");
      assert.equal(observed.record.resources?.[0]?.submission, "intent_saved");
    }
  }
});

test("分割Dockerの途中記録が未確定なら後続を止めて同じ回復IDとロック世代を保全する", (t) => {
  const { input } = workHostFixture(t);
  const owned = createOwnedOperationDirectories(input);
  const plan = workDockerPlan(owned);
  const started = registerWorkDockerStart(plan, owned);
  assert.equal(started?.status, "saved");
  const { snapshot, cleanup } = createResourceBookFixture(
    plan.ownershipLabel,
    "planned",
    ["container"],
  );
  const update = {
    kind: "resource",
    value: { key: "container", event: "submission", snapshot, cleanup },
  } as const;
  let lockFile: string | undefined;
  const remove = fs.rmSync;
  const fault = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      const target = args[0];
      if (
        typeof target === "string" &&
        path.basename(target).startsWith("execution-model.docker-home.")
      ) {
        lockFile = target;
        throw Error("fixture_checkpoint_lock_release_failed");
      }
      return remove(...args);
    },
  );
  const result = (() => {
    try {
      return persistWorkDockerCheckpoint(owned, started, update);
    } finally {
      fault.mock.restore();
    }
  })();
  assert.equal(result?.status, "unconfirmed");
  assert.equal(persistWorkDockerCheckpoint(owned, started, update), null);
  assert.equal(persistWorkDockerCheckpoint(owned, result, update), null);
  const evidence = observeWorkDockerRecordFailure(owned, result);
  assert.ok(evidence);
  assert.equal(evidence.recoveryId, started.record.operation.recoveryId);
  assert.equal(evidence.publication, "confirmed");
  assert.ok(lockFile);
  assert.equal(
    evidence.locks[0]?.generation,
    JSON.parse(fs.readFileSync(lockFile, "utf8")).generation,
  );
  assert.throws(
    () => cleanupOwnedOperationDirectories(owned),
    /work_host_docker_recovery_required/u,
  );
});

test("分割Dockerの途中記録は永続版が予期せず進んだ場合、元応答を再利用しない", (t) => {
  const { area, input } = workHostFixture(t);
  const owned = createOwnedOperationDirectories(input);
  const plan = workDockerPlan(owned);
  const started = registerWorkDockerStart(plan, owned);
  assert.equal(started?.status, "saved");
  const { snapshot, cleanup } = createResourceBookFixture(
    plan.ownershipLabel,
    "planned",
    ["container"],
  );
  const update = {
    kind: "resource",
    value: { key: "container", event: "submission", snapshot, cleanup },
  } as const;
  // 別の保存利用側が実Writerで版を進め、Coordinatorには元応答だけが残る場面を作る。
  const competing = saveDockerOperationCheckpoint(
    {
      observeRepository: () => ({
        purpose: "execution",
        root: { directory: path.dirname(area) },
        operationId: plan.operationId,
        revalidate: () => true,
      }),
    },
    started.record.operation.recoveryId,
    started.version,
    update,
  );
  assert.equal(competing.status, "saved");
  const recovery = path.join(area, "recovery");
  const [file] = fs
    .readdirSync(recovery)
    .filter((name) => name.startsWith("docker-task."));
  assert.ok(file);
  const bytes = fs.readFileSync(path.join(recovery, file));
  assert.deepEqual(persistWorkDockerCheckpoint(owned, started, update), {
    status: "blocked",
    reason: "revision_conflict",
  });
  assert.equal(persistWorkDockerCheckpoint(owned, started, update), null);
  assert.equal(persistWorkDockerCheckpoint(owned, competing, update), null);
  assert.deepEqual(fs.readFileSync(path.join(recovery, file)), bytes);
});

async function prepareWorkDockerCompletionFixture(t: test.TestContext) {
  const { area, attempt } = await preparedWorkHost(t, { policy: true });
  const controller = new AbortController();
  const opened = attempt.openHost(controller.signal);
  assert.equal(opened.status, "opened");
  assert.ok(opened.recoveryId);
  assert.equal(attempt.prepareExecutionMount().status, "prepared");
  const started = prepareTestWorkDocker(attempt, area);
  assert.equal(started.status, "recorded");
  const plan = readFixtureWorkDockerIdentity(area);
  const notifications = attempt.bindDockerNotifications();
  assert.ok(notifications);
  assert.equal(attempt.bindDockerNotifications(), null);
  const { callbacks } = notifications;
  const keys = [
    "create_subscription_auth_probe",
    "create_provider",
    "create_proxy",
    "create_internal_network",
    "create_egress_network",
  ];
  const { snapshot, cleanup } = createResourceBookFixture(
    plan.ownershipLabel,
    "planned",
    keys,
  );
  const createdKey = "create_provider";
  callbacks.onCommandSubmitting("create_provider", { snapshot, cleanup });
  const resourceSnapshot = {
    resources: snapshot.resources.map((resource) =>
      resource.key === createdKey
        ? {
            ...resource,
            request: "issued" as const,
            identity: { ...resource.identity, dockerId: "8".repeat(64) },
          }
        : resource,
    ),
  };
  callbacks.onCommandSubmitting("create_proxy", { snapshot, cleanup });
  assert.equal(Object.hasOwn(attempt, "recordDockerCheckpoint"), false);
  const recovery = path.join(area, "recovery");
  const docker = fs
    .readdirSync(recovery)
    .find((name) => name.startsWith("docker-task."));
  assert.ok(docker);
  const dockerFile = path.join(recovery, docker);
  const beforeNotIssued = fs.readFileSync(dockerFile);
  const version = {
    revision: JSON.parse(beforeNotIssued.toString()).revision,
    payloadSha256: createHash("sha256").update(beforeNotIssued).digest("hex"),
  };
  const access = {
    observeRepository: () => ({
      root: { directory: path.dirname(area) },
      operationId: plan.operationId,
      purpose: "execution",
      revalidate: () => true,
    }),
  };
  for (const refused of [
    { kind: "resource", value: { event: "not_issued", key: "create_proxy" } },
    {
      kind: "resource_not_issued",
      value: "create_proxy",
    } as unknown as DockerOperationCheckpoint,
  ] as const) {
    assert.deepEqual(
      saveDockerOperationCheckpoint(
        access,
        started.recoveryId,
        version,
        refused,
      ),
      { status: "blocked", reason: "invalid_checkpoint" },
    );
    assert.deepEqual(fs.readFileSync(dockerFile), beforeNotIssued);
  }
  callbacks.onProviderSubmitting();
  const observations = resourceSnapshot.resources.map(({ key }) => ({
    key,
    observation:
      key === createdKey ? ("absent" as const) : ("not_requested" as const),
  }));
  controller.abort();
  assert.throws(
    () =>
      callbacks.onCommandSubmitting("create_provider", { snapshot, cleanup }),
    /work_docker_checkpoint_unconfirmed/u,
  );
  assert.throws(
    () => callbacks.onProviderSubmitting(),
    /work_docker_checkpoint_unconfirmed/u,
  );
  callbacks.onResourceCreated(createdKey, "8".repeat(64), {
    snapshot: resourceSnapshot,
    cleanup,
  });
  assert.throws(
    () => callbacks.onCommandNotIssued("create_egress_network"),
    /work_docker_checkpoint_unconfirmed/u,
  );
  callbacks.onCommandNotIssued("create_proxy");
  const checkpoint = JSON.parse(fs.readFileSync(dockerFile, "utf8")).operation;
  assert.equal(checkpoint.execution.providerStart, "unknown");
  assert.equal(checkpoint.execution.externalSend, "unknown");
  assert.equal(checkpoint.execution.sharedWrite, "unknown");
  assert.equal(
    checkpoint.resources.checkpoints.find(
      ({ key }: { key: string }) => key === "create_proxy",
    ).submission,
    "not_issued",
  );
  const before = Object.freeze({
    operationId: plan.operationId,
    recoveryId: started.recoveryId,
    resourceSnapshot,
    resources: observations,
    processTreeTerminationConfirmed: true,
    containersAbsent: true,
    networksAbsent: true,
    primaryFailure: null,
    homeLeaseReleased: false,
  } as const);
  const home = acquireProviderHomeLock(
    plan.stableLogicalHomeBindingHash,
    path.join(area, "lock"),
  );
  assert.equal(home.status, "acquired");
  const release = prepareFixtureAttemptHomeRelease(
    before,
    home.lock,
    plan.stableLogicalHomeBindingHash,
  );
  assert.throws(
    () => callbacks.onResourcesClosed({ ...before }),
    /work_docker_checkpoint_unconfirmed/u,
  );
  callbacks.onResourcesClosed(before);
  const { after, completion } = release();
  assert.equal(notifications.finish(completion).status, "blocked");
  callbacks.onCleanupCompleted(after);
  return {
    area,
    attempt,
    plan,
    after,
    completion,
    notifications,
    dockerRecoveryId: started.recoveryId,
  };
}

test("分割試行のDocker資源通知は不正な値を評価・保存せず、同じ操作の正しい通知を受け付ける", async (t) => {
  let cleanupConfirmed = false;
  const { area, attempt } = await preparedWorkHost(t, {
    policy: true,
    canCleanup: () => cleanupConfirmed,
  });
  const controller = new AbortController();
  const opened = attempt.openHost(controller.signal);
  assert.equal(opened.status, "opened");
  assert.equal(attempt.prepareExecutionMount().status, "prepared");
  const started = prepareTestWorkDocker(attempt, area);
  assert.equal(started.status, "recorded");
  const { recoveryId } = started;
  const plan = readFixtureWorkDockerIdentity(area, recoveryId);
  const notifications = attempt.bindDockerNotifications();
  assert.ok(notifications);
  const { callbacks } = notifications;
  const provider = "create_provider";
  const proxy = "create_proxy";
  const {
    snapshot,
    cleanup,
    checkpoints: initialCheckpoints,
  } = createResourceBookFixture(plan.ownershipLabel, "planned", [
    "create_subscription_auth_probe",
    provider,
    proxy,
    "create_internal_network",
    "create_egress_network",
  ]);
  const book = { snapshot, cleanup };
  const recovery = path.join(area, "recovery");
  const docker = fs.readdirSync(recovery).find((name) => {
    return name.startsWith("docker-task.") && name.endsWith(".json");
  });
  assert.ok(docker);
  const record = path.join(recovery, docker);
  const pending = `${record}.pending`;
  let writes = 0;
  let publications = 0;
  const open = fs.openSync;
  const rename = fs.renameSync;
  t.mock.method(fs, "openSync", (...args: Parameters<typeof open>) => {
    if (args[0] === pending && args[1] === "wx") writes += 1;
    return open(...args);
  });
  t.mock.method(fs, "renameSync", (...args: Parameters<typeof rename>) => {
    if (args[1] === record) publications += 1;
    return rename(...args);
  });

  type Resources = Parameters<typeof callbacks.onCommandSubmitting>[1];
  function verify(
    name: string,
    resources: Resources,
    notify: (value: Resources) => void,
    expected: {
      key: string;
      dockerId: string | null;
      receiptSource: string | null;
      observation: string;
    },
  ): void {
    let evaluations = 0;
    const observe = () => {
      evaluations += 1;
    };
    const cycle = { resources: [] as unknown[] };
    cycle.resources.push(cycle);
    const invalid: ReadonlyArray<readonly [string, unknown]> = [
      [
        "getter",
        {
          get snapshot() {
            observe();
            return resources.snapshot;
          },
          cleanup: resources.cleanup,
        },
      ],
      [
        "Proxy",
        new Proxy(resources, {
          ownKeys(target) {
            observe();
            return Reflect.ownKeys(target);
          },
        }),
      ],
      ["toJSON", { ...resources, toJSON: observe }],
      ["cycle", { ...resources, snapshot: cycle }],
      [
        "nested getter",
        {
          ...resources,
          snapshot: {
            get resources() {
              observe();
              return resources.snapshot.resources;
            },
          },
        },
      ],
      [
        "nested Proxy",
        {
          ...resources,
          snapshot: new Proxy(resources.snapshot, {
            ownKeys(target) {
              observe();
              return Reflect.ownKeys(target);
            },
          }),
        },
      ],
    ];
    const before = fs.readFileSync(record);
    const beforeWrites = writes;
    const beforePublications = publications;
    for (const [label, value] of invalid) {
      const context = `${name}: ${label}`;
      assert.throws(
        () => notify(value as Resources),
        /work_docker_checkpoint_unconfirmed/u,
        context,
      );
      assert.equal(evaluations, 0, context);
      assert.equal(writes, beforeWrites, context);
      assert.equal(publications, beforePublications, context);
      assert.throws(() => fs.lstatSync(pending), { code: "ENOENT" }, context);
      assert.deepEqual(fs.readFileSync(record), before, context);
    }
    notify(resources);
    assert.equal(writes, beforeWrites + 1, name);
    assert.equal(publications, beforePublications + 1, name);
    assert.throws(() => fs.lstatSync(pending), { code: "ENOENT" }, name);
    const saved = JSON.parse(fs.readFileSync(record, "utf8")).operation;
    assert.equal(saved.recoveryId, recoveryId, name);
    const { checkpoints } = saved.resources;
    assert.deepEqual(
      checkpoints.find(({ key }: { key: string }) => key === expected.key),
      {
        key: expected.key,
        submission: "intent_saved",
        receiptSource: expected.receiptSource,
        observation: expected.observation,
        absenceEvidenceSha256: null,
      },
      name,
    );
    assert.deepEqual(saved.resources.snapshot, resources.snapshot, name);
    assert.equal(
      saved.resources.snapshot.resources.find(
        ({ key }: { key: string }) => key === expected.key,
      ).identity.dockerId,
      expected.dockerId,
      name,
    );
    const otherRows = (rows: { key: string }[]) =>
      rows.filter(({ key }) => key !== expected.key);
    assert.deepEqual(
      otherRows(checkpoints),
      otherRows(
        JSON.parse(before.toString()).operation.resources?.checkpoints ??
          initialCheckpoints,
      ),
      name,
    );
  }

  verify(
    "submission",
    book,
    (value) => {
      callbacks.onCommandSubmitting(provider, value);
    },
    {
      key: provider,
      dockerId: null,
      receiptSource: null,
      observation: "unobserved",
    },
  );
  callbacks.onCommandSubmitting(proxy, book);
  const dockerId = "8".repeat(64);
  const receipt = {
    ...book,
    snapshot: {
      resources: book.snapshot.resources.map((resource) =>
        resource.key === provider
          ? {
              ...resource,
              request: "issued" as const,
              identity: { ...resource.identity, dockerId },
            }
          : resource,
      ),
    },
  };
  verify(
    "receipt",
    receipt,
    (value) => {
      callbacks.onResourceCreated(provider, dockerId, value);
    },
    {
      key: provider,
      dockerId,
      receiptSource: "docker_create_result",
      observation: "unobserved",
    },
  );
  const identifiedId = "9".repeat(64);
  const identified = {
    ...receipt,
    snapshot: {
      resources: receipt.snapshot.resources.map((resource) =>
        resource.key === proxy
          ? {
              ...resource,
              request: "issued" as const,
              identity: { ...resource.identity, dockerId: identifiedId },
            }
          : resource,
      ),
    },
  };
  verify(
    "identified",
    identified,
    (value) => callbacks.onResourceIdentified(proxy, value),
    {
      key: proxy,
      dockerId: identifiedId,
      receiptSource: "docker_observation",
      observation: "present",
    },
  );
  controller.abort();
  const beforeCleanup = Object.freeze({
    operationId: plan.operationId,
    recoveryId,
    resourceSnapshot: identified.snapshot,
    resources: identified.snapshot.resources.map(({ key }) => ({
      key,
      observation:
        key === provider || key === proxy
          ? ("absent" as const)
          : ("not_requested" as const),
    })),
    processTreeTerminationConfirmed: true,
    containersAbsent: true,
    networksAbsent: true,
    primaryFailure: null,
    homeLeaseReleased: false,
  } as const);
  const lock = path.join(area, "lock");
  const home = acquireProviderHomeLock(plan.stableLogicalHomeBindingHash, lock);
  assert.equal(home.status, "acquired");
  const release = prepareFixtureAttemptHomeRelease(
    beforeCleanup,
    home.lock,
    plan.stableLogicalHomeBindingHash,
  );
  callbacks.onResourcesClosed(beforeCleanup);
  const { after, completion } = release();
  callbacks.onCleanupCompleted(after);
  assert.equal(notifications.finish(completion).status, "settled");
  assert.deepEqual(fs.readdirSync(lock), []);
  assert.throws(
    () => fs.lstatSync(path.join(area, "coordinator", plan.operationId)),
    { code: "ENOENT" },
  );
  cleanupConfirmed = true;
});

test("Executorは分割Attemptの要求前の保存が不明ならDocker要求を一件も発行しない", async (t) => {
  const { area, attempt } = await preparedWorkHost(t, { policy: true });
  const opened = attempt.openHost(new AbortController().signal);
  assert.equal(opened.status, "opened");
  assert.ok(opened.recoveryId);
  assert.equal(attempt.prepareExecutionMount().status, "prepared");
  const started = prepareTestWorkDocker(attempt, area);
  assert.equal(started.status, "recorded");
  const plan = readFixtureWorkDockerIdentity(area);
  const fixture = createAttemptExecutionFixture(
    plan.operationId,
    plan.ownershipLabel,
  );
  const notifications = attempt.bindDockerNotifications();
  assert.ok(notifications);
  let publicationAttempted = false;
  const rename = fs.renameSync;
  const fault = t.mock.method(
    fs,
    "renameSync",
    (...args: Parameters<typeof rename>) => {
      if (
        typeof args[1] === "string" &&
        path.basename(args[1]).startsWith("docker-task.")
      ) {
        publicationAttempted = true;
        throw Error("fixture_docker_checkpoint_pre_effect_unconfirmed");
      }
      return rename(...args);
    },
  );
  try {
    const completion = await fixture.run(
      notifications.callbacks,
      undefined,
      started.recoveryId,
    );
    assert.equal(completion.status, "blocked");
    assert.equal(notifications.finish(completion).status, "blocked");
  } finally {
    fault.mock.restore();
  }
  assert.equal(publicationAttempted, true);
  assert.equal(fixture.calls(), 1);
  assert.deepEqual(fixture.issuedSteps(), []);
  assert.equal(
    attempt.observeDockerUncertainty()?.recoveryId,
    started.recoveryId,
  );
  const task = path.join(area, "works", "tasks", `${attempt.item.taskId}.json`);
  assert.equal(
    JSON.parse(fs.readFileSync(task, "utf8")).attempts[0].state,
    "dispatching",
  );
});

/** 認証資源の発行・受領と本体の発行判断を確認する。 @trace ERB-IT-003 */
test("分割試行の認証資源が途中で止まっても元記録を保全して本体を起動しない", async (t) => {
  for (const boundary of [
    "before_issue",
    "before_receipt",
    "receipt_before_rename",
    "receipt_after_rename",
    "before_provider",
  ] as const) {
    await t.test(boundary, async (t) => {
      let verified = false;
      const { area, attempt, signal } = await preparedWorkHost(t, {
        policy: true,
        canCleanup: () => verified,
      });
      const opened = attempt.openHost(signal);
      assert.equal(opened.status, "opened");
      assert.ok(opened.recoveryId);
      const mount = attempt.prepareExecutionMount();
      assert.equal(mount.status, "prepared");
      const started = prepareTestWorkDocker(attempt, area);
      assert.equal(started.status, "recorded");
      const { recoveryId } = started;
      const plan = readFixtureWorkDockerIdentity(area, recoveryId);
      const fixture = createAttemptExecutionFixture(
        plan.operationId,
        plan.ownershipLabel,
      );
      fixture.reportNotificationFailureWithUnconfirmedCleanup();
      const bound = attempt.bindDockerNotifications();
      assert.ok(bound);
      const { callbacks } = bound;
      const auth = "create_subscription_auth_probe";
      const storage = path.join(area, "recovery");
      const record = path.join(
        storage,
        `docker-task.${plan.operationNonce}.${plan.stableLogicalHomeBindingHash}.json`,
      );
      const pending = `${record}.pending`;
      const hostRecord = path.join(storage, `${opened.recoveryId}.json`);
      const hostDirectory = path.join(area, "coordinator", plan.operationId);
      const task = path.join(
        area,
        "works",
        "tasks",
        `${attempt.item.taskId}.json`,
      );
      const queue = path.join(area, "workspaces", "direct", "queue.json");
      const protectedFiles = [hostRecord, task, queue];
      const original = protectedFiles.map((file) => fs.readFileSync(file));
      const hostIdentity = () => {
        const entry = fs.lstatSync(hostDirectory, { bigint: true });
        return [entry.dev, entry.ino, entry.birthtimeNs];
      };
      const originalHost = hostIdentity();
      const locks = path.join(area, "lock");
      const home = acquireProviderHomeLock(
        plan.stableLogicalHomeBindingHash,
        locks,
      );
      assert.equal(home.status, "acquired");
      const homeFile = path.join(
        home.lock.reference.directory,
        home.lock.reference.name,
      );
      const observeAuthRecord = (bytes: Buffer) => {
        const { resources, recoveryId } = JSON.parse(
          bytes.toString("utf8"),
        ).operation;
        const checkpoint = resources.checkpoints.find(
          ({ key }: { key: string }) => key === auth,
        );
        const resource = resources.snapshot.resources.find(
          ({ key }: { key: string }) => key === auth,
        );
        return { recoveryId, checkpoint, resource };
      };
      let faultCount = 0;
      let before: Buffer | undefined;
      let candidate: Buffer | undefined;
      let authDockerId: string | undefined;
      let receiptArmed = false;
      const terminal: Array<
        Parameters<typeof callbacks.onCleanupCompleted>[0]
      > = [];
      const verifyDockerBytes = () => {
        assert.ok(before);
        const saved = fs.readFileSync(record);
        if (boundary === "receipt_before_rename") {
          assert.deepEqual(fs.readFileSync(pending), candidate);
          assert.deepEqual(saved, before);
        } else {
          assert.throws(() => fs.lstatSync(pending), { code: "ENOENT" });
          assert.deepEqual(
            saved,
            boundary === "receipt_after_rename" ? candidate : before,
          );
        }
        assert.equal(observeAuthRecord(saved).recoveryId, recoveryId);
      };
      const fail = () => {
        faultCount++;
        throw Error(`fixture_auth_boundary:${boundary}`);
      };
      const rename = fs.renameSync;
      const publication = t.mock.method(
        fs,
        "renameSync",
        (...args: Parameters<typeof rename>) => {
          if (receiptArmed && args[0] === pending && args[1] === record) {
            candidate = fs.readFileSync(pending);
            if (boundary === "receipt_after_rename") rename(...args);
            fail();
          }
          return rename(...args);
        },
      );
      try {
        const completion = await fixture.run(
          {
            ...callbacks,
            onCommandSubmitting(purpose, resources) {
              callbacks.onCommandSubmitting(purpose, resources);
              if (purpose === auth && boundary === "before_issue") {
                before = fs.readFileSync(record);
                fail();
              }
            },
            onResourceCreated(purpose, dockerId, resources) {
              if (purpose !== auth)
                return callbacks.onResourceCreated(
                  purpose,
                  dockerId,
                  resources,
                );
              authDockerId = dockerId;
              if (boundary === "before_provider")
                return callbacks.onResourceCreated(
                  purpose,
                  dockerId,
                  resources,
                );
              before = fs.readFileSync(record);
              if (boundary === "before_receipt") fail();
              receiptArmed = true;
              try {
                callbacks.onResourceCreated(purpose, dockerId, resources);
              } finally {
                receiptArmed = false;
              }
            },
            onProviderSubmitting() {
              assert.equal(boundary, "before_provider");
              before = fs.readFileSync(record);
              fail();
            },
            onCleanupCompleted(observation) {
              terminal.push(observation);
              callbacks.onCleanupCompleted(observation);
            },
          },
          () => home,
          recoveryId,
        );
        assert.equal(faultCount, 1);
        assert.equal(completion.status, "blocked");
        assert.equal(completion.recoveryId, recoveryId);
        assert.equal(completion.providerRequestStarted, false);
        assert.equal(completion.homeLeaseReleased, false);
        assert.equal(terminal.length, 1);
        const [observed] = terminal;
        assert.ok(observed);
        assert.equal(observed.recoveryId, recoveryId);
        assert.equal(observed.processTreeTerminationConfirmed, true);
        assert.equal(observed.containersAbsent, boundary === "before_issue");
        assert.equal(
          observed.resources?.find(({ key }) => key === auth)?.observation,
          boundary === "before_issue" ? "not_requested" : "unknown",
        );
        const beforeCommand =
          boundary === "before_issue" || boundary === "before_provider";
        assert.deepEqual(observed.primaryFailure?.isolationFailure, {
          stepKey:
            boundary === "before_provider" ? "start_provider_attached" : auth,
          stage: "notification",
          reason: "docker_isolation_notification_failed",
          notification: beforeCommand ? "onSubmitting" : "onCreated",
          kind: "threw",
          commandHandleObtained: !beforeCommand,
          responseObserved: !beforeCommand,
          exceptionCode: "unclassified_exception",
        });
        assert.equal(
          observed.resourceSnapshot?.resources.find(({ key }) => key === auth)
            ?.identity.dockerId,
          authDockerId ?? null,
        );
        assert.equal(bound.finish(completion).status, "blocked");
        assert.equal(fixture.calls(), 1);
        const steps = fixture.issuedSteps();
        assert.equal(
          steps.filter((key) => key === auth).length,
          boundary === "before_issue" ? 0 : 1,
        );
        assert.equal(steps.includes("start_provider_attached"), false);
        assert.equal(home.lock.assertLive(), true);
        assert.equal(
          acquireProviderHomeLock(plan.stableLogicalHomeBindingHash, locks)
            .status,
          "blocked",
        );
        assert.deepEqual(hostIdentity(), originalHost);
        assert.deepEqual(
          protectedFiles.map((file) => fs.readFileSync(file)),
          original,
        );
        assert.equal(attempt.observeDockerRecoveryId(), recoveryId);
        assert.ok(before);
        const previous = observeAuthRecord(before);
        assert.equal(previous.checkpoint.submission, "intent_saved");
        const accepted = boundary === "before_provider";
        assert.equal(
          previous.checkpoint.receiptSource,
          accepted ? "docker_create_result" : null,
        );
        assert.equal(
          previous.resource.request,
          accepted ? "issued" : "not_issued",
        );
        assert.equal(
          previous.resource.identity.dockerId,
          accepted ? authDockerId : null,
        );
        if (
          boundary === "receipt_before_rename" ||
          boundary === "receipt_after_rename"
        ) {
          assert.ok(candidate);
          assert.ok(authDockerId);
          const receipt = observeAuthRecord(candidate);
          assert.equal(
            receipt.checkpoint.receiptSource,
            "docker_create_result",
          );
          assert.equal(receipt.resource.request, "issued");
          assert.equal(receipt.resource.identity.dockerId, authDockerId);
          assert.equal(
            attempt.observeDockerUncertainty()?.recoveryId,
            recoveryId,
          );
        }
        verifyDockerBytes();
      } finally {
        publication.mock.restore();
      }

      // 未確認のまま保全した後で、試験が作ったOwnerのハンドルだけを明示的に閉じる。
      assert.equal(
        await abandonOwnedHostOperationGenerationLock(
          mount.managementCapability,
        ),
        true,
      );
      assert.equal(fixture.abandon(), true);
      assert.throws(() => fs.lstatSync(homeFile), { code: "ENOENT" });
      assert.throws(
        () =>
          fs.lstatSync(
            path.join(locks, `coordinator.${opened.recoveryId}.lock`),
          ),
        { code: "ENOENT" },
      );
      assert.equal(attempt.retainExecutionSlot().status, "unconfirmed");
      const launch = attempt.launch.reference;
      assert.ok(
        fs.lstatSync(path.join(launch.directory, launch.name)).isFile(),
      );
      const reacquired = acquireProviderHomeLock(
        plan.stableLogicalHomeBindingHash,
        locks,
      );
      assert.equal(reacquired.status, "acquired");
      assert.equal(reacquired.lock.release(), true);
      assert.throws(() => fs.lstatSync(homeFile), { code: "ENOENT" });
      assert.deepEqual(
        protectedFiles.map((file) => fs.readFileSync(file)),
        original,
      );
      assert.deepEqual(hostIdentity(), originalHost);
      verifyDockerBytes();
      verified = true;
    });
  }
});

test("分割Attemptは元DockerとHostの終端を確認してからTaskを終端する", async (t) => {
  const { area, attempt, plan, notifications, completion, dockerRecoveryId } =
    await prepareWorkDockerCompletionFixture(t);
  assert.equal(attempt.observeDockerRecoveryId(), dockerRecoveryId);
  assert.deepEqual(notifications.finish({ ...completion }), {
    status: "blocked",
    reason: "stage_invalid",
  });
  assert.equal(
    fs.existsSync(path.join(area, "coordinator", plan.operationId)),
    true,
  );
  const taskFile = path.join(
    area,
    "works",
    "tasks",
    `${attempt.item.taskId}.json`,
  );
  const taskKey = createHash("sha256")
    .update(attempt.item.taskId.toLowerCase())
    .digest("hex");
  const competing = path.join(
    area,
    "lock",
    `execution-model.task.${taskKey}.lock`,
  );
  fs.writeFileSync(competing, "fixture contention", { flag: "wx" });
  try {
    assert.deepEqual(notifications.finish(completion), {
      status: "blocked",
      reason: "work_contended",
    });
    assert.equal(
      JSON.parse(fs.readFileSync(taskFile, "utf8")).attempts[0].state,
      "dispatching",
    );
    assert.equal(attempt.launch.assertLive(), true);
    assert.equal(attempt.observeDockerRecoveryId(), null);
    assert.equal(attempt.observeHostRecoveryId(), null);
    assert.equal(
      fs.existsSync(path.join(area, "coordinator", plan.operationId)),
      false,
    );
    const recovery = path.join(area, "recovery");
    const docker = fs
      .readdirSync(recovery)
      .find((name) => name.startsWith("docker-task."));
    assert.ok(docker);
    assert.equal(
      JSON.parse(fs.readFileSync(path.join(recovery, docker), "utf8")).operation
        .phase,
      "terminal",
    );
  } finally {
    fs.rmSync(competing);
  }
  assert.equal(notifications.finish(completion).status, "settled");
  const [stored] = JSON.parse(fs.readFileSync(taskFile, "utf8")).attempts;
  assert.equal(stored.state, "terminal");
  assert.equal(stored.outcome, "cancelled");
  assert.deepEqual(fs.readdirSync(path.join(area, "lock")), []);
});

for (const [stage, nth] of [
  ["Home解放保存", 1],
  ["Host回収前の読取り", 2],
  ["Docker終端保存", 3],
] as const) {
  test(`分割Attemptの${stage}で解放が不明なら元のロックと実行枠を保持する`, async (t) => {
    const { area, attempt, plan, after, completion, notifications } =
      await prepareWorkDockerCompletionFixture(t);
    let releases = 0;
    let retained: string | undefined;
    const remove = fs.rmSync;
    const fault = t.mock.method(
      fs,
      "rmSync",
      (...args: Parameters<typeof remove>) => {
        const target = args[0];
        if (
          typeof target === "string" &&
          path.basename(target).startsWith("execution-model.docker-home.") &&
          ++releases === nth
        ) {
          retained = target;
          throw Error("fixture_docker_settlement_release_failed");
        }
        return remove(...args);
      },
    );
    try {
      assert.equal(notifications.finish(completion).status, "unconfirmed");
    } finally {
      fault.mock.restore();
    }
    assert.ok(retained);
    const evidence = attempt.observeDockerUncertainty();
    assert.equal(evidence?.recoveryId, after.recoveryId);
    assert.equal(
      evidence?.locks[0]?.generation,
      JSON.parse(fs.readFileSync(retained, "utf8")).generation,
    );
    const task = path.join(
      area,
      "works",
      "tasks",
      `${attempt.item.taskId}.json`,
    );
    assert.equal(
      JSON.parse(fs.readFileSync(task, "utf8")).attempts[0].state,
      "dispatching",
    );
    assert.equal(
      fs.existsSync(
        path.join(
          attempt.launch.reference.directory,
          attempt.launch.reference.name,
        ),
      ),
      true,
    );
    assert.equal(
      fs.existsSync(path.join(area, "coordinator", plan.operationId)),
      nth !== 3,
    );
    if (nth !== 3) {
      assert.equal(attempt.launch.assertLive(), false);
      const before = fs.readFileSync(retained);
      assert.deepEqual(notifications.finish(completion), {
        status: "blocked",
        reason: "work_docker_terminal_unavailable",
      });
      assert.deepEqual(fs.readFileSync(retained), before);
      assert.deepEqual(attempt.observeDockerUncertainty(), evidence);
      return;
    }
    const recovery = path.join(area, "recovery");
    const docker = fs
      .readdirSync(recovery)
      .find((name) => name.startsWith("docker-task."));
    assert.ok(docker);
    const dockerFile = path.join(recovery, docker);
    const atTerminal = fs.readFileSync(dockerFile);
    assert.equal(JSON.parse(atTerminal.toString()).operation.phase, "terminal");
    assert.equal(notifications.finish({ ...completion }).status, "blocked");
    fs.rmSync(retained);
    assert.equal(notifications.finish(completion).status, "settled");
    assert.deepEqual(fs.readFileSync(dockerFile), atTerminal);
    assert.equal(
      JSON.parse(fs.readFileSync(task, "utf8")).attempts[0].outcome,
      "cancelled",
    );
    assert.deepEqual(fs.readdirSync(path.join(area, "lock")), []);
  });
}

function recordFixtureWorkDockerResourcesClosed(
  owned: ReturnType<typeof createOwnedOperationDirectories>,
  plan: ReturnType<typeof workDockerPlan>,
  started: Extract<
    NonNullable<ReturnType<typeof registerWorkDockerStart>>,
    { record: unknown }
  >,
) {
  const recoveryId = started.record.operation.recoveryId;
  const keys = [
    "create_subscription_auth_probe",
    "create_provider",
    "create_proxy",
    "create_internal_network",
    "create_egress_network",
  ];
  const { snapshot, cleanup } = createResourceBookFixture(
    plan.ownershipLabel,
    "planned",
    keys,
  );
  const submission = {
    event: "submission",
    key: "create_provider",
    snapshot,
    cleanup,
  } as const;
  const submitted = persistWorkDockerCheckpoint(owned, started, {
    kind: "resource",
    value: submission,
  });
  assert.equal(submitted?.status, "saved");
  const resourceSnapshot = {
    resources: snapshot.resources.map((resource) =>
      resource.key === submission.key
        ? {
            ...resource,
            request: "issued" as const,
            identity: { ...resource.identity, dockerId: "8".repeat(64) },
          }
        : resource,
    ),
  };
  const received = persistWorkDockerCheckpoint(owned, submitted, {
    kind: "resource",
    value: { ...submission, event: "receipt", snapshot: resourceSnapshot },
  });
  assert.equal(received?.status, "saved");
  const observations = resourceSnapshot.resources.map(({ key }) => ({
    key,
    observation:
      key === submission.key ? ("absent" as const) : ("not_requested" as const),
  }));
  const cleaned = persistWorkDockerCheckpoint(owned, received, {
    kind: "cleanup",
    value: { snapshot: resourceSnapshot, observations },
  });
  assert.equal(cleaned?.status, "saved");
  const before = Object.freeze({
    operationId: plan.operationId,
    recoveryId,
    resourceSnapshot,
    resources: observations,
    processTreeTerminationConfirmed: true,
    containersAbsent: true,
    networksAbsent: true,
    primaryFailure: null,
    homeLeaseReleased: false,
  } as const);
  return { before, cleaned, received };
}

test("分割Dockerは元Homeの解放・同じHostの回収・元Executorの終了を確認して終端を保存する", (t) => {
  const { area, input, revoke, restore } = workHostFixture(t);
  const stop = new AbortController();
  const owned = createOwnedOperationDirectories({
    ...input,
    signal: stop.signal,
  });
  const plan = workDockerPlan(owned);
  const started = registerWorkDockerStart(plan, owned);
  assert.equal(started?.status, "saved");
  const recoveryId = started.record.operation.recoveryId;
  const { before, cleaned, received } = recordFixtureWorkDockerResourcesClosed(
    owned,
    plan,
    started,
  );
  const home = acquireProviderHomeLock(
    plan.stableLogicalHomeBindingHash,
    path.join(area, "lock"),
  );
  assert.equal(home.status, "acquired");
  const release = prepareFixtureAttemptHomeRelease(
    before,
    home.lock,
    plan.stableLogicalHomeBindingHash,
  );
  assert.equal(
    prepareWorkDockerSettlement(owned, cleaned, { ...before }),
    null,
  );
  assert.equal(prepareWorkDockerSettlement(owned, received, before), null);
  const prepared = prepareWorkDockerSettlement(owned, cleaned, before);
  assert.ok(prepared);
  assert.equal(
    persistWorkDockerHomeRelease(owned, prepared, {
      ...before,
      homeLeaseReleased: true,
    }),
    null,
  );
  assert.throws(
    () => cleanupOwnedOperationDirectories(owned),
    /work_host_docker_recovery_required/u,
  );
  assert.equal(home.lock.assertLive(), true);
  stop.abort();
  const { after, completion } = release();
  assert.equal(after.homeLeaseReleased, true);
  assert.equal(
    fs.existsSync(
      path.join(home.lock.reference.directory, home.lock.reference.name),
    ),
    false,
  );
  assert.equal(
    persistWorkDockerHomeRelease(owned, { ...prepared }, after),
    null,
  );
  assert.equal(
    persistWorkDockerHomeRelease(owned, prepared, { ...after }),
    null,
  );
  assert.throws(
    () => cleanupOwnedOperationDirectories(owned),
    /work_host_docker_recovery_required/u,
  );
  assert.deepEqual(
    finishWorkDockerStageResources(
      owned,
      prepared,
      after,
      { ...completion },
      () => true,
    ),
    { status: "invalid" },
  );
  assert.deepEqual(
    finishWorkDockerStageResources(
      owned,
      prepared,
      after,
      completion,
      () => false,
    ),
    { status: "settlement_unavailable" },
  );
  assert.deepEqual(
    finishWorkDockerStageResources(
      owned,
      prepared,
      after,
      completion,
      () => true,
    ),
    { status: "released" },
  );
  const records = path.join(area, "recovery");
  const file = fs
    .readdirSync(records)
    .find((name) => name.startsWith("docker-task."));
  assert.ok(file);
  const released = JSON.parse(
    fs.readFileSync(path.join(records, file), "utf8"),
  ).operation;
  assert.equal(released.lease, "released");
  assert.equal(released.phase, "settling");
  assert.equal(released.execution.ownerEffect, "disabled");
  assert.equal(released.outcome, null);
  assert.equal(fs.existsSync(owned.root), true);
  assert.equal(registerWorkDockerStart(plan, owned, { ...prepared }), null);
  assert.equal(registerWorkDockerStart(plan, owned, prepared), null);
  assert.equal(registerWorkDockerStart(plan, owned), null);
  const other = workHostFixture(t);
  const otherOwned = createOwnedOperationDirectories(other.input);
  const otherOutcome = cleanupOwnedOperationDirectories(otherOwned);
  assert.equal(
    verifyOwnedOperationCleanupOutcome(otherOutcome, otherOwned),
    "completed",
  );
  assert.equal(
    persistWorkDockerCompletion(owned, prepared, otherOutcome, completion),
    null,
  );
  revoke();
  assert.throws(
    () => cleanupOwnedOperationDirectories(owned),
    /work_host_docker_recovery_required/u,
  );
  restore();
  const outcome = cleanupOwnedOperationDirectories(owned);
  assert.equal(verifyOwnedOperationCleanupOutcome(outcome, owned), "completed");
  assert.equal(fs.existsSync(owned.root), false);
  assert.equal(persistWorkDockerHomeRelease(owned, prepared, after), null);
  assert.equal(
    persistWorkDockerCompletion(owned, prepared, { ...outcome }, completion),
    null,
  );
  assert.equal(
    persistWorkDockerCompletion(owned, prepared, outcome, { ...completion }),
    null,
  );
  revoke();
  assert.equal(
    persistWorkDockerCompletion(owned, prepared, outcome, completion)?.status,
    "blocked",
  );
  restore();
  let lockFile: string | undefined;
  const remove = fs.rmSync;
  const fault = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      const target = args[0];
      if (
        typeof target === "string" &&
        path.basename(target).startsWith("execution-model.docker-home.")
      ) {
        lockFile = target;
        throw Error("fixture_terminal_lock_release_failed");
      }
      return remove(...args);
    },
  );
  const uncertain = (() => {
    try {
      return persistWorkDockerCompletion(owned, prepared, outcome, completion);
    } finally {
      fault.mock.restore();
    }
  })();
  assert.equal(uncertain?.status, "unconfirmed");
  const evidence = observeWorkDockerRecordFailure(owned, uncertain);
  assert.equal(evidence?.recoveryId, recoveryId);
  assert.equal(evidence?.publication, "confirmed");
  assert.ok(lockFile);
  assert.equal(
    evidence?.locks[0]?.generation,
    JSON.parse(fs.readFileSync(lockFile, "utf8")).generation,
  );
  assert.equal(
    persistWorkDockerCompletion(owned, prepared, outcome, completion)?.status,
    "blocked",
  );
  // 試験で解放を止めた元ロックだけを除き、同じ参照での読戻しを確認する。
  fs.rmSync(lockFile);
  const completed = persistWorkDockerCompletion(
    owned,
    prepared,
    outcome,
    completion,
  );
  assert.equal(completed?.status, "saved");
  assert.equal(completed.record.operation.phase, "terminal");
  assert.equal(completed.record.operation.outcome?.status, "cancelled");
  assert.deepEqual(
    persistWorkDockerCompletion(owned, prepared, outcome, completion),
    completed,
  );
  const final = readRecovery(
    { recoveryId },
    { rootCapability: input.root },
    new AbortController().signal,
  );
  assert.equal(final.record?.kind, "docker_task");
  assert.equal(final.record.hostCleanup, "confirmed");
  assert.equal(final.record.phase, "terminal");
});

/** 実Work記録とHostに、代役のExecutor終了だけを接続する。 @trace ERB-IT-014 */
test("分割Dockerの次段階は前段階の解放を使い、同期再入と先行記録が不明な清掃を拒否する", (t) =>
  verifyWorkDockerStageChain(t, "complete"));

test("分割Dockerの次段階の保存が不明なら前段階の解放を使ってHostを削除しない", (t) =>
  verifyWorkDockerStageChain(t, "start_unconfirmed"));

test("分割Dockerの全段階の読取り後に途中版が現れてもHostを削除しない", (t) =>
  verifyWorkDockerStageChain(t, "late_pending"));

test("分割Dockerの変更要求を承認として保存できない", (t) =>
  verifyWorkDockerStageChain(t, "changes_requested"));

test("継続判断の指摘は同じ件数でも元のレビューから付け替えられない", (t) =>
  verifyWorkDockerStageChain(t, "forged_findings"));

async function verifyWorkDockerStageChain(
  t: test.TestContext,
  scenario:
    | "complete"
    | "start_unconfirmed"
    | "late_pending"
    | "changes_requested"
    | "forged_findings",
) {
  const { area, input, onNextCheck } = workHostFixture(t);
  const access = {
    root: { directory: path.dirname(area) },
    principalId: "principal-a",
    revalidate: input.recordingCurrent,
    confirmWorkspace: () => true,
  };
  const taskId = "stage-chain-task";
  const workspaceId = "direct";
  assert.equal(
    createAuthorizedWorkDefinition(
      access,
      {
        kind: "task",
        id: taskId,
        objectiveId: null,
        definition: {
          instruction: "動作を確認",
          acceptanceCriteria: ["検証できる"],
          allowedPaths: ["target.txt"],
          readPaths: [],
        },
      },
      () => true,
    ).status,
    "created",
  );
  const accepted = admitAuthorizedWorkAttempt(access, {
    kind: "task",
    taskId,
    workspaceId,
  });
  assert.equal(accepted.status, "queued");
  const attemptId = accepted.attemptId;
  const handoff = await prepareAuthorizedWorkHandoff(access, workspaceId, {
    taskId,
    attemptId,
  });
  assert.equal(handoff.status, "prepared");
  const lease = handoff.bindCleanup(() => true);
  assert.ok(lease);
  const owned = createOwnedOperationDirectories({
    ...input,
    workAttempt: {
      taskId,
      attemptId,
      workspaceId,
      launchGeneration: handoff.launch.reference.generation,
    },
    workDefinition: handoff.definition,
    bindWorkHostOperation: lease.bindHostOperation,
    recordingCurrent: lease.isCurrent,
    executionCurrent: handoff.launch.assertLive,
  });
  const selections = taskExecutionSelections("claude");
  const edit = {
    ...workDockerPlan(owned),
    executionSelection: selections.executor,
    recoveryCorrelationId: attemptId,
  };
  const review = {
    ...edit,
    provider: selections.reviewer.provider,
    executionSelection: selections.reviewer,
    workspaceMountMode: "read_only" as const,
    stableLogicalHomeBindingHash: "d".repeat(64),
    providerHomeIdentityHash: "e".repeat(64),
  };
  const observedReview =
    scenario === "changes_requested" || scenario === "forged_findings"
      ? ({ decision: "changes_requested", findingCount: 1 } as const)
      : ({ decision: "approved", findingCount: 0 } as const);
  const diagnostic = {
    severity: "medium",
    path: "target.txt",
    category: "implementation_defect",
    criterionNumber: 1,
    messageSha256: "c".repeat(64),
  } as const;
  const finding = { ...diagnostic, message: "検証結果に不足があります" };
  const settleStage = (
    plan: typeof edit,
    start: Extract<
      NonNullable<ReturnType<typeof registerWorkDockerStart>>,
      { record: unknown }
    >,
  ) => {
    const { before, cleaned } = recordFixtureWorkDockerResourcesClosed(
      owned,
      plan,
      start,
    );
    const home = acquireProviderHomeLock(
      plan.stableLogicalHomeBindingHash,
      path.join(area, "lock"),
    );
    assert.equal(home.status, "acquired");
    const release = prepareFixtureAttemptHomeRelease(
      before,
      home.lock,
      plan.stableLogicalHomeBindingHash,
      "completed",
      plan.workspaceMountMode === "read_only"
        ? {
            ...observedReview,
            findingDiagnostics: observedReview.findingCount ? [diagnostic] : [],
          }
        : null,
      plan.workspaceMountMode === "read_only" && observedReview.findingCount
        ? [finding]
        : null,
    );
    const token = prepareWorkDockerSettlement(owned, cleaned, before);
    assert.ok(token);
    return { token, ...release() };
  };
  const first = registerWorkDockerStart(edit, owned);
  assert.equal(first?.status, "saved");
  const edited = settleStage(edit, first);
  assert.deepEqual(
    finishWorkDockerStageResources(
      owned,
      edited.token,
      edited.after,
      edited.completion,
      lease.isCurrent,
    ),
    { status: "released" },
  );
  if (scenario === "start_unconfirmed") {
    const recovery = path.join(area, "recovery");
    const rename = fs.renameSync;
    const fault = t.mock.method(
      fs,
      "renameSync",
      (...args: Parameters<typeof rename>) => {
        const destination = String(args[1]);
        if (
          path.dirname(destination) === recovery &&
          path.basename(destination).startsWith("docker-task.")
        )
          throw Error("fixture_next_stage_publication_interrupted");
        return rename(...args);
      },
    );
    try {
      const uncertain = registerWorkDockerStart(review, owned, edited.token);
      assert.equal(uncertain?.status, "unconfirmed");
      assert.ok(observeWorkDockerRecordFailure(owned, uncertain)?.recoveryId);
    } finally {
      fault.mock.restore();
    }
    assert.deepEqual(
      finishWorkDockerResources(
        owned,
        edited.token,
        edited.after,
        edited.completion,
        lease.isCurrent,
        () => assert.fail(),
      ),
      { status: "settlement_unavailable" },
    );
    assert.equal(fs.existsSync(owned.root), true);
    assert.equal(handoff.launch.assertLive(), true);
    return;
  }
  let attemptedDuringStart = false;
  onNextCheck(() => {
    attemptedDuringStart = true;
    assert.equal(registerWorkDockerStart(review, owned, edited.token), null);
    assert.throws(
      () => cleanupOwnedOperationDirectories(owned),
      /work_host_docker_recovery_required/u,
    );
  });
  const next = registerWorkDockerStart(review, owned, edited.token);
  assert.equal(next?.status, "saved");
  assert.equal(attemptedDuringStart, true);
  assert.deepEqual(
    finishWorkDockerResources(
      owned,
      edited.token,
      edited.after,
      edited.completion,
      lease.isCurrent,
      () => assert.fail(),
    ),
    { status: "settlement_unavailable" },
  );
  assert.equal(fs.existsSync(owned.root), true);

  const reviewed = settleStage(review, next);
  if (scenario === "forged_findings") {
    const release = ({
      token,
      after,
      completion,
    }: ReturnType<typeof settleStage>) =>
      assert.equal(
        finishWorkDockerStageResources(
          owned,
          token,
          after,
          completion,
          lease.isCurrent,
        ).status,
        "released",
      );
    release(reviewed);
    const correction = { ...edit, taskAttempt: 1 };
    const editing = registerWorkDockerStart(correction, owned, reviewed.token);
    assert.equal(editing?.status, "saved");
    const corrected = settleStage(correction, editing);
    release(corrected);
    const repeat = { ...review, taskAttempt: 1 };
    const reviewing = registerWorkDockerStart(repeat, owned, corrected.token);
    assert.equal(reviewing?.status, "saved");
    const rereviewed = settleStage(repeat, reviewing);
    const closed = finishWorkDockerResources(
      owned,
      rereviewed.token,
      rereviewed.after,
      rereviewed.completion,
      lease.isCurrent,
      () => {},
    );
    assert.equal(closed.status, "recorded");
    const summary = { ...observedReview, roundCount: 1 };
    const task = path.join(area, "works", "tasks", `${taskId}.json`);
    const original = fs.readFileSync(task);
    assert.equal(
      lease.settleReviewedDocker(closed.stages, "paused", summary, {
        roundLimit: 1,
        selections,
        findings: [{ ...finding, message: "すり替えた指摘" }],
      }).result.status,
      "blocked",
    );
    assert.deepEqual(fs.readFileSync(task), original);
    assert.equal(handoff.launch.assertLive(), true);
    assert.equal(
      lease.settleReviewedDocker(closed.stages, "paused", summary, {
        roundLimit: 1,
        selections,
        findings: [finding],
      }).result.status,
      "settled",
    );
    return;
  }
  const directory = path.join(area, "recovery");
  const dockerFiles = fs
    .readdirSync(directory)
    .filter((name) => name.startsWith("docker-task."))
    .map((name) => path.join(directory, name));
  assert.equal(dockerFiles.length, 2);
  const firstFile = dockerFiles.find(
    (file) =>
      JSON.parse(fs.readFileSync(file, "utf8")).operation.recoveryId ===
      first.record.operation.recoveryId,
  );
  assert.ok(firstFile);
  const firstBefore = fs.readFileSync(firstFile);
  let hostCleanups = 0;
  const finish = () =>
    finishWorkDockerResources(
      owned,
      reviewed.token,
      reviewed.after,
      reviewed.completion,
      lease.isCurrent,
      () => hostCleanups++,
    );
  if (scenario === "late_pending") {
    const lastFile = dockerFiles.find((file) => file !== firstFile);
    assert.ok(lastFile);
    const lastPending = `${lastFile}.pending`;
    const hostFile = path.join(directory, `${owned.hostRecoveryId}.json`);
    let inserted = false;
    const rename = fs.renameSync;
    const fault = t.mock.method(
      fs,
      "renameSync",
      (...args: Parameters<typeof rename>) => {
        rename(...args);
        if (
          !inserted &&
          String(args[1]) === hostFile &&
          JSON.parse(fs.readFileSync(hostFile, "utf8")).record.cleanup ===
            "pending"
        ) {
          fs.copyFileSync(lastFile, lastPending, fs.constants.COPYFILE_EXCL);
          inserted = true;
        }
      },
    );
    try {
      assert.equal(finish().status, "cleanup_unconfirmed");
      assert.equal(inserted, true);
      assert.equal(hostCleanups, 0);
      assert.equal(fs.existsSync(owned.root), true);
      assert.deepEqual(fs.readFileSync(firstFile), firstBefore);
    } finally {
      fault.mock.restore();
      if (inserted) fs.unlinkSync(lastPending);
    }
    return;
  }
  const pending = `${firstFile}.pending`;
  fs.writeFileSync(pending, firstBefore, { flag: "wx" });
  try {
    assert.equal(finish().status, "cleanup_unconfirmed");
    assert.equal(hostCleanups, 0);
    assert.equal(fs.existsSync(owned.root), true);
    assert.deepEqual(fs.readFileSync(firstFile), firstBefore);
  } finally {
    fs.unlinkSync(pending);
  }
  const closed = finish();
  assert.equal(closed.status, "recorded");
  assert.equal(hostCleanups, 1);
  assert.equal(fs.existsSync(owned.root), false);
  assert.deepEqual(finish(), closed);
  assert.equal(hostCleanups, 1);
  for (const file of dockerFiles)
    assert.equal(
      JSON.parse(fs.readFileSync(file, "utf8")).operation.phase,
      "terminal",
    );
  assert.equal(handoff.launch.assertLive(), true);
  const reviewSummary = {
    ...observedReview,
    roundCount: 0,
  } as const;
  assert.equal(lease.settleDocker(closed.terminal).result.status, "blocked");
  assert.equal(
    lease.settleReviewedDocker(closed.stages.slice(0, 1), "failed").result
      .status,
    "blocked",
  );
  assert.equal(
    lease.settleReviewedDocker(closed.stages, "completed", {
      ...reviewSummary,
      roundCount: 1,
    }).result.status,
    "blocked",
  );
  assert.equal(
    lease.settleReviewedDocker(closed.stages, "completed", {
      decision: "changes_requested",
      findingCount: 2,
      roundCount: 0,
    }).result.status,
    "blocked",
  );
  const outcome = scenario === "changes_requested" ? "failed" : "completed";
  if (outcome === "failed") {
    assert.equal(
      lease.settleReviewedDocker(closed.stages, "completed", {
        decision: "approved",
        findingCount: 0,
        roundCount: 0,
      }).result.status,
      "blocked",
    );
    assert.equal(handoff.launch.assertLive(), true);
  }
  assert.equal(
    lease.settleReviewedDocker(closed.stages, outcome, reviewSummary).result
      .status,
    "settled",
  );
  const file = path.join(area, "works", "tasks", `${taskId}.json`);
  const attempt = JSON.parse(fs.readFileSync(file, "utf8")).attempts[0];
  assert.equal(attempt.outcome, outcome);
  assert.deepEqual(attempt.review, reviewSummary);
}
