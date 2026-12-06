/**
 * 新配置の受付、所属単位の実排他、Queueの同一Attemptへの再入場を検証する。
 * @responsibility 異なる受付が同じTaskを起動対象として取得しないことを確認する。
 * @trace PRL-IT-013
 * @trace PRL-IT-014
 * @level IT
 * @boundary 分割保存候補の実ファイルと共通Lock。公開入口と実行先は対象外。
 */

import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { acquireLock } from "@qual-lab/crdd-lock";
import { ExecutionStorageBlockedError } from "../../src/storage/blocked-error.ts";
import {
  acquireWorkPreparationLock,
  observeWorkDefinitionRepository,
  readExecutionStorageBinding,
} from "../../src/storage/lock.ts";
import {
  admitAuthorizedWorkAttempt,
  admitWork,
  advanceAuthorizedWorkObjective,
  applyAuthorizedWorkContinuationDecision,
  cancelAuthorizedWorkAttempt,
  endAuthorizedWorkObjective,
  readAuthorizedWorkAttempt,
  redeliverAuthorizedWorkAttempt,
  registerAuthorizedWorkDecision,
  resumeAuthorizedWorkObjectiveAttempt,
  setAuthorizedWorkObjectivePaused,
} from "../../src/work/admission.ts";
import {
  answerAuthorizedWorkDecision,
  applyAuthorizedWorkAcceptanceDecision,
  closeAuthorizedWorkDecision,
  listAuthorizedWorkDecisions,
  observeOpenWorkDecision,
  readAuthorizedWorkDecision,
  readAuthorizedWorkObjectiveAcceptance,
} from "../../src/work/decision.ts";
import {
  captureWorkWriteRecovery,
  createAuthorizedWorkDefinition,
  createAuthorizedWorkWorkspace,
  createWorkDefinition,
  deleteWorkDefinition as deleteAuthorizedWorkDefinition,
  listAuthorizedWorkTasks,
  readAuthorizedWorkDefinition,
  readWorkWriteRecovery,
  updateAuthorizedWorkDefinition,
} from "../../src/work/definition.ts";
import { prepareAuthorizedWorkHandoff } from "../../src/work/handoff.ts";
import { resumePausedWork } from "../../src/work/lifecycle.ts";
import {
  acquireWorkScopeLock,
  scopeName,
  workTopologyLock,
} from "../../src/work/lock.ts";
import {
  listAuthorizedWorkObjectives,
  readAuthorizedWorkObjectiveDetail,
  readAuthorizedWorkObjectiveProgress,
} from "../../src/work/objective.ts";
import {
  listAuthorizedWorkspaces,
  observeAuthorizedWorkspaceRegistration,
  observeWorkStorageArea,
  prepareWorkStorage,
  recoverDirectWorkInitialization,
  renameAuthorizedWorkWorkspace,
  runAuthorizedWorkWorkspaceMutation,
} from "../../src/work/storage.ts";
import { createRepositoryTestDirectory } from "../support/repository-test-directory.ts";

const isolated = "12345678-0000-4000-8000-000000000001";

function prepareWorkHandoff(root: string, workspaceId: string) {
  return prepareAuthorizedWorkHandoff(
    {
      root: { directory: root },
      principalId: "test-work-owner",
      revalidate: () => true,
      confirmWorkspace: () => true,
    },
    workspaceId,
  );
}
const taskDefinition = {
  instruction: "変更を検証する",
  acceptanceCriteria: ["試験が通る"],
  allowedPaths: ["src/code.ts"],
  readPaths: ["README.md"],
};
const objectiveDefinition = {
  purpose: "品質を維持する",
  acceptanceCriteria: ["回帰が通る"],
};

function requestInChild(source: string) {
  return new Promise<unknown>((resolve, reject) => {
    const child = spawn(
      process.execPath,
      ["--input-type=module", "-e", source],
      {
        stdio: ["ignore", "ignore", "inherit", "ipc"],
        windowsHide: true,
        timeout: 10_000,
      },
    );
    let result: unknown;
    child.on("message", (value) => {
      result = value;
    });
    child.once("error", reject);
    child.once("close", (code) => {
      if (code === 0 && result !== undefined) resolve(result);
      else reject(new Error("work_admission_child_unconfirmed"));
    });
  });
}

function fixture(t: test.TestContext) {
  const { path: root, cleanup } =
    createRepositoryTestDirectory("work-admission-");
  t.after(cleanup);
  const area = path.join(root, ".crdd");
  const target = (...parts: string[]) => path.join(area, ...parts);
  const write = (parts: string[], value: unknown) => {
    const stored =
      parts[0] === "works" && value && typeof value === "object"
        ? {
            definition:
              parts[1] === "tasks" ? taskDefinition : objectiveDefinition,
            ...value,
          }
        : value;
    fs.writeFileSync(target(...parts), `${JSON.stringify(stored, null, 2)}\n`);
  };
  const read = (...parts: string[]): unknown =>
    JSON.parse(fs.readFileSync(target(...parts), "utf8"));
  for (const parts of [
    ["lock"],
    ["recovery"],
    ["works", "objectives"],
    ["works", "tasks"],
    ["works", "decisions"],
    ["workspaces", "direct"],
    ["workspaces", isolated, "worktree"],
  ])
    fs.mkdirSync(target(...parts), { recursive: true });
  for (const workspace of ["direct", isolated])
    write(["workspaces", workspace, "queue.json"], []);
  write(["workspaces", isolated, "workspace.json"], { name: "Isolation" });
  write(["works", "objectives", "objective-a.json"], {
    id: "objective-a",
    taskIds: ["first-task", "later-task"],
    state: "idle",
  });
  for (const [id, objectiveId] of [
    ["first-task", "objective-a"],
    ["later-task", "objective-a"],
    ["single-task", null],
  ]) {
    write(["works", "tasks", `${id}.json`], { id, objectiveId, attempts: [] });
  }
  return { root, read, write, target };
}

const objective = {
  kind: "objective",
  objectiveId: "objective-a",
  firstTaskId: "first-task",
  attemptId: "first-attempt",
  workspaceId: "direct",
} as const;
const later = {
  kind: "task",
  taskId: "later-task",
  attemptId: "later-attempt",
  workspaceId: isolated,
} as const;
const first = { taskId: objective.firstTaskId, attemptId: objective.attemptId };

test("マージ競合中の単発限定受付・引渡しはObjective所属Taskを動かさない", async (t) => {
  const { root, read } = fixture(t);
  const access = {
    root: { directory: root },
    principalId: "test-work-owner",
    revalidate: () => true,
  };
  const request = {
    kind: "task",
    taskId: "later-task",
    workspaceId: "direct",
  } as const;
  assert.deepEqual(
    admitAuthorizedWorkAttempt(access, { ...request, standaloneOnly: true }),
    {
      status: "blocked",
      reason: "task_in_use",
    },
  );
  assert.deepEqual(read("workspaces", "direct", "queue.json"), []);
  const admitted = admitAuthorizedWorkAttempt(access, request);
  assert.equal(admitted.status, "queued");
  const original = read("works", "tasks", "later-task.json");
  assert.deepEqual(
    await prepareAuthorizedWorkHandoff(
      { ...access, confirmWorkspace: () => "standalone_only" },
      "direct",
      { taskId: admitted.taskId, attemptId: admitted.attemptId },
      "standalone",
    ),
    { status: "blocked", reason: "workspace_unavailable" },
  );
  assert.deepEqual(read("works", "tasks", "later-task.json"), original);
  assert.deepEqual(read("workspaces", "direct", "queue.json"), [
    { taskId: admitted.taskId, attemptId: admitted.attemptId },
  ]);
});

test("即時実行の受付は先客またはObjectiveの所有中にTaskやQueueを書かない", async (t) => {
  for (const busy of ["queued", "objective", "dispatch"] as const) {
    await t.test(busy, (testContext) => {
      const { root, target, read, write } = fixture(testContext);
      const access = {
        root: { directory: root },
        principalId: "test-work-owner",
        revalidate: () => true,
      };
      const queue = ["workspaces", "direct", "queue.json"] as const;
      let releaseDispatch: (() => boolean) | undefined;
      if (busy === "queued")
        assert.equal(admitWork(root, objective).status, "queued");
      if (busy === "objective")
        write(["works", "objectives", "objective-a.json"], {
          id: "objective-a",
          taskIds: ["first-task", "later-task"],
          state: "paused",
          workspaceId: "direct",
          first,
        });
      if (busy === "dispatch") {
        const binding = readExecutionStorageBinding(root);
        assert.ok(binding);
        const holding = acquireWorkScopeLock(
          { binding, lockDirectory: target("lock") },
          "dispatch",
          "direct",
        );
        assert.equal(holding.status, "acquired");
        if (holding.status === "acquired")
          releaseDispatch = () => holding.lock.release();
      }
      try {
        const savedQueue = fs.readFileSync(target(...queue));
        assert.deepEqual(
          admitAuthorizedWorkAttempt(access, {
            kind: "task",
            taskId: "single-task",
            workspaceId: "direct",
            onlyIfIdle: true,
          }),
          { status: "blocked", reason: "workspace_busy" },
        );
        assert.deepEqual(fs.readFileSync(target(...queue)), savedQueue);
        assert.deepEqual(read("works", "tasks", "single-task.json"), {
          id: "single-task",
          objectiveId: null,
          definition: taskDefinition,
          attempts: [],
        });
      } finally {
        if (releaseDispatch) assert.equal(releaseDispatch(), true);
      }
    });
  }
});

test("即時実行の受付は先頭の同じ未引渡しだけを再送し、通常受付は続けられる", (t) => {
  const { root, read, write } = fixture(t);
  const access = {
    root: { directory: root },
    principalId: "test-work-owner",
    revalidate: () => true,
  };
  const request = {
    kind: "task",
    taskId: "single-task",
    workspaceId: "direct",
    onlyIfIdle: true,
  } as const;
  const accepted = admitAuthorizedWorkAttempt(access, request);
  assert.equal(accepted.status, "queued");
  if (accepted.status !== "queued") return;
  write(["works", "tasks", "another-task.json"], {
    id: "another-task",
    objectiveId: null,
    attempts: [],
  });
  const queued = admitAuthorizedWorkAttempt(access, {
    kind: "task",
    taskId: "another-task",
    workspaceId: "direct",
  });
  assert.equal(queued.status, "queued");
  if (queued.status !== "queued") return;
  assert.deepEqual(admitAuthorizedWorkAttempt(access, request), {
    ...accepted,
    resumed: true,
  });
  assert.deepEqual(read("workspaces", "direct", "queue.json"), [
    { taskId: request.taskId, attemptId: accepted.attemptId },
    { taskId: "another-task", attemptId: queued.attemptId },
  ]);
});

test("即時実行の受付は実行枠の取得・解放が不明なら元の回復参照を返す", async (t) => {
  for (const phase of ["acquire", "busy", "queued"] as const) {
    await t.test(phase, (testContext) => {
      const { root, target, read } = fixture(testContext);
      const access = {
        root: { directory: root },
        principalId: "test-work-owner",
        revalidate: () => true,
      };
      if (phase === "busy")
        assert.equal(admitWork(root, objective).status, "queued");
      const name = scopeName("dispatch", "direct");
      const file = target("lock", name);
      const open = fs.openSync;
      const write = fs.writeFileSync;
      const remove = fs.rmSync;
      let descriptor: number | undefined;
      const capture = testContext.mock.method(
        fs,
        "openSync",
        (...args: Parameters<typeof open>) => {
          const fd = open(...args);
          if (args[0] === file && args[1] === "wx+") descriptor = fd;
          return fd;
        },
      );
      const fault =
        phase === "acquire"
          ? testContext.mock.method(
              fs,
              "writeFileSync",
              (...args: Parameters<typeof write>) => {
                if (descriptor !== undefined && args[0] === descriptor) {
                  descriptor = undefined;
                  throw new Error("fixture_dispatch_initialization_unknown");
                }
                write(...args);
              },
            )
          : testContext.mock.method(
              fs,
              "rmSync",
              (...args: Parameters<typeof remove>) => {
                if (args[0] === file)
                  throw new Error("fixture_dispatch_release_unknown");
                remove(...args);
              },
            );
      let result: ReturnType<typeof admitAuthorizedWorkAttempt>;
      try {
        result = admitAuthorizedWorkAttempt(access, {
          kind: "task",
          taskId: "single-task",
          workspaceId: "direct",
          onlyIfIdle: true,
        });
      } finally {
        fault.mock.restore();
        capture.mock.restore();
      }
      assert.equal(result.status, "unconfirmed");
      assert.ok("recoveryId" in result && result.recoveryId);
      assert.equal(fs.existsSync(file), true);
      const recorded = {
        status: "recorded",
        lockCount: 1,
        gitIgnoreRecoveryRequired: false,
      };
      const observed = readWorkWriteRecovery(
        { ...access, purpose: "recovery" },
        result.recoveryId,
      );
      if (phase === "queued") {
        assert.ok("attemptId" in result && result.attemptId);
        assert.deepEqual(observed, {
          ...recorded,
          attempt: {
            kind: "attempt",
            taskId: "single-task",
            attemptId: result.attemptId,
            workspaceId: "direct",
          },
        });
        assert.deepEqual(read("workspaces", "direct", "queue.json"), [
          { taskId: "single-task", attemptId: result.attemptId },
        ]);
      } else {
        assert.equal(Object.hasOwn(result, "attemptId"), false);
        assert.deepEqual(observed, {
          ...recorded,
          workspaceAdmission: {
            kind: "workspace-admission",
            taskId: "single-task",
            workspaceId: "direct",
          },
        });
        assert.deepEqual(
          read("workspaces", "direct", "queue.json"),
          phase === "busy" ? [first] : [],
        );
      }
      const recovery = read("recovery", `${result.recoveryId}.json`) as {
        locks: { name: string; generation: string }[];
      };
      assert.equal(recovery.locks[0]?.name, name);
      assert.match(recovery.locks[0]?.generation ?? "", /^[a-f0-9-]{36}$/u);
      if (phase !== "acquire")
        assert.equal(
          recovery.locks[0]?.generation,
          (read("lock", name) as { generation: string }).generation,
        );
    });
  }
});

test("即時実行の再認可中にロック領域が替わると実行枠を取得しない", (t) => {
  const { root, target } = fixture(t);
  const dispatch = target("lock", scopeName("dispatch", "direct"));
  const open = fs.openSync;
  let claims = 0;
  const observation = t.mock.method(
    fs,
    "openSync",
    (...args: Parameters<typeof open>) => {
      if (args[0] === dispatch && args[1] === "wx+") claims++;
      return open(...args);
    },
  );
  try {
    assert.deepEqual(
      admitWork(
        root,
        {
          kind: "task",
          taskId: "single-task",
          attemptId: "attempt-one",
          workspaceId: "direct",
          onlyIfIdle: true,
        },
        () => {
          fs.renameSync(target("lock"), target("lock-before"));
          fs.mkdirSync(target("lock"));
          return true;
        },
      ),
      { status: "blocked", reason: "storage_unavailable" },
    );
    assert.equal(claims, 0);
    assert.deepEqual(fs.readdirSync(target("lock")), []);
  } finally {
    observation.mock.restore();
  }
});

test("最初のObjective作成だけが空のWork保存を準備し、通常作成は初期化ロックを待たない", (t) => {
  const directory = createRepositoryTestDirectory("work-first-definition-");
  t.after(directory.cleanup);
  const root = directory.path;
  const request = {
    kind: "objective",
    id: "first-objective",
    definition: objectiveDefinition,
  };
  let allowed = false;
  let preparatoryEffects = 0;
  const create = (input: unknown, permitted: boolean) =>
    createAuthorizedWorkDefinition(
      {
        root: { directory: root },
        principalId: "owner",
        revalidate: () => allowed,
      },
      input,
      () => permitted,
      () => {
        preparatoryEffects++;
        return true;
      },
    );
  assert.deepEqual(create(request, true), {
    status: "blocked",
    reason: "not_authorized",
  });
  allowed = true;
  let inputHooks = 0;
  for (const invalid of [
    {},
    { ...request, id: "../outside" },
    {
      ...request,
      get definition() {
        inputHooks++;
        return objectiveDefinition;
      },
    },
    new Proxy(request, {
      ownKeys(value) {
        inputHooks++;
        return Reflect.ownKeys(value);
      },
    }),
    {
      kind: "task",
      id: "invalid-path",
      objectiveId: null,
      definition: { ...taskDefinition, allowedPaths: ["../outside"] },
    },
  ]) {
    assert.deepEqual(create(invalid, true), {
      status: "blocked",
      reason: "invalid_input",
    });
  }
  assert.equal(inputHooks, 0);
  assert.deepEqual(create(request, false), {
    status: "blocked",
    reason: "definition_not_permitted",
  });
  assert.equal(
    create(
      {
        kind: "task",
        id: "owned-task",
        objectiveId: "missing-objective",
        definition: taskDefinition,
      },
      true,
    ).status,
    "blocked",
  );
  const area = path.join(root, ".crdd");
  assert.equal(fs.existsSync(area), false);
  assert.equal(preparatoryEffects, 0);
  const templateMarker = path.join(area, "workspaces", ".gitkeep");
  fs.mkdirSync(path.dirname(templateMarker), { recursive: true });
  fs.writeFileSync(templateMarker, "");
  const binding = readExecutionStorageBinding(root);
  assert.ok(binding);
  const preparing = acquireWorkPreparationLock(binding, root);
  assert.equal(preparing.status, "acquired");
  try {
    assert.equal(create(request, true).status, "blocked");
    assert.equal(fs.existsSync(path.join(area, "works")), false);
    assert.equal(preparatoryEffects, 0);
  } finally {
    assert.equal(preparing.lock.release(), true);
  }
  assert.deepEqual(create(request, true), {
    status: "created",
    id: request.id,
  });
  assert.deepEqual(
    JSON.parse(
      fs.readFileSync(
        path.join(area, "workspaces", "direct", "queue.json"),
        "utf8",
      ),
    ),
    [],
  );
  const held = acquireWorkPreparationLock(binding, root);
  assert.equal(held.status, "acquired");
  const queueUpdate = path.join(
    area,
    "workspaces",
    "direct",
    "queue.json.pending",
  );
  fs.writeFileSync(queueUpdate, "fixture\n");
  try {
    assert.deepEqual(create({ ...request, id: "second-objective" }, true), {
      status: "created",
      id: "second-objective",
    });
  } finally {
    assert.equal(held.lock.release(), true);
  }
  assert.equal(preparatoryEffects, 1);
  assert.equal(fs.readFileSync(templateMarker, "utf8"), "");
  assert.equal(fs.readFileSync(queueUpdate, "utf8"), "fixture\n");
});

test("初回準備中に共通保存領域の実体が変わったら定義もQueueも確定しない", (t) => {
  const fixture = createRepositoryTestDirectory("work-first-parent-changed-");
  t.after(fixture.cleanup);
  const root = { directory: fixture.path };
  const area = path.join(root.directory, ".crdd");
  const marker = path.join(area, "workspaces", ".gitkeep");
  const queueCandidate = path.join(
    path.dirname(marker),
    "direct.pending",
    "queue.json.pending",
  );
  fs.mkdirSync(path.dirname(marker), { recursive: true });
  fs.writeFileSync(marker, "");
  let preparing = false;
  let observedDifferentIdentity = false;
  let candidateOpens = 0;
  const open = fs.openSync;
  const publication = t.mock.method(
    fs,
    "openSync",
    (...args: Parameters<typeof open>) => {
      if (preparing && args[0] === queueCandidate) candidateOpens++;
      return open(...args);
    },
  );
  const lstat = fs.lstatSync;
  const identity = t.mock.method(fs, "lstatSync", ((
    ...args: Parameters<typeof lstat>
  ) => {
    const value = lstat(...args);
    if (preparing && args[0] === area && typeof value?.ino === "bigint") {
      observedDifferentIdentity = true;
      const changed = Object.create(value);
      Object.defineProperty(changed, "ino", { value: value.ino + 1n });
      return changed;
    }
    return value;
  }) as typeof lstat);
  try {
    const created = createAuthorizedWorkDefinition(
      { root, principalId: "owner", revalidate: () => true },
      {
        kind: "objective",
        id: "first-objective",
        definition: objectiveDefinition,
      },
      () => true,
      () => {
        preparing = true;
        return true;
      },
    );
    assert.equal(created.status, "unconfirmed");
  } finally {
    identity.mock.restore();
    publication.mock.restore();
  }
  assert.equal(observedDifferentIdentity, true);
  assert.equal(candidateOpens, 0);
  assert.equal(fs.existsSync(path.join(area, "works")), false);
  assert.deepEqual(fs.readdirSync(path.dirname(marker)), [".gitkeep"]);
  assert.equal(fs.readFileSync(marker, "utf8"), "");
});

test("初回作成は未初期化と現行の準備状態を区別する", async (t) => {
  for (const situation of [
    "uninitialized",
    "direct-pending",
    "missing-formal-queue",
    "empty-preparation",
    "missing-live-area",
    "nonempty-template-marker",
  ] as const) {
    await t.test(situation, (sub) => {
      const directory = createRepositoryTestDirectory("work-first-definition-");
      sub.after(directory.cleanup);
      const area = path.join(directory.path, ".crdd");
      const preserved =
        situation === "uninitialized"
          ? null
          : situation === "direct-pending"
            ? path.join(area, "workspaces", "direct.pending", "queue.json")
            : situation === "missing-live-area" ||
                situation === "missing-formal-queue"
              ? path.join(area, "works", "tasks", "retained.json")
              : situation === "nonempty-template-marker"
                ? path.join(area, "workspaces", ".gitkeep")
                : path.join(area, "workspaces", "direct", "queue.json");
      const original =
        situation === "empty-preparation" || situation === "direct-pending"
          ? "[]\n"
          : "fixture\n";
      if (preserved) {
        fs.mkdirSync(path.dirname(preserved), { recursive: true });
        fs.writeFileSync(preserved, original);
      }
      if (
        situation === "direct-pending" ||
        situation === "missing-formal-queue"
      ) {
        for (const name of ["works/tasks", "works/objectives", "lock"])
          fs.mkdirSync(path.join(area, name), { recursive: true });
        if (situation === "missing-formal-queue")
          fs.mkdirSync(path.join(area, "workspaces", "direct"), {
            recursive: true,
          });
      }
      if (situation === "empty-preparation")
        fs.mkdirSync(path.join(area, "works", "tasks"), { recursive: true });
      if (
        situation === "direct-pending" ||
        situation === "missing-formal-queue" ||
        situation === "uninitialized"
      )
        assert.deepEqual(
          listAuthorizedWorkspaces(
            {
              root: { directory: directory.path },
              principalId: "owner",
              revalidate: () => true,
            },
            { limit: 20 },
          ),
          situation === "uninitialized"
            ? {
                status: "available",
                value: { workspaces: [], continuation: null },
              }
            : { status: "blocked", reason: "storage_unavailable" },
        );
      let preparatoryEffects = 0;
      const result = createAuthorizedWorkDefinition(
        {
          root: { directory: directory.path },
          principalId: "owner",
          revalidate: () => true,
        },
        {
          kind: "objective",
          id: "first-objective",
          definition: objectiveDefinition,
        },
        () => true,
        () => {
          preparatoryEffects++;
          return true;
        },
      );
      const created =
        situation === "empty-preparation" || situation === "uninitialized";
      assert.equal(result.status, created ? "created" : "blocked");
      assert.equal(preparatoryEffects, situation === "uninitialized" ? 1 : 0);
      if (preserved) assert.equal(fs.readFileSync(preserved, "utf8"), original);
      assert.equal(
        fs.existsSync(
          path.join(area, "works", "objectives", "first-objective.json"),
        ),
        created,
      );
    });
  }
});

test("初回作成のDirect出版が止まっても、自動で再発行せず同じ空Queueを明示回復する", (t) => {
  const fixture = createRepositoryTestDirectory("work-first-definition-");
  t.after(fixture.cleanup);
  const root = { directory: fixture.path };
  const direct = path.join(root.directory, ".crdd", "workspaces", "direct");
  const pending = `${direct}.pending`;
  const templateMarker = path.join(path.dirname(direct), ".gitkeep");
  fs.mkdirSync(path.dirname(direct), { recursive: true });
  fs.writeFileSync(templateMarker, "");
  const work = path.join(root.directory, ".crdd", "works");
  const input = {
    kind: "objective",
    id: "first-objective",
    definition: objectiveDefinition,
  };
  let preparations = 0;
  const create = () =>
    createAuthorizedWorkDefinition(
      { root, principalId: "owner", revalidate: () => true },
      input,
      () => true,
      () => {
        preparations++;
        return true;
      },
    );
  const rename = fs.renameSync;
  const publication = t.mock.method(
    fs,
    "renameSync",
    (from: fs.PathLike, to: fs.PathLike) => {
      if (from === pending && to === direct)
        throw Error("fixture_direct_publication_interrupted");
      return rename(from, to);
    },
  );
  try {
    assert.equal(create().status, "unconfirmed");
  } finally {
    publication.mock.restore();
  }
  assert.equal(fs.existsSync(path.join(work, "objectives")), false);
  const queue = fs.readFileSync(path.join(pending, "queue.json"));
  assert.equal(create().status, "blocked");
  assert.equal(fs.existsSync(direct), false);
  assert.deepEqual(fs.readFileSync(path.join(pending, "queue.json")), queue);
  assert.deepEqual(
    recoverDirectWorkInitialization({
      purpose: "recovery",
      root,
      revalidate: () => true,
    }),
    { status: "ready" },
  );
  assert.equal(fs.existsSync(pending), false);
  assert.deepEqual(fs.readFileSync(path.join(direct, "queue.json")), queue);
  assert.deepEqual(create(), { status: "created", id: input.id });
  assert.equal(preparations, 1);
  assert.equal(fs.readFileSync(templateMarker, "utf8"), "");
});

