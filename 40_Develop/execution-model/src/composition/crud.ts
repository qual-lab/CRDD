/**
 * 実行Stateの完成操作・複数モデルの同版取得と共通保存接続を提供する。
 * @responsibility 共通保存処理へ接続し、既存の排他・改訂検査・通知順序を維持する。
 * @trace ARCH-000008
 */

import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { types } from "node:util";
import type {
  ExecutionOperationRecord,
  RecoveryReadRequest,
} from "../attempt/types.ts";
import {
  createDockerRestartRequestId,
  parseDockerTaskRecoveryId,
} from "../attempt/validation.ts";
import {
  hasQueueClosureBlocker,
  validateDecisionRetirement,
  validateDecisionSnapshotTransition,
} from "../decision/validation.ts";
import {
  hashExecutionEntityDefinition,
  prepareExecutionDefinitionChange,
} from "../objective/transition.ts";
import { hashExecutionProjectDefinition } from "../objective/validation.ts";
import type {
  HistoryRepositoryInput,
  StorageRootInput,
  SnapshotOwner,
  StorageOwner,
  StoreResult,
} from "../storage/lock.ts";
import {
  acquireSnapshotPilotLock,
  acquireStorageOwnerForRepository,
  observeExecutionStorageRepository,
  blocked,
  completed,
  isLiveSnapshotOwner,
  isLiveStorageOwner,
  observeExecutionContentRepository,
  observeExecutionRecoveryRepository,
  observeOperationRepository,
  readStorageOwnerBinding,
} from "../storage/lock.ts";
import type { StorageRepository } from "../storage/store.ts";
import {
  captureStateVersionEvidence,
  publishRecoveryState,
  publishStateOwned,
  publishPreparedTaskStateOwned,
  writeStateSnapshot,
  assertAreaUnchanged,
  assertDirectory,
  assertExecutionStateInitializationBoundary,
  createExecutionDataArea,
  ExecutionStorageBlockedError,
  ensurePhysicalExecutionDataArea,
  inspectDecisionHistorySettlement,
  inspectHistorySettlement,
  leaseAcquisitionFootprintAbsent,
  observeArea,
  pathConfirmedAbsent,
  readSnapshot,
  readSnapshotOwned,
  readStateSnapshot,
  readStorageSnapshotOwned,
} from "../storage/store.ts";
import type {
  ProjectQueueEntry,
  ProjectTaskResultFact,
  SingleTaskRecord,
} from "../task/types.ts";
import {
  captureTaskExecutionUpdate,
  observeTaskStartCandidates,
  prepareTaskExecutionUpdate,
} from "../task/transition.ts";
import type { ResultRecord } from "../workspace/types.ts";
import {
  encodeStateValue,
  hashStateText,
  isSha256Hex,
  isStateObject,
  leaseIdentity,
  leaseScopeAvailable,
  snapshotStateRecord,
  validId,
} from "./validation.ts";
import type {
  ExecutionContentViews,
  ExecutionDefinitionValues,
  ExecutionModelAccess,
  ExecutionModelReadResult,
  ExecutionModelSaveResult,
  ProjectExecutionState,
  Snapshot,
  SnapshotObservations,
} from "./types.ts";
import type { LeaseEvidenceEnvelope } from "../lease/types.ts";
import { PROJECT_SNAPSHOT_SCHEMA } from "./types.ts";
import {
  decodeStateSnapshot,
  EXECUTION_STATE_SCHEMA,
  prepareAuthenticationUnknownClosureSnapshot,
  prepareUnifiedTaskSections,
  projectCurrentState,
  projectTaskSnapshot,
  snapshotRequestMatches,
  validSnapshot,
} from "./transition.ts";
/**
 * Coordinatorの現在状態・Queue・Leaseを単一Snapshotへ保存する。
 *
 * @responsibility 要求結合、保存比較交換、排他意図・根拠、終了整理と再入場を同じ保存Ownerへ結合する。
 * @trace ARCH-000004
 */

/**
 * 同じ短期保存Ownerへ現在観測を束縛する。
 * @responsibility Lease不存在と履歴確定を元の判定位置で同期観測できる形にする。
 * @trace ARCH-000004
 * @input owner: 取得済みの短期保存Owner。
 * @returns 固定Schema・Process IDと同じRoot／Ownerを使う二つの同期観測。
 * @precondition 呼出し側は同じ短期Lockを保持する。
 * @postcondition 観測結果を先取り又はキャッシュしない。
 * @effect 構築自体はI/Oなし。返す操作は呼出し時に実Lease又は履歴を読み取る。
 * @failure 観測失敗・例外は元の観測関数のまま搬送する。
 * @invariant 未知を不存在へ変換せず、保存条件を変更しない。
 * @boundary 単一Writerと区画間の状態判断。
 * @security 外部入力のSchema・Process IDを期待値に採用しない。
 * @concurrency 同じ短期Owner内だけで使用し、Root公開APIへ追加しない。
 */
export function observeSnapshotObligations(
  owner: SnapshotOwner,
): SnapshotObservations {
  return {
    schema: PROJECT_SNAPSHOT_SCHEMA,
    processId: process.pid,
    leaseResourcesAbsent: (identity) =>
      observeSnapshotLeaseResources(owner.repositoryRoot, identity).absent,
    workspaceManagementAbsent: (binding, workspaceId) =>
      workspaceManagementResourcesAbsent(
        owner.repositoryRoot,
        binding,
        workspaceId,
      ),
    historySettlement: (row) => inspectHistorySettlement(owner, row),
    decisionHistorySettlement: (decision) =>
      inspectDecisionHistorySettlement(owner, decision),
  };
}

/**
 * 清掃済みの保存領域を新版の現在状態として初期化する。
 * @responsibility 真正不存在だけを同じ保存Ownerで初期化する。
 * @trace ARCH-000004
 * @input workingDirectory: 検証対象Root、binding: Repository結合、prepareDirectory: 初回だけ呼ぶ同期準備。
 * @returns 初期化の確定結果、または保全停止。
 * @precondition 旧記録の清掃はフロントAIが完了し、準備処理を省略する場合は利用側が領域の準備を済ませている。
 * @postcondition 同時初期化でも先行する同じ結合の状態を上書きしない。
 * @effect 真正不存在のときだけ利用側の準備を実行し、新品領域にstate.jsonを作成する。
 * @failure 旧記録、履歴、pending、破損、観測不能は初期化しない。
 * @invariant QueryやRequest受付による暗黙初期化を行わない。
 * @boundary Repository-localの切替と現在状態。
 * @security 候補、認証、保護Decision、Evidenceを削除しない。
 * @concurrency 同Rootの短期Ownerで検査と保存を直列化する。
 */
export function initializeExecutionStore(
  workingDirectory: StorageRootInput,
  binding: string,
  prepareDirectory?: () => boolean,
): StoreResult<null> {
  if (typeof workingDirectory !== "object" || workingDirectory === null)
    return blocked("coordinator_repository_root_invalid");
  if (!validId(binding)) return blocked("coordinator_snapshot_input_invalid");
  const acquired = acquireSnapshotPilotLock(workingDirectory);
  if (acquired.status !== "completed") return acquired;
  const owner = acquired.value;
  let result: StoreResult<null>;
  let boundaryError: ExecutionStorageBlockedError | null = null;
  try {
    result = initializeExecutionSnapshotOwned(owner, binding, prepareDirectory);
  } catch (error) {
    if (error instanceof ExecutionStorageBlockedError) boundaryError = error;
    result = blocked("coordinator_snapshot_initialization_unconfirmed", true);
  }
  const released = owner.release();
  if (boundaryError) {
    if (!released)
      boundaryError.cause = "coordinator_snapshot_lock_release_unconfirmed";
    throw boundaryError;
  }
  if (!released)
    return blocked("coordinator_snapshot_lock_release_unconfirmed", true);
  return result;
}

/**
 * 統合保存上のProject状態だけを同じ排他内で更新する。
 * @responsibility 既存State世代の比較と他区画の保全を接続する。
 * @trace ARCH-000004
 * @input workingDirectory、binding、有限Task更新要求、expectedGenerationと任意の受付相関。
 * @returns 保存済みProject状態、または記録を保全した停止。
 * @precondition 全入力を照合したSnapshotが既に存在する。
 * @postcondition Snapshot改訂とState世代を別々に検証し、解放確認後に成功する。
 * @effect 統合state.jsonと固定pendingだけを更新する。
 * @failure 入力不正、不存在、世代競合、pendingまたは保存不明で停止する。
 * @invariant 未委譲停止だけは元Taskと現在Owner付きQueueを同版で更新し、他の区画を変更しない。
 * @boundary 管理Taskの有限要求から既存の統合保存への境界。
 * @security 旧形式Fallback、初期化、Authority発行と旧記録削除を行わない。
 * @concurrency 読取り・比較・保存まで一つの短期Ownerを保持し外部待機しない。
 */
