/**
 * 共有実行の受付切断と実行中の失効を分離する。
 * @responsibility 監視が元の要求・実行・外部観測を終了まで結び付けることを確認する。
 * @trace RFD-UT-032
 * @level UT
 * @boundary 同一ProcessのSignalと有限な外部照会。実Gitホスト・Providerは使わない。
 */
import assert from "node:assert/strict";
import { getEventListeners } from "node:events";
import test from "node:test";
import { fileURLToPath } from "node:url";
import type { FilesystemStoreRoot } from "@qual-lab/crdd-access-management";
import type { Repository } from "@qual-lab/crdd-version-control";
import {
  createSharedExecutionScope,
  runAuthorizedSharedWorkAttempt,
  type SharedExecutionWatch,
  takeWaitingWorkAttempt,
  waitForObjectiveStart,
} from "../../src/service/attempt.ts";
import type {
  SharedAccessSession,
  SharedExecutionAccess,
} from "../../src/session/access.ts";

test("待機競合だけを再確認し、元の停止・取消と起動未確定を再実行に変えない", async () => {
  let probes = 0;
  let handlers = 0;
  const signal = new AbortController().signal;
  const ready = await takeWaitingWorkAttempt(
    () => {
      probes++;
      return probes === 1
        ? { status: "blocked", reason: "objective_paused" }
        : {
            status: "started",
            isCancellable: () => true,
            completion: Promise.resolve({ status: "settled" }),
          };
    },
    signal,
    () => true,
    () => {
      handlers++;
    },
  );
  assert.equal(ready.status, "started");
  assert.equal(probes, 2);
  assert.equal(handlers, 1);
  const stopped = new AbortController();
  const checking = takeWaitingWorkAttempt(
    () => {
      probes++;
      return { status: "blocked", reason: "workspace_busy" };
    },
    stopped.signal,
    () => true,
    () => assert.fail("stopped work started"),
  );
  stopped.abort();
  assert.deepEqual(await checking, {
    status: "blocked",
    reason: "not_authorized",
  });
  assert.equal(probes, 3);
  const unknown = await takeWaitingWorkAttempt(
    () => {
      probes++;
      return { status: "unconfirmed" };
    },
    signal,
    () => true,
    () => assert.fail("unknown work started"),
  );
  assert.deepEqual(unknown, { status: "unconfirmed" });
  assert.equal(probes, 4);
});

test("先行するObjectiveが一時停止中でも、先頭が受付済みの同じ調停だけを待つ", async () => {
  const signal = new AbortController().signal;
  let calls = 0;
  assert.deepEqual(
    await waitForObjectiveStart(
      async () => {
        calls++;
        return calls === 1
          ? { status: "blocked", reason: "objective_paused" }
          : { status: "ended" };
      },
      () => true,
      signal,
    ),
    { status: "ended" },
  );
  assert.equal(calls, 2);
  assert.deepEqual(
    await waitForObjectiveStart(
      async () => {
        calls++;
        return { status: "blocked", reason: "workspace_busy" };
      },
      () => calls === 2,
      signal,
    ),
    { status: "blocked", reason: "workspace_busy" },
  );
  assert.equal(calls, 3);
});

test("調停の未確定結果は再実行せず、待機中の取消では起動を繰り返さない", async () => {
  let calls = 0;
  const cancel = new AbortController();
  const unresolved = {
    status: "unconfirmed",
    recoveryId: "fixture-recovery",
  } as const;
  assert.equal(
    await waitForObjectiveStart(
      async () => {
        calls++;
        return unresolved;
      },
      () => true,
      cancel.signal,
    ),
    unresolved,
  );
  const entered = deferred<void>();
  const result = waitForObjectiveStart(
    async () => {
      calls++;
      entered.resolve();
      return { status: "blocked", reason: "workspace_busy" };
    },
    () => true,
    cancel.signal,
  );
  await entered.promise;
  cancel.abort();
  assert.deepEqual(await result, {
    status: "blocked",
    reason: "not_authorized",
  });
  assert.equal(calls, 2);
});

const workTarget = {
  taskId: "task-a",
  attemptId: "attempt-a",
  workspaceId: "direct",
};

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((finish) => {
    resolve = finish;
  });
  return { promise, resolve };
}

function workAccess(
  request: AbortSignal,
  host: AbortSignal,
  refresh: SharedExecutionAccess["refresh"],
): SharedExecutionAccess {
  const observe = () =>
    host.aborted ? ("revoked" as const) : ("current" as const);
  return {
    ownerRoot: "repo-a",
    projectId: "project-a",
    repositoryBindingId: "binding-a",
    gitHostRepositoryIdentity: "github-a",
    principalId: "user-a",
    host: "github.test",
    observeBinding: observe,
    authorizedAtAdmission: () => !request.aborted,
    authorizeRequest: () => !request.aborted && !host.aborted,
    requestObservationIsCurrent: () => true,
    observe,
    observeTarget: () => !host.aborted,
    refresh,
    close: undefined,
    revocationSignal: host,
  };
}

test("共有の分割試行は最初の権限照会中の取消で起動しない", async () => {
  const cancellation = new AbortController();
  const host = new AbortController();
  const checking = deferred<AbortSignal>();
  const observed = deferred<"current">();
  const access = workAccess(cancellation.signal, host.signal, (signal) => {
    checking.resolve(signal);
    return observed.promise;
  });
  const result = runAuthorizedSharedWorkAttempt(
    {} as FilesystemStoreRoot,
    access,
    workTarget,
    cancellation.signal,
    () => assert.fail("interrupted admission cannot launch"),
  );
  const signal = await checking.promise;
  cancellation.abort();
  assert.equal(signal.aborted, true);
  observed.resolve("current");
  await result;
  assert.deepEqual(getEventListeners(host.signal, "abort"), []);
});

