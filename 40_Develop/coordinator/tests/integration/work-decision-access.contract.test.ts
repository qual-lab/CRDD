/**
 * 判断の入口で機密拒否と現在の主体への結果公開を確認する。
 * @trace ERB-IT-004
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  admitAuthorizedWorkAttempt,
  answerAuthorizedWorkDecision,
  createAuthorizedWorkDefinition,
  prepareAuthorizedWorkHandoff,
  registerAuthorizedWorkDecision,
} from "@qual-lab/crdd-execution-model";
import { createRepositoryTestDirectory } from "../../../execution-model/tests/support/repository-test-directory.ts";
import { prepareFixtureWorkStorage } from "../../../execution-model/tests/support/work-storage-fixture.ts";

/** 共通判断の入口で合成の機密マーカーを拒否し、公開結果を絞る。 @trace ERB-IT-004 */
test("Workの判断は機密を保存せず、本人にのみ操作結果を返す", async (t) => {
  const { executeRepositoryWorkDecision } = await import("../../src/index.ts");
  const { path: root, cleanup } =
    createRepositoryTestDirectory("work-decision-");
  t.after(cleanup);
  const access = {
    root: { directory: root },
    principalId: "fixture",
    revalidate: () => true,
  };
  assert.equal(prepareFixtureWorkStorage(access).status, "ready");
  const taskId = "task-a";
  const workspaceId = "direct";
  assert.equal(
    createAuthorizedWorkDefinition(
      access,
      {
        kind: "task",
        id: taskId,
        objectiveId: null,
        definition: {
          instruction: "合成試験",
          acceptanceCriteria: ["確認"],
          allowedPaths: ["result.txt"],
          readPaths: [],
        },
      },
      () => true,
    ).status,
    "created",
  );
  const admitted = admitAuthorizedWorkAttempt(access, {
    kind: "task",
    taskId,
    workspaceId,
  });
  assert.equal(admitted.status, "queued");
  const basis = { taskId, attemptId: admitted.attemptId };
  const launch = await prepareAuthorizedWorkHandoff(
    { ...access, confirmWorkspace: () => true },
    workspaceId,
    basis,
  );
  assert.equal(launch.status, "prepared");
  assert.equal(
    launch.settle({ cleanup: "confirmed", outcome: "paused" }).status,
    "settled",
  );
  const input = {
    kind: "continuation",
    target: { kind: "task", id: taskId },
    basis,
  };
  const secretMarker = "-----BEGIN PRIVATE KEY-----";
  const denied = {
    status: "blocked",
    reason: "decision_content_not_permitted",
  };
  assert.deepEqual(
    executeRepositoryWorkDecision(access, {
      kind: "request",
      input: { ...input, question: secretMarker },
    }),
    denied,
  );
  const decisions = path.join(root, ".crdd", "works", "decisions");
  assert.deepEqual(fs.readdirSync(decisions), []);
  const containingMarker = registerAuthorizedWorkDecision(access, {
    ...input,
    question: secretMarker,
  });
  assert.equal(containingMarker.status, "created");
  const priorId = containingMarker.decision.id;
  const priorFile = path.join(decisions, `${priorId}.json`);
  const priorBytes = fs.readFileSync(priorFile);
  for (const operation of [
    {
      kind: "answer",
      id: priorId,
      input: { selectedOption: "cancel", comment: null },
    },
    { kind: "close", id: priorId, reason: "判断を閉じる" },
  ] as const) {
    assert.deepEqual(executeRepositoryWorkDecision(access, operation), denied);
    assert.deepEqual(fs.readFileSync(priorFile), priorBytes);
  }
  assert.equal(
    answerAuthorizedWorkDecision(access, priorId, {
      selectedOption: "cancel",
      comment: null,
    }).status,
    "saved",
  );
  const files = [
    priorFile,
    path.join(root, ".crdd", "works", "tasks", `${taskId}.json`),
    path.join(root, ".crdd", "workspaces", workspaceId, "queue.json"),
  ];
  const unchanged = files.map((file) => fs.readFileSync(file));
  assert.deepEqual(
    executeRepositoryWorkDecision(access, { kind: "apply", id: priorId }),
    denied,
  );
  assert.deepEqual(
    files.map((file) => fs.readFileSync(file)),
    unchanged,
  );
  fs.unlinkSync(priorFile);
  const created = executeRepositoryWorkDecision(access, {
    kind: "request",
    input: { ...input, question: "処置を判断する" },
  });
  assert.equal(created.status, "created");
  assert.deepEqual(Object.keys(created.decision).sort(), [
    "basis",
    "id",
    "kind",
    "question",
    "requestedAt",
    "status",
    "target",
  ]);
  const id = created.decision.id;
  assert.deepEqual(
    executeRepositoryWorkDecision(
      { ...access, principalId: "another" },
      { kind: "read", id },
    ),
    { status: "missing" },
  );
  const stored = path.join(decisions, `${id}.json`);
  const before = fs.readFileSync(stored);
  assert.deepEqual(
    executeRepositoryWorkDecision(access, {
      kind: "answer",
      id,
      input: { selectedOption: "cancel", comment: secretMarker },
    }),
    denied,
  );
  assert.deepEqual(
    executeRepositoryWorkDecision(access, {
      kind: "close",
      id,
      reason: secretMarker,
    }),
    denied,
  );
  assert.deepEqual(fs.readFileSync(stored), before);
  assert.equal(
    executeRepositoryWorkDecision(access, {
      kind: "answer",
      id,
      input: { selectedOption: "cancel", comment: "取消を選択" },
    }).status,
    "saved",
  );
  const applied = executeRepositoryWorkDecision(access, { kind: "apply", id });
  assert.ok("decision" in applied && applied.decision.status === "applied");
  assert.equal(Object.hasOwn(applied.decision, "applicationId"), false);
  assert.deepEqual(
    executeRepositoryWorkDecision(access, { kind: "apply", id }),
    applied,
  );
});
