/**
 * 合成Workspace検証の起動・取消・終了待ちが同じ試行に限られることを確認する。
 * @responsibility 同じ試行への待機・取消の伝播と、結果不明の試行を再発行しないことを確認する。
 * @trace ERB-IT-021
 * @level IT
 * @boundary 実Provider、Docker、外部通信を起動しない代役で接続順を確認する。
 */

import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import test from "node:test";
import type { ResolvedWorkAccess } from "../../src/session/access.ts";

test("手動検証の分割試行は同じ完了を待ち、不明を再起動しない", async (t) => {
  const target = {
    taskId: "trial-task",
    attemptId: "trial-attempt",
    workspaceId: "direct",
  };
  const access = {
    root: { directory: "fixture-root" },
    principalId: "local.email.test@example.invalid",
    authorizeWorkWrite: () => true,
    authorizeWorkRead: () => true,
  } as ResolvedWorkAccess;
  let principalCurrent = true;
  const confirmPrincipal = () => principalCurrent;
  let scenario:
    | "complete"
    | "launch-unknown"
    | "completion-unknown"
    | "cancel"
    | "cancel-unknown"
    | "already-cancelled"
    | "start-throws"
    | "completion-rejected"
    | "read-unknown"
    | "read-missing"
    | "other-task"
    | "other-attempt"
    | "other-workspace"
    | "cancel-throws"
    | "cancel-not-settled"
    | "cancel-other-attempt"
    | "cancel-after-blocked-start"
    | "cancel-after-dispatch"
    | "principal-changed-during-wait"
    | "paused" = "complete";
  let abortDuringStart = () => {};
  let terminalCancellationCount = 0;
  const calls: string[] = [];
  let finish: () => void = () => assert.fail("completion not available");
  const completion = new Promise<{ status: "settled" }>((resolve) => {
    finish = () => resolve({ status: "settled" });
  });
  // 環境は代役の照会へ渡すだけで、この試験では使わない。
  const environment = Object.freeze({});
  t.mock.module("../support/repository-environment.ts", {
    namedExports: {
      createObservedTestRepositoryEnvironment: () => environment,
    },
  });
  t.mock.module("@qual-lab/crdd-coordinator", {
    namedExports: {
      evaluateWorkspaceHead(
        reader: { root: unknown; principalId: string },
        repositoryEnvironment: unknown,
        workspaceId: string,
        signal: AbortSignal,
        authorize: (
          requester: undefined,
          signal: AbortSignal,
        ) => {
          status: string;
          access: { root: unknown; principalId: string };
          confirmPrincipal: () => boolean;
        },
      ) {
        calls.push("start");
        assert.equal(reader.root, access.root);
        assert.equal(reader.principalId, access.principalId);
        assert.equal(repositoryEnvironment, environment);
        assert.equal(workspaceId, target.workspaceId);
        assert.equal(signal.aborted, false);
        const judged = authorize(undefined, signal);
        assert.equal(judged.status, "allowed");
        assert.equal(judged.access.root, access.root);
        assert.equal(judged.access.principalId, access.principalId);
        assert.equal(judged.confirmPrincipal, confirmPrincipal);
        if (scenario === "start-throws") throw Error("synthetic_start_failure");
        if (scenario === "launch-unknown")
          return { status: "unconfirmed", recoveryId: "launch-recovery" };
        if (
          scenario === "completion-unknown" ||
          scenario === "already-cancelled" ||
          scenario === "cancel-after-blocked-start" ||
          scenario === "cancel-after-dispatch"
        )
          abortDuringStart();
        if (
          scenario === "already-cancelled" ||
          scenario === "cancel-after-blocked-start" ||
          scenario === "cancel-after-dispatch"
        )
          return { status: "blocked", reason: "execution_unavailable" };
        if (scenario === "principal-changed-during-wait")
          principalCurrent = false;
        if (scenario === "complete")
          signal.addEventListener("abort", () => terminalCancellationCount++);
        return {
          status: "started",
          target: {
            taskId: target.taskId,
            attemptId: target.attemptId,
            workspaceId,
          },
          completion:
            scenario === "completion-unknown"
              ? Promise.resolve({
                  status: "unconfirmed",
                  recoveryId: "completion-recovery",
                })
              : scenario === "completion-rejected"
                ? Promise.reject(Error("synthetic_completion_failure"))
                : completion,
        };
      },
    },
  });
  t.mock.module("@qual-lab/crdd-execution-model", {
    namedExports: {
      cancelAuthorizedWorkAttempt(
        authority: {
          root: unknown;
          principalId: string;
          revalidate: () => boolean;
        },
        request: unknown,
      ) {
        calls.push("cancel");
        assert.equal(authority.root, access.root);
        assert.equal(authority.principalId, access.principalId);
        assert.equal(authority.revalidate, access.authorizeWorkWrite);
        assert.deepEqual(request, target);
        if (scenario === "cancel-throws")
          throw Error("synthetic_cancel_failure");
        return scenario === "cancel-unknown"
          ? { status: "unconfirmed", recoveryId: "cancel-recovery" }
          : { status: "cancelled" };
      },
      readWorkAttemptState(
        authority: { revalidate: () => boolean },
        taskId: string,
        attemptId: string,
      ) {
        calls.push("read");
        assert.equal(taskId, target.taskId);
        assert.equal(attemptId, target.attemptId);
        assert.equal(authority.revalidate, access.authorizeWorkRead);
        if (scenario === "read-unknown")
          return { status: "blocked", reason: "storage_unavailable" };
        if (scenario === "read-missing") return { status: "missing" };
        if (
          (scenario === "cancel-after-blocked-start" ||
            scenario === "cancel" ||
            scenario === "cancel-unknown" ||
            scenario === "cancel-throws" ||
            scenario === "cancel-other-attempt" ||
            scenario === "cancel-not-settled") &&
          !calls.includes("cancel")
        )
          return {
            status: "available",
            value: { ...target, state: "accepted" },
          };
        if (scenario === "cancel-after-dispatch")
          return {
            status: "available",
            value: { ...target, state: "dispatching" },
          };
        const cancelled =
          scenario === "cancel" ||
          scenario === "already-cancelled" ||
          scenario === "cancel-after-blocked-start" ||
          scenario === "cancel-other-attempt";
        return {
          status: "available",
          value:
            scenario === "paused" || scenario === "cancel-not-settled"
              ? { ...target, state: "paused" }
              : {
                  ...target,
                  ...(scenario === "other-task" && {
                    taskId: "different-task",
                  }),
                  ...((scenario === "other-attempt" ||
                    scenario === "cancel-other-attempt") && {
                    attemptId: "different-attempt",
                  }),
                  ...(scenario === "other-workspace" && {
                    workspaceId: "different-workspace",
                  }),
                  state: "terminal",
                  outcome: cancelled ? "cancelled" : "completed",
                },
        };
      },
    },
  });
  const { bindWorkspaceVerificationCancellation, runWorkspaceTrialAttempt } =
    await import("../support/workspace-attempt-run.ts");
  const terminal = new EventEmitter();
  const starting = bindWorkspaceVerificationCancellation(terminal);
  const complete = runWorkspaceTrialAttempt(
    access,
    target,
    starting.signal,
    confirmPrincipal,
  );
  await Promise.resolve();
  assert.deepEqual(calls, ["start"]);
  terminal.emit("SIGINT");
  terminal.emit("SIGTERM");
  assert.equal(terminalCancellationCount, 1);
  assert.deepEqual(
    await Promise.race([complete, Promise.resolve("waiting-for-original")]),
    "waiting-for-original",
  );
  finish();
  assert.deepEqual(await complete, {
    status: "terminal",
    attempt: { ...target, state: "terminal", outcome: "completed" },
  });
  assert.deepEqual(calls.splice(0), ["start", "read"]);
  assert.equal(starting.release(), true);
  assert.deepEqual(terminal.eventNames(), []);
  terminal.emit("SIGINT");
  assert.equal(terminalCancellationCount, 1);

  const signal = new AbortController().signal;
  scenario = "launch-unknown";
  assert.deepEqual(
    await runWorkspaceTrialAttempt(access, target, signal, confirmPrincipal),
    {
      status: "unconfirmed",
      recoveryId: "launch-recovery",
    },
  );
  assert.deepEqual(calls.splice(0), ["start"]);

  scenario = "cancel";
  assert.deepEqual(
    await runWorkspaceTrialAttempt(
      access,
      target,
      AbortSignal.abort(),
      confirmPrincipal,
    ),
    {
      status: "terminal",
      attempt: { ...target, state: "terminal", outcome: "cancelled" },
    },
  );
  assert.deepEqual(calls.splice(0), ["read", "cancel", "read"]);

  scenario = "already-cancelled";
  const interruptedStart = new AbortController();
  abortDuringStart = () => interruptedStart.abort();
  assert.deepEqual(
    await runWorkspaceTrialAttempt(
      access,
      target,
      interruptedStart.signal,
      confirmPrincipal,
    ),
    {
      status: "terminal",
      attempt: { ...target, state: "terminal", outcome: "cancelled" },
    },
  );
  assert.deepEqual(calls.splice(0), ["start", "read"]);

  scenario = "paused";
  assert.deepEqual(
    await runWorkspaceTrialAttempt(access, target, signal, confirmPrincipal),
    { status: "paused", attempt: { ...target, state: "paused" } },
  );
  assert.deepEqual(calls.splice(0), ["start", "read"]);

  scenario = "completion-unknown";
  const interruptedCompletion = new AbortController();
  abortDuringStart = () => interruptedCompletion.abort();
  assert.deepEqual(
    await runWorkspaceTrialAttempt(
      access,
      target,
      interruptedCompletion.signal,
      confirmPrincipal,
    ),
    { status: "unconfirmed", recoveryId: "completion-recovery" },
  );
  assert.deepEqual(calls.splice(0), ["start"]);

  scenario = "cancel-unknown";
  assert.deepEqual(
    await runWorkspaceTrialAttempt(
      access,
      target,
      AbortSignal.abort(),
      confirmPrincipal,
    ),
    { status: "unconfirmed", recoveryId: "cancel-recovery" },
  );
  assert.deepEqual(calls.splice(0), ["read", "cancel"]);

  for (const variant of [
    { scenario: "start-throws", calls: ["start"] },
    { scenario: "completion-rejected", calls: ["start"] },
    { scenario: "read-unknown", calls: ["start", "read"] },
    { scenario: "read-missing", calls: ["start", "read"] },
    { scenario: "other-task", calls: ["start", "read"] },
    { scenario: "other-attempt", calls: ["start", "read"] },
    { scenario: "other-workspace", calls: ["start", "read"] },
    { scenario: "cancel-throws", calls: ["read", "cancel"], aborted: true },
    {
      scenario: "cancel-other-attempt",
      calls: ["read", "cancel", "read"],
      aborted: true,
    },
    {
      scenario: "cancel-not-settled",
      calls: ["read", "cancel", "read"],
      aborted: true,
    },
  ] as const) {
    scenario = variant.scenario;
    assert.deepEqual(
      await runWorkspaceTrialAttempt(
        access,
        target,
        "aborted" in variant ? AbortSignal.abort() : signal,
        confirmPrincipal,
      ),
      { status: "unconfirmed" },
      variant.scenario,
    );
    assert.deepEqual(calls.splice(0), variant.calls, variant.scenario);
  }

  for (const variant of [
    "cancel-after-blocked-start",
    "cancel-after-dispatch",
  ] as const) {
    scenario = variant;
    const controller = new AbortController();
    abortDuringStart = () => controller.abort();
    assert.deepEqual(
      await runWorkspaceTrialAttempt(
        access,
        target,
        controller.signal,
        confirmPrincipal,
      ),
      variant === "cancel-after-blocked-start"
        ? {
            status: "terminal",
            attempt: { ...target, state: "terminal", outcome: "cancelled" },
          }
        : { status: "blocked", reason: "execution_unavailable" },
    );
    assert.deepEqual(
      calls.splice(0),
      variant === "cancel-after-blocked-start"
        ? ["start", "read", "read", "cancel", "read"]
        : ["start", "read"],
    );
  }

  scenario = "principal-changed-during-wait";
  assert.deepEqual(
    await runWorkspaceTrialAttempt(access, target, signal, confirmPrincipal),
    { status: "unconfirmed" },
  );
  assert.deepEqual(calls.splice(0), ["start"]);
  assert.equal(principalCurrent, false);
  assert.deepEqual(
    await runWorkspaceTrialAttempt(access, target, signal, confirmPrincipal),
    { status: "unconfirmed" },
  );
  assert.deepEqual(
    await runWorkspaceTrialAttempt(
      access,
      target,
      AbortSignal.abort(),
      confirmPrincipal,
    ),
    { status: "unconfirmed" },
  );
  assert.deepEqual(calls, []);
});