/** 起動通知前の引渡しも、受付取消と現在認可を分けて確認する。 @trace RFD-UT-032 */
test("共有の分割試行は引渡し中の取消で認可を失効させない", async () => {
  for (const mayWait of [false, true]) {
    for (const stop of [
      "cancel",
      "revoked",
      "replaced",
      "session-ended",
      "deadline",
      "deadline-during-target-observation",
    ] as const) {
      const cancellation = new AbortController();
      const host = new AbortController();
      let targetCurrent = true;
      let sessionCurrent = true;
      let observationCurrent = true;
      let expireDuringTargetObservation = false;
      let submissions = 0;
      const access = {
        ...workAccess(cancellation.signal, host.signal, async () => "current"),
        authorizedAtAdmission: () => sessionCurrent && !host.signal.aborted,
        observeTarget: () => {
          if (expireDuringTargetObservation) observationCurrent = false;
          return targetCurrent && !host.signal.aborted;
        },
        requestObservationIsCurrent: () => observationCurrent,
      };
      await runAuthorizedSharedWorkAttempt(
        {} as FilesystemStoreRoot,
        access,
        workTarget,
        cancellation.signal,
        ({ revalidate }, target, signal) => {
          submissions++;
          assert.deepEqual(target, workTarget);
          assert.equal(revalidate(), true);
          if (stop === "cancel") cancellation.abort();
          else if (stop === "revoked") host.abort();
          else if (stop === "replaced") targetCurrent = false;
          else if (stop === "session-ended") sessionCurrent = false;
          else if (stop === "deadline") observationCurrent = false;
          else expireDuringTargetObservation = true;
          assert.equal(signal.aborted, stop === "cancel" || stop === "revoked");
          assert.equal(
            revalidate(),
            stop === "cancel" ||
              (mayWait &&
                (stop === "deadline" ||
                  stop === "deadline-during-target-observation")),
            `${stop}: ${mayWait}`,
          );
          return { status: "blocked", reason: "execution_unavailable" };
        },
        () =>
          assert.fail(
            "an unstarted handoff did not issue a cancellation target",
          ),
        mayWait ? () => true : undefined,
      );
      assert.equal(submissions, 1);
      assert.deepEqual(getEventListeners(host.signal, "abort"), []);
    }
  }
});

test("共有の分割試行は認可失効と明示取消を区別し、同じ終端処置を待つ", async () => {
  for (const stop of ["cancel", "revoked"] as const) {
    const cancellation = new AbortController();
    const host = new AbortController();
    const entered = deferred<AbortSignal>();
    const completion = deferred<{ status: "settled" }>();
    const access = workAccess(
      cancellation.signal,
      host.signal,
      async () => "current",
    );
    let isCurrent: (() => boolean) | undefined;
    const result = runAuthorizedSharedWorkAttempt(
      {} as FilesystemStoreRoot,
      access,
      workTarget,
      cancellation.signal,
      ({ root, principalId, revalidate }, target, signal, checks) => {
        assert.deepEqual(root, { directory: "repo-a" });
        assert.equal(principalId, "user-a");
        assert.deepEqual(target, workTarget);
        isCurrent = revalidate;
        const running = {
          status: "started" as const,
          isCancellable: () => true,
          completion: completion.promise,
        };
        checks?.onStarted?.(running);
        entered.resolve(signal);
        return running;
      },
    );
    const signal = await entered.promise;
    assert.equal(isCurrent?.(), true);
    if (stop === "cancel") cancellation.abort();
    else host.abort();
    assert.equal(signal.aborted, true);
    assert.equal(isCurrent?.(), stop === "cancel");
    assert.equal(
      await Promise.race([
        result.then(() => "finished"),
        Promise.resolve("pending"),
      ]),
      "pending",
    );
    completion.resolve({ status: "settled" });
    await result;
    assert.deepEqual(getEventListeners(host.signal, "abort"), []);
  }
});

test("非同期の起動通知で回収認可を先に切り替え、終了後は公開用の権限照会をしない", async () => {
  const cancellation = new AbortController();
  const host = new AbortController();
  const releaseHandoff = deferred<void>();
  const started = deferred<void>();
  let admissionExpired = false;
  let observations = 0;
  let cancellationBindings = 0;
  const access = {
    ...workAccess(cancellation.signal, host.signal, async () => {
      observations++;
      return "current";
    }),
    authorizeRequest: () => !admissionExpired,
  };
  const result = runAuthorizedSharedWorkAttempt(
    {} as FilesystemStoreRoot,
    access,
    workTarget,
    cancellation.signal,
    async (authority, _target, _signal, checks) => {
      const running = {
        status: "started" as const,
        isCancellable: () => true,
        completion: Promise.resolve({ status: "settled" as const }),
      };
      assert.ok(checks?.onStarted);
      checks.onStarted(running);
      admissionExpired = true;
      assert.equal(authority.revalidate(), true);
      started.resolve();
      await releaseHandoff.promise;
      return running;
    },
    () => {
      cancellationBindings++;
    },
  );
  await started.promise;
  releaseHandoff.resolve();
  assert.equal(await result, undefined);
  assert.equal(observations, 1);
  assert.equal(cancellationBindings, 1);
  assert.deepEqual(getEventListeners(host.signal, "abort"), []);
});

