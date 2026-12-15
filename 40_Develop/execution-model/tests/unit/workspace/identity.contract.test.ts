/**
 * 試行の別表記、元のQueue行、起動世代を区別する。
 * @responsibility 作業領域とQueueの識別、および再起動やPID再利用で以前の実行と混同しないことを確認する。
 * @trace PRL-UT-007
 * @level UT
 * @boundary 値の比較だけ。保存や起動は発行しない。
 */
import assert from "node:assert/strict";
import test from "node:test";
import { classifyWorkProcess } from "../../../src/attempt/transition.ts";
import {
  findQueueItemMatch,
  isWorkProcessIdentity,
  queueItemKey,
  sameWorkLaunch,
} from "../../../src/workspace/identity.ts";

test("QueueはTaskの別表記と別Attemptを区別し、元の行だけを取り出す", () => {
  const entry = { taskId: "Task-A", attemptId: "Attempt-A" } as const;
  const alias = { ...entry, taskId: "task-a" };
  const different = { ...entry, attemptId: "attempt-a" };
  const queue = [different, entry];
  assert.equal(queueItemKey(alias), queueItemKey(entry));
  assert.notEqual(queueItemKey(different), queueItemKey(entry));
  const match = findQueueItemMatch(queue, { ...entry });
  assert.equal(match.status, "exact");
  assert.equal(match.entry, entry);
  assert.deepEqual(findQueueItemMatch(queue, alias), { status: "alias" });
  assert.deepEqual(findQueueItemMatch([entry], different), {
    status: "missing",
  });
});

test("元プロセスの消失とPID再利用を、別Hostや観測不能と区別する", () => {
  const expected = {
    pid: 42,
    host: "a".repeat(64),
    boot: "100",
    started: "120",
  };
  assert.equal(isWorkProcessIdentity(expected), true);
  assert.equal(isWorkProcessIdentity({ ...expected, started: null }), false);
  assert.equal(isWorkProcessIdentity({ ...expected, started: "99" }), false);
  assert.equal(classifyWorkProcess(expected, expected), "alive");
  assert.equal(
    classifyWorkProcess(expected, { ...expected, started: null }),
    "interrupted",
  );
  assert.equal(
    classifyWorkProcess(expected, { ...expected, started: "130" }),
    "interrupted",
  );
  assert.equal(
    classifyWorkProcess(expected, { ...expected, boot: "140", started: "150" }),
    "interrupted",
  );
  for (const observed of [
    null,
    { ...expected, pid: 43, started: null },
    { ...expected, host: "b".repeat(64), started: null },
    { ...expected, boot: "90", started: null },
    { ...expected, boot: "110" },
    { ...expected, started: "119" },
  ])
    assert.equal(classifyWorkProcess(expected, observed), "unconfirmed");
});

test("起動インスタンス形式は起動の違いを中断とし、同じ起動では相対tickを比べる", () => {
  const boot = "0f8b6a52-3c1d-4e2f-9a7b-1c2d3e4f5a6b";
  const expected = { pid: 42, host: "a".repeat(64), boot, started: "5" };
  assert.equal(isWorkProcessIdentity(expected), true);
  // 相対tickは起動識別と比べないため、起動識別より小さく見えても受け取る。
  assert.equal(isWorkProcessIdentity({ ...expected, started: "1" }), true);
  for (const invalid of [
    { ...expected, boot: boot.toUpperCase() },
    { ...expected, boot: `${boot}\n` },
    { ...expected, boot: "not-a-boot" },
    { ...expected, started: "0" },
    { ...expected, started: null },
  ])
    assert.equal(isWorkProcessIdentity(invalid), false);
  const otherBoot = "1f8b6a52-3c1d-4e2f-9a7b-1c2d3e4f5a6b";
  assert.equal(classifyWorkProcess(expected, { ...expected }), "alive");
  assert.equal(
    classifyWorkProcess(expected, { ...expected, started: null }),
    "interrupted",
  );
  assert.equal(
    classifyWorkProcess(expected, { ...expected, started: "6" }),
    "interrupted",
  );
  for (const started of ["1", "5", null])
    assert.equal(
      classifyWorkProcess(expected, { ...expected, boot: otherBoot, started }),
      "interrupted",
    );
  for (const observed of [
    null,
    { ...expected, pid: 43, started: null },
    { ...expected, host: "b".repeat(64), started: null },
    { ...expected, started: "4" },
    { ...expected, started: "0" },
    { ...expected, boot: "100", started: null },
    { ...expected, boot: boot.toUpperCase(), started: null },
  ])
    assert.equal(classifyWorkProcess(expected, observed), "unconfirmed");
  // 数値形式の記録には、起動インスタンス形式の観測を当てはめない。
  const numeric = { ...expected, boot: "100", started: "120" };
  assert.equal(
    classifyWorkProcess(numeric, { ...numeric, boot, started: null }),
    "unconfirmed",
  );
});

test("回収の照合はTask・Attempt・Workspace・起動世代の全項目が一致するときだけ成立する", () => {
  const original = {
    taskId: "Task-A",
    attemptId: "Attempt-A",
    workspaceId: "direct",
    launchGeneration: "first-launch",
  };
  assert.equal(sameWorkLaunch(original, { ...original }), true);
  for (const updated of [
    { taskId: "task-a" },
    { attemptId: "attempt-a" },
    { workspaceId: "other-workspace" },
    { launchGeneration: "next-launch" },
  ]) {
    assert.equal(sameWorkLaunch(original, { ...original, ...updated }), false);
  }
});
