/**
 * 中断した試行の回収世代と、元の作業領域の札を結び付ける。
 * @responsibility 元起動を無効にする意図を排他内で確定し、確定した範囲だけで処置する。
 * @trace ARCH-000008
 * @boundary 見回り用。待受の観測は行わず、未知のHostやDocker資源を不存在に変えない。
 */
import { randomUUID } from "node:crypto";
import {
  acquireLock,
  observeLockGeneration,
  releaseRetainedLockGeneration,
  type Lock,
  type LockRequest,
  type LockResult,
} from "@qual-lab/crdd-lock";
import {
  readWorkDockerCleanupEvidence,
  readWorkHostCleanupEvidence,
  type WorkHostRecoveryProof,
} from "../recovery/docker-home.ts";
import {
  readWorkInterruptionCompletion,
  recordInterruptedTechnicalCompletion,
} from "../recovery/technical-retention.ts";
import {
  absent,
  encodeRecord,
  finishMatchingWorkPublication,
  publish,
  readWorkRecordWithIdentity,
} from "../store/codec.ts";
import { isWorkspaceId, isWorkUuid, usableRecordId } from "../store/layout.ts";
import {
  observeWorkDispatchGeneration,
  scopeName,
  withWorkScope,
  workLockIdentity,
  workOwnerLockName,
} from "../store/lock.ts";
import { directoryIdentity } from "../store/observation.ts";
import { loadTask, type WorkTaskRecord } from "../task/record.ts";
import { observeWorkStore } from "../workspace/crud.ts";
import {
  findQueueItemMatch,
  isWorkServerOwner,
  type OwnedWorkLaunch,
  sameWorkLaunch,
  sameWorkServerOwner,
} from "../workspace/identity.ts";
import { readQueue } from "../workspace/queue.ts";
import {
  findSavedWorkLaunch,
  settleRecoveredWorkAttempt,
} from "./transition.ts";
import type { WorkAttempt, WorkTechnicalLock } from "./types.ts";

type WorkInterruptionPass = Readonly<{
  directory: string;
  owner: OwnedWorkLaunch["owner"];
  isCurrent: () => boolean;
  previousResourceOwner?: OwnedWorkLaunch["owner"];
}>;

function sameDispatchDirectory(
  directory: string,
  dispatch: WorkAttempt["launchDispatch"],
) {
  return (
    !!dispatch &&
    directoryIdentity(directory).split(":").slice(0, 2).join(":") ===
      dispatch.directory
  );
}

/** 呼出し元の同じ巡回中だけ使う、回収世代への読取り結合。 */
export type WorkInterruptionTarget = OwnedWorkLaunch &
  Readonly<{
    directory: string;
    operationId: string;
    recoveryGeneration: string;
    dockerStages: readonly string[];
    isCurrent: () => boolean;
    acquireTechnicalLock: (
      request: LockRequest,
      recoveryId?: string,
    ) => LockResult;
    /** 取得済みの札と途中版を結ぶだけで、札の取得・解放や資源処置は行わない。 */
    pendingTechnicalLock?: Readonly<{
      recoveryId: string | null;
      finish: (
        request: LockRequest,
        evidenceIsCurrent: () => boolean,
      ) => boolean;
    }>;
  }>;

