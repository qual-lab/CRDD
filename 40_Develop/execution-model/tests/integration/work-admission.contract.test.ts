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
import crypto, { createHash, randomUUID } from "node:crypto";
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import path from "node:path";
import test from "node:test";
import { types } from "node:util";
import { acquireLock } from "@qual-lab/crdd-lock";
import { applyAuthorizedWorkDecision } from "../../src/attempt/continuation.ts";
import {
  admitAuthorizedWorkAttempt,
  admitStoredWork,
  cancelAuthorizedWorkAttempt,
} from "../../src/attempt/crud.ts";
import { resumeWorkReview } from "../../src/attempt/delivery.ts";
import { prepareAuthorizedWorkHandoff } from "../../src/attempt/handoff.ts";
import {
  readWorkAttemptDetail,
  readWorkAttemptState,
} from "../../src/attempt/query.ts";
import {
  answerAuthorizedWorkDecision,
  closeAuthorizedWorkDecision,
  listAuthorizedWorkDecisions,
  observeOpenWorkDecision,
  publishPausedWorkReviewDecision,
  readAuthorizedWorkDecision,
  registerAuthorizedWorkDecision,
} from "../../src/decision/crud.ts";
import {
  createAuthorizedWorkDefinition,
  deleteAuthorizedWorkDefinition,
  readAuthorizedWorkDefinition,
  updateAuthorizedWorkDefinition,
} from "../../src/definition/crud.ts";
import {
  advanceAuthorizedWorkObjective,
  endAuthorizedWorkObjective,
  setAuthorizedWorkObjectivePaused,
  writeAuthorizedObjectiveStep,
} from "../../src/objective/control.ts";
import {
  listAuthorizedWorkObjectives,
  resumeWorkObjective,
} from "../../src/objective/coordination.ts";
import {
  readAuthorizedWorkObjectiveDetail,
  readAuthorizedWorkObjectiveProgress,
} from "../../src/objective/query.ts";
import {
  captureWorkWriteRecovery,
  readWorkWriteRecovery,
} from "../../src/recovery/work-write.ts";
import { bindWorkRecordAccess } from "../../src/store/access.ts";
import { ExecutionStorageBlockedError } from "../../src/store/blocked-error.ts";
import { encodeRecord } from "../../src/store/codec.ts";
import {
  acquireWorkPreparationLock,
  acquireWorkScopeLock,
  observeWorkDefinitionRepository,
  readExecutionStorageBinding,
  scopeName,
  workPreparationLockName,
  workTopologyLock,
} from "../../src/store/lock.ts";
import {
  canPrepareWorkMaintenanceStorage,
  observeWorkStorageArea,
} from "../../src/store/observation.ts";
import { writeRecoveryRecordName } from "../../src/store/recovery-record-name.ts";
import { listAuthorizedWorkTasks } from "../../src/task/crud.ts";
import {
  createAuthorizedWorkWorkspace,
  listAuthorizedWorkspaces,
  observeAuthorizedWorkspaceRegistration,
  observeWorkStore,
  registerWaitingAttempt,
  renameAuthorizedWorkWorkspace,
  runAuthorizedWorkWorkspaceMutation,
  withWorkWorkspaceAdmission,
} from "../../src/workspace/crud.ts";
import {
  prepareWorkMaintenanceStorage,
  prepareWorkStorage,
  recoverDirectWorkInitialization,
} from "../../src/workspace/prepare.ts";
import { createRepositoryTestDirectory } from "../support/repository-test-directory.ts";
import {
  admitFixtureWork,
  fixtureWriteRecoveryId,
  locateFixtureWriteRecoveryFile,
} from "../support/work-admission-fixture.ts";

const isolated = "12345678-0000-4000-8000-000000000001";

// 生成した試験本文だけを許可し、製品の入口で検査省略の経路を使わない。
const permitFixtureContent = () => true;
function registerFixtureDecision(
  access: unknown,
  input: unknown,
  inspectText: Parameters<
    typeof registerAuthorizedWorkDecision
  >[2] = permitFixtureContent,
) {
  return registerAuthorizedWorkDecision(access, input, inspectText);
}

function answerFixtureDecision(
  access: unknown,
  id: unknown,
  input: unknown,
  inspectText: Parameters<
    typeof answerAuthorizedWorkDecision
  >[3] = permitFixtureContent,
  inspectDecision: Parameters<
    typeof answerAuthorizedWorkDecision
  >[4] = permitFixtureContent,
) {
  return answerAuthorizedWorkDecision(
    access,
    id,
    input,
    inspectText,
    inspectDecision,
  );
}

function closeFixtureDecision(
  access: unknown,
  id: unknown,
  reason: unknown,
  inspectText: Parameters<
    typeof closeAuthorizedWorkDecision
  >[3] = permitFixtureContent,
  inspectDecision: Parameters<
    typeof closeAuthorizedWorkDecision
  >[4] = permitFixtureContent,
) {
  return closeAuthorizedWorkDecision(
    access,
    id,
    reason,
    inspectText,
    inspectDecision,
  );
}

/** 適用者はアクセスの本人から組み立てる（Serverが認可済みの本人から組み立てるのと同じ形）。 */
function applyFixtureDecision(
  access: unknown,
  id: unknown,
  inspectDecision: Parameters<
    typeof applyAuthorizedWorkDecision
  >[3] = permitFixtureContent,
  resumeOwner?: Parameters<typeof applyAuthorizedWorkDecision>[4],
  requester: unknown = {
    kind: "local",
    principalId: (access as { principalId?: unknown } | null)?.principalId,
  },
) {
  return applyAuthorizedWorkDecision(
    access,
    id,
    requester,
    inspectDecision,
    resumeOwner,
  );
}

/** 停止した調停の末尾を、継続判断と同じく停止世代を指定して待機へ戻す。 */
function resumePausedObjectiveTail(
  access: unknown,
  coordination: Parameters<typeof resumeWorkObjective>[1],
  previous: Parameters<typeof resumeWorkObjective>[2],
  launchGeneration: string,
) {
  return writeAuthorizedObjectiveStep(
    access,
    coordination,
    undefined,
    (store, coordination, check, capture) =>
      resumeWorkObjective(
        store,
        coordination,
        previous,
        check,
        capture,
        false,
        launchGeneration,
      ),
  );
}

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

function createTestDefinition(
  root: string,
  input: unknown,
  revalidate = () => true,
) {
  return createFixtureDefinition(
    { root: { directory: root }, principalId: "test-work-owner", revalidate },
    input,
    () => true,
  );
}

/** 故障注入で特定ファイルを選ぶ試験だけ、作成時の採番を固定する。公開入力にIDは渡さない。 */
function createFixtureDefinition(
  access: unknown,
  fixtureInput: unknown,
  inspect: Parameters<typeof createAuthorizedWorkDefinition>[2],
  prepare?: Parameters<typeof createAuthorizedWorkDefinition>[3],
) {
  if (
    typeof fixtureInput !== "object" ||
    fixtureInput === null ||
    types.isProxy(fixtureInput)
  )
    return createAuthorizedWorkDefinition(
      access,
      fixtureInput,
      inspect,
      prepare,
    );
  const descriptors = Object.getOwnPropertyDescriptors(fixtureInput);
  const id = descriptors.id?.value;
  if (
    typeof id !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u.test(
      id,
    )
  )
    return createAuthorizedWorkDefinition(
      access,
      fixtureInput,
      inspect,
      prepare,
    );
  delete descriptors.id;
  descriptors.title ??= { value: "試験の表示名", enumerable: true };
  const input = Object.create(Object.getPrototypeOf(fixtureInput), descriptors);
  const actual = crypto.randomUUID;
  let available = true;
  const uuid = test.mock.method(
    crypto,
    "randomUUID",
    (...args: Parameters<typeof actual>) => {
      if (!available) return actual(...args);
      available = false;
      return id as ReturnType<typeof actual>;
    },
  );
  syncBuiltinESMExports();
  try {
    return createAuthorizedWorkDefinition(access, input, inspect, prepare);
  } finally {
    uuid.mock.restore();
    syncBuiltinESMExports();
  }
}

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
  const target = (...parts: string[]) =>
    parts[0] === "recovery" && parts.length === 2 && parts[1]
      ? locateFixtureWriteRecoveryFile(path.join(area, "recovery"), parts[1])
      : path.join(area, ...parts);
  const write = (parts: string[], value: unknown) => {
    const stored =
      parts[0] === "works" &&
      (parts[1] === "tasks" || parts[1] === "objectives") &&
      value &&
      typeof value === "object"
        ? {
            title: "試験の表示名",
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
  write(["works", "objectives", "00000000-0000-4000-8000-000000abcd16.json"], {
    id: "00000000-0000-4000-8000-000000abcd16",
    taskIds: [
      "00000000-0000-4000-8000-000000abcd0a",
      "00000000-0000-4000-8000-000000abcd11",
    ],
    state: "idle",
  });
  for (const [id, objectiveId] of [
    [
      "00000000-0000-4000-8000-000000abcd0a",
      "00000000-0000-4000-8000-000000abcd16",
    ],
    [
      "00000000-0000-4000-8000-000000abcd11",
      "00000000-0000-4000-8000-000000abcd16",
    ],
    ["00000000-0000-4000-8000-000000abcd1f", null],
  ]) {
    write(["works", "tasks", `${id}.json`], { id, objectiveId, attempts: [] });
  }
  return { root, read, write, target };
}

/** 受付の本人を開始者として受け付ける。開始者と受付の本人の不一致は別の試験で扱う。 */
function admitAsAccessPrincipal(
  access: unknown,
  request: object,
  canWrite: () => boolean,
) {
  const { principalId } = access as { principalId: string };
  return admitAuthorizedWorkAttempt(
    access,
    {
      ...request,
      requester: { kind: "local", principalId },
    } as Parameters<typeof admitAuthorizedWorkAttempt>[1],
    canWrite,
  );
}

const testRequester = {
  kind: "local",
  principalId: "test-work-owner",
} as const;
const objective = {
  requester: testRequester,
  kind: "objective",
  objectiveId: "00000000-0000-4000-8000-000000abcd16",
  firstTaskId: "00000000-0000-4000-8000-000000abcd0a",
  attemptId: "first-attempt",
  workspaceId: "direct",
} as const;
const later = {
  requester: testRequester,
  kind: "task",
  taskId: "00000000-0000-4000-8000-000000abcd11",
  attemptId: "later-attempt",
  workspaceId: isolated,
} as const;
const first = { taskId: objective.firstTaskId, attemptId: objective.attemptId };

/** 対象の観測、認可と、同じ保存先だけを扱う後始末を区別する。 @trace PRL-IT-013 */
test("元の保存先への後始末と、書込み・結果公開の認可は独立に判定する", () => {
  let authorized = true;
  let sameStorage = true;
  let authorizationChecks = 0;
  const access = bindWorkRecordAccess(
    () => {
      authorizationChecks++;
      return authorized;
    },
    () => sameStorage,
  );
  assert.equal(access.admission(), "allowed");
  assert.equal(access.effect(), true);
  authorized = false;
  const checksBeforeCleanup = authorizationChecks;
  assert.equal(access.cleanup(), true);
  assert.equal(authorizationChecks, checksBeforeCleanup);
  assert.equal(access.effect(), false);
  assert.equal(access.disclose(), "not_authorized");
  sameStorage = false;
  assert.equal(access.cleanup(), false);
  assert.equal(access.admission(), "not_authorized");
  authorized = true;
  assert.equal(access.admission(), "storage_unavailable");
  assert.equal(access.disclose(), "storage_unavailable");
});

/** 受付の確定はObjectiveだけでなく、TaskとQueueまでを含む。 @trace PRL-IT-013 */
test("Objectiveの待機だけが確定しても、Task未発行なら受付確定にしない", (t) => {
  const { root, read, target } = fixture(t);
  const objectiveFile = target(
    "works",
    "objectives",
    "00000000-0000-4000-8000-000000abcd16.json",
  );
  const taskFile = target(
    "works",
    "tasks",
    "00000000-0000-4000-8000-000000abcd0a.json",
  );
  const original = fs.readFileSync(taskFile);
  const rename = fs.renameSync;
  const open = fs.openSync;
  let placedObjective = false;
  let readObjective = false;
  const sawReplace = t.mock.method(
    fs,
    "renameSync",
    (...args: Parameters<typeof rename>) => {
      rename(...args);
      if (args[1] === objectiveFile) placedObjective = true;
    },
  );
  const sawRead = t.mock.method(
    fs,
    "openSync",
    (...args: Parameters<typeof open>) => {
      const descriptor = open(...args);
      if (placedObjective && args[0] === objectiveFile && args[1] === "r")
        readObjective = true;
      return descriptor;
    },
  );
  try {
    const result = admitStoredWork(
      objective,
      () => !readObjective,
      () => observeWorkStore(root, "direct"),
    );
    assert.equal(readObjective, true);
    assert.equal(result.status, "unconfirmed");
    assert.equal(result.reason, "publication_unconfirmed");
    assert.equal(result.retained.publication, "unconfirmed");
    assert.deepEqual(result.retained.item, { ...first, workspaceId: "direct" });
  } finally {
    sawRead.mock.restore();
    sawReplace.mock.restore();
  }
  assert.equal(
    (
      read(
        "works",
        "objectives",
        "00000000-0000-4000-8000-000000abcd16.json",
      ) as { state: string }
    ).state,
    "waiting",
  );
  assert.deepEqual(fs.readFileSync(taskFile), original);
  assert.equal(fs.existsSync(`${taskFile}.pending`), false);
  assert.deepEqual(read("workspaces", "direct", "queue.json"), []);
});

/** 表示用の判定で失効した場合はTaskと試行の本文を返さない。 @trace PRL-IT-013 */
test("試行の表示中に認可が失効すると状態・詳細を開示しない", (t) => {
  const { root, read } = fixture(t);
  let allowed = true;
  const access = {
    root: { directory: root },
    principalId: "test-work-owner",
    revalidate: () => allowed,
  };
  const accepted = admitAsAccessPrincipal(
    access,
    {
      requester: testRequester,
      kind: "task",
      taskId: "00000000-0000-4000-8000-000000abcd1f",
      workspaceId: "direct",
    },
    () => true,
  );
  assert.equal(accepted.status, "queued");
  const before = read(
    "works",
    "tasks",
    "00000000-0000-4000-8000-000000abcd1f.json",
  );
  for (const attemptId of [accepted.attemptId, undefined]) {
    allowed = true;
    const observed = readWorkAttemptDetail(
      access,
      "00000000-0000-4000-8000-000000abcd1f",
      attemptId,
      () => true,
    );
    assert.equal(observed.status, "available");
    const readOnly = readWorkAttemptDetail(
      access,
      "00000000-0000-4000-8000-000000abcd1f",
      attemptId,
      () => false,
    );
    assert.equal(readOnly.status, "available");
    assert.deepEqual(readOnly.value.availableActions, []);
    let disclosureChecks = 0;
    const revoked = readWorkAttemptDetail(
      access,
      "00000000-0000-4000-8000-000000abcd1f",
      attemptId,
      () => {
        disclosureChecks++;
        allowed = false;
        return true;
      },
    );
    assert.equal(disclosureChecks, 1);
    assert.deepEqual(revoked, {
      status: "blocked",
      reason: "storage_unavailable",
    });
  }
  assert.deepEqual(
    readWorkAttemptState(
      access,
      "00000000-0000-4000-8000-000000abcd1f",
      accepted.attemptId,
    ),
    {
      status: "blocked",
      reason: "not_authorized",
    },
  );
  assert.deepEqual(
    read("works", "tasks", "00000000-0000-4000-8000-000000abcd1f.json"),
    before,
  );
});

/** 対象固有の拒否理由や削除中のIDも認可後に限り返す。 @trace PRL-IT-013 */
test("内容検査・削除の表示許可で読取り認可を失うと対象固有の値を返さない", (t) => {
  const { root, write } = fixture(t);
  let allowed = true;
  const access = {
    root: { directory: root },
    principalId: "test-work-owner",
    revalidate: () => allowed,
  };
  const unavailable = { status: "blocked", reason: "storage_unavailable" };
  assert.deepEqual(
    readAuthorizedWorkDefinition(
      access,
      "task",
      "00000000-0000-4000-8000-000000abcd1f",
      () => false,
    ),
    { status: "blocked", reason: "definition_not_permitted" },
  );
  assert.deepEqual(
    readAuthorizedWorkDefinition(
      access,
      "task",
      "00000000-0000-4000-8000-000000abcd1f",
      () => {
        allowed = false;
        return false;
      },
    ),
    unavailable,
  );
  write(["works", "objectives", "00000000-0000-4000-8000-000000abcd16.json"], {
    id: "00000000-0000-4000-8000-000000abcd16",
    taskIds: [
      "00000000-0000-4000-8000-000000abcd0a",
      "00000000-0000-4000-8000-000000abcd11",
    ],
    state: "idle",
    deleting: {
      taskIds: [
        "00000000-0000-4000-8000-000000abcd0a",
        "00000000-0000-4000-8000-000000abcd11",
      ],
    },
  });
  allowed = true;
  const page = listAuthorizedWorkObjectives(access, { limit: 1 }, () => true);
  assert.equal(page.status, "available");
  assert.deepEqual(page.value.objectives, [
    {
      objectiveId: "00000000-0000-4000-8000-000000abcd16",
      title: "試験の表示名",
      deleting: true,
    },
  ]);
  let visibilityChecks = 0;
  assert.deepEqual(
    listAuthorizedWorkObjectives(access, { limit: 1 }, () => {
      if (++visibilityChecks === 2) allowed = false;
      return true;
    }),
    unavailable,
  );
  assert.equal(visibilityChecks, 2);
  write(["works", "objectives", "00000000-0000-4000-8000-000000abcd15.json"], {
    id: "00000000-0000-4000-8000-000000abcd15",
    taskIds: [],
    state: "idle",
  });
  allowed = true;
  const nextPage = listAuthorizedWorkObjectives(
    access,
    { limit: 1 },
    () => true,
  );
  assert.equal(nextPage.status, "available");
  assert.equal(
    nextPage.value.objectives[0]?.objectiveId,
    "00000000-0000-4000-8000-000000abcd15",
  );
  assert.equal(
    nextPage.value.continuation,
    "00000000-0000-4000-8000-000000abcd15",
  );
  visibilityChecks = 0;
  assert.deepEqual(
    listAuthorizedWorkObjectives(
      access,
      { limit: 1 },
      () => ++visibilityChecks === 1,
    ),
    { status: "blocked", reason: "not_authorized" },
  );
  assert.equal(visibilityChecks, 2);
});

/** 本文の読取り中に失効したときは内容検査へも渡さない。 @trace PRL-IT-013 */
test("定義の読取り中に認可が失効すると検査側にも本文を渡さない", (t) => {
  const { root, target } = fixture(t);
  const open = fs.openSync;
  let allowed = true;
  let definitionOpened = false;
  const revoked = t.mock.method(
    fs,
    "openSync",
    (...args: Parameters<typeof open>) => {
      const descriptor = open(...args);
      if (
        args[0] ===
        target("works", "tasks", "00000000-0000-4000-8000-000000abcd1f.json")
      ) {
        definitionOpened = true;
        allowed = false;
      }
      return descriptor;
    },
  );
  const access = {
    root: { directory: root },
    principalId: "test-work-owner",
    revalidate: () => allowed,
  };
  let inspections = 0;
  try {
    assert.deepEqual(
      readAuthorizedWorkDefinition(
        access,
        "task",
        "00000000-0000-4000-8000-000000abcd1f",
        () => {
          inspections++;
          return true;
        },
      ),
      { status: "blocked", reason: "storage_unavailable" },
    );
    assert.equal(definitionOpened, true);
    assert.equal(inspections, 0);
  } finally {
    revoked.mock.restore();
  }
});

/** 認可だけでは別の保存実体の本文を開示できない。 @trace PRL-IT-013 */
test("定義を投影中に保存先が差し替わっても本文を返さない", (t) => {
  const { root, target } = fixture(t);
  const access = {
    root: { directory: root },
    principalId: "test-work-owner",
    revalidate: () => true,
  };
  const tasks = target("works", "tasks");
  const replaced = readAuthorizedWorkDefinition(
    access,
    "task",
    "00000000-0000-4000-8000-000000abcd1f",
    () => {
      fs.renameSync(tasks, target("works", "tasks-before-replacement"));
      fs.mkdirSync(tasks);
      return true;
    },
  );
  assert.deepEqual(replaced, {
    status: "blocked",
    reason: "storage_unavailable",
  });
  assert.equal(
    fs.existsSync(
      target(
        "works",
        "tasks-before-replacement",
        "00000000-0000-4000-8000-000000abcd1f.json",
      ),
    ),
    true,
  );
  assert.deepEqual(fs.readdirSync(tasks), []);
});

/** 起動元の観測は開示確認後に一度だけ渡し、その後の失効で本文は止める。 @trace PRL-IT-013 */
test("試行の起動観測と本文の開示を同じ認可に結び付ける", async (t) => {
  const { root } = fixture(t);
  let allowed = true;
  const access = {
    root: { directory: root },
    principalId: "test-work-owner",
    revalidate: () => allowed,
  };
  const accepted = admitAsAccessPrincipal(
    access,
    {
      requester: testRequester,
      kind: "task",
      taskId: "00000000-0000-4000-8000-000000abcd1f",
      workspaceId: "direct",
    },
    () => true,
  );
  assert.equal(accepted.status, "queued");
  const launchProcess = {
    pid: process.pid,
    host: "a".repeat(64),
    boot: "100",
    started: "120",
  };
  const handoff = await prepareAuthorizedWorkHandoff(
    {
      ...access,
      confirmWorkspace: () => true,
      captureLaunchProcess: async () => launchProcess,
    },
    "direct",
  );
  assert.equal(handoff.status, "prepared");
  const unavailable = { status: "blocked", reason: "storage_unavailable" };
  try {
    for (const attemptId of [accepted.attemptId, undefined]) {
      allowed = true;
      let reportsAfterRevocation = 0;
      assert.deepEqual(
        readWorkAttemptDetail(
          access,
          "00000000-0000-4000-8000-000000abcd1f",
          attemptId,
          () => {
            allowed = false;
            return true;
          },
          () => {
            reportsAfterRevocation++;
          },
        ),
        unavailable,
      );
      assert.equal(reportsAfterRevocation, 0);
      allowed = true;
      const notifications: unknown[] = [];
      assert.deepEqual(
        readWorkAttemptDetail(
          access,
          "00000000-0000-4000-8000-000000abcd1f",
          attemptId,
          undefined,
          (candidate) => {
            notifications.push(candidate.process);
            allowed = false;
          },
        ),
        unavailable,
      );
      assert.deepEqual(notifications, [launchProcess]);
    }
  } finally {
    allowed = true;
    assert.equal(
      handoff.settle({ cleanup: "confirmed", outcome: "completed" }).status,
      "settled",
    );
  }
});

/** 調停の起動観測が失効を通知した場合も、進捗を後から開示しない。 @trace PRL-IT-013 */
test("Objectiveの起動観測中に認可が失効しても調停の進捗を返さない", async (t) => {
  const { root } = fixture(t);
  let allowed = true;
  const access = {
    root: { directory: root },
    principalId: "test-work-owner",
    revalidate: () => allowed,
  };
  assert.equal(admitFixtureWork(root, objective, () => true).status, "queued");
  const handoff = await prepareAuthorizedWorkHandoff(
    {
      ...access,
      confirmWorkspace: () => true,
      captureLaunchProcess: async () => ({
        pid: process.pid,
        host: "a".repeat(64),
        boot: "100",
        started: "120",
      }),
    },
    "direct",
  );
  assert.equal(handoff.status, "prepared");
  let reports = 0;
  try {
    const result = readAuthorizedWorkObjectiveProgress(
      access,
      objective.objectiveId,
      undefined,
      true,
      (candidate) => {
        assert.equal(candidate.taskId, objective.firstTaskId);
        reports++;
        allowed = false;
      },
    );
    assert.deepEqual(result, { status: "blocked", reason: "not_authorized" });
    assert.equal(reports, 1);
  } finally {
    allowed = true;
    assert.equal(
      handoff.settle({ cleanup: "confirmed", outcome: "completed" }).status,
      "settled",
    );
  }
});

/** 開始者を記録できない受付は、ロックより前に拒否する。 @trace PRL-IT-013 */
test("開始者の形式が不正な受付は、ロックも保存もせずに拒否する", (t) => {
  const { root, read, target } = fixture(t);
  const access = {
    root: { directory: root },
    principalId: "test-work-owner",
    revalidate: () => true,
  };
  const queueBefore = read("workspaces", "direct", "queue.json");
  const taskBefore = read(
    "works",
    "tasks",
    "00000000-0000-4000-8000-000000abcd1f.json",
  );
  for (const requester of [
    { kind: "local", principalId: "" },
    { kind: "unknown", principalId: "test-work-owner" },
  ])
    assert.deepEqual(
      admitAuthorizedWorkAttempt(
        access,
        {
          requester,
          kind: "task",
          taskId: "00000000-0000-4000-8000-000000abcd1f",
          workspaceId: "direct",
        } as unknown as Parameters<typeof admitAuthorizedWorkAttempt>[1],
        () => true,
      ),
      { status: "blocked", reason: "not_authorized" },
    );
  assert.deepEqual(fs.readdirSync(target("lock")), []);
  assert.deepEqual(read("workspaces", "direct", "queue.json"), queueBefore);
  assert.deepEqual(
    read("works", "tasks", "00000000-0000-4000-8000-000000abcd1f.json"),
    taskBefore,
  );
});

test("マージ競合中の単発限定受付・引渡しはObjective所属Taskを動かさない", async (t) => {
  const { root, read } = fixture(t);
  const access = {
    root: { directory: root },
    principalId: "test-work-owner",
    revalidate: () => true,
  };
  const request = {
    requester: testRequester,
    kind: "task",
    taskId: "00000000-0000-4000-8000-000000abcd11",
    workspaceId: "direct",
  } as const;
  assert.deepEqual(
    admitAsAccessPrincipal(
      access,
      { ...request, standaloneOnly: true },
      () => true,
    ),
    {
      status: "blocked",
      reason: "task_in_use",
    },
  );
  assert.deepEqual(read("workspaces", "direct", "queue.json"), []);
  const admitted = admitAsAccessPrincipal(access, request, () => true);
  assert.equal(admitted.status, "queued");
  const original = read(
    "works",
    "tasks",
    "00000000-0000-4000-8000-000000abcd11.json",
  );
  assert.deepEqual(
    await prepareAuthorizedWorkHandoff(
      { ...access, confirmWorkspace: () => "standalone_only" },
      "direct",
      { taskId: admitted.taskId, attemptId: admitted.attemptId },
      "standalone",
    ),
    { status: "blocked", reason: "workspace_unavailable" },
  );
  assert.deepEqual(
    read("works", "tasks", "00000000-0000-4000-8000-000000abcd11.json"),
    original,
  );
  assert.deepEqual(read("workspaces", "direct", "queue.json"), [
    { taskId: admitted.taskId, attemptId: admitted.attemptId },
  ]);
});

test("試行受付のロック解放時に保存先が差し替わると受付IDを返さない", (t) => {
  const { root, target, read } = fixture(t);
  const taskId = "00000000-0000-4000-8000-000000abcd1f";
  const tasks = target("works", "tasks");
  const original = target("works", "tasks-original");
  const lock = target("lock", scopeName("workspace-admission", "direct"));
  const remove = fs.rmSync;
  let swapped = false;
  const replace = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      remove(...args);
      if (args[0] === lock && !swapped) {
        fs.renameSync(tasks, original);
        fs.mkdirSync(tasks);
        swapped = true;
      }
    },
  );
  try {
    assert.deepEqual(
      admitAsAccessPrincipal(
        {
          root: { directory: root },
          principalId: "editor",
          revalidate: () => true,
        },
        {
          requester: testRequester,
          kind: "task",
          taskId,
          workspaceId: "direct",
        },
        () => true,
      ),
      { status: "unconfirmed" },
    );
  } finally {
    replace.mock.restore();
  }
  assert.equal(swapped, true);
  assert.deepEqual(fs.readdirSync(tasks), []);
  const stored = JSON.parse(
    fs.readFileSync(path.join(original, `${taskId}.json`), "utf8"),
  );
  assert.equal(stored.attempts.length, 1);
  const attemptId = stored.attempts[0].id;
  assert.deepEqual(read("workspaces", "direct", "queue.json"), [
    { taskId, attemptId },
  ]);
  const recovery = fs.readdirSync(target("recovery"));
  assert.equal(recovery.length, 1);
  const [recoveryFile] = recovery;
  assert.ok(recoveryFile);
  const recovered = read("recovery", recoveryFile) as { source: unknown };
  assert.deepEqual(recovered.source, {
    kind: "attempt",
    taskId,
    attemptId,
    workspaceId: "direct",
  });
  assert.deepEqual(fs.readdirSync(target("lock")), []);
});

