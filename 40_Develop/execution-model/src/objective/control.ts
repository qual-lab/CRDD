/**
 * Objectiveの調停の停止・再開・前進・終了を扱う。
 * @responsibility 現在の調停と認可、元の短期排他を照合し、調停の更新と不明時の保全を結び付ける。
 * @trace ARCH-000008
 * @boundary 試行の実行・外部資源の停止は発行しない。
 */

import type { LockReference } from "@qual-lab/crdd-lock";
import type { WorkRequester } from "../attempt/types.ts";
import { captureWorkRequester } from "../attempt/validation.ts";
import {
  captureWorkWriteRecovery,
  observeDisclosableWorkRecovery,
  type ObjectiveControlPublication,
} from "../recovery/work-write.ts";
import {
  bindWorkRecordAccess,
  type WorkRecordAccess,
  withWorkRecordWrite,
} from "../store/access.ts";
import { absent, trackWorkPublication } from "../store/codec.ts";
import { isWorkspaceId, usableRecordId } from "../store/layout.ts";
import {
  acquireWorkOwnerLock,
  finishWorkLock,
  isWorkLockContention,
  observeWorkDefinitionRepository,
  scopeName,
  withWorkScope,
  type WorkRecordAuthority,
} from "../store/lock.ts";
import { observeWorkRecords } from "../store/observation.ts";
import { blocked, busy, done, unconfirmed } from "../store/outcome.ts";
import { isResourceId } from "../store/value.ts";
import { observeWorkStore } from "../workspace/crud.ts";
import { type QueueItem, sameWorkItem } from "../workspace/identity.ts";
import {
  advanceWorkObjective,
  endWorkObjective,
  observeWorkCoordinationProgress,
  readWorkObjectiveResumeTarget,
  resumeWorkObjective,
  type WorkAttemptCompletion,
} from "./coordination.ts";
import { cancelUnpublishedWorkMember } from "./member-creation.ts";
import {
  loadObjective,
  type ObjectiveCoordination,
  type WorkObjectivePauseReason,
  withoutPauseReason,
} from "./record.ts";

type Store = ReturnType<typeof observeWorkStore>;
type ObjectiveStep = (
  store: Store,
  coordination: ObjectiveCoordination,
  check: () => boolean,
  onEnd: (publication: ObjectiveControlPublication) => void,
) => ReturnType<typeof advanceWorkObjective>;

const denied = { status: "blocked", reason: "not_authorized" } as const;
const unavailable = {
  status: "blocked",
  reason: "storage_unavailable",
} as const;
const hidden: Readonly<{ status: "unconfirmed"; recoveryId?: never }> = {
  status: "unconfirmed",
};
const invalid = { status: "blocked", reason: "invalid_input" } as const;

/**
 * 同じObjectiveの調停状態だけを操作する。Taskの取消や起動は発行しない。
 * `lapsed` は取り出し役だけが使う。評価時と同じ調停・開始者の実行中のObjectiveだけを、理由付きで一時停止にする。
 * @trace ARCH-000008
 */
