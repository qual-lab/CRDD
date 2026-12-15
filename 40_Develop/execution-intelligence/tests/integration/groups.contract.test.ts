/**
 * Group終了と子の未完了・期限保護を実Filesystemで確認する。
 * @packageDocumentation
 * @responsibility 終了Groupと保持対象の子の参照を保全し、状態を自動伝播しないことを反証する。
 * @trace ERP-IT-006
 * @level IT
 * @scope EI公開記録・検索、今回作成するStore。
 * @boundary 公開APIから実Storeまで。AI・Dockerは使わずfixture終了時に自己生成Rootを回収する。
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createGroup,
  completeGroup,
  createExecution,
  completeExecution,
  getGroup,
  summarizeExecutions,
} from "../../src/index.ts";
import {
  completion,
  fixture,
  readExecution,
  startedAt,
} from "../fixtures/store.ts";

/** Groupなし・未知Group・終了Groupを対照し、許可された参照だけ保存されることを確認する。
 * @trace ERP-IT-006
 */
test("Groupなし実行を許可し、未知Groupと終了済みGroupへの追加を拒否", (t) => {
  const s = fixture(t);
  assert.equal(
    createExecution(s, { executionId: "single", startedAt }).status,
    "completed",
  );
  assert.equal(
    createExecution(s, { executionId: "bad", groupId: "g", startedAt }).reason,
    "group_not_open",
  );
  assert.equal(createGroup(s, { groupId: "g", startedAt }).status, "completed");
  assert.equal(
    completeGroup(s, "g", {
      endedAt: completion().endedAt,
      status: "completed",
    }).status,
    "completed",
  );
  assert.equal(
    createExecution(s, { executionId: "late", groupId: "g", startedAt }).reason,
    "group_not_open",
  );
});
for (const mode of ["open", "unresolved", "unknown", "standard"] as const) {
  /** 期限をまたぐ子の状態を変え、保持対象の子とGroupの参照が残ることを確認する。
   * @trace ERP-IT-006
   */
  test(`終了Groupの期限超過時も${mode}子との参照条件を守る`, (t) => {
    const s = { ...fixture(t), retentionDays: 1 };
    // 子とGroupの行を過去の日Fileへ書き、期限切れの日Fileとして整理させる。
    const past = t.mock.method(Date, "now", () =>
      Date.parse("2026-01-01T12:00:00.000Z"),
    );
    createGroup(s, { groupId: "g", startedAt });
    createExecution(s, { executionId: "child", groupId: "g", startedAt });
    if (mode !== "open")
      completeExecution(
        s,
        "child",
        completion({
          retention: mode === "unresolved" ? "unresolved" : "standard",
          outcome: { status: mode === "unknown" ? "unknown" : "completed" },
        }),
      );
    assert.equal(
      completeGroup(s, "g", {
        endedAt: completion().endedAt,
        status: "completed",
      }).status,
      "completed",
    );
    past.mock.restore();
    assert.equal(
      createExecution(s, {
        executionId: "fresh",
        startedAt: new Date().toISOString(),
      }).status,
      "completed",
    );
    const group = getGroup(s, "g"),
      child = readExecution(s, "child");
    assert.equal(group.status, "completed");
    assert.equal(child.status, "completed");
    if (group.status === "completed" && child.status === "completed") {
      assert.equal(group.value !== null, mode !== "standard");
      assert.equal(child.value !== null, mode !== "standard");
      if (mode === "open") assert.equal(child.value?.state, "open");
    }
    const summary = summarizeExecutions(s, { groupId: "g" });
    assert.equal(summary.status, "completed");
    if (summary.status === "completed" && mode === "open") {
      assert.equal(summary.value.openCount, 1);
      assert.equal(summary.value.successRate, null);
    }
  });
}
/** 同内容再送と異内容競合を対照し、既存内容の不変性を確認する。
 * @trace ERP-IT-006
 */
test("Groupの再送は同一内容だけを許可し、異なる内容を拒否する", (t) => {
  const s = fixture(t),
    g = { groupId: "g", startedAt };
  createGroup(s, g);
  assert.equal(createGroup(s, g).reason, "record_already_created");
  assert.equal(
    createGroup(s, { ...g, application: "different" }).reason,
    "record_identity_conflict",
  );
  const end = { endedAt: completion().endedAt, status: "completed" as const };
  completeGroup(s, "g", end);
  assert.equal(completeGroup(s, "g", end).reason, "record_already_completed");
  assert.equal(
    completeGroup(s, "g", { ...end, status: "failed" }).reason,
    "record_completion_conflict",
  );
  const saved = getGroup(s, "g");
  assert.equal(saved.status, "completed");
  if (saved.status === "completed")
    assert.equal(saved.value?.completion?.status, "completed");
});
/** 判断待ち等で止まった試行のGroupをblockedで閉じ、失敗と区別して保存することを確認する。
 * @trace ERP-IT-006
 */
test("Groupはblockedで終了でき、失敗と区別して保存する", (t) => {
  const s = fixture(t);
  const endedAt = completion().endedAt;
  createGroup(s, { groupId: "stopped", startedAt });
  createGroup(s, { groupId: "broken", startedAt });
  assert.equal(
    completeGroup(s, "stopped", { endedAt, status: "blocked" }).status,
    "completed",
  );
  assert.equal(
    completeGroup(s, "broken", { endedAt, status: "failed" }).status,
    "completed",
  );
  const stopped = getGroup(s, "stopped");
  assert.equal(stopped.status, "completed");
  if (stopped.status === "completed")
    assert.equal(stopped.value?.completion?.status, "blocked");
  const broken = getGroup(s, "broken");
  assert.equal(broken.status, "completed");
  if (broken.status === "completed")
    assert.equal(broken.value?.completion?.status, "failed");
  assert.equal(
    completeGroup(s, "stopped", { endedAt, status: "failed" }).reason,
    "record_completion_conflict",
  );
});