/** Directの確定と初回定義の作成を別に確認する。 @trace PRL-IT-012 */
test("初回作成でDirectの配置通知だけを失っても、確定したQueueを書き直さない", (t) => {
  const fixture = createRepositoryTestDirectory("work-first-definition-");
  t.after(fixture.cleanup);
  const root = { directory: fixture.path };
  const area = path.join(root.directory, ".crdd");
  const direct = path.join(area, "workspaces", "direct");
  const pending = `${direct}.pending`;
  const queue = path.join(direct, "queue.json");
  const input = {
    kind: "objective",
    id: "first-objective",
    definition: objectiveDefinition,
  };
  let preparations = 0;
  const create = () =>
    createAuthorizedWorkDefinition(
      { root, principalId: "owner", revalidate: () => true },
      input,
      () => true,
      () => {
        preparations++;
        return true;
      },
    );
  const rename = fs.renameSync;
  let publications = 0;
  const publication = t.mock.method(
    fs,
    "renameSync",
    (from: fs.PathLike, to: fs.PathLike) => {
      rename(from, to);
      if (from === pending && to === direct) {
        publications++;
        throw Error("fixture_direct_publication_notification_lost");
      }
    },
  );
  try {
    assert.equal(create().status, "unconfirmed");
    assert.equal(publications, 1);
    assert.equal(fs.existsSync(pending), false);
    assert.equal(fs.existsSync(path.join(area, "works", "objectives")), false);
    assert.equal(fs.readFileSync(queue, "utf8"), "[]\n");
    const written = fs.lstatSync(queue, { bigint: true });
    assert.deepEqual(create(), { status: "created", id: input.id });
    assert.equal(publications, 1);
    const kept = fs.lstatSync(queue, { bigint: true });
    assert.equal(kept.ino, written.ino);
    assert.equal(kept.mtimeNs, written.mtimeNs);
    assert.equal(fs.readFileSync(queue, "utf8"), "[]\n");
  } finally {
    publication.mock.restore();
  }
  assert.equal(preparations, 1);
});

test("作成の排他を取得する間にDirectが差し替わると定義を保存しない", (t) => {
  const fixture = createRepositoryTestDirectory("work-first-definition-");
  t.after(fixture.cleanup);
  const root = { directory: fixture.path };
  assert.equal(prepareWorkStorage(root.directory).status, "ready");
  const area = path.join(root.directory, ".crdd");
  const direct = path.join(area, "workspaces", "direct");
  const pending = `${direct}.pending`;
  const id = "first-objective";
  const lock = path.join(area, "lock", scopeName("objective", id));
  const queue = fs.readFileSync(path.join(direct, "queue.json"));
  let replaced = false;
  const created = createAuthorizedWorkDefinition(
    {
      root,
      principalId: "owner",
      revalidate: () => {
        if (!replaced && fs.existsSync(lock)) {
          fs.renameSync(direct, pending);
          replaced = true;
        }
        return true;
      },
    },
    { kind: "objective", id, definition: objectiveDefinition },
    () => true,
    () => assert.fail("準備済みの保存で初回の外部準備を呼び直さない"),
  );
  assert.equal(replaced, true);
  assert.deepEqual(created, {
    status: "blocked",
    reason: "storage_unavailable",
  });
  assert.equal(
    fs.existsSync(path.join(area, "works", "objectives", `${id}.json`)),
    false,
  );
  assert.deepEqual(fs.readFileSync(path.join(pending, "queue.json")), queue);
});

test("空のWorkspace一覧は書かず、最初の独立登録だけで定義なしに保存を準備する", (t) => {
  const fixture = createRepositoryTestDirectory("work-first-workspace-");
  t.after(fixture.cleanup);
  const root = { directory: fixture.path };
  const area = path.join(root.directory, ".crdd");
  const access = { root, principalId: "owner", revalidate: () => true };
  assert.deepEqual(listAuthorizedWorkspaces(access, { limit: 20 }), {
    status: "available",
    value: { workspaces: [], continuation: null },
  });
  assert.equal(fs.existsSync(area), false);
  const binding = readExecutionStorageBinding(root.directory);
  assert.ok(binding);
  const lock = acquireWorkPreparationLock(binding, root.directory);
  assert.equal(lock.status, "acquired");
  try {
    assert.deepEqual(listAuthorizedWorkspaces(access, { limit: 20 }), {
      status: "blocked",
      reason: "storage_unavailable",
    });
    assert.equal(fs.existsSync(path.join(area, "works")), false);
  } finally {
    assert.equal(lock.lock.release(), true);
  }
  assert.deepEqual(listAuthorizedWorkspaces(access, { limit: 20 }), {
    status: "available",
    value: { workspaces: [], continuation: null },
  });
  const workspace = path.join(area, "workspaces", isolated);
  let prepared = false;
  const result = createAuthorizedWorkWorkspace(
    root.directory,
    isolated,
    "最初の作業領域",
    access.revalidate,
    () => {
      assert.equal(prepared, true);
      assert.equal(
        fs.existsSync(path.join(area, "lock", "execution-model.state.lock")),
        false,
      );
      fs.mkdirSync(path.join(workspace, "worktree"));
      return { status: "completed", effectIssued: true };
    },
    {
      principalId: access.principalId,
      prepareDirectory: () => {
        prepared = true;
        return true;
      },
    },
  );
  assert.equal(result.status, "completed");
  assert.deepEqual(fs.readdirSync(path.join(area, "works", "objectives")), []);
  assert.deepEqual(fs.readdirSync(path.join(area, "works", "tasks")), []);
  assert.deepEqual(listAuthorizedWorkspaces(access, { limit: 20 }), {
    status: "available",
    value: {
      workspaces: [
        { workspaceId: isolated, name: "最初の作業領域" },
        { workspaceId: "direct", name: "Direct" },
      ],
      continuation: null,
    },
  });
});

test("登録の排他を取得する間にDirectが失われると独立作業領域を作らない", (t) => {
  const fixture = createRepositoryTestDirectory("work-first-workspace-");
  t.after(fixture.cleanup);
  const directory = fixture.path;
  assert.equal(prepareWorkStorage(directory).status, "ready");
  const area = path.join(directory, ".crdd");
  const direct = path.join(area, "workspaces", "direct");
  const registration = path.join(
    area,
    "lock",
    scopeName("workspace-registration", "repository"),
  );
  let moved = false;
  const result = createAuthorizedWorkWorkspace(
    directory,
    isolated,
    "独立作業領域",
    () => {
      if (!moved && fs.existsSync(registration)) {
        fs.renameSync(direct, `${direct}.pending`);
        moved = true;
      }
      return true;
    },
    () => assert.fail("準備済みのDirectを再確認できるまでGitを変更しない"),
    {
      principalId: "owner",
      prepareDirectory: () => assert.fail("初回の準備を呼び直さない"),
    },
  );
  assert.equal(moved, true);
  assert.equal(result.status, "unconfirmed");
  assert.equal(fs.existsSync(registration), false);
  assert.equal(fs.existsSync(path.join(area, "workspaces", isolated)), false);
  assert.equal(
    fs.existsSync(path.join(`${direct}.pending`, "queue.json")),
    true,
  );
});

test("最初の独立登録の準備が不明ならWorktreeを作らず元の回復参照を保全する", (t) => {
  const fixture = createRepositoryTestDirectory("work-first-workspace-");
  t.after(fixture.cleanup);
  const root = { directory: fixture.path };
  const reference = `repository-local-ignore.${"a".repeat(64)}`;
  const result = createAuthorizedWorkWorkspace(
    root.directory,
    isolated,
    "最初の作業領域",
    () => true,
    () => assert.fail("未確定の準備はGit作成に進まない"),
    {
      principalId: "owner",
      prepareDirectory: () => {
        throw new ExecutionStorageBlockedError({
          status: "blocked",
          reason: "repository_runtime_data_ignore_registration_blocked",
          effectIssued: true,
          effectStateUnknown: true,
          cleanupConfirmed: false,
          retryAllowed: false,
          effectConfirmation: "unknown",
          repositoryPathReported: false,
          recoveryReference: reference,
        });
      },
    },
  );
  assert.equal(result.status, "unconfirmed");
  assert.ok("recoveryId" in result && typeof result.recoveryId === "string");
  const saved = readWorkWriteRecovery(
    { purpose: "recovery", root, revalidate: () => true },
    result.recoveryId,
  );
  assert.equal(saved.status, "recorded");
  assert.equal(saved.gitIgnoreRecoveryRequired, true);
  const durable = JSON.parse(
    fs.readFileSync(
      path.join(
        root.directory,
        ".crdd",
        "recovery",
        `${result.recoveryId}.json`,
      ),
      "utf8",
    ),
  );
  assert.equal(durable.preparation.recoveryReference, reference);
  assert.equal(
    fs.existsSync(path.join(root.directory, ".crdd", "workspaces")),
    false,
  );
});

test("置換の成否が不明な定義は、回復記録を確定してから対象ロックを解放する", (t) => {
  for (const mode of [
    "released",
    "record_unconfirmed",
    "unlock_unconfirmed",
  ] as const) {
    const { root, target } = fixture(t);
    const id = "single-task";
    const file = target("works", "tasks", `${id}.json`);
    const lock = target("lock", scopeName("task", id));
    const recovery = target("recovery");
    const rename = fs.renameSync;
    const remove = fs.rmSync;
    let publishedBeforeUnlock = false;
    let targetRename = false;
    let recoveryWrites = 0;
    const write = t.mock.method(
      fs,
      "renameSync",
      (from: fs.PathLike, to: fs.PathLike) => {
        if (
          typeof to === "string" &&
          path.dirname(to) === recovery &&
          path.basename(to).startsWith("work-write.")
        ) {
          recoveryWrites++;
          if (
            mode === "record_unconfirmed" ||
            (mode === "unlock_unconfirmed" && recoveryWrites > 1)
          )
            throw Error("fixture_recovery_rename_failed");
        }
        rename(from, to);
        if (to === file && from === `${file}.pending`) {
          targetRename = true;
          throw Error("fixture_lost_commit_observation");
        }
      },
    );
    const release = t.mock.method(
      fs,
      "rmSync",
      (...args: Parameters<typeof remove>) => {
        if (args[0] === lock) {
          publishedBeforeUnlock = fs
            .readdirSync(recovery)
            .some((name) => /^work-write\.[a-f0-9]{64}\.json$/u.test(name));
          if (mode === "unlock_unconfirmed")
            throw Error("fixture_lock_release_failed");
        }
        return remove(...args);
      },
    );
    try {
      const result = updateAuthorizedWorkDefinition(
        {
          root: { directory: root },
          principalId: "work-editor",
          revalidate: () => true,
        },
        "task",
        id,
        { instruction: "置換結果が未確認" },
        () => true,
      );
      assert.equal(result.status, "unconfirmed");
      assert.equal(targetRename, true);
      assert.equal(fs.existsSync(`${file}.pending`), false);
      assert.equal(fs.existsSync(lock), mode !== "released");
      assert.equal(publishedBeforeUnlock, mode !== "record_unconfirmed");
      assert.match(fs.readFileSync(file, "utf8"), /置換結果が未確認/u);
      if (mode === "unlock_unconfirmed") {
        assert.equal(recoveryWrites, 2);
        assert.ok(
          "recoveryId" in result && typeof result.recoveryId === "string",
        );
        assert.deepEqual(
          readWorkWriteRecovery(
            {
              purpose: "recovery",
              root: { directory: root },
              revalidate: () => true,
            },
            result.recoveryId,
          ),
          {
            status: "recorded",
            lockCount: 0,
            gitIgnoreRecoveryRequired: false,
            definition: { kind: "definition", definitionKind: "task", id },
          },
        );
      }
    } finally {
      release.mock.restore();
      write.mock.restore();
    }
  }
});

test("依存の追加は参照の排他を守り、依存のないTask書込みは同じロックを待たない", (t) => {
  const { root, target } = fixture(t);
  const id = "objective-next";
  const taskId = "next-task";
  const input = {
    kind: "task",
    id: taskId,
    objectiveId: id,
    definition: taskDefinition,
    requires: ["single-task"],
  };
  const graph = target("works", "objectives", `${id}.json`);
  assert.equal(
    createWorkDefinition(root, {
      kind: "objective",
      id,
      definition: objectiveDefinition,
    }).status,
    "created",
  );
  const before = fs.readFileSync(graph);
  const topology = acquireLock({
    directory: target("lock"),
    name: workTopologyLock,
    identity: "test-work-topology",
  });
  assert.equal(topology.status, "acquired");
  try {
    assert.deepEqual(
      createWorkDefinition(root, {
        kind: "task",
        id: "plain-task",
        objectiveId: id,
        definition: taskDefinition,
      }),
      { status: "created", id: "plain-task" },
    );
    assert.deepEqual(createWorkDefinition(root, input), {
      status: "blocked",
      reason: "lock_contended",
    });
    assert.notDeepEqual(fs.readFileSync(graph), before);
    assert.equal(
      fs.existsSync(target("works", "tasks", `${taskId}.json`)),
      false,
    );
    assert.equal(fs.existsSync(`${graph}.pending`), false);
  } finally {
    assert.equal(topology.lock.release(), true);
  }
  assert.deepEqual(createWorkDefinition(root, input), {
    status: "created",
    id: taskId,
  });
  assert.deepEqual(fs.readdirSync(target("lock")), []);
});

test("依存追加の参照ロックを解放できないと元のロックを回復記録へ結ぶ", (t) => {
  const { root, target } = fixture(t);
  const id = "objective-next";
  const taskId = "next-task";
  assert.equal(
    createWorkDefinition(root, {
      kind: "objective",
      id,
      definition: objectiveDefinition,
    }).status,
    "created",
  );
  const lockFile = target("lock", workTopologyLock);
  const rootAccess = { directory: root };
  const remove = fs.rmSync;
  const fault = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      if (args[0] === lockFile) throw Error("fixture_lock_release_failed");
      return remove(...args);
    },
  );
  try {
    const result = createAuthorizedWorkDefinition(
      { root: rootAccess, principalId: "work-editor", revalidate: () => true },
      {
        kind: "task",
        id: taskId,
        objectiveId: id,
        definition: taskDefinition,
        requires: ["single-task"],
      },
      () => true,
    );
    assert.equal(result.status, "unconfirmed");
    assert.ok("recoveryId" in result && typeof result.recoveryId === "string");
    assert.deepEqual(fs.readdirSync(target("lock")), [workTopologyLock]);
    assert.equal(
      fs.existsSync(target("works", "objectives", `${id}.json`)),
      true,
    );
    assert.deepEqual(
      readWorkWriteRecovery(
        { root: rootAccess, purpose: "recovery", revalidate: () => true },
        result.recoveryId,
      ),
      {
        status: "recorded",
        lockCount: 1,
        gitIgnoreRecoveryRequired: false,
        definition: { kind: "definition", definitionKind: "task", id: taskId },
      },
    );
  } finally {
    fault.mock.restore();
  }
});

test("継続判断を同じ停止試行に保存し、削除は実際の未閉鎖判断で止まる", (t) => {
  const { root, target, write } = fixture(t);
  const access = {
    root: { directory: root },
    principalId: "work-editor",
    revalidate: () => true,
  };
  const id = "single-task";
  const attempt = {
    id: "attempt-one",
    origin: "task",
    workspaceId: isolated,
    launchGeneration: randomUUID(),
    state: "paused",
  };
  const writeTask = (attempt: object) =>
    write(["works", "tasks", `${id}.json`], {
      id,
      objectiveId: null,
      attempts: [attempt],
    });
  writeTask(attempt);
  const input = {
    kind: "continuation",
    target: { kind: "task", id },
    basis: { taskId: id, attemptId: attempt.id },
    question: "同じ試行を再開しますか",
  } as const;
  const taskFile = target("works", "tasks", `${id}.json`);
  const queueFile = target("workspaces", isolated, "queue.json");
  const beforeMalformedRequest = [
    fs.readFileSync(taskFile),
    fs.readFileSync(queueFile),
  ];
  let inspected = 0;
  const untrusted = () => {
    inspected++;
    throw Error("unexpected_decision_input_callback");
  };
  const traps = {
    get: untrusted,
    ownKeys: untrusted,
    getPrototypeOf: untrusted,
    getOwnPropertyDescriptor: untrusted,
  };
  const refuseMalformed = (
    inputs: readonly unknown[],
    submit: (input: unknown) => unknown,
  ) => {
    const open = fs.openSync;
    let lockOpens = 0;
    const observer = t.mock.method(
      fs,
      "openSync",
      (...args: Parameters<typeof open>) => {
        const [file] = args;
        if (typeof file === "string" && path.dirname(file) === target("lock"))
          lockOpens++;
        return open(...args);
      },
    );
    try {
      for (const input of inputs)
        assert.deepEqual(submit(input), {
          status: "blocked",
          reason: "invalid_input",
        });
    } finally {
      observer.mock.restore();
    }
    assert.equal(inspected, 0);
    assert.equal(lockOpens, 0);
  };
  refuseMalformed(
    [
      { ...input, generation: 1 },
      { ...input, target: { ...input.target, milestoneId: "old-milestone" } },
      Object.defineProperty({ ...input }, "question", { get: untrusted }),
      { ...input, basis: new Proxy(input.basis, traps) },
    ],
    (malformed) => registerAuthorizedWorkDecision(access, malformed, untrusted),
  );
  assert.deepEqual(fs.readdirSync(target("works", "decisions")), []);
  assert.deepEqual(fs.readdirSync(target("lock")), []);
  assert.deepEqual(
    [fs.readFileSync(taskFile), fs.readFileSync(queueFile)],
    beforeMalformedRequest,
  );
  writeTask({ ...attempt, origin: "objective", coordination: first });
  assert.deepEqual(registerAuthorizedWorkDecision(access, input), {
    status: "blocked",
    reason: "decision_basis_unavailable",
  });
  writeTask(attempt);
  assert.deepEqual(
    registerAuthorizedWorkDecision(access, {
      ...input,
      basis: { ...input.basis, attemptId: "unrelated" },
    }),
    { status: "blocked", reason: "decision_basis_unavailable" },
  );
  const lock = acquireLock({
    directory: target("lock"),
    name: scopeName("task", id),
    identity: "test-decision-owner",
  });
  assert.equal(lock.status, "acquired");
  try {
    assert.deepEqual(registerAuthorizedWorkDecision(access, input), {
      status: "blocked",
      reason: "lock_contended",
    });
    assert.deepEqual(fs.readdirSync(target("works", "decisions")), []);
  } finally {
    assert.equal(lock.lock.release(), true);
  }
  const saved = registerAuthorizedWorkDecision(access, input);
  assert.equal(saved.status, "created");
  const { decision } = saved;
  assert.deepEqual(decision, {
    id: decision.id,
    ...input,
    status: "open",
    respondentPrincipalId: access.principalId,
    requestedAt: new Date(decision.requestedAt).toISOString(),
    acceptanceDefinition: null,
    continuation: {
      workspaceId: isolated,
      launchGeneration: attempt.launchGeneration,
      coordination: null,
    },
  });
  assert.deepEqual(readAuthorizedWorkDecision(access, decision.id, "display"), {
    status: "available",
    decision,
  });
  assert.deepEqual(
    readAuthorizedWorkDecision(
      { ...access, revalidate: () => false },
      decision.id,
      "display",
    ),
    { status: "blocked", reason: "not_authorized" },
  );
  assert.deepEqual(
    readAuthorizedWorkDecision(
      { ...access, principalId: "unrelated-editor" },
      decision.id,
      "display",
    ),
    { status: "missing" },
  );
  assert.equal(observeOpenWorkDecision(root, input.target), "open");
  writeTask({ ...attempt, state: "terminal", outcome: "cancelled" });
  assert.deepEqual(deleteAuthorizedWorkDefinition(access, "task", id), {
    status: "blocked",
    reason: "definition_in_use",
  });
  assert.equal(fs.existsSync(target("works", "tasks", `${id}.json`)), true);
  const sameTask = target("works", "tasks", `${id}.json`);
  const sameQueue = target("workspaces", isolated, "queue.json");
  const taskBefore = fs.readFileSync(sameTask);
  const queueBefore = fs.readFileSync(sameQueue);
  const another = { ...access, principalId: "unrelated-editor" };
  const answer = { selectedOption: "resume", comment: "確認済み" };
  const judgmentFile = target("works", "decisions", `${decision.id}.json`);
  const beforeMalformedAnswer = fs.readFileSync(judgmentFile);
  refuseMalformed(
    [
      { ...answer, repositoryRevision: "a".repeat(40) },
      Object.defineProperty({ ...answer }, "comment", { get: untrusted }),
      new Proxy(answer, traps),
    ],
    (malformed) => answerAuthorizedWorkDecision(access, decision.id, malformed),
  );
  assert.deepEqual(fs.readdirSync(target("works", "decisions")), [
    `${decision.id}.json`,
  ]);
  assert.deepEqual(fs.readFileSync(judgmentFile), beforeMalformedAnswer);
  assert.deepEqual(fs.readFileSync(sameTask), taskBefore);
  assert.deepEqual(fs.readFileSync(sameQueue), queueBefore);
  assert.deepEqual(fs.readdirSync(target("lock")), []);
  assert.deepEqual(answerAuthorizedWorkDecision(another, decision.id, answer), {
    status: "missing",
  });
  assert.deepEqual(closeAuthorizedWorkDecision(another, decision.id, "理由"), {
    status: "missing",
  });
  assert.deepEqual(
    answerAuthorizedWorkDecision(access, decision.id, {
      ...answer,
      selectedOption: "accept",
    }),
    {
      status: "blocked",
      reason: "invalid_input",
    },
  );
  const answered = answerAuthorizedWorkDecision(access, decision.id, answer);
  assert.equal(answered.status, "saved");
  assert.equal(answered.decision.status, "answered");
  assert.deepEqual(
    answerAuthorizedWorkDecision(access, decision.id, answer),
    answered,
  );
  assert.deepEqual(
    answerAuthorizedWorkDecision(access, decision.id, {
      ...answer,
      selectedOption: "cancel",
    }),
    {
      status: "blocked",
      reason: "decision_already_resolved",
    },
  );
  assert.equal(observeOpenWorkDecision(root, input.target), "open");
  const closed = closeAuthorizedWorkDecision(
    access,
    decision.id,
    "不要になった",
  );
  assert.equal(closed.status, "saved");
  assert.equal(closed.decision.status, "closed");
  assert.deepEqual(closed.decision.answer, answered.decision.answer);
  assert.deepEqual(
    closeAuthorizedWorkDecision(access, decision.id, "不要になった"),
    closed,
  );
  assert.deepEqual(answerAuthorizedWorkDecision(access, decision.id, answer), {
    status: "blocked",
    reason: "decision_already_resolved",
  });
  assert.equal(observeOpenWorkDecision(root, input.target), "none");
  assert.deepEqual(fs.readFileSync(sameTask), taskBefore);
  assert.deepEqual(fs.readFileSync(sameQueue), queueBefore);
  assert.deepEqual(deleteAuthorizedWorkDefinition(access, "task", id), {
    status: "deleted",
    id,
  });
  assert.deepEqual(readAuthorizedWorkDecision(access, decision.id, "display"), {
    status: "available",
    decision: closed.decision,
  });
});