export function setAuthorizedWorkObjectivePaused(
  access: unknown,
  objectiveId: string,
  pause: boolean,
  lapsed?: Readonly<{
    reason: WorkObjectivePauseReason;
    coordination: ObjectiveCoordination;
    requester: WorkRequester;
    /** 評価時に後続を作る根拠とした末尾の試行。ロック内で同じ末尾の場合だけ一時停止する。 */
    tail: QueueItem;
  }>,
) {
  const authority = observeWorkDefinitionRepository(access);
  if (!authority) return denied;
  if (
    !usableRecordId(objectiveId) ||
    typeof pause !== "boolean" ||
    (lapsed !== undefined &&
      (!pause ||
        lapsed.reason !== "start_authorization_lapsed" ||
        !captureWorkRequester(lapsed.requester) ||
        !usableRecordId(lapsed.tail?.taskId) ||
        !isResourceId(lapsed.tail?.attemptId)))
  )
    return { status: "blocked", reason: "invalid_input" } as const;
  const preserve = captureWorkWriteRecovery(authority);
  return withWorkRecordWrite(
    authority,
    observeWorkRecords,
    (store, recordAccess) => {
      const result = updateWorkObjectivePause(
        store,
        objectiveId,
        pause,
        recordAccess.effect,
        lapsed?.coordination,
        lapsed && {
          reason: lapsed.reason,
          requester: lapsed.requester,
          tail: lapsed.tail,
        },
      );
      const publication =
        result.status === "done" || result.status === "unconfirmed"
          ? result.value.publication
          : undefined;
      const source = {
        kind: "objective-control",
        objectiveId,
        ...(publication && { publication }),
      } as const;
      if (result.status === "unconfirmed") {
        const recovery =
          publication || result.retained.locks.length
            ? preserve?.(result.retained, source)
            : undefined;
        const observed = observeDisclosableWorkRecovery(
          recovery,
          () => recordAccess.disclose() === "allowed",
        );
        if (observed.status === "hidden") return hidden;
        return {
          status: "unconfirmed",
          reason: result.reason,
          ...(observed.status === "current" && { recoveryId: observed.id }),
        } as const;
      }
      const disclosure = recordAccess.disclose();
      if (disclosure === "allowed")
        return result.status === "done"
          ? ({
              status: "saved",
              state: result.value.state,
              coordination: result.value.coordination,
            } as const)
          : ({ status: "blocked", reason: result.reason } as const);
      if (!publication)
        return disclosure === "not_authorized" ? denied : unavailable;
      preserve?.({ locks: [], publication: "confirmed" }, source);
      return { status: "unconfirmed" } as const;
    },
  );
}

/** 調停の継続を現在認可と元の保存実体に結び付ける。 @trace ARCH-000008 */
export function advanceAuthorizedWorkObjective(
  access: unknown,
  input: ObjectiveCoordination,
  completion: WorkAttemptCompletion,
) {
  const previous = { ...completion };
  const target = copyCoordination(input);
  const authority = observeWorkDefinitionRepository(access);
  if (!authority) return denied;
  if (!validWorkItem(previous) || !isResourceId(previous.launchGeneration))
    return invalid;
  return writeObjectiveStep(
    authority,
    target,
    previous,
    (store, coordination, check, onEnd) =>
      advanceWorkObjective(store, coordination, previous, check, onEnd),
  );
}

/** 実行中の試行を止めず、終端済みの元調停だけ明示終了する。 @trace ARCH-000008 */
export function endAuthorizedWorkObjective(
  access: unknown,
  objectiveId: string,
) {
  const authority = observeWorkDefinitionRepository(access);
  if (!authority) return denied;
  if (!usableRecordId(objectiveId))
    return { status: "blocked", reason: "invalid_input" } as const;
  const preserve = captureWorkWriteRecovery(authority);
  return withWorkRecordWrite(
    authority,
    observeWorkRecords,
    (records, recordAccess) => {
      const file = records.objectiveFile(objectiveId);
      const unchanged = recordAccess.cleanup;
      let target:
        | { store: Store; coordination: ObjectiveCoordination }
        | undefined;
      try {
        if (!unchanged()) return unavailable;
        const objective = absent(file)
          ? null
          : loadObjective(file, objectiveId).objective;
        if (objective && objective.state !== "idle") {
          const { workspaceId, first } = objective;
          // 下見の最後の認可より前に子Workspaceまで固定する。
          target = {
            store: observeWorkStore(authority.repositoryRoot, workspaceId),
            coordination: { objectiveId, workspaceId, first },
          };
        }
        if (!recordAccess.effect()) return denied;
        if (!unchanged()) return unavailable;
        if (!objective)
          return absent(file) && absent(`${file}.pending`)
            ? ({ status: "missing" } as const)
            : unavailable;
        if (!target) {
          const scope = withWorkScope(
            records,
            scopeName("objective", objectiveId),
            (live) => {
              const check = () =>
                recordAccess.effect() && unchanged() && live();
              if (!check()) return unavailable;
              cancelUnpublishedWorkMember(records, objectiveId, check);
              if (!check() || !absent(`${file}.pending`)) return unavailable;
              if (absent(file)) return { status: "missing" } as const;
              return loadObjective(file, objectiveId).objective.state === "idle"
                ? ({ status: "blocked", reason: "objective_inactive" } as const)
                : unavailable;
            },
          );
          if (scope.status === "unconfirmed") {
            const recovery = preserve?.(scope.retained, {
              kind: "objective-control",
              objectiveId,
            });
            const observed = observeDisclosableWorkRecovery(
              recovery,
              () => recordAccess.disclose() === "allowed",
            );
            return observed.status === "current"
              ? ({ status: "unconfirmed", recoveryId: observed.id } as const)
              : hidden;
          }
          const disclosure = recordAccess.disclose();
          if (disclosure !== "allowed")
            return disclosure === "not_authorized" ? denied : unavailable;
          if (scope.status === "busy")
            return { status: "blocked", reason: "work_contended" } as const;
          return scope.status === "done" && scope.value.status === "returned"
            ? scope.value.value
            : unavailable;
        }
      } catch {
        return unavailable;
      }
      const { store, coordination } = target;
      const storageIsCurrent = () =>
        recordAccess.cleanup() && storeIsCurrent(store);
      if (store.binding !== authority.repositoryBinding || !storageIsCurrent())
        return unavailable;
      return writeBoundObjectiveStep(
        preserve,
        store,
        bindWorkRecordAccess(recordAccess.effect, storageIsCurrent),
        coordination,
        undefined,
        endWorkObjective,
      );
    },
  );
}

