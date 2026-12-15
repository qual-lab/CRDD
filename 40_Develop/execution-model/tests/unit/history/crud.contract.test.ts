/**
 * 操作の履歴の追記・保持・照会を検証する。
 * @packageDocumentation
 * @responsibility 日ごとのファイルへの追記、保持日数による削除、新しい順・続きの位置・途中の行・並行の追記を確認する。
 * @trace ARCH-000008
 * @trace PRL-UT-017
 * @level UT
 * @scope Repository内の試験Rootだけを使う。Git・外部通信・実行は使わない。
 * @boundary EMの履歴の完成操作と、その保存ファイル。
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test, { type TestContext } from "node:test";
import { acquireLock } from "@qual-lab/crdd-lock";
import {
  appendWorkHistory,
  listAuthorizedWorkHistory,
} from "../../../src/history/crud.ts";
import { readExecutionStorageBinding } from "../../../src/store/lock.ts";
import { createRepositoryTestDirectory } from "../../support/repository-test-directory.ts";

const principalId = "local.email.history@example.invalid";
const taskId = "6f1c2a7e-3b4d-4e5f-8a9b-0c1d2e3f4a5b";
const attemptId = "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d";
const day = (iso: string) => Date.parse(iso);

/** `.crdd` を持つ試験Rootを作り、終了時に清掃する。 */
function repository(t: TestContext) {
  const created = createRepositoryTestDirectory("work-history-");
  t.after(() => created.cleanup());
  fs.mkdirSync(path.join(created.path, ".crdd"));
  return created.path;
}

function readAccess(directory: string, allowed = () => true) {
  return { root: { directory }, principalId, revalidate: allowed };
}

async function append(
  directory: string,
  operation: string,
  now: number,
  retentionDays: number | null = 30,
) {
  return appendWorkHistory(
    { root: { directory }, principalId, retentionDays, now },
    { operation, outcome: "completed", target: { taskId } },
  );
}

/**
 * @trace ARCH-000008
 * @stimulus 同じ日と翌日に追記し、照会する。
 * @oracle UTC日付の日ファイルへ一行ずつ入り、照会は新しい順で、続きの位置で残りを返す。
 */
test("追記はUTC日付の日ファイルへ入り、照会は新しい順に続きから返す", async (t) => {
  const directory = repository(t);
  const first = await append(
    directory,
    "task.create",
    day("2026-12-12T23:59:59.000Z"),
  );
  const second = await append(
    directory,
    "task.rename",
    day("2026-12-13T00:00:00.000Z"),
  );
  const third = await append(
    directory,
    "task.delete",
    day("2026-12-13T01:00:00.000Z"),
  );
  for (const result of [first, second, third]) {
    assert.equal(result.status, "recorded");
    assert.ok(result.status === "recorded" && result.lockReleased);
  }
  const history = path.join(directory, ".crdd", "history");
  assert.deepEqual(fs.readdirSync(history).sort(), [
    "2026-12-12.jsonl",
    "2026-12-13.jsonl",
  ]);
  assert.equal(
    fs.readFileSync(path.join(history, "2026-12-13.jsonl"), "utf8").split("\n")
      .length,
    3,
  );
  const page = listAuthorizedWorkHistory(readAccess(directory), { limit: 2 });
  assert.equal(page.status, "available");
  if (page.status !== "available") return;
  assert.deepEqual(
    page.value.entries.map(({ operation }) => operation),
    ["task.delete", "task.rename"],
  );
  assert.deepEqual(page.value.entries[0]?.target, { taskId });
  assert.equal(page.value.entries[0]?.principalId, principalId);
  assert.equal(page.value.entries[0]?.occurredAt, "2026-12-13T01:00:00.000Z");
  assert.ok(page.value.continuation);
  const rest = listAuthorizedWorkHistory(readAccess(directory), {
    limit: 2,
    cursor: page.value.continuation ?? undefined,
  });
  assert.equal(rest.status, "available");
  if (rest.status !== "available") return;
  assert.deepEqual(
    rest.value.entries.map(({ operation }) => operation),
    ["task.create"],
  );
  assert.equal(rest.value.continuation, null);
  // 続きを読む間に追記された行は、続きのページへ混ざらない。
  await append(directory, "attempt.start", day("2026-12-13T02:00:00.000Z"));
  const stable = listAuthorizedWorkHistory(readAccess(directory), {
    limit: 2,
    cursor: page.value.continuation ?? undefined,
  });
  assert.deepEqual(
    stable.status === "available" &&
      stable.value.entries.map(({ operation }) => operation),
    ["task.create"],
  );
});