test("共有Serverの照会入口は受付中の取消を外部照会へ届け、起動後の取消は公開認可と分ける", async (t) => {
  const model = await import("@qual-lab/crdd-execution-model");
  const coordinator = await import("@qual-lab/crdd-coordinator");
  const accessModule = await import("../../src/session/access.ts");
  const localDefinition = await import(
    "../../src/service/attempt-operation.ts"
  );
  const workAccessModule = await import("../../src/service/work-access.ts");
  const localRepository = await import("../../src/service/scope.ts");
  let early = true;
  const opening = deferred<AbortSignal>();
  const reopening = deferred<void>();
  let holdOpening: Promise<void> | undefined;
  let waitLocally: (() => void) | undefined;
  let running = deferred<AbortSignal>();
  let completed = deferred<{ status: "settled" }>();
  let reads = 0;
  let unconfirmedAdmission = false;
  let handledAdmissions = 0;
  let savedContinuations = 0;
  let savedPlacementCurrent = false;
  let simulateSavedAttempt = false;
  let launches = 0;
  let closes = 0;
  let localPrincipal = "user-a";
  let localPrincipalReads = 0;
  let localDirectory = "repo-a";
  let afterQueue: (() => void) | undefined;
  let observeResumedAccess: (() => void) | undefined;
  let readState = "accepted";
  const coordination = {
    objectiveId: "objective-one",
    workspaceId: workTarget.workspaceId,
    first: { taskId: workTarget.taskId, attemptId: workTarget.attemptId },
  };
  const continued = deferred<AbortSignal>();
  let continuations = 0;
  const objectiveEntered =
    deferred<Readonly<{ signal: AbortSignal; confirm: () => boolean }>>();
  const objectiveDone = deferred<{ status: "ended" }>();
  const sharedObjectiveWorker = () => ({
    entered:
      deferred<Readonly<{ signal: AbortSignal; current: () => boolean }>>(),
    done: deferred<{ status: "unconfirmed"; recoveryId: string }>(),
  });
  let sharedObjective = sharedObjectiveWorker();
  let sharedHost = new AbortController();
  let sharedTargetCurrent = true;
  t.mock.module("../../src/service/attempt-operation.ts", {
    namedExports: {
      ...localDefinition,
      async executeWorkAttemptOperation(
        _access: unknown,
        operation: { kind: string },
        _readOnly: boolean,
        _hasRuns: boolean,
        _active: unknown,
        _current: () => boolean,
        _interrupted: unknown,
        captureStorage?: (check: () => boolean) => void,
      ) {
        if (operation.kind === "admit" && unconfirmedAdmission) {
          handledAdmissions++;
          return {
            status: "unconfirmed",
            recoveryId: "work-write.exact-recovery-reference",
          };
        }
        if (operation.kind === "resumeObjective") {
          captureStorage?.(() => true);
          if (simulateSavedAttempt) {
            savedContinuations++;
            return {
              status: "objective_continuation_saved",
              coordination,
              requestedAttempt: {
                taskId: workTarget.taskId,
                attemptId: "saved-attempt",
              },
              workspaceIsCurrent: () => savedPlacementCurrent,
            };
          }
          return {
            status: "objective_continuation_saved",
            coordination,
            workspaceIsCurrent: () => true,
          };
        }
        assert.ok(afterQueue);
        afterQueue();
        return {
          status: "queued",
          taskId: workTarget.taskId,
          attemptId: workTarget.attemptId,
        };
      },
    },
  });
  t.mock.module("../../src/service/work-access.ts", {
    namedExports: {
      ...workAccessModule,
      resolveLocalWorkAccess(
        _repository: Repository,
        repositoryId: string,
        signal?: AbortSignal,
      ) {
        assert.equal(repositoryId, "repository-a");
        observeResumedAccess?.();
        return {
          root: { directory: localDirectory },
          principalId: localPrincipal,
          projectId: "project-a",
          authorizeWorkWrite: () => !signal?.aborted,
        };
      },
    },
  });
  t.mock.module("../../src/service/scope.ts", {
    namedExports: {
      ...localRepository,
      readLocalGitPrincipal: () => {
        localPrincipalReads++;
        return localPrincipal;
      },
    },
  });
  t.mock.module("../../src/session/access.ts", {
    namedExports: {
      ...accessModule,
      async openSharedExecutionAccess(
        _root: unknown,
        _session: unknown,
        repositoryId: string,
        scope: { permission: string },
        signal: AbortSignal,
        _admitted: unknown,
        options: unknown,
      ) {
        assert.equal(repositoryId, "repository-a");
        assert.equal(scope.permission, "write");
        assert.deepEqual(options, { captureOriginConfiguration: true });
        if (early) {
          opening.resolve(signal);
          await new Promise<void>((resolve) =>
            signal.addEventListener("abort", () => resolve(), { once: true }),
          );
          return null;
        }
        if (holdOpening) {
          reopening.resolve();
          await holdOpening;
        }
        return {
          ...workAccess(signal, sharedHost.signal, async () => "current"),
          // 本番では停止信号を受付だけで使い、対話資格自体の現在性には含めない。
          authorizedAtAdmission: () => true,
          observeCapturedTarget: () =>
            sharedTargetCurrent && !sharedHost.signal.aborted,
          close: () => {
            closes++;
          },
        };
      },
    },
  });
  t.mock.module("@qual-lab/crdd-execution-model", {
    namedExports: {
      ...model,
      readWorkAttemptState(
        _authority: unknown,
        taskId: string,
        attemptId: string,
      ) {
        reads++;
        assert.equal(taskId, workTarget.taskId);
        assert.equal(attemptId, workTarget.attemptId);
        return {
          status: "available",
          value: { workspaceId: workTarget.workspaceId, state: readState },
        };
      },
    },
  });
  t.mock.module("@qual-lab/crdd-coordinator", {
    namedExports: {
      ...coordinator,
      continueWorkspaceObjective(
        _authority: unknown,
        target: unknown,
        signal: AbortSignal,
      ) {
        assert.deepEqual(target, coordination);
        continuations++;
        continued.resolve(signal);
        return Promise.resolve({ status: "ended" });
      },
      coordinateWorkspaceObjective(
        authority: { revalidate: () => boolean },
        target: unknown,
        signal: AbortSignal,
        confirm?: () => boolean,
      ) {
        assert.deepEqual(target, {
          objectiveId: "objective-one",
          workspaceId: workTarget.workspaceId,
          first: { taskId: workTarget.taskId, attemptId: workTarget.attemptId },
        });
        if (!confirm) {
          sharedObjective.entered.resolve({
            signal,
            current: authority.revalidate,
          });
          return sharedObjective.done.promise;
        }
        objectiveEntered.resolve({ signal, confirm });
        return objectiveDone.promise;
      },
      startWorkspaceWorkAttempt(
        _authority: unknown,
        target: unknown,
        signal: AbortSignal,
      ) {
        launches++;
        assert.deepEqual(target, workTarget);
        if (waitLocally) {
          waitLocally();
          waitLocally = undefined;
          return { status: "blocked", reason: "workspace_busy" };
        }
        running.resolve(signal);
        return {
          status: "started",
          isCancellable: () => true,
          completion: completed.promise,
        };
      },
    },
  });
  const {
    runSharedWorkAttempt,
    runLocalWorkAttempt,
    createWorkAttemptRuns,
    prepareWorkAttemptReply,
  } = (await import(
    // 既に静的に読んだ試行サービスとは別に、代役を登録した後の入口を評価する。
    new URL(
      "../../src/service/attempt.ts?shared-entry-fixture",
      import.meta.url,
    ).href
  )) as typeof import("../../src/service/attempt.ts");
  const root = {} as FilesystemStoreRoot;
  const session = {} as SharedAccessSession;
  const request = new AbortController();
  const earlyCancel = new AbortController();
  const refused = runSharedWorkAttempt(
    root,
    session,
    "repository-a",
    workTarget,
    earlyCancel.signal,
  );
  const initialSignal = await Promise.race([
    opening.promise,
    refused.then(() => assert.fail("initial authorization was not opened")),
  ]);
  earlyCancel.abort();
  assert.equal(initialSignal.aborted, true);
  await refused;
  assert.equal(reads, 0);
  assert.equal(launches, 0);
  early = false;
  const releaseOpening = deferred<void>();
  holdOpening = releaseOpening.promise;
  let ownerCurrent = true;
  const swapped = runSharedWorkAttempt(
    root,
    session,
    "repository-a",
    workTarget,
    request.signal,
    undefined,
    undefined,
    () => ownerCurrent,
  );
  await reopening.promise;
  ownerCurrent = false;
  releaseOpening.resolve();
  await swapped;
  assert.equal(reads, 0);
  assert.equal(launches, 0);
  holdOpening = undefined;
  const lateCancel = new AbortController();
  const result = runSharedWorkAttempt(
    root,
    session,
    "repository-a",
    workTarget,
    lateCancel.signal,
  );
  const runningSignal = await Promise.race([
    running.promise,
    result.then(() =>
      assert.fail("admitted attempt did not reach Coordinator"),
    ),
  ]);
  lateCancel.abort();
  assert.equal(runningSignal.aborted, true);
  completed.resolve({ status: "settled" });
  await result;
  assert.equal(reads, 1);
  assert.equal(launches, 1);
  assert.equal(closes, 2);
  assert.deepEqual(getEventListeners(request.signal, "abort"), []);

  for (const stop of ["cancel", "revoked", "replaced"] as const) {
    sharedObjective = sharedObjectiveWorker();
    sharedHost = new AbortController();
    sharedTargetCurrent = true;
    const cancellation = new AbortController();
    const result = runSharedWorkAttempt(
      root,
      session,
      "repository-a",
      workTarget,
      cancellation.signal,
      undefined,
      undefined,
      () => true,
      { ...coordination, mode: "start" },
    );
    const worker = await Promise.race([
      sharedObjective.entered.promise,
      result.then(() => assert.fail("admitted shared Objective did not start")),
    ]);
    assert.equal(worker.current(), true);
    if (stop === "cancel") cancellation.abort();
    else if (stop === "revoked") sharedHost.abort();
    else sharedTargetCurrent = false;
    assert.equal(worker.signal.aborted, stop !== "replaced");
    assert.equal(worker.current(), stop === "cancel");
    const recovery = {
      status: "unconfirmed",
      recoveryId: "exact-recovery-ref",
    } as const;
    sharedObjective.done.resolve(recovery);
    assert.equal(await result, undefined);
    assert.deepEqual(getEventListeners(sharedHost.signal, "abort"), []);
    assert.deepEqual(getEventListeners(request.signal, "abort"), []);
  }

  for (const end of ["principal_change", "cancel"] as const) {
    running = deferred<AbortSignal>();
    completed = deferred<{ status: "settled" }>();
    localPrincipal = "user-a";
    const localCancel = new AbortController();
    const local = runLocalWorkAttempt(
      {} as Repository,
      "repository-a",
      workTarget,
      localCancel.signal,
    );
    const localSignal = await Promise.race([
      running.promise,
      local.then(() => assert.fail("local attempt did not start")),
    ]);
    if (end === "principal_change") localPrincipal = "user-b";
    if (end === "cancel") localCancel.abort();
    assert.equal(localSignal.aborted, end === "cancel");
    const readsAtCompletion = localPrincipalReads;
    completed.resolve({ status: "settled" });
    await local;
    assert.equal(localPrincipalReads, readsAtCompletion);
  }
  const busy = deferred<void>();
  waitLocally = busy.resolve;
  localPrincipal = "user-a";
  const switchesWhileWaiting = runLocalWorkAttempt(
    {} as Repository,
    "repository-a",
    workTarget,
    request.signal,
    undefined,
    {
      root: { directory: "repo-a" },
      principalId: "user-a",
      projectId: "project-a",
      authorizeWorkWrite: () => true,
      localTargetIsCurrent: () => true,
      authorizeWorkRead: () => true,
      canOfferWorkActions: () => true,
      prepareDirectory: () => true,
    },
  );
  await busy.promise;
  const tried = launches;
  localPrincipal = "user-b";
  await switchesWhileWaiting;
  assert.equal(launches, tried);

  // 保存結果が得られていても、公開時に失効していれば元の回復参照を返さない。
  localDirectory = fileURLToPath(new URL("../../..", import.meta.url));
  unconfirmedAdmission = true;
  const pendingAdmission = new AbortController();
  const publicationRuns = createWorkAttemptRuns();
  let publicationAuthorized = true;
  let publicationChecks = 0;
  const prepareAdmission = (signal: AbortSignal) =>
    prepareWorkAttemptReply(
      { kind: "local", repository: {} as Repository },
      publicationRuns,
      "repository-a",
      {
        root: { directory: localDirectory },
        principalId: "user-a",
        projectId: "project-a",
        authorizeWorkWrite: () => {
          publicationChecks++;
          return publicationAuthorized;
        },
        authorizeWorkRead: () =>
          assert.fail("an admission must use write access"),
        canOfferWorkActions: () =>
          assert.fail("an admission must not read presentation capability"),
        prepareDirectory: () => true,
      },
      {
        kind: "admit",
        input: {
          kind: "task",
          taskId: workTarget.taskId,
          workspaceId: workTarget.workspaceId,
        },
      },
      signal,
    );
  const authorizedAdmission = await prepareAdmission(
    new AbortController().signal,
  );
  assert.deepEqual(authorizedAdmission(), {
    kind: "result",
    value: {
      status: "unconfirmed",
      recoveryId: "work-write.exact-recovery-reference",
    },
  });
  const publishAdmission = await prepareAdmission(pendingAdmission.signal);
  assert.equal(handledAdmissions, 2);
  assert.equal(publicationChecks, 3);
  publicationAuthorized = false;
  assert.deepEqual(publishAdmission(), { kind: "withheld" });
  assert.equal(publicationChecks, 4);
  pendingAdmission.abort();
  assert.deepEqual(publishAdmission(), { kind: "cancelled" });
  assert.equal(publicationChecks, 4);
  const expiredBeforeAdmission = await prepareAdmission(
    new AbortController().signal,
  );
  assert.deepEqual(expiredBeforeAdmission(), { kind: "withheld" });
  assert.equal(handledAdmissions, 2);
  await publicationRuns.close();
  unconfirmedAdmission = false;

  // E-5: 個別試行のresumeとは別の、Objective全体の継続で保存済み受付を確認する。
  simulateSavedAttempt = true;
  const continuationRuns = createWorkAttemptRuns();
  const continuationScope = {
    kind: "local",
    repository: {} as Repository,
  } as const;
  const continuationAccess = {
    root: { directory: localDirectory },
    principalId: "user-a",
    projectId: "project-a",
    authorizeWorkWrite: () => true,
    authorizeWorkRead: () =>
      assert.fail("a continuation requires write access"),
    canOfferWorkActions: () =>
      assert.fail("a continuation is not a presentation read"),
    revalidate: () => true,
    prepareDirectory: () => true,
  };
  const continuation = {
    kind: "resumeObjective",
    objectiveId: coordination.objectiveId,
  } as const;
  const rejectedContinuation = await prepareWorkAttemptReply(
    continuationScope,
    undefined,
    "repository-a",
    continuationAccess,
    continuation,
    request.signal,
  );
  assert.deepEqual(rejectedContinuation(), {
    kind: "result",
    value: { status: "blocked", reason: "attempt_dispatch_unavailable" },
  });
  assert.equal(savedContinuations, 0);
  const launchesBeforeContinuation = launches;
  const acceptedContinuation = await prepareWorkAttemptReply(
    continuationScope,
    continuationRuns,
    "repository-a",
    continuationAccess,
    continuation,
    request.signal,
  );
  assert.deepEqual(acceptedContinuation(), {
    kind: "result",
    value: { status: "continuation_accepted" },
  });
  await continuationRuns.close();
  assert.equal(savedContinuations, 1);
  assert.equal(launches, launchesBeforeContinuation);
  savedPlacementCurrent = true;
  const savedDuringShutdown = await prepareWorkAttemptReply(
    continuationScope,
    continuationRuns,
    "repository-a",
    continuationAccess,
    continuation,
    request.signal,
  );
  assert.deepEqual(savedDuringShutdown(), acceptedContinuation());
  assert.equal(savedContinuations, 2);
  assert.equal(launches, launchesBeforeContinuation);
  simulateSavedAttempt = false;

  // Queueの確定直後にSDKの要求を閉じても、Server所有の試行には明示取消だけを届ける。
  const confirmed = new AbortController();
  afterQueue = () => confirmed.abort();
  localDirectory = fileURLToPath(new URL("../../..", import.meta.url));
  localPrincipal = "user-a";
  running = deferred<AbortSignal>();
  completed = deferred<{ status: "settled" }>();
  const runs = createWorkAttemptRuns();
  const attemptReply = await prepareWorkAttemptReply(
    { kind: "local", repository: {} as Repository },
    runs,
    "repository-a",
    {
      root: { directory: localDirectory },
      principalId: localPrincipal,
      projectId: "project-a",
      localTargetIsCurrent: () => true,
      authorizeWorkWrite: () => !confirmed.signal.aborted,
      authorizeWorkRead: () => !confirmed.signal.aborted,
      canOfferWorkActions: () => !confirmed.signal.aborted,
      prepareDirectory: () => true,
    },
    {
      kind: "admit",
      input: {
        kind: "task",
        taskId: workTarget.taskId,
        workspaceId: workTarget.workspaceId,
      },
    },
    confirmed.signal,
  );
  assert.deepEqual(attemptReply(), { kind: "cancelled" });
  const ownedSignal = await running.promise;
  assert.equal(ownedSignal.aborted, false);
  const closed = runs.close();
  assert.equal(ownedSignal.aborted, true);
  assert.equal(
    await Promise.race([
      closed.then(() => "closed"),
      Promise.resolve("pending"),
    ]),
    "pending",
  );
  completed.resolve({ status: "settled" });
  await closed;

  const objectiveRequest = new AbortController();
  afterQueue = () => objectiveRequest.abort();
  const objectiveRuns = createWorkAttemptRuns();
  const objectiveReply = await prepareWorkAttemptReply(
    { kind: "local", repository: {} as Repository },
    objectiveRuns,
    "repository-a",
    {
      root: { directory: localDirectory },
      principalId: localPrincipal,
      projectId: "project-a",
      localTargetIsCurrent: () => true,
      authorizeWorkWrite: () => !objectiveRequest.signal.aborted,
      authorizeWorkRead: () => true,
      canOfferWorkActions: () => !objectiveRequest.signal.aborted,
      prepareDirectory: () => true,
    },
    {
      kind: "admit",
      input: {
        kind: "objective",
        objectiveId: "objective-one",
        workspaceId: workTarget.workspaceId,
      },
    },
    objectiveRequest.signal,
  );
  assert.deepEqual(objectiveReply(), { kind: "cancelled" });
  const objectiveWorker = await objectiveEntered.promise;
  assert.equal(objectiveWorker.signal.aborted, false);
  assert.equal(objectiveWorker.confirm(), true);
  localPrincipal = "user-b";
  assert.equal(objectiveWorker.confirm(), false);
  assert.equal(objectiveRuns.capture("repository-a", workTarget), null);
  const objectiveClosed = objectiveRuns.close();
  assert.equal(objectiveWorker.signal.aborted, true);
  assert.equal(
    await Promise.race([
      objectiveClosed.then(() => "closed"),
      Promise.resolve("pending"),
    ]),
    "pending",
  );
  objectiveDone.resolve({ status: "ended" });
  await objectiveClosed;

  // 継続は完了済みの先頭を受け入れる。先行の終了後、HTTP切断ではなく現在の本人で判断する。
  readState = "terminal";
  for (const revoked of [false, true]) {
    localPrincipal = "user-a";
    const resumeRuns = createWorkAttemptRuns();
    const previousEnd = deferred<{ status: "settled" }>();
    const previous = resumeRuns.run(
      {
        ...workTarget,
        repositoryId: "repository-a",
        directory: localDirectory,
        principalId: localPrincipal,
        objectiveId: coordination.objectiveId,
      },
      async () => {
        await previousEnd.promise;
      },
    );
    assert.ok(previous);
    const request = new AbortController();
    const continuationReply = await prepareWorkAttemptReply(
      { kind: "local", repository: {} as Repository },
      resumeRuns,
      "repository-a",
      {
        root: { directory: localDirectory },
        principalId: localPrincipal,
        projectId: "project-a",
        localTargetIsCurrent: () => true,
        authorizeWorkWrite: () => !request.signal.aborted,
        authorizeWorkRead: () => true,
        canOfferWorkActions: () => !request.signal.aborted,
        prepareDirectory: () => true,
      },
      { kind: "resumeObjective", objectiveId: coordination.objectiveId },
      request.signal,
    );
    assert.deepEqual(continuationReply(), {
      kind: "result",
      value: { status: "continuation_accepted" },
    });
    request.abort();
    const reopened = deferred<void>();
    observeResumedAccess = () => reopened.resolve();
    const previousReads: number = reads;
    if (revoked) localPrincipal = "user-b";
    previousEnd.resolve({ status: "settled" });
    await reopened.promise;
    if (!revoked) assert.equal((await continued.promise).aborted, false);
    await resumeRuns.close();
    assert.equal(continuations, 1);
    if (revoked) assert.equal(reads, previousReads);
    observeResumedAccess = undefined;
  }
});