/** 下見とGit確認をまたいで、元の調停・末尾・Workspaceだけを再開する。 @trace ARCH-000008 */
export function prepareAuthorizedWorkObjectiveResume(
  access: unknown,
  objectiveId: string,
) {
  return readWorkObjectiveResumeTarget(
    access,
    objectiveId,
    (authority, records, { coordination, previous, activeOnly }) => {
      const store = observeWorkStore(
        authority.repositoryRoot,
        coordination.workspaceId,
      );
      // Workspaceの保存先は、下見で確認した全ディレクトリを含む。
      if (
        store.binding !== authority.repositoryBinding ||
        !storeIsCurrent(records)
      )
        throw Error("objective_resume_storage_unavailable");
      const storageIsCurrent = () => storeIsCurrent(store);
      const recordAccess = bindWorkRecordAccess(
        authority.revalidate,
        storageIsCurrent,
      );
      const preserve = captureWorkWriteRecovery(authority);
      const resume = (canWrite: () => boolean, requester?: WorkRequester) => {
        if (typeof canWrite !== "function") return denied;
        const admission = recordAccess.admission();
        if (admission === "not_authorized") return denied;
        if (admission !== "allowed") return unavailable;
        return writeBoundObjectiveStep(
          preserve,
          store,
          recordAccess,
          coordination,
          undefined,
          (store, coordination, check, capture) =>
            resumeWorkObjective(
              store,
              coordination,
              previous,
              () => canWrite() === true && check(),
              capture,
              activeOnly,
              undefined,
              requester,
            ),
        );
      };
      return {
        coordination: copyCoordination(coordination),
        previous: { ...previous },
        activeOnly,
        resume,
        storageIsCurrent: recordAccess.cleanup,
      };
    },
  );
}

export function writeAuthorizedObjectiveStep(
  access: unknown,
  input: ObjectiveCoordination,
  previous: QueueItem | undefined,
  write: ObjectiveStep,
  decisionApplicationId?: string,
  bound?: Readonly<{
    store: Store;
    preserve: ReturnType<typeof captureWorkWriteRecovery>;
  }>,
) {
  const target = copyCoordination(input);
  const original = previous && { ...previous };
  const authority = observeWorkDefinitionRepository(access);
  if (!authority) return denied;
  if (original && !validWorkItem(original)) return invalid;
  return writeObjectiveStep(
    authority,
    target,
    original,
    write,
    decisionApplicationId,
    bound,
  );
}

function validWorkItem(item: QueueItem) {
  return usableRecordId(item.taskId) && isResourceId(item.attemptId);
}

function copyCoordination(input: ObjectiveCoordination) {
  return {
    objectiveId: input.objectiveId,
    workspaceId: input.workspaceId,
    first: { ...input.first },
  };
}

