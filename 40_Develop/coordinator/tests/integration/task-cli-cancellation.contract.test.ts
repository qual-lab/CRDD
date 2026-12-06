/**
 * coordinator:integration:task-cli-cancellationの検証範囲を定義する。
 *
 * @packageDocumentation
 * @responsibility coordinator:integration:task-cli-cancellationが所有する検証責務を実行する。
 * @trace ERB-IT-003
 * @level IT
 * @scope task、cli、cancellation
 * @boundary ERB-IT-003=Related 2 Blocks: Task Runtime→Controller→外部Runtime→Recovery
 */
import assert from "node:assert/strict";
import childProcess, { execFileSync, spawnSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import path from "node:path";
import test from "node:test";
import {
  admitAuthorizedWorkAttempt,
  prepareAuthorizedWorkHandoff,
  publishPausedWorkReviewDecision,
  readLocalTaskRequestAttempt,
} from "@qual-lab/crdd-execution-model";
import { getRepository } from "@qual-lab/crdd-version-control";
import type {
  CallExpression,
  FunctionDeclaration,
  Identifier,
  Node,
  SourceFile,
  TryStatement,
  VariableDeclaration,
} from "typescript/unstable/ast";
import {
  isAwaitExpression,
  isBlock,
  isCallExpression,
  isFunctionDeclaration,
  isIdentifier,
  isIfStatement,
  isImportDeclaration,
  isNamedImports,
  isPropertyAccessExpression,
  isReturnStatement,
  isStringLiteral,
  isTryStatement,
  isVariableDeclaration,
} from "typescript/unstable/ast/is";
import type { Project } from "typescript/unstable/sync";
import { API } from "typescript/unstable/sync";
import { createRepositoryTestDirectory } from "../../../execution-model/tests/support/repository-test-directory.ts";
import { taskExecutionSelections } from "../fixtures/ai-selection.ts";

import {
  bindTaskCliCancellationSignalsToPort,
  createTaskCliCancellationLatch,
} from "../../src/cli/command.ts";

function signalGate() {
  let resolve!: () => void;
  const promise = new Promise<void>((release) => {
    resolve = release;
  });
  return { promise, resolve };
}

/** 通常の定義・待機行列・引渡しを使い、外部処置だけを有限の代役へ置く。 @trace ERB-IT-003 */
test("Task CLIは同じ試行の完了・再送・取消を分割保存で扱う", async (t) => {
  const {
    spawn,
    execFile,
    spawnSync: sync,
    execFileSync: fileSync,
  } = childProcess;
  const onlyGit = (command: string) =>
    assert.match(path.basename(command), /^git(?:\.exe)?$/iu);
  const guards = [
    t.mock.method(
      childProcess,
      "spawn",
      (...args: Parameters<typeof spawn>) => {
        onlyGit(args[0]);
        return spawn(...args);
      },
    ),
    t.mock.method(
      childProcess,
      "execFile",
      (...args: Parameters<typeof execFile>) => {
        onlyGit(args[0]);
        return execFile(...args);
      },
    ),
    t.mock.method(
      childProcess,
      "spawnSync",
      (...args: Parameters<typeof sync>) => {
        onlyGit(args[0]);
        return sync(...args);
      },
    ),
    t.mock.method(
      childProcess,
      "execFileSync",
      (...args: Parameters<typeof fileSync>) => {
        onlyGit(args[0]);
        return fileSync(...args);
      },
    ),
  ];
  syncBuiltinESMExports();
  t.after(() => {
    for (const guard of guards) guard.mock.restore();
    syncBuiltinESMExports();
  });
  const { path: root, cleanup } =
    createRepositoryTestDirectory("cli-work-attempt-");
  t.after(cleanup);
  const config = path.join(root, ".fixture-gitconfig");
  fs.writeFileSync(config, "");
  execFileSync("git", ["init", "--quiet", "--template="], {
    cwd: root,
    env: {
      ...Object.fromEntries(
        Object.entries(process.env).filter(([name]) => !/^git_/iu.test(name)),
      ),
      GIT_CONFIG_NOSYSTEM: "1",
      GIT_CONFIG_GLOBAL: config,
    },
    windowsHide: true,
  });
  fs.mkdirSync(path.join(root, ".git", "info"));
  fs.writeFileSync(path.join(root, ".git", "info", "exclude"), "");
  const repository = getRepository(root);
  assert.equal(repository.status, "completed");
  const api = await import("../../src/api.ts");
  let behavior:
    | "settle"
    | "leave_waiting"
    | "run_cancel"
    | "before_dispatch"
    | "review_rejected"
    | "review_waiting"
    | "review_waiting_not_published"
    | "release_unconfirmed" = "settle";
  let arrived = signalGate();
  const continueAfterCancellation = signalGate();
  let calls = 0;
  const start: typeof api.startWorkspaceWorkAttempt = async (
    access,
    target,
    signal,
  ) => {
    calls++;
    if (behavior === "leave_waiting")
      return { status: "blocked", reason: "execution_unavailable" };
    if (behavior === "before_dispatch") {
      arrived.resolve();
      if (!signal.aborted)
        await new Promise<void>((resolve) =>
          signal.addEventListener("abort", () => resolve(), { once: true }),
        );
      return { status: "blocked", reason: "not_authorized" };
    }
    const handoff = await prepareAuthorizedWorkHandoff(
      { ...access, confirmWorkspace: () => true },
      target.workspaceId,
      { taskId: target.taskId, attemptId: target.attemptId },
      "standalone",
      signal,
    );
    assert.equal(handoff.status, "prepared");
    const pause =
      behavior === "review_waiting" ||
      behavior === "review_waiting_not_published";
    if (pause) {
      assert.equal(
        handoff.settle({ cleanup: "confirmed", outcome: "paused" }).status,
        "settled",
      );
      // Providerの代役は、回収と停止確定後の同じ試行に保存されたレビュー待ちを再現する。
      const taskFile = path.join(
        root,
        ".crdd",
        "works",
        "tasks",
        `${target.taskId}.json`,
      );
      const record = JSON.parse(fs.readFileSync(taskFile, "utf8"));
      const saved = record.attempts[0];
      assert.equal(saved.id, target.attemptId);
      assert.equal(saved.state, "paused");
      const message = "試験専用の非公開指摘";
      saved.reviewWait = {
        decisionId: randomUUID(),
        respondentPrincipalId: access.principalId,
        requestedAt: new Date().toISOString(),
        review: {
          decision: "changes_requested",
          findingCount: 1,
          roundCount: 1,
        },
        roundLimit: 1,
        selections: taskExecutionSelections(),
        findings: [
          {
            severity: "medium",
            path: "sample.txt",
            category: "implementation_defect",
            criterionNumber: 1,
            message,
            messageSha256: createHash("sha256").update(message).digest("hex"),
          },
        ],
      };
      fs.writeFileSync(taskFile, `${JSON.stringify(record, null, 2)}\n`);
      const published = behavior === "review_waiting";
      if (published) {
        const decision = publishPausedWorkReviewDecision(
          access,
          { ...target, launchGeneration: saved.launchGeneration },
          () => true,
        );
        assert.equal(decision.status, "created");
      }
      return {
        status: "started",
        isCancellable: () => false,
        completion: Promise.resolve(
          published ? { status: "settled" } : { status: "unconfirmed" },
        ),
      };
    }
    const outcome =
      behavior === "run_cancel"
        ? "cancelled"
        : behavior === "review_rejected"
          ? "failed"
          : "completed";
    const completion = (async () => {
      if (outcome === "cancelled") {
        arrived.resolve();
        if (!signal.aborted)
          await new Promise<void>((resolve) =>
            signal.addEventListener("abort", () => resolve(), { once: true }),
          );
        await continueAfterCancellation.promise;
      }
      if (behavior === "release_unconfirmed") {
        const rmSync = fs.rmSync;
        const removal = t.mock.method(
          fs,
          "rmSync",
          (...args: Parameters<typeof rmSync>) => {
            if (
              typeof args[0] === "string" &&
              path.basename(args[0]).startsWith("execution-model.dispatch.")
            ) {
              rmSync(...args);
              throw Object.assign(new Error("結果報告を失った解放"), {
                code: "EIO",
              });
            }
            return rmSync(...args);
          },
        );
        try {
          const result = handoff.settle({ cleanup: "confirmed", outcome });
          assert.equal(result.status, "unconfirmed");
          assert.ok(result.recoveryId);
          return {
            status: "unconfirmed",
            recoveryId: result.recoveryId,
          } as const;
        } finally {
          removal.mock.restore();
        }
      }
      assert.equal(
        handoff.settle({
          cleanup: "confirmed",
          outcome,
          ...(outcome === "completed" && {
            review: { decision: "approved", findingCount: 0, roundCount: 0 },
          }),
          ...(outcome === "failed" && {
            review: {
              decision: "changes_requested",
              findingCount: 2,
              roundCount: 3,
            },
          }),
        }).status,
        "settled",
      );
      return { status: "settled" } as const;
    })();
    return {
      status: "started",
      isCancellable: () => !signal.aborted,
      completion,
    };
  };
  const module = t.mock.module(
    new URL("../../src/api.ts", import.meta.url).href,
    {
      namedExports: { ...api, startWorkspaceWorkAttempt: start },
    },
  );
  try {
    const { executeLocalTask }: typeof import("../../src/cli/task.ts") =
      await import(
        new URL("../../src/cli/task.ts?local-cli-fixture", import.meta.url).href
      );
    const command = {
      mode: "workspace_edit",
      workType: null,
      prompt: "合成の変更を確認する",
      contextReferences: ["PROJECT_CONTEXT.md"],
      allowedPaths: ["sample.txt"],
      workspaceId: null,
    } as const;
    const principal = "local.email.fixture@example.invalid";
    const execute = (
      requestId: string,
      options: Partial<Parameters<typeof executeLocalTask>[2]> = {},
      signal = new AbortController().signal,
    ) =>
      executeLocalTask(
        repository.capability,
        principal,
        { ...command, requestId, ...options },
        signal,
      );
    assert.equal(
      (await execute("bad-selection", { workType: "coding" })).reason,
      "task_selection_override_unsupported",
    );
    assert.equal(fs.existsSync(path.join(root, ".crdd")), false);
    const result = await execute("completed-task");
    assert.equal(result.status, "completed");
    assert.ok("review" in result);
    assert.deepEqual(result.review, {
      decision: "approved",
      findingCount: 0,
      roundCount: 0,
    });
    assert.deepEqual(await execute("completed-task"), result);
    assert.equal(calls, 1);
    assert.equal(
      (await execute("completed-task", { prompt: "別の指示" })).reason,
      "task_definition_changed",
    );
    const saved = api.getRepositoryWorkDefinition(
      {
        root: { directory: root },
        principalId: principal,
        revalidate: () => true,
      },
      "task",
      "completed-task",
    );
    assert.equal(saved.status, "available");
    assert.equal(saved.value.kind, "task");
    assert.equal(saved.value.objectiveId, null);
    assert.equal(saved.value.definition.instruction, command.prompt);

    behavior = "leave_waiting";
    const waiting = await execute("waiting-task");
    assert.equal(waiting.status, "blocked");
    assert.equal(waiting.reason, "execution_unavailable");
    assert.ok("attemptId" in waiting && waiting.attemptId);
    const queue = path.join(
      root,
      ".crdd",
      "workspaces",
      "direct",
      "queue.json",
    );
    const before = fs.readFileSync(queue);
    assert.equal((await execute("other-task")).reason, "workspace_busy");
    assert.deepEqual(fs.readFileSync(queue), before);
    behavior = "settle";
    const resumed = await execute("waiting-task");
    assert.equal(resumed.status, "completed");
    assert.ok("attemptId" in resumed);
    assert.equal(resumed.attemptId, waiting.attemptId);

    behavior = "run_cancel";
    const controller = new AbortController();
    let returned = false;
    const running = execute("cancelled-task", {}, controller.signal).then(
      (value) => {
        returned = true;
        return value;
      },
    );
    try {
      await Promise.race([arrived.promise, running]);
      assert.equal(returned, false);
      assert.equal((await execute("cancelled-task")).reason, "task_in_use");
      controller.abort();
      await Promise.resolve();
      assert.equal(returned, false);
    } finally {
      controller.abort();
      continueAfterCancellation.resolve();
    }
    const cancelled = await running;
    assert.equal(cancelled.status, "cancelled");
    assert.deepEqual(await execute("cancelled-task"), cancelled);
    assert.deepEqual(JSON.parse(fs.readFileSync(queue, "utf8")), []);

    behavior = "before_dispatch";
    arrived = signalGate();
    const waitingCancellation = new AbortController();
    const beforeDispatch = execute(
      "cancelled-before-dispatch",
      {},
      waitingCancellation.signal,
    );
    try {
      await Promise.race([arrived.promise, beforeDispatch]);
      assert.match(
        fs.readFileSync(queue, "utf8"),
        /cancelled-before-dispatch/u,
      );
    } finally {
      waitingCancellation.abort();
    }
    assert.equal((await beforeDispatch).status, "cancelled");
    assert.deepEqual(JSON.parse(fs.readFileSync(queue, "utf8")), []);

    behavior = "review_rejected";
    const rejected = await execute("review-rejected-task");
    assert.equal(rejected.status, "failed");
    assert.equal(rejected.reason, "independent_review_not_approved");
    assert.ok("review" in rejected);
    assert.deepEqual(rejected.review, {
      decision: "changes_requested",
      findingCount: 2,
      roundCount: 3,
    });
    assert.deepEqual(await execute("review-rejected-task"), rejected);

    const readAuthority = {
      root: { directory: root },
      principalId: principal,
      revalidate: () => true,
    };
    for (const published of [false, true]) {
      behavior = published ? "review_waiting" : "review_waiting_not_published";
      const taskId = published
        ? "review-published-task"
        : "review-unpublished-task";
      const response = await execute(taskId);
      assert.equal(response.status, "paused");
      assert.ok(
        "attemptId" in response && typeof response.attemptId === "string",
      );
      const { attemptId } = response;
      assert.deepEqual(response, {
        status: "paused",
        state: "paused",
        reason: published
          ? "review_decision_pending"
          : "review_decision_publication_unconfirmed",
        requestId: taskId,
        taskId,
        attemptId,
        workspaceId: "direct",
      });
      const callsBeforeReplay: number = calls;
      assert.deepEqual(await execute(taskId), response);
      assert.equal(
        (await execute(taskId, { prompt: "別の指示" })).reason,
        "task_definition_changed",
      );
      const other = await executeLocalTask(
        repository.capability,
        "local.email.other@example.invalid",
        { ...command, requestId: taskId },
        new AbortController().signal,
      );
      assert.deepEqual(other, {
        status: "blocked",
        reason: "task_in_use",
        requestId: taskId,
      });
      const same = api.getRepositoryWorkDefinition(
        readAuthority,
        "task",
        taskId,
      );
      assert.equal(same.status, "available");
      assert.equal(same.value.kind, "task");
      assert.deepEqual(
        readLocalTaskRequestAttempt(
          { ...readAuthority, revalidate: () => false },
          taskId,
          "direct",
          same.value.definition,
        ),
        { status: "blocked", reason: "not_authorized" },
      );
      const taskFile = path.join(
        root,
        ".crdd",
        "works",
        "tasks",
        `${taskId}.json`,
      );
      const pending = `${taskFile}.pending`;
      fs.writeFileSync(pending, fs.readFileSync(taskFile), { flag: "wx" });
      try {
        assert.deepEqual(
          readLocalTaskRequestAttempt(
            readAuthority,
            taskId,
            "direct",
            same.value.definition,
          ),
          {
            status: "unconfirmed",
            reason: "task_attempt_settlement_unconfirmed",
            attemptId,
          },
        );
      } finally {
        fs.unlinkSync(pending);
      }
      if (!published) {
        const task = JSON.parse(fs.readFileSync(taskFile, "utf8"));
        const savedAttempt = task.attempts[0];
        const published = publishPausedWorkReviewDecision(
          readAuthority,
          {
            taskId,
            attemptId,
            workspaceId: "direct",
            launchGeneration: savedAttempt.launchGeneration,
          },
          () => true,
        );
        assert.equal(published.status, "created");
        assert.equal(published.decision.id, savedAttempt.reviewWait.decisionId);
        assert.deepEqual(await execute(taskId), {
          ...response,
          reason: "review_decision_pending",
        });
      }
      assert.equal(calls, callsBeforeReplay);
      assert.deepEqual(JSON.parse(fs.readFileSync(queue, "utf8")), []);
    }

    behavior = "release_unconfirmed";
    const unconfirmed = await execute("unconfirmed-task");
    assert.equal(unconfirmed.status, "unknown");
    assert.ok("recoveryId" in unconfirmed && unconfirmed.recoveryId);
    assert.ok("attemptId" in unconfirmed && unconfirmed.attemptId);
    const callsAfterFault = calls;
    const repeated = await execute("unconfirmed-task");
    assert.equal(repeated.status, "unknown");
    assert.ok("recoveryId" in repeated);
    assert.equal(repeated.recoveryId, unconfirmed.recoveryId);
    assert.equal(calls, callsAfterFault);

    // 別の利用側が通常の受付で作った2番目の試行を、古いCLI要求で起動しない。
    const second = admitAuthorizedWorkAttempt(
      {
        root: { directory: root },
        principalId: principal,
        revalidate: () => true,
      },
      { kind: "task", taskId: "completed-task", workspaceId: "direct" },
    );
    assert.equal(second.status, "queued");
    assert.ok("attemptId" in result && result.attemptId !== second.attemptId);
    const afterSecond = fs.readFileSync(queue);
    assert.equal(
      (await execute("completed-task")).reason,
      "task_attempt_ambiguous",
    );
    assert.deepEqual(fs.readFileSync(queue), afterSecond);
    assert.equal(calls, callsAfterFault);
  } finally {
    module.restore();
  }
});

/**
 * CLI取消latchは重複signalを同じPromiseと一つのobserverへ収束するを検証する。
 *
 * @responsibility CLI取消latchは重複signalを同じPromiseと一つのobserverへ収束するの合否判定を所有する。
 * @trace ERB-IT-003
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus CLI取消latchは重複signalを同じPromiseと一つのobserverへ収束するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary ERB-IT-003=Direct Boundary: coordinator Test Source→対象契約
 */
test("CLI取消latchは重複signalを同じPromiseと一つのobserverへ収束する", async () => {
  let cancelEffects = 0;
  const receipt = Object.freeze({ status: "requested" });
  const latch = createTaskCliCancellationLatch(() => {
    cancelEffects += 1;
    return Promise.resolve(receipt);
  });
  const first = latch.request();
  const duplicate = latch.request();
  assert.strictEqual(duplicate, first);
  assert.strictEqual(await first, receipt);
  assert.equal(cancelEffects, 1);
  assert.equal(latch.observerCount(), 1);
});

/**
 * CLI取消latchは同期throwと非同期rejectを未処理rejectionへ流さないを検証する。
 *
 * @responsibility CLI取消latchは同期throwと非同期rejectを未処理rejectionへ流さないの合否判定を所有する。
 * @trace ERB-IT-003
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus CLI取消latchは同期throwと非同期rejectを未処理rejectionへ流さないの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary ERB-IT-003=Direct Boundary: coordinator Test Source→対象契約
 */
test("CLI取消latchは同期throwと非同期rejectを未処理rejectionへ流さない", async () => {
  for (const requestCancellation of [
    () => {
      throw new Error("fixed_sync_throw");
    },
    () => Promise.reject(new Error("fixed_async_reject")),
  ]) {
    const latch = createTaskCliCancellationLatch(requestCancellation);
    const observed = latch.request();
    assert.strictEqual(latch.request(), observed);
    await assert.rejects(observed);
    await new Promise<void>((resolve) => setImmediate(resolve));
    assert.equal(latch.observerCount(), 1);
  }
});

/**
 * CLI取消latchはnever receiptも重複Effectなしで保持するを検証する。
 *
 * @responsibility CLI取消latchはnever receiptも重複Effectなしで保持するの合否判定を所有する。
 * @trace ERB-IT-003
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus CLI取消latchはnever receiptも重複Effectなしで保持するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary ERB-IT-003=Direct Boundary: coordinator Test Source→対象契約
 */
test("CLI取消latchはnever receiptも重複Effectなしで保持する", () => {
  let cancelEffects = 0;
  const never = new Promise<never>(() => undefined);
  const latch = createTaskCliCancellationLatch(() => {
    cancelEffects += 1;
    return never;
  });
  assert.strictEqual(latch.request(), never);
  assert.strictEqual(latch.request(), never);
  assert.equal(cancelEffects, 1);
  assert.equal(latch.observerCount(), 1);
});

/**
 * CLI signal bindingは同一listenerを両signalへ結合して冪等に解除するを検証する。
 *
 * @responsibility CLI signal bindingは同一listenerを両signalへ結合して冪等に解除するの合否判定を所有する。
 * @trace ERB-IT-003
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus CLI signal bindingは同一listenerを両signalへ結合して冪等に解除するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary ERB-IT-003=Direct Boundary: coordinator Test Source→対象契約
 */
test("CLI signal bindingは同一listenerを両signalへ結合して冪等に解除する", () => {
  const emitter = new EventEmitter();
  const registrations: Array<readonly [string, () => void]> = [];
  const removals: Array<readonly [string, () => void]> = [];
  let cancellationEffects = 0;
  const binding = bindTaskCliCancellationSignalsToPort(
    {
      on: (signal, listener) => {
        registrations.push([signal, listener]);
        emitter.on(signal, listener);
      },
      removeListener: (signal, listener) => {
        removals.push([signal, listener]);
        emitter.removeListener(signal, listener);
      },
    },
    () => {
      cancellationEffects += 1;
      return Promise.resolve();
    },
  );
  assert.equal(binding.status, "bound");
  assert.equal(registrations.length, 2);
  assert.strictEqual(registrations[0]?.[1], registrations[1]?.[1]);
  emitter.emit("SIGINT");
  emitter.emit("SIGTERM");
  assert.equal(cancellationEffects, 1);
  assert.equal(binding.cancellation.observerCount(), 1);
  assert.deepEqual(binding.unbind(), {
    status: "released",
    failedSignals: [],
  });
  assert.equal(removals.length, 2);
  assert.strictEqual(removals[0]?.[1], registrations[0]?.[1]);
  assert.strictEqual(removals[1]?.[1], registrations[0]?.[1]);
  assert.deepEqual(binding.unbind(), {
    status: "released",
    failedSignals: [],
  });
  assert.equal(removals.length, 2);
  emitter.emit("SIGINT");
  emitter.emit("SIGTERM");
  assert.equal(cancellationEffects, 1);
});

/**
 * CLI signal bindingは登録中signalも単一取消Effectへ収束するを検証する。
 *
 * @responsibility CLI signal bindingは登録中signalも単一取消Effectへ収束するの合否判定を所有する。
 * @trace ERB-IT-003
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus CLI signal bindingは登録中signalも単一取消Effectへ収束するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary ERB-IT-003=Direct Boundary: coordinator Test Source→対象契約
 */
test("CLI signal bindingは登録中signalも単一取消Effectへ収束する", () => {
  let cancellationEffects = 0;
  let firstListener: (() => void) | null = null;
  const binding = bindTaskCliCancellationSignalsToPort(
    {
      on: (signal, listener) => {
        if (signal === "SIGINT") {
          firstListener = listener;
          listener();
        } else {
          assert.strictEqual(listener, firstListener);
          listener();
        }
      },
      removeListener: () => undefined,
    },
    () => {
      cancellationEffects += 1;
      return Promise.resolve();
    },
  );
  assert.equal(binding.status, "bound");
  assert.equal(cancellationEffects, 1);
  assert.equal(binding.cancellation.observerCount(), 1);
  assert.equal(binding.unbind().status, "released");
});

/**
 * CLI signal bindingは各登録失敗を取消と登録済みlistenerのrollbackへ閉じるを検証する。
 *
 * @responsibility CLI signal bindingは各登録失敗を取消と登録済みlistenerのrollbackへ閉じるの合否判定を所有する。
 * @trace ERB-IT-003
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus CLI signal bindingは各登録失敗を取消と登録済みlistenerのrollbackへ閉じるの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary ERB-IT-003=Direct Boundary: coordinator Test Source→対象契約
 */
test("CLI signal bindingは各登録失敗を取消と登録済みlistenerのrollbackへ閉じる", () => {
  for (const failAt of [1, 2]) {
    const removals: string[] = [];
    let registrations = 0;
    let cancellationEffects = 0;
    const binding = bindTaskCliCancellationSignalsToPort(
      {
        on: () => {
          registrations += 1;
          if (registrations === failAt) throw new Error("fixed_bind_failure");
        },
        removeListener: (signal) => removals.push(signal),
      },
      () => {
        cancellationEffects += 1;
        return Promise.resolve();
      },
    );
    assert.equal(binding.status, "binding_failed");
    assert.equal(cancellationEffects, 1);
    assert.equal(binding.cancellation.observerCount(), 1);
    assert.deepEqual(removals, failAt === 1 ? [] : ["SIGINT"]);
    assert.equal(binding.unbind().status, "released");
  }
});

/**
 * CLI signal bindingはrollback・解除の片側失敗でも全signalを試行し非成功を保持するを検証する。
 *
 * @responsibility CLI signal bindingはrollback・解除の片側失敗でも全signalを試行し非成功を保持するの合否判定を所有する。
 * @trace ERB-IT-003
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus CLI signal bindingはrollback・解除の片側失敗でも全signalを試行し非成功を保持するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary ERB-IT-003=Direct Boundary: coordinator Test Source→対象契約
 */
test("CLI signal bindingはrollback・解除の片側失敗でも全signalを試行し非成功を保持する", () => {
  const rollbackAttempts: string[] = [];
  let registrations = 0;
  const failedBinding = bindTaskCliCancellationSignalsToPort(
    {
      on: () => {
        registrations += 1;
        if (registrations === 2) throw new Error("fixed_second_bind_failure");
      },
      removeListener: (signal) => {
        rollbackAttempts.push(signal);
        throw new Error("fixed_rollback_failure");
      },
    },
    () => Promise.resolve(),
  );
  assert.equal(failedBinding.status, "binding_failed");
  assert.deepEqual(rollbackAttempts, ["SIGINT"]);
  assert.equal(failedBinding.unbind().status, "failed");
  assert.deepEqual(rollbackAttempts, ["SIGINT", "SIGINT"]);

  const releaseAttempts: string[] = [];
  const bound = bindTaskCliCancellationSignalsToPort(
    {
      on: () => undefined,
      removeListener: (signal) => {
        releaseAttempts.push(signal);
        if (signal === "SIGINT") throw new Error("fixed_release_failure");
      },
    },
    () => Promise.resolve(),
  );
  assert.equal(bound.unbind().status, "failed");
  assert.deepEqual(releaseAttempts, ["SIGINT", "SIGTERM"]);
  assert.equal(bound.unbind().status, "failed");
  assert.deepEqual(releaseAttempts, ["SIGINT", "SIGTERM"]);
});

/**
 * CLI相当のvoid取消はstrict独立Processで未処理rejectionを作らないを検証する。
 *
 * @responsibility CLI相当のvoid取消はstrict独立Processで未処理rejectionを作らないの合否判定を所有する。
 * @trace ERB-IT-003
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus CLI相当のvoid取消はstrict独立Processで未処理rejectionを作らないの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary ERB-IT-003=Direct Boundary: coordinator Test Source→対象契約
 */
test("CLI相当のvoid取消はstrict独立Processで未処理rejectionを作らない", () => {
  const fixture = path.join(
    import.meta.dirname,
    "..",
    "fixtures",
    "task-cli-cancellation-strict-probe.ts",
  );
  for (const scenario of ["sync_throw", "async_reject", "malformed", "never"]) {
    const child = spawnSync(
      process.execPath,
      ["--unhandled-rejections=strict", fixture, scenario],
      {
        cwd: path.resolve(import.meta.dirname, "../.."),
        encoding: "utf8",
        timeout: 10_000,
      },
    );
    assert.equal(child.error, undefined, scenario);
    assert.equal(child.status, 0, `${scenario}: ${child.stderr}`);
    assert.equal(child.signal, null, scenario);
    assert.equal(child.stderr, "", scenario);
    const lines = child.stdout.trimEnd().split("\n");
    assert.equal(lines.length, 1, scenario);
    assert.deepEqual(JSON.parse(lines[0] ?? "null"), {
      scenario,
      cancellationEffects: 1,
      observerCount: 1,
      sigintListeners: 0,
      sigtermListeners: 0,
      outputCount: 1,
    });
  }
});

/**
 * visitTreeのTest準備責務を実行する。
 *
 * @responsibility visitTreeがTest Caseへ渡す前提状態または観測値を決定論的に構築する。
 * @trace ERB-IT-003
 * @precondition 呼出し元Test Caseが必要な入力を渡す。
 * @stimulus visitTreeを呼び出す。
 * @observation 返却値、生成fixtureまたは観測値を取得する。
 * @oracle 呼出し元Test Caseが期待条件を判定できる形で結果を返す。
 * @cleanup 呼出し元Test Caseまたは登録済みhookが作成資源を清掃する。
 * @boundary ERB-IT-003=Direct Boundary: coordinator Test Source→対象契約
 */
function visitTree(root: Node, visitor: (node: Node) => void) {
  /**
   * visitのTest準備責務を実行する。
   *
   * @responsibility visitがTest Caseへ渡す前提状態または観測値を決定論的に構築する。
   * @trace ERB-IT-003
   * @precondition 呼出し元Test Caseが必要な入力を渡す。
   * @stimulus visitを呼び出す。
   * @observation 返却値、生成fixtureまたは観測値を取得する。
   * @oracle 呼出し元Test Caseが期待条件を判定できる形で結果を返す。
   * @cleanup 呼出し元Test Caseまたは登録済みhookが作成資源を清掃する。
   * @boundary ERB-IT-003=Direct Boundary: coordinator Test Source→対象契約
   */
  const visit = (node: Node) => {
    visitor(node);
    node.forEachChild(visit);
  };
  visit(root);
}

/**
 * namedImportIdentifierのTest準備責務を実行する。
 *
 * @responsibility namedImportIdentifierがTest Caseへ渡す前提状態または観測値を決定論的に構築する。
 * @trace ERB-IT-003
 * @precondition 呼出し元Test Caseが必要な入力を渡す。
 * @stimulus namedImportIdentifierを呼び出す。
 * @observation 返却値、生成fixtureまたは観測値を取得する。
 * @oracle 呼出し元Test Caseが期待条件を判定できる形で結果を返す。
 * @cleanup 呼出し元Test Caseまたは登録済みhookが作成資源を清掃する。
 * @boundary ERB-IT-003=Direct Boundary: coordinator Test Source→対象契約
 */
function namedImportIdentifier(
  sourceFile: SourceFile,
  importedName: string,
  moduleName: string,
) {
  const matches: Identifier[] = [];
  for (const statement of sourceFile.statements) {
    if (
      !isImportDeclaration(statement) ||
      !isStringLiteral(statement.moduleSpecifier) ||
      statement.moduleSpecifier.text !== moduleName ||
      !statement.importClause?.namedBindings ||
      !isNamedImports(statement.importClause.namedBindings)
    )
      continue;
    for (const element of statement.importClause.namedBindings.elements) {
      const exportedName = element.propertyName?.text ?? element.name.text;
      if (exportedName === importedName) matches.push(element.name);
    }
  }
  return matches;
}

/**
 * callPropertyNameのTest準備責務を実行する。
 *
 * @responsibility callPropertyNameがTest Caseへ渡す前提状態または観測値を決定論的に構築する。
 * @trace ERB-IT-003
 * @precondition 呼出し元Test Caseが必要な入力を渡す。
 * @stimulus callPropertyNameを呼び出す。
 * @observation 返却値、生成fixtureまたは観測値を取得する。
 * @oracle 呼出し元Test Caseが期待条件を判定できる形で結果を返す。
 * @cleanup 呼出し元Test Caseまたは登録済みhookが作成資源を清掃する。
 * @boundary ERB-IT-003=Direct Boundary: coordinator Test Source→対象契約
 */
function callPropertyName(call: CallExpression) {
  return isPropertyAccessExpression(call.expression) &&
    isIdentifier(call.expression.name)
    ? call.expression.name.text
    : null;
}

/**
 * inspectTaskCliCancellationWiringのTest準備責務を実行する。
 *
 * @responsibility inspectTaskCliCancellationWiringがTest Caseへ渡す前提状態または観測値を決定論的に構築する。
 * @trace ERB-IT-003
 * @precondition 呼出し元Test Caseが必要な入力を渡す。
 * @stimulus inspectTaskCliCancellationWiringを呼び出す。
 * @observation 返却値、生成fixtureまたは観測値を取得する。
 * @oracle 呼出し元Test Caseが期待条件を判定できる形で結果を返す。
 * @cleanup 呼出し元Test Caseまたは登録済みhookが作成資源を清掃する。
 * @boundary ERB-IT-003=Direct Boundary: coordinator Test Source→対象契約
 */
function inspectTaskCliCancellationWiring(
  project: Project,
  sourceFile: SourceFile,
) {
  const failures: string[] = [];
  const checker = project.checker;
  const helper = sourceFile.statements
    .filter(
      (node): node is FunctionDeclaration =>
        isFunctionDeclaration(node) &&
        node.name?.text === "bindTaskCliCancellationSignals",
    )
    .map((node) => node.name)
    .filter((name): name is Identifier => name !== undefined);
  const execution = namedImportIdentifier(
    sourceFile,
    "executeLocalTask",
    "./task.ts",
  );
  if (helper.length !== 1 || execution.length !== 1)
    return ["operation_import_not_exact"];
  const helperImport = helper[0],
    executionImport = execution[0];
  assert.ok(helperImport && executionImport);
  const helperSymbol = checker.getResolvedSymbol(helperImport);
  const executionSymbol = checker.getResolvedSymbol(executionImport);
  const functions = sourceFile.statements.filter(
    (n): n is FunctionDeclaration =>
      isFunctionDeclaration(n) && n.name?.text === "runTaskCommand",
  );
  const body = functions[0]?.body;
  if (functions.length !== 1 || !body) return ["task_function_not_exact"];
  const calls: CallExpression[] = [],
    identifiers: Identifier[] = [],
    declarations: VariableDeclaration[] = [],
    tries: TryStatement[] = [];
  visitTree(body, (n) => {
    if (isCallExpression(n)) calls.push(n);
    if (isIdentifier(n)) identifiers.push(n);
    if (isVariableDeclaration(n)) declarations.push(n);
    if (isTryStatement(n)) tries.push(n);
  });
  const helperCalls = calls.filter(
    (c) =>
      isIdentifier(c.expression) &&
      checker.getResolvedSymbol(c.expression)?.id === helperSymbol?.id,
  );
  const executions = calls.filter(
    (c) =>
      isIdentifier(c.expression) &&
      checker.getResolvedSymbol(c.expression)?.id === executionSymbol?.id,
  );
  if (helperCalls.length !== 1) failures.push("helper_call_not_exact");
  if (executions.length !== 1) failures.push("execution_call_not_exact");
  const binding = declarations.filter(
    (d) => isIdentifier(d.name) && d.name.text === "cancellation",
  );
  const controllers = declarations.filter(
    (d) => isIdentifier(d.name) && d.name.text === "controller",
  );
  const bindingSymbol =
    binding[0] && isIdentifier(binding[0].name)
      ? checker.getResolvedSymbol(binding[0].name)
      : undefined;
  const controllerSymbol =
    controllers[0] && isIdentifier(controllers[0].name)
      ? checker.getResolvedSymbol(controllers[0].name)
      : undefined;
  if (binding.length !== 1 || !bindingSymbol)
    failures.push("binding_not_exact");
  if (controllers.length !== 1 || !controllerSymbol)
    failures.push("controller_not_exact");
  for (const identifier of identifiers) {
    const expected =
      identifier.text === "cancellation"
        ? bindingSymbol
        : identifier.text === "controller"
          ? controllerSymbol
          : undefined;
    if (expected && checker.getResolvedSymbol(identifier)?.id !== expected.id)
      failures.push("binding_shadowed_or_unresolved");
  }
  /**
   * 呼出し受信側のSymbolを取得し、同名変数の別物を区別する。
   * @responsibility AST上の受信側を型検査済みSymbolへ対応付ける。
   * @trace ERB-IT-003
   * @precondition 固定Sourceの型検査Contextが構築済みである。
   * @stimulus Property呼出しの受信側を照会する。
   * @observation 解決したSymbol又はundefinedを返す。
   * @oracle 同名でも別宣言なら同一Symbolとして扱わない。
   * @cleanup N/A: メモリ内の読取りだけを行う。
   * @boundary ERB-IT-003=Direct Boundary: CLI ASTとSymbol解決。
   */
  const receiver = (c: CallExpression) =>
    isPropertyAccessExpression(c.expression) &&
    isIdentifier(c.expression.expression)
      ? checker.getResolvedSymbol(c.expression.expression)
      : undefined;
  const unbind = calls.filter(
    (c) =>
      callPropertyName(c) === "unbind" && receiver(c)?.id === bindingSymbol?.id,
  );
  const abort = calls.filter(
    (c) =>
      callPropertyName(c) === "abort" &&
      receiver(c)?.id === controllerSymbol?.id,
  );
  if (unbind.length !== 1) failures.push("unbind_not_exact");
  if (
    abort.length !== 1 ||
    !helperCalls[0] ||
    !abort[0] ||
    abort[0].pos < helperCalls[0].pos ||
    abort[0].end > helperCalls[0].end
  )
    failures.push("abort_not_in_binding");
  const executionCall = executions[0],
    signal = executionCall?.arguments[3];
  if (!executionCall || !isAwaitExpression(executionCall.parent))
    failures.push("execution_not_awaited");
  if (
    !signal ||
    !isPropertyAccessExpression(signal) ||
    signal.name.text !== "signal" ||
    !isIdentifier(signal.expression) ||
    checker.getResolvedSymbol(signal.expression)?.id !== controllerSymbol?.id
  )
    failures.push("execution_signal_mismatch");
  const lifecycle = tries.filter(
    (t) =>
      t.finallyBlock &&
      unbind[0] &&
      unbind[0].pos >= t.finallyBlock.pos &&
      unbind[0].end <= t.finallyBlock.end,
  );
  const lifecycleTry = lifecycle[0];
  if (
    lifecycle.length !== 1 ||
    !lifecycleTry ||
    !executionCall ||
    executionCall.pos < lifecycleTry.tryBlock.pos ||
    executionCall.end > lifecycleTry.tryBlock.end
  )
    failures.push("execution_unbind_finally_mismatch");
  const outputs = calls.filter(
    (c) =>
      callPropertyName(c) === "write" &&
      isPropertyAccessExpression(c.expression) &&
      isPropertyAccessExpression(c.expression.expression) &&
      c.expression.expression.name.text === "stdout",
  );
  const guard = body.statements[0],
    guardBlock =
      guard && isIfStatement(guard) && isBlock(guard.thenStatement)
        ? guard.thenStatement
        : null;
  const guardReturn = guardBlock?.statements.at(-1);
  if (!guardBlock || !guardReturn || !isReturnStatement(guardReturn))
    failures.push("argument_rejection_not_guarded");
  if (
    outputs
      .filter(
        (c) => !guardBlock || c.pos < guardBlock.pos || c.end > guardBlock.end,
      )
      .some((c) => !lifecycle[0] || c.pos < lifecycle[0].end)
  )
    failures.push("report_before_join");
  if (
    calls.some(
      (c) =>
        isPropertyAccessExpression(c.expression) &&
        isIdentifier(c.expression.expression) &&
        c.expression.expression.text === "process" &&
        ["on", "removeListener"].includes(c.expression.name.text),
    )
  )
    failures.push("direct_signal_call_present");
  return Object.freeze(failures);
}

/**
 * projectSourceFileのTest準備責務を実行する。
 *
 * @responsibility projectSourceFileがTest Caseへ渡す前提状態または観測値を決定論的に構築する。
 * @trace ERB-IT-003
 * @precondition 呼出し元Test Caseが必要な入力を渡す。
 * @stimulus projectSourceFileを呼び出す。
 * @observation 返却値、生成fixtureまたは観測値を取得する。
 * @oracle 呼出し元Test Caseが期待条件を判定できる形で結果を返す。
 * @cleanup 呼出し元Test Caseまたは登録済みhookが作成資源を清掃する。
 * @boundary ERB-IT-003=Direct Boundary: coordinator Test Source→対象契約
 */
function projectSourceFile(project: Project, fileName: string) {
  const normalized = path.resolve(fileName).replaceAll("\\", "/");
  const sourceFile = project.program.getSourceFile(normalized);
  assert.ok(sourceFile, normalized);
  return sourceFile;
}

/**
 * 公開CLIはproduction helperの単一bindingとfinally解除をAST・symbolで固定するを検証する。
 *
 * @responsibility 公開CLIはproduction helperの単一bindingとfinally解除をAST・symbolで固定するの合否判定を所有する。
 * @trace ERB-IT-003
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 公開CLIはproduction helperの単一bindingとfinally解除をAST・symbolで固定するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary ERB-IT-003=Direct Boundary: coordinator Test Source→対象契約
 */
test("公開CLIはproduction helperの単一bindingとfinally解除をAST・symbolで固定する", () => {
  const coordinatorRoot = path.resolve(
    import.meta.dirname,
    "..",
    "..",
    "..",
    "coordinator",
  );
  const api = new API({ cwd: coordinatorRoot });
  try {
    const configFile = path.join(coordinatorRoot, "tsconfig.strict.json");
    const snapshot = api.updateSnapshot({ openProjects: [configFile] });
    try {
      const project =
        snapshot.getProject(configFile) ?? snapshot.getProjects()[0];
      assert.ok(project);
      const sourceFile = projectSourceFile(
        project,
        path.join(coordinatorRoot, "src", "cli", "command.ts"),
      );
      assert.deepEqual(
        inspectTaskCliCancellationWiring(project, sourceFile),
        [],
      );
    } finally {
      snapshot.dispose();
    }
  } finally {
    api.close();
  }
});

/**
 * CLI AST契約はshadow・二重binding・直接signal・非await join・finally外終了・signal差替え・解放順序違反を拒否するを検証する。
 *
 * @responsibility CLI AST契約はshadow・二重binding・直接signal・非await join・finally外終了・signal差替え・解放順序違反を拒否するの合否判定を所有する。
 * @trace ERB-IT-003
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus CLI AST契約はshadow・二重binding・直接signal・非await join・finally外終了・signal差替え・解放順序違反を拒否するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary ERB-IT-003=Direct Boundary: coordinator Test Source→対象契約
 */
test("CLI AST契約はshadow・二重binding・直接signal・非await join・finally外終了・signal差替え・解放順序違反を拒否する", () => {
  const coordinatorRoot = path.resolve(
    import.meta.dirname,
    "..",
    "..",
    "..",
    "coordinator",
  );
  const original = fs.readFileSync(
    path.join(coordinatorRoot, "src", "cli", "command.ts"),
    "utf8",
  );
  const taskStart = original.indexOf("export async function runTaskCommand(");
  const taskEnd = original.indexOf("\n}\n", taskStart);
  assert.ok(taskStart >= 0 && taskEnd > taskStart);
  const originalTask = original.slice(taskStart, taskEnd + 2);
  const mutations = [
    originalTask.replace(
      "    if (!released) {",
      "    { const cancellation = null; }\n    if (!released) {",
    ),
    originalTask.replace(
      "    cancellation = bindTaskCliCancellationSignals(async () =>",
      "    bindTaskCliCancellationSignals(async()=>controller.abort());\n    cancellation = bindTaskCliCancellationSignals(async () =>",
    ),
    originalTask.replace(
      "    cancellation = bindTaskCliCancellationSignals(async () =>",
      "    process.on('SIGINT',()=>undefined);\n    cancellation = bindTaskCliCancellationSignals(async () =>",
    ),
    originalTask.replace(
      "...(await executeLocalTask(",
      "...(executeLocalTask(",
    ),
    originalTask.replace(
      "        controller.signal,",
      "        new AbortController().signal,",
    ),
    originalTask.replace("cancellation.unbind()", "cancellation.observe()"),
    originalTask.replace(
      "...(await executeLocalTask(",
      '...(await (async()=>{process.stdout.write("early");return executeLocalTask;})()(',
    ),
    originalTask.replace(
      "    return;\n  }\n  let cancellation:",
      "  }\n  let cancellation:",
    ),
  ].map((mutation) => {
    assert.notEqual(mutation, originalTask);
    return original.replace(originalTask, mutation);
  });
  for (const mutation of mutations) assert.notEqual(mutation, original);
  const virtualFiles: Record<string, string> = {};
  const fileNames = [original, ...mutations].map((source, index) => {
    const fileName = path
      .join(coordinatorRoot, "src/cli", `.crdd-cli-mutation-${index}.ts`)
      .replaceAll("\\", "/");
    virtualFiles[fileName] = source;
    return fileName;
  });
  const configFile = path
    .join(coordinatorRoot, ".crdd-cli-mutation.json")
    .replaceAll("\\", "/");
  virtualFiles[configFile] = JSON.stringify({
    extends: "./tsconfig.strict.json",
    files: fileNames,
    include: [],
  });
  const api = new API({
    cwd: coordinatorRoot,
    fs: {
      readFile: (name) => virtualFiles[name],
      fileExists: (name) => (name in virtualFiles ? true : undefined),
      realpath: (name) => (name in virtualFiles ? name : undefined),
    },
  });
  try {
    const snapshot = api.updateSnapshot({ openProjects: [configFile] });
    try {
      const project =
        snapshot.getProject(configFile) ?? snapshot.getProjects()[0];
      assert.ok(project);
      const expectedFailures = [
        null,
        "binding_shadowed_or_unresolved",
        "helper_call_not_exact",
        "direct_signal_call_present",
        "execution_not_awaited",
        "execution_signal_mismatch",
        "unbind_not_exact",
        "execution_call_not_exact",
        "argument_rejection_not_guarded",
      ];
      for (const [index, fileName] of fileNames.entries()) {
        assert.equal(
          project.program.getSyntacticDiagnostics(fileName).length,
          0,
        );
        const failures = inspectTaskCliCancellationWiring(
          project,
          projectSourceFile(project, fileName),
        );
        const expected = expectedFailures[index];
        if (expected === null) assert.deepEqual(failures, [], "baseline");
        else {
          assert.ok(expected);
          assert.ok(
            failures.includes(expected),
            `${index}: ${failures.join(",")}`,
          );
          assert.equal(
            failures.some(
              (failure) =>
                failure.includes("import_") ||
                failure.endsWith("symbol_missing"),
            ),
            false,
          );
        }
      }
    } finally {
      snapshot.dispose();
    }
  } finally {
    api.close();
  }
});