test("最初のObjective作成だけが空のWork保存を準備し、通常作成は初期化ロックを待たない", (t) => {
  const directory = createRepositoryTestDirectory("work-first-definition-");
  t.after(directory.cleanup);
  const root = directory.path;
  const request = {
    kind: "objective",
    id: "00000000-0000-4000-8000-000000abcd09",
    definition: objectiveDefinition,
  };
  let allowed = false;
  let preparatoryEffects = 0;
  const create = (input: unknown, permitted: boolean) =>
    createFixtureDefinition(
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
      id: "00000000-0000-4000-8000-000000abcd0f",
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
        id: "00000000-0000-4000-8000-000000abcd1c",
        objectiveId: "00000000-0000-4000-8000-000000abcd13",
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
    assert.deepEqual(
      create({ ...request, id: "00000000-0000-4000-8000-000000abcd1e" }, true),
      {
        status: "created",
        id: "00000000-0000-4000-8000-000000abcd1e",
      },
    );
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
    const created = createFixtureDefinition(
      { root, principalId: "owner", revalidate: () => true },
      {
        kind: "objective",
        id: "00000000-0000-4000-8000-000000abcd09",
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
                // 保存先を準備する前も、Directだけは作業領域として存在する。
                status: "available",
                value: {
                  workspaces: [{ workspaceId: "direct", name: "Direct" }],
                  continuation: null,
                },
              }
            : { status: "blocked", reason: "storage_unavailable" },
        );
      let preparatoryEffects = 0;
      const result = createFixtureDefinition(
        {
          root: { directory: directory.path },
          principalId: "owner",
          revalidate: () => true,
        },
        {
          kind: "objective",
          id: "00000000-0000-4000-8000-000000abcd09",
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
      const unknownFormat =
        situation === "missing-live-area" ||
        situation === "missing-formal-queue";
      assert.equal(
        result.status,
        created ? "created" : unknownFormat ? "unconfirmed" : "blocked",
      );
      assert.equal(preparatoryEffects, situation === "uninitialized" ? 1 : 0);
      if (preserved) assert.equal(fs.readFileSync(preserved, "utf8"), original);
      assert.equal(
        fs.existsSync(
          path.join(
            area,
            "works",
            "objectives",
            "00000000-0000-4000-8000-000000abcd09.json",
          ),
        ),
        created,
      );
    });
  }
});

test("導入ひな型の空の印（.gitkeep）だけの領域は未準備として扱い、初回作成・一覧を止めない", (t) => {
  const fixture = createRepositoryTestDirectory("work-template-markers-");
  t.after(fixture.cleanup);
  const root = { directory: fixture.path };
  const area = path.join(root.directory, ".crdd");
  const access = { root, principalId: "owner", revalidate: () => true };
  // template/.crdd と同じ構成。各フォルダに空の .gitkeep だけを置く。
  const markers = [
    "coordinator",
    "communication",
    "execution-intelligence",
    "history",
    "lock",
    "recovery",
    "workspaces",
    "works",
    "works/objectives",
    "works/tasks",
    "works/decisions",
  ].map((name) => path.join(area, name, ".gitkeep"));
  for (const marker of markers) {
    fs.mkdirSync(path.dirname(marker), { recursive: true });
    fs.writeFileSync(marker, "");
  }
  assert.equal(canPrepareWorkMaintenanceStorage(root.directory, false), true);
  assert.deepEqual(listAuthorizedWorkspaces(access, { limit: 20 }), {
    status: "available",
    value: {
      workspaces: [{ workspaceId: "direct", name: "Direct" }],
      continuation: null,
    },
  });
  let preparations = 0;
  const objectiveId = "00000000-0000-4000-8000-000000abcd31";
  assert.deepEqual(
    createFixtureDefinition(
      access,
      { kind: "objective", id: objectiveId, definition: objectiveDefinition },
      () => true,
      () => {
        preparations++;
        return true;
      },
    ),
    { status: "created", id: objectiveId },
  );
  // 既存の除外登録（初回準備）は、ひな型の領域があっても一度だけ行う。
  assert.equal(preparations, 1);
  assert.deepEqual(
    JSON.parse(
      fs.readFileSync(
        path.join(area, "workspaces", "direct", "queue.json"),
        "utf8",
      ),
    ),
    [],
  );
  const taskId = "00000000-0000-4000-8000-000000abcd32";
  assert.deepEqual(
    createFixtureDefinition(
      access,
      {
        kind: "task",
        id: taskId,
        objectiveId: null,
        definition: taskDefinition,
      },
      () => true,
    ),
    { status: "created", id: taskId },
  );
  const objectives = listAuthorizedWorkObjectives(
    access,
    { limit: 20 },
    () => true,
  );
  assert.equal(objectives.status, "available", JSON.stringify(objectives));
  assert.deepEqual(
    objectives.value.objectives.map(({ objectiveId: id }) => id),
    [objectiveId],
  );
  const decisions = listAuthorizedWorkDecisions(access, { limit: 20 });
  assert.equal(decisions.status, "available", JSON.stringify(decisions));
  assert.equal(
    readAuthorizedWorkDefinition(access, "task", taskId, () => true).status,
    "available",
  );
  assert.deepEqual(deleteAuthorizedWorkDefinition(access, "task", taskId), {
    status: "deleted",
    id: taskId,
  });
  // 空の印は保存の記録ではない。読まず、消さず、内容も変えない。
  for (const marker of markers)
    assert.equal(fs.readFileSync(marker, "utf8"), "");
});