/**
 * @trace ARCH-000008
 * @stimulus 保持日数を渡して追記する。日数null・不正値も渡す。
 * @oracle 期限を過ぎた日ファイルだけを丸ごと削除し、形式違いのファイルは残す。nullは削除しない。不正値は記録しない。
 */
test("保持日数を過ぎた日ファイルだけを追記時に削除する", async (t) => {
  const directory = repository(t);
  await append(directory, "task.create", day("2026-11-12T10:00:00.000Z"), null);
  await append(directory, "task.create", day("2026-11-13T10:00:00.000Z"), null);
  await append(directory, "task.create", day("2026-11-14T10:00:00.000Z"), null);
  const history = path.join(directory, ".crdd", "history");
  fs.writeFileSync(path.join(history, "notes.txt"), "keep");
  const skipped = await append(
    directory,
    "task.update",
    day("2026-12-13T10:00:00.000Z"),
    null,
  );
  assert.ok(skipped.status === "recorded" && skipped.retention === "skipped");
  assert.equal(fs.readdirSync(history).length, 5);
  const applied = await append(
    directory,
    "task.update",
    day("2026-12-13T11:00:00.000Z"),
    30,
  );
  assert.ok(applied.status === "recorded" && applied.retention === "applied");
  assert.deepEqual(fs.readdirSync(history).sort(), [
    "2026-11-14.jsonl",
    "2026-12-13.jsonl",
    "notes.txt",
  ]);
  for (const retentionDays of [0, -1, 1.5, Number.NaN]) {
    const refused = await append(
      directory,
      "task.update",
      day("2026-12-13T12:00:00.000Z"),
      retentionDays,
    );
    assert.deepEqual(refused, {
      status: "not_recorded",
      reason: "invalid_input",
    });
  }
});

/**
 * @trace ARCH-000008
 * @stimulus 末尾に改行のない途中の行、形式不正の行を置いてから追記・照会する。
 * @oracle 途中の行と不正な行は返さず、次の追記は途中の行を改行で閉じてから一行として入る。
 */
test("途中の行と不正な行は返さず、次の追記を壊さない", async (t) => {
  const directory = repository(t);
  await append(directory, "task.create", day("2026-12-13T01:00:00.000Z"));
  const file = path.join(directory, ".crdd", "history", "2026-12-13.jsonl");
  const current = JSON.parse(fs.readFileSync(file, "utf8"));
  assert.equal(Object.hasOwn(current, "schemaRevision"), false);
  fs.appendFileSync(
    file,
    `${JSON.stringify({ ...current, schemaRevision: 1 })}\n{"entryId":"broken"}\n{"entryId`,
  );
  const partial = listAuthorizedWorkHistory(readAccess(directory), {
    limit: 50,
  });
  assert.deepEqual(
    partial.status === "available" &&
      partial.value.entries.map(({ operation }) => operation),
    ["task.create"],
  );
  await append(directory, "task.delete", day("2026-12-13T02:00:00.000Z"));
  const repaired = listAuthorizedWorkHistory(readAccess(directory), {
    limit: 50,
  });
  assert.deepEqual(
    repaired.status === "available" &&
      repaired.value.entries.map(({ operation }) => operation),
    ["task.delete", "task.create"],
  );
});

/**
 * @trace ARCH-000008
 * @stimulus 同じリポジトリへ並行に追記し、外部が保持したロックの間にも追記する。
 * @oracle 並行の追記はすべて一行ずつ入る。保持中のロックは奪わず history_contended とし、ロックファイルを残す。
 */
test("並行の追記は共通ロックで直列化し、保持中のロックを奪わない", async (t) => {
  const directory = repository(t);
  const now = day("2026-12-13T03:00:00.000Z");
  const results = await Promise.all(
    Array.from({ length: 8 }, (_, index) =>
      appendWorkHistory(
        {
          root: { directory },
          principalId,
          retentionDays: 30,
          now: now + index,
        },
        {
          operation: "attempt.start",
          outcome: "completed",
          target: { taskId, attemptId },
        },
      ),
    ),
  );
  assert.ok(results.every(({ status }) => status === "recorded"));
  const page = listAuthorizedWorkHistory(readAccess(directory), { limit: 50 });
  assert.equal(page.status === "available" && page.value.entries.length, 8);
  const held = acquireLock({
    directory: path.join(directory, ".crdd", "lock"),
    name: "execution-model.history.lock",
    identity: "test-holder",
  });
  assert.equal(held.status, "acquired");
  if (held.status !== "acquired") return;
  try {
    const contended = await append(directory, "attempt.cancel", now + 100);
    assert.deepEqual(contended, {
      status: "not_recorded",
      reason: "history_contended",
    });
  } finally {
    assert.equal(held.lock.release(), true);
  }
  const after = await append(directory, "attempt.cancel", now + 200);
  assert.equal(after.status, "recorded");
});