test("継続判断が同じAttemptを再開しても前の起動世代で新しい停止を取り消せない", async (t) => {
  const { root, target } = fixture(t);
  const access = {
    root: { directory: root },
    principalId: "work-editor",
    revalidate: () => true,
  };
  const pair = {
    taskId: "single-task",
    attemptId: "attempt-one",
    workspaceId: "direct",
  };
  assert.equal(admitWork(root, { kind: "task", ...pair }).status, "queued");
  const firstLaunch = await prepareWorkHandoff(root, "direct");
  assert.equal(firstLaunch.status, "prepared");
  assert.equal(
    firstLaunch.settle({ cleanup: "confirmed", outcome: "paused" }).status,
    "settled",
  );
  const input = {
    kind: "continuation",
    target: { kind: "task", id: pair.taskId },
    basis: { taskId: pair.taskId, attemptId: pair.attemptId },
    question: "停止した試行を再開しますか",
  };
  const firstDecision = registerAuthorizedWorkDecision(access, input);
  assert.equal(firstDecision.status, "created");
  const initial = firstDecision.decision.continuation;
  assert.ok(initial);
  assert.equal(
    initial.launchGeneration,
    firstLaunch.launch.reference.generation,
  );
  const applyResume = (id: string) => {
    assert.equal(
      answerAuthorizedWorkDecision(access, id, {
        selectedOption: "resume",
        comment: null,
      }).status,
      "saved",
    );
    const applied = applyAuthorizedWorkContinuationDecision(access, id);
    assert.equal(applied.status, "applied");
    assert.deepEqual(
      applyAuthorizedWorkContinuationDecision(access, id),
      applied,
    );
    assert.equal(
      closeAuthorizedWorkDecision(access, id, "適用を確認").status,
      "saved",
    );
  };
  applyResume(firstDecision.decision.id);
  assert.deepEqual(
    cancelAuthorizedWorkAttempt(access, pair, initial.launchGeneration),
    { status: "blocked", reason: "attempt_not_cancellable" },
  );
  const secondLaunch = await prepareWorkHandoff(root, "direct");
  assert.equal(secondLaunch.status, "prepared");
  assert.equal(
    secondLaunch.settle({ cleanup: "confirmed", outcome: "paused" }).status,
    "settled",
  );
  assert.notEqual(
    secondLaunch.launch.reference.generation,
    initial.launchGeneration,
  );
  const task = target("works", "tasks", `${pair.taskId}.json`);
  const queue = target("workspaces", "direct", "queue.json");
  const taskBefore = fs.readFileSync(task);
  const queueBefore = fs.readFileSync(queue);
  assert.deepEqual(
    cancelAuthorizedWorkAttempt(access, pair, initial.launchGeneration),
    {
      status: "blocked",
      reason: "attempt_not_cancellable",
    },
  );
  assert.deepEqual(fs.readFileSync(task), taskBefore);
  assert.deepEqual(fs.readFileSync(queue), queueBefore);
  const secondDecision = registerAuthorizedWorkDecision(access, input);
  assert.equal(secondDecision.status, "created");
  const current = secondDecision.decision.continuation;
  assert.ok(current);
  assert.equal(
    current.launchGeneration,
    secondLaunch.launch.reference.generation,
  );
  applyResume(secondDecision.decision.id);
  const resumedTask = fs.readFileSync(task);
  const resumedQueue = fs.readFileSync(queue);
  assert.deepEqual(
    cancelAuthorizedWorkAttempt(access, pair, current.launchGeneration),
    { status: "blocked", reason: "attempt_not_cancellable" },
  );
  assert.deepEqual(fs.readFileSync(task), resumedTask);
  assert.deepEqual(fs.readFileSync(queue), resumedQueue);
  const thirdLaunch = await prepareWorkHandoff(root, "direct");
  assert.equal(thirdLaunch.status, "prepared");
  assert.equal(
    thirdLaunch.settle({ cleanup: "confirmed", outcome: "paused" }).status,
    "settled",
  );
  const thirdDecision = registerAuthorizedWorkDecision(access, input);
  assert.equal(thirdDecision.status, "created");
  assert.ok(thirdDecision.decision.continuation);
  assert.deepEqual(
    cancelAuthorizedWorkAttempt(
      access,
      pair,
      thirdDecision.decision.continuation.launchGeneration,
    ),
    {
      status: "cancelled",
      taskId: pair.taskId,
      attemptId: pair.attemptId,
    },
  );
});

test("単発Taskの判断を元の停止へ適用し、同じ要求を再送しても別の実行を作らない", async (t) => {
  for (const option of ["resume", "cancel"] as const) {
    const { root, target } = fixture(t);
    const access = {
      root: { directory: root },
      principalId: "work-editor",
      revalidate: () => true,
    };
    const pair = {
      taskId: "single-task",
      attemptId: "attempt-one",
      workspaceId: "direct",
    };
    assert.equal(admitWork(root, { kind: "task", ...pair }).status, "queued");
    const launch = await prepareWorkHandoff(root, "direct");
    assert.equal(launch.status, "prepared");
    assert.equal(
      launch.settle({ cleanup: "confirmed", outcome: "paused" }).status,
      "settled",
    );
    const saved = registerAuthorizedWorkDecision(access, {
      kind: "continuation",
      target: { kind: "task", id: pair.taskId },
      basis: { taskId: pair.taskId, attemptId: pair.attemptId },
      question: "停止した試行を処置しますか",
    });
    assert.equal(saved.status, "created");
    const id = saved.decision.id;
    assert.equal(
      applyAuthorizedWorkContinuationDecision(access, id).status,
      "blocked",
    );
    const answered = answerAuthorizedWorkDecision(access, id, {
      selectedOption: option,
      comment: "元の回答",
    });
    assert.equal(answered.status, "saved");
    assert.deepEqual(
      applyAuthorizedWorkContinuationDecision(
        { ...access, principalId: "other-editor" },
        id,
      ),
      { status: "missing" },
    );
    const file = target("works", "decisions", `${id}.json`);
    const queue = target("workspaces", "direct", "queue.json");
    const task = target("works", "tasks", "single-task.json");
    const affected = [file, task, queue];
    const beforeContended = affected.map((name) => fs.readFileSync(name));
    const lock = acquireLock({
      directory: target("lock"),
      name: scopeName("task", pair.taskId),
      identity: "test-continuation-owner",
    });
    assert.equal(lock.status, "acquired");
    try {
      assert.deepEqual(applyAuthorizedWorkContinuationDecision(access, id), {
        status: "blocked",
        reason: "lock_contended",
      });
      assert.deepEqual(
        affected.map((name) => fs.readFileSync(name)),
        beforeContended,
      );
    } finally {
      assert.equal(lock.lock.release(), true);
    }
    const replica = fixture(t);
    const replicaTask = replica.target("works", "tasks", "single-task.json");
    fs.copyFileSync(target("works", "tasks", "single-task.json"), replicaTask);
    const replicaBefore = fs.readFileSync(replicaTask);
    const rename = fs.renameSync;
    const switchRoot = t.mock.method(
      fs,
      "renameSync",
      (from: fs.PathLike, to: fs.PathLike) => {
        rename(from, to);
        if (to === file) access.root.directory = replica.root;
      },
    );
    let result: ReturnType<typeof applyAuthorizedWorkContinuationDecision>;
    try {
      result = applyAuthorizedWorkContinuationDecision(access, id);
    } finally {
      switchRoot.mock.restore();
      access.root.directory = root;
    }
    assert.deepEqual(fs.readFileSync(replicaTask), replicaBefore);
    assert.deepEqual(replica.read("workspaces", "direct", "queue.json"), []);
    assert.equal(result.status, "applied");
    assert.deepEqual(result.decision.answer, answered.decision.answer);
    const observation = readAuthorizedWorkAttempt(
      access,
      pair.taskId,
      pair.attemptId,
    );
    assert.equal(observation.status, "available");
    assert.equal(
      observation.value.state,
      option === "resume" ? "accepted" : "terminal",
    );
    const before = affected.map((name) => fs.readFileSync(name));
    assert.deepEqual(
      applyAuthorizedWorkContinuationDecision(access, id),
      result,
    );
    assert.deepEqual(
      affected.map((name) => fs.readFileSync(name)),
      before,
    );
    assert.equal(observeOpenWorkDecision(root, saved.decision.target), "open");
    const closed = closeAuthorizedWorkDecision(access, id, "判断を終了");
    assert.equal(closed.status, "saved");
    assert.equal(closed.decision.status, "closed");
    assert.equal(closed.decision.applicationId, result.decision.applicationId);
    assert.equal(closed.decision.appliedAt, result.decision.appliedAt);
  }
});

test("単発Taskの判断は適用開始の保存が未確認なら試行へ送達しない", async (t) => {
  const { root, target } = fixture(t);
  const access = {
    root: { directory: root },
    principalId: "work-editor",
    revalidate: () => true,
  };
  const pair = {
    taskId: "single-task",
    attemptId: "attempt-one",
    workspaceId: "direct",
  };
  assert.equal(admitWork(root, { kind: "task", ...pair }).status, "queued");
  const launch = await prepareWorkHandoff(root, "direct");
  assert.equal(launch.status, "prepared");
  assert.equal(
    launch.settle({ cleanup: "confirmed", outcome: "paused" }).status,
    "settled",
  );
  const saved = registerAuthorizedWorkDecision(access, {
    kind: "continuation",
    target: { kind: "task", id: pair.taskId },
    basis: { taskId: pair.taskId, attemptId: pair.attemptId },
    question: "元の試行を再開しますか",
  });
  assert.equal(saved.status, "created");
  const id = saved.decision.id;
  assert.equal(
    answerAuthorizedWorkDecision(access, id, {
      selectedOption: "resume",
      comment: null,
    }).status,
    "saved",
  );
  const file = target("works", "decisions", `${id}.json`);
  const task = target("works", "tasks", "single-task.json");
  const queue = target("workspaces", "direct", "queue.json");
  const before = [fs.readFileSync(task), fs.readFileSync(queue)];
  const rename = fs.renameSync;
  const fault = t.mock.method(
    fs,
    "renameSync",
    (from: fs.PathLike, to: fs.PathLike) => {
      rename(from, to);
      if (to === file) throw Error("fixture_lost_apply_intent_observation");
    },
  );
  try {
    const first = applyAuthorizedWorkContinuationDecision(access, id);
    assert.equal(first.status, "unconfirmed");
    assert.ok("applicationId" in first && first.applicationId);
    assert.deepEqual(
      applyAuthorizedWorkContinuationDecision(access, id),
      first,
    );
    assert.deepEqual([fs.readFileSync(task), fs.readFileSync(queue)], before);
  } finally {
    fault.mock.restore();
  }
});

test("単発Taskの判断のQueue反映が不明なら同じ回復参照を返し、再送で処置し直さない", async (t) => {
  const { root, target } = fixture(t);
  let allowed = true;
  const access = {
    root: { directory: root },
    principalId: "work-editor",
    revalidate: () => allowed,
  };
  const pair = {
    taskId: "single-task",
    attemptId: "attempt-one",
    workspaceId: "direct",
  };
  assert.equal(admitWork(root, { kind: "task", ...pair }).status, "queued");
  const launch = await prepareWorkHandoff(root, "direct");
  assert.equal(launch.status, "prepared");
  assert.equal(
    launch.settle({ cleanup: "confirmed", outcome: "paused" }).status,
    "settled",
  );
  const saved = registerAuthorizedWorkDecision(access, {
    kind: "continuation",
    target: { kind: "task", id: pair.taskId },
    basis: { taskId: pair.taskId, attemptId: pair.attemptId },
    question: "停止した試行を再開しますか",
  });
  assert.equal(saved.status, "created");
  const id = saved.decision.id;
  assert.equal(
    answerAuthorizedWorkDecision(access, id, {
      selectedOption: "resume",
      comment: null,
    }).status,
    "saved",
  );
  const rename = fs.renameSync;
  const queue = target("workspaces", "direct", "queue.json");
  const peerQueue = target("workspaces", isolated, "queue.json");
  const peerBefore = fs.readFileSync(peerQueue);
  let queueWrites = 0;
  let original: ReturnType<typeof applyAuthorizedWorkContinuationDecision>;
  const fault = t.mock.method(
    fs,
    "renameSync",
    (from: fs.PathLike, to: fs.PathLike) => {
      if (to === queue) {
        queueWrites++;
        throw Error("fixture_queue_publication_failed");
      }
      return rename(from, to);
    },
  );
  try {
    const result = applyAuthorizedWorkContinuationDecision(access, id);
    original = result;
    assert.equal(result.status, "unconfirmed");
    assert.equal(queueWrites, 1);
    assert.ok("applicationId" in result && result.applicationId);
    assert.ok("recoveryId" in result && result.recoveryId);
    const recovery = readWorkWriteRecovery(
      { root: access.root, purpose: "recovery", revalidate: access.revalidate },
      result.recoveryId,
    );
    assert.equal(recovery.status, "recorded");
    assert.deepEqual("attempt" in recovery && recovery.attempt, {
      kind: "attempt",
      ...pair,
    });
    const observed = readAuthorizedWorkDecision(access, id, "application");
    assert.equal(observed.status, "available");
    assert.equal(observed.decision.status, "applying");
    assert.equal(observed.decision.applicationId, result.applicationId);
    const task = target("works", "tasks", "single-task.json");
    const before = [
      fs.readFileSync(task),
      fs.readFileSync(queue),
      fs.readFileSync(`${queue}.pending`),
    ];
    assert.deepEqual(
      applyAuthorizedWorkContinuationDecision(access, id),
      result,
    );
    allowed = false;
    assert.deepEqual(applyAuthorizedWorkContinuationDecision(access, id), {
      status: "blocked",
      reason: "not_authorized",
    });
    allowed = true;
    assert.equal(
      closeAuthorizedWorkDecision(access, id, "まだ閉じない").status,
      "unconfirmed",
    );
    assert.deepEqual(
      [
        fs.readFileSync(task),
        fs.readFileSync(queue),
        fs.readFileSync(`${queue}.pending`),
      ],
      before,
    );
    assert.equal(queueWrites, 1);
    assert.deepEqual(fs.readFileSync(peerQueue), peerBefore);
  } finally {
    fault.mock.restore();
  }
  // 故障が解けても、古い適用要求は途中保存を勝手に進めない。
  const files = [queue, `${queue}.pending`, peerQueue];
  const retained = files.map((file) => fs.readFileSync(file));
  assert.deepEqual(
    applyAuthorizedWorkContinuationDecision(access, id),
    original,
  );
  assert.deepEqual(
    files.map((file) => fs.readFileSync(file)),
    retained,
  );
});

test("Objective配下Taskの継続判断は同じ調停の停止した末尾だけを再開する", async (t) => {
  for (const faultMode of [
    "none",
    "objective_unconfirmed",
    "queue_unconfirmed",
    "new_generation",
  ] as const) {
    const { root, target, read } = fixture(t);
    const access = {
      root: { directory: root },
      principalId: "work-editor",
      revalidate: () => true,
    };
    const id = objective.objectiveId;
    assert.equal(admitWork(root, objective).status, "queued");
    const launch = await prepareWorkHandoff(root, "direct");
    assert.equal(launch.status, "prepared");
    assert.equal(
      setAuthorizedWorkObjectivePaused(access, id, true).status,
      "saved",
    );
    assert.equal(
      launch.settle({ cleanup: "confirmed", outcome: "paused" }).status,
      "settled",
    );
    const body = {
      kind: "continuation",
      target: { kind: "task", id: first.taskId },
      basis: first,
      question: "同じ調停を再開しますか",
    };
    const decisions = target("works", "decisions");
    const beforeDecisions = fs.readdirSync(decisions);
    for (const invalid of [
      { ...body, target: { kind: "objective", id } },
      { ...body, kind: "acceptance" },
      { ...body, basis: { ...first, taskId: "other-task" } },
    ]) {
      assert.deepEqual(registerAuthorizedWorkDecision(access, invalid), {
        status: "blocked",
        reason: "invalid_input",
      });
    }
    assert.deepEqual(fs.readdirSync(decisions), beforeDecisions);
    const stored = registerAuthorizedWorkDecision(access, body);
    assert.equal(stored.status, "created");
    assert.deepEqual(stored.decision.continuation, {
      workspaceId: "direct",
      coordination: { objectiveId: id, first },
      launchGeneration: launch.launch.reference.generation,
    });
    assert.equal(
      answerAuthorizedWorkDecision(access, stored.decision.id, {
        selectedOption: "resume",
        comment: null,
      }).status,
      "saved",
    );
    const queue = target("workspaces", "direct", "queue.json");
    const objectiveFile = target("works", "objectives", `${id}.json`);
    const taskFile = target("works", "tasks", `${first.taskId}.json`);
    const files = [taskFile, objectiveFile, queue];
    if (faultMode === "new_generation") {
      const staleCancellation = registerAuthorizedWorkDecision(access, body);
      assert.equal(staleCancellation.status, "created");
      assert.equal(
        answerAuthorizedWorkDecision(access, staleCancellation.decision.id, {
          selectedOption: "cancel",
          comment: null,
        }).status,
        "saved",
      );
      assert.equal(
        setAuthorizedWorkObjectivePaused(access, id, false).status,
        "saved",
      );
      const manual = resumeAuthorizedWorkObjectiveAttempt(
        access,
        { objectiveId: id, workspaceId: "direct", first },
        first,
      );
      assert.equal(manual.status, "queued");
      const next = await prepareWorkHandoff(root, "direct");
      assert.equal(next.status, "prepared");
      assert.notEqual(
        next.launch.reference.generation,
        launch.launch.reference.generation,
      );
      assert.equal(
        setAuthorizedWorkObjectivePaused(access, id, true).status,
        "saved",
      );
      assert.equal(
        next.settle({ cleanup: "confirmed", outcome: "paused" }).status,
        "settled",
      );
      const before = files.map((file) => fs.readFileSync(file));
      assert.deepEqual(
        applyAuthorizedWorkContinuationDecision(access, stored.decision.id),
        {
          status: "blocked",
          reason: "decision_basis_unavailable",
        },
      );
      assert.deepEqual(
        applyAuthorizedWorkContinuationDecision(
          access,
          staleCancellation.decision.id,
        ),
        { status: "blocked", reason: "decision_basis_unavailable" },
      );
      assert.deepEqual(
        files.map((file) => fs.readFileSync(file)),
        before,
      );
      continue;
    }
    const write = fs.renameSync;
    const unavailable = t.mock.method(
      fs,
      "renameSync",
      (from: fs.PathLike, to: fs.PathLike) => {
        if (
          (faultMode === "queue_unconfirmed" && to === queue) ||
          (faultMode === "objective_unconfirmed" && to === objectiveFile)
        )
          throw Error("fixture_publication_failed");
        write(from, to);
      },
    );
    try {
      const scheduled: object[] = [];
      const result = applyAuthorizedWorkContinuationDecision(
        access,
        stored.decision.id,
        undefined,
        { canQueue: true, onQueued: (receipt) => scheduled.push(receipt) },
      );
      const observed = readAuthorizedWorkAttempt(
        access,
        first.taskId,
        first.attemptId,
      );
      assert.equal(observed.status, "available");
      assert.equal(observed.value.state, "accepted");
      assert.equal(
        (read("works", "objectives", `${id}.json`) as { state: string }).state,
        faultMode === "objective_unconfirmed" ? "paused" : "running",
      );
      assert.deepEqual(
        read("workspaces", "direct", "queue.json"),
        faultMode === "none" ? [first] : [],
      );
      if (faultMode === "none") {
        assert.equal(result.status, "applied");
        const coordination = { objectiveId: id, workspaceId: "direct", first };
        const previousLaunchGeneration = launch.launch.reference.generation;
        assert.deepEqual(scheduled, [
          {
            ...first,
            workspaceId: "direct",
            previousLaunchGeneration,
            coordination,
          },
        ]);
        const handoffAccess = { ...access, confirmWorkspace: () => true };
        const resumed = await prepareAuthorizedWorkHandoff(
          handoffAccess,
          "direct",
          first,
          coordination,
          undefined,
          previousLaunchGeneration,
        );
        assert.equal(resumed.status, "prepared");
        assert.deepEqual(resumed.item, first);
        assert.notEqual(
          resumed.launch.reference.generation,
          launch.launch.reference.generation,
        );
        assert.equal(
          resumed.settle({ cleanup: "confirmed", outcome: "completed" }).status,
          "settled",
        );
      } else {
        assert.equal(result.status, "unconfirmed");
        assert.deepEqual(scheduled, []);
        assert.ok("recoveryId" in result && result.recoveryId);
        assert.ok("applicationId" in result && result.applicationId);
        const pending = `${faultMode === "objective_unconfirmed" ? objectiveFile : queue}.pending`;
        const protectedFiles = [...files, pending];
        const before = protectedFiles.map((file) => fs.readFileSync(file));
        const recoveryBefore = fs.readdirSync(target("recovery"));
        assert.deepEqual(
          applyAuthorizedWorkContinuationDecision(access, stored.decision.id),
          result,
        );
        assert.deepEqual(
          protectedFiles.map((file) => fs.readFileSync(file)),
          before,
        );
        assert.deepEqual(fs.readdirSync(target("recovery")), recoveryBefore);
      }
      const bytes = fs.readFileSync(queue);
      assert.deepEqual(
        applyAuthorizedWorkContinuationDecision(access, stored.decision.id),
        result,
      );
      assert.deepEqual(fs.readFileSync(queue), bytes);
    } finally {
      unavailable.mock.restore();
    }
  }
});

test("Objective配下Taskの取消回答は停止中の末尾一件だけを取り消し、調停の所有権は解放しない", async (t) => {
  for (const mode of ["released", "release_unconfirmed", "revoked"] as const) {
    const { root, target, read } = fixture(t);
    let allowed = true;
    const access = {
      root: { directory: root },
      principalId: "work-editor",
      revalidate: () => allowed,
    };
    const id = objective.objectiveId;
    assert.equal(admitWork(root, objective).status, "queued");
    const launch = await prepareWorkHandoff(root, "direct");
    assert.equal(launch.status, "prepared");
    assert.equal(
      setAuthorizedWorkObjectivePaused(access, id, true).status,
      "saved",
    );
    assert.equal(
      launch.settle({ cleanup: "confirmed", outcome: "paused" }).status,
      "settled",
    );
    const waiting = { taskId: "single-task", attemptId: "waiting-attempt" };
    assert.equal(
      admitWork(root, { kind: "task", ...waiting, workspaceId: "direct" })
        .status,
      "queued",
    );
    const created = registerAuthorizedWorkDecision(access, {
      kind: "continuation",
      target: { kind: "task", id: first.taskId },
      basis: first,
      question: "元の末尾試行を取り消しますか",
    });
    assert.equal(created.status, "created");
    const decisionId = created.decision.id;
    assert.equal(
      answerAuthorizedWorkDecision(access, decisionId, {
        selectedOption: "cancel",
        comment: null,
      }).status,
      "saved",
    );
    const objectiveFile = target("works", "objectives", `${id}.json`);
    const taskFile = target("works", "tasks", `${first.taskId}.json`);
    const queueFile = target("workspaces", "direct", "queue.json");
    const before = [objectiveFile, taskFile, queueFile].map((file) =>
      fs.readFileSync(file),
    );
    const name = scopeName("dispatch", "direct");
    const active = acquireLock({
      directory: target("lock"),
      name,
      identity: "test-active-dispatch",
    });
    assert.equal(active.status, "acquired");
    try {
      assert.deepEqual(
        applyAuthorizedWorkContinuationDecision(access, decisionId),
        {
          status: "blocked",
          reason: "workspace_busy",
        },
      );
      assert.deepEqual(
        [objectiveFile, taskFile, queueFile].map((file) =>
          fs.readFileSync(file),
        ),
        before,
      );
    } finally {
      assert.equal(active.lock.release(), true);
    }
    const dispatchFile = target("lock", name);
    if (mode === "revoked") {
      const real = fs.realpathSync.native;
      const open = fs.openSync;
      let observedWorkspace = 0;
      let startedDispatch = 0;
      const observe = t.mock.method(
        fs.realpathSync,
        "native",
        (...args: Parameters<typeof real>) => {
          const result = real(...args);
          if (
            args[0] === target("workspaces", "direct") &&
            ++observedWorkspace === 2
          ) {
            allowed = false;
          }
          return result;
        },
      );
      const create = t.mock.method(
        fs,
        "openSync",
        (...args: Parameters<typeof open>) => {
          if (args[0] === dispatchFile && args[1] === "wx+") startedDispatch++;
          return open(...args);
        },
      );
      try {
        assert.deepEqual(
          applyAuthorizedWorkContinuationDecision(access, decisionId),
          { status: "unconfirmed" },
        );
        assert.equal(observedWorkspace, 2);
        assert.equal(startedDispatch, 0);
        assert.equal(fs.existsSync(dispatchFile), false);
        assert.deepEqual(
          [objectiveFile, taskFile, queueFile].map((file) =>
            fs.readFileSync(file),
          ),
          before,
        );
      } finally {
        create.mock.restore();
        observe.mock.restore();
      }
      continue;
    }
    const remove = fs.rmSync;
    const fault = t.mock.method(
      fs,
      "rmSync",
      (...args: Parameters<typeof remove>) => {
        if (mode === "release_unconfirmed" && args[0] === dispatchFile)
          throw Error("fixture_lock_release_failed");
        return remove(...args);
      },
    );
    try {
      const applied = applyAuthorizedWorkContinuationDecision(
        access,
        decisionId,
      );
      const { attempts } = read("works", "tasks", `${first.taskId}.json`) as {
        attempts: { id: string; state: string; outcome: string }[];
      };
      assert.deepEqual(
        attempts.map(({ id, state, outcome }) => ({ id, state, outcome })),
        [{ id: first.attemptId, state: "terminal", outcome: "cancelled" }],
      );
      assert.deepEqual(fs.readFileSync(objectiveFile), before[0]);
      assert.deepEqual(fs.readFileSync(queueFile), before[2]);
      assert.deepEqual(
        applyAuthorizedWorkContinuationDecision(access, decisionId),
        applied,
      );
      if (mode === "release_unconfirmed") {
        assert.equal(applied.status, "unconfirmed");
        assert.ok("recoveryId" in applied && applied.recoveryId);
        const recovery = readWorkWriteRecovery(
          {
            root: access.root,
            purpose: "recovery",
            revalidate: access.revalidate,
          },
          applied.recoveryId,
        );
        assert.equal(recovery.status, "recorded");
        assert.equal(recovery.lockCount, 1);
        const retained = JSON.parse(fs.readFileSync(dispatchFile, "utf8"));
        const recorded = JSON.parse(
          fs.readFileSync(
            target("recovery", `${applied.recoveryId}.json`),
            "utf8",
          ),
        );
        assert.deepEqual(
          recorded.locks.map(
            ({ name, generation }: { name: string; generation: string }) => ({
              name,
              generation,
            }),
          ),
          [{ name, generation: retained.generation }],
        );
      } else {
        assert.equal(applied.status, "applied");
        assert.deepEqual(await prepareWorkHandoff(root, "direct"), {
          status: "blocked",
          reason: "objective_paused",
        });
        assert.deepEqual(endAuthorizedWorkObjective(access, id), {
          status: "ended",
        });
        const next = await prepareWorkHandoff(root, "direct");
        assert.equal(next.status, "prepared");
        assert.deepEqual(next.item, waiting);
        assert.equal(
          next.settle({ cleanup: "confirmed", outcome: "completed" }).status,
          "settled",
        );
      }
    } finally {
      fault.mock.restore();
    }
  }
});