test("自分の命名規則に当たるのに壊れた名前は、空の印と違い保存を止める", (t) => {
  const fixture = createRepositoryTestDirectory("work-template-broken-");
  t.after(fixture.cleanup);
  const root = { directory: fixture.path };
  const area = path.join(root.directory, ".crdd");
  const access = { root, principalId: "owner", revalidate: () => true };
  const broken = path.join(area, "works", "tasks", "not-a-record.json");
  fs.mkdirSync(path.dirname(broken), { recursive: true });
  fs.writeFileSync(path.join(path.dirname(broken), ".gitkeep"), "");
  fs.writeFileSync(broken, "fixture\n");
  assert.equal(canPrepareWorkMaintenanceStorage(root.directory, false), false);
  assert.notEqual(
    createFixtureDefinition(
      access,
      {
        kind: "objective",
        id: "00000000-0000-4000-8000-000000abcd33",
        definition: objectiveDefinition,
      },
      () => true,
      () => true,
    ).status,
    "created",
  );
  assert.equal(fs.readFileSync(broken, "utf8"), "fixture\n");
  assert.equal(fs.existsSync(path.join(area, "workspaces", "direct")), false);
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
    id: "00000000-0000-4000-8000-000000abcd09",
    definition: objectiveDefinition,
  };
  let preparations = 0;
  const create = () =>
    createFixtureDefinition(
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

/** 実際の空Queueを確定する。未知の保存項目が残る場合は処置しない。 @trace PRL-IT-013 */
test("Host Process: Directの明示回復は未知の保存項目を保全し、確認済みの空Queueだけを確定する", async (t) => {
  const { path: root, cleanup } = createRepositoryTestDirectory(
    "direct-publication-recovery-",
  );
  t.after(cleanup);
  const area = path.join(root, ".crdd");
  const works = path.join(area, "works");
  const direct = path.join(area, "workspaces", "direct");
  const unknown = path.join(works, "unknown");
  const rename = fs.renameSync;
  const fault = t.mock.method(
    fs,
    "renameSync",
    (from: fs.PathLike, to: fs.PathLike) => {
      if (to === direct) throw Error("fixture_direct_publication_interrupted");
      rename(from, to);
    },
  );
  try {
    assert.equal(prepareWorkStorage(root, () => true).status, "unconfirmed");
  } finally {
    fault.mock.restore();
  }
  assert.equal(fs.existsSync(direct), false);
  const pending = `${direct}.pending`;
  const queue = path.join(pending, "queue.json");
  const exact = fs.readFileSync(queue);
  assert.deepEqual(exact, encodeRecord([]));
  fs.writeFileSync(unknown, "preserve");
  assert.deepEqual(
    recoverDirectWorkInitialization({
      purpose: "recovery",
      root: { directory: root },
      revalidate: () => true,
    }),
    { status: "blocked" },
  );
  assert.equal(fs.readFileSync(unknown, "utf8"), "preserve");
  assert.deepEqual(fs.readFileSync(queue), exact);
  assert.equal(fs.existsSync(direct), false);
  fs.unlinkSync(unknown);
  const url = new URL("../../src/workspace/prepare.ts", import.meta.url).href;
  assert.deepEqual(
    await requestInChild(`
    import { recoverDirectWorkInitialization } from ${JSON.stringify(url)};
    process.send(recoverDirectWorkInitialization({
      purpose: "recovery", root: { directory: ${JSON.stringify(root)} }, revalidate: () => true,
    }));
  `),
    { status: "ready" },
  );
  assert.equal(fs.existsSync(pending), false);
  assert.deepEqual(
    fs.readFileSync(path.join(area, "workspaces", "direct", "queue.json")),
    encodeRecord([]),
  );
});

/** 公開直前の再認可中に混入したファイルを、初回Queueと一緒に公開しない。 @trace PRL-IT-013 */
test("Directの明示回復は公開直前に未知の項目が加わった途中領域を保全する", (t) => {
  const { path: root, cleanup } = createRepositoryTestDirectory(
    "direct-recovery-late-content-",
  );
  t.after(cleanup);
  const area = path.join(root, ".crdd");
  const lock = path.join(area, "lock", workPreparationLockName);
  const direct = path.join(area, "workspaces", "direct");
  const pending = `${direct}.pending`;
  const queue = path.join(pending, "queue.json");
  const foreign = path.join(pending, "unknown");
  const empty = encodeRecord([]);
  fs.mkdirSync(pending, { recursive: true });
  fs.mkdirSync(path.join(area, "works"));
  fs.mkdirSync(path.dirname(lock));
  fs.writeFileSync(queue, empty);
  let checksWhileHeld = 0;
  const result = recoverDirectWorkInitialization({
    purpose: "recovery",
    root: { directory: root },
    revalidate: () => {
      if (fs.existsSync(lock) && ++checksWhileHeld === 2)
        fs.writeFileSync(foreign, "preserve", { flag: "wx" });
      return true;
    },
  });
  assert.deepEqual(result, { status: "blocked" });
  assert.equal(fs.existsSync(direct), false);
  assert.equal(fs.readFileSync(foreign, "utf8"), "preserve");
  assert.deepEqual(fs.readFileSync(queue), empty);
});

/** 新規の初回準備でも、空Queue以外を同時に確定しない。 @trace PRL-IT-013 */
test("Directの初回準備は空Queueを書いた後で混入した項目を公開しない", (t) => {
  const { path: root, cleanup } = createRepositoryTestDirectory(
    "direct-prepare-late-content-",
  );
  t.after(cleanup);
  const direct = path.join(root, ".crdd", "workspaces", "direct");
  const pending = `${direct}.pending`;
  const queue = path.join(pending, "queue.json");
  const foreign = path.join(pending, "unknown");
  const result = prepareWorkStorage(root, () => {
    if (fs.existsSync(queue) && !fs.existsSync(foreign))
      fs.writeFileSync(foreign, "preserve", { flag: "wx" });
    return true;
  });
  assert.equal(result.status, "unconfirmed");
  assert.equal(fs.existsSync(direct), false);
  assert.equal(fs.readFileSync(foreign, "utf8"), "preserve");
  assert.deepEqual(fs.readFileSync(queue), encodeRecord([]));
});

test("Directの明示回復は解放不明時に失効していたらロック世代を返さない", (t) => {
  for (const revoke of [false, true]) {
    const { path: root, cleanup } = createRepositoryTestDirectory(
      "direct-recovery-disclosure-",
    );
    t.after(cleanup);
    const area = path.join(root, ".crdd");
    const lock = path.join(area, "lock", workPreparationLockName);
    const direct = path.join(area, "workspaces", "direct");
    const pending = `${direct}.pending`;
    const queue = encodeRecord([]);
    fs.mkdirSync(pending, { recursive: true });
    fs.mkdirSync(path.join(area, "works"));
    fs.mkdirSync(path.dirname(lock));
    fs.writeFileSync(path.join(pending, "queue.json"), queue);
    const remove = fs.rmSync;
    let current = true;
    const denied = t.mock.method(
      fs,
      "rmSync",
      (...args: Parameters<typeof remove>) => {
        if (args[0] === lock) {
          if (revoke) current = false;
          throw Error("fixture_lock_release_failed");
        }
        return remove(...args);
      },
    );
    try {
      const result = recoverDirectWorkInitialization({
        purpose: "recovery",
        root: { directory: root },
        revalidate: () => current,
      });
      const original = JSON.parse(fs.readFileSync(lock, "utf8"));
      assert.equal(result.status, "unconfirmed");
      if (revoke) assert.deepEqual(result, { status: "unconfirmed" });
      else assert.equal(result.reference?.generation, original.generation);
      assert.equal(fs.existsSync(pending), false);
      assert.deepEqual(fs.readFileSync(path.join(direct, "queue.json")), queue);
    } finally {
      denied.mock.restore();
    }
  }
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
    id: "00000000-0000-4000-8000-000000abcd09",
    definition: objectiveDefinition,
  };
  let preparations = 0;
  const create = () =>
    createFixtureDefinition(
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
  assert.equal(prepareWorkStorage(root.directory, () => true).status, "done");
  const area = path.join(root.directory, ".crdd");
  const direct = path.join(area, "workspaces", "direct");
  const pending = `${direct}.pending`;
  const id = "00000000-0000-4000-8000-000000abcd09";
  const lock = path.join(area, "lock", scopeName("objective", id));
  const queue = fs.readFileSync(path.join(direct, "queue.json"));
  let replaced = false;
  const created = createFixtureDefinition(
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

/** 登録の確定版を照合中に失効しても、表示名や次ページ情報を持ち出さない。 @trace PRL-IT-013 */
test("作業領域の登録照合中に認可が失効すると表示名を返さない", async (t) => {
  for (const kind of ["one", "list"] as const) {
    await t.test(kind, (context) => {
      const { root, target } = fixture(context);
      let checks = 0;
      let revoked = false;
      const access = {
        root: { directory: root },
        principalId: "editor",
        revalidate: () => {
          checks++;
          return !revoked;
        },
      };
      const metadata = target("workspaces", isolated, "workspace.json");
      const open = fs.openSync;
      const interrupt = context.mock.method(
        fs,
        "openSync",
        (...args: Parameters<typeof open>) => {
          const descriptor = open(...args);
          if (args[0] === metadata && checks >= 2) revoked = true;
          return descriptor;
        },
      );
      try {
        const result =
          kind === "one"
            ? observeAuthorizedWorkspaceRegistration(access, isolated)
            : listAuthorizedWorkspaces(access, { limit: 1 });
        assert.equal(result.status, "blocked");
        assert.equal("name" in result || "value" in result, false);
      } finally {
        interrupt.mock.restore();
      }
      assert.equal(revoked, true);
      assert.deepEqual(
        listAuthorizedWorkspaces(
          { ...access, revalidate: () => true },
          { limit: 1 },
        ),
        {
          status: "available",
          value: {
            workspaces: [{ workspaceId: isolated, name: "Isolation" }],
            continuation: isolated,
          },
        },
      );
    });
  }
});

/** 本文照合の後に同じ登録ファイルが書き換わっても、古い表示名は開示しない。 @trace PRL-IT-013 */
test("最後の認可確認で登録名が更新されると古い作業領域名を返さない", async (t) => {
  for (const kind of ["one", "list"] as const) {
    await t.test(kind, (context) => {
      const { root, target } = fixture(context);
      const metadata = target("workspaces", isolated, "workspace.json");
      const before = fs.lstatSync(metadata, { bigint: true });
      const open = fs.openSync;
      let checks = 0;
      let projected = false;
      let updated = false;
      const access = {
        root: { directory: root },
        principalId: "editor",
        revalidate: () => {
          checks++;
          if (projected && !updated) {
            fs.writeFileSync(
              metadata,
              `${JSON.stringify({ name: "Alternate" }, null, 2)}\n`,
            );
            const time = new Date(Number(before.mtimeMs) + 10000);
            fs.utimesSync(metadata, time, time);
            updated = true;
          }
          return true;
        },
      };
      const observed = context.mock.method(
        fs,
        "openSync",
        (...args: Parameters<typeof open>) => {
          const descriptor = open(...args);
          if (args[0] === metadata && checks >= 3) projected = true;
          return descriptor;
        },
      );
      try {
        const result =
          kind === "one"
            ? observeAuthorizedWorkspaceRegistration(access, isolated)
            : listAuthorizedWorkspaces(access, { limit: 1 });
        assert.equal(result.status, "blocked");
        assert.equal("name" in result || "value" in result, false);
      } finally {
        observed.mock.restore();
      }
      assert.equal(updated, true);
      const after = fs.lstatSync(metadata, { bigint: true });
      assert.equal(after.ino, before.ino);
      assert.equal(after.size, before.size);
      const confirmed = observeAuthorizedWorkspaceRegistration(
        { ...access, revalidate: () => true },
        isolated,
      );
      assert.equal(confirmed.status, "available");
      assert.equal(confirmed.name, "Alternate");
    });
  }
});

/** 空一覧を返す直前に初回準備が確定すれば、現行の登録を読み直す。 @trace PRL-IT-013 */
test("最後の認可確認で初回準備が済むと空の作業領域一覧を返さない", (t) => {
  const { path: root, cleanup } = createRepositoryTestDirectory(
    "first-workspace-list-",
  );
  t.after(cleanup);
  let checks = 0;
  let preparation: ReturnType<typeof prepareWorkStorage> | undefined;
  const result = listAuthorizedWorkspaces(
    {
      root: { directory: root },
      principalId: "editor",
      revalidate: () => {
        if (++checks === 3) preparation = prepareWorkStorage(root, () => true);
        return true;
      },
    },
    { limit: 10 },
  );
  assert.equal(preparation?.status, "done");
  assert.deepEqual(result, {
    status: "available",
    value: {
      workspaces: [{ workspaceId: "direct", name: "Direct" }],
      continuation: null,
    },
  });
});

test("準備前の一覧はDirectだけを返して書かず、最初の独立登録だけで定義なしに保存を準備する", (t) => {
  const fixture = createRepositoryTestDirectory("work-first-workspace-");
  t.after(fixture.cleanup);
  const root = { directory: fixture.path };
  const area = path.join(root.directory, ".crdd");
  const access = { root, principalId: "owner", revalidate: () => true };
  assert.deepEqual(listAuthorizedWorkspaces(access, { limit: 20 }), {
    status: "available",
    value: {
      workspaces: [{ workspaceId: "direct", name: "Direct" }],
      continuation: null,
    },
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
    value: {
      workspaces: [{ workspaceId: "direct", name: "Direct" }],
      continuation: null,
    },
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

/** 初回ロック内で準備した実体だけに独立作業領域を登録する。 @trace PRL-IT-013 */
test("初回作業領域の準備後に保存先が差し替わるとGitを発行しない", (t) => {
  const { path: root, cleanup } = createRepositoryTestDirectory(
    "first-workspace-replaced-",
  );
  t.after(cleanup);
  const exemplar = fixture(t);
  const area = path.join(root, ".crdd");
  const moved = path.join(root, "original");
  const replacement = path.join(root, "00000000-0000-4000-8000-000000cdef10");
  fs.cpSync(exemplar.target(), replacement, { recursive: true });
  // Gitを呼べる別の保存先にするため、試験用に登録済みのIsolationだけを別名に退避する。
  fs.renameSync(
    path.join(replacement, "workspaces", isolated),
    path.join(root, "unrelated-workspace"),
  );
  const preparationLock = path.join(area, "lock", workPreparationLockName);
  const remove = fs.rmSync;
  let swapped = false;
  let effects = 0;
  const replace = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      remove(...args);
      if (args[0] === preparationLock) {
        fs.renameSync(area, moved);
        fs.renameSync(replacement, area);
        swapped = true;
      }
    },
  );
  try {
    assert.deepEqual(
      createAuthorizedWorkWorkspace(
        root,
        isolated,
        "最初の作業領域",
        () => true,
        () => {
          effects++;
          return { status: "blocked", effectIssued: false };
        },
        { principalId: "owner", prepareDirectory: () => true },
      ),
      { status: "unconfirmed", started: false },
    );
  } finally {
    replace.mock.restore();
  }
  assert.equal(swapped, true);
  assert.equal(effects, 0);
  assert.ok(
    fs.existsSync(path.join(moved, "workspaces", "direct", "queue.json")),
  );
  assert.equal(fs.existsSync(path.join(area, "workspaces", isolated)), false);
  assert.deepEqual(fs.readdirSync(path.join(area, "lock")), []);
});

/** 最後の認可確認で親が変わっても、元の登録結果は成功として開示しない。 @trace PRL-IT-013 */
test("作業領域作成の最終認可確認で親が差し替わると成功を返さない", (t) => {
  const { root, target } = fixture(t);
  const workspaceId = "22345678-0000-4000-8000-000000000001";
  const workspaces = target("workspaces");
  const original = target("workspaces-original");
  const queue = target("workspaces", workspaceId, "queue.json");
  const dispatch = target("lock", scopeName("dispatch", workspaceId));
  const open = fs.openSync;
  let finalRead = false;
  let swapped = false;
  let effects = 0;
  const observed = t.mock.method(
    fs,
    "openSync",
    (...args: Parameters<typeof open>) => {
      const descriptor = open(...args);
      if (args[0] === queue && args[1] === "r" && !fs.existsSync(dispatch))
        finalRead = true;
      return descriptor;
    },
  );
  try {
    assert.deepEqual(
      createAuthorizedWorkWorkspace(
        root,
        workspaceId,
        "新しい作業領域",
        () => {
          if (finalRead && !swapped) {
            fs.renameSync(workspaces, original);
            fs.mkdirSync(workspaces);
            swapped = true;
          }
          return true;
        },
        () => {
          effects++;
          fs.mkdirSync(target("workspaces", workspaceId, "worktree"));
          return { status: "completed", effectIssued: true };
        },
      ),
      { status: "unconfirmed", started: true },
    );
  } finally {
    observed.mock.restore();
  }
  assert.equal(swapped, true);
  assert.equal(effects, 1);
  assert.deepEqual(fs.readdirSync(workspaces), []);
  assert.deepEqual(
    JSON.parse(
      fs.readFileSync(path.join(original, workspaceId, "queue.json"), "utf8"),
    ),
    [],
  );
  assert.ok(fs.existsSync(path.join(original, workspaceId, "worktree")));
  assert.deepEqual(fs.readdirSync(target("lock")), []);
});

test("登録の排他を取得する間にDirectが失われると独立作業領域を作らない", (t) => {
  const fixture = createRepositoryTestDirectory("work-first-workspace-");
  t.after(fixture.cleanup);
  const directory = fixture.path;
  assert.equal(prepareWorkStorage(directory, () => true).status, "done");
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
        writeRecoveryRecordName(result.recoveryId, {}),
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

test("定義の作成ロックの競合は既存定義の拒否と区別し、何も保存しない", (t) => {
  const { root, target } = fixture(t);
  const id = "00000000-0000-4000-8000-000000cdef01";
  const name = scopeName("task", id);
  const occupied = acquireLock({
    directory: target("lock"),
    name,
    identity: "fixture-definition-owner",
  });
  assert.equal(occupied.status, "acquired");
  const taskFile = target("works", "tasks", `${id}.json`);
  const queueFile = target("workspaces", "direct", "queue.json");
  const before = fs.readFileSync(queueFile);
  const input = {
    kind: "task",
    id,
    objectiveId: null,
    definition: taskDefinition,
  };
  try {
    assert.deepEqual(createTestDefinition(root, input), {
      status: "blocked",
      reason: "lock_contended",
    });
    assert.equal(fs.existsSync(taskFile), false);
    assert.equal(fs.existsSync(`${taskFile}.pending`), false);
    assert.deepEqual(fs.readdirSync(target("recovery")), []);
    assert.deepEqual(fs.readFileSync(queueFile), before);
    assert.equal(occupied.lock.assertLive(), true);
  } finally {
    assert.equal(occupied.lock.release(), true);
  }
  assert.deepEqual(createTestDefinition(root, input), {
    status: "created",
    id,
  });
  assert.deepEqual(createTestDefinition(root, input), {
    status: "blocked",
    reason: "already_exists",
  });
});

test("置換の成否が不明な定義は、回復記録を確定してから対象ロックを解放する", (t) => {
  for (const mode of [
    "released",
    "record_unconfirmed",
    "unlock_unconfirmed",
    "record_replaced_on_release",
  ] as const) {
    const { root, target } = fixture(t);
    const id = "00000000-0000-4000-8000-000000abcd1f";
    const file = target("works", "tasks", `${id}.json`);
    const lock = target("lock", scopeName("task", id));
    const recovery = target("recovery");
    const rename = fs.renameSync;
    const remove = fs.rmSync;
    let publishedBeforeUnlock = false;
    let targetRename = false;
    let recoveryWrites = 0;
    let replaced: { path: string; bytes: Buffer } | undefined;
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
          const saved = fs
            .readdirSync(recovery)
            .find((name) =>
              /^work-write\.t-.*\.[a-f0-9]{64}\.json$/u.test(name),
            );
          publishedBeforeUnlock = saved !== undefined;
          if (mode === "record_replaced_on_release" && saved) {
            const path = target("recovery", saved);
            const original = JSON.parse(fs.readFileSync(path, "utf8"));
            const bytes = encodeRecord({
              ...original,
              source: {
                ...original.source,
                id: "00000000-0000-4000-8000-000000cdef03",
              },
            });
            fs.writeFileSync(path, bytes);
            replaced = { path, bytes };
          }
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
        { definition: { instruction: "置換結果が未確認" } },
        () => true,
      );
      assert.equal(result.status, "unconfirmed");
      assert.equal(targetRename, true);
      assert.equal(fs.existsSync(`${file}.pending`), false);
      assert.equal(
        fs.existsSync(lock),
        mode === "record_unconfirmed" || mode === "unlock_unconfirmed",
      );
      assert.equal(publishedBeforeUnlock, mode !== "record_unconfirmed");
      assert.match(fs.readFileSync(file, "utf8"), /置換結果が未確認/u);
      if (mode === "record_replaced_on_release") {
        assert.ok(replaced);
        assert.deepEqual(fs.readFileSync(replaced.path), replaced.bytes);
        assert.equal("recoveryId" in result, false);
      }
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
  const id = "00000000-0000-4000-8000-000000cdef0d";
  const taskId = "00000000-0000-4000-8000-000000cdef0c";
  const input = {
    kind: "task",
    id: taskId,
    objectiveId: id,
    definition: taskDefinition,
    requires: ["00000000-0000-4000-8000-000000abcd1f"],
  };
  const graph = target("works", "objectives", `${id}.json`);
  assert.equal(
    createTestDefinition(root, {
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
      createTestDefinition(root, {
        kind: "task",
        id: "00000000-0000-4000-8000-000000abcd1d",
        objectiveId: id,
        definition: taskDefinition,
      }),
      { status: "created", id: "00000000-0000-4000-8000-000000abcd1d" },
    );
    assert.deepEqual(createTestDefinition(root, input), {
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
  assert.deepEqual(createTestDefinition(root, input), {
    status: "created",
    id: taskId,
  });
  assert.deepEqual(fs.readdirSync(target("lock")), []);
});

test("依存追加の参照ロックを解放できないと元のロックを回復記録へ結ぶ", (t) => {
  const { root, target } = fixture(t);
  const id = "00000000-0000-4000-8000-000000cdef0d";
  const taskId = "00000000-0000-4000-8000-000000cdef0c";
  assert.equal(
    createTestDefinition(root, {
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
    const result = createFixtureDefinition(
      { root: rootAccess, principalId: "work-editor", revalidate: () => true },
      {
        kind: "task",
        id: taskId,
        objectiveId: id,
        definition: taskDefinition,
        requires: ["00000000-0000-4000-8000-000000abcd1f"],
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
  const id = "00000000-0000-4000-8000-000000abcd1f";
  const attempt = {
    id: "attempt-one",
    origin: "task",
    workspaceId: isolated,
    requester: { kind: "local", principalId: "test-work-owner" },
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
    (malformed) => registerFixtureDecision(access, malformed, untrusted),
  );
  assert.deepEqual(fs.readdirSync(target("works", "decisions")), []);
  assert.deepEqual(fs.readdirSync(target("lock")), []);
  assert.deepEqual(
    [fs.readFileSync(taskFile), fs.readFileSync(queueFile)],
    beforeMalformedRequest,
  );
  writeTask({ ...attempt, origin: "objective", coordination: first });
  assert.deepEqual(registerFixtureDecision(access, input), {
    status: "blocked",
    reason: "decision_basis_unavailable",
  });
  writeTask(attempt);
  assert.deepEqual(
    registerFixtureDecision(access, {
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
    assert.deepEqual(registerFixtureDecision(access, input), {
      status: "blocked",
      reason: "lock_contended",
    });
    assert.deepEqual(fs.readdirSync(target("works", "decisions")), []);
  } finally {
    assert.equal(lock.lock.release(), true);
  }
  const saved = registerFixtureDecision(access, input);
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
  // 判断の照会は判断を求めた本人に限らず、リポジトリの読取り権限者に開く（D-R7）。
  assert.deepEqual(
    readAuthorizedWorkDecision(
      { ...access, principalId: "unrelated-editor" },
      decision.id,
      "display",
    ),
    { status: "available", decision },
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
      { ...answer, extraProperty: true },
      Object.defineProperty({ ...answer }, "comment", { get: untrusted }),
      new Proxy(answer, traps),
    ],
    (malformed) => answerFixtureDecision(access, decision.id, malformed),
  );
  assert.deepEqual(fs.readdirSync(target("works", "decisions")), [
    `${decision.id}.json`,
  ]);
  assert.deepEqual(fs.readFileSync(judgmentFile), beforeMalformedAnswer);
  assert.deepEqual(fs.readFileSync(sameTask), taskBefore);
  assert.deepEqual(fs.readFileSync(sameQueue), queueBefore);
  assert.deepEqual(fs.readdirSync(target("lock")), []);
  assert.deepEqual(
    answerFixtureDecision(access, decision.id, {
      ...answer,
      selectedOption: "accept",
    }),
    {
      status: "blocked",
      reason: "invalid_input",
    },
  );
  // 回答・閉鎖は判断を求めた本人以外の書込み権限者も行える（D-R7）。判断を求めた本人の記録は変えない。
  const answered = answerFixtureDecision(another, decision.id, answer);
  assert.equal(answered.status, "saved");
  assert.equal(answered.decision.status, "answered");
  assert.equal(answered.decision.respondentPrincipalId, "work-editor");
  assert.deepEqual(
    answerFixtureDecision(access, decision.id, answer),
    answered,
  );
  assert.deepEqual(
    answerFixtureDecision(access, decision.id, {
      ...answer,
      selectedOption: "cancel",
    }),
    {
      status: "blocked",
      reason: "decision_already_resolved",
    },
  );
  assert.equal(observeOpenWorkDecision(root, input.target), "open");
  const closed = closeFixtureDecision(another, decision.id, "不要になった");
  assert.equal(closed.status, "saved");
  assert.equal(closed.decision.status, "closed");
  assert.deepEqual(closed.decision.answer, answered.decision.answer);
  assert.deepEqual(
    closeFixtureDecision(access, decision.id, "不要になった"),
    closed,
  );
  assert.deepEqual(answerFixtureDecision(access, decision.id, answer), {
    status: "blocked",
    reason: "decision_already_resolved",
  });
  assert.equal(observeOpenWorkDecision(root, input.target), "none");
  assert.deepEqual(fs.readFileSync(sameTask), taskBefore);
  assert.deepEqual(fs.readFileSync(sameQueue), queueBefore);
  // 他人が求めた判断が残っていても、書込み権限者が閉じて定義を削除できる（削除が詰まらない）。
  assert.deepEqual(deleteAuthorizedWorkDefinition(another, "task", id), {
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
    taskId: "00000000-0000-4000-8000-000000abcd1f",
    attemptId: "attempt-one",
    workspaceId: "direct",
  };
  assert.equal(
    admitFixtureWork(
      root,
      { requester: testRequester, kind: "task", ...pair },
      () => true,
    ).status,
    "queued",
  );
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
  const firstDecision = registerFixtureDecision(access, input);
  assert.equal(firstDecision.status, "created");
  const initial = firstDecision.decision.continuation;
  assert.ok(initial);
  assert.equal(
    initial.launchGeneration,
    firstLaunch.launch.reference.generation,
  );
  const applyResume = (id: string) => {
    assert.equal(
      answerFixtureDecision(access, id, {
        selectedOption: "resume",
        comment: null,
      }).status,
      "saved",
    );
    const applied = applyFixtureDecision(access, id);
    assert.equal(applied.status, "applied");
    assert.deepEqual(applyFixtureDecision(access, id), applied);
    assert.equal(
      closeFixtureDecision(access, id, "適用を確認").status,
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
  const secondDecision = registerFixtureDecision(access, input);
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
  const thirdDecision = registerFixtureDecision(access, input);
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
      taskId: "00000000-0000-4000-8000-000000abcd1f",
      attemptId: "attempt-one",
      workspaceId: "direct",
    };
    assert.equal(
      admitFixtureWork(
        root,
        { requester: testRequester, kind: "task", ...pair },
        () => true,
      ).status,
      "queued",
    );
    const launch = await prepareWorkHandoff(root, "direct");
    assert.equal(launch.status, "prepared");
    assert.equal(
      launch.settle({ cleanup: "confirmed", outcome: "paused" }).status,
      "settled",
    );
    const saved = registerFixtureDecision(access, {
      kind: "continuation",
      target: { kind: "task", id: pair.taskId },
      basis: { taskId: pair.taskId, attemptId: pair.attemptId },
      question: "停止した試行を処置しますか",
    });
    assert.equal(saved.status, "created");
    const id = saved.decision.id;
    assert.equal(applyFixtureDecision(access, id).status, "blocked");
    const answered = answerFixtureDecision(access, id, {
      selectedOption: option,
      comment: "元の回答",
    });
    assert.equal(answered.status, "saved");
    // 適用は判断を求めた本人（work-editor）以外の書込み権限者も行える（D-R7）。
    const applier = { ...access, principalId: "other-editor" };
    assert.deepEqual(
      applyFixtureDecision(applier, id, undefined, undefined, {
        kind: "local",
        principalId: "work-editor",
      }),
      { status: "blocked", reason: "not_authorized" },
    );
    const file = target("works", "decisions", `${id}.json`);
    const queue = target("workspaces", "direct", "queue.json");
    const task = target(
      "works",
      "tasks",
      "00000000-0000-4000-8000-000000abcd1f.json",
    );
    const affected = [file, task, queue];
    const beforeContended = affected.map((name) => fs.readFileSync(name));
    const lock = acquireLock({
      directory: target("lock"),
      name: scopeName("task", pair.taskId),
      identity: "test-continuation-owner",
    });
    assert.equal(lock.status, "acquired");
    try {
      assert.deepEqual(applyFixtureDecision(access, id), {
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
    const replicaTask = replica.target(
      "works",
      "tasks",
      "00000000-0000-4000-8000-000000abcd1f.json",
    );
    fs.copyFileSync(
      target("works", "tasks", "00000000-0000-4000-8000-000000abcd1f.json"),
      replicaTask,
    );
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
    let result: ReturnType<typeof applyFixtureDecision>;
    try {
      result = applyFixtureDecision(applier, id);
    } finally {
      switchRoot.mock.restore();
      access.root.directory = root;
    }
    assert.deepEqual(fs.readFileSync(replicaTask), replicaBefore);
    assert.deepEqual(replica.read("workspaces", "direct", "queue.json"), []);
    assert.equal(result.status, "applied");
    assert.deepEqual(result.decision.answer, answered.decision.answer);
    const observation = readWorkAttemptState(
      access,
      pair.taskId,
      pair.attemptId,
    );
    assert.equal(observation.status, "available");
    assert.equal(
      observation.value.state,
      option === "resume" ? "accepted" : "terminal",
    );
    assert.deepEqual(result.decision.appliedBy, {
      kind: "local",
      principalId: "other-editor",
    });
    // 再開では、起動済みの停止試行の開始者を適用者へ置き換える。取消では開始者を変えない。
    const savedTask = JSON.parse(fs.readFileSync(task, "utf8"));
    assert.deepEqual(
      savedTask.attempts.find(
        (entry: { id: string }) => entry.id === pair.attemptId,
      ).requester,
      option === "resume"
        ? { kind: "local", principalId: "other-editor" }
        : testRequester,
    );
    const before = affected.map((name) => fs.readFileSync(name));
    assert.deepEqual(applyFixtureDecision(access, id), result);
    assert.deepEqual(
      affected.map((name) => fs.readFileSync(name)),
      before,
    );
    assert.equal(observeOpenWorkDecision(root, saved.decision.target), "open");
    const closed = closeFixtureDecision(access, id, "判断を終了");
    assert.equal(closed.status, "saved");
    assert.equal(closed.decision.status, "closed");
    assert.equal(closed.decision.applicationId, result.decision.applicationId);
    assert.equal(closed.decision.appliedAt, result.decision.appliedAt);
  }
});

/** 送達後の完了・通知と開示は、入口の認可と保存先を引き継ぐ。 @trace PRL-IT-014 */
test("継続判断の送達結果は元の保存先・認可を確認した場合だけ開示する", async (t) => {
  for (const phase of [
    "decision-store",
    "decision-answer",
    "notification",
  ] as const) {
    await t.test(phase, async (context) => {
      const { root, target } = fixture(context);
      let authorized = true;
      const access = {
        root: { directory: root },
        principalId: "editor",
        revalidate: () => authorized,
      };
      const pair = {
        taskId: "00000000-0000-4000-8000-000000abcd1f",
        attemptId: "attempt-one",
        workspaceId: "direct",
      };
      assert.equal(
        admitFixtureWork(
          root,
          { requester: testRequester, kind: "task", ...pair },
          () => true,
        ).status,
        "queued",
      );
      const launch = await prepareWorkHandoff(root, "direct");
      assert.equal(launch.status, "prepared");
      assert.equal(
        launch.settle({ cleanup: "confirmed", outcome: "paused" }).status,
        "settled",
      );
      const record = registerFixtureDecision(access, {
        kind: "continuation",
        target: { kind: "task", id: pair.taskId },
        basis: { taskId: pair.taskId, attemptId: pair.attemptId },
        question: "継続しますか",
      });
      assert.equal(record.status, "created");
      const decisionId = record.decision.id;
      assert.equal(
        answerFixtureDecision(access, decisionId, {
          selectedOption: "resume",
          comment: null,
        }).status,
        "saved",
      );
      const directory = target("works", "decisions");
      const original = target("works", "decisions-original");
      const decisionFile = `${decisionId}.json`;
      const queue = target("workspaces", "direct", "queue.json");
      let swapped = false;
      let changedAnswer: Buffer | undefined;
      let notifications = 0;
      const rename = fs.renameSync;
      const replace = context.mock.method(
        fs,
        "renameSync",
        (from: fs.PathLike, to: fs.PathLike) => {
          rename(from, to);
          if (!swapped && phase === "decision-store" && to === queue) {
            rename(directory, original);
            fs.cpSync(original, directory, { recursive: true });
            swapped = true;
          }
          if (!changedAnswer && phase === "decision-answer" && to === queue) {
            const file = path.join(directory, decisionFile);
            const saved = JSON.parse(fs.readFileSync(file, "utf8"));
            changedAnswer = Buffer.from(
              `${JSON.stringify(
                {
                  ...saved,
                  answer: { ...saved.answer, selectedOption: "cancel" },
                },
                null,
                2,
              )}\n`,
            );
            fs.writeFileSync(file, changedAnswer);
          }
        },
      );
      try {
        const result = applyFixtureDecision(access, decisionId, () => true, {
          canQueue: true,
          onQueued() {
            notifications++;
            if (phase === "notification") authorized = false;
          },
        });
        if (phase === "decision-answer") {
          assert.ok(changedAnswer);
          assert.deepEqual(result, {
            status: "unconfirmed",
            decisionId,
            applicationId: JSON.parse(changedAnswer.toString()).applicationId,
          });
        } else assert.deepEqual(result, { status: "unconfirmed" });
      } finally {
        replace.mock.restore();
      }
      assert.equal(swapped, phase === "decision-store");
      assert.deepEqual(JSON.parse(fs.readFileSync(queue, "utf8")), [
        { taskId: pair.taskId, attemptId: pair.attemptId },
      ]);
      assert.equal(notifications, phase === "notification" ? 1 : 0);
      if (phase === "decision-store") {
        assert.deepEqual(
          fs.readFileSync(path.join(directory, decisionFile)),
          fs.readFileSync(path.join(original, decisionFile)),
        );
        assert.equal(
          JSON.parse(fs.readFileSync(path.join(original, decisionFile), "utf8"))
            .status,
          "applying",
        );
      } else if (phase === "decision-answer") {
        assert.ok(changedAnswer);
        assert.deepEqual(
          fs.readFileSync(path.join(directory, decisionFile)),
          changedAnswer,
        );
        assert.equal(JSON.parse(changedAnswer.toString()).status, "applying");
      } else {
        authorized = true;
        const saved = readAuthorizedWorkDecision(access, decisionId, "display");
        assert.equal(saved.status, "available");
        assert.equal(saved.decision.status, "applied");
      }
    });
  }
});

/** 同じ内容のWorkspaceでも、元の実体を失った要求から効果を継続しない。 @trace PRL-IT-014 */
test("継続判断は本文確認から適用と通知まで元のWorkspaceに限る", async (t) => {
  for (const phase of [
    "inspection",
    "application",
    "queue",
    "notification",
  ] as const) {
    await t.test(phase, async (context) => {
      const { root, target } = fixture(context);
      const access = {
        root: { directory: root },
        principalId: "editor",
        revalidate: () => true,
      };
      const pair = {
        taskId: "00000000-0000-4000-8000-000000abcd1f",
        attemptId: "attempt-one",
        workspaceId: "direct",
      };
      assert.equal(
        admitFixtureWork(
          root,
          { requester: testRequester, kind: "task", ...pair },
          () => true,
        ).status,
        "queued",
      );
      const launch = await prepareWorkHandoff(root, "direct");
      assert.equal(launch.status, "prepared");
      assert.equal(
        launch.settle({ cleanup: "confirmed", outcome: "paused" }).status,
        "settled",
      );
      const record = registerFixtureDecision(access, {
        kind: "continuation",
        target: { kind: "task", id: pair.taskId },
        basis: { taskId: pair.taskId, attemptId: pair.attemptId },
        question: "継続しますか",
      });
      assert.equal(record.status, "created");
      const id = record.decision.id;
      const answered = answerFixtureDecision(access, id, {
        selectedOption: "resume",
        comment: null,
      });
      assert.equal(answered.status, "saved");
      const decision = target("works", "decisions", `${id}.json`);
      const originalDecision = fs.readFileSync(decision);
      const workspace = target("workspaces", "direct");
      const parked = target("workspaces", "direct-original");
      const queue = path.join(workspace, "queue.json");
      const task = target("works", "tasks", `${pair.taskId}.json`);
      const originalTask = fs.readFileSync(task);
      let originalQueue: Buffer | undefined;
      let notifications = 0;
      const rename = fs.renameSync;
      const replace = () => {
        if (originalQueue) return;
        originalQueue = fs.readFileSync(queue);
        rename(workspace, parked);
        fs.cpSync(parked, workspace, { recursive: true });
      };
      const fault = context.mock.method(
        fs,
        "renameSync",
        (from: fs.PathLike, to: fs.PathLike) => {
          rename(from, to);
          if (
            (phase === "application" && to === decision) ||
            (phase === "queue" && to === queue)
          )
            replace();
        },
      );
      try {
        assert.deepEqual(
          applyFixtureDecision(
            access,
            id,
            () => {
              if (phase === "inspection") replace();
              return true;
            },
            {
              canQueue: true,
              onQueued() {
                notifications++;
                if (phase === "notification") replace();
              },
            },
          ),
          phase === "inspection"
            ? { status: "blocked", reason: "storage_unavailable" }
            : { status: "unconfirmed" },
        );
      } finally {
        fault.mock.restore();
      }
      assert.ok(originalQueue);
      assert.deepEqual(fs.readFileSync(queue), originalQueue);
      assert.deepEqual(
        fs.readFileSync(path.join(parked, "queue.json")),
        originalQueue,
      );
      assert.equal(notifications, phase === "notification" ? 1 : 0);
      if (phase === "inspection")
        assert.deepEqual(fs.readFileSync(decision), originalDecision);
      else {
        const saved = JSON.parse(fs.readFileSync(decision, "utf8"));
        assert.equal(
          saved.status,
          phase === "notification" ? "applied" : "applying",
        );
        assert.equal(typeof saved.applicationId, "string");
      }
      if (phase === "inspection" || phase === "application") {
        assert.deepEqual(fs.readFileSync(task), originalTask);
        assert.deepEqual(JSON.parse(originalQueue.toString()), []);
      } else
        assert.deepEqual(JSON.parse(originalQueue.toString()), [
          { taskId: pair.taskId, attemptId: pair.attemptId },
        ]);
      assert.deepEqual(fs.readdirSync(target("lock")), []);
    });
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
    taskId: "00000000-0000-4000-8000-000000abcd1f",
    attemptId: "attempt-one",
    workspaceId: "direct",
  };
  assert.equal(
    admitFixtureWork(
      root,
      { requester: testRequester, kind: "task", ...pair },
      () => true,
    ).status,
    "queued",
  );
  const launch = await prepareWorkHandoff(root, "direct");
  assert.equal(launch.status, "prepared");
  assert.equal(
    launch.settle({ cleanup: "confirmed", outcome: "paused" }).status,
    "settled",
  );
  const saved = registerFixtureDecision(access, {
    kind: "continuation",
    target: { kind: "task", id: pair.taskId },
    basis: { taskId: pair.taskId, attemptId: pair.attemptId },
    question: "元の試行を再開しますか",
  });
  assert.equal(saved.status, "created");
  const id = saved.decision.id;
  assert.equal(
    answerFixtureDecision(access, id, {
      selectedOption: "resume",
      comment: null,
    }).status,
    "saved",
  );
  const file = target("works", "decisions", `${id}.json`);
  const task = target(
    "works",
    "tasks",
    "00000000-0000-4000-8000-000000abcd1f.json",
  );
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
    const first = applyFixtureDecision(access, id);
    assert.equal(first.status, "unconfirmed");
    assert.ok("applicationId" in first && first.applicationId);
    assert.deepEqual(applyFixtureDecision(access, id), first);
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
    taskId: "00000000-0000-4000-8000-000000abcd1f",
    attemptId: "attempt-one",
    workspaceId: "direct",
  };
  assert.equal(
    admitFixtureWork(
      root,
      { requester: testRequester, kind: "task", ...pair },
      () => true,
    ).status,
    "queued",
  );
  const launch = await prepareWorkHandoff(root, "direct");
  assert.equal(launch.status, "prepared");
  assert.equal(
    launch.settle({ cleanup: "confirmed", outcome: "paused" }).status,
    "settled",
  );
  const saved = registerFixtureDecision(access, {
    kind: "continuation",
    target: { kind: "task", id: pair.taskId },
    basis: { taskId: pair.taskId, attemptId: pair.attemptId },
    question: "停止した試行を再開しますか",
  });
  assert.equal(saved.status, "created");
  const id = saved.decision.id;
  assert.equal(
    answerFixtureDecision(access, id, {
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
  let original: ReturnType<typeof applyFixtureDecision>;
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
    const result = applyFixtureDecision(access, id);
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
    const task = target(
      "works",
      "tasks",
      "00000000-0000-4000-8000-000000abcd1f.json",
    );
    const before = [
      fs.readFileSync(task),
      fs.readFileSync(queue),
      fs.readFileSync(`${queue}.pending`),
    ];
    const otherRecord = path.join(
      target("recovery"),
      `work-write.t-${randomUUID()}.bad.json`,
    );
    fs.writeFileSync(otherRecord, "別Taskの不正な記録名", { flag: "wx" });
    assert.deepEqual(applyFixtureDecision(access, id), result);
    assert.equal(fs.readFileSync(otherRecord, "utf8"), "別Taskの不正な記録名");
    const recordFile = target("recovery", `${result.recoveryId}.json`);
    const recordBytes = fs.readFileSync(recordFile);
    assert.deepEqual(
      observeRecoveryReadRevocation(
        t,
        recordFile,
        () => applyFixtureDecision(access, id),
        (current) => {
          allowed = current;
        },
      ),
      { status: "unconfirmed" },
    );
    assert.deepEqual(fs.readFileSync(recordFile), recordBytes);
    allowed = false;
    assert.deepEqual(applyFixtureDecision(access, id), {
      status: "blocked",
      reason: "not_authorized",
    });
    allowed = true;
    assert.equal(
      closeFixtureDecision(access, id, "まだ閉じない").status,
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
  assert.deepEqual(applyFixtureDecision(access, id), original);
  assert.deepEqual(
    applyFixtureDecision(access, id, undefined, {
      canQueue: false,
      onQueued: () => assert.fail("unconfirmed re-entry cannot notify"),
    }),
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
    assert.equal(
      admitFixtureWork(root, objective, () => true).status,
      "queued",
    );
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
      {
        ...body,
        basis: { ...first, taskId: "00000000-0000-4000-8000-000000abcd1b" },
      },
    ]) {
      assert.deepEqual(registerFixtureDecision(access, invalid), {
        status: "blocked",
        reason: "invalid_input",
      });
    }
    assert.deepEqual(fs.readdirSync(decisions), beforeDecisions);
    const stored = registerFixtureDecision(access, body);
    assert.equal(stored.status, "created");
    assert.deepEqual(stored.decision.continuation, {
      workspaceId: "direct",
      coordination: { objectiveId: id, first },
      launchGeneration: launch.launch.reference.generation,
    });
    assert.equal(
      answerFixtureDecision(access, stored.decision.id, {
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
      const staleCancellation = registerFixtureDecision(access, body);
      assert.equal(staleCancellation.status, "created");
      assert.equal(
        answerFixtureDecision(access, staleCancellation.decision.id, {
          selectedOption: "cancel",
          comment: null,
        }).status,
        "saved",
      );
      const manual = resumePausedObjectiveTail(
        access,
        { objectiveId: id, workspaceId: "direct", first },
        first,
        launch.launch.reference.generation,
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
      assert.deepEqual(applyFixtureDecision(access, stored.decision.id), {
        status: "blocked",
        reason: "decision_basis_unavailable",
      });
      assert.deepEqual(
        applyFixtureDecision(access, staleCancellation.decision.id),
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
      const result = applyFixtureDecision(
        access,
        stored.decision.id,
        undefined,
        { canQueue: true, onQueued: (receipt) => scheduled.push(receipt) },
      );
      const observed = readWorkAttemptState(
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
        // 起動済みの停止試行とObjectiveの開始者を、適用者（受付者とは別の利用者）へ置き換える（D-R7）。
        const applier = { kind: "local", principalId: access.principalId };
        assert.notDeepEqual(applier, objective.requester);
        assert.deepEqual(
          (
            read("works", "tasks", `${first.taskId}.json`) as {
              attempts: { id: string; requester: unknown }[];
            }
          ).attempts.find((entry) => entry.id === first.attemptId)?.requester,
          applier,
        );
        assert.deepEqual(
          (read("works", "objectives", `${id}.json`) as { requester: unknown })
            .requester,
          applier,
        );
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
          applyFixtureDecision(access, stored.decision.id),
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
        applyFixtureDecision(access, stored.decision.id),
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
    assert.equal(
      admitFixtureWork(root, objective, () => true).status,
      "queued",
    );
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
    const waiting = {
      taskId: "00000000-0000-4000-8000-000000abcd1f",
      attemptId: "waiting-attempt",
    };
    assert.equal(
      admitFixtureWork(
        root,
        {
          requester: testRequester,
          kind: "task",
          ...waiting,
          workspaceId: "direct",
        },
        () => true,
      ).status,
      "queued",
    );
    const created = registerFixtureDecision(access, {
      kind: "continuation",
      target: { kind: "task", id: first.taskId },
      basis: first,
      question: "元の末尾試行を取り消しますか",
    });
    assert.equal(created.status, "created");
    const decisionId = created.decision.id;
    assert.equal(
      answerFixtureDecision(access, decisionId, {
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
      assert.deepEqual(applyFixtureDecision(access, decisionId), {
        status: "blocked",
        reason: "workspace_busy",
      });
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
      const rename = fs.renameSync;
      const open = fs.openSync;
      let startedDispatch = 0;
      const decisionFile = target("works", "decisions", `${decisionId}.json`);
      const observe = t.mock.method(
        fs,
        "renameSync",
        (from: fs.PathLike, to: fs.PathLike) => {
          rename(from, to);
          if (to === decisionFile) allowed = false;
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
        assert.deepEqual(applyFixtureDecision(access, decisionId), {
          status: "unconfirmed",
        });
        assert.equal(allowed, false);
        assert.equal(
          JSON.parse(fs.readFileSync(decisionFile, "utf8")).status,
          "applying",
        );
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
      const applied = applyFixtureDecision(access, decisionId);
      const { attempts } = read("works", "tasks", `${first.taskId}.json`) as {
        attempts: { id: string; state: string; outcome: string }[];
      };
      assert.deepEqual(
        attempts.map(({ id, state, outcome }) => ({ id, state, outcome })),
        [{ id: first.attemptId, state: "terminal", outcome: "cancelled" }],
      );
      assert.deepEqual(fs.readFileSync(objectiveFile), before[0]);
      assert.deepEqual(fs.readFileSync(queueFile), before[2]);
      assert.deepEqual(applyFixtureDecision(access, decisionId), applied);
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

test("判断一覧は判断を求めた本人に限らず対象・状態で絞ってから続きの判断IDを返す", (t) => {
  const { root, target, write } = fixture(t);
  const access = {
    root: { directory: root },
    principalId: "work-editor",
    revalidate: () => true,
  };
  const another = { ...access, principalId: "other-editor" };
  const id = "00000000-0000-4000-8000-000000abcd1f";
  const attempt = {
    id: "attempt-one",
    origin: "task",
    workspaceId: isolated,
    requester: { kind: "local", principalId: "test-work-owner" },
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
    registerFixtureDecision(actor, input),
  );
  for (const saved of records) assert.equal(saved.status, "created");
  const [firstRecord, a, b, otherRecord] = records.flatMap((saved) =>
    saved.status === "created" ? [saved.decision] : [],
  );
  assert.ok(firstRecord && a && b && otherRecord);
  const closed = closeFixtureDecision(access, firstRecord.id, "取り下げ");
  assert.equal(closed.status, "saved");
  // 判断の照会はリポジトリの読取り権限者に開く（D-R7）。他人が求めた判断も同じ一覧に入る。
  const [pageOne, pageTwo, pageThree] = [a, b, otherRecord].sort((x, y) =>
    x.id < y.id ? -1 : 1,
  );
  assert.ok(pageOne && pageTwo && pageThree);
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
    status: "available",
    decision: pageOne,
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
      value: { decisions: [pageTwo], continuation: pageTwo.id },
    },
  );
  assert.deepEqual(
    listAuthorizedWorkDecisions(access, { ...query, cursor: pageTwo.id }),
    {
      status: "available",
      value: { decisions: [pageThree], continuation: null },
    },
  );
  assert.deepEqual(listAuthorizedWorkDecisions(another, query), {
    status: "available",
    value: { decisions: [pageOne], continuation: pageOne.id },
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
      target: { kind: "objective", id: "00000000-0000-4000-8000-000000abcd16" },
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
  const id = "00000000-0000-4000-8000-000000abcd1f";
  const attempt = {
    id: "attempt-one",
    origin: "task",
    workspaceId: isolated,
    requester: { kind: "local", principalId: "test-work-owner" },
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
    const first = registerFixtureDecision(access, input);
    assert.equal(first.status, "unconfirmed");
    assert.ok("decisionId" in first && first.decisionId);
    assert.equal(
      readAuthorizedWorkDecision(access, first.decisionId, "display").status,
      "available",
    );
    revokeOnPublish = true;
    assert.deepEqual(registerFixtureDecision(access, input), {
      status: "unconfirmed",
    });
    assert.equal(fs.readdirSync(target("works", "decisions")).length, 2);
  } finally {
    fault.mock.restore();
  }
});

/** 回答の確定後に通知を失っても、同じ判断と回答を照会し、再出版しない。 @trace PRL-IT-014 */
test("判断の出版直後に保存先が差し替わると元の判断IDを返さない", (t) => {
  const { root, target, write } = fixture(t);
  const taskId = "00000000-0000-4000-8000-000000abcd1f";
  const attemptId = "decision-publication";
  write(["works", "tasks", `${taskId}.json`], {
    id: taskId,
    objectiveId: null,
    attempts: [
      {
        id: attemptId,
        origin: "task",
        workspaceId: isolated,
        requester: { kind: "local", principalId: "test-work-owner" },
        launchGeneration: randomUUID(),
        state: "paused",
      },
    ],
  });
  const directory = target("works", "decisions");
  const moved = target("works", "decisions-original");
  const rename = fs.renameSync;
  let saved: string | undefined;
  const replace = t.mock.method(
    fs,
    "renameSync",
    (from: fs.PathLike, to: fs.PathLike) => {
      rename(from, to);
      if (typeof to === "string" && path.dirname(to) === directory) {
        rename(directory, moved);
        fs.mkdirSync(directory);
        saved = path.basename(to);
        throw Error("fixture_moved_decision_store");
      }
    },
  );
  try {
    assert.deepEqual(
      registerFixtureDecision(
        {
          root: { directory: root },
          principalId: "editor",
          revalidate: () => true,
        },
        {
          kind: "continuation",
          target: { kind: "task", id: taskId },
          basis: { taskId, attemptId },
          question: "継続しますか",
        },
        () => true,
      ),
      { status: "unconfirmed" },
    );
  } finally {
    replace.mock.restore();
  }
  assert.ok(saved);
  assert.deepEqual(fs.readdirSync(moved), [saved]);
  assert.deepEqual(fs.readdirSync(directory), []);
  assert.deepEqual(fs.readdirSync(target("lock")), []);
});

/** 確定結果の再取得も現在の本文検査を省略しない。 @trace PRL-IT-014 */
test("閉鎖済みの判断を再送しても検査で禁止された本文を返さない", (t) => {
  const { root, target, write } = fixture(t);
  const taskId = "00000000-0000-4000-8000-000000abcd1f";
  const attemptId = "decision-replay";
  write(["works", "tasks", `${taskId}.json`], {
    id: taskId,
    objectiveId: null,
    attempts: [
      {
        id: attemptId,
        origin: "task",
        workspaceId: isolated,
        requester: { kind: "local", principalId: "test-work-owner" },
        launchGeneration: randomUUID(),
        state: "paused",
      },
    ],
  });
  const access = {
    root: { directory: root },
    principalId: "editor",
    revalidate: () => true,
  };
  const created = registerFixtureDecision(
    access,
    {
      kind: "continuation",
      target: { kind: "task", id: taskId },
      basis: { taskId, attemptId },
      question: "継続しますか",
    },
    () => true,
  );
  assert.equal(created.status, "created");
  const { id } = created.decision;
  const reason = "取り下げ";
  const closed = closeFixtureDecision(
    access,
    id,
    reason,
    () => true,
    () => true,
  );
  assert.equal(closed.status, "saved");
  const file = target("works", "decisions", `${id}.json`);
  const original = fs.readFileSync(file);
  let inspections = 0;
  assert.deepEqual(
    closeFixtureDecision(
      access,
      id,
      reason,
      () => true,
      () => {
        inspections++;
        return false;
      },
    ),
    { status: "blocked", reason: "decision_content_not_permitted" },
  );
  assert.equal(inspections, 1);
  assert.deepEqual(
    closeFixtureDecision(
      access,
      id,
      reason,
      () => true,
      () => true,
    ),
    closed,
  );
  assert.deepEqual(fs.readFileSync(file), original);
  assert.deepEqual(fs.readdirSync(target("lock")), []);
});

/** 解放失敗の参照は認可済みの元の操作にだけ結び付ける。 @trace PRL-IT-014 */
test("判断回答の確定後にロック解放が不明なら現在認可だけで元参照の開示を分ける", async (t) => {
  for (const revoke of [false, true]) {
    await t.test(revoke ? "失効" : "認可維持", (t) => {
      const { root, target, write } = fixture(t);
      const taskId = "00000000-0000-4000-8000-000000abcd1f";
      const attemptId = "answer-lock-release";
      write(["works", "tasks", `${taskId}.json`], {
        id: taskId,
        objectiveId: null,
        attempts: [
          {
            id: attemptId,
            origin: "task",
            workspaceId: isolated,
            requester: { kind: "local", principalId: "test-work-owner" },
            launchGeneration: randomUUID(),
            state: "paused",
          },
        ],
      });
      let authorized = true;
      const access = {
        root: { directory: root },
        principalId: "work-editor",
        revalidate: () => authorized,
      };
      const created = registerFixtureDecision(access, {
        kind: "continuation",
        target: { kind: "task", id: taskId },
        basis: { taskId, attemptId },
        question: "継続しますか",
      });
      assert.equal(created.status, "created");
      const { id } = created.decision;
      const lock = target("lock", scopeName("task", taskId));
      const task = target("works", "tasks", `${taskId}.json`);
      const queue = target("workspaces", isolated, "queue.json");
      const taskBefore = fs.readFileSync(task);
      const queueBefore = fs.readFileSync(queue);
      const remove = fs.rmSync;
      const failRelease = t.mock.method(
        fs,
        "rmSync",
        (...args: Parameters<typeof remove>) => {
          if (args[0] === lock) {
            if (revoke) authorized = false;
            throw Error("fixture_answer_lock_release_unknown");
          }
          return remove(...args);
        },
      );
      try {
        const result = answerFixtureDecision(access, id, {
          selectedOption: "resume",
          comment: null,
        });
        assert.equal(result.status, "unconfirmed");
        if (revoke) {
          assert.deepEqual(result, { status: "unconfirmed" });
        } else {
          assert.equal(result.decisionId, id);
          assert.ok(result.reference);
          assert.equal(result.reference.name, path.basename(lock));
          assert.equal(
            result.reference.generation,
            JSON.parse(fs.readFileSync(lock, "utf8")).generation,
          );
          assert.equal("retained" in result, false);
        }
      } finally {
        failRelease.mock.restore();
      }
      const decision = JSON.parse(
        fs.readFileSync(target("works", "decisions", `${id}.json`), "utf8"),
      );
      assert.equal(decision.status, "answered");
      assert.equal(decision.answer.selectedOption, "resume");
      assert.equal(fs.existsSync(lock), true);
      assert.deepEqual(fs.readFileSync(task), taskBefore);
      assert.deepEqual(fs.readFileSync(queue), queueBefore);
    });
  }
});

/** レビュー上限の調停停止と判断の公開は、別々の確定・保全として扱う。 @trace PRL-IT-014 */
test("レビュー上限の判断は調停だけの確定と内側の解放不明を拒否にしない", async (t) => {
  for (const fault of [
    "decision_collision",
    "different_committed_identity",
    "different_pending",
    "matching_pending",
    "inner_lock_retained",
  ] as const) {
    await t.test(fault, (t) => {
      const { root, target, write, read } = fixture(t);
      const { objectiveId, workspaceId } = objective;
      const { taskId, attemptId } = first;
      const launchGeneration = randomUUID();
      const id = randomUUID();
      const requestedAt = "2026-01-01T00:00:00.000Z";
      const principalId = "work-editor";
      const selection = {
        provider: "codex",
        modelIdentifier: "fixture-model",
        identifierKind: "exact",
        reasoningEffort: "medium",
        purpose: "task",
        catalogIdentity: "a".repeat(64),
        configIdentity: "b".repeat(64),
        workType: null,
        source: "role_default",
      } as const;
      const message = "確認条件が残っています";
      write(["works", "objectives", `${objectiveId}.json`], {
        id: objectiveId,
        taskIds: [taskId, later.taskId],
        state: "running",
        requester: { kind: "local", principalId: "test-work-owner" },
        workspaceId,
        first,
      });
      write(["works", "tasks", `${taskId}.json`], {
        id: taskId,
        objectiveId,
        attempts: [
          {
            id: attemptId,
            origin: "objective",
            workspaceId,
            requester: { kind: "local", principalId: "test-work-owner" },
            coordination: first,
            launchGeneration,
            state: "paused",
            reviewWait: {
              decisionId: id,
              respondentPrincipalId: principalId,
              requestedAt,
              review: {
                decision: "changes_requested",
                findingCount: 1,
                roundCount: 1,
              },
              roundLimit: 1,
              selections: {
                executor: { ...selection, role: "executor" },
                reviewer: { ...selection, role: "independent_reviewer" },
              },
              findings: [
                {
                  severity: "medium",
                  path: "src/code.ts",
                  category: "verification_defect",
                  criterionNumber: 1,
                  message,
                },
              ],
            },
          },
        ],
      });
      const decisions = target("works", "decisions");
      const replacement = target("works", "decisions-original");
      const decisionFile = target("works", "decisions", `${id}.json`);
      const pendingDecision = `${decisionFile}.pending`;
      const owner = target("lock", scopeName("objective", objectiveId));
      const dispatch = target("lock", scopeName("dispatch", workspaceId));
      const differentDecision = encodeRecord({
        id: fault === "different_committed_identity" ? randomUUID() : id,
        kind: "continuation",
        target: { kind: "task", id: taskId },
        basis: first,
        question: "同じIDの別の設問",
        respondentPrincipalId: principalId,
        requestedAt,
        continuation: {
          workspaceId,
          launchGeneration,
          coordination: { objectiveId, first },
          reviewLimit: true,
        },
        acceptanceDefinition: null,
        status: "open",
      });
      const access = {
        root: { directory: root },
        principalId,
        revalidate: () => true,
      };
      if (
        fault === "decision_collision" ||
        fault === "different_committed_identity"
      ) {
        fs.writeFileSync(decisionFile, differentDecision);
        assert.equal(
          readAuthorizedWorkDecision(access, id, "display").status,
          fault === "decision_collision" ? "available" : "blocked",
        );
      }
      if (fault === "different_pending")
        fs.writeFileSync(pendingDecision, differentDecision);
      const remove = fs.rmSync;
      let lockGeneration: string | undefined;
      let replaced = false;
      const release = t.mock.method(
        fs,
        "rmSync",
        (...args: Parameters<typeof remove>) => {
          if (fault === "inner_lock_retained" && args[0] === owner) {
            lockGeneration = JSON.parse(
              fs.readFileSync(owner, "utf8"),
            ).generation;
            throw Error("fixture_review_owner_not_released");
          }
          remove(...args);
          if (fault === "inner_lock_retained" && args[0] === dispatch) {
            fs.renameSync(decisions, replacement);
            fs.mkdirSync(decisions);
            replaced = true;
          }
        },
      );
      const request = () =>
        publishPausedWorkReviewDecision(
          access,
          { taskId, attemptId, workspaceId, launchGeneration },
          () => fault !== "inner_lock_retained",
        );
      const rename = fs.renameSync;
      const failFirstPublication = t.mock.method(
        fs,
        "renameSync",
        (...args: Parameters<typeof rename>) => {
          if (fault === "matching_pending" && args[0] === pendingDecision)
            throw Error("fixture_owner_decision_publication_stopped");
          return rename(...args);
        },
      );
      try {
        assert.deepEqual(
          request(),
          fault === "matching_pending"
            ? { status: "unconfirmed", decisionId: id }
            : { status: "unconfirmed" },
        );
      } finally {
        release.mock.restore();
        failFirstPublication.mock.restore();
      }
      assert.deepEqual(read("workspaces", workspaceId, "queue.json"), []);
      const objectiveRecord = read(
        "works",
        "objectives",
        `${objectiveId}.json`,
      ) as { state: string };
      if (fault !== "inner_lock_retained") {
        assert.equal(objectiveRecord.state, "paused");
        assert.deepEqual(fs.readdirSync(target("lock")), []);
        if (fault === "matching_pending") {
          const before = fs.readFileSync(pendingDecision);
          const result = request();
          assert.equal(result.status, "created");
          assert.equal(result.decision.id, id);
          assert.deepEqual(fs.readFileSync(decisionFile), before);
          assert.equal(fs.existsSync(pendingDecision), false);

          assert.equal(
            answerFixtureDecision(access, id, {
              selectedOption: "resume",
              comment: null,
            }).status,
            "saved",
          );
          const interruptApply = t.mock.method(
            fs,
            "renameSync",
            (...args: Parameters<typeof rename>) => {
              rename(...args);
              if (args[1] === decisionFile)
                throw Error("fixture_review_resume_after_applying");
            },
          );
          const configured = {
            canQueue: true,
            onQueued: () => {},
          };
          try {
            assert.equal(
              applyFixtureDecision(access, id, undefined, configured).status,
              "unconfirmed",
            );
          } finally {
            interruptApply.mock.restore();
          }
          const applying = readAuthorizedWorkDecision(
            access,
            id,
            "application",
          );
          assert.equal(applying.status, "available");
          assert.equal(applying.decision.status, "applying");
          // 回復用の同じ判断を読めても、起動を引き受けない呼出しは作成中断に触れない。
          const pendingMember = target(
            "recovery",
            `${writeRecoveryRecordName(`work-write.${"a".repeat(64)}`, {
              taskId: randomUUID(),
              objectiveId,
              memberCreation: true,
            })}.pending`,
          );
          const memberPendingBytes = "観測できない所属Taskの途中版";
          fs.writeFileSync(pendingMember, memberPendingBytes);
          const files = [
            pendingMember,
            decisionFile,
            target("works", "objectives", `${objectiveId}.json`),
            target("works", "tasks", `${taskId}.json`),
            target("workspaces", workspaceId, "queue.json"),
          ];
          const savedBytes = files.map((file) => fs.readFileSync(file));
          const unconfigured = {
            canQueue: false,
            onQueued: () => assert.fail("resume without dispatcher"),
          };
          assert.deepEqual(
            applyFixtureDecision(access, id, undefined, unconfigured),
            { status: "blocked", reason: "attempt_dispatch_unavailable" },
          );
          assert.deepEqual(
            files.map((file) => fs.readFileSync(file)),
            savedBytes,
          );
          // 監視が戻れば元の作成中断ガードが働き、合わせて回復の道は消えない。
          assert.notEqual(
            applyFixtureDecision(access, id, undefined, configured).status,
            "applied",
          );
          fs.unlinkSync(pendingMember);
          const applied = applyFixtureDecision(
            access,
            id,
            undefined,
            configured,
          );
          assert.equal(applied.status, "applied");
          fs.writeFileSync(pendingMember, memberPendingBytes);
          const published = files.map((file) => fs.readFileSync(file));
          assert.deepEqual(
            applyFixtureDecision(access, id, undefined, unconfigured),
            applied,
          );
          assert.deepEqual(
            files.map((file) => fs.readFileSync(file)),
            published,
          );
        } else if (fault === "different_pending") {
          assert.deepEqual(fs.readFileSync(pendingDecision), differentDecision);
          assert.equal(fs.existsSync(decisionFile), false);
        } else {
          assert.deepEqual(fs.readFileSync(decisionFile), differentDecision);
          assert.equal(fs.existsSync(pendingDecision), false);
        }
      } else {
        assert.equal(objectiveRecord.state, "running");
        assert.equal(replaced, true);
        assert.deepEqual(fs.readdirSync(decisions), []);
        assert.deepEqual(fs.readdirSync(replacement), []);
        assert.ok(lockGeneration);
        assert.equal(
          JSON.parse(fs.readFileSync(owner, "utf8")).generation,
          lockGeneration,
        );
        assert.equal(fs.existsSync(dispatch), false);
      }
    });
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
  const id = "00000000-0000-4000-8000-000000abcd1f";
  const attemptId = "answer-reentry";
  write(["works", "tasks", `${id}.json`], {
    id,
    objectiveId: null,
    attempts: [
      {
        id: attemptId,
        origin: "task",
        workspaceId: isolated,
        requester: { kind: "local", principalId: "test-work-owner" },
        launchGeneration: randomUUID(),
        state: "paused",
      },
    ],
  });
  const request = registerFixtureDecision(access, {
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
    assert.deepEqual(answerFixtureDecision(access, decisionId, answer), {
      status: "unconfirmed",
      decisionId,
    });
    const bytes = fs.readFileSync(pathToDecision);
    const result = readAuthorizedWorkDecision(access, decisionId, "display");
    assert.equal(result.status, "available");
    assert.equal(result.decision.status, "answered");
    assert.equal(result.decision.answer.comment, answer.comment);
    assert.deepEqual(answerFixtureDecision(access, decisionId, answer), {
      status: "saved",
      decision: result.decision,
    });
    assert.deepEqual(
      answerFixtureDecision(access, decisionId, {
        ...answer,
        comment: "別の回答",
      }),
      {
        status: "blocked",
        reason: "decision_already_resolved",
      },
    );
    // 他の書込み権限者の同じ回答も、再出版せず元の判断を返す（D-R7）。
    assert.deepEqual(
      answerFixtureDecision(
        { ...access, principalId: "unrelated-editor" },
        decisionId,
        answer,
      ),
      { status: "saved", decision: result.decision },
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
  const id = "00000000-0000-4000-8000-000000abcd16";
  const input = {
    kind: "acceptance",
    target: { kind: "objective", id },
    basis: first,
    question: "今回の成果を受け入れますか",
  };
  assert.deepEqual(registerFixtureDecision(access, input), {
    status: "blocked",
    reason: "decision_basis_unavailable",
  });
  const file = target("works", "objectives", `${id}.json`);
  const idle = fs.readFileSync(file);
  for (const released of [false, { workspaceId: "direct", first }]) {
    fs.writeFileSync(
      file,
      encodeRecord({ ...JSON.parse(idle.toString()), released }),
    );
    const before = fs.readFileSync(file);
    assert.deepEqual(registerFixtureDecision(access, input), {
      status: "blocked",
      reason: "storage_unavailable",
    });
    assert.deepEqual(fs.readFileSync(file), before);
  }
  write(["works", "objectives", `${id}.json`], {
    id,
    taskIds: [
      "00000000-0000-4000-8000-000000abcd0a",
      "00000000-0000-4000-8000-000000abcd11",
    ],
    first,
    workspaceId: "direct",
    state: "ended",
    requester: { kind: "local", principalId: "test-work-owner" },
  });
  assert.deepEqual(registerFixtureDecision(access, input), {
    status: "blocked",
    reason: "storage_unavailable",
  });
  fs.writeFileSync(file, idle);
  assert.equal(admitFixtureWork(root, objective, () => true).status, "queued");
  const handoff = await prepareWorkHandoff(root, "direct");
  assert.equal(handoff.status, "prepared");
  assert.equal(
    handoff.settle({ cleanup: "confirmed", outcome: "completed" }).status,
    "settled",
  );
  assert.deepEqual(registerFixtureDecision(access, input), {
    status: "blocked",
    reason: "decision_basis_unavailable",
  });
  assert.deepEqual(endAuthorizedWorkObjective(access, id), { status: "ended" });
  const saved = registerFixtureDecision(access, input);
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
    observeOpenWorkDecision(root, {
      kind: "task",
      id: "00000000-0000-4000-8000-000000abcd0a",
    }),
    "none",
  );
  const terminal = fs.readFileSync(file);
  const answered = answerFixtureDecision(access, saved.decision.id, {
    selectedOption: "accept",
    comment: null,
  });
  assert.equal(answered.status, "saved");
  assert.equal(answered.decision.status, "answered");
  assert.deepEqual(applyFixtureDecision(access, saved.decision.id), {
    status: "blocked",
    reason: "acceptance_tasks_unconfirmed",
  });
  assert.deepEqual(fs.readFileSync(file), terminal);
});

/** 説明のない索引の欠落を、開始・再搬送・継続・終了・成果受入のいずれも読み飛ばさない。 @trace PRL-IT-008 */
test("索引に説明のない所属Taskの欠落があれば調停と成果受入を確定しない", async (t) => {
  const { root, target, write } = fixture(t);
  const id = objective.objectiveId;
  const file = target("works", "objectives", `${id}.json`);
  const ghost = "00000000-0000-4000-8000-000000abcd97";
  const access = {
    root: { directory: root },
    principalId: "test-work-owner",
    revalidate: () => true,
  };
  const unconfirmed = { status: "blocked", reason: "storage_unavailable" };
  const omitBody = () => {
    const original = fs.readFileSync(file);
    const record = JSON.parse(original.toString("utf8"));
    write(["works", "objectives", `${id}.json`], {
      ...record,
      taskIds: [...record.taskIds, ghost],
    });
    assert.ok(!fs.existsSync(target("works", "tasks", `${ghost}.json`)));
    assert.ok(
      !fs.existsSync(target("works", "tasks", `${ghost}.json.pending`)),
    );
    return () => fs.writeFileSync(file, original);
  };
  write(["works", "objectives", `${id}.json`], {
    id,
    state: "idle",
    taskIds: [first.taskId],
  });
  const restoreStart = omitBody();
  const queue = target("workspaces", "direct", "queue.json");
  const start = () => admitFixtureWork(root, objective, () => true);
  const end = () => endAuthorizedWorkObjective(access, id);
  assert.deepEqual(start(), unconfirmed);
  assert.deepEqual(JSON.parse(fs.readFileSync(queue, "utf8")), []);
  restoreStart();
  assert.equal(start().status, "queued");
  const taskFile = target("works", "tasks", `${first.taskId}.json`);
  const queued = fs.readFileSync(queue);
  const task = fs.readFileSync(taskFile);
  const restoreHandoff = omitBody();
  const beforeHandoff = fs.readFileSync(file);
  const locksBeforeHandoff = fs.readdirSync(target("lock")).sort();
  assert.equal(
    (await prepareWorkHandoff(root, "direct")).status,
    "unconfirmed",
  );
  assert.deepEqual(fs.readFileSync(taskFile), task);
  assert.deepEqual(fs.readFileSync(queue), queued);
  assert.deepEqual(fs.readFileSync(file), beforeHandoff);
  assert.deepEqual(fs.readdirSync(target("lock")).sort(), locksBeforeHandoff);
  restoreHandoff();
  const handoff = await prepareWorkHandoff(root, "direct");
  assert.equal(handoff.status, "prepared");
  assert.deepEqual(handoff.item, first);
  assert.equal(
    handoff.settle({ cleanup: "confirmed", outcome: "completed" }).status,
    "settled",
  );
  const restoreEnd = omitBody();
  const beforeEnd = fs.readFileSync(file);
  assert.deepEqual(end(), unconfirmed);
  assert.deepEqual(fs.readFileSync(file), beforeEnd);
  restoreEnd();
  assert.deepEqual(end(), { status: "ended" });
  const requestAcceptance = () =>
    registerFixtureDecision(access, {
      kind: "acceptance",
      target: { kind: "objective", id },
      basis: first,
      question: "受け入れますか",
    });
  const restoreRequest = omitBody();
  assert.deepEqual(requestAcceptance(), unconfirmed);
  restoreRequest();
  const decision = requestAcceptance();
  assert.equal(decision.status, "created");
  const decisionId = decision.decision.id;
  assert.equal(
    answerFixtureDecision(access, decisionId, {
      selectedOption: "accept",
      comment: null,
      evidence: [{ ...first, evidenceId: "EVD-000001" }],
    }).status,
    "saved",
  );
  const restoreApply = omitBody();
  const decisionFile = target("works", "decisions", `${decisionId}.json`);
  const answered = fs.readFileSync(decisionFile);
  assert.deepEqual(applyFixtureDecision(access, decisionId), unconfirmed);
  assert.deepEqual(fs.readFileSync(decisionFile), answered);
  restoreApply();
  assert.equal(applyFixtureDecision(access, decisionId).status, "applied");
});

/** 是正の再搬送でも、調停の所属が確認できるまで待機行列を変更しない。 @trace PRL-IT-014 */
test("レビュー承認後の再搬送も、別の所属Taskが欠落していればQueueを変更しない", (t) => {
  const { root, target, write } = fixture(t);
  const { objectiveId, workspaceId } = objective;
  const { taskId, attemptId } = first;
  const launchGeneration = randomUUID();
  const decisionId = randomUUID();
  const respondentPrincipalId = "work-editor";
  const selection = {
    provider: "codex",
    modelIdentifier: "fixture-model",
    identifierKind: "exact",
    reasoningEffort: "medium",
    purpose: "task",
    catalogIdentity: "a".repeat(64),
    configIdentity: "b".repeat(64),
    workType: null,
    source: "role_default",
  };
  const coordination = { objectiveId, workspaceId, first };
  const owner = {
    id: objectiveId,
    state: "running",
    workspaceId,
    first,
    requester: { kind: "local", principalId: "test-work-owner" },
  };
  const message = "確認条件が残っています";
  const ghost = "00000000-0000-4000-8000-000000abcd97";
  write(["works", "objectives", `${objectiveId}.json`], {
    ...owner,
    taskIds: [taskId, ghost],
  });
  write(["works", "tasks", `${taskId}.json`], {
    id: taskId,
    objectiveId,
    attempts: [
      {
        id: attemptId,
        origin: "objective",
        workspaceId,
        requester: { kind: "local", principalId: "test-work-owner" },
        coordination: first,
        launchGeneration,
        state: "accepted",
        reviewResume: {
          previousLaunchGeneration: launchGeneration,
          ready: true,
          wait: {
            decisionId,
            respondentPrincipalId,
            requestedAt: "2026-01-01T00:00:00.000Z",
            review: {
              decision: "changes_requested",
              findingCount: 1,
              roundCount: 1,
            },
            roundLimit: 1,
            selections: {
              executor: { ...selection, role: "executor" },
              reviewer: { ...selection, role: "independent_reviewer" },
            },
            findings: [
              {
                severity: "medium",
                path: "src/code.ts",
                category: "verification_defect",
                criterionNumber: 1,
                message,
              },
            ],
          },
        },
      },
    ],
  });
  const resume = () =>
    resumeWorkReview(
      observeWorkStore(root, workspaceId),
      { ...first, workspaceId },
      () => true,
      {
        decisionId,
        respondentPrincipalId,
        requester: { kind: "local", principalId: respondentPrincipalId },
        launchGeneration,
        coordination,
      },
      () => true,
    );
  const queue = target("workspaces", "direct", "queue.json");
  const task = target("works", "tasks", `${taskId}.json`);
  const beforeQueue = fs.readFileSync(queue);
  const beforeTask = fs.readFileSync(task);
  assert.equal(resume().status, "unconfirmed");
  assert.deepEqual(fs.readFileSync(queue), beforeQueue);
  assert.deepEqual(fs.readFileSync(task), beforeTask);
  write(["works", "objectives", `${objectiveId}.json`], {
    ...owner,
    taskIds: [taskId],
  });
  // 親の整合を戻し、旧形式の指摘だけで再開を拒否し、保存内容を維持することを確認する。
  const old = JSON.parse(beforeTask.toString("utf8"));
  old.attempts[0].reviewResume.wait.findings[0].messageSha256 = createHash(
    "sha256",
  )
    .update("crdd-review-finding-message\0")
    .update(message)
    .digest("hex");
  write(["works", "tasks", `${taskId}.json`], old);
  const oldTask = fs.readFileSync(task);
  assert.equal(resume().status, "unconfirmed");
  assert.deepEqual(fs.readFileSync(task), oldTask);
  assert.deepEqual(fs.readFileSync(queue), beforeQueue);

  fs.writeFileSync(task, beforeTask);
  assert.equal(resume().status, "done");
  assert.deepEqual(JSON.parse(fs.readFileSync(queue, "utf8")), [first]);
  assert.deepEqual(fs.readFileSync(task), beforeTask);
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
  assert.equal(admitFixtureWork(root, objective, () => true).status, "queued");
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
    const stored = registerFixtureDecision(actor, {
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
    answerFixtureDecision(actor, decisionId, {
      selectedOption: option,
      comment: null,
      evidence,
    });
  const apply = (actor: typeof access, decisionId: string) =>
    applyFixtureDecision(actor, decisionId);
  const wait = make(access);
  assert.equal(answer(access, wait, "wait").status, "saved");
  assert.equal(apply(access, wait).status, "applied");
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
  assert.deepEqual(
    updateAuthorizedWorkDefinition(
      access,
      "objective",
      id,
      { title: "成果受入中の改名" },
      () => true,
    ),
    {
      status: "updated",
      id,
    },
  );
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
    requester: { kind: "local", principalId: "test-work-owner" },
    origin: "task",
    state: "paused",
    launchGeneration: randomUUID(),
  };
  write(["works", "tasks", "00000000-0000-4000-8000-000000abcd1f.json"], {
    id: "00000000-0000-4000-8000-000000abcd1f",
    objectiveId: null,
    attempts: [unrelatedAttempt],
  });
  const unrelated = registerFixtureDecision(access, {
    kind: "continuation",
    target: { kind: "task", id: "00000000-0000-4000-8000-000000abcd1f" },
    basis: {
      taskId: "00000000-0000-4000-8000-000000abcd1f",
      attemptId: unrelatedAttempt.id,
    },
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
    target: { kind: "objective", id: "00000000-0000-4000-8000-000000abcd20" },
    respondentPrincipalId: access.principalId,
    status: "closed",
  } as const;
  write(["works", "decisions", `${unrelatedId}.json`], unreadableRecord);
  assert.equal(
    observeOpenWorkDecision(root, unreadableRecord.target),
    "unconfirmed",
  );
  assert.equal(
    observeOpenWorkDecision(root, {
      kind: "objective",
      id: "00000000-0000-4000-8000-000000abcd14",
    }),
    "none",
  );
  const beforeUnreadable = fs.readFileSync(unreadable);
  // 判断を求めた本人以外の書込み権限者も成果受入を適用でき、適用者を記録する（D-R7）。
  const accepted = apply(another, decisionId);
  assert.equal(accepted.status, "applied");
  assert.deepEqual(accepted.decision.appliedBy, {
    kind: "local",
    principalId: another.principalId,
  });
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
    closeFixtureDecision(access, decisionId, "確認完了").status,
    "saved",
  );
  assert.equal(
    fs.readFileSync(otherPending, "utf8"),
    "fixture_other_interrupted",
  );
  assert.equal(
    updateAuthorizedWorkDefinition(
      access,
      "objective",
      id,
      { definition: { acceptanceCriteria: ["新しい検証"] } },
      () => true,
    ).status,
    "updated",
  );
  assert.deepEqual(apply(another, otherId), {
    status: "blocked",
    reason: "decision_basis_unavailable",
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
    const file = target(
      "works",
      "tasks",
      "00000000-0000-4000-8000-000000abcd11.json",
    );
    const owner = target(
      "works",
      "objectives",
      "00000000-0000-4000-8000-000000abcd16.json",
    );
    const first = {
      taskId: "00000000-0000-4000-8000-000000abcd0a",
      attemptId: "first-attempt",
    };
    const setState = (state: "running" | "paused" | "waiting" | "ended") =>
      write(
        ["works", "objectives", "00000000-0000-4000-8000-000000abcd16.json"],
        {
          id: "00000000-0000-4000-8000-000000abcd16",
          taskIds: [
            "00000000-0000-4000-8000-000000abcd0a",
            "00000000-0000-4000-8000-000000abcd11",
          ],
          state,
          workspaceId: "direct",
          first,
          requester: { kind: "local", principalId: "test-work-owner" },
          dependencies: [
            {
              taskId: "00000000-0000-4000-8000-000000abcd11",
              requires: "00000000-0000-4000-8000-000000abcd1f",
            },
          ],
        },
      );
    const remove = () =>
      deleteAuthorizedWorkDefinition(
        access,
        "task",
        "00000000-0000-4000-8000-000000abcd11",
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
        "00000000-0000-4000-8000-000000abcd0a",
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
        "00000000-0000-4000-8000-000000abcd16",
        () => true,
      );
      assert.equal(visible.status, "available");
      if (visible.status === "available" && visible.value.kind === "objective")
        assert.deepEqual(visible.value.taskIds, [
          "00000000-0000-4000-8000-000000abcd0a",
        ]);
    }
    assert.deepEqual(remove(), {
      status: "deleted",
      id: "00000000-0000-4000-8000-000000abcd11",
    });
    const after = read(
      "works",
      "objectives",
      "00000000-0000-4000-8000-000000abcd16.json",
    ) as {
      taskIds: string[];
      dependencies: unknown[];
    };
    assert.deepEqual(after.taskIds, ["00000000-0000-4000-8000-000000abcd0a"]);
    assert.deepEqual(after.dependencies, []);
    assert.deepEqual(remove(), { status: "missing" });
    if (interruption === "publish") {
      assert.deepEqual(
        deleteAuthorizedWorkDefinition(
          access,
          "task",
          "00000000-0000-4000-8000-000000abcd0a",
        ),
        { status: "deleted", id: "00000000-0000-4000-8000-000000abcd0a" },
      );
      assert.equal(
        readAuthorizedWorkDefinition(
          access,
          "objective",
          "00000000-0000-4000-8000-000000abcd16",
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
    {
      taskId: "00000000-0000-4000-8000-000000abcd11",
      attemptId: "later-attempt",
    },
    {
      taskId: "00000000-0000-4000-8000-000000abcd10",
      attemptId: "last-attempt",
    },
  ];
  for (const removed of items) {
    const { root, write } = fixture(t);
    const access = {
      root: { directory: root },
      principalId: "work-editor",
      revalidate: () => true,
    };
    write(
      ["works", "objectives", "00000000-0000-4000-8000-000000abcd16.json"],
      {
        id: "00000000-0000-4000-8000-000000abcd16",
        taskIds: items.map(({ taskId }) => taskId),
        state: "ended",
        requester: { kind: "local", principalId: "test-work-owner" },
        workspaceId: "direct",
        first,
      },
    );
    for (const [{ taskId, attemptId }, predecessor] of items.map(
      (item, index) => [item, items[index - 1]] as const,
    )) {
      write(["works", "tasks", `${taskId}.json`], {
        id: taskId,
        objectiveId: "00000000-0000-4000-8000-000000abcd16",
        attempts: [
          {
            id: attemptId,
            workspaceId: "direct",
            requester: { kind: "local", principalId: "test-work-owner" },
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
      readAuthorizedWorkObjectiveProgress(
        access,
        "00000000-0000-4000-8000-000000abcd16",
      ).status,
      "available",
    );
    assert.deepEqual(
      deleteAuthorizedWorkDefinition(access, "task", removed.taskId),
      { status: "deleted", id: removed.taskId },
    );
    const tasks = items
      .filter((item) => item !== removed)
      .map(({ taskId, attemptId }) => ({
        taskId,
        title: "試験の表示名",
        attempt: { attemptId, state: "terminal", outcome: "completed" },
      }));
    const progress = readAuthorizedWorkObjectiveProgress(
      access,
      "00000000-0000-4000-8000-000000abcd16",
      () => true,
    );
    assert.deepEqual(progress, {
      status: "available",
      value: {
        objectiveId: "00000000-0000-4000-8000-000000abcd16",
        coordinationState: "ended",
        workspaceId: "direct",
        availableActions: ["rename", "update", "delete"],
        tasks,
      },
    });
    const detail = readAuthorizedWorkObjectiveDetail(
      access,
      "00000000-0000-4000-8000-000000abcd16",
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
  write(["works", "objectives", "00000000-0000-4000-8000-000000abcd16.json"], {
    id: "00000000-0000-4000-8000-000000abcd16",
    taskIds: [
      "00000000-0000-4000-8000-000000abcd0a",
      "00000000-0000-4000-8000-000000abcd11",
    ],
    dependencies: [
      {
        taskId: "00000000-0000-4000-8000-000000abcd11",
        requires: "00000000-0000-4000-8000-000000abcd0a",
      },
    ],
    state: "idle",
  });
  assert.deepEqual(
    deleteAuthorizedWorkDefinition(
      access,
      "task",
      "00000000-0000-4000-8000-000000abcd0a",
    ),
    { status: "blocked", reason: "definition_referenced" },
  );
  write(["works", "objectives", "00000000-0000-4000-8000-000000abcd17.json"], {
    id: "00000000-0000-4000-8000-000000abcd17",
    taskIds: [],
    state: "idle",
  });
  write(["works", "tasks", "00000000-0000-4000-8000-000000abcd12.json"], {
    id: "00000000-0000-4000-8000-000000abcd12",
    objectiveId: "00000000-0000-4000-8000-000000abcd17",
    attempts: [],
  });
  const decisionId = randomUUID();
  const decisionFile = target("works", "decisions", `${decisionId}.json`);
  fs.writeFileSync(
    decisionFile,
    encodeRecord({
      id: decisionId,
      kind: "continuation",
      target: { kind: "task", id: "00000000-0000-4000-8000-000000abcd12" },
      basis: {
        taskId: "00000000-0000-4000-8000-000000abcd12",
        attemptId: "old-attempt",
      },
      question: "再開しますか",
      status: "open",
      respondentPrincipalId: access.principalId,
      requestedAt: new Date().toISOString(),
      acceptanceDefinition: null,
      continuation: {
        workspaceId: "direct",
        launchGeneration: randomUUID(),
        coordination: null,
      },
    }),
  );
  assert.deepEqual(
    deleteAuthorizedWorkDefinition(
      access,
      "objective",
      "00000000-0000-4000-8000-000000abcd17",
    ),
    busy,
  );
  assert.deepEqual(
    deleteAuthorizedWorkDefinition(
      access,
      "task",
      "00000000-0000-4000-8000-000000abcd12",
    ),
    busy,
  );
  fs.writeFileSync(decisionFile, "broken");
  assert.deepEqual(
    deleteAuthorizedWorkDefinition(
      access,
      "task",
      "00000000-0000-4000-8000-000000abcd12",
    ),
    { status: "blocked", reason: "storage_unavailable" },
  );
  fs.unlinkSync(decisionFile);
  assert.deepEqual(
    deleteAuthorizedWorkDefinition(
      access,
      "task",
      "00000000-0000-4000-8000-000000abcd12",
    ),
    { status: "deleted", id: "00000000-0000-4000-8000-000000abcd12" },
  );
  assert.deepEqual(
    deleteAuthorizedWorkDefinition(
      access,
      "objective",
      "00000000-0000-4000-8000-000000abcd17",
    ),
    { status: "deleted", id: "00000000-0000-4000-8000-000000abcd17" },
  );
  assert.deepEqual(
    deleteAuthorizedWorkDefinition(
      access,
      "objective",
      "00000000-0000-4000-8000-000000abcd17",
    ),
    { status: "missing" },
  );
  assert.equal(
    admitFixtureWork(
      root,
      {
        requester: testRequester,
        kind: "task",
        taskId: "00000000-0000-4000-8000-000000abcd1f",
        attemptId: "attempt-one",
        workspaceId: "direct",
      },
      () => true,
    ).status,
    "queued",
  );
  assert.deepEqual(
    deleteAuthorizedWorkDefinition(
      access,
      "task",
      "00000000-0000-4000-8000-000000abcd1f",
    ),
    busy,
  );
  assert.equal(
    fs.existsSync(
      target("works", "tasks", "00000000-0000-4000-8000-000000abcd1f.json"),
    ),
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
  write(["works", "tasks", "00000000-0000-4000-8000-000000abcd04.json"], {
    id: "00000000-0000-4000-8000-000000abcd04",
    objectiveId: "00000000-0000-4000-8000-000000abcd16",
    attempts: [],
  });
  write(["works", "tasks", "00000000-0000-4000-8000-000000abcd1b.json"], {
    id: "00000000-0000-4000-8000-000000abcd1b",
    objectiveId: "00000000-0000-4000-8000-000000abcd1a",
    attempts: [],
  });
  write(["works", "objectives", "00000000-0000-4000-8000-000000abcd1a.json"], {
    id: "00000000-0000-4000-8000-000000abcd1a",
    taskIds: ["00000000-0000-4000-8000-000000abcd1b"],
    dependencies: [
      {
        taskId: "00000000-0000-4000-8000-000000abcd1b",
        requires: "00000000-0000-4000-8000-000000abcd04",
      },
    ],
    state: "idle",
  });
  const files = [
    "00000000-0000-4000-8000-000000abcd0a",
    "00000000-0000-4000-8000-000000abcd11",
    "00000000-0000-4000-8000-000000abcd04",
  ].map((id) => target("works", "tasks", `${id}.json`));
  const objectiveFile = target(
    "works",
    "objectives",
    "00000000-0000-4000-8000-000000abcd16.json",
  );
  const original = [...files, objectiveFile].map((file) =>
    fs.readFileSync(file),
  );
  assert.deepEqual(
    deleteAuthorizedWorkDefinition(
      access,
      "objective",
      "00000000-0000-4000-8000-000000abcd16",
    ),
    {
      status: "blocked",
      reason: "definition_in_use",
    },
  );
  assert.deepEqual(
    [...files, objectiveFile].map((file) => fs.readFileSync(file)),
    original,
  );
  write(["works", "objectives", "00000000-0000-4000-8000-000000abcd1a.json"], {
    id: "00000000-0000-4000-8000-000000abcd1a",
    taskIds: ["00000000-0000-4000-8000-000000abcd1b"],
    dependencies: [],
    state: "idle",
  });
  assert.deepEqual(
    deleteAuthorizedWorkDefinition(
      access,
      "objective",
      "00000000-0000-4000-8000-000000abcd16",
    ),
    {
      status: "deleted",
      id: "00000000-0000-4000-8000-000000abcd16",
    },
  );
  assert.ok([...files, objectiveFile].every((file) => !fs.existsSync(file)));
  assert.ok(
    fs.existsSync(
      target("works", "tasks", "00000000-0000-4000-8000-000000abcd1b.json"),
    ),
  );
  assert.ok(
    fs.existsSync(
      target("works", "tasks", "00000000-0000-4000-8000-000000abcd1f.json"),
    ),
  );
});

test("他のWorkspaceの引渡しは一覧に残った削除済みObjectiveで停止しない", async (t) => {
  const { root, target } = fixture(t);
  const access = {
    root: { directory: root },
    principalId: "work-editor",
    revalidate: () => true,
  };
  const admission = admitFixtureWork(
    root,
    {
      requester: testRequester,
      kind: "task",
      taskId: "00000000-0000-4000-8000-000000abcd1f",
      attemptId: "isolated-attempt",
      workspaceId: isolated,
    },
    () => true,
  );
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
          deleteAuthorizedWorkDefinition(
            access,
            "objective",
            "00000000-0000-4000-8000-000000abcd16",
          ),
          { status: "deleted", id: "00000000-0000-4000-8000-000000abcd16" },
        );
      }
      return names;
    },
  );
  try {
    const handoff = await prepareWorkHandoff(root, isolated);
    assert.ok(deleted);
    assert.equal(handoff.status, "prepared");
    assert.equal(handoff.item.taskId, "00000000-0000-4000-8000-000000abcd1f");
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
    admitFixtureWork(
      root,
      {
        requester: testRequester,
        kind: "task",
        taskId: "00000000-0000-4000-8000-000000abcd1f",
        attemptId: "isolated-attempt",
        workspaceId: isolated,
      },
      () => true,
    ).status,
    "queued",
  );
  const objectiveFile = target(
    "works",
    "objectives",
    "00000000-0000-4000-8000-000000abcd16.json",
  );
  write(
    [
      "works",
      "objectives",
      "00000000-0000-4000-8000-000000abcd16.json.pending",
    ],
    {
      id: "00000000-0000-4000-8000-000000abcd16",
      taskIds: [
        "00000000-0000-4000-8000-000000abcd0a",
        "00000000-0000-4000-8000-000000abcd11",
      ],
      state: "idle",
      deleting: {
        taskIds: [
          "00000000-0000-4000-8000-000000abcd0a",
          "00000000-0000-4000-8000-000000abcd11",
        ],
      },
    },
  );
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
    assert.equal(handoff.item.taskId, "00000000-0000-4000-8000-000000abcd1f");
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
  const earlier = target(
    "works",
    "tasks",
    "00000000-0000-4000-8000-000000abcd0a.json",
  );
  const later = target(
    "works",
    "tasks",
    "00000000-0000-4000-8000-000000abcd11.json",
  );
  const owner = target(
    "works",
    "objectives",
    "00000000-0000-4000-8000-000000abcd16.json",
  );
  write(["works", "objectives", "00000000-0000-4000-8000-000000abcd1a.json"], {
    id: "00000000-0000-4000-8000-000000abcd1a",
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
      "00000000-0000-4000-8000-000000abcd16",
    );
    assert.equal(result.status, "unconfirmed");
    assert.ok("recoveryId" in result && result.recoveryId);
  } finally {
    fault.mock.restore();
  }
  assert.equal(fs.existsSync(earlier), false);
  assert.deepEqual(JSON.parse(fs.readFileSync(owner, "utf8")).deleting, {
    taskIds: [
      "00000000-0000-4000-8000-000000abcd0a",
      "00000000-0000-4000-8000-000000abcd11",
    ],
  });
  const readOnly = listAuthorizedWorkObjectives(access, { limit: 10 });
  assert.equal(readOnly.status, "available");
  assert.ok(
    !readOnly.value.objectives.some(
      ({ objectiveId }) =>
        objectiveId === "00000000-0000-4000-8000-000000abcd16",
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
      ({ objectiveId }) =>
        objectiveId === "00000000-0000-4000-8000-000000abcd16",
    ),
    {
      objectiveId: "00000000-0000-4000-8000-000000abcd16",
      title: "試験の表示名",
      deleting: true,
    },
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
    deleteAuthorizedWorkDefinition(
      access,
      "objective",
      "00000000-0000-4000-8000-000000abcd1a",
    ),
    { status: "deleted", id: "00000000-0000-4000-8000-000000abcd1a" },
  );
  assert.deepEqual(fs.readFileSync(later), laterBytes);
  assert.deepEqual(
    createTestDefinition(root, {
      kind: "task",
      id: "00000000-0000-4000-8000-000000abcd0a",
      objectiveId: null,
      definition: taskDefinition,
    }),
    { status: "blocked", reason: "definition_in_use" },
  );
  assert.equal(admitFixtureWork(root, objective, () => true).status, "blocked");
  write(["works", "tasks", "00000000-0000-4000-8000-000000abcd11.json"], {
    id: "00000000-0000-4000-8000-000000abcd11",
    objectiveId: "00000000-0000-4000-8000-000000abcd16",
    attempts: [],
    definition: { ...taskDefinition, instruction: "別の指示" },
  });
  assert.deepEqual(
    deleteAuthorizedWorkDefinition(
      access,
      "objective",
      "00000000-0000-4000-8000-000000abcd16",
    ),
    {
      status: "deleted",
      id: "00000000-0000-4000-8000-000000abcd16",
    },
  );
  assert.ok([earlier, later, owner].every((file) => !fs.existsSync(file)));
  assert.deepEqual(
    deleteAuthorizedWorkDefinition(
      access,
      "objective",
      "00000000-0000-4000-8000-000000abcd16",
    ),
    {
      status: "missing",
    },
  );
  const recreated = createAuthorizedWorkDefinition(
    access,
    {
      kind: "objective",
      title: "試験の表示名",
      definition: objectiveDefinition,
    },
    () => true,
  );
  assert.equal(recreated.status, "created");
  assert.notEqual(recreated.id, "00000000-0000-4000-8000-000000abcd16");
  const member = createAuthorizedWorkDefinition(
    access,
    {
      kind: "task",
      title: "試験の表示名",
      objectiveId: recreated.id,
      definition: taskDefinition,
    },
    () => true,
  );
  assert.equal(member.status, "created");
  assert.deepEqual(
    deleteAuthorizedWorkDefinition(
      access,
      "objective",
      "00000000-0000-4000-8000-000000abcd16",
    ),
    { status: "missing" },
  );
  assert.ok(fs.existsSync(target("works", "tasks", `${member.id}.json`)));
  assert.deepEqual(
    deleteAuthorizedWorkDefinition(access, "objective", recreated.id),
    {
      status: "deleted",
      id: recreated.id,
    },
  );
  assert.ok([earlier, owner].every((file) => !fs.existsSync(file)));
  assert.equal(
    fs.existsSync(target("works", "tasks", `${member.id}.json`)),
    false,
  );
});

test("Objective削除の完了通知を失っても元のロック内で記録の不存在を確定する", (t) => {
  const { root, target } = fixture(t);
  const plan = target(
    "works",
    "objectives",
    "00000000-0000-4000-8000-000000abcd16.json",
  );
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
      deleteAuthorizedWorkDefinition(
        access,
        "objective",
        "00000000-0000-4000-8000-000000abcd16",
      ),
      {
        status: "deleted",
        id: "00000000-0000-4000-8000-000000abcd16",
      },
    );
  } finally {
    fault.mock.restore();
  }
  assert.equal(removed, true);
  assert.equal(fs.existsSync(plan), false);
  assert.equal(
    fs.existsSync(
      target(
        "works",
        "objectives",
        "00000000-0000-4000-8000-000000abcd16.json",
      ),
    ),
    false,
  );
  assert.equal(
    fs.existsSync(
      target("works", "tasks", "00000000-0000-4000-8000-000000abcd0a.json"),
    ),
    false,
  );
  assert.equal(
    fs.existsSync(
      target("works", "tasks", "00000000-0000-4000-8000-000000abcd1f.json"),
    ),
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
  const id = "00000000-0000-4000-8000-000000abcd1f";
  const file = target("works", "tasks", `${id}.json`);
  const alternate = target(
    "works",
    "tasks",
    "00000000-0000-4000-8000-000000ABCD1F.json",
  );
  const original = fs.readFileSync(file);
  const unavailable = { status: "blocked", reason: "storage_unavailable" };
  assert.deepEqual(
    deleteAuthorizedWorkDefinition(
      access,
      "task",
      "00000000-0000-4000-8000-000000ABCD1F",
    ),
    { status: "blocked", reason: "invalid_input" },
  );
  if (!fs.existsSync(alternate)) {
    fs.writeFileSync(alternate, original, { flag: "wx" });
    assert.deepEqual(
      deleteAuthorizedWorkDefinition(access, "task", id),
      unavailable,
    );
    assert.deepEqual(fs.readFileSync(alternate), original);
    fs.unlinkSync(alternate);
  }
  assert.deepEqual(fs.readFileSync(file), original);
  const pending = target(
    "works",
    "tasks",
    "00000000-0000-4000-8000-000000ABCD1F.JSON.pending",
  );
  const readDirectory = fs.readdirSync;
  const fault = t.mock.method(fs, "readdirSync", (directory: fs.PathLike) => {
    if (directory === target("works", "decisions") && !fs.existsSync(pending))
      fs.writeFileSync(pending, original, { flag: "wx" });
    return readDirectory(directory);
  });
  try {
    assert.deepEqual(
      deleteAuthorizedWorkDefinition(access, "task", id),
      unavailable,
    );
  } finally {
    fault.mock.restore();
  }
  assert.deepEqual(fs.readFileSync(file), original);
  assert.deepEqual(fs.readFileSync(pending), original);
  fs.unlinkSync(pending);
  const attempt = {
    id: "attempt-one",
    origin: "task",
    workspaceId: isolated,
    requester: { kind: "local", principalId: "test-work-owner" },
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
    deleteAuthorizedWorkDefinition(access, "task", id),
    unavailable,
  );
  assert.deepEqual(fs.readFileSync(file), terminal);
  fs.unlinkSync(hostPending);
  assert.deepEqual(deleteAuthorizedWorkDefinition(access, "task", id), {
    status: "deleted",
    id,
  });
});

/** 終端の確定、解放の未確認と公開時の認可を独立に観測する。 @trace PRL-IT-013 */
test("通常の終端は解放不明で元の試行を保全し、最後の読戻しで失効したら参照を伏せる", async (t) => {
  for (const revoke of [false, true]) {
    const { root, target } = fixture(t);
    const taskId = "00000000-0000-4000-8000-000000abcd1f";
    const attemptId = "next-attempt";
    const workspaceId = "direct";
    assert.equal(
      admitFixtureWork(
        root,
        {
          requester: testRequester,
          kind: "task",
          taskId,
          attemptId,
          workspaceId,
        },
        () => true,
      ).status,
      "queued",
    );
    const recovery = target("recovery");
    let current = true;
    let sawRecovery = false;
    let checkedRecovery = false;
    const handoff = await prepareAuthorizedWorkHandoff(
      {
        root: { directory: root },
        principalId: "work-editor",
        revalidate: () => {
          if (sawRecovery) checkedRecovery = true;
          return current;
        },
        confirmWorkspace: () => true,
      },
      workspaceId,
    );
    assert.equal(handoff.status, "prepared");
    const { reference } = handoff.launch;
    const lock = target("lock", reference.name);
    const remove = fs.rmSync;
    const open = fs.openSync;
    const denyRemoval = t.mock.method(
      fs,
      "rmSync",
      (...args: Parameters<typeof remove>) => {
        if (args[0] === lock) throw Error("fixture_dispatch_release_failed");
        return remove(...args);
      },
    );
    const observeRead = t.mock.method(
      fs,
      "openSync",
      (...args: Parameters<typeof open>) => {
        const descriptor = open(...args);
        if (
          args[1] === "r" &&
          typeof args[0] === "string" &&
          path.dirname(args[0]) === recovery &&
          path.basename(args[0]).startsWith("work-write.") &&
          args[0].endsWith(".json")
        ) {
          sawRecovery = true;
          if (revoke && checkedRecovery) current = false;
        }
        return descriptor;
      },
    );
    const result = (() => {
      try {
        return handoff.settle({ cleanup: "confirmed", outcome: "completed" });
      } finally {
        observeRead.mock.restore();
        denyRemoval.mock.restore();
      }
    })();
    assert.equal(current, !revoke);
    const task = JSON.parse(
      fs.readFileSync(target("works", "tasks", `${taskId}.json`), "utf8"),
    );
    assert.equal(task.attempts[0].state, "terminal");
    assert.equal(task.attempts[0].outcome, "completed");
    assert.equal(
      JSON.parse(fs.readFileSync(lock, "utf8")).generation,
      reference.generation,
    );
    const names = fs.readdirSync(recovery);
    assert.equal(names.length, 1);
    const recorded = JSON.parse(
      fs.readFileSync(path.join(recovery, names[0] ?? ""), "utf8"),
    );
    assert.equal(recorded.locks[0].generation, reference.generation);
    assert.deepEqual(
      result,
      revoke
        ? { status: "unconfirmed" }
        : {
            status: "unconfirmed",
            item: { taskId, attemptId },
            reference,
            recoveryId: recorded.id,
          },
    );
  }
});

/** 定義と調停も、回復の読戻し後に認可を失えば内部の対象や世代を返さない。 @trace PRL-IT-013 */
test("定義と調停の回復参照は最後の読戻しまで現在認可が必要", async (t) => {
  for (const kind of ["definition", "coordination"] as const) {
    const { root, read, target } = fixture(t);
    const id = objective.objectiveId;
    const launch =
      kind === "coordination"
        ? await (async () => {
            assert.equal(
              admitFixtureWork(root, objective, () => true).status,
              "queued",
            );
            return prepareWorkHandoff(root, "direct");
          })()
        : undefined;
    if (launch) assert.equal(launch.status, "prepared");
    const recoveryDirectory = target("recovery");
    const lockName = scopeName("objective", id);
    const lockFile = target("lock", lockName);
    const objectiveFile = target("works", "objectives", `${id}.json`);
    const remove = fs.rmSync;
    const open = fs.openSync;
    let allowed = true;
    let sawRecovery = false;
    let checkedRecovery = false;
    const removeFault = t.mock.method(
      fs,
      "rmSync",
      (...args: Parameters<typeof remove>) => {
        if (args[0] === lockFile)
          throw Error("fixture_objective_release_failed");
        return remove(...args);
      },
    );
    const observe = t.mock.method(
      fs,
      "openSync",
      (...args: Parameters<typeof open>) => {
        const descriptor = open(...args);
        if (
          args[1] === "r" &&
          typeof args[0] === "string" &&
          path.dirname(args[0]) === recoveryDirectory &&
          path.basename(args[0]).startsWith("work-write.") &&
          args[0].endsWith(".json")
        ) {
          sawRecovery = true;
          if (checkedRecovery) allowed = false;
        }
        return descriptor;
      },
    );
    const access = {
      root: { directory: root },
      principalId: "work-editor",
      revalidate: () => {
        if (sawRecovery) checkedRecovery = true;
        return allowed;
      },
    };
    try {
      const result =
        kind === "definition"
          ? updateAuthorizedWorkDefinition(
              access,
              "objective",
              id,
              { definition: { purpose: "新しい目的" } },
              () => true,
            )
          : setAuthorizedWorkObjectivePaused(access, id, true);
      assert.equal(allowed, false);
      assert.deepEqual(result, { status: "unconfirmed" });
    } finally {
      observe.mock.restore();
      removeFault.mock.restore();
    }
    const lockRecord = JSON.parse(fs.readFileSync(lockFile, "utf8"));
    assert.ok(
      fs.readdirSync(recoveryDirectory).some((file) => {
        const record = JSON.parse(
          fs.readFileSync(path.join(recoveryDirectory, file), "utf8"),
        );
        return record.locks.some(
          (entry: { generation: string }) =>
            entry.generation === lockRecord.generation,
        );
      }),
    );
    if (kind === "definition") {
      assert.equal(
        JSON.parse(fs.readFileSync(objectiveFile, "utf8")).definition.purpose,
        "新しい目的",
      );
    } else {
      assert.equal(
        (read("works", "objectives", `${id}.json`) as { state: string }).state,
        "paused",
      );
    }
    fs.unlinkSync(lockFile);
    if (launch?.status === "prepared") {
      assert.equal(
        launch.settle({ cleanup: "confirmed", outcome: "completed" }).status,
        "settled",
      );
    }
  }
});

test("終端済みTaskの削除は元の実行枠が残ると止まり、同じWorkspaceの別世代では止まらない", (t) => {
  const { root, target, write } = fixture(t);
  const id = "00000000-0000-4000-8000-000000abcd1f";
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
        requester: { kind: "local", principalId: "test-work-owner" },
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
  const id = "00000000-0000-4000-8000-000000abcd1f";
  const attempt = {
    id: "attempt-one",
    origin: "task",
    workspaceId: "direct",
    requester: { kind: "local", principalId: "test-work-owner" },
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
      { locks: [], publication: "confirmed" },
      { kind: "attempt", taskId, attemptId: attempt.id, workspaceId: "direct" },
    )?.id;
  const unrelated = record("00000000-0000-4000-8000-000000abcd1b");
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
  const id = "00000000-0000-4000-8000-000000abcd1f";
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
    );
    assert.equal(result.status, "unconfirmed");
    assert.ok("recoveryId" in result && typeof result.recoveryId === "string");
    assert.equal(fs.existsSync(file), false);
    assert.equal(
      fs.existsSync(
        target("works", "tasks", "00000000-0000-4000-8000-000000abcd0a.json"),
      ),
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
  const id = "00000000-0000-4000-8000-000000abcd1c";
  const objectiveId = "00000000-0000-4000-8000-000000abcd18";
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
  const removeFile = fs.unlinkSync;
  const observeDelete = t.mock.method(fs, "unlinkSync", (file: fs.PathLike) => {
    if (file === target("works", "tasks", `${id}.json`))
      assert.deepEqual(
        fs.readdirSync(target("lock")).sort(),
        [...lockNames].sort(),
      );
    return removeFile(file);
  });
  t.after(() => observeDelete.mock.restore());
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
    updateAuthorizedWorkDefinition(
      access,
      kind,
      id,
      { definition: patch },
      () => true,
    );
  const task = [
    "works",
    "tasks",
    "00000000-0000-4000-8000-000000abcd11.json",
  ] as const;
  const owner = [
    "works",
    "objectives",
    "00000000-0000-4000-8000-000000abcd16.json",
  ] as const;
  assert.deepEqual(
    update("task", "00000000-0000-4000-8000-000000abcd11", { readPaths: [] }),
    {
      status: "updated",
      id: "00000000-0000-4000-8000-000000abcd11",
    },
  );
  assert.deepEqual(read(...task), {
    title: "試験の表示名",
    id: "00000000-0000-4000-8000-000000abcd11",
    objectiveId: "00000000-0000-4000-8000-000000abcd16",
    definition: { ...taskDefinition, readPaths: [] },
    attempts: [],
  });
  assert.deepEqual(
    update("objective", "00000000-0000-4000-8000-000000abcd16", {
      purpose: "目的の追加説明",
    }),
    {
      status: "updated",
      id: "00000000-0000-4000-8000-000000abcd16",
    },
  );
  assert.deepEqual(read(...owner), {
    title: "試験の表示名",
    id: "00000000-0000-4000-8000-000000abcd16",
    definition: { ...objectiveDefinition, purpose: "目的の追加説明" },
    taskIds: [
      "00000000-0000-4000-8000-000000abcd0a",
      "00000000-0000-4000-8000-000000abcd11",
    ],
    state: "idle",
  });
  assert.equal(admitFixtureWork(root, objective, () => true).status, "queued");
  const taskBefore = fs.readFileSync(target(...task));
  const ownerBefore = fs.readFileSync(target(...owner));
  const blocked = { status: "blocked", reason: "definition_in_use" };
  assert.deepEqual(
    update("task", "00000000-0000-4000-8000-000000abcd11", {
      instruction: "別の指示",
    }),
    blocked,
  );
  assert.deepEqual(
    update("objective", "00000000-0000-4000-8000-000000abcd16", {
      purpose: "別の目的",
    }),
    blocked,
  );
  assert.deepEqual(fs.readFileSync(target(...task)), taskBefore);
  assert.deepEqual(fs.readFileSync(target(...owner)), ownerBefore);
  const pending = target(
    "works",
    "tasks",
    "00000000-0000-4000-8000-000000abcd1f.json.pending",
  );
  fs.writeFileSync(pending, "unconfirmed publication");
  const unknown = update("task", "00000000-0000-4000-8000-000000abcd1f", {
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
  const file = target(
    "works",
    "tasks",
    "00000000-0000-4000-8000-000000abcd1f.json",
  );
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
        "00000000-0000-4000-8000-000000abcd1f",
        { definition: { instruction } },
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
          id: "00000000-0000-4000-8000-000000abcd1f",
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
        "00000000-0000-4000-8000-000000abcd1f",
        { definition: { instruction: "失効" } },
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
  write(["works", "objectives", "00000000-0000-4000-8000-000000abcd19.json"], {
    id: "00000000-0000-4000-8000-000000abcd19",
    taskIds: ["00000000-0000-4000-8000-000000abcd1f"],
    state: "idle",
  });
  for (const [kind, list, firstId, lastId] of [
    [
      "objectives",
      listAuthorizedWorkObjectives,
      "00000000-0000-4000-8000-000000abcd16",
      "00000000-0000-4000-8000-000000abcd19",
    ],
    [
      "tasks",
      listAuthorizedWorkTasks,
      "00000000-0000-4000-8000-000000abcd0a",
      "00000000-0000-4000-8000-000000abcd1f",
    ],
  ] as const) {
    const early = target(
      "works",
      kind,
      "00000000-0000-4000-8000-000000abcd01.json.pending",
    );
    const late = target(
      "works",
      kind,
      "00000000-0000-4000-8000-000000abcd22.json.pending",
    );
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
      const id = "00000000-0000-4000-8000-000000abcd16";
      const file = target("works", "objectives", `${id}.json`);
      const pending = `${file}.pending`;
      const lock = target("lock", scopeName("objective", id));
      const peer = target(
        "works",
        "tasks",
        "00000000-0000-4000-8000-000000abcd0a.json",
      );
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
          { definition: { purpose } },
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
      const id = "00000000-0000-4000-8000-000000abcd16";
      const file = target("works", "objectives", `${id}.json`);
      const pending = `${file}.pending`;
      const lock = target("lock", scopeName("objective", id));
      const other = target(
        "works",
        "tasks",
        "00000000-0000-4000-8000-000000abcd0a.json",
      );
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
          { definition: { purpose: "変更後の目的" } },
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

test("Taskの定義は所属・進行・途中版と現在の認可から許可操作を返す", (t) => {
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
  const standaloneActions = ["start", "rename", "update", "delete"];
  assert.deepEqual(
    actions("00000000-0000-4000-8000-000000abcd1f"),
    standaloneActions,
  );
  assert.deepEqual(actions("00000000-0000-4000-8000-000000abcd1f", false), []);
  assert.deepEqual(
    actions("00000000-0000-4000-8000-000000abcd0a"),
    standaloneActions,
  );
  const objectiveFile = target(
    "works",
    "objectives",
    "00000000-0000-4000-8000-000000abcd16.json",
  );
  fs.writeFileSync(`${objectiveFile}.pending`, "{");
  assert.deepEqual(actions("00000000-0000-4000-8000-000000abcd0a"), []);
  assert.deepEqual(actions("00000000-0000-4000-8000-000000abcd1f"), [
    "start",
    "rename",
    "update",
  ]);
  fs.unlinkSync(`${objectiveFile}.pending`);
  assert.equal(
    admitAsAccessPrincipal(access, objective, () => true).status,
    "queued",
  );
  assert.deepEqual(actions("00000000-0000-4000-8000-000000abcd0a"), ["rename"]);
  assert.deepEqual(actions("00000000-0000-4000-8000-000000abcd11"), [
    "rename",
    "delete",
  ]);
  assert.deepEqual(
    actions("00000000-0000-4000-8000-000000abcd1f"),
    standaloneActions,
  );
  const standalone = admitAsAccessPrincipal(
    access,
    {
      requester: testRequester,
      kind: "task",
      taskId: "00000000-0000-4000-8000-000000abcd1f",
      workspaceId: isolated,
    },
    () => true,
  );
  assert.equal(standalone.status, "queued");
  assert.deepEqual(actions("00000000-0000-4000-8000-000000abcd1f"), ["rename"]);
});

test("定義の読取り中に認可が失効した場合は確定した本文も返さない", (t) => {
  const { root, target } = fixture(t);
  for (const [kind, directory, id] of [
    ["objective", "objectives", "00000000-0000-4000-8000-000000abcd16"],
    ["task", "tasks", "00000000-0000-4000-8000-000000abcd0a"],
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
  const task = admitAsAccessPrincipal(
    access,
    {
      requester: testRequester,
      kind: "task",
      taskId: "00000000-0000-4000-8000-000000abcd1f",
      workspaceId: "direct",
    },
    () => true,
  );
  assert.equal(task.status, "queued");
  write(["works", "objectives", "00000000-0000-4000-8000-000000abcd16.json"], {
    id: "00000000-0000-4000-8000-000000abcd16",
    taskIds: [
      "00000000-0000-4000-8000-000000abcd0a",
      "00000000-0000-4000-8000-000000abcd11",
      "00000000-0000-4000-8000-000000abcd07",
    ],
    state: "idle",
    definition: { ...objectiveDefinition, milestoneId: "Phase1" },
  });
  for (const [directory, id] of [
    ["objectives", "00000000-0000-4000-8000-000000abcd16"],
    ["tasks", "00000000-0000-4000-8000-000000abcd0a"],
    ["tasks", "00000000-0000-4000-8000-000000abcd1f"],
    ["tasks", "00000000-0000-4000-8000-000000abcd07"],
  ] as const) {
    fs.writeFileSync(target("works", directory, `${id}.json.pending`), "{");
  }
  assert.deepEqual(
    listAuthorizedWorkTasks(access, { limit: 10, milestoneId: "Phase1" }),
    {
      status: "available",
      value: {
        tasks: [
          {
            taskId: "00000000-0000-4000-8000-000000abcd0a",
            title: "試験の表示名",
            objectiveId: "00000000-0000-4000-8000-000000abcd16",
          },
          {
            taskId: "00000000-0000-4000-8000-000000abcd11",
            title: "試験の表示名",
            objectiveId: "00000000-0000-4000-8000-000000abcd16",
          },
        ],
        continuation: null,
      },
    },
  );
  const view = readAuthorizedWorkDefinition(
    access,
    "objective",
    "00000000-0000-4000-8000-000000abcd16",
    () => true,
  );
  assert.equal(view.status, "available");
  assert.deepEqual(view.value, {
    kind: "objective",
    id: "00000000-0000-4000-8000-000000abcd16",
    title: "試験の表示名",
    definition: { ...objectiveDefinition, milestoneId: "Phase1" },
    taskIds: [
      "00000000-0000-4000-8000-000000abcd0a",
      "00000000-0000-4000-8000-000000abcd11",
    ],
    dependencies: [],
  });
  const taskView = readAuthorizedWorkDefinition(
    access,
    "task",
    "00000000-0000-4000-8000-000000abcd0a",
    () => true,
    () => true,
  );
  assert.equal(taskView.status, "available");
  assert.ok("availableActions" in taskView.value);
  assert.deepEqual(taskView.value.availableActions, []);
  assert.deepEqual(
    readAuthorizedWorkDefinition(
      access,
      "task",
      "00000000-0000-4000-8000-000000abcd07",
      () => true,
    ),
    { status: "missing" },
  );
  assert.deepEqual(readWorkAttemptState(access, task.taskId, task.attemptId), {
    status: "available",
    value: {
      taskId: task.taskId,
      attemptId: task.attemptId,
      workspaceId: "direct",
      state: "accepted",
    },
  });
  assert.deepEqual(
    readWorkAttemptState(
      access,
      "00000000-0000-4000-8000-000000abcd07",
      task.attemptId,
    ),
    {
      status: "missing",
    },
  );
  fs.writeFileSync(target("works", "tasks", `${task.taskId}.json`), "{");
  assert.deepEqual(readWorkAttemptState(access, task.taskId, task.attemptId), {
    status: "blocked",
    reason: "storage_unavailable",
  });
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
      const admitted = admitAsAccessPrincipal(
        access,
        {
          requester: testRequester,
          kind: "task",
          taskId: "00000000-0000-4000-8000-000000abcd1f",
          workspaceId: "direct",
        },
        () => true,
      );
      assert.equal(admitted.status, "queued");
      const observeTask = () =>
        readAuthorizedWorkDefinition(
          access,
          "task",
          admitted.taskId,
          () => true,
        );
      const observeAttempt = () =>
        readWorkAttemptState(access, admitted.taskId, admitted.attemptId);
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
      if (kind === "task-id-mismatch")
        record.id = "00000000-0000-4000-8000-000000abcd06";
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
    admitAsAccessPrincipal(
      access,
      {
        requester: testRequester,
        kind: "task",
        taskId: "00000000-0000-4000-8000-000000abcd1f",
        workspaceId: incomplete,
      },
      () => true,
    ).status,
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

/** 手元のコピーを変える操作は、実行枠に続けて登録の排他も待たずに取る。 @trace PRL-IT-013 */
test("実行枠と登録の排他を固定順で取り、競合は待たずにworkspace_busyで返す", (t) => {
  const { root, target, write } = fixture(t);
  write(["workspaces", isolated, "workspace.json"], { name: "独立" });
  const registration = target(
    "lock",
    scopeName("workspace-registration", "repository"),
  );
  let observed = false;
  const held = runAuthorizedWorkWorkspaceMutation(
    root,
    "direct",
    () => true,
    (current) => {
      observed = fs.existsSync(registration) && current();
      // 登録の排他を保持している間は、別の操作の登録の取得が待たずに止まる。
      return runAuthorizedWorkWorkspaceMutation(
        root,
        isolated,
        () => true,
        () => assert.fail("登録が使用中なら処置しない"),
        { includeRegistration: true },
      );
    },
    { includeRegistration: true },
  );
  assert.equal(observed, true);
  assert.deepEqual(held, {
    status: "completed",
    value: { status: "blocked", reason: "workspace_busy" },
  });
  assert.deepEqual(fs.readdirSync(target("lock")), []);
  // 指定がなければ登録の排他を取らない（従来どおり）。
  assert.deepEqual(
    runAuthorizedWorkWorkspaceMutation(
      root,
      isolated,
      () => true,
      () => fs.existsSync(registration),
    ),
    { status: "completed", value: false },
  );
});

/** 登録と実行枠の解放をどちらも確かめられない場合も、両方の解放を試み、消せないロックを残す。 @trace PRL-IT-013 */
test("登録と実行枠の解放が不確定なら、両方の解放を試みて未確定で返し、ロックを消さない", (t) => {
  const { root, target, write } = fixture(t);
  write(["workspaces", isolated, "workspace.json"], { name: "独立" });
  const registration = target(
    "lock",
    scopeName("workspace-registration", "repository"),
  );
  const execution = target("lock", scopeName("dispatch", "direct"));
  const replaced: string[] = [];
  const result = runAuthorizedWorkWorkspaceMutation(
    root,
    "direct",
    () => true,
    () => {
      // 保持中のロックを別の内容へ置き換え、解放の照合を両方とも失敗させる。
      for (const file of [registration, execution]) {
        if (!fs.existsSync(file)) continue;
        fs.writeFileSync(file, Buffer.from("replaced"));
        replaced.push(file);
      }
      return "mutated";
    },
    { includeRegistration: true },
  );
  assert.deepEqual(replaced, [registration, execution]);
  assert.deepEqual(result, { status: "unconfirmed", started: true });
  // 解放を確かめられないロックは消さない（参照は内部の未確定結果に両方残る）。
  for (const file of replaced)
    assert.equal(fs.readFileSync(file, "utf8"), "replaced");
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
    [
      {
        taskId: "00000000-0000-4000-8000-000000abcd11",
        requires: "00000000-0000-4000-8000-000000abcd0a",
      },
    ],
  ]) {
    const { root, read, write } = fixture(t);
    const authority = {
      root: { directory: root },
      principalId: "principal-a",
      revalidate: () => true,
    };
    const request = {
      requester: testRequester,
      kind: "objective",
      objectiveId: "00000000-0000-4000-8000-000000abcd16",
      workspaceId: "direct",
    } as const;
    const graph = {
      id: request.objectiveId,
      state: "idle",
      taskIds: [
        "00000000-0000-4000-8000-000000abcd11",
        "00000000-0000-4000-8000-000000abcd0a",
      ],
      dependencies,
    };
    write(
      ["works", "objectives", "00000000-0000-4000-8000-000000abcd16.json"],
      graph,
    );
    const accepted = admitAsAccessPrincipal(authority, request, () => true);
    assert.equal(accepted.status, "queued");
    const item = { taskId: accepted.taskId, attemptId: accepted.attemptId };
    assert.equal(
      item.taskId,
      dependencies.length
        ? "00000000-0000-4000-8000-000000abcd0a"
        : "00000000-0000-4000-8000-000000abcd11",
    );
    assert.deepEqual(
      read("works", "objectives", "00000000-0000-4000-8000-000000abcd16.json"),
      {
        definition: objectiveDefinition,
        title: "試験の表示名",
        ...graph,
        state: "waiting",
        workspaceId: "direct",
        first: item,
        requester: { kind: "local", principalId: "principal-a" },
      },
    );
    const taskBefore = read("works", "tasks", `${item.taskId}.json`);
    assert.deepEqual(
      admitAsAccessPrincipal(authority, request, () => true),
      accepted,
    );
    assert.deepEqual(
      admitAsAccessPrincipal(
        authority,
        { ...request, workspaceId: isolated },
        () => true,
      ),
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
  const held = hold(
    target,
    "objective",
    "00000000-0000-4000-8000-000000abcd16",
  );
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
    result = admitAsAccessPrincipal(
      authority,
      {
        requester: testRequester,
        kind: "objective",
        objectiveId: "00000000-0000-4000-8000-000000abcd16",
        workspaceId: "direct",
      },
      () => true,
    );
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
        objectiveId: "00000000-0000-4000-8000-000000abcd16",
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
    requester: testRequester,
    kind: "objective",
    objectiveId: "00000000-0000-4000-8000-000000abcd16",
    workspaceId: "direct",
  } as const;
  write(["works", "objectives", "00000000-0000-4000-8000-000000abcd16.json"], {
    id: request.objectiveId,
    state: "idle",
    taskIds: ["00000000-0000-4000-8000-000000abcd0a"],
    dependencies: [
      {
        taskId: "00000000-0000-4000-8000-000000abcd0a",
        requires: "00000000-0000-4000-8000-000000abcd1f",
      },
    ],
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
    result = admitAsAccessPrincipal(authority, request, () => true);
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
  assert.deepEqual(
    read("works", "tasks", "00000000-0000-4000-8000-000000abcd0a.json"),
    {
      definition: taskDefinition,
      id: "00000000-0000-4000-8000-000000abcd0a",
      objectiveId: request.objectiveId,
      title: "試験の表示名",
      attempts: [],
    },
  );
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
  const request = {
    requester: testRequester,
    kind: "task",
    taskId: "00000000-0000-4000-8000-000000abcd1f",
    workspaceId,
  } as const;
  const accepted = admitAsAccessPrincipal(access, request, () => true);
  assert.equal(accepted.status, "queued");
  const { taskId, attemptId } = accepted;
  assert.match(attemptId, /^[a-f0-9-]{36}$/);
  const item = { taskId, attemptId };
  const identity = { ...item, workspaceId };
  assert.deepEqual(read("workspaces", workspaceId, "queue.json"), [item]);
  assert.deepEqual(readWorkAttemptState(access, taskId, attemptId), {
    status: "available",
    value: { ...identity, state: "accepted" },
  });
  const prepared = await prepareWorkHandoff(root, workspaceId);
  assert.equal(prepared.status, "prepared");
  assert.equal(
    prepared.settle({ cleanup: "confirmed", outcome: "paused" }).status,
    "settled",
  );
  assert.deepEqual(readWorkAttemptState(access, taskId, attemptId), {
    status: "available",
    value: { ...identity, state: "paused" },
  });
  assert.deepEqual(
    admitAsAccessPrincipal(access, request, () => true),
    {
      status: "blocked",
      reason: "task_in_use",
    },
  );
  assert.deepEqual(read("workspaces", workspaceId, "queue.json"), []);
  assert.deepEqual(
    readWorkAttemptState(
      access,
      "00000000-0000-4000-8000-000000abcd0a",
      attemptId,
    ),
    {
      status: "missing",
    },
  );
});

test("Task保存直後の認可失効ではQueueを更新せず保存済みAttemptを回復記録へ結ぶ", (t) => {
  const { root, read, target } = fixture(t);
  const taskId = "00000000-0000-4000-8000-000000abcd1f";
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
      admitAsAccessPrincipal(
        access,
        {
          requester: testRequester,
          kind: "task",
          taskId,
          workspaceId: "direct",
        },
        () => true,
      ),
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
      fixtureWriteRecoveryId(file),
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
    id: "00000000-0000-4000-8000-000000abcd0c",
    objectiveId: "00000000-0000-4000-8000-000000abcd0b",
    definition: taskDefinition,
  };
  const graph = {
    kind: "objective",
    id: "00000000-0000-4000-8000-000000abcd0b",
    definition: objectiveDefinition,
  };
  assert.deepEqual(createTestDefinition(root, task), {
    status: "blocked",
    reason: "membership_unconfirmed",
  });
  assert.deepEqual(createTestDefinition(root, graph), {
    status: "created",
    id: graph.id,
  });
  assert.deepEqual(createTestDefinition(root, task), {
    status: "created",
    id: task.id,
  });
  assert.deepEqual(
    createTestDefinition(root, { ...graph, taskIds: [task.id] }),
    {
      status: "blocked",
      reason: "invalid_input",
    },
  );
  const request = { ...objective, objectiveId: graph.id, firstTaskId: task.id };
  const item = { taskId: task.id, attemptId: request.attemptId };
  assert.deepEqual(
    admitFixtureWork(root, request, () => true),
    { status: "queued", ...item },
  );
  assert.deepEqual(read("workspaces", "direct", "queue.json"), [item]);
  const prepared = await prepareWorkHandoff(root, "direct");
  assert.equal(prepared.status, "prepared");
  assert.deepEqual(prepared.definition, taskDefinition);
  assert.ok(Object.isFrozen(prepared.definition));
  assert.ok(Object.isFrozen(prepared.definition.allowedPaths));
  assert.deepEqual(
    createTestDefinition(root, {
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
  const access = {
    root: { directory: root },
    principalId: "work-editor",
    revalidate: () => true,
  };
  assert.equal(
    setAuthorizedWorkObjectivePaused(access, graph.id, true).status,
    "saved",
  );
  assert.deepEqual(
    resumePausedObjectiveTail(
      access,
      { objectiveId: graph.id, workspaceId: "direct", first: item },
      item,
      prepared.launch.reference.generation,
    ),
    { status: "queued", ...item },
  );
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
      admitAsAccessPrincipal(
        access,
        {
          requester: testRequester,
          kind: "task",
          taskId: "00000000-0000-4000-8000-000000abcd1f",
          workspaceId: "direct",
        },
        () => true,
      ),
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

test("試行受付の最終認可中に回復記録を差し替えると古い回復IDを返さない", (t) => {
  const { root, read, target } = fixture(t);
  const lock = hold(target, "queue", "direct");
  let published: string | undefined;
  let replacement: Buffer | undefined;
  const rename = fs.renameSync;
  const observe = t.mock.method(
    fs,
    "renameSync",
    (...args: Parameters<typeof rename>) => {
      rename(...args);
      if (
        typeof args[1] === "string" &&
        path.dirname(args[1]) === target("recovery")
      )
        published = args[1];
    },
  );
  try {
    const result = admitAsAccessPrincipal(
      {
        root: { directory: root },
        principalId: "principal-a",
        revalidate: () => {
          if (published && !replacement) {
            const record = JSON.parse(fs.readFileSync(published, "utf8"));
            replacement = encodeRecord({
              ...record,
              source: {
                ...record.source,
                taskId: "00000000-0000-4000-8000-000000abcd1b",
              },
            });
            fs.writeFileSync(published, replacement);
          }
          return true;
        },
      },
      {
        requester: testRequester,
        kind: "task",
        taskId: "00000000-0000-4000-8000-000000abcd1f",
        workspaceId: "direct",
      },
      () => true,
    );
    assert.equal(result.status, "unconfirmed");
    assert.ok(published && replacement);
    assert.ok(
      "taskId" in result &&
        result.taskId === "00000000-0000-4000-8000-000000abcd1f",
    );
    assert.equal("recoveryId" in result, false);
    assert.deepEqual(fs.readFileSync(published), replacement);
  } finally {
    observe.mock.restore();
    assert.equal(lock.release(), true);
  }
  assert.deepEqual(read("workspaces", "direct", "queue.json"), []);
});

test("回復記録を読む最後のcloseで同じ実体の本文が変わると所在を確認できない", (t) => {
  const { root, target } = fixture(t);
  const authority = observeWorkDefinitionRepository({
    root: { directory: root },
    principalId: "principal-a",
    revalidate: () => true,
  });
  assert.ok(authority);
  const record = captureWorkWriteRecovery(authority)?.(
    { locks: [], publication: "unconfirmed" },
    {
      kind: "attempt",
      taskId: "00000000-0000-4000-8000-000000cdef15",
      attemptId: "attempt-a",
      workspaceId: "direct",
    },
    "identified",
  );
  assert.ok(record);
  assert.equal(record.isCurrent(), true);
  const file = target("recovery", `${record.id}.json`);
  const before = fs.readFileSync(file);
  const replacement = Buffer.from(
    before
      .toString("utf8")
      .replace(
        '"00000000-0000-4000-8000-000000cdef15"',
        '"00000000-0000-4000-8000-000000cdef16"',
      ),
  );
  assert.notDeepEqual(replacement, before);
  assert.equal(replacement.length, before.length);
  const stamp = fs.statSync(file);
  const open = fs.openSync;
  const close = fs.closeSync;
  let descriptor: number | undefined;
  const seeOpen = t.mock.method(
    fs,
    "openSync",
    (...args: Parameters<typeof open>) => {
      const opened = open(...args);
      if (args[0] === file && args[1] === "r") descriptor = opened;
      return opened;
    },
  );
  const replace = t.mock.method(fs, "closeSync", (closing: number) => {
    close(closing);
    if (closing !== descriptor) return;
    descriptor = undefined;
    fs.writeFileSync(file, replacement);
    fs.utimesSync(file, stamp.atime, new Date(stamp.mtimeMs + 2_000));
  });
  try {
    assert.equal(record.isCurrent(), false);
  } finally {
    replace.mock.restore();
    seeOpen.mock.restore();
  }
  assert.deepEqual(fs.readFileSync(file), replacement);
});

/** 回復参照が確定している対照から、最後に同じファイルを読む箇所を選ぶ。 */
function observeRecoveryReadRevocation(
  t: test.TestContext,
  file: string,
  read: () => unknown,
  setAuthorized: (value: boolean) => void,
  at: "body" | "attributes" | "directory" = "body",
) {
  const open = fs.openSync;
  const close = fs.closeSync;
  const stat = fs.lstatSync;
  let reads = 0;
  let revokeAt = 0;
  let lastDescriptor: number | undefined;
  let lastReadClosed = false;
  const observe = t.mock.method(
    fs,
    "openSync",
    (...args: Parameters<typeof open>) => {
      const descriptor = open(...args);
      if (args[0] === file && args[1] === "r" && ++reads === revokeAt) {
        if (at === "body") setAuthorized(false);
        else lastDescriptor = descriptor;
      }
      return descriptor;
    },
  );
  const closed = t.mock.method(fs, "closeSync", (descriptor: number) => {
    close(descriptor);
    if (descriptor !== lastDescriptor) return;
    lastDescriptor = undefined;
    lastReadClosed = true;
  });
  const attributes = t.mock.method(
    fs,
    "lstatSync",
    (...args: Parameters<typeof stat>) => {
      const result = stat(...args);
      if (
        args[0] === (at === "directory" ? path.dirname(file) : file) &&
        lastReadClosed
      ) {
        lastReadClosed = false;
        setAuthorized(false);
      }
      return result;
    },
  );
  try {
    setAuthorized(true);
    const authorized = read();
    assert.ok(
      authorized &&
        typeof authorized === "object" &&
        "recoveryId" in authorized &&
        authorized.recoveryId,
    );
    assert.ok(reads > 0);
    revokeAt = reads;
    reads = 0;
    const result = read();
    assert.equal(reads, revokeAt);
    return result;
  } finally {
    attributes.mock.restore();
    closed.mock.restore();
    observe.mock.restore();
    setAuthorized(true);
  }
}

test("書込み回復の公開読取りが認可を失った場合は記録を開示しない", (t) => {
  const { root, target, write } = fixture(t);
  const taskId = "00000000-0000-4000-8000-000000abcd1f";
  const attemptId = "attempt-one";
  const workspaceId = "direct";
  write(["works", "tasks", `${taskId}.json`], {
    id: taskId,
    objectiveId: null,
    attempts: [
      {
        id: attemptId,
        origin: "task",
        workspaceId,
        requester: { kind: "local", principalId: "test-work-owner" },
        launchGeneration: randomUUID(),
        state: "terminal",
        outcome: "completed",
      },
    ],
  });
  const access = {
    root: { directory: root },
    principalId: "principal-a",
    revalidate: () => true,
  };
  const authority = observeWorkDefinitionRepository(access);
  assert.ok(authority);
  const recovery = captureWorkWriteRecovery(authority)?.(
    { locks: [], publication: "unconfirmed" },
    { kind: "attempt", taskId, attemptId, workspaceId },
  );
  assert.ok(recovery);
  const file = target("recovery", `${recovery.id}.json`);
  let allowed = true;
  const readPublicRecovery = () => {
    const record = readWorkWriteRecovery(
      { ...access, purpose: "recovery", revalidate: () => allowed },
      recovery.id,
    );
    return record.status === "recorded"
      ? { ...record, recoveryId: recovery.id }
      : record;
  };
  assert.deepEqual(
    observeRecoveryReadRevocation(
      t,
      file,
      readPublicRecovery,
      (current) => {
        allowed = current;
      },
      "attributes",
    ),
    { status: "unconfirmed" },
  );
});

/** 同じObjectiveへの次の実Writerだけが、元の未公開登録を判定して閉じる。 @trace PRL-IT-012 */
test("所属Taskの作成中断は、公開済みを残し未公開だけを次の書込みで取り消す", async (t) => {
  for (const at of [
    "intent-pending",
    "before-draft",
    "index-pending",
    "index-pending-without-draft",
    "before-publication",
    "after-publication",
    "delete-target",
    "end-idle",
    "retained-task-lock",
    "changed-index",
    "foreign-reference",
    "foreign-first",
    "foreign-deleting",
    "changed-task-draft",
    "orphan-draft",
    "rollback-pending",
  ] as const) {
    await t.test(at, (t) => {
      const { root, target, write } = fixture(t);
      const ownerId = objective.objectiveId;
      const objectiveName = `${ownerId}.json`;
      const owner = target("works", "objectives", objectiveName);
      const recovery = target("recovery");
      const tasks = target("works", "tasks");
      const rawOwner = () => JSON.parse(fs.readFileSync(owner, "utf8"));
      const before = fs.readFileSync(owner);
      const create = (title: string, ownerId: string) =>
        createTestDefinition(root, {
          kind: "task",
          title,
          objectiveId: ownerId,
          definition: taskDefinition,
          requires: [first.taskId],
        });
      const open = fs.openSync;
      const rename = fs.renameSync;
      const fault =
        at === "before-draft"
          ? t.mock.method(
              fs,
              "openSync",
              (...args: Parameters<typeof open>) => {
                if (
                  typeof args[0] === "string" &&
                  path.dirname(args[0]) === recovery &&
                  path.basename(args[0]).startsWith("member-draft.") &&
                  args[1] === "wx"
                )
                  throw Error("fixture_before_member_draft");
                return open(...args);
              },
            )
          : t.mock.method(
              fs,
              "renameSync",
              (...args: Parameters<typeof rename>) => {
                if (
                  at === "intent-pending" &&
                  typeof args[1] === "string" &&
                  path.dirname(args[1]) === recovery &&
                  path.basename(args[1]).includes("+member.")
                )
                  throw Error("fixture_intent_interrupted");
                if (
                  (at === "index-pending" ||
                    at === "index-pending-without-draft" ||
                    at === "end-idle") &&
                  args[1] === owner
                )
                  throw Error("fixture_index_interrupted");
                const isTask =
                  typeof args[1] === "string" &&
                  path.dirname(args[1]) === tasks;
                if (isTask && at !== "after-publication")
                  throw Error("fixture_task_unpublished");
                rename(...args);
                if (isTask) throw Error("fixture_task_reply_lost");
              },
            );
      let result: ReturnType<typeof create>;
      try {
        result = create("先に受け付けたTask", ownerId);
      } finally {
        fault.mock.restore();
      }
      assert.equal(result.status, "unconfirmed");
      assert.ok(
        "recoveryId" in result &&
          typeof result.recoveryId === "string" &&
          result.recoveryId.startsWith("work-write."),
      );
      assert.ok("id" in result && typeof result.id === "string");
      const firstId = result.id;
      const originalRecords = fs
        .readdirSync(recovery)
        .filter((name) => name.includes("+member."));
      assert.equal(originalRecords.length, 1);
      const originalRecord = originalRecords[0];
      assert.ok(originalRecord);
      const draftName = `member-draft.${ownerId}.${firstId}.json`;
      const access = {
        root: { directory: root },
        principalId: "test-work-owner",
        revalidate: () => true,
      };
      if (
        at === "changed-index" ||
        at === "foreign-reference" ||
        at === "foreign-first" ||
        at === "foreign-deleting" ||
        at === "changed-task-draft" ||
        at === "intent-pending" ||
        at === "index-pending-without-draft" ||
        at === "orphan-draft"
      ) {
        if (at === "changed-index")
          write(["works", "objectives", objectiveName], {
            ...rawOwner(),
            title: "不明な変更を加えた索引",
          });
        if (at === "changed-task-draft")
          write(["recovery", draftName], {
            id: firstId,
            objectiveId: ownerId,
            title: "元と異なる途中版",
          });
        if (at === "intent-pending") {
          assert.ok(originalRecord.endsWith(".pending"));
          assert.equal(
            JSON.parse(
              fs.readFileSync(path.join(recovery, originalRecord), "utf8"),
            ).id,
            result.recoveryId,
          );
          assert.deepEqual(fs.readFileSync(owner), before);
          assert.deepEqual(fs.readdirSync(target("lock")), []);
          assert.ok(!fs.existsSync(target("recovery", draftName)));
          assert.ok(!fs.existsSync(`${owner}.pending`));
          assert.ok(!fs.existsSync(path.join(tasks, `${firstId}.json`)));
          assert.ok(
            !fs.existsSync(path.join(tasks, `${firstId}.json.pending`)),
          );
        }
        if (at === "index-pending-without-draft") {
          fs.unlinkSync(target("recovery", draftName));
          assert.ok(fs.existsSync(`${owner}.pending`));
        }
        if (at === "orphan-draft")
          fs.unlinkSync(target("recovery", originalRecord));
        const saved = fs.readFileSync(owner);
        const other = createTestDefinition(root, {
          kind: "objective",
          title: "別のObjective",
          definition: objectiveDefinition,
        });
        assert.equal(other.status, "created");
        const otherTask = create("影響のないTask", other.id);
        assert.equal(otherTask.status, "created");
        const otherParts = ["works", "objectives", `${other.id}.json`];
        const otherFile = target(...otherParts);
        const foreignReference =
          at === "foreign-reference"
            ? { dependencies: [{ taskId: otherTask.id, requires: firstId }] }
            : at === "foreign-first"
              ? {
                  state: "ended",
                  requester: { kind: "local", principalId: "test-work-owner" },
                  workspaceId: "direct",
                  first: { taskId: firstId, attemptId: randomUUID() },
                }
              : at === "foreign-deleting"
                ? { deleting: { taskIds: [firstId] } }
                : undefined;
        if (foreignReference)
          write(otherParts, {
            ...JSON.parse(fs.readFileSync(otherFile, "utf8")),
            ...foreignReference,
          });
        const otherBefore = fs.readFileSync(otherFile);
        assert.equal(
          create("同じObjectiveの新規Task", ownerId).status,
          "blocked",
        );
        assert.deepEqual(fs.readFileSync(owner), saved);
        assert.deepEqual(fs.readFileSync(otherFile), otherBefore);
        assert.deepEqual(
          fs.readdirSync(recovery).filter((name) => name.includes("+member.")),
          at === "orphan-draft" ? [] : originalRecords,
        );
        if (at === "orphan-draft")
          assert.ok(fs.existsSync(target("recovery", draftName)));
        if (at === "index-pending-without-draft")
          assert.ok(fs.existsSync(`${owner}.pending`));
        return;
      }
      if (at === "delete-target") {
        assert.deepEqual(
          deleteAuthorizedWorkDefinition(access, "task", firstId),
          {
            status: "missing",
          },
        );
        assert.deepEqual(fs.readFileSync(owner), before);
      }
      if (at === "after-publication")
        assert.deepEqual(
          updateAuthorizedWorkDefinition(
            access,
            "task",
            firstId,
            { title: "公開済みTaskを改名" },
            () => true,
          ),
          { status: "updated", id: firstId },
        );
      if (at === "end-idle") {
        assert.deepEqual(endAuthorizedWorkObjective(access, ownerId), {
          status: "blocked",
          reason: "objective_inactive",
        });
        assert.deepEqual(fs.readFileSync(owner), before);
        assert.ok(!fs.existsSync(`${owner}.pending`));
        assert.ok(!fs.existsSync(target("recovery", draftName)));
        assert.ok(!fs.existsSync(path.join(recovery, originalRecord)));
      }
      if (at === "retained-task-lock") {
        const acquired = acquireWorkScopeLock(
          observeWorkStore(root, "direct"),
          "task",
          firstId,
        );
        assert.equal(acquired.status, "acquired");
        const lockFile = target("lock", acquired.lock.reference.name);
        const seenLock = fs.readFileSync(lockFile);
        const seenOwner = fs.readFileSync(owner);
        try {
          assert.equal(create("ロック残存中の登録", ownerId).status, "blocked");
          assert.deepEqual(fs.readFileSync(lockFile), seenLock);
          assert.deepEqual(fs.readFileSync(owner), seenOwner);
          assert.equal(acquired.lock.assertLive(), true);
          assert.ok(fs.existsSync(target("recovery", draftName)));
          const other = createTestDefinition(root, {
            kind: "objective",
            title: "別のObjective",
            definition: objectiveDefinition,
          });
          assert.equal(other.status, "created");
          assert.equal(
            createTestDefinition(root, {
              kind: "task",
              title: "別のObjectiveでは正常",
              objectiveId: other.id,
              definition: taskDefinition,
            }).status,
            "created",
          );
        } finally {
          assert.equal(acquired.lock.release(), true);
        }
      }
      if (at === "rollback-pending") {
        const failReverse = t.mock.method(
          fs,
          "renameSync",
          (...args: Parameters<typeof rename>) => {
            if (args[1] === owner) throw Error("fixture_rollback_interrupted");
            return rename(...args);
          },
        );
        try {
          assert.equal(
            create("取消の途中で止まったTask", ownerId).status,
            "blocked",
          );
          assert.ok(fs.existsSync(`${owner}.pending`));
          assert.deepEqual(fs.readFileSync(`${owner}.pending`), before);
          assert.deepEqual(
            fs
              .readdirSync(recovery)
              .filter((name) => name.includes("+member.")),
            originalRecords,
          );
        } finally {
          failReverse.mock.restore();
        }
      }
      const next = create("改めて作成したTask", ownerId);
      assert.equal(next.status, "created");
      assert.notEqual(next.id, firstId);
      const indexed = rawOwner();
      assert.equal(
        indexed.taskIds.includes(firstId),
        at === "after-publication",
      );
      assert.equal(indexed.taskIds.includes(next.id), true);
      assert.equal(
        indexed.dependencies.some(
          ({ taskId }: { taskId: string }) => taskId === firstId,
        ),
        at === "after-publication",
      );
      assert.equal(
        fs.existsSync(path.join(tasks, `${firstId}.json`)),
        at === "after-publication",
      );
      assert.equal(fs.existsSync(`${owner}.pending`), false);
      assert.deepEqual(
        fs
          .readdirSync(recovery)
          .filter(
            (name) =>
              name.includes("+member.") || name.startsWith("member-draft."),
          ),
        [],
      );
    });
  }
});

/** 所有者が判明する不整合は、同じ所属先だけを保全して止める。 @trace PRL-IT-012 */
test("所属Taskの回復名は別Objectiveを巻き込まず、同じ回復IDの重複時は取り消さない", (t) => {
  const { root, target } = fixture(t);
  const owner = objective.objectiveId;
  const other = createTestDefinition(root, {
    kind: "objective",
    title: "別の所属先",
    definition: objectiveDefinition,
  });
  assert.equal(other.status, "created");
  const create = (objectiveId: string) =>
    createTestDefinition(root, {
      kind: "task",
      title: "所属Task",
      objectiveId,
      definition: taskDefinition,
    });
  const recovery = target("recovery");
  const tasks = target("works", "tasks");
  const ownerFile = target("works", "objectives", `${owner}.json`);
  const rename = fs.renameSync;
  const stop = t.mock.method(
    fs,
    "renameSync",
    (...args: Parameters<typeof rename>) => {
      if (typeof args[1] === "string" && path.dirname(args[1]) === tasks)
        throw Error("fixture_task_unpublished");
      return rename(...args);
    },
  );
  let interrupted: ReturnType<typeof create>;
  try {
    interrupted = create(owner);
  } finally {
    stop.mock.restore();
  }
  assert.equal(interrupted.status, "unconfirmed");
  assert.ok(
    "recoveryId" in interrupted && typeof interrupted.recoveryId === "string",
  );
  const suffix = interrupted.recoveryId.slice("work-write.".length);
  const names = fs.readdirSync(recovery);
  const member = names.find((name) => name.endsWith(`+member.${suffix}.json`));
  assert.ok(member);
  const genuine = path.join(recovery, member);
  const draft = names.find((name) => name.startsWith(`member-draft.${owner}.`));
  assert.ok(draft);
  const confirmed = [genuine, path.join(recovery, draft), ownerFile];
  const before = confirmed.map((file) => fs.readFileSync(file));
  const duplicateBase = path.join(
    recovery,
    writeRecoveryRecordName(interrupted.recoveryId, {
      taskId: randomUUID(),
      objectiveId: other.id,
      memberCreation: true,
    }),
  );
  const blocked = { status: "blocked", reason: "storage_unavailable" };
  for (const duplicate of [
    duplicateBase,
    `${duplicateBase}.pending`,
    `${duplicateBase}.bad`,
  ]) {
    fs.writeFileSync(duplicate, "同じ回復IDの別候補", { flag: "wx" });
    assert.deepEqual(create(owner), blocked);
    assert.deepEqual(
      confirmed.map((file) => fs.readFileSync(file)),
      before,
    );
    assert.deepEqual(fs.readdirSync(target("lock")), []);
    assert.equal(fs.readFileSync(duplicate, "utf8"), "同じ回復IDの別候補");
    fs.unlinkSync(duplicate);
  }
  const damaged = path.join(
    recovery,
    member.replace(`.${suffix}.json`, ".bad.json"),
  );
  fs.renameSync(genuine, damaged);
  const damagedBytes = fs.readFileSync(damaged);
  const indexBytes = fs.readFileSync(ownerFile);
  assert.deepEqual(create(owner), blocked);
  const newTask = create(other.id);
  assert.equal(newTask.status, "created");
  assert.equal(
    deleteAuthorizedWorkDefinition(
      {
        root: { directory: root },
        principalId: "test-work-owner",
        revalidate: () => true,
      },
      "task",
      newTask.id,
    ).status,
    "deleted",
  );
  assert.deepEqual(fs.readFileSync(damaged), damagedBytes);
  assert.deepEqual(fs.readFileSync(ownerFile), indexBytes);
  assert.deepEqual(fs.readdirSync(target("lock")), []);
});

/** 作成中断とロック解放不明を、一つの作成Intentと通常の技術証跡に分ける。 @trace PRL-IT-012 */
test("所属Taskの公開と解放が不明でも、作成中の記録は二重にしない", async (t) => {
  for (const publicationConfirmed of [false, true]) {
    await t.test(publicationConfirmed ? "公開済み" : "未公開", (t) => {
      const { root, target } = fixture(t);
      const owner = objective.objectiveId;
      const tasks = target("works", "tasks");
      const recovery = target("recovery");
      let taskId: string | undefined;
      let observedRelease = false;
      const rename = fs.renameSync;
      const remove = fs.rmSync;
      const move = t.mock.method(
        fs,
        "renameSync",
        (...args: Parameters<typeof rename>) => {
          if (typeof args[1] === "string" && path.dirname(args[1]) === tasks) {
            taskId = path.basename(args[1], ".json");
            if (!publicationConfirmed)
              throw Error("fixture_before_task_publication");
          }
          return rename(...args);
        },
      );
      const release = t.mock.method(
        fs,
        "rmSync",
        (...args: Parameters<typeof remove>) => {
          if (taskId && args[0] === target("lock", scopeName("task", taskId))) {
            remove(...args);
            observedRelease = true;
            throw Error("fixture_after_physical_lock_release");
          }
          return remove(...args);
        },
      );
      const create = (title: string) =>
        createTestDefinition(root, {
          kind: "task",
          objectiveId: owner,
          title,
          definition: taskDefinition,
          requires: [first.taskId],
        });
      const result = (() => {
        try {
          return create("ロック解放の通知が失われる");
        } finally {
          release.mock.restore();
          move.mock.restore();
        }
      })();
      assert.equal(observedRelease, true);
      assert.ok(taskId);
      assert.equal(result.status, "unconfirmed");
      assert.ok(
        "recoveryId" in result && typeof result.recoveryId === "string",
      );
      const records = fs
        .readdirSync(recovery)
        .filter((name) => name.startsWith("work-write."));
      const member = records.filter((name) => name.includes("+member."));
      const technical = records.filter((name) => !name.includes("+member."));
      assert.equal(member.length, publicationConfirmed ? 0 : 1);
      assert.equal(technical.length, 1);
      const readJournal = (name: string | undefined) => {
        assert.ok(name);
        return JSON.parse(fs.readFileSync(path.join(recovery, name), "utf8"));
      };
      const technicalRecord = readJournal(technical[0]);
      assert.equal(technicalRecord.source.id, taskId);
      assert.equal(technicalRecord.source.objectiveId, owner);
      assert.equal(technicalRecord.locks.length, 1);
      assert.equal(technicalRecord.locks[0].name, scopeName("task", taskId));
      assert.equal(
        result.recoveryId,
        publicationConfirmed ? technicalRecord.id : readJournal(member[0]).id,
      );
      assert.equal(create("次の同じObjectiveへの書込み").status, "created");
      assert.equal(
        fs.existsSync(path.join(tasks, `${taskId}.json`)),
        publicationConfirmed,
      );
      assert.ok(
        !fs.readdirSync(recovery).some((name) => name.includes("+member.")),
      );
    });
  }
});

test("Host Process: 別プロセスから同じタイトルを登録しても、別々のTaskとして所属を保存する", async (t) => {
  const { root, target, read } = fixture(t);
  const url = new URL("../../src/definition/crud.ts", import.meta.url).href;
  const inputs = [
    {
      kind: "task",
      title: "共通のTask名",
      objectiveId: "00000000-0000-4000-8000-000000abcd09",
      definition: taskDefinition,
    },
    {
      kind: "task",
      title: "共通のTask名",
      objectiveId: "00000000-0000-4000-8000-000000abcd1e",
      definition: taskDefinition,
    },
  ];
  for (const input of inputs)
    assert.equal(
      createTestDefinition(root, {
        kind: "objective",
        id: input.objectiveId,
        definition: objectiveDefinition,
      }).status,
      "created",
    );
  const createInChild = (input: (typeof inputs)[number]) =>
    requestInChild(`
    import { createAuthorizedWorkDefinition } from ${JSON.stringify(url)};
    process.send(createAuthorizedWorkDefinition({
      root: { directory: ${JSON.stringify(root)} },
      principalId: "test-work-owner",
      revalidate: () => true,
    }, ${JSON.stringify(input)}, () => true));
  `) as Promise<{ status: string; id: string; reason?: string }>;
  const before = fs.readdirSync(target("works", "tasks"));
  const concurrent = await Promise.all(inputs.map(createInChild));
  const ids = new Set<string>();
  for (const [index, input] of inputs.entries()) {
    const initial = concurrent[index];
    assert.ok(initial);
    // 短期ロックで未受付と確定した要求だけ、競合が解けてから出す。
    const result =
      initial.status === "blocked" && initial.reason === "lock_contended"
        ? await createInChild(input)
        : initial;
    assert.equal(result.status, "created");
    assert.match(
      result.id,
      /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/u,
    );
    ids.add(result.id);
    assert.deepEqual(read("works", "tasks", `${result.id}.json`), {
      id: result.id,
      title: input.title,
      objectiveId: input.objectiveId,
      definition: input.definition,
      attempts: [],
    });
    const owner = read("works", "objectives", `${input.objectiveId}.json`) as {
      taskIds: string[];
    };
    assert.deepEqual(owner.taskIds, [result.id]);
  }
  assert.equal(ids.size, 2);
  assert.deepEqual(
    fs.readdirSync(target("works", "tasks")).sort(),
    [...before, ...[...ids].map((id) => `${id}.json`)].sort(),
  );
});

test("定義の途中保存を同じIDの新規登録で上書きしない", (t) => {
  const { root, target } = fixture(t);
  const pending = target(
    "works",
    "tasks",
    "00000000-0000-4000-8000-000000abcd07.json.pending",
  );
  const content = Buffer.from("publication not yet confirmed");
  fs.writeFileSync(pending, content);
  const result = createTestDefinition(root, {
    kind: "task",
    id: "00000000-0000-4000-8000-000000abcd07",
    objectiveId: null,
    definition: taskDefinition,
  });
  assert.equal(result.status, "unconfirmed");
  assert.ok("recoveryId" in result && typeof result.recoveryId === "string");
  assert.deepEqual(
    readWorkWriteRecovery(
      {
        root: { directory: root },
        purpose: "recovery",
        revalidate: () => true,
      },
      result.recoveryId,
    ),
    {
      status: "recorded",
      lockCount: 0,
      gitIgnoreRecoveryRequired: false,
      definition: {
        kind: "definition",
        definitionKind: "task",
        id: "00000000-0000-4000-8000-000000abcd07",
      },
    },
  );
  assert.deepEqual(fs.readFileSync(pending), content);
  assert.equal(
    fs.existsSync(
      target("works", "tasks", "00000000-0000-4000-8000-000000abcd07.json"),
    ),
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
  const id = "00000000-0000-4000-8000-000000cdef0f";
  const task = target("works", "tasks", `${id}.json.pending`);
  const objective = target("works", "objectives", `${id}.json.pending`);
  fs.writeFileSync(task, "unfinished task");
  fs.writeFileSync(objective, "unfinished objective");
  const register = (input: unknown) => {
    const result = createFixtureDefinition(access, input, () => true);
    assert.equal(result.status, "unconfirmed");
    assert.equal(Object.hasOwn(result, "definitionObjectiveId"), false);
    assert.ok("recoveryId" in result && typeof result.recoveryId === "string");
    return result.recoveryId;
  };
  const taskInput = {
    kind: "task",
    id,
    objectiveId: "00000000-0000-4000-8000-000000abcd16",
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

/** 定義書込みの未確認は、同名だけの記録を元の回復参照として返さない。 @trace PRL-IT-013 */
test("定義の回復参照は同じ本文の確定版または途中版に限る", async (t) => {
  for (const mode of ["committed", "pending"] as const) {
    await t.test(mode, (t) => {
      const { root, target } = fixture(t);
      const access = {
        root: { directory: root },
        principalId: "principal-a",
        revalidate: () => true,
      };
      const id = "00000000-0000-4000-8000-000000cdef17";
      const definition = target("works", "tasks", `${id}.json.pending`);
      fs.writeFileSync(definition, "unfinished definition");
      const request = () =>
        createFixtureDefinition(
          access,
          { kind: "task", id, objectiveId: null, definition: taskDefinition },
          () => true,
        );
      const first = request();
      assert.equal(first.status, "unconfirmed");
      assert.ok("recoveryId" in first && typeof first.recoveryId === "string");
      const committed = target("recovery", `${first.recoveryId}.json`);
      const file = mode === "pending" ? `${committed}.pending` : committed;
      if (mode === "pending") fs.renameSync(committed, file);
      assert.deepEqual(request(), first);

      const original = JSON.parse(fs.readFileSync(file, "utf8"));
      const other = encodeRecord({
        ...original,
        source: {
          ...original.source,
          id: "00000000-0000-4000-8000-000000cdef03",
        },
      });
      fs.writeFileSync(file, other);
      assert.deepEqual(request(), {
        status: "unconfirmed",
        id,
        references: [],
      });
      assert.deepEqual(fs.readFileSync(file), other);
      assert.equal(
        fs.readFileSync(definition, "utf8"),
        "unfinished definition",
      );
      assert.deepEqual(fs.readdirSync(target("lock")), []);
    });
  }
});

/** 出版側の最後の読取りが終わっても、公開前に元の回復記録を照合する。 @trace PRL-IT-013 */
test("回復記録の出版直後に内容が変わった定義書込みは回復IDを返さない", (t) => {
  const { root, target } = fixture(t);
  const id = "00000000-0000-4000-8000-000000cdef0f";
  const definition = target("works", "tasks", `${id}.json.pending`);
  fs.writeFileSync(definition, "unfinished definition");
  const open = fs.openSync;
  const close = fs.closeSync;
  let recoveryRead: { descriptor: number; file: string } | undefined;
  let replaced: { file: string; bytes: Buffer } | undefined;
  const observeOpen = t.mock.method(
    fs,
    "openSync",
    (...args: Parameters<typeof open>) => {
      const descriptor = open(...args);
      const [file, mode] = args;
      if (
        !replaced &&
        typeof file === "string" &&
        mode === "r" &&
        path.dirname(file) === target("recovery") &&
        /^work-write\.t-.*\.[a-f0-9]{64}\.json$/u.test(path.basename(file))
      )
        recoveryRead = { descriptor, file };
      return descriptor;
    },
  );
  const observeClose = t.mock.method(fs, "closeSync", (descriptor: number) => {
    close(descriptor);
    if (replaced || recoveryRead?.descriptor !== descriptor) return;
    const { file } = recoveryRead;
    const bytes = encodeRecord({ status: "different-recovery-record" });
    replaced = { file, bytes };
    fs.writeFileSync(file, bytes);
  });
  try {
    assert.deepEqual(
      createFixtureDefinition(
        {
          root: { directory: root },
          principalId: "principal-a",
          revalidate: () => true,
        },
        { kind: "task", id, objectiveId: null, definition: taskDefinition },
        () => true,
      ),
      { status: "unconfirmed", id, references: [] },
    );
  } finally {
    observeClose.mock.restore();
    observeOpen.mock.restore();
  }
  assert.ok(replaced);
  assert.deepEqual(fs.readFileSync(replaced.file), replaced.bytes);
  assert.equal(fs.readFileSync(definition, "utf8"), "unfinished definition");
});

test("出版直前の書込み認可失効は正本を作らず、途中記録を保全して返却を伏せる", (t) => {
  const { root, target } = fixture(t);
  const id = "00000000-0000-4000-8000-000000cdef13";
  const finalPath = target("works", "tasks", `${id}.json`);
  let current = true;
  const sync = fs.fsyncSync;
  const observed = t.mock.method(fs, "fsyncSync", (fd: number) => {
    sync(fd);
    if (fs.existsSync(`${finalPath}.pending`)) current = false;
  });
  try {
    assert.deepEqual(
      createFixtureDefinition(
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
  assert.ok(savedRecovery);
  assert.equal(
    savedRecovery,
    writeRecoveryRecordName(fixtureWriteRecoveryId(savedRecovery), {
      taskId: id,
    }),
  );
  const readRecovery = (revalidate: () => boolean) =>
    readWorkWriteRecovery(
      { root: { directory: root }, purpose: "recovery", revalidate },
      fixtureWriteRecoveryId(savedRecovery),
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
      createFixtureDefinition(
        {
          root: { directory: root },
          principalId: "principal-a",
          revalidate: () => current,
        },
        {
          kind: "task",
          id: "00000000-0000-4000-8000-000000cdef11",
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

/** 未準備でも、内容検査中の失効から初回準備に進まない。 @trace PRL-IT-013 */
test("初回定義の検査で失効するとGit準備も保存先の作成も始めない", (t) => {
  const { path: root, cleanup } =
    createRepositoryTestDirectory("first-definition-");
  t.after(cleanup);
  let authorized = true;
  let inspections = 0;
  let preparations = 0;
  assert.deepEqual(
    createFixtureDefinition(
      {
        root: { directory: root },
        principalId: "editor",
        revalidate: () => authorized,
      },
      {
        kind: "task",
        id: "00000000-0000-4000-8000-000000cdef04",
        objectiveId: null,
        definition: taskDefinition,
      },
      () => {
        inspections++;
        authorized = false;
        return false;
      },
      () => {
        preparations++;
        return true;
      },
    ),
    { status: "blocked", reason: "not_authorized" },
  );
  assert.equal(inspections, 1);
  assert.equal(preparations, 0);
  assert.deepEqual(fs.readdirSync(root), []);
});

/** 準備済み保存先は、内容検査の後に別の実体へ付け替えない。 @trace PRL-IT-013 */
test("定義の作成は検査中に差し替わった保存先を使わない", (t) => {
  const { root, target } = fixture(t);
  const tasks = target("works", "tasks");
  const moved = target("works", "tasks-original");
  const task = {
    kind: "task",
    id: "00000000-0000-4000-8000-000000cdef10",
    objectiveId: null,
    definition: taskDefinition,
  };
  let preparations = 0;
  assert.deepEqual(
    createFixtureDefinition(
      {
        root: { directory: root },
        principalId: "editor",
        revalidate: () => true,
      },
      task,
      () => {
        fs.renameSync(tasks, moved);
        fs.mkdirSync(tasks);
        return true;
      },
      () => {
        preparations++;
        return true;
      },
    ),
    { status: "blocked", reason: "storage_unavailable" },
  );
  assert.deepEqual(fs.readdirSync(tasks), []);
  assert.deepEqual(fs.readdirSync(moved).sort(), [
    "00000000-0000-4000-8000-000000abcd0a.json",
    "00000000-0000-4000-8000-000000abcd11.json",
    "00000000-0000-4000-8000-000000abcd1f.json",
  ]);
  assert.deepEqual(fs.readdirSync(target("lock")), []);
  assert.deepEqual(fs.readdirSync(target("recovery")), []);
  assert.equal(preparations, 0);
});

/** 初回準備の途中に見えた領域も、内容検査後に別物へ取り直さない。 @trace PRL-IT-013 */
test("定義の作成は未準備の保存先を別の準備済み実体に替えても書かない", (t) => {
  const { root, target } = fixture(t);
  const direct = target("workspaces", "direct");
  const area = target();
  const unrelated = path.join(root, "candidate");
  const original = path.join(root, "original");
  fs.cpSync(area, unrelated, { recursive: true });
  fs.renameSync(direct, target("workspaces", "not-ready"));
  let inspections = 0;
  let preparations = 0;
  const result = createFixtureDefinition(
    {
      root: { directory: root },
      principalId: "editor",
      revalidate: () => true,
    },
    {
      kind: "task",
      id: "00000000-0000-4000-8000-000000cdef10",
      objectiveId: null,
      definition: taskDefinition,
    },
    () => {
      fs.renameSync(area, original);
      fs.renameSync(unrelated, area);
      inspections++;
      return true;
    },
    () => {
      preparations++;
      return true;
    },
  );
  assert.equal(inspections, 1);
  assert.equal(preparations, 0);
  assert.deepEqual(result, {
    status: "blocked",
    reason: "storage_unavailable",
  });
  assert.equal(
    fs.existsSync(
      target("works", "tasks", "00000000-0000-4000-8000-000000cdef10.json"),
    ),
    false,
  );
  assert.deepEqual(fs.readdirSync(target("lock")), []);
  assert.equal(
    fs.existsSync(path.join(original, "workspaces", "not-ready", "queue.json")),
    true,
  );
});

/** 既存の同じ領域で先行要求が準備を確定した場合は二度準備しない。 @trace PRL-IT-013 */
test("定義の初回準備が競合しても同じ保存先に通常の作成を続けられる", (t) => {
  const { path: root, cleanup } = createRepositoryTestDirectory(
    "concurrent-first-definition-",
  );
  t.after(cleanup);
  const area = path.join(root, ".crdd");
  fs.mkdirSync(area);
  const lock = path.join(area, "lock", workPreparationLockName);
  const open = fs.openSync;
  const access = {
    root: { directory: root },
    principalId: "editor",
    revalidate: () => true,
  };
  const input = (id: string) => ({
    kind: "task",
    id,
    objectiveId: null,
    definition: taskDefinition,
  });
  let interleaved = false;
  let other: unknown;
  let preparations = 0;
  const prepare = () => {
    preparations++;
    return true;
  };
  const interleave = t.mock.method(
    fs,
    "openSync",
    (...args: Parameters<typeof open>) => {
      if (!interleaved && args[0] === lock && args[1] === "wx+") {
        interleaved = true;
        other = createFixtureDefinition(
          access,
          input("00000000-0000-4000-8000-000000cdef04"),
          () => true,
          prepare,
        );
      }
      return open(...args);
    },
  );
  try {
    assert.deepEqual(
      createFixtureDefinition(
        access,
        input("00000000-0000-4000-8000-000000cdef14"),
        () => true,
        prepare,
      ),
      {
        status: "created",
        id: "00000000-0000-4000-8000-000000cdef14",
      },
    );
  } finally {
    interleave.mock.restore();
  }
  assert.equal(interleaved, true);
  assert.deepEqual(other, {
    status: "created",
    id: "00000000-0000-4000-8000-000000cdef04",
  });
  assert.equal(preparations, 1);
  assert.deepEqual(fs.readdirSync(path.join(area, "works", "tasks")).sort(), [
    "00000000-0000-4000-8000-000000cdef04.json",
    "00000000-0000-4000-8000-000000cdef14.json",
  ]);
  assert.deepEqual(fs.readdirSync(path.join(area, "lock")), []);
});

/** Git準備の後に初めてQueueを書き込む先も、元の物理先に限る。 @trace PRL-IT-013 */
test("初回定義のGit準備中に作業領域が差し替わるとQueueを作らない", (t) => {
  const { path: root, cleanup } = createRepositoryTestDirectory(
    "first-definition-placement-",
  );
  t.after(cleanup);
  const area = path.join(root, ".crdd");
  const workspaces = path.join(area, "workspaces");
  const oldWorkspaces = path.join(area, "original-workspaces");
  fs.mkdirSync(workspaces, { recursive: true });
  fs.writeFileSync(path.join(workspaces, ".gitkeep"), "");
  let changed = false;
  const result = createFixtureDefinition(
    {
      root: { directory: root },
      principalId: "editor",
      revalidate: () => true,
    },
    {
      kind: "task",
      id: "00000000-0000-4000-8000-000000cdef04",
      objectiveId: null,
      definition: taskDefinition,
    },
    () => true,
    () => {
      fs.renameSync(workspaces, oldWorkspaces);
      fs.mkdirSync(workspaces);
      changed = true;
      return true;
    },
  );
  assert.equal(changed, true);
  assert.equal(result.status, "unconfirmed");
  assert.deepEqual(fs.readdirSync(workspaces), []);
  assert.deepEqual(fs.readdirSync(oldWorkspaces), [".gitkeep"]);
  assert.equal(fs.existsSync(path.join(area, "works")), false);
  assert.deepEqual(fs.readdirSync(path.join(area, "lock")), []);
});

/** 初回ロックの解放後も、ロック内で確認した保存先から変更しない。 @trace PRL-IT-013 */
test("初回定義は準備確定後に別の準備済み保存先を開き直さない", (t) => {
  const { path: root, cleanup } = createRepositoryTestDirectory(
    "first-definition-published-",
  );
  t.after(cleanup);
  const { target } = fixture(t);
  const area = path.join(root, ".crdd");
  const original = path.join(root, "prepared-original");
  const candidate = path.join(root, "candidate");
  fs.cpSync(target(), candidate, { recursive: true });
  const preparing = path.join(area, "lock", workPreparationLockName);
  const remove = fs.rmSync;
  let replaced = false;
  const replace = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      remove(...args);
      if (args[0] === preparing) {
        fs.renameSync(area, original);
        fs.renameSync(candidate, area);
        replaced = true;
      }
    },
  );
  try {
    assert.deepEqual(
      createFixtureDefinition(
        {
          root: { directory: root },
          principalId: "editor",
          revalidate: () => true,
        },
        {
          kind: "task",
          id: "00000000-0000-4000-8000-000000cdef04",
          objectiveId: null,
          definition: taskDefinition,
        },
        () => true,
        () => true,
      ),
      { status: "unconfirmed" },
    );
  } finally {
    replace.mock.restore();
  }
  assert.equal(replaced, true);
  assert.ok(
    fs.existsSync(path.join(original, "workspaces", "direct", "queue.json")),
  );
  assert.deepEqual(fs.readdirSync(path.join(original, "works", "tasks")), []);
  assert.deepEqual(fs.readdirSync(path.join(area, "works", "tasks")).sort(), [
    "00000000-0000-4000-8000-000000abcd0a.json",
    "00000000-0000-4000-8000-000000abcd11.json",
    "00000000-0000-4000-8000-000000abcd1f.json",
  ]);
});

/** 更新の旧本文は、保存ロックを保持していても失効後の検査へ渡さない。 @trace PRL-IT-013 */
test("定義の更新中に認可が失効すると検査側にも本文を渡さない", (t) => {
  const { root, target } = fixture(t);
  const id = "00000000-0000-4000-8000-000000abcd16";
  const file = target("works", "objectives", `${id}.json`);
  const lock = target("lock", scopeName("objective", id));
  const original = fs.readFileSync(file);
  const open = fs.openSync;
  let authorized = true;
  let readsInsideLock = 0;
  let inspections = 0;
  const access = {
    root: { directory: root },
    principalId: "editor",
    revalidate: () => authorized,
  };
  const revoke = t.mock.method(
    fs,
    "openSync",
    (...args: Parameters<typeof open>) => {
      const descriptor = open(...args);
      if (args[0] === file && fs.existsSync(lock)) {
        readsInsideLock++;
        authorized = false;
      }
      return descriptor;
    },
  );
  try {
    assert.deepEqual(
      updateAuthorizedWorkDefinition(
        access,
        "objective",
        id,
        { definition: { purpose: "更新" } },
        () => {
          inspections++;
          return true;
        },
      ),
      { status: "blocked", reason: "not_authorized" },
    );
  } finally {
    revoke.mock.restore();
  }
  assert.ok(readsInsideLock > 0);
  assert.equal(inspections, 0);
  assert.equal(fs.existsSync(lock), false);
  assert.equal(fs.existsSync(`${file}.pending`), false);
  assert.deepEqual(fs.readFileSync(file), original);
  assert.deepEqual(fs.readdirSync(target("recovery")), []);
});

test("認可失効と解放失敗が重なっても、書込み応答では伏せて耐久記録に元ロックを残す", (t) => {
  const { root, target } = fixture(t);
  const id = "00000000-0000-4000-8000-000000cdef12";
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
    result = createFixtureDefinition(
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
  const source = {
    ...saved.source,
    id: "00000000-0000-4000-8000-000000abcd06",
  };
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

/** Directの確定後も、初回ロックの解放を確認するまで定義を書かない。 @trace PRL-IT-013 */
test("初回保存の解放失敗は元のロックを保全し、現在認可のある結果にだけ参照を返す", (t) => {
  for (const revokedAt of [null, "release", "readback"] as const) {
    const { path: root, cleanup } = createRepositoryTestDirectory(
      "first-preparation-release-",
    );
    t.after(cleanup);
    const area = path.join(root, ".crdd");
    const lock = path.join(area, "lock", workPreparationLockName);
    const recovery = path.join(area, "recovery");
    const remove = fs.rmSync;
    const open = fs.openSync;
    let current = true;
    let observedRecovery = false;
    let checkedRecovery = false;
    const denied = t.mock.method(
      fs,
      "rmSync",
      (...args: Parameters<typeof remove>) => {
        if (args[0] === lock) {
          if (revokedAt === "release") current = false;
          throw Error("fixture_lock_release_failed");
        }
        return remove(...args);
      },
    );
    const readBack = t.mock.method(
      fs,
      "openSync",
      (...args: Parameters<typeof open>) => {
        const descriptor = open(...args);
        if (
          args[1] === "r" &&
          typeof args[0] === "string" &&
          path.dirname(args[0]) === recovery &&
          path.basename(args[0]).startsWith("work-write.") &&
          args[0].endsWith(".json")
        ) {
          observedRecovery = true;
          if (checkedRecovery && revokedAt === "readback") current = false;
        }
        return descriptor;
      },
    );
    const result = (() => {
      try {
        return createFixtureDefinition(
          {
            root: { directory: root },
            principalId: "editor",
            revalidate: () => {
              if (observedRecovery) checkedRecovery = true;
              return current;
            },
          },
          {
            kind: "task",
            id: "00000000-0000-4000-8000-000000cdef04",
            objectiveId: null,
            definition: taskDefinition,
          },
          () => true,
          () => true,
        );
      } finally {
        denied.mock.restore();
        readBack.mock.restore();
      }
    })();
    const names = fs.readdirSync(recovery);
    assert.equal(names.length, 1);
    const original = JSON.parse(fs.readFileSync(lock, "utf8"));
    const record = JSON.parse(
      fs.readFileSync(path.join(recovery, names[0] ?? ""), "utf8"),
    );
    assert.equal(record.locks.length, 1);
    assert.equal(record.locks[0].generation, original.generation);
    assert.equal(record.locks[0].name, workPreparationLockName);
    assert.deepEqual(
      JSON.parse(
        fs.readFileSync(
          path.join(area, "workspaces", "direct", "queue.json"),
          "utf8",
        ),
      ),
      [],
    );
    assert.deepEqual(fs.readdirSync(path.join(area, "works", "tasks")), []);
    assert.deepEqual(
      readWorkWriteRecovery(
        {
          purpose: "recovery",
          root: { directory: root },
          revalidate: () => true,
        },
        record.id,
      ),
      { status: "recorded", lockCount: 1, gitIgnoreRecoveryRequired: false },
    );
    if (revokedAt !== null) {
      assert.equal(current, false);
      assert.deepEqual(result, { status: "unconfirmed" });
    } else {
      assert.equal(result.status, "unconfirmed");
      assert.equal("recoveryId" in result && result.recoveryId, record.id);
      assert.equal("retained" in result, false);
      const savedFile = path.join(recovery, names[0] ?? "");
      let reads = 0;
      const revokeOnRead = t.mock.method(
        fs,
        "openSync",
        (...args: Parameters<typeof open>) => {
          const descriptor = open(...args);
          if (args[0] === savedFile && args[1] === "r" && ++reads === 2)
            current = false;
          return descriptor;
        },
      );
      try {
        assert.deepEqual(
          readWorkWriteRecovery(
            {
              purpose: "recovery",
              root: { directory: root },
              revalidate: () => current,
            },
            record.id,
          ),
          { status: "unconfirmed" },
        );
        assert.equal(current, false);
      } finally {
        revokeOnRead.mock.restore();
      }
    }
  }
});

/** 保守固有の表示条件だけが失敗した場合と、主認可の失効を区別する。 @trace PRL-IT-013 */
test("保守用の初回準備は現在認可を失うと手動回復の案内も伏せる", (t) => {
  for (const revoke of [false, true]) {
    const { path: root, cleanup } = createRepositoryTestDirectory(
      "maintenance-disclosure-",
    );
    t.after(cleanup);
    const area = path.join(root, ".crdd");
    const lock = path.join(area, "lock", workPreparationLockName);
    const remove = fs.rmSync;
    let current = true;
    const denied = t.mock.method(
      fs,
      "rmSync",
      (...args: Parameters<typeof remove>) => {
        if (args[0] === lock) throw Error("fixture_lock_release_failed");
        return remove(...args);
      },
    );
    try {
      const result = prepareWorkMaintenanceStorage(
        {
          purpose: "recovery",
          root: { directory: root },
          revalidate: () => current,
        },
        () => true,
        () => true,
        () => {
          if (revoke) current = false;
          return false;
        },
      );
      assert.deepEqual(
        result,
        revoke
          ? { status: "unconfirmed" }
          : { status: "unconfirmed", recoveryHidden: true },
      );
      assert.ok(fs.existsSync(lock));
      assert.equal(fs.readdirSync(path.join(area, "recovery")).length, 1);
    } finally {
      denied.mock.restore();
    }
  }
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
      createFixtureDefinition(
        {
          root: { directory: root },
          principalId: "principal-a",
          revalidate: () => true,
        },
        {
          kind: "objective",
          id: "00000000-0000-4000-8000-000000cdef09",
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
      const recordName = writeRecoveryRecordName(recovery, {});
      assert.deepEqual(fs.readdirSync(directory), [recordName]);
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
      fs.writeFileSync(path.join(directory, `${recordName}.pending`), "");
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
    id: "00000000-0000-4000-8000-000000abcd0d",
    definition: objectiveDefinition,
  };
  assert.deepEqual(createTestDefinition(root, owner), {
    status: "created",
    id: owner.id,
  });
  const request = {
    kind: "task",
    id: "00000000-0000-4000-8000-000000abcd0e",
    objectiveId: owner.id,
    definition: taskDefinition,
  };
  for (const requires of ["missing-task", "SINGLE-TASK"])
    assert.equal(
      createTestDefinition(root, {
        ...request,
        requires: [requires],
      }).status,
      "blocked",
    );
  const dependencies = [
    {
      taskId: "00000000-0000-4000-8000-000000abcd0e",
      requires: "00000000-0000-4000-8000-000000abcd1f",
    },
  ];
  assert.deepEqual(
    createTestDefinition(root, {
      ...request,
      requires: ["00000000-0000-4000-8000-000000abcd1f"],
    }),
    { status: "created", id: request.id },
  );
  assert.deepEqual(
    read("works", "objectives", "00000000-0000-4000-8000-000000abcd0d.json"),
    {
      id: owner.id,
      title: "試験の表示名",
      definition: objectiveDefinition,
      taskIds: ["00000000-0000-4000-8000-000000abcd0e"],
      dependencies,
      state: "idle",
    },
  );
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
      createTestDefinition(root, {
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
    createTestDefinition(root, {
      kind: "objective",
      id: "unsafe-objective",
      definition: { ...objectiveDefinition, purpose: "invalid\u0000purpose" },
    }),
    { status: "blocked", reason: "invalid_input" },
  );
  assert.deepEqual(fs.readdirSync(target("works", "objectives")), [
    "00000000-0000-4000-8000-000000abcd16.json",
  ]);
  assert.deepEqual(
    createTestDefinition(root, {
      kind: "task",
      id: "00000000-0000-4000-8000-000000abcd04",
      objectiveId: "00000000-0000-4000-8000-000000abcd16",
      requires: ["CYCLIC"],
      definition: taskDefinition,
    }),
    { status: "blocked", reason: "invalid_input" },
  );
  assert.equal(
    fs.existsSync(target("works", "tasks", "unsafe-task.json")),
    false,
  );
  assert.equal(
    fs.existsSync(
      target("works", "tasks", "00000000-0000-4000-8000-000000abcd04.json"),
    ),
    false,
  );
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
  const objectiveId = "00000000-0000-4000-8000-000000cdef0e";
  const taskId = "00000000-0000-4000-8000-000000cdef16";
  assert.deepEqual(
    createTestDefinition(root, {
      kind: "objective",
      id: objectiveId,
      definition: objective,
    }),
    { status: "created", id: objectiveId },
  );
  assert.deepEqual(
    createTestDefinition(root, {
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
  const taskId = "00000000-0000-4000-8000-000000abcd10";
  write(["works", "tasks", `${taskId}.json`], {
    id: taskId,
    objectiveId: objective.objectiveId,
    attempts: [],
  });
  const objectivePath = [
    "works",
    "objectives",
    "00000000-0000-4000-8000-000000abcd16.json",
  ];
  write(objectivePath, {
    id: "00000000-0000-4000-8000-000000abcd16",
    taskIds: [
      "00000000-0000-4000-8000-000000abcd0a",
      "00000000-0000-4000-8000-000000abcd10",
    ],
    dependencies: [
      {
        taskId: "00000000-0000-4000-8000-000000abcd0a",
        requires: "00000000-0000-4000-8000-000000abcd10",
      },
      {
        taskId: "00000000-0000-4000-8000-000000abcd10",
        requires: "00000000-0000-4000-8000-000000abcd0a",
      },
    ],
    state: "idle",
  });
  const paths = [
    target(...objectivePath),
    target("works", "tasks", "00000000-0000-4000-8000-000000abcd0a.json"),
    target("works", "tasks", "00000000-0000-4000-8000-000000abcd10.json"),
    target("workspaces", "direct", "queue.json"),
  ];
  const before = paths.map((file) => fs.readFileSync(file));
  assert.deepEqual(
    admitFixtureWork(root, objective, () => true),
    {
      status: "blocked",
      reason: "graph_invalid",
    },
  );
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

test("作業領域の受付ロックでは競合・開始前の拒否・処置後の解放不明を区別する", (t) => {
  const { root, target, read } = fixture(t);
  const store = observeWorkStore(root, "direct");
  let calls = 0;
  const run = (check: () => boolean) => {
    assert.equal(check(), true);
    return ++calls;
  };
  const admission = acquireWorkScopeLock(
    store,
    "workspace-admission",
    "direct",
  );
  assert.equal(admission.status, "acquired");
  try {
    assert.deepEqual(
      withWorkWorkspaceAdmission(store, "direct", () => true, run),
      { status: "busy", reason: "lock_contended" },
    );
    assert.deepEqual(
      withWorkWorkspaceAdmission(store, "direct", () => false, run),
      { status: "blocked", reason: "storage_unavailable" },
    );
    assert.equal(calls, 0);
  } finally {
    assert.equal(admission.lock.release(), true);
  }
  assert.deepEqual(
    withWorkWorkspaceAdmission(store, "direct", () => true, run),
    { status: "done", value: 1 },
  );
  const file = target("lock", admission.lock.reference.name);
  const remove = fs.rmSync;
  const fault = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      if (args[0] === file) throw Error("fixture_lock_release_failed");
      return remove(...args);
    },
  );
  try {
    const result = withWorkWorkspaceAdmission(store, "direct", () => true, run);
    assert.equal(result.status, "unconfirmed");
    assert.equal(result.value, 2);
    assert.equal(result.retained.publication, "unconfirmed");
    assert.equal(result.retained.locks.length, 1);
    assert.equal(result.retained.locks[0]?.name, admission.lock.reference.name);
    assert.notEqual(
      result.retained.locks[0]?.generation,
      admission.lock.reference.generation,
    );
    assert.equal(
      result.retained.locks[0]?.generation,
      (read("lock", admission.lock.reference.name) as { generation: string })
        .generation,
    );
  } finally {
    fault.mock.restore();
  }
});

test("待機行列の登録は競合・発行前・確定不明・出版確定後の解放不明を区別する", (t) => {
  const { root, target, read, write } = fixture(t);
  const workspaceId = "direct";
  const item = {
    taskId: "00000000-0000-4000-8000-000000abcd1f",
    attemptId: "queue-outcome-attempt",
  };
  assert.deepEqual(
    admitFixtureWork(
      root,
      { requester: testRequester, ...item, workspaceId, kind: "task" },
      () => true,
    ),
    {
      status: "queued",
      ...item,
    },
  );
  const queue = ["workspaces", workspaceId, "queue.json"];
  write(queue, []);
  const store = observeWorkStore(root, workspaceId);
  const send = (revalidate: () => boolean = () => true) =>
    registerWaitingAttempt(store, workspaceId, item, "task", revalidate);
  const held = hold(target, "queue", workspaceId);
  try {
    assert.deepEqual(send(), { status: "busy", reason: "lock_contended" });
    const withheld = send(() => false);
    assert.equal(withheld.status, "unconfirmed");
    assert.equal(withheld.retained.publication, "not_issued");
    assert.deepEqual(withheld.retained.locks, []);
    assert.deepEqual(read(...queue), []);
  } finally {
    assert.equal(held.release(), true);
  }
  const rename = fs.renameSync;
  const loseNotification = t.mock.method(
    fs,
    "renameSync",
    (...args: Parameters<typeof rename>) => {
      rename(...args);
      if (args[1] === target(...queue))
        throw Error("fixture_rename_unobserved");
    },
  );
  try {
    const result = send();
    assert.equal(result.status, "unconfirmed");
    assert.equal(result.reason, "queue_unconfirmed");
    assert.equal(result.retained.publication, "unconfirmed");
    assert.deepEqual(result.retained.item, { ...item, workspaceId });
    assert.deepEqual(result.retained.locks, []);
    assert.deepEqual(read(...queue), [item]);
  } finally {
    loseNotification.mock.restore();
  }
  assert.deepEqual(send(), { status: "done", value: "queued" });
  assert.deepEqual(read(...queue), [item]);
  write(queue, []);
  const file = target("lock", held.reference.name);
  const remove = fs.rmSync;
  const loseRelease = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      if (args[0] === file) throw Error("fixture_lock_release_failed");
      return remove(...args);
    },
  );
  try {
    const result = send();
    assert.equal(result.status, "unconfirmed");
    assert.equal(result.reason, "lock_unconfirmed");
    assert.equal(result.retained.publication, "confirmed");
    assert.deepEqual(result.retained.item, { ...item, workspaceId });
    assert.equal(result.retained.locks.length, 1);
    assert.equal(result.retained.locks[0]?.name, held.reference.name);
    assert.equal(
      result.retained.locks[0]?.generation,
      (read("lock", held.reference.name) as { generation: string }).generation,
    );
    assert.deepEqual(read(...queue), [item]);
  } finally {
    loseRelease.mock.restore();
  }
});

test("配下TaskとObjectiveは同じ排他を使い無関係なTaskは待たない", (t) => {
  const { root, target } = fixture(t);
  const lock = hold(
    target,
    "objective",
    "00000000-0000-4000-8000-000000abcd16",
  );
  try {
    for (const input of [objective, later]) {
      assert.deepEqual(
        admitFixtureWork(root, input, () => true),
        {
          status: "blocked",
          reason: "lock_contended",
        },
      );
    }
    assert.equal(
      admitFixtureWork(
        root,
        { ...later, taskId: "00000000-0000-4000-8000-000000abcd1f" },
        () => true,
      ).status,
      "queued",
    );
  } finally {
    assert.equal(lock.release(), true);
  }
  assert.deepEqual(
    admitFixtureWork(root, objective, () => true),
    { status: "queued", ...first },
  );
  assert.deepEqual(
    admitFixtureWork(root, later, () => true),
    {
      status: "blocked",
      reason: "objective_in_use",
    },
  );
});

test("別Workspaceで配下Taskが先に受付済みならObjectiveは変更しない", (t) => {
  const { root, read } = fixture(t);
  assert.equal(admitFixtureWork(root, later, () => true).status, "queued");
  const before = read(
    "works",
    "objectives",
    "00000000-0000-4000-8000-000000abcd16.json",
  );
  assert.deepEqual(
    admitFixtureWork(root, objective, () => true),
    {
      status: "blocked",
      reason: "task_in_use",
    },
  );
  assert.deepEqual(
    read("works", "objectives", "00000000-0000-4000-8000-000000abcd16.json"),
    before,
  );
  assert.deepEqual(read("workspaces", "direct", "queue.json"), []);
});

test("書込み前の競合とQueue未反映を分け、同じAttemptを重複なく登録する", (t) => {
  const { root, read, target } = fixture(t);
  const before = () => [
    read("works", "objectives", "00000000-0000-4000-8000-000000abcd16.json"),
    read("works", "tasks", "00000000-0000-4000-8000-000000abcd0a.json"),
    read("workspaces", "direct", "queue.json"),
  ];
  const untouched = before();
  const work = hold(target, "objective", objective.objectiveId);
  try {
    assert.deepEqual(
      admitFixtureWork(root, objective, () => true),
      {
        status: "blocked",
        reason: "lock_contended",
      },
    );
    assert.deepEqual(before(), untouched);
  } finally {
    assert.equal(work.release(), true);
  }
  const lock = hold(target, "queue", "direct");
  try {
    assert.deepEqual(
      admitFixtureWork(root, objective, () => true),
      {
        status: "unconfirmed",
        reason: "queue_unconfirmed",
        ...first,
      },
    );
    assert.deepEqual(read("workspaces", "direct", "queue.json"), []);
    assert.deepEqual(
      read("works", "tasks", "00000000-0000-4000-8000-000000abcd0a.json"),
      {
        definition: taskDefinition,
        title: "試験の表示名",
        id: "00000000-0000-4000-8000-000000abcd0a",
        objectiveId: "00000000-0000-4000-8000-000000abcd16",
        attempts: [
          {
            id: first.attemptId,
            workspaceId: "direct",
            state: "accepted",
            origin: "objective",
            coordination: first,
            requester: testRequester,
          },
        ],
      },
    );
    assert.deepEqual(
      admitFixtureWork(root, later, () => true),
      {
        status: "blocked",
        reason: "objective_in_use",
      },
    );
  } finally {
    assert.equal(lock.release(), true);
  }
  const request = {
    requester: testRequester,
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
    admitAsAccessPrincipal(
      access,
      { ...request, workspaceId: isolated },
      () => true,
    ),
    {
      status: "blocked",
      reason: "objective_in_use",
    },
  );
  for (let count = 0; count < 2; count++)
    assert.deepEqual(
      admitAsAccessPrincipal(access, request, () => true),
      {
        status: "queued",
        ...first,
      },
    );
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
      return admitAsAccessPrincipal(access, request, () => true);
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

test("Objective側だけが確定しても、同じ先頭TaskとAttempt以外は再入場しない", (t) => {
  const { root, read, write } = fixture(t);
  write(["works", "objectives", "00000000-0000-4000-8000-000000abcd16.json"], {
    id: "00000000-0000-4000-8000-000000abcd16",
    taskIds: [first.taskId, later.taskId],
    state: "waiting",
    requester: { kind: "local", principalId: "test-work-owner" },
    workspaceId: "direct",
    first,
  });
  assert.deepEqual(
    admitFixtureWork(
      root,
      { ...objective, attemptId: "different" },
      () => true,
    ),
    {
      status: "blocked",
      reason: "objective_in_use",
    },
  );
  assert.deepEqual(
    admitAsAccessPrincipal(
      {
        root: { directory: root },
        principalId: "principal-a",
        revalidate: () => true,
      },
      {
        requester: testRequester,
        kind: "objective",
        objectiveId: objective.objectiveId,
        workspaceId: "direct",
      },
      () => true,
    ),
    { status: "queued", ...first },
  );
  assert.deepEqual(read("workspaces", "direct", "queue.json"), [first]);
});

test("所属不一致と別表記のIDを受付に使わない", (t) => {
  const { root, read, write } = fixture(t);
  assert.equal(
    admitFixtureWork(
      root,
      { ...later, taskId: first.taskId.toUpperCase() },
      () => true,
    ).status,
    "blocked",
  );
  assert.equal(
    admitFixtureWork(root, { ...later, taskId: "NUL" }, () => true).status,
    "blocked",
  );
  write(["works", "tasks", `${first.taskId}.json`], {
    id: first.taskId,
    objectiveId: null,
    attempts: [],
  });
  assert.deepEqual(
    admitFixtureWork(root, objective, () => true),
    {
      status: "blocked",
      reason: "membership_changed",
    },
  );
  assert.deepEqual(read("workspaces", "direct", "queue.json"), []);
  assert.deepEqual(read("workspaces", isolated, "queue.json"), []);
});

test("重複するJSONキーや不正UTF-8のTaskは保全して拒否する", (t) => {
  const { root, target, read } = fixture(t);
  const file = target("works", "tasks", `${first.taskId}.json`);
  const records = [
    Buffer.from(
      `{"id":"${first.taskId}","title":"試験の表示名","definition":${JSON.stringify(taskDefinition)},"objectiveId":"${objective.objectiveId}","attempts":[{"id":"old","workspaceId":"direct","state":"accepted"}],"attempts":[]}\n`,
    ),
    Buffer.concat([
      Buffer.from(
        `{"id":"${first.taskId}","objectiveId":"${objective.objectiveId}","attempts":[],"definition":${JSON.stringify(taskDefinition)},"title":"`,
      ),
      Buffer.of(0xff),
      Buffer.from('"}\n'),
    ]),
  ];
  const before = read(
    "works",
    "objectives",
    "00000000-0000-4000-8000-000000abcd16.json",
  );
  for (const data of records) {
    fs.writeFileSync(file, data);
    assert.deepEqual(
      admitFixtureWork(root, objective, () => true),
      {
        status: "blocked",
        reason: "storage_unavailable",
      },
    );
    assert.deepEqual(fs.readFileSync(file), data);
    assert.deepEqual(
      read("works", "objectives", "00000000-0000-4000-8000-000000abcd16.json"),
      before,
    );
  }
});

test("重複または別表記のQueue項目を同じAttemptの再送成功とみなさない", (t) => {
  const { root, read, write } = fixture(t);
  assert.deepEqual(
    admitFixtureWork(root, objective, () => true),
    { status: "queued", ...first },
  );
  const alias = { ...first, taskId: first.taskId.toUpperCase() };
  for (const queue of [[first, first], [first, alias], [alias]]) {
    write(["workspaces", "direct", "queue.json"], queue);
    assert.deepEqual(
      admitFixtureWork(root, objective, () => true),
      {
        status: "unconfirmed",
        reason: "queue_unconfirmed",
        ...first,
      },
    );
    assert.deepEqual(read("workspaces", "direct", "queue.json"), queue);
  }
});

test("Host Process: 別プロセスの初回準備は共通排他中に保存せず、解放後に開始できる", async (t) => {
  const { path: root, cleanup } =
    createRepositoryTestDirectory("work-prepare-");
  t.after(cleanup);
  const storeUrl = new URL("../../src/workspace/prepare.ts", import.meta.url)
    .href;
  const prepareInChild = () =>
    requestInChild(`
      import { prepareWorkStorage } from ${JSON.stringify(storeUrl)};
      process.send(prepareWorkStorage(${JSON.stringify(root)}, () => true));
    `);
  const area = path.join(root, ".crdd");
  const binding = readExecutionStorageBinding(root);
  const held = acquireWorkPreparationLock(binding, root);
  assert.equal(held.status, "acquired");
  try {
    assert.deepEqual(await prepareInChild(), {
      status: "busy",
      reason: "lock_contended",
    });
    assert.equal(fs.existsSync(path.join(area, "works")), false);
  } finally {
    assert.equal(held.lock.release(), true);
  }
  assert.deepEqual(await prepareInChild(), { status: "done", value: null });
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
  assert.deepEqual(
    prepareWorkStorage(root, () => true),
    { status: "done", value: null },
  );
  assert.equal(observeWorkStorageArea(root, []).check(), true);
});

/** 認可が欠けた呼出しは、初回保存のディレクトリやロックを作らない。 @trace PRL-IT-013 */
test("初回の分割保存は明示の認可がなければ準備しない", (t) => {
  const { path: root, cleanup } = createRepositoryTestDirectory(
    "work-prepare-no-authority-",
  );
  t.after(cleanup);
  assert.deepEqual(Reflect.apply(prepareWorkStorage, undefined, [root]), {
    status: "blocked",
    reason: "storage_unavailable",
  });
  assert.equal(fs.existsSync(path.join(root, ".crdd")), false);
});

/** ロック解放が不明でも、準備の途中と確定済みを取り違えない。 @trace PRL-IT-013 */
test("初回準備は解放失敗の前に確認した準備の段階を保持する", (t) => {
  for (const completes of [false, true]) {
    const { path: root, cleanup } = createRepositoryTestDirectory(
      "work-prepare-outcome-",
    );
    t.after(cleanup);
    const area = path.join(root, ".crdd");
    const lock = path.join(area, "lock", workPreparationLockName);
    const remove = fs.rmSync;
    const denied = t.mock.method(
      fs,
      "rmSync",
      (...args: Parameters<typeof remove>) => {
        if (args[0] === lock) throw Error("fixture_lock_release_failed");
        return remove(...args);
      },
    );
    try {
      const result = prepareWorkStorage(
        root,
        () => true,
        () => completes,
      );
      assert.equal(result.status, "unconfirmed");
      assert.equal(
        result.retained.publication,
        completes ? "confirmed" : "unconfirmed",
      );
      assert.equal(
        result.retained.locks[0]?.generation,
        JSON.parse(fs.readFileSync(lock, "utf8")).generation,
      );
      assert.equal(
        fs.existsSync(path.join(area, "workspaces", "direct", "queue.json")),
        completes,
      );
    } finally {
      denied.mock.restore();
    }
  }
});

test("DirectのQueueが確定するまでは初回Taskを保存できない", (t) => {
  const { path: root, cleanup } =
    createRepositoryTestDirectory("work-queue-init-");
  t.after(cleanup);
  const direct = path.join(root, ".crdd", "workspaces", "direct");
  const definition = {
    kind: "task",
    id: "00000000-0000-4000-8000-000000abcd1f",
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
        assert.equal(createTestDefinition(root, definition).status, "blocked");
      }
      rename(...args);
    },
  );
  try {
    assert.deepEqual(
      prepareWorkStorage(root, () => true),
      { status: "done", value: null },
    );
  } finally {
    interleave.mock.restore();
  }
  assert.equal(observed, true);
  assert.deepEqual(
    JSON.parse(fs.readFileSync(path.join(direct, "queue.json"), "utf8")),
    [],
  );
  assert.equal(createTestDefinition(root, definition).status, "created");
});

test("Host Process: 別プロセスのObjective開始と配下Taskは二重受付しない", async (t) => {
  const { root, read } = fixture(t);
  const moduleUrl = new URL(
    "../support/work-admission-fixture.ts",
    import.meta.url,
  ).href;
  function request(input: typeof objective | typeof later) {
    const source = `
      import { admitFixtureWork } from ${JSON.stringify(moduleUrl)};
      process.send(admitFixtureWork(${JSON.stringify(root)}, ${JSON.stringify(input)}, () => true));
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