export function writeSnapshotState(
  workingDirectory: StorageRootInput,
  binding: string,
  request: import("../task/types.ts").TaskExecutionUpdate,
  expectedGeneration: number,
  intake?: Readonly<{
    operation: "start" | "resume";
    queueId: string;
    requestHash: string;
    projectId: string;
    milestoneId: string;
    leaseAccess?: Parameters<
      typeof import("../task/crud.ts").prepareQueueOperationUpdate
    >[6];
  }>,
): StoreResult<ProjectExecutionState> &
  Readonly<{
    taskUpdateTaskIds?: readonly string[];
    deferredQueue?: ProjectQueueEntry;
  }> {
  let taskUpdate: typeof request;
  try {
    if (
      !validId(binding) ||
      !Number.isSafeInteger(expectedGeneration) ||
      expectedGeneration < 0
    )
      throw new Error("snapshot_state_input_invalid");
    const captured = captureTaskExecutionUpdate(request);
    if (!captured) throw new Error("snapshot_state_input_invalid");
    taskUpdate = captured;
  } catch {
    return blocked("coordinator_state_generation_mismatch");
  }
  const taskResultFacts: readonly ProjectTaskResultFact[] =
    taskUpdate.kind === "task_settle_before_effect" ||
    taskUpdate.kind === "task_settle"
      ? [
          {
            taskId: taskUpdate.taskId,
            attemptId: taskUpdate.attemptId,
            operationId: taskUpdate.operationId,
            recoveryUnresolved:
              taskUpdate.kind === "task_settle"
                ? taskUpdate.resultUnresolved
                : taskUpdate.recoveryUnresolved,
          },
        ]
      : [];
  const acquired = acquireSnapshotPilotLock(workingDirectory);
  if (acquired.status !== "completed") return acquired;
  const lock = acquired.value;
  let outcome: StoreResult<ProjectExecutionState>;
  let taskUpdateTaskIds: readonly string[] | null = null;
  let deferredQueue: ProjectQueueEntry | undefined;
  let boundaryError: ExecutionStorageBlockedError | null = null;
  try {
    const source = readStorageSnapshotOwned(lock, true);
    const observed = readSnapshotOwned(lock, binding, true, source);
    if (observed.status !== "completed") outcome = blocked(observed.reason);
    else if (observed.value === null)
      outcome = blocked("coordinator_snapshot_absent");
    else {
      const current = observed.value;
      if (
        intake &&
        (!snapshotRequestMatches(current, intake) ||
          intake.projectId !== taskUpdate.projectId)
      )
        outcome = blocked("coordinator_queue_identity_conflict");
      else {
        const previous = current.projects.find(
          (item) =>
            item.projectId === taskUpdate.projectId &&
            (item.queueId === undefined || item.queueId === intake?.queueId),
        );
        const deferral =
          taskUpdate.kind === "task_defer_before_effect" ? taskUpdate : null;
        const runningQueue =
          deferral && intake
            ? current.queueEntries.find(
                (queue) =>
                  queue.queueId === intake.queueId &&
                  !queue.singleTask &&
                  queue.state === "running" &&
                  queue.generation === deferral.queueGeneration &&
                  queue.ownerGeneration === deferral.ownerGeneration &&
                  current.leaseIntents.some(
                    (intent) =>
                      intent.queueId === queue.queueId &&
                      intent.projectId === queue.projectId &&
                      intent.ownerGeneration === deferral.ownerGeneration &&
                      intent.kind === "project-operation" &&
                      intent.phase === "lock_owned",
                  ),
              )
            : undefined;
        const leaseAccess =
          deferral && runningQueue ? intake?.leaseAccess : undefined;
        const activeLease = leaseAccess?.borrowActiveLease();
        if (
          deferral &&
          (!runningQueue ||
            previous?.queueId !== runningQueue.queueId ||
            activeLease?.kind !== "project-operation" ||
            activeLease.repositoryRoot !== lock.repositoryRoot ||
            activeLease.repositoryBindingId !== binding ||
            activeLease.projectId !== runningQueue.projectId ||
            activeLease.queueId !== runningQueue.queueId ||
            activeLease.ownerGeneration !== deferral.ownerGeneration ||
            leaseAccess?.isActiveLeaseObserved() !== true)
        )
          outcome = blocked("coordinator_queue_owner_mismatch", true);
        else if (!previous)
          outcome = blocked("coordinator_state_generation_conflict");
        else {
          const prepared = prepareTaskExecutionUpdate(
            previous,
            expectedGeneration,
            taskUpdate,
          );
          if (prepared.status !== "completed")
            outcome = blocked(prepared.reason);
          else {
            const state = prepared.state;
            taskUpdateTaskIds = prepared.taskIds;
            const facts = taskResultFacts.map((fact) => ({
              ...fact,
              projectId: state.projectId,
              ...(state.queueId === undefined
                ? {}
                : { queueId: state.queueId }),
            }));
            if (
              previous.generation === expectedGeneration + 1 &&
              encodeStateValue(previous) === encodeStateValue(state)
            ) {
              const saved = writeSnapshotOwned(
                lock,
                binding,
                encodeStateValue(current),
                current.snapshotRevision - 1,
                facts,
              );
              outcome =
                saved.status === "completed"
                  ? completed("coordinator_state_durable", previous)
                  : saved;
            } else if (previous.generation !== expectedGeneration)
              outcome = blocked("coordinator_state_generation_conflict");
            else {
              const parked =
                runningQueue && deferral
                  ? {
                      ...runningQueue,
                      state: "preparation_blocked" as const,
                      generation: runningQueue.generation + 1,
                      resumeCondition: deferral.reason,
                      resultReference: null,
                    }
                  : undefined;
              const saved = writeSnapshotOwned(
                lock,
                binding,
                encodeStateValue({
                  ...current,
                  snapshotRevision: current.snapshotRevision + 1,
                  projects: current.projects.map((item) =>
                    item === previous ? state : item,
                  ),
                  queueEntries: parked
                    ? current.queueEntries.map((entry) =>
                        entry === runningQueue ? parked : entry,
                      )
                    : current.queueEntries,
                }),
                current.snapshotRevision,
                facts,
                undefined,
                source,
              );
              outcome =
                saved.status === "completed"
                  ? completed("coordinator_state_durable", state)
                  : saved;
              if (saved.status === "completed") deferredQueue = parked;
            }
          }
        }
      }
    }
  } catch (error) {
    if (error instanceof ExecutionStorageBlockedError) boundaryError = error;
    outcome = blocked("coordinator_state_observation_unknown");
  }
  const released = lock.release();
  if (boundaryError) {
    if (!released)
      boundaryError.cause = "coordinator_snapshot_lock_release_unconfirmed";
    throw boundaryError;
  }
  if (!released)
    return blocked("coordinator_snapshot_lock_release_unconfirmed", true);
  return outcome.status === "completed" && taskUpdateTaskIds !== null
    ? Object.freeze({
        ...outcome,
        taskUpdateTaskIds: Object.freeze([...taskUpdateTaskIds]),
        ...(deferredQueue ? { deferredQueue } : {}),
      })
    : outcome;
}

/**
 * 同じ排他Owner内で保存と中断再入場を処置する。
 * @responsibility 操作固有の更新から同じOwnerの保存確定へ接続する。
 * @trace ARCH-000004
 * @input lock: 取得済みOwner、binding、payloadJson、expectedRevision。
 * @returns 保存結果または記録を保全した停止。
 * @precondition 呼出し側が短期排他を取得し解放を担当する。
 * @postcondition 現在File読戻しとpending不存在を確認した時だけ保存成功。
 * @effect pending・現在Fileの保存を行う。
 * @failure Root・世代・記録・保存・観測の不明時は保全停止する。
 * @invariant 自己再取得せず、既存の遷移検査を維持する。
 * @boundary 排他Owner内の保存更新。
 * @security 旧Writerの自動切替や記録削除を発行しない。
 * @concurrency 外部待機を行わず短期排他の保持範囲で保存する。
 */
export function writeSnapshotOwned(
  lock: SnapshotOwner,
  binding: string,
  payloadJson: string,
  expectedRevision: number,
  resultFacts: unknown = [],
  prepareDirectory?: () => boolean,
  source?: ReturnType<typeof readStorageSnapshotOwned>,
): StoreResult<Snapshot> {
  try {
    if (
      !isLiveSnapshotOwner(lock) ||
      !validId(binding) ||
      typeof payloadJson !== "string" ||
      !Number.isSafeInteger(expectedRevision) ||
      expectedRevision < 0
    )
      return blocked("coordinator_snapshot_input_invalid");
    const payload: unknown = JSON.parse(payloadJson);
    if (
      !validSnapshot(payload, binding, lock.repositoryRootHash) ||
      payload.snapshotRevision !== expectedRevision + 1
    )
      return blocked("coordinator_snapshot_input_invalid");
    const observed = source ?? readStorageSnapshotOwned(lock, true);
    let current: Snapshot | null = null;
    if (observed.status === "completed" && observed.value) {
      current = projectTaskSnapshot(observed.value, lock.repositoryRootHash);
      if (current && current.repositoryBindingId !== binding)
        return blocked("coordinator_snapshot_binding_invalid", true);
      if (
        observed.value.snapshot.revision !== expectedRevision &&
        !(
          current &&
          current.snapshotRevision === payload.snapshotRevision &&
          encodeStateValue(current) === encodeStateValue(payload)
        )
      )
        return blocked("coordinator_snapshot_revision_conflict");
    } else if (observed.reason !== "coordinator_state_uninitialized")
      return blocked(observed.reason, true);
    if (current && encodeStateValue(current) !== encodeStateValue(payload))
      assertSnapshotTransition(
        current,
        payload,
        observeSnapshotObligations(lock),
      );
    if (
      !current &&
      !Object.values(payload)
        .filter(Array.isArray)
        .every((values) => values.length === 0)
    )
      return blocked("coordinator_snapshot_initialization_required");
    const saved = writeStorageTaskSnapshotOwned(
      lock,
      payload,
      expectedRevision,
      resultFacts,
      prepareDirectory,
      observed.status === "completed" &&
        observed.value?.snapshot.revision === expectedRevision
        ? observed.value
        : undefined,
    );
    return saved.status === "completed" && saved.value
      ? completed("coordinator_snapshot_durable", saved.value)
      : blocked(saved.reason, saved.filesystemEffectIssued);
  } catch (error) {
    if (error instanceof ExecutionStorageBlockedError) throw error;
    return blocked("coordinator_snapshot_invalid_or_unconfirmed", true);
  }
}

/**
 * 保存操作の読取り・値更新・確定を一つのOwnerへ閉じる。
 * @responsibility 内部の同期処置だけを同じ短期排他へ接続する。
 * @trace ARCH-000004
 * @input workingDirectory、binding、Module内部の同期操作。
 * @returns 操作値、または元の停止結果。
 * @precondition 初期Snapshotは別途確定済み、または初回作成の入力が照合済み。
 * @postcondition 保存・解放確認後だけ成功し、変更しない読取りは保存しない。
 * @effect 初回作成は真正不存在からだけ初期化し、操作が変更を返した場合に固定Snapshotを保存する。
 * @failure 操作例外、保存停止、解放未確認を停止へ戻す。
 * @invariant 外部公開callback、非同期待機と旧形式Fallbackを持たない。
 * @boundary 保存Module内部の操作とFilesystem。
 * @security Ownerを呼出し側へ公開せず、Authorityを新規発行しない。
 * @concurrency 一回取得し、全処置結果から一回の解放確認へ戻す。
 */
export function withSnapshotOperation<T>(
  workingDirectory: StorageRootInput | HistoryRepositoryInput,
  binding: string,
  operation: (
    current: Snapshot,
    owner: SnapshotOwner,
  ) => StoreResult<Readonly<{ next: Snapshot | null; value: T }>>,
  mode:
    | false
    | "history"
    | "workspace-metadata"
    | Readonly<{ prepareDirectory: (() => boolean) | undefined }> = false,
): StoreResult<T> {
  if (typeof workingDirectory !== "object" || workingDirectory === null)
    return blocked("coordinator_repository_root_invalid");
  if (!validId(binding)) return blocked("coordinator_snapshot_input_invalid");
  const metadataOnly = mode === "workspace-metadata";
  const repository = metadataOnly
    ? observeExecutionStorageRepository(workingDirectory, undefined, true)
    : null;
  if (metadataOnly && !repository)
    return blocked("coordinator_state_owner_invalid");
  const acquired = repository
    ? acquireStorageOwnerForRepository(repository, true)
    : acquireSnapshotPilotLock(workingDirectory);
  if (acquired.status !== "completed") return acquired;
  const owner = acquired.value;
  let result: StoreResult<T>;
  let boundaryError: ExecutionStorageBlockedError | null = null;
  let initialized: StoreResult<null> | undefined;
  try {
    const readMode = mode === "history" ? "history" : false;
    let source = readStorageSnapshotOwned(owner, readMode);
    if (typeof mode === "object") {
      try {
        initialized = initializeExecutionSnapshotOwned(
          owner,
          binding,
          mode.prepareDirectory,
          source,
        );
        if (
          initialized.status === "completed" &&
          source.value?.snapshot.repositoryBindingId !== binding
        )
          source = readStorageSnapshotOwned(owner, readMode);
      } catch (error) {
        if (error instanceof ExecutionStorageBlockedError)
          boundaryError = error;
        initialized = blocked(
          "coordinator_snapshot_initialization_unconfirmed",
          true,
        );
      }
    }
    const observed =
      initialized?.status === "blocked"
        ? initialized
        : readSnapshotOwned(owner, binding, readMode, source);
    if (observed.status !== "completed") result = observed;
    else if (observed.value === null)
      result = blocked("coordinator_snapshot_absent");
    else {
      const applied = operation(observed.value, owner);
      if (applied.status !== "completed") result = applied;
      else if (applied.value.next === null)
        result = completed(applied.reason, applied.value.value);
      else {
        const saved = writeSnapshotOwned(
          owner,
          binding,
          encodeStateValue({
            ...applied.value.next,
            snapshotRevision: observed.value.snapshotRevision + 1,
          }),
          observed.value.snapshotRevision,
          [],
          undefined,
          // 履歴読取りは途中履歴を許す。通常保存の保全停止の分類を省略しない。
          mode === "history" ? undefined : source,
        );
        result =
          saved.status === "completed"
            ? completed(applied.reason, applied.value.value)
            : saved;
      }
    }
  } catch {
    result = blocked("coordinator_snapshot_operation_invalid_or_unconfirmed");
  }
  let released = false;
  try {
    released = owner.release();
  } catch {}
  if (boundaryError) {
    if (!released)
      boundaryError.cause = "coordinator_snapshot_lock_release_unconfirmed";
    throw boundaryError;
  }
  if (!released)
    return blocked("coordinator_snapshot_lock_release_unconfirmed", true);
  return result;
}