test("判断一覧は回答者と対象・状態で絞ってから続きの判断IDを返す", (t) => {
  const { root, target, write } = fixture(t);
  const access = {
    root: { directory: root },
    principalId: "work-editor",
    revalidate: () => true,
  };
  const another = { ...access, principalId: "other-editor" };
  const id = "single-task";
  const attempt = {
    id: "attempt-one",
    origin: "task",
    workspaceId: isolated,
    launchGeneration: randomUUID(),
    state: "paused",
  };
  write(["works", "tasks", `${id}.json`], {
    id,
    objectiveId: null,
    attempts: [attempt],
  });
  const input = {
    kind: "continuation",
    target: { kind: "task", id },
    basis: { taskId: id, attemptId: attempt.id },
    question: "同じ試行を継続しますか",
  } as const;
  const records = [access, access, access, another].map((actor) =>
    registerAuthorizedWorkDecision(actor, input),
  );
  for (const saved of records) assert.equal(saved.status, "created");
  const [firstRecord, a, b, otherRecord] = records.flatMap((saved) =>
    saved.status === "created" ? [saved.decision] : [],
  );
  assert.ok(firstRecord && a && b && otherRecord);
  const closed = closeAuthorizedWorkDecision(
    access,
    firstRecord.id,
    "取り下げ",
  );
  assert.equal(closed.status, "saved");
  const [pageOne, pageTwo] = a.id < b.id ? [a, b] : [b, a];
  const confirmed = target("works", "decisions", `${pageOne.id}.json`);
  const unpublishedId = randomUUID();
  fs.writeFileSync(`${confirmed}.pending`, "{", { flag: "wx" });
  fs.writeFileSync(
    target("works", "decisions", `${unpublishedId}.json.pending`),
    "{",
    { flag: "wx" },
  );
  const unavailable = { status: "blocked", reason: "storage_unavailable" };
  assert.deepEqual(
    readAuthorizedWorkDecision(access, pageOne.id, "application"),
    unavailable,
  );
  assert.deepEqual(readAuthorizedWorkDecision(access, pageOne.id, "display"), {
    status: "available",
    decision: pageOne,
  });
  assert.deepEqual(readAuthorizedWorkDecision(another, pageOne.id, "display"), {
    status: "missing",
  });
  assert.deepEqual(
    readAuthorizedWorkDecision(access, unpublishedId, "display"),
    {
      status: "missing",
    },
  );
  const query = { limit: 1, target: input.target, status: "open" } as const;
  assert.deepEqual(listAuthorizedWorkDecisions(access, query), {
    status: "available",
    value: { decisions: [pageOne], continuation: pageOne.id },
  });
  assert.deepEqual(
    listAuthorizedWorkDecisions(access, { ...query, cursor: pageOne.id }),
    {
      status: "available",
      value: { decisions: [pageTwo], continuation: null },
    },
  );
  assert.deepEqual(listAuthorizedWorkDecisions(another, query), {
    status: "available",
    value: { decisions: [otherRecord], continuation: null },
  });
  assert.deepEqual(
    listAuthorizedWorkDecisions(access, { ...query, status: "closed" }),
    {
      status: "available",
      value: { decisions: [closed.decision], continuation: null },
    },
  );
  assert.deepEqual(
    listAuthorizedWorkDecisions(access, {
      ...query,
      target: { kind: "objective", id: "objective-a" },
    }),
    {
      status: "available",
      value: { decisions: [], continuation: null },
    },
  );
  fs.writeFileSync(confirmed, "{");
  assert.deepEqual(
    readAuthorizedWorkDecision(access, pageOne.id, "display"),
    unavailable,
  );
  assert.deepEqual(listAuthorizedWorkDecisions(access, query), unavailable);
});

test("判断の出版結果が不明でも同じIDで照会でき、失効した要求には返さない", (t) => {
  const { root, target, write } = fixture(t);
  const id = "single-task";
  const attempt = {
    id: "attempt-one",
    origin: "task",
    workspaceId: isolated,
    launchGeneration: randomUUID(),
    state: "paused",
  };
  write(["works", "tasks", `${id}.json`], {
    id,
    objectiveId: null,
    attempts: [attempt],
  });
  const input = {
    kind: "continuation",
    target: { kind: "task", id },
    basis: { taskId: id, attemptId: attempt.id },
    question: "同じ試行を継続しますか",
  };
  let allowed = true;
  let revokeOnPublish = false;
  const access = {
    root: { directory: root },
    principalId: "work-editor",
    revalidate: () => allowed,
  };
  const rename = fs.renameSync;
  const fault = t.mock.method(
    fs,
    "renameSync",
    (from: fs.PathLike, to: fs.PathLike) => {
      rename(from, to);
      if (
        typeof to === "string" &&
        path.dirname(to) === target("works", "decisions")
      ) {
        if (revokeOnPublish) allowed = false;
        throw Error("fixture_lost_decision_observation");
      }
    },
  );
  try {
    const first = registerAuthorizedWorkDecision(access, input);
    assert.equal(first.status, "unconfirmed");
    assert.ok("decisionId" in first && first.decisionId);
    assert.equal(
      readAuthorizedWorkDecision(access, first.decisionId, "display").status,
      "available",
    );
    revokeOnPublish = true;
    assert.deepEqual(registerAuthorizedWorkDecision(access, input), {
      status: "unconfirmed",
    });
    assert.equal(fs.readdirSync(target("works", "decisions")).length, 2);
  } finally {
    fault.mock.restore();
  }
});

/** 回答の確定後に通知を失っても、同じ判断と回答を照会し、再出版しない。 @trace PRL-IT-014 */
test("判断の回答確定通知を失っても元の判断を返し再出版しない", (t) => {
  const { root, target, write } = fixture(t);
  const access = {
    root: { directory: root },
    principalId: "work-editor",
    revalidate: () => true,
  };
  const id = "single-task";
  const attemptId = "answer-reentry";
  write(["works", "tasks", `${id}.json`], {
    id,
    objectiveId: null,
    attempts: [
      {
        id: attemptId,
        origin: "task",
        workspaceId: isolated,
        launchGeneration: randomUUID(),
        state: "paused",
      },
    ],
  });
  const request = registerAuthorizedWorkDecision(access, {
    kind: "continuation",
    target: { kind: "task", id },
    basis: { taskId: id, attemptId },
    question: "同じ試行を再開しますか",
  });
  assert.equal(request.status, "created");
  const decisionId = request.decision.id;
  const pathToDecision = target("works", "decisions", `${decisionId}.json`);
  const files = [
    target("works", "tasks", `${id}.json`),
    target("workspaces", isolated, "queue.json"),
  ];
  const untouched = () => files.map((file) => fs.readFileSync(file));
  const original = untouched();
  const answer = { selectedOption: "resume", comment: "確認済み" };
  const rename = fs.renameSync;
  let writes = 0;
  const fault = t.mock.method(
    fs,
    "renameSync",
    (from: fs.PathLike, to: fs.PathLike) => {
      rename(from, to);
      if (to === pathToDecision && ++writes === 1)
        throw Error("fixture_lost_answer_publication");
    },
  );
  try {
    assert.deepEqual(answerAuthorizedWorkDecision(access, decisionId, answer), {
      status: "unconfirmed",
      decisionId,
    });
    const bytes = fs.readFileSync(pathToDecision);
    const result = readAuthorizedWorkDecision(access, decisionId, "display");
    assert.equal(result.status, "available");
    assert.equal(result.decision.status, "answered");
    assert.equal(result.decision.answer.comment, answer.comment);
    assert.deepEqual(answerAuthorizedWorkDecision(access, decisionId, answer), {
      status: "saved",
      decision: result.decision,
    });
    assert.deepEqual(
      answerAuthorizedWorkDecision(access, decisionId, {
        ...answer,
        comment: "別の回答",
      }),
      {
        status: "blocked",
        reason: "decision_already_resolved",
      },
    );
    assert.deepEqual(
      answerAuthorizedWorkDecision(
        { ...access, principalId: "unrelated-editor" },
        decisionId,
        answer,
      ),
      { status: "missing" },
    );
    assert.equal(writes, 1);
    assert.deepEqual(fs.readFileSync(pathToDecision), bytes);
    assert.deepEqual(untouched(), original);
    assert.deepEqual(fs.readdirSync(target("works", "decisions")), [
      `${decisionId}.json`,
    ]);
    assert.deepEqual(fs.readdirSync(target("lock")), []);
  } finally {
    fault.mock.restore();
  }
});

test("成果受入の判断は終了したObjectiveの調停を指し、Task終端だけでは受付しない", async (t) => {
  const { root, target, write } = fixture(t);
  const access = {
    root: { directory: root },
    principalId: "work-editor",
    revalidate: () => true,
  };
  const id = "objective-a";
  const input = {
    kind: "acceptance",
    target: { kind: "objective", id },
    basis: first,
    question: "今回の成果を受け入れますか",
  };
  assert.deepEqual(registerAuthorizedWorkDecision(access, input), {
    status: "blocked",
    reason: "decision_basis_unavailable",
  });
  const file = target("works", "objectives", `${id}.json`);
  const idle = fs.readFileSync(file);
  write(["works", "objectives", `${id}.json`], {
    id,
    taskIds: ["first-task", "later-task"],
    first,
    workspaceId: "direct",
    state: "ended",
  });
  assert.deepEqual(registerAuthorizedWorkDecision(access, input), {
    status: "blocked",
    reason: "storage_unavailable",
  });
  fs.writeFileSync(file, idle);
  assert.equal(admitWork(root, objective).status, "queued");
  const handoff = await prepareWorkHandoff(root, "direct");
  assert.equal(handoff.status, "prepared");
  assert.equal(
    handoff.settle({ cleanup: "confirmed", outcome: "completed" }).status,
    "settled",
  );
  assert.deepEqual(registerAuthorizedWorkDecision(access, input), {
    status: "blocked",
    reason: "decision_basis_unavailable",
  });
  assert.deepEqual(endAuthorizedWorkObjective(access, id), { status: "ended" });
  const saved = registerAuthorizedWorkDecision(access, input);
  assert.equal(saved.status, "created");
  assert.deepEqual(saved.decision, {
    id: saved.decision.id,
    ...input,
    status: "open",
    respondentPrincipalId: access.principalId,
    requestedAt: new Date(saved.decision.requestedAt).toISOString(),
    continuation: null,
    acceptanceDefinition: saved.decision.acceptanceDefinition,
  });
  assert.match(saved.decision.acceptanceDefinition ?? "", /^[a-f0-9]{64}$/u);
  assert.equal(
    observeOpenWorkDecision(root, { kind: "task", id: "first-task" }),
    "none",
  );
  const terminal = fs.readFileSync(file);
  const answered = answerAuthorizedWorkDecision(access, saved.decision.id, {
    selectedOption: "accept",
    comment: null,
  });
  assert.equal(answered.status, "saved");
  assert.equal(answered.decision.status, "answered");
  assert.deepEqual(
    applyAuthorizedWorkAcceptanceDecision(access, saved.decision.id),
    {
      status: "blocked",
      reason: "acceptance_tasks_unconfirmed",
    },
  );
  assert.deepEqual(fs.readFileSync(file), terminal);
});

/** 成果受入の認可、根拠と同じ判断の再適用を照合する。 @trace PRL-IT-008 */
test("成果受入は現在の条件と同じ調停で完了したTaskの根拠をひも付ける", async (t) => {
  const { root, target, write } = fixture(t);
  const access = {
    root: { directory: root },
    principalId: "work-editor",
    revalidate: () => true,
  };
  const another = { ...access, principalId: "other-editor" };
  const id = objective.objectiveId;
  const coordination = { objectiveId: id, workspaceId: "direct", first };
  assert.equal(admitWork(root, objective).status, "queued");
  const start = await prepareWorkHandoff(root, "direct");
  assert.equal(start.status, "prepared");
  assert.equal(
    start.settle({ cleanup: "confirmed", outcome: "completed" }).status,
    "settled",
  );
  assert.equal(
    advanceAuthorizedWorkObjective(access, coordination, {
      ...start.item,
      launchGeneration: start.launch.reference.generation,
    }).status,
    "queued",
  );
  const finish = await prepareWorkHandoff(root, "direct");
  assert.equal(finish.status, "prepared");
  assert.equal(
    finish.settle({ cleanup: "confirmed", outcome: "completed" }).status,
    "settled",
  );
  assert.deepEqual(endAuthorizedWorkObjective(access, id), { status: "ended" });
  const make = (actor: typeof access) => {
    const stored = registerAuthorizedWorkDecision(actor, {
      kind: "acceptance",
      target: { kind: "objective", id },
      basis: first,
      question: "今回の成果を受け入れますか",
    });
    assert.equal(stored.status, "created");
    return stored.decision.id;
  };
  const proof = [{ ...finish.item, evidenceId: "EVD-000001" }];
  const answer = (
    actor: typeof access,
    decisionId: string,
    option: string,
    evidence: readonly object[] = [],
  ) =>
    answerAuthorizedWorkDecision(actor, decisionId, {
      selectedOption: option,
      comment: null,
      evidence,
    });
  const apply = (actor: typeof access, decisionId: string) =>
    applyAuthorizedWorkAcceptanceDecision(actor, decisionId);
  const wait = make(access);
  assert.equal(answer(access, wait, "wait").status, "saved");
  assert.equal(apply(access, wait).status, "applied");
  assert.deepEqual(readAuthorizedWorkObjectiveAcceptance(access, id), {
    status: "available",
    attainment: "pending",
  });
  for (const evidence of [
    [],
    [{ ...proof[0], attemptId: "not-this-coordination" }],
  ]) {
    const missing = make(access);
    assert.equal(answer(access, missing, "accept", evidence).status, "saved");
    assert.deepEqual(apply(access, missing), {
      status: "blocked",
      reason: "acceptance_evidence_unconfirmed",
    });
  }
  const decisionId = make(access);
  assert.equal(answer(access, decisionId, "accept", proof).status, "saved");
  const otherId = make(another);
  assert.equal(answer(another, otherId, "return", proof).status, "saved");
  assert.deepEqual(apply(another, decisionId), { status: "missing" });
  const files = [
    target("works", "tasks", `${start.item.taskId}.json`),
    target("works", "tasks", `${finish.item.taskId}.json`),
    target("works", "objectives", `${id}.json`),
    target("workspaces", "direct", "queue.json"),
  ];
  const before = files.map((file) => fs.readFileSync(file));
  const unrelatedAttempt = {
    id: "other-attempt",
    workspaceId: isolated,
    origin: "task",
    state: "paused",
    launchGeneration: randomUUID(),
  };
  write(["works", "tasks", "single-task.json"], {
    id: "single-task",
    objectiveId: null,
    attempts: [unrelatedAttempt],
  });
  const unrelated = registerAuthorizedWorkDecision(access, {
    kind: "continuation",
    target: { kind: "task", id: "single-task" },
    basis: { taskId: "single-task", attemptId: unrelatedAttempt.id },
    question: "別の試行を再開しますか",
  });
  assert.equal(unrelated.status, "created");
  const otherPending = target(
    "works",
    "decisions",
    `${unrelated.decision.id}.json.pending`,
  );
  fs.writeFileSync(otherPending, "fixture_other_interrupted");
  const unrelatedId = randomUUID();
  const unreadable = target("works", "decisions", `${unrelatedId}.json`);
  const unreadableRecord = {
    id: unrelatedId,
    kind: "acceptance",
    target: { kind: "objective", id: "unrelated-objective" },
    respondentPrincipalId: access.principalId,
    status: "closed",
  } as const;
  write(["works", "decisions", `${unrelatedId}.json`], unreadableRecord);
  assert.equal(
    observeOpenWorkDecision(root, unreadableRecord.target),
    "unconfirmed",
  );
  assert.equal(
    observeOpenWorkDecision(root, { kind: "objective", id: "no-decisions" }),
    "none",
  );
  const beforeUnreadable = fs.readFileSync(unreadable);
  const accepted = apply(access, decisionId);
  assert.equal(accepted.status, "applied");
  assert.deepEqual(fs.readFileSync(unreadable), beforeUnreadable);
  assert.deepEqual(accepted.decision.answer.evidence, proof);
  assert.deepEqual(apply(access, decisionId), accepted);
  assert.deepEqual(apply(another, otherId), {
    status: "blocked",
    reason: "decision_already_resolved",
  });
  assert.deepEqual(
    files.map((file) => fs.readFileSync(file)),
    before,
  );
  assert.equal(
    closeAuthorizedWorkDecision(access, decisionId, "確認完了").status,
    "saved",
  );
  assert.deepEqual(readAuthorizedWorkObjectiveAcceptance(another, id), {
    status: "available",
    attainment: "accepted",
  });
  assert.equal(
    fs.readFileSync(otherPending, "utf8"),
    "fixture_other_interrupted",
  );
  const ownPending = target("works", "decisions", `${decisionId}.json.pending`);
  fs.writeFileSync(ownPending, "fixture_same_interrupted");
  assert.deepEqual(readAuthorizedWorkObjectiveAcceptance(another, id), {
    status: "blocked",
    reason: "storage_unavailable",
  });
  fs.unlinkSync(ownPending);
  assert.equal(
    updateAuthorizedWorkDefinition(
      access,
      "objective",
      id,
      { acceptanceCriteria: ["新しい検証"] },
      () => true,
    ).status,
    "updated",
  );
  assert.deepEqual(apply(another, otherId), {
    status: "blocked",
    reason: "decision_basis_unavailable",
  });
  assert.deepEqual(readAuthorizedWorkObjectiveAcceptance(access, id), {
    status: "available",
    attainment: "pending",
  });
  const returnedId = make(another);
  assert.equal(answer(another, returnedId, "return", proof).status, "saved");
  const file = target("works", "decisions", `${returnedId}.json`);
  const rename = fs.renameSync;
  const fault = t.mock.method(
    fs,
    "renameSync",
    (from: fs.PathLike, to: fs.PathLike) => {
      rename(from, to);
      if (to === file) throw Error("fixture_lost_acceptance_response");
    },
  );
  try {
    const lost = apply(another, returnedId);
    assert.equal(lost.status, "unconfirmed");
    assert.ok("applicationId" in lost && lost.applicationId);
    assert.deepEqual(readAuthorizedWorkObjectiveAcceptance(access, id), {
      status: "available",
      attainment: "returned",
    });
    const beforeResend = fs.readFileSync(file);
    const resent = apply(another, returnedId);
    assert.equal(resent.status, "applied");
    assert.equal(resent.decision.applicationId, lost.applicationId);
    assert.deepEqual(fs.readFileSync(file), beforeResend);
  } finally {
    fault.mock.restore();
  }
});

test("所属Taskは本体を先に消し、途中に残った索引だけを再送で片付ける", (t) => {
  for (const interruption of ["unlink", "publish"] as const) {
    const { root, read, target, write } = fixture(t);
    const access = {
      root: { directory: root },
      principalId: "work-editor",
      revalidate: () => true,
    };
    const file = target("works", "tasks", "later-task.json");
    const owner = target("works", "objectives", "objective-a.json");
    const first = { taskId: "first-task", attemptId: "first-attempt" };
    const setState = (state: "running" | "paused" | "waiting" | "ended") =>
      write(["works", "objectives", "objective-a.json"], {
        id: "objective-a",
        taskIds: ["first-task", "later-task"],
        state,
        workspaceId: "direct",
        first,
        dependencies: [{ taskId: "later-task", requires: "single-task" }],
      });
    const remove = () =>
      deleteAuthorizedWorkDefinition(
        access,
        "task",
        "later-task",
        () => "none",
      );
    for (const state of ["running", "paused"] as const) {
      setState(state);
      assert.deepEqual(remove(), {
        status: "blocked",
        reason: "definition_in_use",
      });
    }
    setState("waiting");
    assert.deepEqual(
      deleteAuthorizedWorkDefinition(
        access,
        "task",
        "first-task",
        () => "none",
      ),
      { status: "blocked", reason: "definition_in_use" },
    );
    if (interruption === "publish") setState("ended");
    const unlink = fs.unlinkSync;
    const rename = fs.renameSync;
    const fault =
      interruption === "unlink"
        ? t.mock.method(fs, "unlinkSync", (path: fs.PathLike) => {
            unlink(path);
            if (path === file) throw Error("fixture_after_task_unlink");
          })
        : t.mock.method(
            fs,
            "renameSync",
            (source: fs.PathLike, destination: fs.PathLike) => {
              if (destination === owner)
                throw Error("fixture_before_index_rename");
              rename(source, destination);
            },
          );
    try {
      assert.equal(remove().status, "unconfirmed");
    } finally {
      fault.mock.restore();
    }
    assert.equal(fs.existsSync(file), false);
    if (interruption === "unlink") {
      const visible = readAuthorizedWorkDefinition(
        access,
        "objective",
        "objective-a",
        () => true,
      );
      assert.equal(visible.status, "available");
      if (visible.status === "available" && visible.value.kind === "objective")
        assert.deepEqual(visible.value.taskIds, ["first-task"]);
    }
    assert.deepEqual(remove(), { status: "deleted", id: "later-task" });
    const after = read("works", "objectives", "objective-a.json") as {
      taskIds: string[];
      dependencies: unknown[];
    };
    assert.deepEqual(after.taskIds, ["first-task"]);
    assert.deepEqual(after.dependencies, []);
    assert.deepEqual(remove(), { status: "missing" });
    if (interruption === "publish") {
      assert.deepEqual(
        deleteAuthorizedWorkDefinition(
          access,
          "task",
          "first-task",
          () => "none",
        ),
        { status: "deleted", id: "first-task" },
      );
      assert.equal(
        readAuthorizedWorkDefinition(
          access,
          "objective",
          "objective-a",
          () => true,
        ).status,
        "available",
      );
    }
  }
});

test("終了済みObjectiveは先頭・中間・末尾の所属Task削除後も残りの進捗を返す", (t) => {
  const items = [
    first,
    { taskId: "later-task", attemptId: "later-attempt" },
    { taskId: "last-task", attemptId: "last-attempt" },
  ];
  for (const removed of items) {
    const { root, write } = fixture(t);
    const access = {
      root: { directory: root },
      principalId: "work-editor",
      revalidate: () => true,
    };
    write(["works", "objectives", "objective-a.json"], {
      id: "objective-a",
      taskIds: items.map(({ taskId }) => taskId),
      state: "ended",
      workspaceId: "direct",
      first,
    });
    for (const [{ taskId, attemptId }, predecessor] of items.map(
      (item, index) => [item, items[index - 1]] as const,
    )) {
      write(["works", "tasks", `${taskId}.json`], {
        id: taskId,
        objectiveId: "objective-a",
        attempts: [
          {
            id: attemptId,
            workspaceId: "direct",
            state: "terminal",
            launchGeneration: randomUUID(),
            outcome: "completed",
            origin: "objective",
            coordination: first,
            ...(predecessor && { predecessor }),
          },
        ],
      });
    }
    assert.equal(
      readAuthorizedWorkObjectiveProgress(access, "objective-a").status,
      "available",
    );
    assert.deepEqual(
      deleteAuthorizedWorkDefinition(
        access,
        "task",
        removed.taskId,
        () => "none",
      ),
      { status: "deleted", id: removed.taskId },
    );
    const tasks = items
      .filter((item) => item !== removed)
      .map(({ taskId, attemptId }) => ({
        taskId,
        attempt: { attemptId, state: "terminal", outcome: "completed" },
      }));
    const progress = readAuthorizedWorkObjectiveProgress(
      access,
      "objective-a",
      () => true,
    );
    assert.deepEqual(progress, {
      status: "available",
      value: {
        objectiveId: "objective-a",
        coordinationState: "ended",
        workspaceId: "direct",
        availableActions: [],
        tasks,
      },
    });
    const detail = readAuthorizedWorkObjectiveDetail(
      access,
      "objective-a",
      () => true,
      () => true,
    );
    assert.equal(detail.status, "available");
    if (detail.status === "available")
      assert.deepEqual(detail.value.progress?.tasks, tasks);
  }
});

test("定義削除はGraph・所属・未完了試行・未閉鎖判断を保全する", (t) => {
  const { root, target, write } = fixture(t);
  const access = {
    root: { directory: root },
    principalId: "work-editor",
    revalidate: () => true,
  };
  const busy = { status: "blocked", reason: "definition_in_use" };
  write(["works", "objectives", "objective-a.json"], {
    id: "objective-a",
    taskIds: ["first-task", "later-task"],
    dependencies: [{ taskId: "later-task", requires: "first-task" }],
    state: "idle",
  });
  assert.deepEqual(
    deleteAuthorizedWorkDefinition(access, "task", "first-task", () => "none"),
    { status: "blocked", reason: "definition_referenced" },
  );
  write(["works", "objectives", "objective-empty.json"], {
    id: "objective-empty",
    taskIds: [],
    state: "idle",
  });
  write(["works", "tasks", "member-not-in-graph.json"], {
    id: "member-not-in-graph",
    objectiveId: "objective-empty",
    attempts: [],
  });
  assert.deepEqual(
    deleteAuthorizedWorkDefinition(
      access,
      "objective",
      "objective-empty",
      (target) => (target.kind === "task" ? "open" : "none"),
    ),
    busy,
  );
  assert.deepEqual(
    deleteAuthorizedWorkDefinition(
      access,
      "task",
      "member-not-in-graph",
      () => "open",
    ),
    busy,
  );
  assert.deepEqual(
    deleteAuthorizedWorkDefinition(
      access,
      "task",
      "member-not-in-graph",
      () => "unconfirmed",
    ),
    { status: "blocked", reason: "storage_unavailable" },
  );
  assert.deepEqual(
    deleteAuthorizedWorkDefinition(
      access,
      "task",
      "member-not-in-graph",
      () => "none",
    ),
    { status: "deleted", id: "member-not-in-graph" },
  );
  assert.deepEqual(
    deleteAuthorizedWorkDefinition(
      access,
      "objective",
      "objective-empty",
      () => "none",
    ),
    { status: "deleted", id: "objective-empty" },
  );
  assert.deepEqual(
    deleteAuthorizedWorkDefinition(
      access,
      "objective",
      "objective-empty",
      () => "none",
    ),
    { status: "missing" },
  );
  assert.equal(
    admitWork(root, {
      kind: "task",
      taskId: "single-task",
      attemptId: "attempt-one",
      workspaceId: "direct",
    }).status,
    "queued",
  );
  assert.deepEqual(
    deleteAuthorizedWorkDefinition(access, "task", "single-task", () => "none"),
    busy,
  );
  assert.equal(
    fs.existsSync(target("works", "tasks", "single-task.json")),
    true,
  );
  assert.deepEqual(fs.readdirSync(target("lock")), []);
});