test("調停の継続は同じ所有者の先行処置後に一件だけ起動し、Server終了時は起動しない", async () => {
  const { createWorkAttemptRuns } = await import(
    "../../src/service/attempt.ts"
  );
  const owner = {
    ...workTarget,
    repositoryId: "repository-a",
    directory: fileURLToPath(new URL("../../..", import.meta.url)),
    principalId: "user-a",
    objectiveId: "objective-one",
  };
  for (const closing of [false, true]) {
    const runs = createWorkAttemptRuns();
    const entered = deferred<AbortSignal>();
    const cleanup = deferred<{ status: "settled" }>();
    const first = runs.run(owner, async (signal) => {
      entered.resolve(signal);
      await cleanup.promise;
    });
    assert.ok(first);
    const signal = await entered.promise;
    let launches = 0;
    const launch = async () => {
      launches++;
    };
    assert.equal(
      runs.continueAfter({ ...owner, principalId: "user-b" }, launch),
      null,
    );
    assert.equal(
      runs.continueAfter({ ...owner, objectiveId: "other" }, launch),
      null,
    );
    const pending = runs.continueAfter(owner, launch);
    assert.ok(pending);
    assert.equal(runs.continueAfter(owner, launch), null);
    assert.equal(launches, 0);
    const closed = closing ? runs.close() : null;
    assert.equal(signal.aborted, closing);
    cleanup.resolve({ status: "settled" });
    await first;
    await pending;
    if (closed) await closed;
    else await runs.close();
    assert.equal(launches, closing ? 0 : 1);
  }
});