/**
 * 新版Leaseの実排他を、親の真正不存在も含めて観測する。
 * @responsibility 不存在と不正親・観測不能を区別する。
 * @trace ARCH-000004
 * @input repositoryRoot: 検証済みRoot、identity: 実排他の固定Identity。
 * @returns 実排他と取得途中Fileの不存在および、その判定直後の領域観測。
 * @precondition 呼出し側がRoot実体と対象intentを照合する。
 * @postcondition FileやDirectoryを作成せず観測結果だけを返す。
 * @effect Repository内の正規親と対象のmetadataを読む。
 * @failure alias、不正形状、読取り拒否は例外として呼出し側へ返す。
 * @invariant 親の不存在と観測不能を同一視しない。
 * @boundary Repository Rootから.crdd/lock内の短命な実排他へ。
 * @security Root外の実体へ辿らない。
 * @concurrency Rootと最後の既知親を不存在判定前に再確認する。
 */
export function observeSnapshotLeaseResources(
  repositoryRoot: string,
  identity: string,
) {
  assertDirectory(repositoryRoot);
  const boundary = observeArea(repositoryRoot, "lock");
  if (boundary.status === "not_observed") {
    return {
      absent: true,
      area: assertAreaUnchanged(repositoryRoot, "lock", boundary),
    };
  }
  const parent = boundary.directory;
  if (pathConfirmedAbsent(parent)) {
    return {
      absent: true,
      area: assertAreaUnchanged(repositoryRoot, "lock", boundary),
    };
  }
  assertDirectory(parent);
  const isAbsent = leaseAcquisitionFootprintAbsent(parent, identity, [
    path.join(parent, `coordinator.lease.${identity}.lock`),
  ]);
  assertDirectory(repositoryRoot);
  assertDirectory(parent);
  return {
    absent: isAbsent,
    area: assertAreaUnchanged(repositoryRoot, "lock", boundary),
  };
}

/** Workspace管理の物理排他を実行Leaseと別名にし、リポジトリ全体から範囲検索可能にする。 */
export function workspaceManagementIdentity(
  binding: string,
  workspaceId?: string,
) {
  const scope = `workspace-operation-${hashStateText(binding)}-`;
  return workspaceId === undefined ? scope : scope + hashStateText(workspaceId);
}

/** 短期保存排他内から、他Workspaceを含む管理ロックを不存在と判定する。 */
export function workspaceManagementResourcesAbsent(
  repositoryRoot: string,
  binding: string,
  workspaceId?: string,
) {
  if (workspaceId !== undefined)
    return observeSnapshotLeaseResources(
      repositoryRoot,
      workspaceManagementIdentity(binding, workspaceId),
    ).absent;
  assertDirectory(repositoryRoot);
  const area = observeArea(repositoryRoot, "lock");
  const absent =
    area.status === "not_observed" ||
    pathConfirmedAbsent(area.directory) ||
    !fs
      .readdirSync(area.directory)
      .some((name) =>
        name.startsWith(
          `coordinator.lease.${workspaceManagementIdentity(binding)}`,
        ),
      );
  assertAreaUnchanged(repositoryRoot, "lock", area);
  return (
    absent &&
    observeSnapshotLeaseResources(
      repositoryRoot,
      workspaceRegistrationIdentity(binding),
    ).absent
  );
}

/** Git Worktreeの共有登録を処置する狭い区間だけに用いる物理排他の名前。 */
export function workspaceRegistrationIdentity(binding: string) {
  return `worktree-registration-${hashStateText(binding)}`;
}

/**
 * 専用観測済みauth不存在候補を同じ現在Writerで一回保存する。
 * @responsibility 元版・候補・保持Ownerを私有Contextへ固定し一般保存の迂回を拒否する。
 * @trace ARCH-000008
 * @input repository、recoveryId、before、observations: 私有回収Ownerの固定値。assertOwner: 同期生存確認。
 * @returns 保存・読戻し・排他解放を個別に示す既存Writer結果。
 * @precondition 外部観測は全長期排他を保持したまま保存排他の外で完了している。
 * @postcondition 未発行・Provider成功・Task全体完了へ変換しない。
 * @effect 同じstate.jsonの専用一版だけ。Docker要求なし。
 * @failure 元版差・別候補・失効・観測欠測・Context再使用は停止する。
 * @invariant 一次失敗・元結果・他操作を保全し新Mapを追加しない。
 * @boundary 私有回収Ownerと既存の短期Writer。
 * @security Package公開入口から任意観測やContextを受け付けない。
 * @concurrency 同期保存中もRootと全長期排他を再照合し、終端でContextを破棄する。
 */
export function saveAuthenticationClosure(
  repository: StorageRepository & { operationId: string },
  recoveryId: string,
  before: Buffer,
  observations: unknown,
  assertOwner: () => boolean,
) {
  const blocked = () => writeStateSnapshot(null, null, null, null);
  if (
    !Buffer.isBuffer(before) ||
    typeof assertOwner !== "function" ||
    types.isAsyncFunction(assertOwner)
  )
    return blocked();
  try {
    if (assertOwner() !== true || !repository.revalidate()) return blocked();
    const fixedBefore = Buffer.from(before);
    const fixedObservations: unknown = JSON.parse(
      encodeStateValue(observations),
    );
    const candidate = prepareAuthenticationUnknownClosureSnapshot(
      fixedBefore,
      recoveryId,
      fixedObservations,
      repository.repositoryBinding,
    );
    if (!candidate) return blocked();
    const beforeTasks = decodeStateSnapshot(
      fixedBefore,
      repository.repositoryBinding,
    )?.snapshot.operations.filter(
      (item): item is import("../attempt/types.ts").ExecutionOperationRecord =>
        item.kind === "docker_task" && item.recoveryId === recoveryId,
    );
    const candidateTasks = decodeStateSnapshot(
      candidate,
      repository.repositoryBinding,
    )?.snapshot.operations.filter(
      (item): item is import("../attempt/types.ts").ExecutionOperationRecord =>
        item.kind === "docker_task" && item.recoveryId === recoveryId,
    );
    if (
      beforeTasks?.length !== 1 ||
      candidateTasks?.length !== 1 ||
      beforeTasks[0]?.identityJson !== candidateTasks[0]?.identityJson ||
      JSON.parse(beforeTasks[0]?.identityJson ?? "null")?.operationId !==
        repository.operationId ||
      JSON.parse(candidateTasks[0]?.identityJson ?? "null")?.operationId !==
        repository.operationId
    )
      return blocked();
    return publishRecoveryState({
      kind: "authentication_unknown_closure",
      repository,
      recoveryId,
      before: fixedBefore,
      candidate,
      observations: fixedObservations,
      assertOwner,
    });
  } catch {
    return blocked();
  }
}

/**
 * 取得済みOwnerでTask区画を既存の物理Writerへ渡す。
 * @responsibility 業務候補の固定・初期作成・同版再入場と単一CASを接続する。
 * @trace ARCH-000004、ARCH-000008
 * @input owner: 真正保存Owner、viewValue: 業務View、expectedRevision: 元保存改訂、factsValue: 明示結果事実、verifiedBefore: 同じOwnerで検証した元版。
 * @returns 保存確認と保持中Ownerを区別した結果。
 * @precondition 呼出し側が同Owner内で業務遷移・Lease・履歴を照合している。
 * @postcondition 既存の固定I/Oだけを利用し、内部で排他を解放しない。
 * @effect 新品の明示初期化又は既存stateのpending・rename・読戻し。
 * @failure 不正候補・元版差・保存不明は同じ記録を保持する。
 * @invariant 第三Writer・旧形式変換・自動再実行を追加しない。
 * @boundary 業務処理から単一物理Writer。
 * @security 任意Path・偽Owner・外部callbackを受け付けない。
 * @concurrency 呼出し元が外側の一回解放を所有する。
 */