test("Objective削除は外からの依存を壊さず、Graphにない所属Taskもまとめて消す", (t) => {
  const { root, target, write } = fixture(t);
  const access = {
    root: { directory: root },
    principalId: "work-editor",
    revalidate: () => true,
  };
  write(["works", "tasks", "before-graph.json"], {
    id: "before-graph",
    objectiveId: "objective-a",
    attempts: [],
  });
  write(["works", "tasks", "other-task.json"], {
    id: "other-task",
    objectiveId: "other-objective",
    attempts: [],
  });
  write(["works", "objectives", "other-objective.json"], {
    id: "other-objective",
    taskIds: ["other-task"],
    dependencies: [{ taskId: "other-task", requires: "before-graph" }],
    state: "idle",
  });
  const files = ["first-task", "later-task", "before-graph"].map((id) =>
    target("works", "tasks", `${id}.json`),
  );
  const objectiveFile = target("works", "objectives", "objective-a.json");
  const original = [...files, objectiveFile].map((file) =>
    fs.readFileSync(file),
  );
  assert.deepEqual(
    deleteAuthorizedWorkDefinition(access, "objective", "objective-a"),
    { status: "blocked", reason: "definition_in_use" },
  );
  assert.deepEqual(
    [...files, objectiveFile].map((file) => fs.readFileSync(file)),
    original,
  );
  write(["works", "objectives", "other-objective.json"], {
    id: "other-objective",
    taskIds: ["other-task"],
    dependencies: [],
    state: "idle",
  });
  assert.deepEqual(
    deleteAuthorizedWorkDefinition(access, "objective", "objective-a"),
    { status: "deleted", id: "objective-a" },
  );
  assert.ok([...files, objectiveFile].every((file) => !fs.existsSync(file)));
  assert.ok(fs.existsSync(target("works", "tasks", "other-task.json")));
  assert.ok(fs.existsSync(target("works", "tasks", "single-task.json")));
});

test("他のWorkspaceの引渡しは一覧に残った削除済みObjectiveで停止しない", async (t) => {
  const { root, target } = fixture(t);
  const access = {
    root: { directory: root },
    principalId: "work-editor",
    revalidate: () => true,
  };
  const admission = admitWork(root, {
    kind: "task",
    taskId: "single-task",
    attemptId: "isolated-attempt",
    workspaceId: isolated,
  });
  assert.equal(admission.status, "queued");
  const list = fs.readdirSync;
  let deleted = false;
  const scan = t.mock.method(
    fs,
    "readdirSync",
    (...args: Parameters<typeof list>) => {
      const names = list(...args);
      if (!deleted && args[0] === target("works", "objectives")) {
        deleted = true;
        assert.deepEqual(
          deleteAuthorizedWorkDefinition(access, "objective", "objective-a"),
          { status: "deleted", id: "objective-a" },
        );
      }
      return names;
    },
  );
  try {
    const handoff = await prepareWorkHandoff(root, isolated);
    assert.ok(deleted);
    assert.equal(handoff.status, "prepared");
    assert.equal(handoff.item.taskId, "single-task");
    assert.equal(
      handoff.settle({ cleanup: "confirmed", outcome: "completed" }).status,
      "settled",
    );
  } finally {
    scan.mock.restore();
  }
});

test("別Workspaceの引渡し中に削除の印が確定しても、消えた途中版で停止しない", async (t) => {
  const { root, target, write } = fixture(t);
  assert.equal(
    admitWork(root, {
      kind: "task",
      taskId: "single-task",
      attemptId: "isolated-attempt",
      workspaceId: isolated,
    }).status,
    "queued",
  );
  const objectiveFile = target("works", "objectives", "objective-a.json");
  write(["works", "objectives", "objective-a.json.pending"], {
    id: "objective-a",
    taskIds: ["first-task", "later-task"],
    state: "idle",
    deleting: {
      taskIds: ["first-task", "later-task"],
    },
  });
  const list = fs.readdirSync;
  let published = false;
  const scan = t.mock.method(
    fs,
    "readdirSync",
    (...args: Parameters<typeof list>) => {
      const names = list(...args);
      if (!published && args[0] === target("works", "objectives")) {
        published = true;
        fs.renameSync(`${objectiveFile}.pending`, objectiveFile);
      }
      return names;
    },
  );
  try {
    const handoff = await prepareWorkHandoff(root, isolated);
    assert.equal(published, true);
    assert.equal(handoff.status, "prepared");
    assert.equal(handoff.item.taskId, "single-task");
    assert.equal(
      handoff.settle({ cleanup: "confirmed", outcome: "completed" }).status,
      "settled",
    );
  } finally {
    scan.mock.restore();
  }
});

test("中断中のObjectiveは他の削除を止めず、再入場は印と所属を確認して残りを消す", (t) => {
  const { root, target, write } = fixture(t);
  const access = {
    root: { directory: root },
    principalId: "work-editor",
    revalidate: () => true,
  };
  const earlier = target("works", "tasks", "first-task.json");
  const later = target("works", "tasks", "later-task.json");
  const owner = target("works", "objectives", "objective-a.json");
  write(["works", "objectives", "other-objective.json"], {
    id: "other-objective",
    taskIds: [],
    state: "idle",
  });
  const laterBytes = fs.readFileSync(later);
  const unlink = fs.unlinkSync;
  const fault = t.mock.method(fs, "unlinkSync", (file: fs.PathLike) => {
    if (file === later) throw Error("fixture_objective_deletion_interrupted");
    return unlink(file);
  });
  try {
    const result = deleteAuthorizedWorkDefinition(
      access,
      "objective",
      "objective-a",
    );
    assert.equal(result.status, "unconfirmed");
    assert.ok("recoveryId" in result && result.recoveryId);
  } finally {
    fault.mock.restore();
  }
  assert.equal(fs.existsSync(earlier), false);
  assert.deepEqual(JSON.parse(fs.readFileSync(owner, "utf8")).deleting, {
    taskIds: ["first-task", "later-task"],
  });
  const readOnly = listAuthorizedWorkObjectives(access, { limit: 10 });
  assert.equal(readOnly.status, "available");
  assert.ok(
    !readOnly.value.objectives.some(
      ({ objectiveId }) => objectiveId === "objective-a",
    ),
  );
  const writable = listAuthorizedWorkObjectives(
    access,
    { limit: 10 },
    () => true,
  );
  assert.equal(writable.status, "available");
  assert.deepEqual(
    writable.value.objectives.find(
      ({ objectiveId }) => objectiveId === "objective-a",
    ),
    { objectiveId: "objective-a", deleting: true },
  );
  let writeCheck = 0;
  assert.deepEqual(
    listAuthorizedWorkObjectives(
      access,
      { limit: 10 },
      () => ++writeCheck === 1,
    ),
    { status: "blocked", reason: "not_authorized" },
  );
  assert.deepEqual(
    deleteAuthorizedWorkDefinition(access, "objective", "other-objective"),
    { status: "deleted", id: "other-objective" },
  );
  assert.deepEqual(fs.readFileSync(later), laterBytes);
  assert.deepEqual(
    createWorkDefinition(root, {
      kind: "task",
      id: "first-task",
      objectiveId: null,
      definition: taskDefinition,
    }),
    { status: "blocked", reason: "definition_in_use" },
  );
  assert.equal(admitWork(root, objective).status, "blocked");
  write(["works", "tasks", "later-task.json"], {
    id: "later-task",
    objectiveId: "objective-a",
    attempts: [],
    definition: { ...taskDefinition, instruction: "別の指示" },
  });
  assert.deepEqual(
    deleteAuthorizedWorkDefinition(access, "objective", "objective-a"),
    { status: "deleted", id: "objective-a" },
  );
  assert.ok([earlier, later, owner].every((file) => !fs.existsSync(file)));
  assert.deepEqual(
    deleteAuthorizedWorkDefinition(access, "objective", "objective-a"),
    { status: "missing" },
  );
  assert.deepEqual(
    createWorkDefinition(root, {
      kind: "objective",
      id: "objective-a",
      definition: objectiveDefinition,
    }),
    { status: "created", id: "objective-a" },
  );
  assert.deepEqual(
    createWorkDefinition(root, {
      kind: "task",
      id: "first-task",
      objectiveId: "objective-a",
      definition: taskDefinition,
    }),
    { status: "created", id: "first-task" },
  );
  assert.deepEqual(
    deleteAuthorizedWorkDefinition(access, "objective", "objective-a"),
    { status: "deleted", id: "objective-a" },
  );
  assert.ok([earlier, owner].every((file) => !fs.existsSync(file)));
});

test("Objective削除の完了通知を失っても元のロック内で記録の不存在を確定する", (t) => {
  const { root, target } = fixture(t);
  const plan = target("works", "objectives", "objective-a.json");
  const access = {
    root: { directory: root },
    principalId: "work-editor",
    revalidate: () => true,
  };
  const unlink = fs.unlinkSync;
  let removed = false;
  const fault = t.mock.method(fs, "unlinkSync", (file: fs.PathLike) => {
    unlink(file);
    if (file === plan) {
      removed = true;
      throw Error("fixture_objective_deletion_acknowledgement_lost");
    }
  });
  try {
    assert.deepEqual(
      deleteAuthorizedWorkDefinition(access, "objective", "objective-a"),
      { status: "deleted", id: "objective-a" },
    );
  } finally {
    fault.mock.restore();
  }
  assert.equal(removed, true);
  assert.equal(fs.existsSync(plan), false);
  assert.equal(
    fs.existsSync(target("works", "objectives", "objective-a.json")),
    false,
  );
  assert.equal(
    fs.existsSync(target("works", "tasks", "first-task.json")),
    false,
  );
  assert.equal(
    fs.existsSync(target("works", "tasks", "single-task.json")),
    true,
  );
});

test("定義削除は正準名の衝突と終端済み試行の未解決の回復を保全する", (t) => {
  const { root, target, write } = fixture(t);
  const access = {
    root: { directory: root },
    principalId: "work-editor",
    revalidate: () => true,
  };
  const id = "single-task";
  const file = target("works", "tasks", `${id}.json`);
  const alternate = target("works", "tasks", "SINGLE-TASK.json");
  const original = fs.readFileSync(file);
  const unavailable = { status: "blocked", reason: "storage_unavailable" };
  assert.deepEqual(
    deleteAuthorizedWorkDefinition(access, "task", "SINGLE-TASK", () => "none"),
    unavailable,
  );
  if (!fs.existsSync(alternate)) {
    fs.writeFileSync(alternate, original, { flag: "wx" });
    assert.deepEqual(
      deleteAuthorizedWorkDefinition(access, "task", id, () => "none"),
      unavailable,
    );
    assert.deepEqual(fs.readFileSync(alternate), original);
    fs.unlinkSync(alternate);
  }
  assert.deepEqual(fs.readFileSync(file), original);
  const pending = target("works", "tasks", "SINGLE-TASK.JSON.pending");
  assert.deepEqual(
    deleteAuthorizedWorkDefinition(access, "task", id, () => {
      fs.writeFileSync(pending, original, { flag: "wx" });
      return "none";
    }),
    unavailable,
  );
  assert.deepEqual(fs.readFileSync(file), original);
  assert.deepEqual(fs.readFileSync(pending), original);
  fs.unlinkSync(pending);
  const attempt = {
    id: "attempt-one",
    origin: "task",
    workspaceId: isolated,
    launchGeneration: randomUUID(),
    state: "terminal",
    outcome: "completed",
  };
  write(["works", "tasks", `${id}.json`], {
    id,
    objectiveId: null,
    attempts: [attempt],
  });
  const terminal = fs.readFileSync(file);
  const hostPending = target(
    "recovery",
    "host-operation.OP-100001.json.pending",
  );
  fs.writeFileSync(hostPending, "partial");
  assert.deepEqual(
    deleteAuthorizedWorkDefinition(access, "task", id, () => "none"),
    unavailable,
  );
  assert.deepEqual(fs.readFileSync(file), terminal);
  fs.unlinkSync(hostPending);
  assert.deepEqual(deleteAuthorizedWorkDefinition(access, "task", id), {
    status: "deleted",
    id,
  });
});

test("終端済みTaskの削除は元の実行枠が残ると止まり、同じWorkspaceの別世代では止まらない", (t) => {
  const { root, target, write } = fixture(t);
  const id = "single-task";
  const access = {
    root: { directory: root },
    principalId: "work-editor",
    revalidate: () => true,
  };
  const authority = observeWorkDefinitionRepository(access);
  assert.ok(authority);
  const lockStore = {
    binding: authority.repositoryBinding,
    lockDirectory: target("lock"),
  };
  const original = acquireWorkScopeLock(lockStore, "dispatch", "direct");
  assert.equal(original.status, "acquired");
  t.after(() => original.lock.release());
  write(["works", "tasks", `${id}.json`], {
    id,
    objectiveId: null,
    attempts: [
      {
        id: "attempt-one",
        origin: "task",
        workspaceId: "direct",
        launchGeneration: original.lock.reference.generation,
        state: "terminal",
        outcome: "completed",
      },
    ],
  });
  const file = target("works", "tasks", `${id}.json`);
  const before = fs.readFileSync(file);
  const deleteTask = () => deleteAuthorizedWorkDefinition(access, "task", id);
  assert.deepEqual(deleteTask(), {
    status: "blocked",
    reason: "definition_in_use",
  });
  assert.deepEqual(fs.readFileSync(file), before);
  assert.equal(original.lock.release(), true);
  const next = acquireWorkScopeLock(lockStore, "dispatch", "direct");
  assert.equal(next.status, "acquired");
  t.after(() => next.lock.release());
  assert.deepEqual(deleteTask(), { status: "deleted", id });
  assert.equal(next.lock.assertLive(), true);
  assert.equal(next.lock.release(), true);
});

test("終端済みTaskの削除は同じ試行の書込み回復が残る場合だけ止まる", (t) => {
  const { root, target, write } = fixture(t);
  const id = "single-task";
  const attempt = {
    id: "attempt-one",
    origin: "task",
    workspaceId: "direct",
    launchGeneration: randomUUID(),
    state: "terminal",
    outcome: "completed",
  };
  const access = {
    root: { directory: root },
    principalId: "work-editor",
    revalidate: () => true,
  };
  write(["works", "tasks", `${id}.json`], {
    id,
    objectiveId: null,
    attempts: [attempt],
  });
  const file = target("works", "tasks", `${id}.json`);
  const original = fs.readFileSync(file);
  const authority = observeWorkDefinitionRepository(access);
  assert.ok(authority);
  const capture = captureWorkWriteRecovery(authority);
  assert.ok(capture);
  const record = (taskId: string) =>
    capture(
      { status: "unconfirmed", references: [] },
      { kind: "attempt", taskId, attemptId: attempt.id, workspaceId: "direct" },
    );
  const unrelated = record("other-task");
  const matching = record(id);
  assert.ok(unrelated && matching && unrelated !== matching);
  const deleteTask = () => deleteAuthorizedWorkDefinition(access, "task", id);
  assert.deepEqual(deleteTask(), {
    status: "blocked",
    reason: "definition_in_use",
  });
  assert.deepEqual(fs.readFileSync(file), original);
  const recovery = target("recovery", `${matching}.json`);
  fs.renameSync(recovery, `${recovery}.pending`);
  assert.deepEqual(deleteTask(), {
    status: "blocked",
    reason: "storage_unavailable",
  });
  assert.deepEqual(fs.readFileSync(file), original);
  fs.unlinkSync(`${recovery}.pending`);
  assert.deepEqual(deleteTask(), { status: "deleted", id });
  assert.ok(fs.existsSync(target("recovery", `${unrelated}.json`)));
});

test("定義削除の直後に観測できなくなると同じ対象の削除回復を返す", (t) => {
  const { root, target } = fixture(t);
  const rootAccess = { directory: root };
  const id = "single-task";
  const file = target("works", "tasks", `${id}.json`);
  const unlink = fs.unlinkSync;
  const fault = t.mock.method(fs, "unlinkSync", (candidate: fs.PathLike) => {
    unlink(candidate);
    if (candidate === file) throw Error("fixture_lost_delete_observation");
  });
  try {
    const result = deleteAuthorizedWorkDefinition(
      { root: rootAccess, principalId: "work-editor", revalidate: () => true },
      "task",
      id,
      () => "none",
    );
    assert.equal(result.status, "unconfirmed");
    assert.ok("recoveryId" in result && typeof result.recoveryId === "string");
    assert.equal(fs.existsSync(file), false);
    assert.equal(
      fs.existsSync(target("works", "tasks", "first-task.json")),
      true,
    );
    assert.deepEqual(
      readWorkWriteRecovery(
        { purpose: "recovery", root: rootAccess, revalidate: () => true },
        result.recoveryId,
      ),
      {
        status: "recorded",
        lockCount: 0,
        gitIgnoreRecoveryRequired: false,
        definition: {
          kind: "definition",
          definitionKind: "task",
          id,
          operation: "delete",
        },
      },
    );
    assert.deepEqual(fs.readdirSync(target("lock")), []);
  } finally {
    fault.mock.restore();
  }
});

test("所属Task削除の解放がすべて不明なら参照・Objective・Taskの3ロックを記録する", (t) => {
  const { root, target, write } = fixture(t);
  const rootAccess = { directory: root };
  const id = "owned-task";
  const objectiveId = "objective-owner";
  write(["works", "objectives", `${objectiveId}.json`], {
    id: objectiveId,
    taskIds: [id],
    state: "idle",
  });
  write(["works", "tasks", `${id}.json`], { id, objectiveId, attempts: [] });
  const lockNames = [
    workTopologyLock,
    scopeName("objective", objectiveId),
    scopeName("task", id),
  ];
  const releaseOrder: string[] = [];
  const remove = fs.rmSync;
  const fault = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      if (
        typeof args[0] === "string" &&
        path.dirname(args[0]) === target("lock")
      ) {
        releaseOrder.push(path.basename(args[0]));
        throw Error("fixture_lock_release_failed");
      }
      return remove(...args);
    },
  );
  try {
    const result = deleteAuthorizedWorkDefinition(
      { root: rootAccess, principalId: "work-editor", revalidate: () => true },
      "task",
      id,
      () => {
        assert.deepEqual(
          fs.readdirSync(target("lock")).sort(),
          [...lockNames].sort(),
        );
        return "none";
      },
    );
    assert.equal(result.status, "unconfirmed");
    assert.ok("recoveryId" in result && typeof result.recoveryId === "string");
    assert.deepEqual(releaseOrder, [...lockNames].reverse());
    assert.equal(fs.existsSync(target("works", "tasks", `${id}.json`)), false);
    assert.deepEqual(
      readWorkWriteRecovery(
        { purpose: "recovery", root: rootAccess, revalidate: () => true },
        result.recoveryId,
      ),
      {
        status: "recorded",
        lockCount: 3,
        gitIgnoreRecoveryRequired: false,
        definition: {
          kind: "definition",
          definitionKind: "task",
          id,
          operation: "delete",
        },
      },
    );
    const stored = JSON.parse(
      fs.readFileSync(target("recovery", `${result.recoveryId}.json`), "utf8"),
    );
    const locks = stored.locks.map((lock: { name: string }) =>
      lock.name === scopeName("task", id)
        ? { ...lock, generation: randomUUID() }
        : lock,
    );
    const hash = createHash("sha256")
      .update(
        JSON.stringify([stored.repositoryBinding, locks, null, stored.source]),
      )
      .digest("hex");
    const wrong = `work-write.${hash}`;
    fs.writeFileSync(
      target("recovery", `${wrong}.json`),
      `${JSON.stringify({ ...stored, id: wrong, locks }, null, 2)}\n`,
    );
    assert.deepEqual(
      readWorkWriteRecovery(
        { purpose: "recovery", root: rootAccess, revalidate: () => true },
        wrong,
      ),
      { status: "unconfirmed" },
    );
  } finally {
    fault.mock.restore();
  }
});

test("定義の部分更新は所属とGraphを保ち、現在の調停と途中記録を避ける", (t) => {
  const { root, read, target } = fixture(t);
  const access = {
    root: { directory: root },
    principalId: "work-editor",
    revalidate: () => true,
  };
  const update = (kind: "task" | "objective", id: string, patch: unknown) =>
    updateAuthorizedWorkDefinition(access, kind, id, patch, () => true);
  const task = ["works", "tasks", "later-task.json"] as const;
  const owner = ["works", "objectives", "objective-a.json"] as const;
  assert.deepEqual(update("task", "later-task", { readPaths: [] }), {
    status: "updated",
    id: "later-task",
  });
  assert.deepEqual(read(...task), {
    id: "later-task",
    objectiveId: "objective-a",
    definition: { ...taskDefinition, readPaths: [] },
    attempts: [],
  });
  assert.deepEqual(
    update("objective", "objective-a", { purpose: "目的の追加説明" }),
    {
      status: "updated",
      id: "objective-a",
    },
  );
  assert.deepEqual(read(...owner), {
    id: "objective-a",
    definition: { ...objectiveDefinition, purpose: "目的の追加説明" },
    taskIds: ["first-task", "later-task"],
    state: "idle",
  });
  assert.equal(admitWork(root, objective).status, "queued");
  const taskBefore = fs.readFileSync(target(...task));
  const ownerBefore = fs.readFileSync(target(...owner));
  const blocked = { status: "blocked", reason: "definition_in_use" };
  assert.deepEqual(
    update("task", "later-task", { instruction: "別の指示" }),
    blocked,
  );
  assert.deepEqual(
    update("objective", "objective-a", { purpose: "別の目的" }),
    blocked,
  );
  assert.deepEqual(fs.readFileSync(target(...task)), taskBefore);
  assert.deepEqual(fs.readFileSync(target(...owner)), ownerBefore);
  const pending = target("works", "tasks", "single-task.json.pending");
  fs.writeFileSync(pending, "unconfirmed publication");
  const unknown = update("task", "single-task", {
    instruction: "途中で更新しない",
  });
  assert.deepEqual(unknown, {
    status: "blocked",
    reason: "storage_unavailable",
  });
  assert.equal(fs.readFileSync(pending, "utf8"), "unconfirmed publication");
  assert.deepEqual(fs.readdirSync(target("lock")), []);
});

test("同じ定義の別更新で置換が不明になっても、回復参照を使い回さない", (t) => {
  const { root, target } = fixture(t);
  const file = target("works", "tasks", "single-task.json");
  const pending = `${file}.pending`;
  const original = fs.readFileSync(file);
  const originalRename = fs.renameSync;
  const fault = t.mock.method(
    fs,
    "renameSync",
    (from: fs.PathLike, to: fs.PathLike) => {
      if (from === pending && to === file)
        throw new Error("fixture_replace_unconfirmed");
      return originalRename(from, to);
    },
  );
  let current = true;
  const access = {
    root: { directory: root },
    principalId: "work-editor",
    revalidate: () => current,
  };
  const recovery = {
    root: access.root,
    purpose: "recovery",
    revalidate: () => true,
  };
  const references = new Set<string>();
  try {
    for (const instruction of ["最初の更新", "次の更新"]) {
      const result = updateAuthorizedWorkDefinition(
        access,
        "task",
        "single-task",
        { instruction },
        () => true,
      );
      assert.equal(result.status, "unconfirmed");
      assert.ok(
        "recoveryId" in result && typeof result.recoveryId === "string",
      );
      references.add(result.recoveryId);
      assert.deepEqual(readWorkWriteRecovery(recovery, result.recoveryId), {
        status: "recorded",
        lockCount: 0,
        gitIgnoreRecoveryRequired: false,
        definition: {
          kind: "definition",
          definitionKind: "task",
          id: "single-task",
        },
      });
      assert.deepEqual(fs.readFileSync(file), original);
      assert.ok(fs.existsSync(pending));
      // 試験で作った途中版だけを片付け、次の別操作を発行できる状態に戻す。
      fs.unlinkSync(pending);
    }
  } finally {
    fault.mock.restore();
  }
  assert.equal(references.size, 2);
  const originalSync = fs.fsyncSync;
  const revoke = t.mock.method(fs, "fsyncSync", (descriptor: number) => {
    originalSync(descriptor);
    if (fs.existsSync(pending)) current = false;
  });
  try {
    assert.deepEqual(
      updateAuthorizedWorkDefinition(
        access,
        "task",
        "single-task",
        { instruction: "失効" },
        () => true,
      ),
      {
        status: "unconfirmed",
      },
    );
  } finally {
    revoke.mock.restore();
  }
  assert.deepEqual(fs.readFileSync(file), original);
  assert.equal(
    fs
      .readdirSync(target("recovery"))
      .filter((name) => name.startsWith("work-write.")).length,
    3,
  );
});