function writeObjectiveStep(
  authority: WorkRecordAuthority,
  target: ObjectiveCoordination,
  original: QueueItem | undefined,
  write: ObjectiveStep,
  decisionApplicationId?: string,
  bound?: Readonly<{
    store: Store;
    preserve: ReturnType<typeof captureWorkWriteRecovery>;
  }>,
) {
  if (
    !isWorkspaceId(target.workspaceId) ||
    !usableRecordId(target.objectiveId) ||
    !validWorkItem(target.first) ||
    (bound && bound.store.workspaceId !== target.workspaceId)
  )
    return invalid;
  const preserve = bound ? bound.preserve : captureWorkWriteRecovery(authority);
  return withWorkRecordWrite(
    authority,
    (root) => bound?.store ?? observeWorkStore(root, target.workspaceId),
    (store, recordAccess) =>
      writeBoundObjectiveStep(
        preserve,
        store,
        recordAccess,
        target,
        original,
        write,
        decisionApplicationId,
      ),
  );
}

function storeIsCurrent(store: Pick<Store, "check">) {
  try {
    return store.check();
  } catch {
    return false;
  }
}

function toPublicObjectiveStep(
  result: Exclude<ReturnType<ObjectiveStep>, { status: "unconfirmed" }>,
) {
  if (result.status !== "done")
    return { status: "blocked", reason: result.reason } as const;
  const value = result.value;
  if (value.kind === "queued")
    return {
      status: "queued",
      taskId: value.taskId,
      attemptId: value.attemptId,
    } as const;
  return value.kind === "ended"
    ? ({ status: "ended" } as const)
    : ({ status: "continued" } as const);
}

function writeBoundObjectiveStep(
  preserve: ReturnType<typeof captureWorkWriteRecovery>,
  store: Store,
  recordAccess: WorkRecordAccess,
  input: ObjectiveCoordination,
  previous: QueueItem | undefined,
  write: ObjectiveStep,
  decisionApplicationId?: string,
) {
  const { objectiveId, workspaceId } = input;
  const first = { ...input.first };
  const canWrite = () => recordAccess.effect() && recordAccess.cleanup();
  let publication: ObjectiveControlPublication | undefined;
  const result = write(
    store,
    { objectiveId, workspaceId, first },
    canWrite,
    (end) => {
      publication = end;
    },
  );
  const objectiveControl = publication
    ? ({ kind: "objective-control", objectiveId, publication } as const)
    : undefined;
  if (result.status !== "unconfirmed") {
    const disclosure = recordAccess.disclose();
    if (disclosure === "allowed") return toPublicObjectiveStep(result);
    if (result.status !== "done")
      return disclosure === "not_authorized" ? denied : unavailable;
    if (result.value.kind !== "queued") {
      if (objectiveControl)
        preserve?.({ locks: [], publication: "confirmed" }, objectiveControl);
    } else {
      const { taskId, attemptId } = result.value;
      preserve?.(
        { locks: [], publication: "confirmed" },
        {
          kind: "attempt",
          taskId,
          attemptId,
          workspaceId,
          ...(objectiveControl && { objectiveControl }),
          ...(!objectiveControl && { objectiveId }),
          ...(decisionApplicationId && { decisionApplicationId }),
        },
      );
    }
    return hidden;
  }
  const item =
    result.retained.item ??
    (objectiveControl && !decisionApplicationId ? undefined : previous);
  const recovery = preserve?.(
    result.retained,
    item
      ? {
          kind: "attempt",
          taskId: item.taskId,
          attemptId: item.attemptId,
          workspaceId,
          ...(objectiveControl && { objectiveControl }),
          ...(!objectiveControl && { objectiveId }),
          ...(decisionApplicationId && { decisionApplicationId }),
        }
      : (objectiveControl ?? {
          kind: "objective-control",
          objectiveId,
          workspaceId,
        }),
  );
  const observed = observeDisclosableWorkRecovery(
    recovery,
    () => recordAccess.disclose() === "allowed",
  );
  return observed.status !== "hidden"
    ? ({
        status: "unconfirmed",
        reason: result.reason,
        ...(observed.status === "current" && { recoveryId: observed.id }),
      } as const)
    : hidden;
}