test("単発試行の継続は同じ所有者の旧実行終了を待ち、Server終了時は起動しない", async () => {
  const { createWorkAttemptRuns } = await import(
    "../../src/service/attempt.ts"
  );
  const owner = {
    taskId: workTarget.taskId,
    attemptId: workTarget.attemptId,
    repositoryId: "repository-a",
    directory: fileURLToPath(new URL("../../..", import.meta.url)),
    principalId: "user-a",
  };
  for (const closing of [false, true]) {
    const runs = createWorkAttemptRuns();
    const entered = deferred<void>();
    const cleanup = deferred<void>();
    const previous = runs.run(owner, async () => {
      entered.resolve();
      await cleanup.promise;
    });
    assert.ok(previous);
    await entered.promise;
    let launches = 0;
    const launch = async () => {
      launches++;
    };
    assert.equal(
      runs.continueAfter({ ...owner, principalId: "user-b" }, launch),
      null,
    );
    assert.equal(
      runs.continueAfter(
        { ...owner, objectiveId: "other", workspaceId: "direct" },
        launch,
      ),
      null,
    );
    const pending = runs.continueAfter(owner, launch);
    assert.ok(pending);
    assert.equal(runs.continueAfter(owner, launch), null);
    assert.equal(launches, 0);
    const closed = closing ? runs.close() : null;
    cleanup.resolve();
    await previous;
    await pending;
    if (closed) await closed;
    else await runs.close();
    assert.equal(launches, closing ? 0 : 1);
  }
});