test("分割定義の一覧は途中ファイルを読まず、確定ファイルの異常は隠さない", (t) => {
  const { root, target, write } = fixture(t);
  const access = {
    root: { directory: root },
    principalId: "work-reader",
    revalidate: () => true,
  };
  write(["works", "objectives", "objective-z.json"], {
    id: "objective-z",
    taskIds: ["single-task"],
    state: "idle",
  });
  for (const [kind, list, firstId, lastId] of [
    ["objectives", listAuthorizedWorkObjectives, "objective-a", "objective-z"],
    ["tasks", listAuthorizedWorkTasks, "first-task", "single-task"],
  ] as const) {
    const early = target("works", kind, "a-draft.json.pending");
    const late = target("works", kind, "z-draft.json.pending");
    for (const file of [early, late])
      fs.writeFileSync(file, "{", { flag: "wx" });
    const firstPage = list(access, { limit: 1 });
    assert.equal(firstPage.status, "available");
    assert.equal(firstPage.value.continuation, firstId);
    const lastPage = list(access, { limit: 1, cursor: lastId });
    assert.equal(lastPage.status, "available");
    assert.deepEqual(lastPage.value, { [kind]: [], continuation: null });
    assert.equal(fs.readFileSync(early, "utf8"), "{");
    const confirmed = target("works", kind, `${firstId}.json`);
    const pending = target(
      "works",
      kind,
      `${firstId.toUpperCase()}.json.pending`,
    );
    fs.writeFileSync(pending, "{");
    fs.writeFileSync(`${confirmed}.pending`, "{");
    assert.deepEqual(list(access, { limit: 1 }), firstPage);
    const unavailable = { status: "blocked", reason: "storage_unavailable" };
    fs.writeFileSync(confirmed, "{");
    assert.deepEqual(list(access, { limit: 1 }), unavailable);
  }
});

/** 途中版の書込みで失敗しても、元の正本と他の記録を保全する。 @trace PRL-IT-012 */
test("定義の途中版を開けない・部分書込み・確定失敗は正本を置き換えない", async (t) => {
  for (const stage of ["open", "partial", "sync"] as const) {
    await t.test(stage, (t) => {
      const { root, target } = fixture(t);
      const id = "objective-a";
      const file = target("works", "objectives", `${id}.json`);
      const pending = `${file}.pending`;
      const lock = target("lock", scopeName("objective", id));
      const peer = target("works", "tasks", "first-task.json");
      const before = fs.readFileSync(file);
      const peerBefore = fs.readFileSync(peer);
      const access = {
        root: { directory: root },
        principalId: "work-editor",
        revalidate: () => true,
      };
      const open = fs.openSync;
      const close = fs.closeSync;
      const write = fs.writeFileSync;
      const sync = fs.fsyncSync;
      const rename = fs.renameSync;
      let pendingDescriptor: number | undefined;
      let failures = 0;
      let replacements = 0;
      const fail = () => {
        failures++;
        throw Object.assign(Error("fixture_publication_failure"), {
          code: "EIO",
        });
      };
      const injected = [
        t.mock.method(fs, "openSync", (...args: Parameters<typeof open>) => {
          if (args[0] !== pending || args[1] !== "wx") return open(...args);
          if (stage === "open") fail();
          pendingDescriptor = open(...args);
          return pendingDescriptor;
        }),
        t.mock.method(fs, "closeSync", (descriptor: number) => {
          if (descriptor === pendingDescriptor) pendingDescriptor = undefined;
          close(descriptor);
        }),
        t.mock.method(
          fs,
          "writeFileSync",
          (...args: Parameters<typeof write>) => {
            if (stage === "partial" && args[0] === pendingDescriptor) {
              write(args[0], "{");
              fail();
            }
            write(...args);
          },
        ),
        t.mock.method(fs, "fsyncSync", (descriptor: number) => {
          if (stage === "sync" && descriptor === pendingDescriptor) fail();
          sync(descriptor);
        }),
        t.mock.method(
          fs,
          "renameSync",
          (...args: Parameters<typeof rename>) => {
            if (args[1] === file) replacements++;
            rename(...args);
          },
        ),
      ];
      const purpose = "変更後の目的";
      const update = () =>
        updateAuthorizedWorkDefinition(
          access,
          "objective",
          id,
          { purpose },
          () => true,
        );
      try {
        const result = update();
        assert.equal(failures, 1);
        assert.equal(replacements, 0);
        assert.equal(result.status, "unconfirmed");
        assert.ok(
          "recoveryId" in result && typeof result.recoveryId === "string",
        );
        assert.deepEqual(
          readWorkWriteRecovery(
            { ...access, purpose: "recovery" },
            result.recoveryId,
          ),
          {
            status: "recorded",
            lockCount: 0,
            gitIgnoreRecoveryRequired: false,
            definition: { kind: "definition", definitionKind: "objective", id },
          },
        );
      } finally {
        for (const mock of injected) mock.mock.restore();
      }
      assert.deepEqual(fs.readFileSync(file), before);
      assert.deepEqual(fs.readFileSync(peer), peerBefore);
      assert.equal(fs.existsSync(lock), false);
      if (stage === "open") {
        assert.equal(fs.existsSync(pending), false);
        assert.deepEqual(update(), { status: "updated", id });
        assert.equal(
          JSON.parse(fs.readFileSync(file, "utf8")).definition.purpose,
          purpose,
        );
        assert.equal(fs.existsSync(pending), false);
      } else {
        const bytes = fs.readFileSync(pending);
        if (stage === "partial") assert.equal(bytes.toString("utf8"), "{");
        else
          assert.equal(
            JSON.parse(bytes.toString("utf8")).definition.purpose,
            purpose,
          );
        assert.deepEqual(update(), {
          status: "blocked",
          reason: "storage_unavailable",
        });
        assert.deepEqual(fs.readFileSync(pending), bytes);
        assert.deepEqual(fs.readFileSync(file), before);
      }
      assert.deepEqual(fs.readFileSync(peer), peerBefore);
    });
  }
});

/** 分割定義の出版と終了時の確認を区別する。 @trace PRL-IT-012 */
test("定義の置換後に通知・読戻し・解放を失っても成功扱いせず同じ記録を保全する", async (t) => {
  for (const stage of ["rename", "readback", "release"] as const) {
    await t.test(stage, (t) => {
      const { root, target } = fixture(t);
      const id = "objective-a";
      const file = target("works", "objectives", `${id}.json`);
      const pending = `${file}.pending`;
      const lock = target("lock", scopeName("objective", id));
      const other = target("works", "tasks", "first-task.json");
      const unchanged = fs.readFileSync(other);
      const access = {
        root: { directory: root },
        principalId: "work-editor",
        revalidate: () => true,
      };
      const rename = fs.renameSync;
      const open = fs.openSync;
      const remove = fs.rmSync;
      let replacements = 0;
      let failures = 0;
      const refs = [
        t.mock.method(
          fs,
          "renameSync",
          (from: fs.PathLike, to: fs.PathLike) => {
            rename(from, to);
            if (from !== pending || to !== file) return;
            replacements++;
            if (stage === "rename") {
              failures++;
              throw Error("fixture_rename_notification_lost");
            }
          },
        ),
        t.mock.method(fs, "openSync", (...args: Parameters<typeof open>) => {
          if (stage === "readback" && args[0] === file && replacements === 1) {
            failures++;
            throw Error("fixture_definition_readback_unavailable");
          }
          return open(...args);
        }),
        t.mock.method(fs, "rmSync", (...args: Parameters<typeof remove>) => {
          if (stage === "release" && args[0] === lock) {
            failures++;
            throw Error("fixture_definition_lock_release_unavailable");
          }
          remove(...args);
        }),
      ];
      try {
        const result = updateAuthorizedWorkDefinition(
          access,
          "objective",
          id,
          { purpose: "変更後の目的" },
          () => true,
        );
        assert.equal(replacements, 1);
        assert.notEqual(failures, 0);
        assert.equal(result.status, "unconfirmed");
        assert.ok(
          "recoveryId" in result && typeof result.recoveryId === "string",
        );
        const observed = readWorkWriteRecovery(
          { ...access, purpose: "recovery" },
          result.recoveryId,
        );
        assert.deepEqual(observed, {
          status: "recorded",
          lockCount: stage === "release" ? 1 : 0,
          gitIgnoreRecoveryRequired: false,
          definition: { kind: "definition", definitionKind: "objective", id },
        });
      } finally {
        for (const injected of refs) injected.mock.restore();
      }
      assert.equal(fs.existsSync(pending), false);
      assert.equal(fs.existsSync(lock), stage === "release");
      assert.deepEqual(fs.readFileSync(other), unchanged);
      assert.equal(
        JSON.parse(fs.readFileSync(file, "utf8")).definition.purpose,
        "変更後の目的",
      );
    });
  }
});

test("Taskの定義は新規試行を案内できる場合だけstartを返す", (t) => {
  const { root, target } = fixture(t);
  const access = {
    root: { directory: root },
    principalId: "work-reader",
    revalidate: () => true,
  };
  const actions = (taskId: string, writable = true) => {
    const result = readAuthorizedWorkDefinition(
      access,
      "task",
      taskId,
      () => true,
      () => writable,
    );
    assert.equal(result.status, "available");
    return "availableActions" in result.value
      ? result.value.availableActions
      : undefined;
  };
  assert.deepEqual(actions("single-task"), ["start"]);
  assert.deepEqual(actions("single-task", false), []);
  assert.deepEqual(actions("first-task"), ["start"]);
  const objectiveFile = target("works", "objectives", "objective-a.json");
  fs.writeFileSync(`${objectiveFile}.pending`, "{");
  assert.deepEqual(actions("first-task"), []);
  assert.deepEqual(actions("single-task"), ["start"]);
  fs.unlinkSync(`${objectiveFile}.pending`);
  assert.equal(admitAuthorizedWorkAttempt(access, objective).status, "queued");
  assert.deepEqual(actions("first-task"), []);
  assert.deepEqual(actions("later-task"), []);
  assert.deepEqual(actions("single-task"), ["start"]);
  const standalone = admitAuthorizedWorkAttempt(access, {
    kind: "task",
    taskId: "single-task",
    workspaceId: isolated,
  });
  assert.equal(standalone.status, "queued");
  assert.deepEqual(actions("single-task"), []);
});

test("定義の読取り中に認可が失効した場合は確定した本文も返さない", (t) => {
  const { root, target } = fixture(t);
  for (const [kind, directory, id] of [
    ["objective", "objectives", "objective-a"],
    ["task", "tasks", "first-task"],
  ] as const) {
    let authorized = true;
    let opens = 0;
    const access = {
      root: { directory: root },
      principalId: "work-reader",
      revalidate: () => authorized,
    };
    const file = target("works", directory, `${id}.json`);
    const original = fs.readFileSync(file);
    const observe = () =>
      readAuthorizedWorkDefinition(access, kind, id, () => true);
    assert.equal(observe().status, "available");
    const open = fs.openSync;
    const fault = t.mock.method(
      fs,
      "openSync",
      (...args: Parameters<typeof open>) => {
        const descriptor = open(...args);
        if (args[0] === file) {
          opens++;
          authorized = false;
        }
        return descriptor;
      },
    );
    try {
      assert.deepEqual(observe(), {
        status: "blocked",
        reason: "storage_unavailable",
      });
      assert.equal(opens, 1);
      assert.deepEqual(observe(), {
        status: "blocked",
        reason: "not_authorized",
      });
      assert.equal(opens, 1);
    } finally {
      fault.mock.restore();
    }
    assert.deepEqual(fs.readFileSync(file), original);
  }
});

test("所属と試行の照会は途中版を採用せず、確定前の対象は見せない", (t) => {
  const { root, target, write } = fixture(t);
  const access = {
    root: { directory: root },
    principalId: "work-reader",
    revalidate: () => true,
  };
  const task = admitAuthorizedWorkAttempt(access, {
    kind: "task",
    taskId: "single-task",
    workspaceId: "direct",
  });
  assert.equal(task.status, "queued");
  write(["works", "objectives", "objective-a.json"], {
    id: "objective-a",
    taskIds: ["first-task", "later-task", "draft-task"],
    state: "idle",
    definition: { ...objectiveDefinition, milestoneId: "Phase1" },
  });
  for (const [directory, id] of [
    ["objectives", "objective-a"],
    ["tasks", "first-task"],
    ["tasks", "single-task"],
    ["tasks", "draft-task"],
  ] as const) {
    fs.writeFileSync(target("works", directory, `${id}.json.pending`), "{");
  }
  assert.deepEqual(
    listAuthorizedWorkTasks(access, { limit: 10, milestoneId: "Phase1" }),
    {
      status: "available",
      value: {
        tasks: [
          { taskId: "first-task", objectiveId: "objective-a" },
          { taskId: "later-task", objectiveId: "objective-a" },
        ],
        continuation: null,
      },
    },
  );
  const view = readAuthorizedWorkDefinition(
    access,
    "objective",
    "objective-a",
    () => true,
  );
  assert.equal(view.status, "available");
  assert.deepEqual(view.value, {
    kind: "objective",
    id: "objective-a",
    definition: { ...objectiveDefinition, milestoneId: "Phase1" },
    taskIds: ["first-task", "later-task"],
    dependencies: [],
  });
  const taskView = readAuthorizedWorkDefinition(
    access,
    "task",
    "first-task",
    () => true,
    () => true,
  );
  assert.equal(taskView.status, "available");
  assert.ok("availableActions" in taskView.value);
  assert.deepEqual(taskView.value.availableActions, []);
  assert.deepEqual(
    readAuthorizedWorkDefinition(access, "task", "draft-task", () => true),
    { status: "missing" },
  );
  assert.deepEqual(
    readAuthorizedWorkAttempt(access, task.taskId, task.attemptId),
    {
      status: "available",
      value: {
        taskId: task.taskId,
        attemptId: task.attemptId,
        workspaceId: "direct",
        state: "accepted",
      },
    },
  );
  assert.deepEqual(
    readAuthorizedWorkAttempt(access, "draft-task", task.attemptId),
    {
      status: "missing",
    },
  );
  fs.writeFileSync(target("works", "tasks", `${task.taskId}.json`), "{");
  assert.deepEqual(
    readAuthorizedWorkAttempt(access, task.taskId, task.attemptId),
    {
      status: "blocked",
      reason: "storage_unavailable",
    },
  );
});

/** 確定版の異常を不存在や正常な試行に読み替えない。 @trace PRL-IT-012 */
test("Taskと試行の照会は壊れた確定版を拒否し、途中版を確定版にしない", async (t) => {
  const cases = [
    "malformed-json",
    "unknown-field",
    "definition-missing",
    "task-id-mismatch",
    "dispatch-without-generation",
    "objective-attempt-without-owner",
    "interruption-without-process",
    "two-active-attempts",
    "read-unavailable",
    "pending-over-valid-record",
    "pending-without-committed-record",
  ] as const;
  for (const kind of cases) {
    await t.test(kind, (sub) => {
      const { root, target } = fixture(sub);
      const access = {
        root: { directory: root },
        principalId: "work-reader",
        revalidate: () => true,
      };
      const admitted = admitAuthorizedWorkAttempt(access, {
        kind: "task",
        taskId: "single-task",
        workspaceId: "direct",
      });
      assert.equal(admitted.status, "queued");
      const observeTask = () =>
        readAuthorizedWorkDefinition(
          access,
          "task",
          admitted.taskId,
          () => true,
        );
      const observeAttempt = () =>
        readAuthorizedWorkAttempt(access, admitted.taskId, admitted.attemptId);
      const taskResult = observeTask();
      const attemptResult = observeAttempt();
      assert.equal(taskResult.status, "available");
      assert.equal(attemptResult.status, "available");
      const directory = target("works", "tasks");
      const file = path.join(directory, `${admitted.taskId}.json`);
      const pending = `${file}.pending`;
      const queue = target("workspaces", "direct", "queue.json");
      const queued = fs.readFileSync(queue);
      const record = JSON.parse(fs.readFileSync(file, "utf8"));
      const attempt = record.attempts[0];
      assert.equal(attempt.id, admitted.attemptId);
      const encoded = () => Buffer.from(`${JSON.stringify(record)}\n`);
      if (kind === "unknown-field") record.unexpected = true;
      if (kind === "definition-missing") delete record.definition;
      if (kind === "task-id-mismatch") record.id = "different-task";
      if (kind === "dispatch-without-generation") attempt.state = "dispatching";
      if (kind === "objective-attempt-without-owner")
        attempt.origin = "objective";
      if (kind === "interruption-without-process") {
        attempt.state = "terminal";
        attempt.outcome = "interrupted";
        attempt.launchGeneration = "test-launch";
      }
      if (kind === "two-active-attempts")
        record.attempts.push({ ...attempt, id: "other-attempt" });
      let expectedTask: unknown = {
        status: "blocked",
        reason: "storage_unavailable",
      };
      let expectedAttempt: unknown = expectedTask;
      let committed: Buffer | null;
      let staged: Buffer | null = null;
      if (kind.startsWith("pending-")) {
        committed = fs.readFileSync(file);
        record.definition.instruction = "未確定の指示";
        attempt.workspaceId = isolated;
        staged = encoded();
        fs.writeFileSync(pending, staged, { flag: "wx" });
        if (kind === "pending-over-valid-record") {
          expectedTask = taskResult;
          expectedAttempt = attemptResult;
        } else {
          fs.unlinkSync(file);
          committed = null;
          expectedAttempt = expectedTask = { status: "missing" };
        }
      } else if (kind === "read-unavailable") committed = fs.readFileSync(file);
      else {
        committed = kind === "malformed-json" ? Buffer.from("{\n") : encoded();
        fs.writeFileSync(file, committed);
      }
      const entries = fs.readdirSync(directory).sort();
      const open = fs.openSync;
      let refused = 0;
      const fault =
        kind === "read-unavailable" &&
        sub.mock.method(fs, "openSync", (...args: Parameters<typeof open>) => {
          if (args[0] === file) {
            refused++;
            throw Object.assign(Error("synthetic_task_read_denied"), {
              code: "EACCES",
            });
          }
          return open(...args);
        });
      try {
        assert.deepEqual(observeTask(), expectedTask);
        assert.deepEqual(observeAttempt(), expectedAttempt);
        if (fault) assert.equal(refused, 2);
      } finally {
        if (fault) fault.mock.restore();
      }
      for (const [location, bytes] of [
        [file, committed],
        [pending, staged],
      ] as const) {
        if (bytes) assert.deepEqual(fs.readFileSync(location), bytes);
        else assert.throws(() => fs.lstatSync(location), { code: "ENOENT" });
      }
      assert.deepEqual(fs.readdirSync(directory).sort(), entries);
      assert.deepEqual(fs.readFileSync(queue), queued);
      assert.deepEqual(fs.readdirSync(target("recovery")), []);
    });
  }
});

test("分割Workspace一覧は登録済みのIDと名前を順に返し、Queue更新と破棄を区別する", (t) => {
  const { root, target, write } = fixture(t);
  const access = {
    root: { directory: root },
    principalId: "workspace-reader",
    revalidate: () => true,
  };
  const incomplete = "12345678-0000-4000-8000-000000000002";
  fs.mkdirSync(target("workspaces", incomplete));
  write(["workspaces", incomplete, "queue.json"], []);
  write(["workspaces", isolated, "workspace.json"], {
    name: "調査用の作業領域",
  });
  write(["workspaces", isolated, "queue.json.pending"], [first]);
  const observed = observeAuthorizedWorkspaceRegistration(access, isolated);
  assert.equal(observed.status, "available");
  assert.equal(observed.name, "調査用の作業領域");
  assert.equal(observed.current(), true);
  assert.deepEqual(observeAuthorizedWorkspaceRegistration(access, incomplete), {
    status: "blocked",
    reason: "storage_unavailable",
  });
  assert.equal(
    admitAuthorizedWorkAttempt(access, {
      kind: "task",
      taskId: "single-task",
      workspaceId: incomplete,
    }).status,
    "blocked",
  );
  assert.deepEqual(
    JSON.parse(
      fs.readFileSync(target("workspaces", incomplete, "queue.json"), "utf8"),
    ),
    [],
  );
  assert.deepEqual(listAuthorizedWorkspaces(access, { limit: 1 }), {
    status: "available",
    value: {
      workspaces: [{ workspaceId: isolated, name: "調査用の作業領域" }],
      continuation: isolated,
    },
  });
  assert.deepEqual(
    listAuthorizedWorkspaces(access, { limit: 50, cursor: isolated }),
    {
      status: "available",
      value: {
        workspaces: [{ workspaceId: "direct", name: "Direct" }],
        continuation: null,
      },
    },
  );
  write(["workspaces", isolated, "workspace.json"], {
    name: "Isolation",
    deleting: true,
  });
  assert.equal(observed.current(), false);
  assert.deepEqual(observeAuthorizedWorkspaceRegistration(access, isolated), {
    status: "blocked",
    reason: "storage_unavailable",
  });
  assert.deepEqual(listAuthorizedWorkspaces(access, { limit: 50 }), {
    status: "available",
    value: {
      workspaces: [{ workspaceId: "direct", name: "Direct" }],
      continuation: null,
    },
  });
  assert.deepEqual(
    listAuthorizedWorkspaces(
      { ...access, revalidate: () => false },
      { limit: 50 },
    ),
    { status: "blocked", reason: "not_authorized" },
  );
  assert.deepEqual(listAuthorizedWorkspaces(access, { limit: 51 }), {
    status: "blocked",
    reason: "invalid_input",
  });
  const outside = target("outside-workspaces");
  fs.mkdirSync(outside);
  const alias = "12345678-0000-4000-8000-000000000003";
  fs.symlinkSync(outside, target("workspaces", alias), "junction");
  for (const registered of [false, true]) {
    if (registered) write(["outside-workspaces", "queue.json"], []);
    assert.deepEqual(listAuthorizedWorkspaces(access, { limit: 50 }), {
      status: "blocked",
      reason: "storage_unavailable",
    });
  }
});

test("Workspaceの改名は実行中に拒否し、名前だけを保存する", (t) => {
  const { root, target, write } = fixture(t);
  const access = {
    root: { directory: root },
    principalId: "operator",
    revalidate: () => true,
  };
  write(["workspaces", isolated, "workspace.json"], { name: "元の名前" });
  const queue = target("workspaces", isolated, "queue.json");
  const before = fs.readFileSync(queue);
  const rename = (id: string) =>
    renameAuthorizedWorkWorkspace(root, id, "新しい名前", access.revalidate);
  const locked = runAuthorizedWorkWorkspaceMutation(
    root,
    isolated,
    access.revalidate,
    () => rename(isolated),
  );
  assert.deepEqual(locked, {
    status: "completed",
    value: { status: "blocked", reason: "workspace_busy" },
  });
  const original = observeAuthorizedWorkspaceRegistration(access, isolated);
  assert.equal(original.status, "available");
  assert.equal(original.name, "元の名前");
  assert.deepEqual(rename(isolated), {
    status: "completed",
    value: {
      status: "renamed",
      workspace: { workspaceId: isolated, name: "新しい名前" },
    },
  });
  assert.equal(original.current(), false);
  assert.deepEqual(fs.readFileSync(queue), before);
  assert.deepEqual(rename("direct"), {
    status: "completed",
    value: {
      status: "renamed",
      workspace: { workspaceId: "direct", name: "新しい名前" },
    },
  });
  const direct = observeAuthorizedWorkspaceRegistration(access, "direct");
  assert.equal(direct.status, "available");
  assert.equal(direct.name, "新しい名前");
  const metadata = target("workspaces", isolated, "workspace.json");
  const metadataBefore = fs.readFileSync(metadata);
  const open = fs.openSync;
  const loseQueue = t.mock.method(
    fs,
    "openSync",
    (...args: Parameters<typeof open>) => {
      if (args[0] === `${metadata}.pending` && args[1] === "wx")
        fs.renameSync(queue, `${queue}.saved`);
      return open(...args);
    },
  );
  try {
    assert.deepEqual(
      renameAuthorizedWorkWorkspace(
        root,
        isolated,
        "確定してはいけない名前",
        access.revalidate,
      ),
      { status: "unconfirmed", started: true },
    );
    assert.deepEqual(fs.readFileSync(metadata), metadataBefore);
  } finally {
    loseQueue.mock.restore();
  }
});

test("Objectiveの受付はGraph順で実行可能な先頭を選び、待機中は新しいIDを作らない", (t) => {
  for (const dependencies of [
    [],
    [{ taskId: "later-task", requires: "first-task" }],
  ]) {
    const { root, read, write } = fixture(t);
    const authority = {
      root: { directory: root },
      principalId: "principal-a",
      revalidate: () => true,
    };
    const request = {
      kind: "objective",
      objectiveId: "objective-a",
      workspaceId: "direct",
    } as const;
    const graph = {
      id: request.objectiveId,
      state: "idle",
      taskIds: ["later-task", "first-task"],
      dependencies,
    };
    write(["works", "objectives", "objective-a.json"], graph);
    const accepted = admitAuthorizedWorkAttempt(authority, request);
    assert.equal(accepted.status, "queued");
    const item = { taskId: accepted.taskId, attemptId: accepted.attemptId };
    assert.equal(
      item.taskId,
      dependencies.length ? "first-task" : "later-task",
    );
    assert.deepEqual(read("works", "objectives", "objective-a.json"), {
      definition: objectiveDefinition,
      ...graph,
      state: "waiting",
      workspaceId: "direct",
      first: item,
    });
    const taskBefore = read("works", "tasks", `${item.taskId}.json`);
    assert.deepEqual(admitAuthorizedWorkAttempt(authority, request), accepted);
    assert.deepEqual(
      admitAuthorizedWorkAttempt(authority, {
        ...request,
        workspaceId: isolated,
      }),
      { status: "blocked", reason: "objective_in_use" },
    );
    assert.deepEqual(read("works", "tasks", `${item.taskId}.json`), taskBefore);
    assert.deepEqual(read("workspaces", "direct", "queue.json"), [item]);
    assert.deepEqual(read("workspaces", isolated, "queue.json"), []);
  }
});