function writeStorageTaskSnapshotOwned(
  owner: unknown,
  viewValue: unknown,
  expectedRevision: number,
  factsValue: unknown = [],
  prepareDirectory?: () => boolean,
  verifiedBefore?: NonNullable<
    ReturnType<typeof readStorageSnapshotOwned>["value"]
  >,
) {
  let filesystemEffectIssued = false;
  const rejected = (reason: string) =>
    Object.freeze({
      status: "blocked" as const,
      reason,
      filesystemEffectIssued,
      snapshotConfirmed: false,
      lockReleased: false,
      ownerHeld: true as const,
      value: null as Snapshot | null,
    });
  const binding =
    owner && typeof owner === "object" ? readStorageOwnerBinding(owner) : null;
  if (!binding || !isLiveStorageOwner(owner))
    return rejected("coordinator_state_owner_invalid");
  const issued = owner as StorageOwner;
  try {
    const view: unknown = JSON.parse(encodeStateValue(viewValue));
    const facts: unknown = JSON.parse(encodeStateValue(factsValue));
    if (
      !view ||
      typeof view !== "object" ||
      !validSnapshot(
        view,
        String((view as Record<string, unknown>).repositoryBindingId),
        issued.repositoryRootHash,
      ) ||
      !Number.isSafeInteger(expectedRevision) ||
      expectedRevision < 0 ||
      view.snapshotRevision !== expectedRevision + 1 ||
      !Array.isArray(facts) ||
      !facts.every(
        (fact, index) =>
          fact &&
          typeof fact === "object" &&
          JSON.stringify(Object.keys(fact).sort()) ===
            JSON.stringify(
              [
                "projectId",
                "taskId",
                "attemptId",
                "operationId",
                "recoveryUnresolved",
                ...(Object.hasOwn(fact, "queueId") ? ["queueId"] : []),
              ].sort(),
            ) &&
          (!Object.hasOwn(fact, "queueId") || validId(fact.queueId)) &&
          typeof fact.recoveryUnresolved === "boolean" &&
          !facts
            .slice(0, index)
            .some(
              (prior) =>
                prior.projectId === fact.projectId &&
                prior.queueId === fact.queueId &&
                prior.taskId === fact.taskId,
            ) &&
          view.projects.some(
            (project) =>
              project.projectId === fact.projectId &&
              project.queueId === fact.queueId &&
              project.tasks.some(
                (task) =>
                  task.definition.id === fact.taskId &&
                  task.attemptId !== null &&
                  task.attemptId === fact.attemptId &&
                  task.operationId !== null &&
                  task.operationId === fact.operationId,
              ),
          ),
      )
    )
      return rejected("coordinator_task_publication_input_invalid");
    // 通常保存では上で遷移を照合した版を使う。物理Writerは現在本文と再比較する。
    // 初期化・同じ候補の再入場は従来どおりここでも状態を観測する。
    const observed = verifiedBefore
      ? null
      : readStorageSnapshotOwned(owner, true);
    const currentTask = verifiedBefore ?? observed?.value;
    if (
      verifiedBefore &&
      verifiedBefore.snapshot.revision === expectedRevision
    ) {
      const result = publishPreparedTaskStateOwned(
        issued,
        verifiedBefore,
        view,
        facts,
      );
      filesystemEffectIssued = result.filesystemEffectIssued;
      if (!result.snapshotConfirmed || !isLiveStorageOwner(owner))
        return rejected(result.reason);
      return Object.freeze({
        status: "completed" as const,
        reason: result.reason,
        filesystemEffectIssued,
        snapshotConfirmed: true,
        ownerHeld: true as const,
        lockReleased: false,
        value: view,
      });
    }
    let before: Buffer | null = null,
      initialBoundary: string | null = null;
    let bytes: Buffer | null = null;
    if (currentTask) {
      before = Buffer.from(currentTask.sourceText, "utf8");
      if (
        currentTask.snapshot.revision === view.snapshotRevision &&
        encodeStateValue(
          projectTaskSnapshot(currentTask, issued.repositoryRootHash),
        ) === encodeStateValue(view)
      )
        bytes = before;
      else if (currentTask.snapshot.revision === expectedRevision)
        bytes = prepareUnifiedTaskSections(
          currentTask,
          view,
          issued.repositoryRootHash,
          facts,
        );
    } else if (
      observed?.reason === "coordinator_state_uninitialized" &&
      expectedRevision === 0 &&
      Object.values(view)
        .filter(Array.isArray)
        .every((values) => values.length === 0) &&
      facts.length === 0
    ) {
      if (!isLiveStorageOwner(owner))
        return rejected("coordinator_state_owner_invalid");
      const {
        schema: _schema,
        schemaRevision: _schemaRevision,
        snapshotRevision: _revision,
        repositoryRootHash: _hash,
        ...sections
      } = view;
      bytes = Buffer.from(
        `${encodeStateValue({
          ...sections,
          schema: EXECUTION_STATE_SCHEMA,
          revision: 1,
          previous: null,
          repositoryBinding: issued.repositoryBinding,
          operations: [],
          unresolvedRecoveries: [],
          managedExecutions: [],
          planVersions: [],
        })}\n`,
      );
      if (!decodeStateSnapshot(bytes, issued.repositoryBinding))
        return rejected("coordinator_task_publication_input_invalid");
      assertExecutionStateInitializationBoundary(issued.repositoryRoot);
      filesystemEffectIssued = true;
      if (prepareDirectory && prepareDirectory() !== true)
        return rejected("coordinator_state_initialization_unconfirmed");
      if (!isLiveStorageOwner(owner))
        return rejected("coordinator_state_owner_invalid");
      const temporary = ensurePhysicalExecutionDataArea(
        issued.repositoryRoot,
        "tmp",
      );
      if (temporary?.status !== "ready" || !isLiveStorageOwner(owner))
        return rejected("coordinator_state_initialization_unconfirmed");
      const created = createExecutionDataArea(issued.repositoryRoot);
      filesystemEffectIssued ||= created.effectIssued;
      if (created.status !== "created")
        return rejected("coordinator_state_initialization_unconfirmed");
      initialBoundary = created.observation.boundaryIdentity;
    }
    // 元版の再入場・組立て結果・初期値はいずれも、この段階で検査済み。
    // Writerの受付と現物CASはそのまま残す。
    if (!bytes)
      return rejected("coordinator_task_publication_revision_conflict");
    const result = publishStateOwned(owner, bytes, {
      kind: "task",
      before,
      view,
      facts,
      rootHash: issued.repositoryRootHash,
      initialBoundary,
    });
    filesystemEffectIssued ||= result.filesystemEffectIssued;
    if (!result.snapshotConfirmed || !isLiveStorageOwner(owner))
      return rejected(result.reason);
    return Object.freeze({
      status: "completed" as const,
      reason: result.reason,
      filesystemEffectIssued,
      snapshotConfirmed: true,
      ownerHeld: true as const,
      lockReleased: false,
      value: view,
    });
  } catch (error) {
    if (error instanceof ExecutionStorageBlockedError) throw error;
    return rejected("coordinator_task_publication_unconfirmed");
  }
}

/**
 * 同じSnapshotからProject現在状態を照会する。
 * @responsibility 新Schemaと保存結合を検査してProject値だけを返す。
 * @trace ARCH-000004、ARCH-000008
 * @input workingDirectory、binding: 検証対象と既存結合。Project ID。
 * @returns 既存の保存結果又は解放確認付き停止。
 * @precondition 呼出し側が現在の操作認可を確認している。
 * @postcondition 対象外区画と元のCAS・Hash・unknownを保つ。
 * @effect 読取りと必要な場合だけ既存Writerで保存する。
 * @failure 候補不正・競合・保存又は解放不明は停止する。
 * @invariant 任意Snapshot callback・生Ownerを受付又は返却しない。
 * @boundary 固定用途と唯一の保存Owner。
 * @security 保存成功を実行Authorityや資源回収と扱わない。
 * @concurrency fresh読取りから確定まで一つの短期Ownerを使用する。
 */
export function readProjectExecutionState(
  workingDirectory: StorageRootInput,
  binding: string,
  ...input: Parameters<typeof projectCurrentState> extends [
    unknown,
    ...infer Rest,
  ]
    ? Rest
    : never
) {
  const observed = withSnapshotOperation<
    Extract<
      ReturnType<typeof projectCurrentState>,
      { status: "completed" }
    >["value"]["value"]
  >(workingDirectory, binding, (current) =>
    projectCurrentState(current, ...input),
  );
  return observed.status === "completed"
    ? Object.freeze({
        ...observed,
        taskStartCandidates:
          observed.value === null
            ? null
            : observeTaskStartCandidates(observed.value),
      })
    : observed;
}
/** 複合取得で許可する保存区画。技術記録・Owner・生Snapshotは含めない。 */
type StateReadViews = {
  queue: Pick<Snapshot, "queueEntries" | "leaseIntents">;
  execution: Pick<Snapshot, "projects" | "queueEntries" | "schemaRevision"> & {
    taskStartCandidates: readonly import("../task/types.ts").TaskStartCandidates[];
  };
  workspace: Pick<
    Snapshot,
    "projects" | "queueEntries" | "results" | "workspaces" | "snapshotRevision"
  >;
};

/** 同じ保存版のQueueとLease意図を一度の読取りで取得する。 @trace ARCH-000008 */
export function readQueueState(
  workingDirectory: StorageRootInput,
  binding: string,
) {
  return readStateView(workingDirectory, binding, "queue");
}

/** 同じ保存版のProject・Queueと実行候補を一度の読取りで取得する。 @trace ARCH-000008 */
export function readExecutionState(
  workingDirectory: StorageRootInput,
  binding: string,
) {
  return readStateView(workingDirectory, binding, "execution");
}

/** 同じ保存版のWorkspace・結果・関連するProjectとQueueを取得する。 @trace ARCH-000008 */
export function readWorkspaceState(
  workingDirectory: StorageRootInput,
  binding: string,
) {
  return readStateView(workingDirectory, binding, "workspace");
}

/**
 * 元Ownerが許可する技術記録を同じ保存版から取得する。
 * @responsibility 通常照会の範囲を広げず、技術処置と回復へ既存の観測値だけを返す。
 * @trace ARCH-000008
 * @input 元Authorityとoperation/recovery及び用途別input。
 * @returns 元の保存結果と範囲限定の値、又は明示不存在。
 * @precondition 呼出し側が同じRepositoryの操作認可を確認する。
 * @postcondition 元Authorityに従う検査済み記録を返し、新Ownerや任意field選択を公開しない。
 * @effect 既存Readerと一つの短期排他だけ。
 * @failure Root・scope・結合・読取り・解放が不明なら値を返さない。
 * @invariant 不明を不存在へ補完せず、実行・保存・回復を開始しない。
 * @boundary Stateの複合取得と上位の表示・操作判断。
 * @security scopeごとに元の取得範囲を維持し、全技術情報へ広げない。
 * @concurrency 一つの読取り結果から全fieldを構築する。
 */
export function readState(
  authority: unknown,
  request: Readonly<{
    scope: "operation";
  }>,
): ReturnType<typeof projectTechnicalRead> & Readonly<{ kind: "state" }>;
export function readState(
  authority: unknown,
  request: Readonly<{
    scope: "recovery";
    input?: RecoveryReadRequest | undefined;
  }>,
): ReturnType<typeof projectTechnicalRead>;
export function readState(
  authority: unknown,
  rawRequest: unknown,
): ReturnType<typeof projectTechnicalRead> | StoreResult<never> {
  const request =
    snapshotStateRecord(rawRequest, new Set(["scope", "input"])) ??
    snapshotStateRecord(rawRequest, new Set(["scope"]));
  if (!request || !Object.hasOwn(request, "scope"))
    return blocked<never>("coordinator_state_read_scope_invalid");
  if (request.scope === "operation")
    return Object.hasOwn(request, "input")
      ? blocked<never>("coordinator_state_read_scope_invalid")
      : Object.freeze({
          ...projectTechnicalRead(readOperationStateStage(authority)),
          kind: "state" as const,
        });
  if (request.scope === "recovery")
    return projectTechnicalRead(
      request.input === undefined
        ? readRecoveryState(authority)
        : readRecoveryState(authority, request.input as RecoveryReadRequest),
    );
  return blocked<never>("coordinator_state_read_scope_invalid");
}

/**
 * 技術処置に必要な操作・回復参照だけを同じ保存版から投影する。
 * @trace ARCH-000008
 * @boundary 保存内部の全Stateや復元済みProjectを上位へ搬送しない。
 * @invariant 厳密な元本文と段階観測・Lock解放の結果は保持する。
 * @effect 追加の読取りや検査を行わない。
 */
function projectTechnicalRead(observed: ReturnType<typeof readRecoveryState>) {
  const { currentHistoryPublication, currentCompletionPublication, ...result } =
    observed;
  const publication = {
    historyPublicationStage: currentHistoryPublication?.stage ?? null,
    completionPublicationReady: Boolean(currentCompletionPublication),
  };
  if (result.status === "blocked")
    return Object.freeze({ ...result, ...publication });
  const { snapshot, sourceText, payloadSha256, operationStates } = result.value;
  return Object.freeze({
    ...result,
    ...publication,
    value: Object.freeze({
      snapshot: Object.freeze({
        revision: snapshot.revision,
        operations: snapshot.operations,
        unresolvedRecoveries: snapshot.unresolvedRecoveries,
      }),
      versionEvidence: captureStateVersionEvidence(sourceText),
      payloadSha256,
      operationStates,
    }),
  });
}

/** 通常の固定投影に必要な保存観測と解放を一回で完了する。 @trace ARCH-000008 */
function readStateView<K extends keyof StateReadViews>(
  workingDirectory: StorageRootInput,
  binding: string,
  scope: K,
): StoreResult<StateReadViews[K] | null> {
  if (typeof workingDirectory !== "object" || workingDirectory === null)
    return blocked<never>("coordinator_repository_root_invalid");
  const result = readSnapshot(workingDirectory, binding);
  if (result.status !== "completed") return result;
  if (result.value === null) return completed<null>(result.reason, null);
  const current = result.value;
  const value =
    scope === "queue"
      ? {
          queueEntries: current.queueEntries,
          leaseIntents: current.leaseIntents,
        }
      : scope === "execution"
        ? {
            projects: current.projects,
            queueEntries: current.queueEntries,
            schemaRevision: current.schemaRevision,
            taskStartCandidates: Object.freeze(
              current.projects.map(observeTaskStartCandidates),
            ),
          }
        : {
            projects: current.projects,
            queueEntries: current.queueEntries,
            results: current.results,
            workspaces: current.workspaces,
            snapshotRevision: current.snapshotRevision,
          };
  return completed<StateReadViews[K]>(
    result.reason,
    value as StateReadViews[K],
  );
}