/** 調停の状態だけを現在認可の短期ロック内で切り替える。 @trace ARCH-000008 */
export function updateWorkObjectivePause(
  store: ReturnType<typeof observeWorkRecords>,
  objectiveId: string,
  pause: boolean,
  revalidate: () => boolean,
  expected?: ObjectiveCoordination,
  lapsed?: Readonly<{
    reason: WorkObjectivePauseReason;
    requester: WorkRequester;
    tail: QueueItem;
  }>,
) {
  if (
    !usableRecordId(objectiveId) ||
    (expected &&
      (expected.objectiveId !== objectiveId ||
        !isWorkspaceId(expected.workspaceId) ||
        !usableRecordId(expected.first.taskId) ||
        !isResourceId(expected.first.attemptId)))
  )
    return blocked("invalid_input");
  const write = trackWorkPublication();
  let publication: ObjectiveControlPublication | undefined;
  let unreleased: LockReference | undefined;
  const uncertainty = (
    reason: "lock_unconfirmed" | "publication_unconfirmed",
    reference?: LockReference | null,
  ) =>
    unconfirmed(
      reason,
      {
        locks: reference ? [reference] : [],
        publication: write.state,
      },
      { publication },
    );
  try {
    if (!revalidate() || !store.check()) return blocked("not_authorized");
    const acquired = acquireWorkOwnerLock(store, objectiveId, objectiveId);
    if (acquired.status !== "acquired")
      return isWorkLockContention(acquired)
        ? busy("work_contended")
        : uncertainty("lock_unconfirmed", acquired.reference);
    const { lock } = acquired;
    const state = pause ? "paused" : "running";
    let coordination: ObjectiveCoordination | undefined;
    let missing = false;
    let reviewWaiting = false;
    let requesterChanged = false;
    let released = false;
    try {
      const check = () => revalidate() && store.check() && lock.assertLive();
      cancelUnpublishedWorkMember(store, objectiveId, check);
      const file = store.objectiveFile(objectiveId);
      if (!check() || !absent(`${file}.pending`))
        throw new Error("objective_pause_unconfirmed");
      if (absent(file)) missing = true;
      else {
        const { objective, bytes } = loadObjective(file, objectiveId);
        if (
          (objective.state === "running" || objective.state === "paused") &&
          (!expected ||
            (objective.workspaceId === expected.workspaceId &&
              sameWorkItem(objective.first, expected.first)))
        ) {
          coordination = {
            objectiveId,
            workspaceId: objective.workspaceId,
            first: objective.first,
          };
          const progress = observeWorkCoordinationProgress(store, objective);
          const latest = progress.latest.attempt;
          // 失効による一時停止は、評価時と同じ開始者・同じ末尾の実行中のObjectiveだけに限る。
          const lapsedApplies =
            !lapsed ||
            (objective.state === "running" &&
              JSON.stringify(objective.requester) ===
                JSON.stringify(lapsed.requester) &&
              progress.latest.taskId === lapsed.tail.taskId &&
              latest.id === lapsed.tail.attemptId);
          if (
            (latest.reviewResume && !latest.reviewResume.ready) ||
            (!pause && objective.state === "paused" && latest.reviewWait)
          ) {
            reviewWaiting = true;
          } else if (!lapsedApplies) {
            requesterChanged = true;
          } else if (objective.state !== state) {
            publication = {
              workspaceId: objective.workspaceId,
              first: objective.first,
              state,
              generation: lock.reference.generation,
            };
            write.write(
              file,
              bytes,
              {
                ...withoutPauseReason(objective),
                state,
                ...(lapsed && { pauseReason: lapsed.reason }),
              },
              check,
            );
          }
        }
      }
    } finally {
      released = finishWorkLock(lock).status === "released";
      if (!released) unreleased = lock.reference;
    }
    if (!released) return uncertainty("lock_unconfirmed", lock.reference);
    if (!revalidate())
      return publication
        ? uncertainty("publication_unconfirmed")
        : blocked("not_authorized");
    if (!store.check())
      return publication
        ? uncertainty("publication_unconfirmed")
        : blocked("storage_unavailable");
    if (missing) return blocked("objective_missing");
    if (reviewWaiting) return blocked("attempt_not_retryable");
    // 評価後に別の利用者が継続した場合は、期待した調停と同じく対象外として何もしない。
    if (requesterChanged) return blocked("objective_not_owner");
    return coordination
      ? done({ state, coordination, publication })
      : blocked("objective_not_owner");
  } catch {
    if (unreleased) return uncertainty("lock_unconfirmed", unreleased);
    return publication
      ? uncertainty("publication_unconfirmed")
      : blocked("storage_unavailable");
  }
}