test("先頭未決で受付ロックの解放が不明なら、仮のTaskやAttemptを返さない", (t) => {
  const { root, read, target } = fixture(t);
  const authority = {
    root: { directory: root },
    principalId: "principal-a",
    revalidate: () => true,
  };
  const held = hold(target, "objective", "objective-a");
  const leaseName = scopeName("workspace-admission", "direct");
  const remove = fs.rmSync;
  const fault = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      if (args[0] === target("lock", leaseName))
        throw Error("fixture_admission_release_failed");
      return remove(...args);
    },
  );
  let result: ReturnType<typeof admitAuthorizedWorkAttempt>;
  try {
    result = admitAuthorizedWorkAttempt(authority, {
      kind: "objective",
      objectiveId: "objective-a",
      workspaceId: "direct",
    });
  } finally {
    fault.mock.restore();
    assert.equal(held.release(), true);
  }
  assert.equal(result.status, "unconfirmed");
  assert.equal(Object.hasOwn(result, "taskId"), false);
  assert.equal(Object.hasOwn(result, "attemptId"), false);
  assert.ok("recoveryId" in result && result.recoveryId);
  assert.deepEqual(
    readWorkWriteRecovery(
      { ...authority, purpose: "recovery" },
      result.recoveryId,
    ),
    {
      status: "recorded",
      lockCount: 1,
      gitIgnoreRecoveryRequired: false,
      objectiveAdmission: {
        kind: "objective-admission",
        objectiveId: "objective-a",
        workspaceId: "direct",
      },
    },
  );
  const lock = read("lock", leaseName) as { generation: string };
  const retained = read("recovery", `${result.recoveryId}.json`) as {
    locks: { name: string; generation: string }[];
  };
  assert.deepEqual(
    retained.locks.map(({ name, generation }) => ({ name, generation })),
    [{ name: leaseName, generation: lock.generation }],
  );
  assert.deepEqual(read("workspaces", "direct", "queue.json"), []);
});

test("外部依存が未完了なら、解放不明に選んだだけの候補を含めない", (t) => {
  const { root, read, write, target } = fixture(t);
  const request = {
    kind: "objective",
    objectiveId: "objective-a",
    workspaceId: "direct",
  } as const;
  write(["works", "objectives", "objective-a.json"], {
    id: request.objectiveId,
    state: "idle",
    taskIds: ["first-task"],
    dependencies: [{ taskId: "first-task", requires: "single-task" }],
  });
  const authority = {
    root: { directory: root },
    principalId: "principal-a",
    revalidate: () => true,
  };
  const lockName = scopeName("objective", request.objectiveId);
  const remove = fs.rmSync;
  const fault = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      if (args[0] === target("lock", lockName))
        throw Error("fixture_objective_release_failed");
      return remove(...args);
    },
  );
  let result: ReturnType<typeof admitAuthorizedWorkAttempt>;
  try {
    result = admitAuthorizedWorkAttempt(authority, request);
  } finally {
    fault.mock.restore();
  }
  assert.equal(result.status, "unconfirmed");
  assert.equal(Object.hasOwn(result, "attemptId"), false);
  assert.ok("recoveryId" in result && result.recoveryId);
  assert.deepEqual(
    readWorkWriteRecovery(
      { ...authority, purpose: "recovery" },
      result.recoveryId,
    ),
    {
      status: "recorded",
      lockCount: 1,
      gitIgnoreRecoveryRequired: false,
      objectiveAdmission: {
        kind: "objective-admission",
        objectiveId: request.objectiveId,
        workspaceId: "direct",
      },
    },
  );
  assert.deepEqual(read("works", "tasks", "first-task.json"), {
    definition: taskDefinition,
    id: "first-task",
    objectiveId: request.objectiveId,
    attempts: [],
  });
  assert.deepEqual(read("workspaces", "direct", "queue.json"), []);
});

test("認可付き受付はTask正本を照会し、引渡し後に停止したAttemptを開始で再搬送しない", async (t) => {
  const { root, read } = fixture(t);
  const access = {
    root: { directory: root },
    principalId: "principal-a",
    revalidate: () => true,
  };
  const workspaceId = "direct";
  const request = { kind: "task", taskId: "single-task", workspaceId } as const;
  const accepted = admitAuthorizedWorkAttempt(access, request);
  assert.equal(accepted.status, "queued");
  const { taskId, attemptId } = accepted;
  assert.match(attemptId, /^[a-f0-9-]{36}$/);
  const item = { taskId, attemptId };
  const identity = { ...item, workspaceId };
  assert.deepEqual(read("workspaces", workspaceId, "queue.json"), [item]);
  assert.deepEqual(readAuthorizedWorkAttempt(access, taskId, attemptId), {
    status: "available",
    value: { ...identity, state: "accepted" },
  });
  const prepared = await prepareWorkHandoff(root, workspaceId);
  assert.equal(prepared.status, "prepared");
  assert.equal(
    prepared.settle({ cleanup: "confirmed", outcome: "paused" }).status,
    "settled",
  );
  assert.deepEqual(readAuthorizedWorkAttempt(access, taskId, attemptId), {
    status: "available",
    value: { ...identity, state: "paused" },
  });
  assert.deepEqual(admitAuthorizedWorkAttempt(access, request), {
    status: "blocked",
    reason: "task_in_use",
  });
  assert.deepEqual(read("workspaces", workspaceId, "queue.json"), []);
  assert.deepEqual(readAuthorizedWorkAttempt(access, "first-task", attemptId), {
    status: "missing",
  });
});

test("Task保存直後の認可失効ではQueueを更新せず保存済みAttemptを回復記録へ結ぶ", (t) => {
  const { root, read, target } = fixture(t);
  const taskId = "single-task";
  const taskFile = target("works", "tasks", `${taskId}.json`);
  let current = true;
  const access = {
    root: { directory: root },
    principalId: "principal-a",
    revalidate: () => current,
  };
  const rename = fs.renameSync;
  const revoke = t.mock.method(
    fs,
    "renameSync",
    (...args: Parameters<typeof rename>) => {
      rename(...args);
      if (args[0] === `${taskFile}.pending` && args[1] === taskFile)
        current = false;
    },
  );
  try {
    assert.deepEqual(
      admitAuthorizedWorkAttempt(access, {
        kind: "task",
        taskId,
        workspaceId: "direct",
      }),
      {
        status: "unconfirmed",
      },
    );
  } finally {
    revoke.mock.restore();
  }
  const { attempts } = JSON.parse(fs.readFileSync(taskFile, "utf8"));
  assert.equal(attempts.length, 1);
  assert.deepEqual(read("workspaces", "direct", "queue.json"), []);
  const [file, ...others] = fs.readdirSync(target("recovery"));
  assert.ok(file);
  assert.match(file, /^work-write\./u);
  assert.equal(others.length, 0);
  assert.deepEqual(
    readWorkWriteRecovery(
      {
        purpose: "recovery",
        root: { directory: root },
        revalidate: () => true,
      },
      file.slice(0, -".json".length),
    ),
    {
      status: "recorded",
      lockCount: 0,
      gitIgnoreRecoveryRequired: false,
      attempt: {
        kind: "attempt",
        taskId,
        attemptId: attempts[0].id,
        workspaceId: "direct",
      },
    },
  );
});

test("定義の実Writerから受付と同じAttemptの再開まで、元の入力をQueueへ複製しない", async (t) => {
  const { root, read } = fixture(t);
  const task = {
    kind: "task",
    id: "fresh-task",
    objectiveId: "fresh-objective",
    definition: taskDefinition,
  };
  const graph = {
    kind: "objective",
    id: "fresh-objective",
    definition: objectiveDefinition,
  };
  assert.deepEqual(createWorkDefinition(root, task), {
    status: "blocked",
    reason: "membership_unconfirmed",
  });
  assert.deepEqual(createWorkDefinition(root, graph), {
    status: "created",
    id: graph.id,
  });
  assert.deepEqual(createWorkDefinition(root, task), {
    status: "created",
    id: task.id,
  });
  assert.deepEqual(
    createWorkDefinition(root, { ...graph, taskIds: [task.id] }),
    {
      status: "blocked",
      reason: "invalid_input",
    },
  );
  const request = { ...objective, objectiveId: graph.id, firstTaskId: task.id };
  const item = { taskId: task.id, attemptId: request.attemptId };
  assert.deepEqual(admitWork(root, request), { status: "queued", ...item });
  assert.deepEqual(read("workspaces", "direct", "queue.json"), [item]);
  const prepared = await prepareWorkHandoff(root, "direct");
  assert.equal(prepared.status, "prepared");
  assert.deepEqual(prepared.definition, taskDefinition);
  assert.ok(Object.isFrozen(prepared.definition));
  assert.ok(Object.isFrozen(prepared.definition.allowedPaths));
  assert.deepEqual(
    createWorkDefinition(root, {
      ...task,
      definition: { ...taskDefinition, instruction: "別の指示" },
    }),
    {
      status: "blocked",
      reason: "already_exists",
    },
  );
  assert.equal(
    prepared.settle({ cleanup: "confirmed", outcome: "paused" }).status,
    "settled",
  );
  assert.deepEqual(resumePausedWork(root, { ...item, workspaceId: "direct" }), {
    status: "queued",
    ...item,
  });
  const resumed = await prepareWorkHandoff(root, "direct");
  assert.equal(resumed.status, "prepared");
  assert.deepEqual(resumed.item, item);
  assert.deepEqual(resumed.definition, taskDefinition);
  assert.notEqual(
    resumed.launch.reference.generation,
    prepared.launch.reference.generation,
  );
  assert.equal(
    resumed.settle({ cleanup: "confirmed", outcome: "completed" }).status,
    "settled",
  );
});

test("Queueが競合し回復記録の確定中に認可を失った場合もAttempt参照を返さない", (t) => {
  const { root, read, target } = fixture(t);
  const lock = hold(target, "queue", "direct");
  let current = true;
  let issued = false;
  const rename = fs.renameSync;
  const revoke = t.mock.method(
    fs,
    "renameSync",
    (...args: Parameters<typeof rename>) => {
      rename(...args);
      if (
        typeof args[1] === "string" &&
        path.dirname(args[1]) === target("recovery")
      ) {
        issued = true;
        current = false;
      }
    },
  );
  try {
    const access = {
      root: { directory: root },
      principalId: "principal-a",
      revalidate: () => current,
    };
    assert.deepEqual(
      admitAuthorizedWorkAttempt(access, {
        kind: "task",
        taskId: "single-task",
        workspaceId: "direct",
      }),
      { status: "unconfirmed" },
    );
  } finally {
    revoke.mock.restore();
    assert.equal(lock.release(), true);
  }
  assert.equal(issued, true);
  assert.deepEqual(read("workspaces", "direct", "queue.json"), []);
  assert.equal(fs.readdirSync(target("recovery")).length, 1);
});

test("索引を先に保存し、Task本文書込み前の中断では索引だけの行を飛ばす", (t) => {
  const { root, read, target } = fixture(t);
  const owner = {
    kind: "objective",
    id: "empty-objective",
    definition: objectiveDefinition,
  };
  const task = {
    kind: "task",
    id: "attached-task",
    objectiveId: owner.id,
    definition: taskDefinition,
    requires: ["single-task"],
  };
  const ownerFile = `${owner.id}.json`;
  const members = () =>
    (read("works", "objectives", ownerFile) as { taskIds: string[] }).taskIds;
  assert.deepEqual(createWorkDefinition(root, owner), {
    status: "created",
    id: owner.id,
  });
  assert.deepEqual(members(), []);
  assert.equal(
    createWorkDefinition(root, task, () => !members().includes(task.id)).status,
    "unconfirmed",
  );
  assert.deepEqual(members(), [task.id]);
  assert.equal(
    fs.existsSync(target("works", "tasks", `${task.id}.json`)),
    false,
  );
  const access = {
    root: { directory: root },
    principalId: "editor",
    revalidate: () => true,
  };
  const progress = readAuthorizedWorkObjectiveProgress(access, owner.id);
  assert.equal(progress.status, "available");
  assert.deepEqual(progress.value.tasks, []);
  const { firstTaskId: _firstTaskId, ...start } = objective;
  assert.deepEqual(admitWork(root, { ...start, objectiveId: owner.id }), {
    status: "blocked",
    reason: "dependencies_pending",
  });
  const unrelated = {
    ...task,
    id: "unrelated-task",
    objectiveId: null,
    requires: [],
  };
  assert.deepEqual(createWorkDefinition(root, unrelated), {
    status: "created",
    id: unrelated.id,
  });
  assert.equal(
    createWorkDefinition(root, { ...unrelated, id: task.id }).status,
    "blocked",
  );
  assert.deepEqual(createWorkDefinition(root, { ...task, requires: [] }), {
    status: "blocked",
    reason: "membership_unconfirmed",
  });
  assert.deepEqual(members(), [task.id]);
  assert.deepEqual(createWorkDefinition(root, task), {
    status: "created",
    id: task.id,
  });
  assert.deepEqual(members(), [task.id]);
  assert.deepEqual(createWorkDefinition(root, task), {
    status: "blocked",
    reason: "already_exists",
  });
  const second = { ...task, id: "another-attached-task" };
  const pending = target("works", "objectives", `${ownerFile}.pending`);
  const rename = fs.renameSync;
  const failIndex = t.mock.method(
    fs,
    "renameSync",
    (...args: Parameters<typeof rename>) => {
      if (args[0] === pending) throw Error("fixture_index_rename_failed");
      return rename(...args);
    },
  );
  try {
    assert.equal(createWorkDefinition(root, second).status, "unconfirmed");
  } finally {
    failIndex.mock.restore();
  }
  assert.deepEqual(members(), [task.id]);
  assert.equal(fs.existsSync(pending), true);
  assert.deepEqual(
    createWorkDefinition(root, { ...unrelated, id: second.id }),
    {
      status: "blocked",
      reason: "definition_in_use",
    },
  );
  const open = fs.openSync;
  const unreadableIndex = t.mock.method(
    fs,
    "openSync",
    (...args: Parameters<typeof open>) => {
      if (args[0] === pending)
        throw Object.assign(Error("fixture_read_failed"), { code: "EIO" });
      return open(...args);
    },
  );
  try {
    assert.deepEqual(
      createWorkDefinition(root, { ...unrelated, id: second.id }),
      { status: "blocked", reason: "storage_unavailable" },
    );
    assert.equal(
      fs.existsSync(target("works", "tasks", `${second.id}.json`)),
      false,
    );
  } finally {
    unreadableIndex.mock.restore();
  }
  assert.deepEqual(createWorkDefinition(root, second), {
    status: "created",
    id: second.id,
  });
  assert.deepEqual(members(), [task.id, second.id]);
});

test("別プロセスから所属・大小文字の異なる同じTaskを登録しても実体は一件", async (t) => {
  const { root, target } = fixture(t);
  const url = new URL("../../src/work/definition.ts", import.meta.url).href;
  const inputs = [
    {
      kind: "task",
      id: "new-task",
      objectiveId: "first-objective",
      definition: taskDefinition,
    },
    {
      kind: "task",
      id: "NEW-TASK",
      objectiveId: "second-objective",
      definition: taskDefinition,
    },
  ];
  for (const input of inputs)
    assert.equal(
      createWorkDefinition(root, {
        kind: "objective",
        id: input.objectiveId,
        definition: objectiveDefinition,
      }).status,
      "created",
    );
  const results = await Promise.all(
    inputs.map((input) =>
      requestInChild(`
    import { createWorkDefinition } from ${JSON.stringify(url)};
    process.send(createWorkDefinition(${JSON.stringify(root)}, ${JSON.stringify(input)}));
  `),
    ),
  );
  assert.equal(
    results.filter(
      (result) => (result as { status: string }).status === "created",
    ).length,
    1,
  );
  assert.equal(
    fs
      .readdirSync(target("works", "tasks"))
      .filter((name) => name.toLowerCase().startsWith("new-task.")).length,
    1,
  );
});

test("定義の途中保存を同じIDの新規登録で上書きしない", (t) => {
  const { root, target } = fixture(t);
  const pending = target("works", "tasks", "draft-task.json.pending");
  const content = Buffer.from("publication not yet confirmed");
  fs.writeFileSync(pending, content);
  const result = createWorkDefinition(root, {
    kind: "task",
    id: "draft-task",
    objectiveId: null,
    definition: taskDefinition,
  });
  assert.deepEqual(result, {
    status: "unconfirmed",
    id: "draft-task",
    definitionKind: "task",
    definitionObjectiveId: null,
    references: [],
  });
  assert.deepEqual(fs.readFileSync(pending), content);
  assert.equal(
    fs.existsSync(target("works", "tasks", "draft-task.json")),
    false,
  );
});

test("定義の書込みが不明なら、残存ロックがなくても元の種類とIDを回復記録に残す", (t) => {
  const { root, target } = fixture(t);
  const rootAccess = { directory: root };
  const access = {
    root: rootAccess,
    principalId: "principal-a",
    revalidate: () => true,
  };
  const recovery = {
    root: rootAccess,
    purpose: "recovery",
    revalidate: () => true,
  };
  const id = "pending-definition";
  const task = target("works", "tasks", `${id}.json.pending`);
  const objective = target("works", "objectives", `${id}.json.pending`);
  fs.writeFileSync(task, "unfinished task");
  fs.writeFileSync(objective, "unfinished objective");
  const register = (input: unknown) => {
    const result = createAuthorizedWorkDefinition(access, input, () => true);
    assert.equal(result.status, "unconfirmed");
    assert.equal(Object.hasOwn(result, "definitionObjectiveId"), false);
    assert.ok("recoveryId" in result && typeof result.recoveryId === "string");
    return result.recoveryId;
  };
  const taskInput = {
    kind: "task",
    id,
    objectiveId: "objective-a",
    definition: taskDefinition,
  };
  const taskRecovery = register(taskInput);
  const objectiveRecovery = register({
    kind: "objective",
    id,
    definition: objectiveDefinition,
  });
  assert.notEqual(taskRecovery, objectiveRecovery);
  assert.equal(register(taskInput), taskRecovery);
  for (const [recoveryId, definitionKind] of [
    [taskRecovery, "task"],
    [objectiveRecovery, "objective"],
  ] as const) {
    assert.deepEqual(readWorkWriteRecovery(recovery, recoveryId), {
      status: "recorded",
      lockCount: 0,
      gitIgnoreRecoveryRequired: false,
      definition: { kind: "definition", definitionKind, id },
    });
  }
  assert.equal(fs.readFileSync(task, "utf8"), "unfinished task");
  assert.equal(fs.readFileSync(objective, "utf8"), "unfinished objective");
  assert.deepEqual(fs.readdirSync(target("lock")), []);
});

test("出版直前の書込み認可失効は正本を作らず、途中記録を保全して返却を伏せる", (t) => {
  const { root, target } = fixture(t);
  const id = "revoked-task";
  const finalPath = target("works", "tasks", `${id}.json`);
  let current = true;
  const sync = fs.fsyncSync;
  const observed = t.mock.method(fs, "fsyncSync", (fd: number) => {
    sync(fd);
    if (fs.existsSync(`${finalPath}.pending`)) current = false;
  });
  try {
    assert.deepEqual(
      createAuthorizedWorkDefinition(
        {
          root: { directory: root },
          principalId: "principal-a",
          revalidate: () => current,
        },
        { kind: "task", id, objectiveId: null, definition: taskDefinition },
        () => true,
      ),
      { status: "unconfirmed" },
    );
  } finally {
    observed.mock.restore();
  }
  assert.equal(current, false);
  assert.equal(fs.existsSync(finalPath), false);
  assert.equal(
    JSON.parse(fs.readFileSync(`${finalPath}.pending`, "utf8")).id,
    id,
  );
  const [savedRecovery] = fs.readdirSync(target("recovery"));
  assert.match(savedRecovery ?? "", /^work-write\.[a-f0-9]{64}\.json$/u);
  assert.ok(savedRecovery);
  const readRecovery = (revalidate: () => boolean) =>
    readWorkWriteRecovery(
      { root: { directory: root }, purpose: "recovery", revalidate },
      path.basename(savedRecovery, ".json"),
    );
  assert.deepEqual(
    readRecovery(() => false),
    { status: "unconfirmed" },
  );
  assert.deepEqual(
    readRecovery(() => true),
    {
      status: "recorded",
      lockCount: 0,
      gitIgnoreRecoveryRequired: false,
      definition: { kind: "definition", definitionKind: "task", id },
    },
  );
});

test("定義の機密検査中に認可が失効した場合は保存ロック取得前に止まる", (t) => {
  const { root, target } = fixture(t);
  let current = true;
  const open = fs.openSync;
  let creates = 0;
  const observed = t.mock.method(
    fs,
    "openSync",
    (...args: Parameters<typeof open>) => {
      if (
        String(args[0]).startsWith(target("lock")) &&
        String(args[1]).startsWith("wx")
      )
        creates++;
      return open(...args);
    },
  );
  try {
    assert.deepEqual(
      createAuthorizedWorkDefinition(
        {
          root: { directory: root },
          principalId: "principal-a",
          revalidate: () => current,
        },
        {
          kind: "task",
          id: "revoked-before-lock",
          objectiveId: null,
          definition: taskDefinition,
        },
        () => {
          current = false;
          return true;
        },
      ),
      { status: "blocked", reason: "not_authorized" },
    );
  } finally {
    observed.mock.restore();
  }
  assert.equal(creates, 0);
});

test("認可失効と解放失敗が重なっても、書込み応答では伏せて耐久記録に元ロックを残す", (t) => {
  const { root, target } = fixture(t);
  const id = "revoked-lock";
  const file = target("lock", scopeName("task", id));
  let current = true;
  const access = {
    root: { directory: root },
    principalId: "principal-a",
    revalidate: () => current,
  };
  const remove = fs.rmSync;
  const denied = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      if (args[0] === file) {
        current = false;
        throw Error("fixture_lock_release_failed");
      }
      return remove(...args);
    },
  );
  let result: ReturnType<typeof createAuthorizedWorkDefinition>;
  try {
    result = createAuthorizedWorkDefinition(
      access,
      { kind: "task", id, objectiveId: null, definition: taskDefinition },
      () => true,
    );
  } finally {
    denied.mock.restore();
  }
  assert.deepEqual(result, { status: "unconfirmed" });
  const [savedName] = fs.readdirSync(target("recovery"));
  assert.ok(savedName);
  const saved = JSON.parse(
    fs.readFileSync(target("recovery", savedName), "utf8"),
  );
  assert.equal(saved.locks.length, 1);
  assert.equal(saved.locks[0].name, path.basename(file));
  assert.equal(
    saved.locks[0].generation,
    JSON.parse(fs.readFileSync(file, "utf8")).generation,
  );
  const recoveryAccess = {
    purpose: "recovery",
    root: access.root,
    revalidate: () => true,
  };
  assert.deepEqual(
    readWorkWriteRecovery(
      { ...recoveryAccess, revalidate: () => false },
      saved.id,
    ),
    { status: "unconfirmed" },
  );
  assert.deepEqual(readWorkWriteRecovery(recoveryAccess, saved.id), {
    status: "recorded",
    lockCount: 1,
    gitIgnoreRecoveryRequired: false,
    definition: { kind: "definition", definitionKind: "task", id },
  });
  const source = { ...saved.source, id: "different-task" };
  const hash = createHash("sha256")
    .update(
      JSON.stringify([saved.repositoryBinding, saved.locks, null, source]),
    )
    .digest("hex");
  const wrong = `work-write.${hash}`;
  fs.writeFileSync(
    target("recovery", `${wrong}.json`),
    JSON.stringify({ ...saved, id: wrong, source }),
  );
  assert.deepEqual(readWorkWriteRecovery(recoveryAccess, wrong), {
    status: "unconfirmed",
  });
});

test("初回のGit除外の確定拒否と処置不明を分け、どちらもWork領域を作らない", (t) => {
  const reference = `repository-local-ignore.${"a".repeat(64)}`;
  for (const unknown of [false, true]) {
    const { path: root, cleanup } = createRepositoryTestDirectory(
      "work-init-authorization-",
    );
    t.after(cleanup);
    assert.equal(fs.existsSync(path.join(root, ".crdd")), false);
    const details = {
      reason: "repository_runtime_data_ignore_registration_blocked",
      effectIssued: unknown,
      effectStateUnknown: unknown,
      cleanupConfirmed: !unknown,
      retryAllowed: !unknown,
      recoveryReference: unknown ? reference : null,
    } as const;
    const setup = () =>
      createAuthorizedWorkDefinition(
        {
          root: { directory: root },
          principalId: "principal-a",
          revalidate: () => true,
        },
        {
          kind: "objective",
          id: "ignore-preparation-failed",
          definition: objectiveDefinition,
        },
        () => true,
        () => {
          throw new ExecutionStorageBlockedError({
            ...details,
            status: "blocked",
            effectConfirmation: unknown ? "unknown" : "not_issued",
            repositoryPathReported: false,
          });
        },
      );
    const result = setup();
    assert.equal(result.status, unknown ? "unconfirmed" : "blocked");
    assert.deepEqual("preparation" in result && result.preparation, details);
    if (unknown) {
      assert.ok(
        "recoveryId" in result && typeof result.recoveryId === "string",
      );
      const recovery = result.recoveryId;
      assert.deepEqual(setup(), result);
      const directory = path.join(root, ".crdd", "recovery");
      assert.deepEqual(fs.readdirSync(directory), [`${recovery}.json`]);
      const access = {
        purpose: "recovery",
        root: { directory: root },
        revalidate: () => true,
      };
      assert.deepEqual(readWorkWriteRecovery(access, recovery), {
        status: "recorded",
        lockCount: 0,
        gitIgnoreRecoveryRequired: true,
      });
      fs.writeFileSync(path.join(directory, `${recovery}.json.pending`), "");
      assert.deepEqual(readWorkWriteRecovery(access, recovery), {
        status: "unconfirmed",
      });
    }
    assert.equal(fs.existsSync(path.join(root, ".crdd", "works")), false);
  }
});