/**
 * 一般CRUDの対象IDを副作用なく取り出す。
 * @responsibility 認可前にgetterやProxyを評価せず対象を限定する。
 * @trace ARCH-000008
 * @input request: 一般保存要求。
 * @returns 対象又はnull。
 * @precondition N/A: 未信頼要求を拒否する。
 * @postcondition 対象の意味と本体の妥当性は用途ごとの検査へ残す。
 * @effect N/A: 同期構造検査。
 * @failure 不正ID・Proxy・accessorはnull。
 * @invariant inputのPropertyを直接評価しない。
 * @boundary 一般要求と認可照合。
 * @security 任意Pathを受けない。
 * @concurrency N/A: 状態共有なし。
 */
function executionContentTarget(request: unknown) {
  if (!request || typeof request !== "object" || types.isProxy(request))
    return null;
  const values = ["projectId", "milestoneId"].map((key) =>
    Object.getOwnPropertyDescriptor(request, key),
  );
  const projectId =
    values[0] && "value" in values[0] ? values[0].value : undefined;
  const milestoneId =
    values[1] && "value" in values[1] ? values[1].value : undefined;
  return validId(projectId) && validId(milestoneId)
    ? Object.freeze({ projectId, milestoneId })
    : null;
}

/**
 * 一般定義変更を既存の単一Writerと短期排他で確定する。
 * @responsibility 認可・全体CAS・定義Hash・参照検査と同一本文再導出を一つの保存へ接続する。
 * @trace ARCH-000008
 * @input access、kind、request: Host接続と固定CRUD用途・要求。
 * @returns 出版・読戻し・解放を区別した型付き結果。
 * @precondition 一般CRUDは管理実行参照のない定義だけを変更する。
 * @postcondition 対象外区画、元unknown・回復参照と要求相関を保つ。
 * @effect 共通stateの既存pending・atomic replaceだけ。
 * @failure 拒否・競合は無出版、途中失敗はunknownと元参照。
 * @invariant 新Writer・Map・Registry・取引callbackを公開しない。
 * @boundary Core定義と共通保存。
 * @security 認可を入口・短期排他下・各I/O・返却前で確認する。
 * @concurrency 一つの既存保存Ownerをfinallyで解放する。
 */
export function saveExecutionDefinition<
  K extends keyof ExecutionDefinitionValues,
>(
  access: ExecutionModelAccess,
  kind: K,
  request: unknown,
): ExecutionModelSaveResult<ExecutionDefinitionValues[K]> {
  const target = executionContentTarget(request);
  if (!target)
    return { status: "blocked", value: null, reason: "input_invalid" };
  const repository = observeExecutionContentRepository(
    access,
    "definition.write",
    target,
  );
  if (!repository)
    return { status: "blocked", value: null, reason: "not_authorized" };
  const revisionValue: unknown = Object.getOwnPropertyDescriptor(
    access,
    "initialSourceRevision",
  )?.value;
  const initialSourceRevision =
    typeof revisionValue === "string" ? revisionValue : null;
  const acquisition = acquireStorageOwnerForRepository(repository);
  if (acquisition.status !== "completed") {
    if (!acquisition.manualRecoveryRequired)
      return { status: "blocked", value: null, reason: "lock_unavailable" };
    return {
      status: "unknown",
      value: null,
      reason:
        acquisition.reason ===
        "coordinator_state_lock_descriptor_close_unconfirmed"
          ? "lock_descriptor_close_unconfirmed"
          : "lock_initialization_failed",
      publication: "not_published",
      recoveryReferences: acquisition.recoveryId
        ? [acquisition.recoveryId]
        : [],
    };
  }
  const owner = acquisition.value;
  let result: ExecutionModelSaveResult<ExecutionDefinitionValues[K]> = {
    status: "blocked",
    value: null,
    reason: "state_unavailable",
  };
  let publication: "not_published" | "unconfirmed" | "confirmed" =
    "not_published";
  let effect = false;
  let references: readonly string[] = [];
  let released = false;
  try {
    const current = readStorageSnapshotOwned(owner, true);
    if (
      current.status === "completed" &&
      current.value &&
      repository.revalidate()
    ) {
      const before = Buffer.from(
        `${encodeStateValue(current.value.snapshot)}\n`,
      );
      references = Object.freeze(
        current.value.snapshot.operations.map((o) => o.recoveryId),
      );
      const candidate = prepareExecutionDefinitionChange(
        before,
        kind,
        request,
        repository.repositoryBinding,
        initialSourceRevision,
      );
      if (candidate.status !== "prepared")
        result = { ...candidate, value: null };
      else {
        const decoded = decodeStateSnapshot(
          candidate.bytes,
          repository.repositoryBinding,
        );
        const binding = readStorageOwnerBinding(owner);
        if (decoded && binding && repository.revalidate()) {
          const saved = publishStateOwned(owner, candidate.bytes, {
            kind: "definition",
            before,
            operation: kind,
            request,
            initialSourceRevision,
          });
          effect = saved.filesystemEffectIssued;
          publication = saved.snapshotConfirmed
            ? "confirmed"
            : effect
              ? "unconfirmed"
              : "not_published";
          result =
            saved.snapshotConfirmed && repository.revalidate()
              ? {
                  status: "saved",
                  value: candidate.value as ExecutionDefinitionValues[K],
                  version: {
                    revision: decoded.snapshot.revision,
                    payloadSha256: decoded.payloadSha256,
                  },
                }
              : effect
                ? {
                    status: "unknown",
                    value: null,
                    reason: "publication_unconfirmed",
                    publication,
                    recoveryReferences: references,
                  }
                : {
                    status: "blocked",
                    value: null,
                    reason: "state_unavailable",
                  };
        }
      }
    }
  } catch (error) {
    if (error instanceof ExecutionStorageBlockedError) {
      effect ||= error.effectIssued;
      if (error.recoveryReference)
        references = Object.freeze([
          ...new Set([...references, error.recoveryReference]),
        ]);
    }
    result = effect
      ? {
          status: "unknown",
          value: null,
          reason: "publication_unconfirmed",
          publication:
            publication === "confirmed" ? "confirmed" : "unconfirmed",
          recoveryReferences: references,
        }
      : { status: "blocked", value: null, reason: "state_unavailable" };
  } finally {
    try {
      released = owner.release();
    } catch {
      released = false;
    }
  }
  if (!released)
    return {
      status: "unknown",
      value: null,
      reason: "lock_release_unconfirmed",
      publication,
      recoveryReferences: references,
    };
  return result;
}

/**
 * 取得済みOwnerの空の初期状態を既存一回出版で確定する。
 * @responsibility 空の初期化形式と初回I/O条件を一箇所で所有する。
 * @trace ARCH-000008
 * @input owner、binding: 現在保持する保存Ownerと内容結合。
 * @returns 元の初期化結果。
 * @precondition 外側が同じOwnerの解放を所有する。
 * @postcondition Provider選定・実行・偽Taskを生成しない。
 * @effect 既存の初回保存だけ。
 * @failure 不在不明・既存異内容・保存不明を拒否する。
 * @invariant 初期化と通常保存を別Writerにしない。
 * @boundary 明示初期化と共通保存。
 * @security Root公開APIへOwnerを出さない。
 * @concurrency 取得済みの短期Ownerだけを使用する。
 */
function initializeExecutionSnapshotOwned(
  owner: StorageOwner,
  binding: string,
  prepareDirectory?: () => boolean,
  source?: ReturnType<typeof readStorageSnapshotOwned>,
): StoreResult<null> {
  const observed = source ?? readStorageSnapshotOwned(owner);
  if (
    observed.status !== "completed" &&
    observed.reason !== "coordinator_state_uninitialized"
  )
    return blocked(observed.reason, true);
  else if (
    observed.value?.snapshot.repositoryBindingId !== null &&
    observed.value
  )
    return observed.value.snapshot.repositoryBindingId === binding
      ? completed("coordinator_snapshot_initialized", null)
      : blocked("coordinator_snapshot_binding_invalid");
  else {
    const revision = observed.value?.snapshot.revision ?? 0;
    const payload: Snapshot = {
      schema: PROJECT_SNAPSHOT_SCHEMA,
      schemaRevision: 9,
      repositoryRootHash: owner.repositoryRootHash,
      repositoryBindingId: binding,
      snapshotRevision: revision + 1,
      projects: [],
      workspaces: [],
      queueEntries: [],
      leaseEvidence: [],
      leaseIntents: [],
      results: [],
      historyPending: [],
      decisions: [],
      blockers: [],
    };
    const saved = writeSnapshotOwned(
      owner,
      binding,
      encodeStateValue(payload),
      revision,
      [],
      prepareDirectory,
    );
    return saved.status === "completed"
      ? completed("coordinator_snapshot_initialized", null)
      : saved;
  }
}

/**
 * AI設定や管理実行なしで共通状態を明示初期化する。
 * @responsibility 真正不存在を同じ短期排他下で確認し既存初回Writerへ接続する。
 * @trace ARCH-000008
 * @input access、request: 内容認可とexpectedAbsence:trueを伴う対象、prepareDirectory: 初回だけ呼ぶ同期準備。
 * @returns 初回保存の改訂確認、又は固定拒否・未確定。
 * @precondition 旧領域の移行・過去保持物の処置はこのAPIへ委譲しない。準備処理を省略する場合は利用側が準備を済ませている。
 * @postcondition 既存状態を上書きせずProvider資格を要求しない。
 * @effect 真正不存在のときだけ利用側の準備を実行し、Repository内の共通状態を保存する。
 * @failure 存在・pending・移行不明・認可失効では保存しない。
 * @invariant 新しい初期化状態・Writer・台帳を追加しない。
 * @boundary 一般HostとDomain共通保存。
 * @security Host ContextをJSON入力にしない。
 * @concurrency 同じ短期Ownerの解放確認後だけ成功を返す。
 */
export function initializeExecutionState(
  access: ExecutionModelAccess,
  request: Readonly<{
    projectId: string;
    milestoneId: string;
    expectedAbsence: true;
  }>,
  prepareDirectory?: () => boolean,
): ExecutionModelSaveResult<null> {
  const input = snapshotStateRecord(
    request,
    new Set(["projectId", "milestoneId", "expectedAbsence"]),
  );
  const target = executionContentTarget(input);
  if (input?.expectedAbsence !== true || !target)
    return { status: "blocked", value: null, reason: "input_invalid" };
  const repository = observeExecutionContentRepository(
    access,
    "definition.write",
    target,
  );
  if (!repository)
    return { status: "blocked", value: null, reason: "not_authorized" };
  const acquisition = acquireStorageOwnerForRepository(repository);
  if (acquisition.status !== "completed") {
    if (!acquisition.manualRecoveryRequired)
      return { status: "blocked", value: null, reason: "lock_unavailable" };
    return {
      status: "unknown",
      value: null,
      reason:
        acquisition.reason ===
        "coordinator_state_lock_descriptor_close_unconfirmed"
          ? "lock_descriptor_close_unconfirmed"
          : "lock_initialization_failed",
      publication: "not_published",
      recoveryReferences: acquisition.recoveryId
        ? [acquisition.recoveryId]
        : [],
    };
  }
  const owner = acquisition.value;
  let result: ExecutionModelSaveResult<null> = {
    status: "blocked",
    value: null,
    reason: "state_unavailable",
  };
  let publication: "not_published" | "unconfirmed" | "confirmed" =
    "not_published";
  let released = false;
  let effects = false;
  const references: string[] = [];
  try {
    const before = readStorageSnapshotOwned(owner);
    if (before.status === "completed" && before.value)
      result = { status: "blocked", value: null, reason: "target_exists" };
    else if (
      before.reason === "coordinator_state_uninitialized" &&
      repository.revalidate()
    ) {
      assertExecutionStateInitializationBoundary(repository.repositoryRoot);
      effects = true;
      const binding =
        "binding-" +
        createHash("sha256")
          .update(repository.repositoryRoot)
          .digest("hex")
          .slice(0, 40);
      const saved = initializeExecutionSnapshotOwned(
        owner,
        binding,
        prepareDirectory,
      );
      const current = readStorageSnapshotOwned(owner, true);
      if (
        saved.status === "completed" &&
        current.status === "completed" &&
        current.value &&
        repository.revalidate()
      ) {
        publication = "confirmed";
        result = {
          status: "saved",
          value: null,
          version: {
            revision: current.value.snapshot.revision,
            payloadSha256: current.value.payloadSha256,
          },
        };
      } else {
        if (saved.status === "blocked" && saved.recoveryId)
          references.push(saved.recoveryId);
        publication = "unconfirmed";
        result = {
          status: "unknown",
          value: null,
          reason: "publication_unconfirmed",
          publication,
          recoveryReferences: references,
        };
      }
    }
  } catch (error) {
    if (
      error instanceof ExecutionStorageBlockedError &&
      error.recoveryReference
    )
      references.push(error.recoveryReference);
    result = effects
      ? {
          status: "unknown",
          value: null,
          reason: "publication_unconfirmed",
          publication: "unconfirmed",
          recoveryReferences: references,
        }
      : { status: "blocked", value: null, reason: "state_unavailable" };
  } finally {
    try {
      released = owner.release();
    } catch {
      released = false;
    }
  }
  if (!released)
    return {
      status: "unknown",
      value: null,
      reason: "lock_release_unconfirmed",
      publication,
      recoveryReferences: references,
    };
  return result;
}