/**
 * @trace ARCH-000008
 * @stimulus 同じ履歴ロックの同じ取得世代を、追記の待機の間ずっと保持したままにする（中断したプロセスの残存に相当）。
 * @oracle 競合（history_contended）と区別した history_lock_retained を返し、ロックファイルを消さず奪わない。解放後は追記できる。
 */
test("待機の間ずっと同じ取得が残る履歴ロックは残存として区別し、解除しない", async (t) => {
  const directory = repository(t);
  const now = day("2026-12-13T04:00:00.000Z");
  assert.equal(
    (await append(directory, "attempt.start", now)).status,
    "recorded",
  );
  const binding = readExecutionStorageBinding(directory);
  assert.ok(binding);
  const locks = path.join(directory, ".crdd", "lock");
  const held = acquireLock({
    directory: locks,
    name: "execution-model.history.lock",
    identity: `history:${binding}`,
  });
  assert.equal(held.status, "acquired");
  if (held.status !== "acquired") return;
  try {
    assert.deepEqual(await append(directory, "attempt.cancel", now + 100), {
      status: "not_recorded",
      reason: "history_lock_retained",
    });
    assert.ok(fs.existsSync(path.join(locks, "execution-model.history.lock")));
  } finally {
    assert.equal(held.lock.release(), true);
  }
  assert.equal(
    (await append(directory, "attempt.cancel", now + 200)).status,
    "recorded",
  );
});

/**
 * @trace ARCH-000008
 * @stimulus 不正な操作・対象・主体、`.crdd` のないRoot、照会の認可失効・不正な続き位置を与える。
 * @oracle 自由記述や未知の項目を記録しない。`.crdd` を作らない。認可が読取り後に失効すれば内容を返さない。
 */
test("不正な入力・所在・認可では記録も開示もしない", async (t) => {
  const directory = repository(t);
  const base = { root: { directory }, principalId, retentionDays: 30 };
  for (const event of [
    { operation: "task.create", outcome: "completed", target: {} },
    {
      operation: "task.create",
      outcome: "completed",
      target: { taskId: "free text" },
    },
    {
      operation: "task.create",
      outcome: "completed",
      target: { taskId },
      note: "x",
    },
    { operation: "task.create", outcome: "done", target: { taskId } },
    { operation: "shell.run", outcome: "completed", target: { taskId } },
    {
      operation: "task.create",
      outcome: "completed",
      target: { path: "src/a.ts" },
    },
  ])
    assert.deepEqual(await appendWorkHistory(base, event), {
      status: "not_recorded",
      reason: "invalid_input",
    });
  assert.deepEqual(
    await appendWorkHistory(
      { ...base, principalId: "not an id" },
      { operation: "task.create", outcome: "completed", target: { taskId } },
    ),
    { status: "not_recorded", reason: "invalid_input" },
  );
  const bare = createRepositoryTestDirectory("work-history-bare-");
  t.after(() => bare.cleanup());
  assert.deepEqual(await append(bare.path, "task.create", Date.now()), {
    status: "not_recorded",
    reason: "storage_unavailable",
  });
  assert.equal(fs.existsSync(path.join(bare.path, ".crdd")), false);
  const empty = listAuthorizedWorkHistory(readAccess(bare.path), { limit: 10 });
  assert.deepEqual(empty, {
    status: "available",
    value: { entries: [], continuation: null },
  });
  await append(directory, "task.create", Date.now());
  let checks = 0;
  const lapsed = listAuthorizedWorkHistory(
    readAccess(directory, () => checks++ === 0),
    { limit: 10 },
  );
  assert.deepEqual(lapsed, { status: "blocked", reason: "not_authorized" });
  for (const query of [
    { limit: 0 },
    { limit: 51 },
    { limit: 10, cursor: "2026-12-13" },
    { limit: 10, cursor: "2026-02-30.0" },
    { limit: 10, cursor: "../x.0" },
  ])
    assert.deepEqual(listAuthorizedWorkHistory(readAccess(directory), query), {
      status: "blocked",
      reason: "invalid_input",
    });
});