export function readWorkInterruptionTarget(
  pass: WorkInterruptionPass,
  launch: OwnedWorkLaunch,
): WorkInterruptionTarget | null {
  const current = () =>
    pass.isCurrent() &&
    launch.storageIsCurrent() &&
    pass.owner.hostId === launch.owner.hostId &&
    pass.owner.instanceId !== launch.owner.instanceId;
  try {
    if (
      !current() ||
      !isWorkUuid(launch.taskId) ||
      !isWorkspaceId(launch.workspaceId)
    )
      return null;
    const store = observeWorkStore(pass.directory, launch.workspaceId);
    if (store.binding !== launch.storageBinding || !store.check()) return null;
    const file = store.taskFile(launch.taskId);
    const read = (settled = true) => {
      if (
        !current() ||
        !store.check() ||
        (settled && !absent(`${file}.pending`))
      )
        return null;
      const saved = loadTask(file, launch.taskId, store).task.attempts.find(
        (entry) =>
          entry.id === launch.attemptId &&
          entry.workspaceId === launch.workspaceId &&
          entry.launchGeneration === launch.launchGeneration,
      );
      return saved &&
        (saved.state === "dispatching" ||
          saved.interruption?.phase === "release_ready") &&
        sameDispatchDirectory(store.lockDirectory, saved.launchDispatch) &&
        saved.launchOwner &&
        sameWorkServerOwner(saved.launchOwner, launch.owner) &&
        saved.interruption &&
        saved.launchHostOperation
        ? saved
        : null;
    };
    const initial = read(false);
    const operationId = initial?.launchHostOperation;
    const recoveryGeneration = initial?.interruption?.generation;
    if (!operationId || !recoveryGeneration || !initial.launchDockerStages)
      return null;
    const dockerStages = Object.freeze([...initial.launchDockerStages]);
    const technicalGuard = scopeName(
      "technical-lock",
      `${launch.taskId}.${launch.attemptId}`,
    );
    const unavailable = {
      status: "blocked",
      reason: "lock_exists",
      reference: null,
      cleanupConfirmed: true,
      descriptorClosed: true,
    } as const;
    const allowedRequest = (
      request: LockRequest,
      recoveryId: string | null | undefined,
    ) =>
      recoveryId == null
        ? request.directory === store.lockDirectory &&
          request.name === `coordinator.host-operation.${operationId}.lock` &&
          request.identity === `host-operation:${operationId}`
        : dockerStages.at(-1) === recoveryId &&
          /^provider-home:[a-f0-9]{64}$/u.test(request.identity) &&
          request.name ===
            `executor.provider-home.${request.identity.slice("provider-home:".length)}.lock`;

    const previous = initial.interruption?.resourceOwner;
    const pending = `${file}.pending`;
    if (!absent(pending)) {
      if (!previous || !canResumeWorkResourceOwner(pass, previous)) return null;
      let beforeIdentity: string | undefined;
      let pendingIdentity: string | undefined;
      const base = loadTask(file, launch.taskId, store, (identity) => {
        beforeIdentity = identity;
      });
      const candidate = loadTask(pending, launch.taskId, store, (identity) => {
        pendingIdentity = identity;
      });
      const saved = findSavedWorkLaunch(base.task.attempts, launch);
      const update =
        saved &&
        matchPendingTechnicalLock(
          base.task,
          saved,
          candidate.task,
          candidate.bytes,
        );
      if (!update || !beforeIdentity || !pendingIdentity) return null;
      const observed = { before: beforeIdentity, pending: pendingIdentity };
      const stillSameRecovery = () => {
        const saved = read(false);
        return (
          !!saved &&
          saved.launchHostOperation === operationId &&
          saved.interruption?.generation === recoveryGeneration &&
          saved.interruption.resourceOwner !== undefined &&
          sameWorkServerOwner(saved.interruption.resourceOwner, previous)
        );
      };
      const finish = (
        request: LockRequest,
        evidenceIsCurrent: () => boolean,
      ) => {
        try {
          if (
            !allowedRequest(request, update.recoveryId) ||
            !stillSameRecovery()
          )
            return false;
          const technical = withWorkScope(
            store,
            technicalGuard,
            (holdsTechnical) =>
              withWorkScope(
                store,
                workOwnerLockName(launch.taskId, base.task.objectiveId),
                (holdsOwner, retain) => {
                  const verify = () => {
                    if (
                      !holdsTechnical() ||
                      !holdsOwner() ||
                      !stillSameRecovery() ||
                      !evidenceIsCurrent()
                    )
                      return false;
                    const lock = observeLockGeneration(
                      request,
                      update.expected,
                    );
                    return (
                      lock.status === "present" &&
                      lock.generation === update.expected.generation
                    );
                  };
                  if (!verify()) return false;
                  try {
                    finishMatchingWorkPublication(
                      file,
                      base.bytes,
                      update.task,
                      verify,
                      () => {},
                      observed,
                    );
                  } catch (error) {
                    retain();
                    throw error;
                  }
                  return true;
                },
              ),
          );
          if (
            technical.status !== "done" ||
            technical.value.status !== "returned"
          )
            return false;
          const result = technical.value.value;
          return (
            result.status === "done" &&
            result.value.status === "returned" &&
            result.value.value
          );
        } catch {
          return false;
        }
      };
      return Object.freeze({
        ...launch,
        directory: pass.directory,
        operationId,
        recoveryGeneration,
        dockerStages,
        isCurrent: stillSameRecovery,
        acquireTechnicalLock: () => unavailable,
        pendingTechnicalLock: Object.freeze({
          recoveryId: update.recoveryId,
          finish,
        }),
      });
    }
    const ownsGeneration = (settled = true) => {
      try {
        const saved = read(settled);
        return (
          saved?.launchHostOperation === operationId &&
          saved.interruption?.generation === recoveryGeneration &&
          !!saved.interruption.resourceOwner &&
          sameWorkServerOwner(saved.interruption.resourceOwner, pass.owner) &&
          dockerStages.length === (saved.launchDockerStages?.length ?? 0) &&
          dockerStages.every(
            (id, index) => saved.launchDockerStages?.[index] === id,
          )
        );
      } catch {
        return false;
      }
    };
    const isCurrent = () => ownsGeneration();
    if (!isCurrent()) return null;
    const acquireTechnicalLock = (
      request: LockRequest,
      recoveryId?: string,
    ): LockResult => {
      let acquisitionFailure:
        | Exclude<LockResult, { status: "acquired" }>
        | undefined;
      if (!allowedRequest(request, recoveryId)) return unavailable;
      const ownerName = workOwnerLockName(
        launch.taskId,
        loadTask(file, launch.taskId, store).task.objectiveId,
      );
      const guarded = withWorkScope(store, technicalGuard, (held) => {
        if (!held() || !isCurrent()) return null;
        const original = read()?.technicalLocks;
        const expected =
          recoveryId === undefined
            ? original?.host
            : original?.home?.recoveryId === recoveryId
              ? original.home
              : undefined;
        const observed = observeLockGeneration(request, expected);
        if (
          observed.status === "present" &&
          observed.generation === expected?.generation
        ) {
          return expected;
        }
        // 認証CLIや別リポジトリが保持する別世代は引き継がない。
        if (observed.status !== "missing") return null;
        const parent = expected?.directory.split(":");
        const saved = withWorkScope(store, ownerName, (owns, retain) => {
          if (!owns() || !held() || !isCurrent()) return null;
          const acquired = acquireLock(
            request,
            parent && { device: parent[0] ?? "", inode: parent[1] ?? "" },
          );
          if (acquired.status !== "acquired") {
            acquisitionFailure = acquired;
            return null;
          }
          const { lock } = acquired;
          let closeAttempted = false;
          try {
            const { fileIdentity, directoryIdentity, generation } =
              lock.reference;
            if (!fileIdentity || !lock.assertLive() || !isCurrent())
              return null;
            const captured = {
              generation,
              file: `${fileIdentity.device}:${fileIdentity.inode}`,
              directory: `${directoryIdentity.device}:${directoryIdentity.inode}`,
            };
            if (expected && captured.directory !== expected.directory)
              return null;
            const { task, bytes } = loadTask(file, launch.taskId, store);
            const attempt = read();
            if (
              !attempt ||
              workOwnerLockName(launch.taskId, task.objectiveId) !== ownerName
            )
              return null;
            publish(
              file,
              bytes,
              {
                ...task,
                attempts: task.attempts.map((entry) =>
                  sameWorkLaunch(launch, {
                    taskId: task.id,
                    attemptId: entry.id,
                    workspaceId: entry.workspaceId,
                    launchGeneration: entry.launchGeneration ?? "",
                  })
                    ? {
                        ...entry,
                        technicalLocks: {
                          ...entry.technicalLocks,
                          ...(recoveryId === undefined
                            ? { host: captured }
                            : { home: { ...captured, recoveryId } }),
                        },
                      }
                    : entry,
                ),
              },
              () =>
                owns() && held() && lock.assertLive() && ownsGeneration(false),
            );
            closeAttempted = true;
            if (lock.release(true)) return captured;
            acquisitionFailure = {
              status: "blocked",
              reason: "lock_observation_unknown",
              reference: lock.reference,
              cleanupConfirmed: false,
              descriptorClosed: false,
            };
            return null;
          } catch {
            retain();
            return null;
          } finally {
            if (!closeAttempted && !lock.release(true))
              acquisitionFailure = {
                status: "blocked",
                reason: "lock_observation_unknown",
                reference: lock.reference,
                cleanupConfirmed: false,
                descriptorClosed: false,
              };
          }
        });
        return saved.status === "done" && saved.value.status === "returned"
          ? saved.value.value
          : null;
      });
      const exact =
        guarded.status === "done" &&
        guarded.value.status === "returned" &&
        guarded.value.value;
      if (!exact || !isCurrent()) return acquisitionFailure ?? unavailable;
      const acquired = observeLockGeneration(request, exact);
      if (
        acquired.status !== "present" ||
        acquired.generation !== exact.generation ||
        !acquired.owner
      )
        return unavailable;
      const [device, inode] = exact.file.split(":");
      const [parentDev, parentInode] = exact.directory.split(":");
      const reference = Object.freeze({
        ...request,
        generation: exact.generation,
        owner: acquired.owner,
        fileIdentity: { device: device ?? "", inode: inode ?? "" },
        directoryIdentity: {
          device: parentDev ?? "",
          inode: parentInode ?? "",
        },
      });
      let open = true;
      const assertLive = () => {
        if (!open || !isCurrent()) return false;
        const observed = observeLockGeneration(request, exact);
        return (
          observed.status === "present" &&
          observed.generation === exact.generation
        );
      };
      const lock: Lock = Object.freeze({
        reference,
        assertLive,
        release(retainFile = false) {
          if (!open) return false;
          open = false;
          if (retainFile) return true;
          const released = withWorkScope(
            store,
            technicalGuard,
            (held) =>
              releaseRetainedLockGeneration(
                request,
                exact.generation,
                exact.file,
                exact.directory,
                () => held() && isCurrent(),
              ) === "released",
          );
          return (
            released.status === "done" &&
            released.value.status === "returned" &&
            released.value.value
          );
        },
      });
      return assertLive() ? { status: "acquired", lock } : unavailable;
    };
    return Object.freeze({
      ...launch,
      directory: pass.directory,
      operationId,
      recoveryGeneration,
      dockerStages,
      isCurrent,
      acquireTechnicalLock,
    });
  } catch {
    return null;
  }
}