/**
 * 一般Queryの対象別投影を同じReaderへ接続する。
 * @responsibility 入口・短期排他内・返却前の認可と明示不存在を維持する。
 * @trace ARCH-000008
 * @input access、kind、request: Host接続と固定Query用途・対象。
 * @returns 値、明示不存在、拒否又は観測不能。
 * @precondition Hostの既存内容権限を同期照合する。
 * @postcondition Snapshot全体・Owner・秘密値を返さない。
 * @effect 共通状態の読取りと既存短期排他だけ。
 * @failure 失効・Root差・不正・解放不明を値なしで返す。
 * @invariant 実行・Claim・回復を開始しない。
 * @boundary Core Queryと共通保存。
 * @security callback投影・任意field選択を公開しない。
 * @concurrency 同じOwnerをfinallyで解放する。
 */
export function readExecutionContent<K extends keyof ExecutionContentViews>(
  access: ExecutionModelAccess,
  kind: K,
  request: Readonly<{
    projectId: string;
    milestoneId: string;
    queueId?: string;
  }>,
): ExecutionModelReadResult<ExecutionContentViews[K]> {
  if (!["plan", "objectives", "tasks", "queue"].includes(kind))
    return { status: "blocked", value: null, reason: "input_invalid" };
  const unscoped = snapshotStateRecord(
    request,
    new Set(["projectId", "milestoneId"]),
  );
  const scoped =
    !unscoped && kind === "tasks"
      ? snapshotStateRecord(
          request,
          new Set(["projectId", "milestoneId", "queueId"]),
        )
      : null;
  const input = unscoped ?? scoped;
  const target = executionContentTarget(input);
  const explicitQueue = scoped !== null;
  const queueId = scoped?.queueId;
  if (!target || (explicitQueue && !validId(queueId)))
    return { status: "blocked", value: null, reason: "input_invalid" };
  const operation = kind === "queue" ? "queue.read" : "definition.read";
  const repository = observeExecutionContentRepository(
    access,
    operation,
    target,
  );
  if (!repository)
    return { status: "blocked", value: null, reason: "not_authorized" };
  const acquisition = acquireStorageOwnerForRepository(repository);
  if (acquisition.status !== "completed") {
    if (!acquisition.manualRecoveryRequired)
      return { status: "blocked", value: null, reason: "lock_unavailable" };
    return {
      status: "unknown",
      value: null,
      reason:
        acquisition.reason ===
        "coordinator_state_lock_descriptor_close_unconfirmed"
          ? "lock_descriptor_close_unconfirmed"
          : "lock_initialization_failed",
      recoveryReferences: acquisition.recoveryId
        ? [acquisition.recoveryId]
        : [],
    };
  }
  const owner = acquisition.value;
  let result: ExecutionModelReadResult<ExecutionContentViews[K]> = {
    status: "unknown",
    value: null,
    reason: "state_unavailable",
  };
  let released = false;
  try {
    const current = readStorageSnapshotOwned(owner, true);
    if (current.reason === "coordinator_state_uninitialized")
      result = { status: "absent", value: null, version: null };
    else if (
      current.status === "completed" &&
      current.value &&
      repository.revalidate()
    ) {
      const snapshot = current.value.snapshot;
      const version = {
        revision: snapshot.revision,
        payloadSha256: current.value.payloadSha256,
      };
      const project = snapshot.projects.find(
        (p) =>
          p.projectId === target.projectId &&
          p.milestoneId === target.milestoneId,
      );
      const selectedQueue = explicitQueue
        ? snapshot.queueEntries.find(
            (entry) =>
              entry.queueId === queueId &&
              entry.projectId === target.projectId &&
              entry.milestoneId === target.milestoneId &&
              !entry.singleTask,
          )
        : undefined;
      if (!project || (explicitQueue && !selectedQueue))
        result = { status: "absent", value: null, version };
      else {
        const executions =
          kind === "tasks"
            ? snapshot.managedExecutions.filter(
                (p) =>
                  p.projectId === project.projectId &&
                  p.milestoneId === project.milestoneId &&
                  (!explicitQueue || p.queueId === queueId),
              )
            : [];
        const execution = executions.length === 1 ? executions[0] : undefined;
        const executionPlan = execution
          ? snapshot.planVersions.find(
              (plan) => plan.definitionHash === execution.definitionHash,
            )
          : undefined;
        const queues = snapshot.queueEntries.filter(
          (q) =>
            q.projectId === project.projectId &&
            q.milestoneId === project.milestoneId,
        );
        let value: ExecutionContentViews[keyof ExecutionContentViews];
        if (kind === "plan")
          value = {
            definition: {
              milestoneAcceptanceCriteria: project.milestone.acceptanceCriteria,
              objectives: project.objectives.map((o) => o.definition),
              tasks: project.tasks,
            },
            definitionHash: hashExecutionProjectDefinition(project),
          };
        else if (kind === "objectives")
          value = project.objectives.map((o) => ({
            definition: o.definition,
            definitionHash: hashExecutionEntityDefinition(
              project,
              "objective",
              o.definition,
            ),
          }));
        else if (kind === "tasks")
          value = (executionPlan?.definition.tasks ?? project.tasks).map(
            (definition) => ({
              definition,
              definitionHash: hashExecutionEntityDefinition(
                project,
                "task",
                definition,
              ),
              execution:
                execution?.tasks.find((t) => t.taskId === definition.id) ??
                null,
            }),
          );
        else value = queues;
        result = !repository.revalidate()
          ? { status: "blocked", value: null, reason: "not_authorized" }
          : (execution && !executionPlan) ||
              (explicitQueue && executions.length > 1)
            ? { status: "unknown", value: null, reason: "state_unavailable" }
            : explicitQueue && !execution
              ? { status: "absent", value: null, version }
              : {
                  status: "available",
                  value: value as ExecutionContentViews[K],
                  version,
                };
      }
    }
  } catch {
    result = { status: "unknown", value: null, reason: "state_unavailable" };
  } finally {
    try {
      released = owner.release();
    } catch {
      released = false;
    }
  }
  if (!released)
    return {
      status: "unknown",
      value: null,
      reason: "lock_release_unconfirmed",
    };
  if (!repository.revalidate())
    return { status: "blocked", value: null, reason: "not_authorized" };
  return result;
}

/**
 * 有限Task更新を同じOwnerの現在版から構築して保存する。
 * @responsibility 完了・受領の既存相関を保持し一般定義CRUDと区別する。
 * @trace ARCH-000008
 * @input workingDirectory、binding、有限Task更新要求、expectedGeneration、intake: 既存管理実行の固定入力。
 * @returns 管理Projectの保存結果。
 * @precondition 実行Ownerが操作対象と実Leaseを確認し、EMがfinite要求から状態遷移を構築する。
 * @postcondition 任意Snapshotや他区画の変更を受け付けない。
 * @effect 同じ短期Ownerと単一Writerだけ。
 * @failure 不正値・元版差・受領相関差・保存不明を拒否する。
 * @invariant 一般CRUDから完了・受入を捏造しない。
 * @boundary 管理実行の状態OwnerとDomain保存。
 * @security 任意State・生JSON・外部結果事実を受け付けず、余剰引数は拒否する。
 * @concurrency CASと解放確認を同じ保存呼出しへ閉じる。
 */
export function saveProjectExecutionState(
  workingDirectory: StorageRootInput,
  binding: string,
  request: import("../task/types.ts").TaskExecutionUpdate,
  expectedGeneration: number,
  intake?: Parameters<typeof writeSnapshotState>[4],
  ...unexpected: never[]
):
  | (Extract<ReturnType<typeof writeSnapshotState>, { status: "completed" }> &
      Readonly<{
        taskStartCandidates: ReturnType<typeof observeTaskStartCandidates>;
      }>)
  | Extract<ReturnType<typeof writeSnapshotState>, { status: "blocked" }> {
  if (unexpected.length !== 0)
    return blocked<ProjectExecutionState>("coordinator_snapshot_input_invalid");
  if (typeof workingDirectory !== "object" || workingDirectory === null)
    return blocked<ProjectExecutionState>(
      "coordinator_repository_root_invalid",
    );
  try {
    const command = captureTaskExecutionUpdate(request);
    if (command === null)
      return blocked<ProjectExecutionState>(
        "coordinator_snapshot_input_invalid",
      );
    const saved = writeSnapshotState(
      workingDirectory,
      binding,
      command,
      expectedGeneration,
      intake,
    );
    return saved.status === "completed"
      ? Object.freeze({
          ...saved,
          taskStartCandidates: observeTaskStartCandidates(saved.value),
        })
      : saved;
  } catch {
    return blocked<ProjectExecutionState>("coordinator_snapshot_input_invalid");
  }
}

/**
 * 同じ操作Ownerから現在Stateを読み取る。
 * @responsibility 元Repository・現在認可・短期排他を既存Readerへ接続する。
 * @trace ARCH-000008
 * @boundary 読取りは作成・Host回収・入力Identityの代替受付を行わない。
 */
export function readOperationStateStage(managementCapability: unknown) {
  return Object.freeze({
    ...readStateSnapshot(
      observeOperationRepository(managementCapability),
      null,
    ),
    kind: "state" as const,
  });
}

/**
 * 新Processの検証済みRootから現在状態を読み取る。
 * @responsibility 管理Ownerを復元せず通常と同じ読取り・排他契約を使用する。
 * @trace ARCH-000008
 * @input rootCapability: 呼出し組立てが固定した検証済みRepository Root。
 * @returns 内部Snapshot、または値なしblocked。
 * @precondition 公開投影と実資源処置は別の既存Ownerが所有する。
 * @postcondition pending・欠落・不正・解放不明を空状態へ変更しない。
 * @effect 固定現在状態の読取りと既存短期排他だけ。
 * @failure Rootまたは保存結合の不一致と観測不能はblocked。
 * @invariant 旧AppDataへfallbackせず、読取りから回復完了を推定しない。
 * @boundary 新ProcessのRepository Rootと現在状態Reader。
 * @security Snapshotをそのまま外部公開せず、書込みAuthorityを生成しない。
 * @concurrency 通常Writerと同じLockを取得・解放する。
 */