test("調停の個別取消先は現在の試行と起動世代だけに結び付く", async () => {
  const { createWorkAttemptRuns } = await import(
    "../../src/service/attempt.ts"
  );
  const runs = createWorkAttemptRuns();
  const owner = {
    ...workTarget,
    repositoryId: "repository-a",
    directory: fileURLToPath(new URL("../../..", import.meta.url)),
    principalId: "user-a",
    objectiveId: "objective-one",
  };
  const later = { ...owner, taskId: "task-b", attemptId: "attempt-b" };
  const entered = deferred<void>();
  const finish = deferred<void>();
  const completion = runs.run(
    owner,
    async (parent, _bind, _current, observe) => {
      let delivered = 0;
      const cancel = () => {
        delivered++;
        return true;
      };
      const removeFirst = observe(owner, () => true, cancel);
      assert.ok(removeFirst);
      const firstReference = runs.capture(owner.repositoryId, owner);
      assert.ok(firstReference);
      removeFirst();
      const second = new AbortController();
      const removeSecond = observe(
        later,
        () => !second.signal.aborted,
        () => {
          second.abort();
          return true;
        },
      );
      assert.ok(removeSecond);
      const secondReference = runs.capture(later.repositoryId, later);
      assert.ok(secondReference);
      assert.equal(runs.capture(owner.repositoryId, owner), null);
      assert.equal(
        runs.cancel(firstReference, owner, () => true),
        false,
      );
      assert.equal(
        runs.cancel(
          secondReference,
          { ...later, principalId: "user-b" },
          () => true,
        ),
        false,
      );
      assert.equal(
        runs.cancel(secondReference, later, () => false),
        false,
      );
      assert.equal(
        runs.cancel(secondReference, later, () => true),
        true,
      );
      assert.equal(
        runs.cancel(secondReference, later, () => true),
        false,
      );
      assert.equal(parent.aborted, false);
      removeSecond();
      // 同じTask/Attemptの再入場で、古い参照と古い終了通知を新しい起動へ流用しない。
      const removeRestart = observe(later, () => true, cancel);
      assert.ok(removeRestart);
      const restart = runs.capture(later.repositoryId, later);
      assert.ok(restart);
      removeSecond();
      assert.equal(
        runs.cancel(secondReference, later, () => true),
        false,
      );
      assert.equal(runs.capture(later.repositoryId, later), restart);
      assert.equal(delivered, 0);
      entered.resolve();
      await finish.promise;
    },
  );
  assert.ok(completion);
  await Promise.race([
    entered.promise,
    completion.then(() => assert.fail("expected active work")),
  ]);
  finish.resolve();
  await completion;
  assert.equal(runs.capture(later.repositoryId, later), null);
});