test("元の参照の形を持たない回復ファイルはハッシュが一致しても記録済みにしない", (t) => {
  const { root, target } = fixture(t);
  const directory = target("recovery");
  const binding = readExecutionStorageBinding(root);
  assert.ok(binding);
  const access = {
    purpose: "recovery",
    root: { directory: root },
    revalidate: () => true,
  };
  for (const locks of [[], [{}]]) {
    const hash: string = createHash("sha256")
      .update(JSON.stringify([binding, locks, null]))
      .digest("hex");
    const id: string = `work-write.${hash}`;
    fs.writeFileSync(
      path.join(directory, `${id}.json`),
      `${JSON.stringify({ id, repositoryBinding: binding, source: { kind: "initialize" }, locks }, null, 2)}\n`,
    );
    assert.deepEqual(readWorkWriteRecovery(access, id), {
      status: "unconfirmed",
    });
  }
});

test("Task追加の外部依存は保存されたTaskの正規IDでのみ登録する", (t) => {
  const { root, read } = fixture(t);
  const owner = {
    kind: "objective",
    id: "graph-objective",
    definition: objectiveDefinition,
  };
  assert.deepEqual(createWorkDefinition(root, owner), {
    status: "created",
    id: owner.id,
  });
  const request = {
    kind: "task",
    id: "graph-task",
    objectiveId: owner.id,
    definition: taskDefinition,
  };
  for (const requires of ["missing-task", "SINGLE-TASK"])
    assert.equal(
      createWorkDefinition(root, {
        ...request,
        requires: [requires],
      }).status,
      "blocked",
    );
  const dependencies = [{ taskId: "graph-task", requires: "single-task" }];
  assert.deepEqual(
    createWorkDefinition(root, {
      ...request,
      requires: ["single-task"],
    }),
    { status: "created", id: request.id },
  );
  assert.deepEqual(read("works", "objectives", "graph-objective.json"), {
    id: owner.id,
    definition: objectiveDefinition,
    taskIds: ["graph-task"],
    dependencies,
    state: "idle",
  });
});

test("不正な定義・読書き範囲・自己依存は保存を始めない", (t) => {
  const { root, target } = fixture(t);
  let reads = 0;
  let proxyReads = 0;
  for (const definition of [
    null,
    { ...taskDefinition, readPaths: ["../outside"] },
    { ...taskDefinition, readPaths: ["/outside"] },
    { ...taskDefinition, allowedPaths: ["../outside"] },
    { ...taskDefinition, allowedPaths: ["src/../outside"] },
    { ...taskDefinition, allowedPaths: [] },
    { ...taskDefinition, allowedPaths: ["src//file.ts"] },
    { ...taskDefinition, unexpected: true },
    { ...taskDefinition, readPaths: ["relative\\ambiguous"] },
    { ...taskDefinition, allowedPaths: ["C:drive-relative"] },
    { ...taskDefinition, instruction: "invalid\u0000instruction" },
    { ...taskDefinition, acceptanceCriteria: ["invalid\u0000criterion"] },
    { ...taskDefinition, acceptanceCriteria: [] },
    {
      ...taskDefinition,
      get instruction(): string {
        reads++;
        return "not allowed";
      },
    },
    {
      ...taskDefinition,
      get allowedPaths(): string[] {
        reads++;
        return ["src/code.ts"];
      },
    },
    new Proxy(taskDefinition, {
      ownKeys: (value) => {
        proxyReads++;
        return Reflect.ownKeys(value);
      },
    }),
  ]) {
    assert.deepEqual(
      createWorkDefinition(root, {
        kind: "task",
        id: "unsafe-task",
        objectiveId: null,
        definition,
      }),
      {
        status: "blocked",
        reason: "invalid_input",
      },
    );
  }
  assert.equal(reads, 0);
  assert.equal(proxyReads, 0);
  assert.deepEqual(
    createWorkDefinition(root, {
      kind: "objective",
      id: "unsafe-objective",
      definition: { ...objectiveDefinition, purpose: "invalid\u0000purpose" },
    }),
    { status: "blocked", reason: "invalid_input" },
  );
  assert.deepEqual(fs.readdirSync(target("works", "objectives")), [
    "objective-a.json",
  ]);
  assert.deepEqual(
    createWorkDefinition(root, {
      kind: "task",
      id: "cyclic",
      objectiveId: "objective-a",
      requires: ["CYCLIC"],
      definition: taskDefinition,
    }),
    { status: "blocked", reason: "invalid_input" },
  );
  assert.equal(
    fs.existsSync(target("works", "tasks", "unsafe-task.json")),
    false,
  );
  assert.equal(fs.existsSync(target("works", "tasks", "cyclic.json")), false);
});

test("定義の受入条件はパスに変換せず、長い本文と読書き範囲を保持する", (t) => {
  const { root, read } = fixture(t);
  const acceptanceCriteria = Array.from(
    { length: 130 },
    (_, index) =>
      `条件 ${index}：C:\\work\\file と \\n をそのまま保持する。${"長".repeat(520)}`,
  );
  const longPath = `${"directory/".repeat(60)}file.txt`;
  const allowedPaths = Array.from({ length: 130 }, (_, index) =>
    index === 0 ? longPath : `src/file-${index}.txt`,
  );
  const objective = { ...objectiveDefinition, acceptanceCriteria };
  const task = { ...taskDefinition, acceptanceCriteria, allowedPaths };
  const objectiveId = "objective-with-criteria";
  const taskId = "task-with-criteria";
  assert.deepEqual(
    createWorkDefinition(root, {
      kind: "objective",
      id: objectiveId,
      definition: objective,
    }),
    { status: "created", id: objectiveId },
  );
  assert.deepEqual(
    createWorkDefinition(root, {
      kind: "task",
      id: taskId,
      objectiveId,
      definition: task,
    }),
    { status: "created", id: taskId },
  );
  for (const [collection, id, definition] of [
    ["objectives", objectiveId, objective],
    ["tasks", taskId, task],
  ] as const) {
    const stored = read("works", collection, `${id}.json`);
    assert.ok(stored && typeof stored === "object" && "definition" in stored);
    assert.deepEqual(stored.definition, definition);
  }
});

test("循環する所属TaskはObjectiveを受付せず試行も待ち行列も変更しない", (t) => {
  const { root, target, write } = fixture(t);
  const objectivePath = ["works", "objectives", "objective-a.json"];
  write(objectivePath, {
    id: "objective-a",
    taskIds: ["first-task", "later-task"],
    dependencies: [
      { taskId: "first-task", requires: "later-task" },
      { taskId: "later-task", requires: "first-task" },
    ],
    state: "idle",
  });
  const paths = [
    target(...objectivePath),
    target("works", "tasks", "first-task.json"),
    target("works", "tasks", "later-task.json"),
    target("workspaces", "direct", "queue.json"),
  ];
  const before = paths.map((file) => fs.readFileSync(file));
  assert.deepEqual(admitWork(root, objective), {
    status: "blocked",
    reason: "graph_invalid",
  });
  assert.deepEqual(
    paths.map((file) => fs.readFileSync(file)),
    before,
  );
});

function hold(
  target: ReturnType<typeof fixture>["target"],
  kind: "objective" | "queue",
  value: string,
) {
  const key = createHash("sha256").update(value).digest("hex");
  const result = acquireLock({
    directory: target("lock"),
    name: `execution-model.${kind}.${key}.lock`,
    identity: "work-admission-test",
  });
  assert.equal(result.status, "acquired");
  return result.lock;
}

test("配下TaskとObjectiveは同じ排他を使い無関係なTaskは待たない", (t) => {
  const { root, target } = fixture(t);
  const lock = hold(target, "objective", "objective-a");
  try {
    for (const input of [objective, later]) {
      assert.deepEqual(admitWork(root, input), {
        status: "blocked",
        reason: "lock_contended",
      });
    }
    assert.equal(
      admitWork(root, { ...later, taskId: "single-task" }).status,
      "queued",
    );
  } finally {
    assert.equal(lock.release(), true);
  }
  assert.deepEqual(admitWork(root, objective), { status: "queued", ...first });
  assert.deepEqual(admitWork(root, later), {
    status: "blocked",
    reason: "objective_in_use",
  });
});

test("別Workspaceで配下Taskが先に受付済みならObjectiveは変更しない", (t) => {
  const { root, read } = fixture(t);
  assert.equal(admitWork(root, later).status, "queued");
  const before = read("works", "objectives", "objective-a.json");
  assert.deepEqual(admitWork(root, objective), {
    status: "blocked",
    reason: "task_in_use",
  });
  assert.deepEqual(read("works", "objectives", "objective-a.json"), before);
  assert.deepEqual(read("workspaces", "direct", "queue.json"), []);
});

test("書込み前の競合とQueue未反映を分け、同じAttemptを重複なく登録する", (t) => {
  const { root, read, target } = fixture(t);
  const before = () => [
    read("works", "objectives", "objective-a.json"),
    read("works", "tasks", "first-task.json"),
    read("workspaces", "direct", "queue.json"),
  ];
  const untouched = before();
  const work = hold(target, "objective", objective.objectiveId);
  try {
    assert.deepEqual(admitWork(root, objective), {
      status: "blocked",
      reason: "lock_contended",
    });
    assert.deepEqual(before(), untouched);
  } finally {
    assert.equal(work.release(), true);
  }
  const lock = hold(target, "queue", "direct");
  try {
    assert.deepEqual(admitWork(root, objective), {
      status: "unconfirmed",
      reason: "queue_unconfirmed",
      ...first,
    });
    assert.deepEqual(read("workspaces", "direct", "queue.json"), []);
    assert.deepEqual(read("works", "tasks", "first-task.json"), {
      definition: taskDefinition,
      id: "first-task",
      objectiveId: "objective-a",
      attempts: [
        {
          id: first.attemptId,
          workspaceId: "direct",
          state: "accepted",
          origin: "objective",
          coordination: first,
        },
      ],
    });
    assert.deepEqual(admitWork(root, later), {
      status: "blocked",
      reason: "objective_in_use",
    });
  } finally {
    assert.equal(lock.release(), true);
  }
  const request = {
    kind: "objective",
    objectiveId: objective.objectiveId,
    workspaceId: objective.workspaceId,
  } as const;
  const access = {
    root: { directory: root },
    principalId: "principal-a",
    revalidate: () => true,
  };
  assert.deepEqual(
    admitAuthorizedWorkAttempt(access, { ...request, workspaceId: isolated }),
    {
      status: "blocked",
      reason: "objective_in_use",
    },
  );
  for (let count = 0; count < 2; count++)
    assert.deepEqual(admitAuthorizedWorkAttempt(access, request), {
      status: "queued",
      ...first,
    });
  assert.deepEqual(read("workspaces", "direct", "queue.json"), [first]);
  assert.deepEqual(read("workspaces", isolated, "queue.json"), []);
  const lockName = scopeName("objective", objective.objectiveId);
  const remove = fs.rmSync;
  const release = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      if (args[0] === target("lock", lockName))
        throw Error("fixture_release_unconfirmed");
      return remove(...args);
    },
  );
  const interrupted = (() => {
    try {
      return admitAuthorizedWorkAttempt(access, request);
    } finally {
      release.mock.restore();
    }
  })();
  assert.equal(interrupted.status, "unconfirmed");
  assert.ok("recoveryId" in interrupted && interrupted.recoveryId);
  assert.deepEqual(
    readWorkWriteRecovery(
      { ...access, purpose: "recovery" },
      interrupted.recoveryId,
    ),
    {
      status: "recorded",
      lockCount: 1,
      gitIgnoreRecoveryRequired: false,
      attempt: { kind: "attempt", ...first, workspaceId: "direct" },
    },
  );
  const { generation } = read("lock", lockName) as { generation: string };
  const retained = read("recovery", `${interrupted.recoveryId}.json`) as {
    locks: { name: string; generation: string }[];
  };
  assert.deepEqual(
    retained.locks.map(({ name, generation }) => ({ name, generation })),
    [{ name: lockName, generation }],
  );
  assert.deepEqual(read("workspaces", "direct", "queue.json"), [first]);
});

test("初回再搬送は同じTaskとObjectiveを変更せず同じQueueへ一件だけ追加する", async (t) => {
  for (const origin of ["task", "objective"] as const) {
    const { root, read, target } = fixture(t);
    const access = {
      root: { directory: root },
      principalId: "principal-a",
      revalidate: () => true,
    };
    const taskId = origin === "objective" ? "first-task" : "single-task";
    const workspaceId = "direct";
    const request =
      origin === "objective"
        ? {
            kind: origin,
            objectiveId: "objective-a",
            workspaceId,
          }
        : { kind: origin, taskId, workspaceId };
    const lock = hold(target, "queue", workspaceId);
    const accepted = (() => {
      try {
        return admitAuthorizedWorkAttempt(access, request);
      } finally {
        assert.equal(lock.release(), true);
      }
    })();
    assert.equal(accepted.status, "unconfirmed");
    assert.ok("attemptId" in accepted && accepted.attemptId);
    const item = { taskId, attemptId: accepted.attemptId };
    const original = { ...item, workspaceId };
    const taskFile = target("works", "tasks", `${taskId}.json`);
    const objectiveFile = target("works", "objectives", "objective-a.json");
    const taskBytes = fs.readFileSync(taskFile);
    const objectiveBytes = fs.readFileSync(objectiveFile);
    assert.equal(
      redeliverAuthorizedWorkAttempt(access, {
        ...original,
        workspaceId: isolated,
      }).status,
      "blocked",
    );
    assert.equal(
      redeliverAuthorizedWorkAttempt(access, {
        ...original,
        attemptId: "missing",
      }).status,
      "blocked",
    );
    if (origin === "task") {
      assert.deepEqual(
        admitAuthorizedWorkAttempt(access, {
          ...request,
          workspaceId: isolated,
        }),
        { status: "blocked", reason: "task_in_use" },
      );
      const queueLock = hold(target, "queue", workspaceId);
      const uncertain = (() => {
        try {
          return admitAuthorizedWorkAttempt(access, request);
        } finally {
          assert.equal(queueLock.release(), true);
        }
      })();
      assert.equal(uncertain.status, "unconfirmed");
      assert.ok("attemptId" in uncertain);
      assert.equal(uncertain.attemptId, item.attemptId);
      assert.ok("recoveryId" in uncertain && uncertain.recoveryId);
      assert.deepEqual(
        readWorkWriteRecovery(
          { ...access, purpose: "recovery" },
          uncertain.recoveryId,
        ),
        {
          status: "recorded",
          lockCount: 0,
          gitIgnoreRecoveryRequired: false,
          attempt: { kind: "attempt", ...original },
        },
      );
      for (let i = 0; i < 2; i++)
        assert.deepEqual(admitAuthorizedWorkAttempt(access, request), {
          status: "queued",
          ...item,
          resumed: true,
        });
    }
    for (let i = 0; i < 2; i++)
      assert.deepEqual(redeliverAuthorizedWorkAttempt(access, original), {
        status: "queued",
        ...item,
      });
    assert.deepEqual(read("workspaces", workspaceId, "queue.json"), [item]);
    assert.deepEqual(read("workspaces", isolated, "queue.json"), []);
    assert.deepEqual(fs.readFileSync(taskFile), taskBytes);
    assert.deepEqual(fs.readFileSync(objectiveFile), objectiveBytes);
    const launch = await prepareWorkHandoff(root, workspaceId);
    assert.equal(launch.status, "prepared");
    try {
      assert.equal(
        redeliverAuthorizedWorkAttempt(access, original).status,
        "blocked",
      );
      if (origin === "task")
        assert.deepEqual(admitAuthorizedWorkAttempt(access, request), {
          status: "blocked",
          reason: "task_in_use",
        });
      assert.deepEqual(read("workspaces", workspaceId, "queue.json"), []);
    } finally {
      assert.equal(
        launch.settle({ cleanup: "confirmed", outcome: "paused" }).status,
        "settled",
      );
    }
  }
});

test("初回再搬送のWork照合後に同じAttemptが引き渡されたら旧搬送を拒否する", async (t) => {
  const { root, read } = fixture(t);
  const access = {
    root: { directory: root },
    principalId: "principal-a",
    revalidate: () => true,
  };
  const taskId = "single-task";
  const workspaceId = "direct";
  const admitted = admitAuthorizedWorkAttempt(access, {
    kind: "task",
    taskId,
    workspaceId,
  });
  assert.equal(admitted.status, "queued");
  const item = { taskId, attemptId: admitted.attemptId };
  const target = { ...item, workspaceId };
  const open = fs.openSync;
  let interleaved = false;
  let launched: ReturnType<typeof prepareWorkHandoff> | undefined;
  const simulate = t.mock.method(
    fs,
    "openSync",
    (...args: Parameters<typeof open>) => {
      if (
        !interleaved &&
        typeof args[0] === "string" &&
        path.basename(args[0]).startsWith("execution-model.queue.") &&
        args[1] === "wx+"
      ) {
        interleaved = true;
        launched = prepareWorkHandoff(root, workspaceId);
      }
      return open(...args);
    },
  );
  try {
    assert.deepEqual(redeliverAuthorizedWorkAttempt(access, target), {
      status: "blocked",
      reason: "attempt_not_accepted",
    });
  } finally {
    simulate.mock.restore();
  }
  assert.equal(interleaved, true);
  const launch = await launched;
  assert.equal(launch?.status, "prepared");
  assert.equal(
    launch.settle({ cleanup: "confirmed", outcome: "paused" }).status,
    "settled",
  );
  assert.deepEqual(read("workspaces", workspaceId, "queue.json"), []);
  assert.deepEqual(
    admitAuthorizedWorkAttempt(access, { kind: "task", taskId, workspaceId }),
    { status: "blocked", reason: "task_in_use" },
  );
  assert.deepEqual(read("workspaces", workspaceId, "queue.json"), []);
});

test("Objective側だけが確定しても、同じ先頭TaskとAttempt以外は再入場しない", (t) => {
  const { root, read, write } = fixture(t);
  write(["works", "objectives", "objective-a.json"], {
    id: "objective-a",
    taskIds: ["first-task", "later-task"],
    state: "waiting",
    workspaceId: "direct",
    first,
  });
  assert.deepEqual(admitWork(root, { ...objective, attemptId: "different" }), {
    status: "blocked",
    reason: "objective_in_use",
  });
  assert.deepEqual(
    admitAuthorizedWorkAttempt(
      {
        root: { directory: root },
        principalId: "principal-a",
        revalidate: () => true,
      },
      {
        kind: "objective",
        objectiveId: objective.objectiveId,
        workspaceId: "direct",
      },
    ),
    { status: "queued", ...first },
  );
  assert.deepEqual(read("workspaces", "direct", "queue.json"), [first]);
});

test("所属不一致と別表記のIDを受付に使わない", (t) => {
  const { root, read, write } = fixture(t);
  assert.equal(
    admitWork(root, { ...later, taskId: "FIRST-TASK" }).status,
    "blocked",
  );
  assert.equal(admitWork(root, { ...later, taskId: "NUL" }).status, "blocked");
  write(["works", "tasks", "later-task.json"], {
    id: "later-task",
    objectiveId: null,
    attempts: [],
  });
  assert.deepEqual(admitWork(root, objective), {
    status: "blocked",
    reason: "membership_changed",
  });
  assert.deepEqual(read("workspaces", "direct", "queue.json"), []);
  assert.deepEqual(read("workspaces", isolated, "queue.json"), []);
});

test("重複するJSONキーや不正UTF-8のTaskは保全して拒否する", (t) => {
  const { root, target, read } = fixture(t);
  const file = target("works", "tasks", "later-task.json");
  const records = [
    Buffer.from(
      '{"id":"later-task","objectiveId":"objective-a","attempts":[{"id":"old","workspaceId":"direct","state":"accepted"}],"attempts":[]}\n',
    ),
    Buffer.concat([
      Buffer.from(
        '{"id":"later-task","objectiveId":"objective-a","attempts":[],"label":"',
      ),
      Buffer.of(0xff),
      Buffer.from('"}\n'),
    ]),
  ];
  const before = read("works", "objectives", "objective-a.json");
  for (const data of records) {
    fs.writeFileSync(file, data);
    assert.deepEqual(admitWork(root, objective), {
      status: "blocked",
      reason: "storage_unavailable",
    });
    assert.deepEqual(fs.readFileSync(file), data);
    assert.deepEqual(read("works", "objectives", "objective-a.json"), before);
  }
});

test("重複または別表記のQueue項目を同じAttemptの再送成功とみなさない", (t) => {
  const { root, read, write } = fixture(t);
  assert.deepEqual(admitWork(root, objective), { status: "queued", ...first });
  const alias = { ...first, taskId: first.taskId.toUpperCase() };
  for (const queue of [[first, first], [first, alias], [alias]]) {
    write(["workspaces", "direct", "queue.json"], queue);
    assert.deepEqual(admitWork(root, objective), {
      status: "unconfirmed",
      reason: "queue_unconfirmed",
      ...first,
    });
    assert.deepEqual(read("workspaces", "direct", "queue.json"), queue);
  }
});

test("別プロセスの初回準備は共通排他中に保存せず、解放後に開始できる", async (t) => {
  const { path: root, cleanup } =
    createRepositoryTestDirectory("work-prepare-");
  t.after(cleanup);
  const storeUrl = new URL("../../src/work/storage.ts", import.meta.url).href;
  const prepareInChild = () =>
    requestInChild(`
      import { prepareWorkStorage } from ${JSON.stringify(storeUrl)};
      process.send(prepareWorkStorage(${JSON.stringify(root)}));
    `);
  const area = path.join(root, ".crdd");
  const binding = readExecutionStorageBinding(root);
  const held = acquireWorkPreparationLock(binding, root);
  assert.equal(held.status, "acquired");
  try {
    assert.deepEqual(await prepareInChild(), { status: "blocked" });
    assert.equal(fs.existsSync(path.join(area, "works")), false);
  } finally {
    assert.equal(held.lock.release(), true);
  }
  assert.deepEqual(await prepareInChild(), { status: "ready" });
  assert.deepEqual(fs.readdirSync(path.join(area, "works")).sort(), [
    "decisions",
    "objectives",
    "tasks",
  ]);
});

test("中断した現行の空準備は通常の初期化で補完できる", (t) => {
  const { path: root, cleanup } =
    createRepositoryTestDirectory("work-prepare-");
  t.after(cleanup);
  fs.mkdirSync(path.join(root, ".crdd", "works"), { recursive: true });
  assert.throws(() => observeWorkStorageArea(root, []));
  assert.deepEqual(prepareWorkStorage(root), { status: "ready" });
  assert.equal(observeWorkStorageArea(root, []).check(), true);
});

test("DirectのQueueが確定するまでは初回Taskを保存できない", (t) => {
  const { path: root, cleanup } =
    createRepositoryTestDirectory("work-queue-init-");
  t.after(cleanup);
  const direct = path.join(root, ".crdd", "workspaces", "direct");
  const definition = {
    kind: "task",
    id: "single-task",
    objectiveId: null,
    definition: taskDefinition,
  } as const;
  const rename = fs.renameSync;
  let observed = false;
  const interleave = t.mock.method(
    fs,
    "renameSync",
    (...args: Parameters<typeof rename>) => {
      if (args[1] === direct) {
        observed = true;
        assert.equal(createWorkDefinition(root, definition).status, "blocked");
      }
      rename(...args);
    },
  );
  try {
    assert.deepEqual(prepareWorkStorage(root), { status: "ready" });
  } finally {
    interleave.mock.restore();
  }
  assert.equal(observed, true);
  assert.deepEqual(
    JSON.parse(fs.readFileSync(path.join(direct, "queue.json"), "utf8")),
    [],
  );
  assert.equal(createWorkDefinition(root, definition).status, "created");
});

test("別プロセスのObjective開始と配下Taskは二重受付しない", async (t) => {
  const { root, read } = fixture(t);
  const moduleUrl = new URL("../../src/work/admission.ts", import.meta.url)
    .href;
  function request(input: typeof objective | typeof later) {
    const source = `
      import { admitWork } from ${JSON.stringify(moduleUrl)};
      process.send(admitWork(${JSON.stringify(root)}, ${JSON.stringify(input)}));
    `;
    return requestInChild(source);
  }
  const results = await Promise.allSettled([
    request(objective),
    request(later),
  ]);
  for (const result of results) assert.equal(result.status, "fulfilled");
  const direct = read("workspaces", "direct", "queue.json");
  const isolatedQueue = read("workspaces", isolated, "queue.json");
  assert.ok(Array.isArray(direct) && Array.isArray(isolatedQueue));
  assert.equal(direct.length + isolatedQueue.length, 1);
});