export function readRecoveryState(
  rootCapability: unknown,
  request: RecoveryReadRequest = { kind: "current" },
): ReturnType<typeof readStateSnapshot> &
  Readonly<{
    restartPreparation?: Readonly<{
      operation: ExecutionOperationRecord;
      requestId: string;
      scopeSha256: string;
    }> | null;
  }> {
  const captured =
    snapshotStateRecord(request, new Set(["kind"])) ??
    snapshotStateRecord(request, new Set(["kind", "recoveryId"])) ??
    snapshotStateRecord(
      request,
      new Set(["kind", "recoveryId", "scopeSha256"]),
    ) ??
    snapshotStateRecord(
      request,
      new Set(["kind", "recoveryId", "correlationId"]),
    );
  if (
    !captured ||
    (Object.hasOwn(captured, "correlationId") &&
      captured.kind !== "completion") ||
    (captured.kind === "completion" &&
      !Object.hasOwn(captured, "correlationId")) ||
    (Object.hasOwn(captured, "scopeSha256") &&
      captured.kind !== "restart_preparation") ||
    (captured.kind === "restart_preparation" &&
      !Object.hasOwn(captured, "scopeSha256")) ||
    (captured.kind !== "current" &&
      captured.kind !== "admission" &&
      captured.kind !== "history" &&
      !Object.hasOwn(captured, "recoveryId")) ||
    ((captured.kind === "current" ||
      captured.kind === "admission" ||
      captured.kind === "history") &&
      Object.hasOwn(captured, "recoveryId"))
  )
    return readStateSnapshot(null, null);
  const recoveryId = "recoveryId" in captured ? captured.recoveryId : null;
  switch (captured.kind) {
    case "completion": {
      if (
        typeof recoveryId !== "string" ||
        !parseDockerTaskRecoveryId(recoveryId) ||
        typeof captured.correlationId !== "string" ||
        !/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/u.test(captured.correlationId)
      ) {
        const refused = readStateSnapshot(null, null);
        return refused.status === "blocked"
          ? Object.freeze({
              ...refused,
              reason: "coordinator_completion_input_invalid",
            })
          : refused;
      }
      const observed = readStateSnapshot(
        observeExecutionRecoveryRepository(rootCapability),
        null,
        null,
        null,
        "docker_task",
        "docker_task",
        false,
        null,
        { recoveryId, correlationId: captured.correlationId },
      );
      if (observed.status !== "completed")
        return Object.freeze({
          ...observed,
          operationCompletionConfirmed: false as const,
        });
      return Object.freeze({
        ...observed,
        operationCompletionConfirmed:
          observed.lockReleased && observed.operationCompletionConfirmed,
      });
    }
    case "restart_preparation": {
      if (
        typeof recoveryId !== "string" ||
        !parseDockerTaskRecoveryId(recoveryId) ||
        !isSha256Hex(captured.scopeSha256)
      )
        return { ...readStateSnapshot(null, null), restartPreparation: null };
      const repository = observeExecutionRecoveryRepository(rootCapability);
      const current = readStateSnapshot(repository, null);
      const operation = current.value?.snapshot.operations.find(
        (item): item is ExecutionOperationRecord =>
          item.kind === "docker_task" && item.recoveryId === recoveryId,
      );
      const requestId =
        repository && operation
          ? createDockerRestartRequestId(
              repository.repositoryBinding,
              operation.identitySha256,
              operation.recoveryId,
              captured.scopeSha256,
            )
          : null;
      if (current.status !== "completed")
        return Object.freeze({ ...current, restartPreparation: null });
      if (
        !current.value ||
        !current.lockReleased ||
        !operation ||
        !requestId ||
        (operation.dockerRestart !== null &&
          (operation.dockerRestart.requestId !== requestId ||
            operation.dockerRestart.scopeSha256 !== captured.scopeSha256))
      )
        return Object.freeze({ ...current, restartPreparation: null });
      return Object.freeze({
        ...current,
        restartPreparation: Object.freeze({
          operation,
          requestId,
          scopeSha256: captured.scopeSha256,
        }),
      });
    }
    case "current":
      return readStateSnapshot(
        observeExecutionRecoveryRepository(rootCapability),
        null,
      );
    case "history":
      return readStateSnapshot(
        observeExecutionRecoveryRepository(rootCapability),
        null,
        null,
        null,
        "docker_task",
        "docker_task",
        false,
        null,
        null,
        null,
        false,
        true,
      );
    case "resource_publication": {
      if (typeof recoveryId !== "string") return readStateSnapshot(null, null);

      return readStateSnapshot(
        observeExecutionRecoveryRepository(rootCapability),
        null,
        null,
        null,
        "docker_task",
        "docker_task",
        false,
        recoveryId,
      );
    }
    case "execution_history": {
      return readStateSnapshot(
        typeof recoveryId === "string" && parseDockerTaskRecoveryId(recoveryId)
          ? observeExecutionRecoveryRepository(rootCapability)
          : null,
        null,
        typeof recoveryId === "string" ? recoveryId : null,
      );
    }
    case "repair_history": {
      const validId =
        typeof recoveryId === "string" &&
        /^docker-repair\.[a-f0-9]{64}\.[a-f0-9]{64}$/.test(recoveryId);
      return readStateSnapshot(
        validId ? observeExecutionRecoveryRepository(rootCapability) : null,
        null,
        validId ? recoveryId : null,
        null,
        "docker_repair",
      );
    }
    case "execution_completion": {
      return readStateSnapshot(
        typeof recoveryId === "string" && parseDockerTaskRecoveryId(recoveryId)
          ? observeExecutionRecoveryRepository(rootCapability)
          : null,
        null,
        null,
        typeof recoveryId === "string" ? recoveryId : null,
      );
    }
    case "repair_completion": {
      return readStateSnapshot(
        typeof recoveryId === "string" &&
          /^docker-repair\.[0-9a-f]{64}\.[0-9a-f]{64}$/u.test(recoveryId)
          ? observeExecutionRecoveryRepository(rootCapability)
          : null,
        null,
        null,
        typeof recoveryId === "string" ? recoveryId : null,
        "docker_task",
        "docker_repair",
      );
    }
    case "admission": {
      return readStateSnapshot(
        observeExecutionRecoveryRepository(rootCapability),
        null,
        null,
        null,
        "docker_task",
        "docker_task",
        true,
      );
    }
    default:
      return readStateSnapshot(null, null);
  }
}

/**
 * 保存候補への遷移で未解決記録と受付結合を保全する。
 * @responsibility 通常保存と中断再入場に同じ遷移制約を適用する。
 * @trace ARCH-000004
 * @input current: 現在値または初期不存在、payload: 検証済み候補。
 * @returns N/A: 違反時に例外を返す。
 * @precondition 双方の構造と結合は検証済み。
 * @postcondition 改訂番号、記録世代と未解決区画の維持を確認済み。
 * @effect 同じ短期Ownerで必要なLease・履歴を同期観測する。保存は行わない。
 * @failure 記録の除去、結合変更または世代飛越を拒否する。
 * @invariant pendingで通常保存の保全制約を迂回しない。
 * @boundary 現在値から候補への保存遷移。
 * @security Hash一致を遷移許可と同一視しない。
 * @concurrency N/A: 排他を所有する呼出し側で実行する。
 */