export type WorkInterruptionCleanup = Readonly<{
  target: WorkInterruptionTarget;
  recoveryId: string;
  hostRecovery?: WorkHostRecoveryProof;
  observeHostAbsence: (operationId: string) => string | null;
}>;

/** 試行の他項目や別試行を含まない、元の回収遷移を再構成する。 */
function pendingInterruptionTransition(
  saved: WorkAttempt,
  pending: WorkAttempt | undefined,
  interrupted: boolean,
) {
  const before = saved.interruption;
  const after = pending?.interruption;
  if (!after) return;
  if (!before) {
    if (
      interrupted &&
      saved.launchHostOperation &&
      isWorkUuid(after.generation) &&
      after.phase === "settled" &&
      !after.resourceOwner
    )
      return settleRecoveredWorkAttempt(
        {
          ...saved,
          interruption: { generation: after.generation, phase: "recovering" },
        },
        "interrupted",
      );
    if (
      interrupted &&
      isWorkUuid(after.generation) &&
      after.phase === "recovering" &&
      !after.resourceOwner
    )
      return {
        ...saved,
        interruption: {
          generation: after.generation,
          phase: "recovering" as const,
        },
      };
    return;
  }
  if (before.generation !== after.generation) return;
  if (
    after.phase === "settled" &&
    (before.phase === "release_ready" ||
      (saved.state === "dispatching" &&
        saved.launchHostOperation !== undefined))
  )
    return settleRecoveredWorkAttempt(saved, "interrupted");
  if (after.phase === "release_ready" && saved.state === "dispatching")
    return {
      ...settleRecoveredWorkAttempt(saved, "interrupted"),
      interruption: { ...before, phase: "release_ready" as const },
    };
  if (after.phase === "unconfirmed" && saved.state === "dispatching")
    return {
      ...saved,
      interruption: { ...before, phase: "unconfirmed" as const },
    };
  if (
    after.resourceOwner &&
    saved.launchHostOperation &&
    after.phase ===
      (before.phase === "release_ready" ? "release_ready" : "recovering")
  )
    return {
      ...saved,
      interruption: {
        generation: before.generation,
        phase: after.phase,
        resourceOwner: after.resourceOwner,
      },
    };
}