test("同じRepositoryで並行する別Workspaceの試行には明示取消を届けない", async () => {
  const { createWorkAttemptRuns } = await import(
    "../../src/service/attempt.ts"
  );
  const runs = createWorkAttemptRuns();
  const owner = {
    ...workTarget,
    repositoryId: "repository-a",
    directory: fileURLToPath(new URL("../../..", import.meta.url)),
    principalId: "user-a",
  };
  const join = deferred<void>();
  const start = (suffix: string) => {
    const target = {
      ...owner,
      workspaceId: suffix,
      taskId: `task-${suffix}`,
      attemptId: `attempt-${suffix}`,
    };
    const entered = deferred<AbortSignal>();
    const execution = runs.run(target, async (signal, bind) => {
      bind(() => !signal.aborted);
      entered.resolve(signal);
      await join.promise;
    });
    assert.ok(execution);
    return { target, entered: entered.promise, execution };
  };
  const a = start("a");
  const b = start("b");
  try {
    const [signalA, signalB] = await Promise.all([a.entered, b.entered]);
    const requestA = runs.capture(owner.repositoryId, a.target);
    const requestB = runs.capture(owner.repositoryId, b.target);
    assert.ok(requestA);
    assert.ok(requestB);
    assert.equal(
      runs.cancel(requestA, b.target, () => true),
      false,
    );
    assert.equal(
      runs.cancel(requestA, a.target, () => true),
      true,
    );
    assert.equal(signalA.aborted, true);
    assert.equal(signalB.aborted, false);
    assert.equal(runs.capture(owner.repositoryId, b.target), requestB);
  } finally {
    join.resolve();
    await Promise.all([a.execution, b.execution]);
    await runs.close();
  }
});

test("実行所有者は古い実行、別の本人・物理Root・Attemptを取り消さず、終了は元の完了を待つ", async () => {
  const { createWorkAttemptRuns } = await import(
    "../../src/service/attempt.ts"
  );
  const runs = createWorkAttemptRuns();
  const owner = {
    repositoryId: "repository-a",
    directory: fileURLToPath(new URL("../../..", import.meta.url)),
    principalId: "user-a",
    taskId: workTarget.taskId,
    attemptId: workTarget.attemptId,
  };
  const firstStarted = deferred<{
    signal: AbortSignal;
    stopSettlement: AbortSignal;
  }>();
  const firstDone = deferred<{ status: "settled" }>();
  const first = runs.run(
    owner,
    async (
      signal,
      markStarted,
      _ownerCurrent,
      _observeAttempt,
      stopSettlement,
    ) => {
      markStarted(() => true);
      firstStarted.resolve({ signal, stopSettlement });
      await firstDone.promise;
    },
  );
  assert.ok(first);
  assert.equal(runs.capture(owner.repositoryId, owner), null);
  const firstSignals = await firstStarted.promise;
  const old = runs.capture(owner.repositoryId, owner);
  assert.ok(old);
  assert.equal(
    runs.run({ ...owner, principalId: "user-b" }, async () =>
      assert.fail("duplicate"),
    ),
    null,
  );
  assert.equal(
    runs.cancel(old, owner, () => true),
    true,
  );
  assert.equal(firstSignals.signal.aborted, true);
  assert.equal(firstSignals.stopSettlement.aborted, false);
  firstDone.resolve({ status: "settled" });
  await first;

  const launched = deferred<{
    signal: AbortSignal;
    stopSettlement: AbortSignal;
  }>();
  const done = deferred<{ status: "settled" }>();
  let executorCurrent = true;
  const second = runs.run(
    owner,
    async (
      signal,
      markStarted,
      _ownerCurrent,
      _observeAttempt,
      stopSettlement,
    ) => {
      markStarted(() => executorCurrent);
      launched.resolve({ signal, stopSettlement });
      await done.promise;
    },
  );
  assert.ok(second);
  const { signal, stopSettlement } = await launched.promise;
  const current = runs.capture(owner.repositoryId, owner);
  assert.ok(current);
  const allowed = () => true;
  assert.equal(runs.canCancel(owner), true);
  assert.equal(runs.canCancel({ ...owner, principalId: "user-b" }), false);
  assert.equal(
    runs.canCancel({ ...owner, attemptId: "different-attempt" }),
    false,
  );
  assert.equal(signal.aborted, false);
  assert.equal(runs.cancel(old, owner, allowed), false);
  assert.equal(
    runs.cancel(current, { ...owner, attemptId: "different-attempt" }, allowed),
    false,
  );
  assert.equal(
    runs.cancel(current, { ...owner, principalId: "user-b" }, allowed),
    false,
  );
  assert.equal(
    runs.cancel(
      current,
      { ...owner, directory: fileURLToPath(new URL("../..", import.meta.url)) },
      allowed,
    ),
    false,
  );
  assert.equal(
    runs.cancel(current, owner, () => false),
    false,
  );
  assert.equal(signal.aborted, false);
  assert.equal(stopSettlement.aborted, false);
  executorCurrent = false;
  assert.equal(runs.canCancel(owner), false);
  assert.equal(runs.capture(owner.repositoryId, owner), null);
  assert.equal(runs.cancel(current, owner, allowed), false);
  const queued = runs.run({ ...owner, attemptId: "before-start" }, async () =>
    assert.fail("started after close"),
  );
  assert.ok(queued);
  const closing = runs.close();
  assert.equal(runs.close(), closing);
  assert.equal(signal.aborted, true);
  assert.equal(stopSettlement.aborted, true);
  assert.equal(
    runs.run(owner, async () => assert.fail("started during close")),
    null,
  );
  await queued;
  assert.equal(
    await Promise.race([
      closing.then(() => "closed"),
      Promise.resolve("pending"),
    ]),
    "pending",
  );
  done.resolve({ status: "settled" });
  await closing;
  await second;
  assert.equal(runs.capture(owner.repositoryId, owner), null);
});

