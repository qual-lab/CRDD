/**
 * 判断の入口で機密拒否と現在の主体への結果公開を確認する。
 * @responsibility 判断入力の機密を拒否し、結果を現在の認可がある主体にだけ返すことを確認する。
 * @trace ERB-IT-004
 * @level IT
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
import { createRepositoryTestDirectory } from "../support/repository-test-directory.ts";
import { prepareFixtureWorkStorage } from "../support/work-storage-fixture.ts";

/** 共通判断の入口で合成の機密マーカーを拒否し、公開結果を絞る。 @trace ERB-IT-004 */
test("Workの判断は機密を保存せず、照会は他の利用者にも開き、適用は適用者の名義で行う", async (t) => {
  const { executeRepositoryWorkDecision } = await import("../../src/index.ts");
  const { path: root, cleanup } =
    createRepositoryTestDirectory("work-decision-");
  t.after(cleanup);
  const access = {
    root: { directory: root },
    principalId: "fixture",
    revalidate: () => true,
  };
  /** 適用者。Serverは認可済みの本人からこの形を組み立てて渡す。 */
  const owner = {
    canQueue: false,
    onQueued: () => {},
    requester: { kind: "local", principalId: access.principalId },
  } as const;
  assert.equal(prepareFixtureWorkStorage(access).status, "ready");
  const workspaceId = "direct";
  const task = createAuthorizedWorkDefinition(
    access,
    {
      kind: "task",
      title: "継続判断を確認するTask",
      objectiveId: null,
      definition: {
        instruction: "合成試験",
        acceptanceCriteria: ["確認"],
        allowedPaths: ["result.txt"],
        readPaths: [],
      },
    },
    () => true,
  );
  assert.equal(task.status, "created");
  const taskId = task.id;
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
  const containingMarker = registerAuthorizedWorkDecision(
    access,
    {
      ...input,
      question: secretMarker,
    },
    () => true,
  );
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
    answerAuthorizedWorkDecision(
      access,
      priorId,
      {
        selectedOption: "cancel",
        comment: null,
      },
      () => true,
      () => true,
    ).status,
    "saved",
  );
  const files = [
    priorFile,
    path.join(root, ".crdd", "works", "tasks", `${taskId}.json`),
    path.join(root, ".crdd", "workspaces", workspaceId, "queue.json"),
  ];
  const unchanged = files.map((file) => fs.readFileSync(file));
  // 適用者が無い・本人と異なる適用は、内容を確かめる前に拒否する。
  assert.deepEqual(
    executeRepositoryWorkDecision(access, { kind: "apply", id: priorId }),
    { status: "blocked", reason: "invalid_input" },
  );
  assert.deepEqual(
    executeRepositoryWorkDecision(
      access,
      { kind: "apply", id: priorId },
      {
        ...owner,
        requester: { kind: "local", principalId: "another" },
      },
    ),
    { status: "blocked", reason: "not_authorized" },
  );
  assert.deepEqual(
    executeRepositoryWorkDecision(
      access,
      { kind: "apply", id: priorId },
      owner,
    ),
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
  // 判断の照会は判断を求めた本人に限らない（D-R7）。開示の判定と機密検査は同じ射影を使う。
  assert.deepEqual(
    executeRepositoryWorkDecision(
      { ...access, principalId: "another" },
      { kind: "read", id },
    ),
    { status: "available", decision: created.decision },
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
  const parked = `${decisions}.before-dispatch`;
  const exactFiles = [stored, ...files.slice(1)];
  const beforeDispatch = exactFiles.map((file) => fs.readFileSync(file));
  const open = fs.openSync;
  let decisionObserved = false;
  let afterRead = 0;
  let replaced = false;
  const observe = t.mock.method(
    fs,
    "openSync",
    (...args: Parameters<typeof open>) => {
      if (args[0] === stored && args[1] === "r") decisionObserved = true;
      return open(...args);
    },
  );
  try {
    const decisionAccess = {
      ...access,
      revalidate: () => {
        // 初回の種類読戻しは通し、次の認可で同じ名前の別保存先に替える。
        if (decisionObserved && ++afterRead === 2) {
          fs.renameSync(decisions, parked);
          replaced = true;
          fs.cpSync(parked, decisions, { recursive: true });
        }
        return true;
      },
    };
    assert.deepEqual(
      executeRepositoryWorkDecision(
        decisionAccess,
        { kind: "apply", id },
        owner,
      ),
      { status: "blocked", reason: "storage_unavailable" },
    );
    assert.equal(replaced, true);
    assert.deepEqual(
      exactFiles.map((file) => fs.readFileSync(file)),
      beforeDispatch,
    );
    assert.deepEqual(
      fs.readFileSync(path.join(parked, path.basename(stored))),
      beforeDispatch[0],
    );
  } finally {
    observe.mock.restore();
    if (replaced) {
      fs.rmSync(decisions, { recursive: true });
      fs.renameSync(parked, decisions);
    }
  }
  // 判断を求めた本人以外の書込み権限者が適用する。適用者は公開の射影に含めない。
  const another = { ...access, principalId: "another" };
  const anotherOwner = {
    ...owner,
    requester: { kind: "local", principalId: "another" },
  } as const;
  const applied = executeRepositoryWorkDecision(
    another,
    { kind: "apply", id },
    anotherOwner,
  );
  assert.ok("decision" in applied && applied.decision.status === "applied");
  assert.equal(Object.hasOwn(applied.decision, "applicationId"), false);
  assert.equal(Object.hasOwn(applied.decision, "appliedBy"), false);
  assert.deepEqual(
    executeRepositoryWorkDecision(access, { kind: "apply", id }, owner),
    applied,
  );
});