function replaceInterruptedAttempt(
  task: WorkTaskRecord,
  before: WorkAttempt,
  after: WorkAttempt,
) {
  return {
    ...task,
    attempts: task.attempts.map((attempt) =>
      attempt === before ? after : attempt,
    ),
  };
}

function canResumeWorkResourceOwner(
  pass: WorkInterruptionPass,
  previous: OwnedWorkLaunch["owner"],
) {
  return (
    sameWorkServerOwner(previous, pass.owner) ||
    (!!pass.previousResourceOwner &&
      sameWorkServerOwner(previous, pass.previousResourceOwner))
  );
}

/** 取り直した札1件の証跡以外を変えない途中版だけに絞る。 */
function matchPendingTechnicalLock(
  task: WorkTaskRecord,
  saved: WorkAttempt,
  candidate: WorkTaskRecord,
  bytes: Buffer,
) {
  if (!saved.interruption?.resourceOwner || !saved.launchHostOperation) return;
  const pending = candidate.attempts.find(({ id }) => id === saved.id);
  if (!pending) return;
  const locks = saved.technicalLocks;
  const canReplace = (
    before: WorkTechnicalLock | undefined,
    next: WorkTechnicalLock,
  ) =>
    !before ||
    (before.directory === next.directory &&
      before.generation !== next.generation);
  const host = pending.technicalLocks?.host;
  if (host && canReplace(locks?.host, host)) {
    const next = replaceInterruptedAttempt(task, saved, {
      ...saved,
      technicalLocks: { ...locks, host },
    });
    if (bytes.equals(encodeRecord(next)))
      return { recoveryId: null, expected: host, task: next };
  }
  const home = pending.technicalLocks?.home;
  if (
    home &&
    saved.launchDockerStages?.at(-1) === home.recoveryId &&
    canReplace(
      locks?.home?.recoveryId === home.recoveryId ? locks.home : undefined,
      home,
    )
  ) {
    const next = replaceInterruptedAttempt(task, saved, {
      ...saved,
      technicalLocks: { ...locks, home },
    });
    if (bytes.equals(encodeRecord(next)))
      return { recoveryId: home.recoveryId, expected: home, task: next };
  }
}