function fixture(overrides: Partial<SharedExecutionWatch> = {}) {
  const request = new AbortController();
  const cancellation = new AbortController();
  const host = new AbortController();
  let revoked = 0;
  const watch = {
    // この試験はAccess Managementの通知を購読するだけで、RootでI/Oしない。
    accessRoot: Object.freeze({}) as FilesystemStoreRoot,
    observe: () => "current" as const,
    refresh: async () => "current" as const,
    revocationSignal: host.signal,
    ...overrides,
  };
  const scope = createSharedExecutionScope(
    watch,
    request.signal,
    cancellation.signal,
    () => {
      revoked++;
    },
  );
  return {
    request,
    cancellation,
    host,
    scope,
    watch,
    revocations: () => revoked,
  };
}

test("最初のTask許可前の切断は引き継がず、監視開始や外部照会にも進まない", async () => {
  let checks = 0;
  const { request, host, scope } = fixture({
    refresh: async () => {
      checks++;
      return "current";
    },
  });
  try {
    assert.equal(scope.detachRequest(), false);
    request.abort();
    assert.equal(scope.admissionSignal?.aborted, true);
    assert.equal(scope.signal.aborted, true);
    assert.equal(scope.startWatching(), false);
    assert.equal(await scope.refresh(), "unavailable");
    assert.equal(checks, 0);
  } finally {
    await scope.close();
  }
  assert.deepEqual(getEventListeners(request.signal, "abort"), []);
  assert.deepEqual(getEventListeners(host.signal, "abort"), []);
});

test("引継ぎ後の通信切断は無視し、連携失効と明示取消だけを実行へ届ける", async () => {
  for (const stop of ["host", "cancellation"] as const) {
    const { request, host, cancellation, scope, revocations } = fixture();
    try {
      assert.equal(scope.startWatching(), true);
      assert.equal(scope.startWatching(), true);
      assert.equal(getEventListeners(host.signal, "abort").length, 1);
      assert.equal(scope.detachRequest(), true);
      request.abort();
      assert.equal(scope.admissionSignal?.aborted, false);
      assert.equal(scope.signal.aborted, false);
      (stop === "host" ? host : cancellation).abort();
      assert.equal(scope.signal.aborted, true);
      if (stop === "host") scope.stopOnRevocation("target_changed");
      assert.equal(revocations(), stop === "host" ? 1 : 0);
    } finally {
      await scope.close();
    }
    assert.deepEqual(getEventListeners(request.signal, "abort"), []);
    assert.deepEqual(getEventListeners(host.signal, "abort"), []);
  }
});

test("同じ外部照会に合流し、終了後は発行せず元の待機が終わるまで待つ", async () => {
  let finish!: (status: "unavailable") => void;
  let checks = 0;
  let observed: AbortSignal | undefined;
  const { host, scope, revocations } = fixture({
    refresh: (signal) => {
      observed = signal;
      checks++;
      return new Promise<"unavailable">((resolve) => {
        finish = resolve;
      });
    },
  });
  assert.equal(scope.startWatching(), true);
  const checking = scope.refresh();
  assert.equal(scope.refresh(), checking);
  await Promise.resolve();
  scope.stopOnRevocation("unavailable");
  assert.equal(scope.signal.aborted, false);
  const closing = scope.close();
  assert.equal(scope.close(), closing);
  assert.equal(observed?.aborted, true);
  assert.deepEqual(getEventListeners(host.signal, "abort"), []);
  let closed = false;
  const completion = closing.then(() => {
    closed = true;
  });
  assert.equal(await scope.refresh(), "unavailable");
  assert.equal(closed, false);
  assert.equal(checks, 1);
  finish("unavailable");
  await completion;
  assert.equal(closed, true);
  assert.equal(revocations(), 0);
});

test("停止時の定期権限照会は未発行と発行済み、失効と観測不能を区別する", async (t) => {
  for (const mode of [
    "current",
    "revoked",
    "unavailable",
    "unissued",
  ] as const) {
    await t.test(mode, async (child) => {
      const outcome = mode === "unissued" ? "current" : mode;
      let poll: (() => void) | undefined;
      const schedule = globalThis.setInterval;
      const timer = child.mock.method(
        globalThis,
        "setInterval",
        (callback: () => void) => {
          poll = callback;
          return schedule(callback, 60_000);
        },
      );
      const observed = deferred<AbortSignal>();
      const finish = deferred<typeof outcome>();
      let checks = 0;
      const { scope, cancellation, revocations } = fixture({
        refresh: async (signal) => {
          checks++;
          if (checks === 1) return "current";
          observed.resolve(signal);
          return finish.promise;
        },
      });
      try {
        assert.equal(scope.startWatching(), true);
        assert.equal(await scope.refresh(), "current");
        assert.ok(poll);
        poll();
        const joined = scope.refresh();
        if (mode === "unissued") {
          cancellation.abort();
          assert.equal(await joined, "unavailable");
          assert.equal(checks, 1);
          assert.equal(scope.permissionIsCurrent(), true);
          return;
        }
        const permissionSignal = await observed.promise;
        cancellation.abort();
        assert.equal(scope.signal.aborted, true);
        assert.equal(permissionSignal.aborted, false);
        assert.equal(scope.permissionIsCurrent(), true);
        poll();
        assert.equal(checks, 2);
        finish.resolve(outcome);
        assert.equal(await joined, outcome);
        assert.equal(scope.permissionIsCurrent(), outcome === "current");
        assert.equal(revocations(), outcome === "revoked" ? 1 : 0);
      } finally {
        finish.resolve(outcome);
        await scope.close();
        timer.mock.restore();
      }
    });
  }
});

test("開始後の照会先は呼出し側の入れ替えを追わず、閉鎖後には新たな照会を始めない", async () => {
  let original = 0;
  let replacement = 0;
  const { scope, host, watch } = fixture({
    refresh: async () => {
      original++;
      return "current";
    },
  });
  const otherHost = new AbortController();
  watch.revocationSignal = otherHost.signal;
  watch.refresh = async () => {
    replacement++;
    return "current";
  };
  try {
    assert.equal(scope.startWatching(), true);
    otherHost.abort();
    assert.equal(scope.signal.aborted, false);
    assert.equal(await scope.refresh(), "current");
    const queued = scope.refresh();
    const closing = scope.close();
    assert.equal(await queued, "unavailable");
    await closing;
    assert.equal(original, 1);
    assert.equal(replacement, 0);
  } finally {
    await scope.close();
  }
  assert.deepEqual(getEventListeners(host.signal, "abort"), []);
});
