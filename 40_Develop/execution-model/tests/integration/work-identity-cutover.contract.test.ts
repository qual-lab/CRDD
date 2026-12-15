/**
 * 新しい定義IDと、削除前の回復記録の照合を検証する。
 * @responsibility 表示名が定義本文を変更せず、回復記録を所有対象だけで読めることを確かめる。
 * @trace PRL-IT-013
 * @level IT
 * @boundary 実行モデルの公開定義操作と、自己生成した回復ファイル名。
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  createAuthorizedWorkDefinition,
  deleteAuthorizedWorkDefinition,
  readAuthorizedWorkDefinition,
  readWorkDockerRecovery,
  updateAuthorizedWorkDefinition,
} from "../../src/index.ts";
import { registerDockerOperation } from "../../src/recovery/docker-home.ts";
import {
  reserveWorkHostStart,
  saveWorkHostRecord,
} from "../../src/recovery/host-record.ts";
import { readExecutionStorageBinding } from "../../src/store/lock.ts";
import {
  dockerRecordName,
  findWorkWriteRecordFile,
  hostRecordName,
  writeRecoveryRecordName,
} from "../../src/store/recovery-record-name.ts";
import { createRepositoryTestDirectory } from "../support/repository-test-directory.ts";
import { createResourceOperationFixture } from "../support/resource-operation.ts";

const definition = {
  instruction: "合成試験の作業",
  acceptanceCriteria: ["結果を確認する"],
  allowedPaths: ["README.md"],
  readPaths: [],
};
const objectiveDefinition = {
  purpose: "合成試験の目的",
  acceptanceCriteria: ["結果を確認する"],
};
const allow = () => true;

function fixture(t: test.TestContext) {
  const { path: directory, cleanup } = createRepositoryTestDirectory(
    "work-identity-cutover-",
  );
  t.after(cleanup);
  const access = {
    root: { directory },
    principalId: "fixture-owner",
    revalidate: allow,
  };
  const create = (input: unknown) => {
    const result = createAuthorizedWorkDefinition(access, input, allow, allow);
    assert.equal(result.status, "created", JSON.stringify(result));
    return result.id;
  };
  const task = (objectiveId?: string) =>
    create({
      kind: "task",
      title: "重複してもよい表示名",
      definition,
      objectiveId: objectiveId ?? null,
    });
  return { access, directory, create, task };
}

test("表示名でUUIDや保存名を決めず、改名で定義本文を変えない", (t) => {
  const { access, directory, task } = fixture(t);
  assert.deepEqual(
    createAuthorizedWorkDefinition(
      access,
      {
        kind: "task",
        id: randomUUID(),
        title: "指定できないID",
        definition,
      },
      allow,
      allow,
    ),
    { status: "blocked", reason: "invalid_input" },
  );
  const id = task(),
    other = task();
  assert.notEqual(id, other);
  assert.match(id, /^[0-9a-f-]{36}$/u);
  const file = path.join(directory, ".crdd", "works", "tasks", `${id}.json`);
  const before = readAuthorizedWorkDefinition(access, "task", id, allow);
  assert.equal(before.status, "available");
  assert.deepEqual(
    updateAuthorizedWorkDefinition(
      access,
      "task",
      id,
      {
        title: "新しい名前",
      },
      allow,
    ),
    { status: "updated", id },
  );
  assert.deepEqual(readAuthorizedWorkDefinition(access, "task", id, allow), {
    status: "available",
    value: { ...before.value, title: "新しい名前" },
  });
  assert.ok(fs.existsSync(file));
});

test("他のTaskの壊れた記録だけなら、削除を妨げない", (t) => {
  const { access, directory, task } = fixture(t);
  const id = task(),
    other = task();
  const recovery = path.join(directory, ".crdd", "recovery");
  const digest = "a".repeat(64);
  for (const name of [
    `${hostRecordName(other, "OP-123456")}.pending`,
    dockerRecordName(other, randomUUID(), digest),
    `${writeRecoveryRecordName(`work-write.${digest}`, { taskId: other })}.pending`,
  ])
    fs.writeFileSync(path.join(recovery, name), "broken");
  assert.deepEqual(deleteAuthorizedWorkDefinition(access, "task", id), {
    status: "deleted",
    id,
  });
  assert.equal(fs.readdirSync(recovery).length, 3);
});

test("対象の途中版・所属先の書込み・所有不明の旧記録で削除を止める", (t) => {
  const { access, directory, create, task } = fixture(t);
  const objectiveId = create({
    kind: "objective",
    title: "所属先",
    definition: objectiveDefinition,
  });
  const id = task(objectiveId),
    other = task(objectiveId);
  const recovery = path.join(directory, ".crdd", "recovery");
  const digest = "b".repeat(64);
  for (const name of [
    `${hostRecordName(id, "OP-123457")}.pending`,
    `${dockerRecordName(id, randomUUID(), digest)}.pending`,
    `${writeRecoveryRecordName(`work-write.${digest}`, { taskId: other, objectiveId })}.pending`,
    "host-operation.OP-123458.json.pending",
  ]) {
    const file = path.join(recovery, name);
    fs.writeFileSync(file, "broken");
    assert.deepEqual(
      deleteAuthorizedWorkDefinition(access, "task", id),
      {
        status: "blocked",
        reason: "storage_unavailable",
      },
      name,
    );
    assert.ok(fs.existsSync(file));
    fs.unlinkSync(file);
  }
  assert.equal(
    deleteAuthorizedWorkDefinition(access, "task", id).status,
    "deleted",
  );
});

test("所有者が別でも同じ回復IDを名乗る候補は無視しない", (t) => {
  const { directory, task } = fixture(t);
  const taskId = task();
  const unrelated = randomUUID();
  const recovery = path.join(directory, ".crdd", "recovery");
  const id = `work-write.${"a".repeat(64)}`;
  const target = path.join(recovery, writeRecoveryRecordName(id, { taskId }));
  const other = path.join(
    recovery,
    writeRecoveryRecordName(id, { taskId: unrelated }),
  );
  fs.writeFileSync(target, "対象の候補");
  fs.writeFileSync(`${other}.pending`, "同じIDを名乗る別の候補");
  assert.throws(
    () => findWorkWriteRecordFile(recovery, id, { taskId }),
    /recovery_record_ambiguous/u,
  );
  fs.renameSync(`${other}.pending`, `${other}.bad`);
  assert.throws(
    () => findWorkWriteRecordFile(recovery, id, { taskId }),
    /work_write_record_name_invalid/u,
  );
});

test("旧分割保存にUUIDのファイルがあっても初回準備とみなさない", (t) => {
  const { access, directory } = fixture(t);
  const works = path.join(directory, ".crdd", "works");
  const tasks = path.join(works, "tasks");
  fs.mkdirSync(tasks, { recursive: true });
  const file = path.join(tasks, `${randomUUID()}.json`);
  const legacy = JSON.stringify({
    definition,
    objectiveId: null,
    attempts: [],
  });
  fs.writeFileSync(file, legacy);
  assert.deepEqual(
    createAuthorizedWorkDefinition(
      access,
      {
        kind: "task",
        title: "新規",
        objectiveId: null,
        definition,
      },
      allow,
      () => assert.fail("旧形式が残るときは初回準備しない"),
    ),
    {
      status: "unconfirmed",
    },
  );
  assert.equal(fs.readFileSync(file, "utf8"), legacy);
  assert.deepEqual(fs.readdirSync(works), ["tasks"]);
});

test("Docker回復の短い参照は資格や現在のHomeなしで元の保存を引く", (t) => {
  const { directory, task } = fixture(t);
  const taskId = task();
  const binding = readExecutionStorageBinding(directory);
  assert.ok(binding);
  const { host, identity } = createResourceOperationFixture();
  const launch = {
    taskId,
    attemptId: randomUUID(),
    workspaceId: "direct",
    launchGeneration: randomUUID(),
  };
  const taskFile = path.join(
    directory,
    ".crdd",
    "works",
    "tasks",
    `${taskId}.json`,
  );
  const savedTask = JSON.parse(fs.readFileSync(taskFile, "utf8"));
  fs.writeFileSync(
    taskFile,
    `${JSON.stringify(
      {
        ...savedTask,
        attempts: [
          {
            id: launch.attemptId,
            origin: "task",
            state: "dispatching",
            workspaceId: launch.workspaceId,
            requester: { kind: "local", principalId: "test-work-owner" },
            launchGeneration: launch.launchGeneration,
          },
        ],
      },
      null,
      2,
    )}\n`,
  );
  const hostAccess = { root: { directory }, revalidate: allow };
  const started = saveWorkHostRecord(
    hostAccess,
    {
      ...host,
      phase: "preparing",
      tmpIdentity: null,
    },
    null,
    reserveWorkHostStart(binding, host.operationId, launch),
  );
  assert.equal(started.status, "saved", JSON.stringify(started));
  const opened = saveWorkHostRecord(hostAccess, host, started.version);
  assert.equal(opened.status, "saved", JSON.stringify(opened));
  const nonce = randomUUID();
  const result = registerDockerOperation(
    {
      observeRepository: () => ({
        root: { directory },
        operationId: host.operationId,
        purpose: "execution",
        revalidate: allow,
      }),
    },
    `${JSON.stringify({
      ...identity,
      repositoryBinding: binding,
      operationNonce: nonce,
      recoveryCorrelationId: launch.attemptId,
    })}\n`,
  );
  assert.equal(result.status, "saved", JSON.stringify(result));
  const recoveryId = `docker-task.${nonce}`;
  assert.equal(result.record.operation.recoveryId, recoveryId);
  const recovery = path.join(directory, ".crdd", "recovery");
  assert.ok(
    fs.existsSync(
      path.join(
        recovery,
        dockerRecordName(taskId, nonce, identity.stableLogicalHomeBindingHash),
      ),
    ),
  );
  const access = {
    root: { directory },
    purpose: "recovery",
    revalidate: allow,
  };
  const recorded = readWorkDockerRecovery(access, recoveryId);
  assert.equal(recorded.status, "recorded");
  assert.equal(
    JSON.parse(recorded.record.identityJson).stableLogicalHomeBindingHash,
    identity.stableLogicalHomeBindingHash,
  );
  assert.equal(
    readWorkDockerRecovery(access, `docker-task.${randomUUID()}`).status,
    "missing",
  );
  // 保存された最新世代だけを照合すると、元世代の未回収記録を見落とす。
  fs.writeFileSync(
    taskFile,
    `${JSON.stringify(
      {
        ...savedTask,
        attempts: [
          {
            id: launch.attemptId,
            origin: "task",
            state: "terminal",
            outcome: "completed",
            workspaceId: launch.workspaceId,
            requester: { kind: "local", principalId: "test-work-owner" },
            launchGeneration: randomUUID(),
          },
        ],
      },
      null,
      2,
    )}\n`,
  );
  assert.deepEqual(
    deleteAuthorizedWorkDefinition(
      { root: { directory }, principalId: "fixture-owner", revalidate: allow },
      "task",
      taskId,
    ),
    {
      status: "blocked",
      reason: "definition_in_use",
    },
  );
});