/** 同じHostの起動済み見回りに限る。要求の引数や利用者の資格から回収権限を作らない。 */
export function reconcileInterruptedWorkLaunch(
  pass: WorkInterruptionPass,
  launch: OwnedWorkLaunch,
  interrupted: boolean,
  cleanup?: WorkInterruptionCleanup,
  prepareResources = false,
  queueAlreadyVisited = false,
): "recovering" | "interrupted" | "unconfirmed" | "needs_resources" {
  const current = () => pass.isCurrent() && launch.storageIsCurrent();
  if (
    !isWorkServerOwner(pass.owner) ||
    !isWorkServerOwner(launch.owner) ||
    pass.owner.hostId !== launch.owner.hostId ||
    pass.owner.instanceId === launch.owner.instanceId ||
    !isWorkUuid(launch.taskId) ||
    !usableRecordId(launch.attemptId) ||
    !isWorkspaceId(launch.workspaceId)
  )
    return "unconfirmed";
  try {
    if (!current()) return "unconfirmed";
    const store = observeWorkStore(pass.directory, launch.workspaceId);
    if (store.binding !== launch.storageBinding || !store.check())
      return "unconfirmed";
    const access = {
      purpose: "recovery",
      root: { directory: pass.directory },
      revalidate: current,
    } as const;
    const technical =
      cleanup &&
      (cleanup.recoveryId.startsWith("host-operation.")
        ? readWorkHostCleanupEvidence(
            access,
            cleanup.recoveryId,
            cleanup.hostRecovery,
            cleanup.target.dockerStages,
          )
        : readWorkDockerCleanupEvidence(
            access,
            cleanup.recoveryId,
            cleanup.target.dockerStages,
          ));
    const boundary =
      technical?.status === "confirmed" &&
      cleanup?.observeHostAbsence(technical.operationId);
    const file = store.taskFile(launch.taskId);
    const pendingFile = `${file}.pending`;
    const publicationPending = !absent(pendingFile);
    const initialTask = loadTask(file, launch.taskId, store).task;
    const initialDispatch = initialTask.attempts.find(
      (entry) =>
        entry.id === launch.attemptId &&
        entry.launchGeneration === launch.launchGeneration,
    )?.launchDispatch;
    if (!sameDispatchDirectory(store.lockDirectory, initialDispatch))
      return "unconfirmed";
    const objectiveId = initialTask.objectiveId;
    const underOwner = (holdsTechnical?: () => boolean) =>
      withWorkScope(
        store,
        workOwnerLockName(launch.taskId, objectiveId),
        (holdsOwner, retain) => {
          const check = () =>
            current() && holdsOwner() && store.check() && !store.isDeleting();
          if (!check()) return "unconfirmed" as const;
          let currentIdentity: string | undefined;
          let { task, bytes } = loadTask(
            file,
            launch.taskId,
            store,
            (identity) => {
              currentIdentity = identity;
            },
          );
          if (task.objectiveId !== objectiveId) return "unconfirmed" as const;
          let saved = task.attempts.find((attempt) =>
            sameWorkLaunch(launch, {
              taskId: task.id,
              attemptId: attempt.id,
              workspaceId: attempt.workspaceId,
              launchGeneration: attempt.launchGeneration ?? "",
            }),
          );
          if (
            !saved?.launchOwner ||
            !sameWorkServerOwner(saved.launchOwner, launch.owner) ||
            !sameDispatchDirectory(store.lockDirectory, saved.launchDispatch)
          )
            return "unconfirmed" as const;
          if (
            saved.state === "terminal" &&
            saved.interruption?.phase === "settled"
          )
            return absent(pendingFile)
              ? ("interrupted" as const)
              : ("unconfirmed" as const);
          if (
            (saved.state !== "dispatching" &&
              saved.interruption?.phase !== "release_ready") ||
            (!saved.interruption && !interrupted)
          )
            return "unconfirmed" as const;
          const sameOwnerStore = () =>
            check() &&
            sameDispatchDirectory(store.lockDirectory, saved?.launchDispatch);
          if (!absent(pendingFile)) {
            if (!holdsTechnical?.() || !currentIdentity)
              return "unconfirmed" as const;
            const observedOwner = saved.interruption?.resourceOwner;
            if (
              observedOwner &&
              !canResumeWorkResourceOwner(pass, observedOwner)
            )
              return "unconfirmed" as const;
            let pendingIdentity: string | undefined;
            const pending = loadTask(
              pendingFile,
              launch.taskId,
              store,
              (identity) => {
                pendingIdentity = identity;
              },
            );
            if (
              prepareResources &&
              matchPendingTechnicalLock(
                task,
                saved,
                pending.task,
                pending.bytes,
              )
            )
              return "needs_resources" as const;
            const next = pendingInterruptionTransition(
              saved,
              pending.task.attempts.find(({ id }) => id === launch.attemptId),
              interrupted,
            );
            if (!next || !pendingIdentity) return "unconfirmed" as const;
            const candidate = replaceInterruptedAttempt(task, saved, next);
            if (!pending.bytes.equals(encodeRecord(candidate)))
              return "unconfirmed" as const;
            const checkPending = () => {
              if (!sameOwnerStore() || !holdsTechnical()) return false;
              if (next.state !== "terminal") return true;
              if (
                !absent(`${store.queueFile}.pending`) ||
                findQueueItemMatch(readQueue(store.queueFile).queue, launch)
                  .status !== "missing"
              )
                return false;
              if (next.interruption?.phase !== "settled") return true;
              const { observation } = observeWorkDispatchGeneration(
                store,
                launch.workspaceId,
              );
              if (
                observation.status === "unconfirmed" ||
                (observation.status === "present" &&
                  observation.generation === launch.launchGeneration)
              )
                return false;
              const operationId = next.launchHostOperation;
              if (!operationId)
                return (
                  !next.dockerStartupPending && observation.status === "missing"
                );
              const completion = readWorkInterruptionCompletion(
                pass.directory,
                store.binding,
                launch,
                operationId,
              );
              return (
                completion.status === "identified" &&
                completion.interruption.generation ===
                  next.interruption.generation &&
                !!next.launchDockerStages &&
                recordInterruptedTechnicalCompletion(
                  pass.directory,
                  store.binding,
                  launch,
                  operationId,
                  next.launchDockerStages,
                  completion.interruption,
                  () => sameOwnerStore() && holdsTechnical(),
                  "observe",
                )
              );
            };
            if (!checkPending()) return "unconfirmed" as const;
            try {
              finishMatchingWorkPublication(
                file,
                bytes,
                candidate,
                checkPending,
                () => {},
                {
                  before: currentIdentity,
                  pending: pendingIdentity,
                },
              );
            } catch (error) {
              retain();
              throw error;
            }
            // 担当者が途中版で変わった場合も、次の巡回で改めて観測する。
            return next.interruption?.phase === "settled"
              ? ("interrupted" as const)
              : ("recovering" as const);
          }
          const save = (after: WorkAttempt, permitted = sameOwnerStore) => {
            try {
              if (!saved) throw Error("work_interruption_source_unconfirmed");
              task = replaceInterruptedAttempt(task, saved, after);
              publish(file, bytes, task, permitted);
              ({ bytes } = loadTask(file, launch.taskId, store));
              saved = after;
            } catch (error) {
              // 途中版や帰還不明では他のWriterに委ねず、元の短期ロックを保全する。
              retain();
              throw error;
            }
          };
          // 明示回復が終了証跡を確定してTask書込み前に止まった場合も、別世代を採番しない。
          if (
            saved.launchHostOperation &&
            saved.launchDockerStages &&
            holdsTechnical
          ) {
            const operationId = saved.launchHostOperation;
            const stages = saved.launchDockerStages;
            const completion = readWorkInterruptionCompletion(
              pass.directory,
              store.binding,
              launch,
              operationId,
            );
            if (completion.status === "unconfirmed")
              return "unconfirmed" as const;
            if (completion.status === "identified") {
              const owner = saved.interruption?.resourceOwner;
              const recordedDispatch = saved.launchDispatch;
              if (
                !recordedDispatch ||
                (owner && !canResumeWorkResourceOwner(pass, owner)) ||
                (saved.interruption &&
                  saved.interruption.generation !==
                    completion.interruption.generation)
              )
                return "unconfirmed" as const;
              const mayComplete = () => {
                if (!sameOwnerStore() || !holdsTechnical()) return false;
                const dispatch = observeWorkDispatchGeneration(
                  store,
                  launch.workspaceId,
                  { ...recordedDispatch, generation: launch.launchGeneration },
                ).observation;
                return (
                  (dispatch.status === "missing" ||
                    (!completion.staged &&
                      dispatch.status === "present" &&
                      dispatch.generation !== launch.launchGeneration)) &&
                  absent(`${store.queueFile}.pending`) &&
                  findQueueItemMatch(readQueue(store.queueFile).queue, launch)
                    .status === "missing"
                );
              };
              if (
                !recordInterruptedTechnicalCompletion(
                  pass.directory,
                  store.binding,
                  launch,
                  operationId,
                  stages,
                  completion.interruption,
                  mayComplete,
                )
              )
                return "unconfirmed" as const;
              save(
                settleRecoveredWorkAttempt(
                  {
                    ...saved,
                    interruption: {
                      generation: completion.interruption.generation,
                      phase: "recovering",
                    },
                  },
                  "interrupted",
                ),
                mayComplete,
              );
              return "interrupted" as const;
            }
          }
          // 証跡より前に別世代の枠が残る場合、明示回復自身の枠か区別できない。
          // 外さず、その枠が正規に解放されるまで確定しない。
          const dispatchBeforeCompletion = observeWorkDispatchGeneration(
            store,
            launch.workspaceId,
          ).observation;
          if (
            dispatchBeforeCompletion.status === "unconfirmed" ||
            (dispatchBeforeCompletion.status === "present" &&
              dispatchBeforeCompletion.generation !== launch.launchGeneration)
          )
            return "unconfirmed" as const;
          if (!saved.interruption) {
            if (!check()) return "unconfirmed" as const;
            const generation = randomUUID();
            save({
              ...saved,
              interruption: { generation, phase: "recovering" },
            });
          }
          if (!saved?.interruption || !sameOwnerStore())
            return "unconfirmed" as const;
          const generation = saved.interruption.generation;
          const dispatch = saved.launchDispatch;
          if (!dispatch) return "unconfirmed" as const;
          // Hostの最初の処置は同じ短期排他の下で先にTaskへ結合する。
          // 結合済みなら、記録がまだ見えなくても処置なしとは判断しない。
          const technicalComplete = () =>
            !!saved &&
            ((!saved.launchHostOperation && !saved.dockerStartupPending) ||
              (!!cleanup &&
                cleanup.target.pendingTechnicalLock === undefined &&
                !!saved.launchHostOperation &&
                cleanup.target.operationId === saved.launchHostOperation &&
                cleanup.target.recoveryGeneration === generation &&
                cleanup.target.storageBinding === store.binding &&
                sameWorkLaunch(cleanup.target, launch) &&
                cleanup.target.isCurrent() &&
                technical?.status === "confirmed" &&
                technical.operationId === saved.launchHostOperation &&
                technical.repository.repositoryBinding === store.binding &&
                sameWorkLaunch(technical.attempt, launch) &&
                !!boundary &&
                (cleanup.hostRecovery === undefined ||
                  boundary === cleanup.hostRecovery.boundaryIdentity) &&
                cleanup.observeHostAbsence(technical.operationId) ===
                  boundary &&
                technical.checkTerminal()));
          if (!technicalComplete()) {
            if (prepareResources && saved.launchHostOperation) {
              const owner = saved.interruption.resourceOwner;
              if (owner && !canResumeWorkResourceOwner(pass, owner))
                return "unconfirmed" as const;
              if (
                !owner ||
                !sameWorkServerOwner(owner, pass.owner) ||
                saved.interruption.phase === "unconfirmed"
              )
                save({
                  ...saved,
                  interruption: {
                    generation,
                    phase:
                      saved.interruption.phase === "release_ready"
                        ? "release_ready"
                        : "recovering",
                    resourceOwner: pass.owner,
                  },
                });
              return "needs_resources" as const;
            }
            if (
              saved.state === "dispatching" &&
              saved.interruption.phase !== "unconfirmed"
            )
              save({
                ...saved,
                interruption: { ...saved.interruption, phase: "unconfirmed" },
              });
            return "unconfirmed" as const;
          }
          if (!sameOwnerStore()) return "unconfirmed" as const;
          const queueMatch = findQueueItemMatch(
            readQueue(store.queueFile).queue,
            launch,
          );
          if (queueMatch.status === "alias") return "unconfirmed" as const;
          if (queueMatch.status === "exact") {
            if (queueAlreadyVisited) return "unconfirmed" as const;
            // Work短期ロックを解放してからQueueに入る。回収世代・元の枠の確認は継続する。
            return {
              removeQueue: () => {
                const currentAttempt = () => {
                  if (
                    !current() ||
                    !store.check() ||
                    !sameDispatchDirectory(store.lockDirectory, dispatch) ||
                    !absent(`${file}.pending`)
                  )
                    return false;
                  const now = loadTask(
                    file,
                    launch.taskId,
                    store,
                  ).task.attempts.find(
                    (entry) => entry.id === launch.attemptId,
                  );
                  return (
                    now?.state === "dispatching" &&
                    now.launchGeneration === launch.launchGeneration &&
                    now.interruption?.generation === generation &&
                    technicalComplete()
                  );
                };
                return withWorkScope(
                  store,
                  scopeName("queue", launch.workspaceId),
                  (holdsQueue, retainQueue) => {
                    const queueCurrent = () => currentAttempt() && holdsQueue();
                    if (!queueCurrent()) return false;
                    const file = store.queueFile;
                    const pending = `${file}.pending`;
                    let before: string | undefined;
                    const { queue, bytes } = readQueue(file, (identity) => {
                      before = identity;
                    });
                    const item = findQueueItemMatch(queue, launch);
                    if (item.status === "alias") return false;
                    const candidate = absent(pending)
                      ? null
                      : readWorkRecordWithIdentity(pending);
                    if (item.status === "exact") {
                      const next = queue.filter(
                        (entry) => entry !== item.entry,
                      );
                      if (
                        candidate &&
                        (!before || !candidate.bytes.equals(encodeRecord(next)))
                      )
                        return false;
                      try {
                        if (candidate && before)
                          finishMatchingWorkPublication(
                            file,
                            bytes,
                            next,
                            queueCurrent,
                            () => {},
                            {
                              before,
                              pending: candidate.identity,
                            },
                          );
                        else publish(file, bytes, next, queueCurrent);
                      } catch (error) {
                        retainQueue();
                        throw error;
                      }
                    }
                    return queueCurrent() && absent(pending);
                  },
                );
              },
            };
          }
          if (!absent(`${store.queueFile}.pending`))
            return "unconfirmed" as const;
          // 既存の終端と同じく、元の枠を外す前に終端候補と解放義務を耐久化する。
          // 解放確認までは利用側へ終端を表示しない。
          if (saved.interruption.phase !== "release_ready")
            save({
              ...settleRecoveredWorkAttempt(saved, "interrupted"),
              interruption: { ...saved.interruption, phase: "release_ready" },
            });
          if (!sameOwnerStore() || !technicalComplete())
            return "unconfirmed" as const;
          const { name, observation } = observeWorkDispatchGeneration(
            store,
            launch.workspaceId,
          );
          if (
            observation.status === "unconfirmed" ||
            (observation.status === "present" &&
              observation.generation !== launch.launchGeneration)
          )
            return "unconfirmed" as const;
          if (
            observation.status === "present" &&
            observation.generation === launch.launchGeneration &&
            releaseRetainedLockGeneration(
              {
                directory: store.lockDirectory,
                name,
                identity: workLockIdentity(store.binding, name),
              },
              launch.launchGeneration,
              dispatch.file,
              dispatch.directory,
              sameOwnerStore,
            ) !== "released"
          )
            return "unconfirmed" as const;
          const dispatchIsAbsent = () =>
            observeWorkDispatchGeneration(store, launch.workspaceId, {
              ...dispatch,
              generation: launch.launchGeneration,
            }).observation.status === "missing";
          const mayRecordCompletion = () =>
            sameOwnerStore() && technicalComplete() && dispatchIsAbsent();
          if (!saved || !mayRecordCompletion()) return "unconfirmed" as const;
          if (
            saved.launchHostOperation &&
            (!saved.launchDockerStages ||
              !cleanup ||
              !recordInterruptedTechnicalCompletion(
                pass.directory,
                store.binding,
                launch,
                saved.launchHostOperation,
                saved.launchDockerStages,
                { generation, recoveryId: cleanup.recoveryId },
                mayRecordCompletion,
              ))
          )
            return "unconfirmed" as const;
          save(
            { ...saved, interruption: { generation, phase: "settled" } },
            saved.launchHostOperation ? sameOwnerStore : mayRecordCompletion,
          );
          return "interrupted" as const;
        },
      );
    // 担当のCASは、通常解放・引継ぎ・回収側の解放と同じ順序で直列化する。
    const guarded =
      interrupted || prepareResources || publicationPending
        ? withWorkScope(
            store,
            scopeName("technical-lock", `${launch.taskId}.${launch.attemptId}`),
            (held) => (held() ? underOwner(held) : null),
          )
        : undefined;
    const result = guarded
      ? guarded.status === "done" && guarded.value.status === "returned"
        ? guarded.value.value
        : null
      : underOwner();
    if (result?.status !== "done" || result.value.status !== "returned")
      return "unconfirmed";
    const outcome = result.value.value;
    if (typeof outcome === "string") return outcome;
    const queued = outcome.removeQueue();
    if (queued.status === "busy") return "recovering";
    if (
      queued.status !== "done" ||
      queued.value.status !== "returned" ||
      !queued.value.value
    )
      return "unconfirmed";
    return reconcileInterruptedWorkLaunch(
      pass,
      launch,
      false,
      cleanup,
      prepareResources,
      true,
    );
  } catch {
    return "unconfirmed";
  }
}