export function assertSnapshotTransition(
  current: Snapshot | null,
  payload: Snapshot,
  owner: SnapshotObservations,
): void {
  if (!current && payload.queueEntries.some((queue) => queue.historySettled))
    throw new Error("snapshot_execution_history_not_settled");
  if (
    !current &&
    (payload.decisions.length !== 0 || payload.blockers.length !== 0)
  )
    throw new Error("decision_initial_state_not_empty");
  if (current && !validateDecisionSnapshotTransition(current, payload)) {
    if (!validateDecisionRetirement(current, payload))
      throw new Error("decision_snapshot_transition_invalid");
    for (const record of current.decisions) {
      if (
        !payload.decisions.some(
          (item) => item.decisionId === record.decisionId,
        ) &&
        owner.decisionHistorySettlement(record) !== "recorded"
      )
        throw new Error("decision_history_retirement_unconfirmed");
    }
  }
  if (payload.snapshotRevision !== (current?.snapshotRevision ?? 0) + 1)
    throw new Error("snapshot_revision_conflict");
  let newReservation = false;
  for (const intent of payload.leaseIntents) {
    if (intent.phase !== "acquisition_reserved") continue;
    if (
      current?.leaseIntents.some(
        (item) => encodeStateValue(item) === encodeStateValue(intent),
      )
    )
      continue;
    const queue = current?.queueEntries.find(
      (item) => item.queueId === intent.queueId,
    );
    const identity = leaseIdentity(
      payload.repositoryBindingId,
      intent.projectId,
      intent.queueId,
      intent.kind,
      queue?.workspaceId,
    );
    if (
      intent.physicalIdentity !== null ||
      intent.ownerProcessId !== owner.processId ||
      newReservation ||
      !current ||
      !queue ||
      queue.projectId !== intent.projectId ||
      !leaseScopeAvailable(current, queue, intent.recoveryGeneration) ||
      !owner.workspaceManagementAbsent(
        payload.repositoryBindingId,
        queue.workspaceId ?? undefined,
      ) ||
      !owner.leaseResourcesAbsent(identity) ||
      (queue.workspaceId != null &&
        !owner.leaseResourcesAbsent(
          leaseIdentity(
            payload.repositoryBindingId,
            intent.projectId,
            intent.queueId,
            intent.kind,
          ),
        ))
    )
      throw new Error("snapshot_acquisition_reservation_invalid");
    newReservation = true;
  }
  if (current) {
    if (payload.schema !== current.schema)
      throw new Error("snapshot_schema_transition_invalid");
    if (
      current.queueEntries.some(
        (queue) =>
          !payload.queueEntries.some((item) => item.queueId === queue.queueId),
      )
    )
      throw new Error("snapshot_execution_identity_removed");
    for (const queue of payload.queueEntries) {
      const before = current.queueEntries.find(
        (item) => item.queueId === queue.queueId,
      );
      if (
        before?.workspaceId !== queue.workspaceId &&
        (current.leaseIntents.some(
          (intent) => intent.queueId === queue.queueId,
        ) ||
          payload.leaseIntents.some(
            (intent) => intent.queueId === queue.queueId,
          ) ||
          before?.ownerGeneration != null ||
          queue.ownerGeneration !== null)
      )
        throw new Error("snapshot_lease_workspace_changed");
      if (!before && queue.historySettled)
        throw new Error("snapshot_execution_history_not_settled");
      if (
        before?.historySettled &&
        encodeStateValue(before) !== encodeStateValue(queue)
      )
        throw new Error("snapshot_execution_terminal_changed");
      if (
        before &&
        !before.historySettled &&
        queue.historySettled &&
        encodeStateValue(queue) !==
          encodeStateValue({
            ...before,
            historySettled: true,
            generation: before.generation + 1,
          })
      )
        throw new Error("snapshot_execution_terminal_changed");
    }
    const retired = new Set(
      current.queueEntries
        .filter(
          (queue) =>
            !queue.historySettled &&
            payload.queueEntries.some(
              (item) => item.queueId === queue.queueId && item.historySettled,
            ),
        )
        .map((item) => item.queueId),
    );
    const currentEvidenceIds = new Set(
      [...current.projects, ...payload.projects].flatMap((project) => [
        ...project.milestone.criterionEvidenceIds,
        ...project.objectives.flatMap(
          (objective) => objective.criterionEvidenceIds,
        ),
      ]),
    );
    for (const queueId of retired) {
      const row = current.historyPending.find((item) => item.id === queueId);
      if (
        !queueIsClosed(current, queueId, owner) ||
        !row ||
        owner.historySettlement(row) === null
      )
        throw new Error("snapshot_retirement_unconfirmed");
    }
    for (const collection of ["results", "leaseEvidence"] as const) {
      for (const old of current[collection])
        if (
          !payload[collection].some(
            (item) => encodeStateValue(item) === encodeStateValue(old),
          )
        )
          if (
            collection === "results"
              ? !current.queueEntries.some(
                  (queue) =>
                    retired.has(queue.queueId) &&
                    queue.queueId === (old as ResultRecord).queueId &&
                    queue.projectId === old.projectId &&
                    queue.milestoneId === (old as ResultRecord).milestoneId,
                ) ||
                currentEvidenceIds.has((old as ResultRecord).identity) ||
                payload.queueEntries.some(
                  (item) =>
                    item.resultReference === (old as ResultRecord).identity,
                )
              : !current.queueEntries.some(
                  (queue) =>
                    retired.has(queue.queueId) &&
                    queue.queueId ===
                      (old as LeaseEvidenceEnvelope).content.queueId &&
                    queue.projectId === old.projectId,
                )
          )
            throw new Error("snapshot_retained_obligation_removed");
    }
    for (const old of current.historyPending) {
      if (
        !payload.historyPending.some(
          (item) => encodeStateValue(item) === encodeStateValue(old),
        ) &&
        owner.historySettlement(old) === null
      )
        throw new Error("snapshot_history_transfer_unconfirmed");
    }
    for (const old of current.leaseIntents) {
      if (
        payload.leaseIntents.some(
          (item) => encodeStateValue(item) === encodeStateValue(old),
        )
      )
        continue;
      const end = payload.leaseEvidence.find(
        (item) =>
          item.projectId === old.projectId &&
          item.content.queueId === old.queueId &&
          item.content.kind === old.kind &&
          item.content.ownerGeneration === old.ownerGeneration &&
          item.content.ownerProcessId === old.ownerProcessId &&
          item.content.disposition !== "acquired",
      );
      const identity = leaseIdentity(
        payload.repositoryBindingId,
        old.projectId,
        old.queueId,
        old.kind,
        current.queueEntries.find((queue) => queue.queueId === old.queueId)
          ?.workspaceId,
      );
      if (end && end.content.disposition !== "released") {
        const recovery = current.leaseIntents.find(
          (item) =>
            item.projectId === old.projectId &&
            item.queueId === old.queueId &&
            item.kind === old.kind &&
            item.ownerGeneration === old.ownerGeneration &&
            item.ownerProcessId === old.ownerProcessId &&
            item.phase === "recovery_pending",
        );
        const owned = current.leaseIntents.find(
          (item) =>
            item.projectId === old.projectId &&
            item.queueId === old.queueId &&
            item.kind === old.kind &&
            item.ownerGeneration === old.ownerGeneration &&
            item.phase === "lock_owned",
        );
        if (
          !recovery ||
          recovery.recoveryId !== old.recoveryId ||
          (end.content.disposition === "acquisition_unknown_closed"
            ? owned !== undefined ||
              (recovery.physicalIdentity !== null &&
                !current.leaseIntents.some(
                  (item) =>
                    item.projectId === old.projectId &&
                    item.queueId === old.queueId &&
                    item.kind === old.kind &&
                    item.ownerGeneration === old.ownerGeneration &&
                    item.phase === "acquisition_reserved",
                ))
            : !owned || recovery.physicalIdentity !== owned.physicalIdentity)
        )
          throw new Error("snapshot_recovery_intent_unconfirmed");
      }
      if (
        current.schema !== owner.schema ||
        !end ||
        !owner.leaseResourcesAbsent(identity)
      )
        throw new Error("snapshot_unsettled_lease_intent_removed");
    }
    for (const old of current.queueEntries) {
      if (retired.has(old.queueId)) continue;
      const next = payload.queueEntries.find(
        (item) => item.queueId === old.queueId,
      );
      if (
        old.singleTask &&
        (!next?.singleTask ||
          [
            "principalId",
            "mode",
            "executionSelection",
            "taskId",
            "attemptId",
            "operationId",
          ].some(
            (key) =>
              encodeStateValue(
                old.singleTask?.[key as keyof SingleTaskRecord],
              ) !==
              encodeStateValue(
                next.singleTask?.[key as keyof SingleTaskRecord],
              ),
          ) ||
          (old.singleTask.adviceOperation !== undefined &&
            encodeStateValue(old.singleTask.adviceOperation) !==
              encodeStateValue(next.singleTask.adviceOperation)) ||
          (old.singleTask.phase === "settled" &&
            (old.singleTask.status !== next.singleTask.status ||
              old.singleTask.reason !== next.singleTask.reason ||
              next.singleTask.phase !== "settled" ||
              (old.singleTask.cleanupConfirmed &&
                !next.singleTask.cleanupConfirmed) ||
              next.singleTask.recoveryIds.some(
                (id) => !old.singleTask?.recoveryIds.includes(id),
              ))))
      )
        throw new Error("snapshot_single_task_identity_invalid");
      if (
        old.singleTask &&
        next?.singleTask &&
        encodeStateValue(old.singleTask) !== encodeStateValue(next.singleTask)
      ) {
        const unstartedRejection =
          old.singleTask.phase === "accepted" &&
          next.singleTask.phase === "settled" &&
          next.singleTask.status === "blocked" &&
          next.singleTask.cleanupConfirmed &&
          next.singleTask.recoveryIds.length === 0 &&
          old.ownerGeneration === null &&
          next.ownerGeneration === null &&
          !current.leaseIntents.some(
            (intent) => intent.queueId === old.queueId,
          );
        const phases: Record<SingleTaskRecord["phase"], readonly string[]> = {
          accepted: ["starting"],
          starting: ["starting", "running", "settled"],
          running: ["settled"],
          settled: ["settled"],
        };
        if (
          !unstartedRejection &&
          (!phases[old.singleTask.phase].includes(next.singleTask.phase) ||
            !current.leaseIntents.some(
              (intent) =>
                intent.queueId === old.queueId &&
                intent.projectId === old.projectId &&
                intent.kind === "project-operation" &&
                intent.phase === "lock_owned" &&
                intent.ownerProcessId === owner.processId &&
                intent.ownerGeneration === next.ownerGeneration,
            ))
        )
          throw new Error("snapshot_single_task_transition_invalid");
      }
      if (
        !next ||
        [
          "projectId",
          "milestoneId",
          "requestHash",
          "originLane",
          "repositoryRevision",
          "scopeHash",
        ].some(
          (key) =>
            next[key as keyof ProjectQueueEntry] !==
            old[key as keyof ProjectQueueEntry],
        ) ||
        (encodeStateValue(next) !== encodeStateValue(old) &&
          next.generation !== old.generation + 1)
      )
        throw new Error("snapshot_queue_generation_invalid");
    }
    for (const old of current.projects) {
      const next = payload.projects.find(
        (item) =>
          item.projectId === old.projectId && item.queueId === old.queueId,
      );
      if (
        next &&
        next.milestoneId === old.milestoneId &&
        encodeStateValue(next.taskExecutionSelections) !==
          encodeStateValue(old.taskExecutionSelections)
      )
        throw new Error("snapshot_project_selection_changed");
      if (
        next &&
        next.milestoneId !== old.milestoneId &&
        current.queueEntries.some(
          (queue) =>
            !queue.singleTask &&
            queue.projectId === old.projectId &&
            !retired.has(queue.queueId),
        )
      )
        throw new Error("snapshot_project_milestone_still_referenced");
      if (
        !next ||
        (encodeStateValue(next) !== encodeStateValue(old) &&
          next.generation !== old.generation + 1)
      )
        throw new Error("snapshot_project_generation_invalid");
    }
  }
}

/**
 * 一件の仕事について終了後の参照と実資源を照合する。
 * @responsibility 状態名だけで終了記録を削除しない。
 * @trace ARCH-000004
 * @input current、Queue ID、取得済み保存Owner。
 * @returns 現在の仕事が閉じている場合だけtrue。
 * @precondition Snapshotは全体検証済み。
 * @postcondition 判断待ち・未解決回復・Lease残存を拒否済み。
 * @effect 所有するLeaseの不存在を読み取る。
 * @failure 観測不能はfalse。
 * @invariant Candidate本体と保護Authorityを削除しない。
 * @boundary 現在状態と実行排他。
 * @security 終了済みを認証・採用許可にしない。
 * @concurrency 同じ短期Ownerで評価する。
 */
export function queueIsClosed(
  current: Snapshot,
  queueId: string,
  owner: SnapshotObservations,
): boolean {
  try {
    if (current.schema !== owner.schema) return false;
    const queue = current.queueEntries.find((item) => item.queueId === queueId);
    if (
      !queue ||
      !["completed", "cancelled"].includes(queue.state) ||
      queue.ownerGeneration !== null
    )
      return false;
    if (queue.singleTask) {
      return (
        queue.singleTask.phase === "settled" &&
        queue.workspaceId == null &&
        queue.singleTask.cleanupConfirmed &&
        queue.singleTask.recoveryIds.length === 0 &&
        !current.leaseIntents.some((item) => item.queueId === queueId) &&
        owner.leaseResourcesAbsent(
          leaseIdentity(
            current.repositoryBindingId,
            queue.projectId,
            queueId,
            "project-operation",
          ),
        )
      );
    }
    const project = current.projects.find(
      (item) =>
        item.projectId === queue.projectId &&
        (item.queueId === undefined || item.queueId === queue.queueId),
    );
    if (
      !project ||
      project.milestoneId !== queue.milestoneId ||
      !["accepted", "cancelled"].includes(project.milestone.state) ||
      project.tasks.some(
        (task) =>
          !["completed", "failed", "cancelled", "superseded"].includes(
            task.state,
          ) ||
          !task.cleanupConfirmed ||
          task.recoveryUnresolved ||
          task.recoveryObligations.some((item) => item.phase !== "settled"),
      )
    )
      return false;
    if (
      current.leaseIntents.some((item) => item.queueId === queueId) ||
      hasQueueClosureBlocker(current, queue)
    )
      return false;
    if (project.tasks.some((task) => task.candidateId !== null)) {
      const receipt = current.results.find(
        (item) =>
          item.queueId === queueId &&
          item.kind === "adoption" &&
          item.identity === queue.resultReference,
      );
      const candidate = current.results.find(
        (item) => item.queueId === queueId && item.kind === "integration",
      );
      if (
        !receipt ||
        !candidate ||
        !isStateObject(receipt.value) ||
        !isStateObject(candidate.value) ||
        receipt.value.status !== "completed" ||
        receipt.value.cleanupConfirmed !== true ||
        receipt.value.beforeRevision !== candidate.value.baseRevision ||
        !Array.isArray(receipt.value.changedPaths) ||
        !Array.isArray(candidate.value.changedPaths) ||
        encodeStateValue([...receipt.value.changedPaths].sort()) !==
          encodeStateValue([...candidate.value.changedPaths].sort())
      )
        return false;
    }
    const anotherLeaseOnSamePath = current.queueEntries.some(
      (entry) =>
        entry.queueId !== queueId &&
        (entry.workspaceId ?? null) === (queue.workspaceId ?? null) &&
        current.leaseIntents.some(
          (intent) =>
            intent.queueId === entry.queueId && intent.phase === "lock_owned",
        ),
    );
    if (
      anotherLeaseOnSamePath &&
      current.leaseEvidence.some(
        (item) =>
          item.projectId === queue.projectId &&
          item.content.queueId === queueId &&
          item.content.disposition !== "acquired",
      )
    )
      return true;
    return owner.leaseResourcesAbsent(
      leaseIdentity(
        current.repositoryBindingId,
        queue.projectId,
        queueId,
        "project-operation",
        queue.workspaceId,
      ),
    );
  } catch {
    return false;
  }
}
