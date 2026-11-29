/**
 * Workspaceと統合結果の値検査と純粋な遷移・投影を所有する。
 * @responsibility I/Oや新しい権限を発行せず、モデル固有の受入条件を判定する。
 * @trace ARCH-000008
 */
import { hashStateText } from "../composition/validation.ts";
import { createHash } from "node:crypto";
import type { Snapshot } from "../composition/types.ts";

import { historyRow } from "../history/validation.ts";
import {
  encodeStateValue,
  isStateObject,
  hasStateKeys,
  leaseScopeOccupied,
  leaseScopesConflict,
} from "../composition/validation.ts";
import type {
  RepositoryWorktreeResult,
  WorkspaceMergeReceiptRecord,
  WorkspaceMergeRecord,
  WorkspaceMergeReceipt,
  WorkspaceRecord,
} from "./types.ts";

/** 観測結果は状態と対象Queueに結合し、選択以外では所属を変更しない。 @trace ARCH-000004 */
export function prepareWorkspaceObservationUpdate(
  current: Snapshot,
  projectId: string,
  queueId: string,
  workspaceId: string,
  expectedGeneration: number,
  observation: RepositoryWorktreeResult,
  operation: "create" | "discard" | "observe" | "select",
) {
  const queue = current.queueEntries.find(
    (entry) => entry.projectId === projectId && entry.queueId === queueId,
  );
  if (!queue || leaseScopeOccupied(current, workspaceId))
    return blocked("coordinator_workspace_lease_mismatch");
  const previous = current.workspaces.find(
    (record) => record.workspaceId === workspaceId,
  );
  if (!previous || previous.generation !== expectedGeneration)
    return blocked("coordinator_workspace_generation_conflict");
  if (
    (operation !== "select" && queue.workspaceId !== workspaceId) ||
    (operation === "select" &&
      !current.queueEntries.some(
        (entry) =>
          entry.projectId === projectId && entry.workspaceId === workspaceId,
      ))
  )
    return blocked("coordinator_workspace_target_mismatch");
  const git = observation.observation;
  const ready =
    operation !== "discard" &&
    previous.phase !== "discarding" &&
    observation.status === "completed" &&
    git?.registered === true &&
    git.directoryPresent &&
    git.head !== null &&
    git.head === git.branchHead &&
    (previous.phase !== "creating" ||
      (git.head === previous.baseCommit &&
        git.head === previous.pending?.expectedHead &&
        (operation === "create" || git.dirty === false) &&
        !git.locked &&
        !git.prunable));
  if (
    operation === "select" &&
    queue.workspaceId !== workspaceId &&
    (!ready || !git || git.locked || git.prunable)
  )
    return blocked(
      observation.status === "blocked"
        ? observation.reason
        : "coordinator_workspace_selection_unconfirmed",
    );
  const next: WorkspaceRecord = {
    ...previous,
    generation: expectedGeneration + 1,
    head: ready && git?.head ? git.head : previous.head,
    phase: ready ? "ready" : previous.phase,
    pending: ready ? null : previous.pending,
    lastResult: observation,
    primaryFailure:
      previous.primaryFailure ??
      (observation.status === "blocked" ? observation.reason : null),
  };
  if (operation === "create")
    return prepareWorkspaceCreationUpdate(
      current,
      projectId,
      queueId,
      workspaceId,
      expectedGeneration,
      next,
    );
  if (operation === "discard")
    return prepareWorkspaceDiscardUpdate(
      current,
      projectId,
      queueId,
      workspaceId,
      expectedGeneration,
      next,
    );
  return prepareWorkspaceUpdate(
    current,
    queue,
    workspaceId,
    expectedGeneration,
    next,
  );
}

/** 新規作成の意図とその結果だけを、既存のQueue・世代CASへ接続する。 @trace ARCH-000004 */
export function prepareWorkspaceCreationUpdate(
  current: Snapshot,
  projectId: string,
  queueId: string,
  workspaceId: string,
  expectedGeneration: number,
  next: WorkspaceRecord,
) {
  const queue = current.queueEntries.find(
    (entry) => entry.projectId === projectId && entry.queueId === queueId,
  );
  const previous = current.workspaces.find(
    (record) => record.workspaceId === workspaceId,
  );
  if (!queue || leaseScopeOccupied(current, workspaceId))
    return blocked("coordinator_workspace_lease_mismatch");
  if ((previous?.generation ?? 0) !== expectedGeneration)
    return blocked("coordinator_workspace_generation_conflict");
  if (
    expectedGeneration === 0
      ? previous !== undefined ||
        next.phase !== "creating" ||
        next.pending?.kind !== "create" ||
        next.pending.expectedHead !== next.baseCommit ||
        next.pending.discardChanges ||
        next.head !== next.baseCommit ||
        next.holdUntil !== null ||
        next.primaryFailure !== null ||
        next.lastResult !== null
      : previous?.phase !== "creating" ||
        previous.pending?.kind !== "create" ||
        (next.phase !== "creating" && next.phase !== "ready") ||
        next.baseCommit !== previous.baseCommit ||
        next.name !== previous.name ||
        next.holdUntil !== null ||
        !next.lastResult ||
        (next.phase === "creating" &&
          encodeStateValue(next.pending) !== encodeStateValue(previous.pending))
  )
    return blocked("coordinator_workspace_record_invalid");
  return prepareWorkspaceUpdate(
    current,
    queue,
    workspaceId,
    expectedGeneration,
    next,
  );
}

/** 廃棄の意図・Git結果・確定済み記録の除去だけを既存CASに接続する。 @trace ARCH-000004 */
export function prepareWorkspaceDiscardUpdate(
  current: Snapshot,
  projectId: string,
  queueId: string,
  workspaceId: string,
  expectedGeneration: number,
  next: WorkspaceRecord | null,
  now: () => number = Date.now,
) {
  const queue = current.queueEntries.find(
    (entry) => entry.projectId === projectId && entry.queueId === queueId,
  );
  const previous = current.workspaces.find(
    (record) => record.workspaceId === workspaceId,
  );
  if (!queue || leaseScopeOccupied(current, workspaceId))
    return blocked("coordinator_workspace_lease_mismatch");
  if (!previous || previous.generation !== expectedGeneration)
    return blocked("coordinator_workspace_generation_conflict");
  if (previous.holdUntil !== null) return blocked("coordinator_workspace_held");
  if (next === null) {
    if (previous.phase !== "discarding" || previous.pending?.kind !== "discard")
      return blocked("coordinator_workspace_disposal_unconfirmed");
  } else if (
    next.phase !== "discarding" ||
    next.pending?.kind !== "discard" ||
    next.pending.expectedHead !== previous.head ||
    (previous.pending?.kind === "discard" &&
      encodeStateValue(next.pending) !== encodeStateValue(previous.pending)) ||
    encodeStateValue(next) !==
      encodeStateValue({
        ...previous,
        generation: expectedGeneration + 1,
        phase: "discarding",
        pending: next.pending,
        lastResult:
          previous.phase === "discarding"
            ? next.lastResult
            : previous.lastResult,
        primaryFailure:
          previous.primaryFailure ??
          (previous.phase === "discarding" &&
          next.lastResult?.status === "blocked"
            ? next.lastResult.reason
            : null),
      })
  )
    return blocked("coordinator_workspace_record_invalid");
  return prepareWorkspaceUpdate(
    current,
    queue,
    workspaceId,
    expectedGeneration,
    next,
    now,
  );
}

/** 長期Leaseを発行しない表示名・保留の変更を、現在のQueue・世代と使用状態で判定する。 @trace ARCH-000004 */
export function prepareWorkspaceMetadataUpdate(
  current: Snapshot,
  projectId: string,
  queueId: string,
  workspaceId: string,
  expectedGeneration: number | undefined,
  update: Readonly<{ kind: "rename" | "hold"; value: string | null }>,
  resourcesAbsent: () => boolean,
) {
  const queue = current.queueEntries.find(
    (entry) => entry.queueId === queueId && entry.projectId === projectId,
  );
  if (!queue) return blocked("coordinator_lease_binding_invalid");
  if (leaseScopeOccupied(current, workspaceId))
    return blocked("coordinator_lease_unavailable");
  if (!resourcesAbsent())
    return blocked("coordinator_lease_preexisting_resource");
  const previous = current.workspaces.find(
    (entry) => entry.workspaceId === workspaceId,
  );
  if (
    expectedGeneration !== undefined &&
    expectedGeneration !== (previous?.generation ?? 0)
  )
    return blocked("coordinator_workspace_generation_conflict");
  if (!previous) return blocked("coordinator_workspace_not_found");
  if (queue.workspaceId !== workspaceId)
    return blocked("coordinator_workspace_target_mismatch");
  if (update.kind === "rename") {
    if (previous.phase !== "ready" || !validWorkspaceDisplayName(update.value))
      return blocked("coordinator_workspace_name_invalid");
  } else if (
    update.kind !== "hold" ||
    previous.phase !== "ready" ||
    (update.value !== null &&
      (typeof update.value !== "string" ||
        !Number.isFinite(Date.parse(update.value))))
  )
    return blocked("coordinator_workspace_hold_invalid");
  return prepareWorkspaceUpdate(
    current,
    queue,
    workspaceId,
    previous.generation,
    {
      ...previous,
      generation: previous.generation + 1,
      ...(update.kind === "rename"
        ? { name: update.value }
        : { holdUntil: update.value }),
    },
  );
}

/** 正式操作が受け付けたWorkspace変更の共通不変条件を確認する。 @trace ARCH-000004 */
function prepareWorkspaceUpdate(
  current: Snapshot,
  queue: Snapshot["queueEntries"][number],
  workspaceId: string,
  expectedGeneration: number,
  nextRecord: WorkspaceRecord | null,
  now?: () => number,
) {
  const { queueId } = queue;
  const previous = current.workspaces.find(
    (entry) => entry.workspaceId === workspaceId,
  );
  if ((previous?.generation ?? 0) !== expectedGeneration)
    return blocked("coordinator_workspace_generation_conflict");
  if (queue.workspaceId != null && queue.workspaceId !== workspaceId)
    return blocked("coordinator_workspace_target_mismatch");
  if (
    nextRecord &&
    (!validWorkspace(nextRecord) ||
      nextRecord.workspaceId !== workspaceId ||
      nextRecord.generation !== expectedGeneration + 1)
  )
    return blocked("coordinator_workspace_record_invalid");
  // 対象Queueから実行先を判定する。Directと帰属不明のTaskは競合扱いにする。
  const unrelatedQueues = new Set(
    current.queueEntries
      .filter((entry) => !leaseScopesConflict(workspaceId, entry.workspaceId))
      .map((entry) => entry.queueId),
  );
  const singleTaskBusy = current.queueEntries.some(
    (entry) =>
      !unrelatedQueues.has(entry.queueId) &&
      entry.singleTask &&
      (entry.singleTask.phase !== "settled" ||
        !entry.singleTask.cleanupConfirmed ||
        entry.singleTask.recoveryIds.length > 0),
  );
  const busy =
    singleTaskBusy ||
    current.projects
      .filter(
        (entry) =>
          entry.queueId === undefined || !unrelatedQueues.has(entry.queueId),
      )
      .some((entry) =>
        entry.tasks.some(
          (task) =>
            [
              "starting",
              "running",
              "cleanup_pending",
              "recovery_required",
            ].includes(task.state) ||
            task.recoveryUnresolved ||
            task.recoveryObligations.some(
              (obligation) => obligation.phase !== "settled",
            ),
        ),
      );
  if (busy) return blocked("coordinator_workspace_in_use_or_unresolved");
  if (
    (nextRecord?.phase === "discarding" || nextRecord === null) &&
    current.queueEntries.some(
      (entry) =>
        entry.workspaceId === workspaceId &&
        entry.queueId !== queueId &&
        !["completed", "cancelled"].includes(entry.state),
    )
  )
    return blocked("coordinator_workspace_other_queue_pending");
  if (
    nextRecord?.phase === "discarding" &&
    previous?.holdUntil !== null &&
    previous?.holdUntil !== undefined
  )
    return blocked("coordinator_workspace_held");
  if (
    nextRecord === null &&
    (!now ||
      previous?.lastResult?.worktreeRemoved !== true ||
      previous.lastResult.branchRemoved !== true ||
      previous.lastResult.workspaceDirectoryRetained !== false)
  )
    return blocked("coordinator_workspace_disposal_unconfirmed");
  const workspaces = current.workspaces.filter(
    (entry) => entry.workspaceId !== workspaceId,
  );
  if (nextRecord) workspaces.push(nextRecord);
  return completed("coordinator_workspace_record_saved", {
    next: {
      ...current,
      workspaces,
      queueEntries: current.queueEntries.map((entry) =>
        entry.queueId === queueId ||
        (nextRecord === null && entry.workspaceId === workspaceId)
          ? {
              ...entry,
              workspaceId: nextRecord === null ? null : workspaceId,
              ...(nextRecord === null &&
              !["completed", "cancelled"].includes(entry.state)
                ? { state: "cancelled" as const, resumeCondition: null }
                : {}),
              generation: entry.generation + 1,
            }
          : entry,
      ),
      historyPending:
        nextRecord === null && now
          ? [
              ...current.historyPending,
              historyRow(
                {
                  id: `workspace-${workspaceId}`,
                  occurredAt: new Date(now()).toISOString(),
                  outcome: "cancelled",
                  primaryFailure: previous?.primaryFailure ? "cleanup" : null,
                  cleanup: "confirmed",
                },
                now(),
              ),
            ]
          : current.historyPending,
    },
    value: nextRecord,
  });
}

/**
 * 候補生成の完了形を元の外側freezeだけで構築する。
 * @responsibility 保存完了でない既存三fieldを保持する。
 * @trace ARCH-000004
 * @input reason: 固定理由、value: 局所値。
 * @returns 既存完了封筒。
 * @precondition 局所検査済み。
 * @postcondition nested値はfreeze・cloneしない。
 * @effect N/A: 値構築のみ。
 * @failure N/A: 判定は用途別関数。
 * @invariant 保存・認可成立を表さない。
 * @boundary 非公開constructor。
 * @security Authorityなし。
 * @concurrency N/A: 状態なし。
 */
function completed<T>(reason: string, value: T) {
  return Object.freeze({ status: "completed" as const, reason, value });
}

/**
 * 拒否形を元の五fieldと外側freezeで構築する。
 * @responsibility 候補生成の拒否を保存失敗と混同しない。
 * @trace ARCH-000004
 * @input reason: 元の固定理由。
 * @returns 回復参照なしの拒否。
 * @precondition I/O未発行。
 * @postcondition 回復義務を生成しない。
 * @effect N/A: 値構築のみ。
 * @failure N/A: 判定は用途別関数。
 * @invariant 保存Ownerの失敗を覆わない。
 * @boundary 非公開constructor。
 * @security 秘密・Authorityなし。
 * @concurrency N/A: 状態なし。
 */
function blocked(reason: string) {
  return Object.freeze({
    status: "blocked" as const,
    reason,
    value: null,
    manualRecoveryRequired: false,
    recoveryId: null,
  });
}

/**
 * 確定マージのレシートの保存候補を同じIdentityへ限定する。
 * @responsibility 結果本文の不変・Queue所属と同内容再入場を判定する。
 * @trace ARCH-000004、ARCH-000008
 * @input current: 元Snapshot、binding: 保存結合の値、record: 確定マージ結果。
 * @returns 既存結果封筒の変更候補又は投影、拒否時は元の固定理由。
 * @precondition 同じ短期保存Ownerがfresh SnapshotとRepository結合を検証している。
 * @postcondition 入力と対象外区画を変更しない。
 * @effect N/A: メモリ内の値操作だけ。
 * @failure 元の判定順と拒否理由を維持する。
 * @invariant 候補のcompletedを耐久保存・認可・実資源終了の証明へ読み替えない。
 * @boundary Coordinator専用メモリ投影と、別Ownerが持つ単一Writer。
 * @security 値はAuthorityではなく、保存Ownerや任意callbackを公開しない。
 * @concurrency 保存CASと現在Owner再確認・解放は既存Writerが行う。
 */

export function prepareWorkspaceMergeReceipt(
  current: Snapshot,
  binding: Pick<
    WorkspaceMergeReceiptRecord,
    "repositoryBindingId" | "projectId" | "milestoneId" | "queueId"
  >,
  record: Pick<WorkspaceMergeReceiptRecord, "identity" | "value">,
) {
  const value: WorkspaceMergeReceiptRecord = {
    contract: WORKSPACE_MERGE_RECEIPT_CONTRACT,
    repositoryBindingId: binding.repositoryBindingId,
    projectId: binding.projectId,
    milestoneId: binding.milestoneId,
    queueId: binding.queueId,
    identity: record.identity,
    contentHash: hashStateText(encodeStateValue(record.value)),
    value: record.value,
  };
  if (!validWorkspaceMergeReceiptRecord(value))
    return blocked("coordinator_result_invalid");
  const queue = current.queueEntries.find(
    (item) => item.queueId === binding.queueId,
  );
  const receipt = value.value;
  const workspace = current.workspaces.find(
    (item) => item.workspaceId === receipt.workspaceId,
  );
  const confirmed = workspace?.merge;
  if (
    !queue ||
    !workspace ||
    !confirmed ||
    queue.workspaceId !== workspace.workspaceId ||
    queue.projectId !== binding.projectId ||
    queue.milestoneId !== binding.milestoneId ||
    confirmed.queueId !== queue.queueId ||
    receipt.operationId !== confirmed.operationId ||
    receipt.baseCommit !== workspace.baseCommit ||
    receipt.sourceCommit !== confirmed.sourceCommit ||
    receipt.targetBranch !== confirmed.targetBranch ||
    receipt.expectedTargetHead !== confirmed.expectedTargetHead ||
    receipt.mergeCommit !== confirmed.mergeCommit
  )
    return blocked("coordinator_result_binding_invalid");
  const old = current.results.find(
    (item) =>
      item.projectId === value.projectId && item.identity === value.identity,
  );
  if (old && encodeStateValue(old) !== encodeStateValue(value))
    return blocked("coordinator_result_identity_conflict");
  return completed("coordinator_result_durable", {
    next: old ? null : { ...current, results: [...current.results, value] },
    value: { written: true as const },
  });
}

/**
 * Workspace現在値の閉じた保存形式を検査する。
 * @responsibility 旧値・欠落・追加項目・不正相関を拒否する。
 * @trace ARCH-000004
 * @input value: 未検証JSON値。
 * @returns 新形式として有効か。
 * @precondition JSONをdecodeした値だけを渡す。
 * @postcondition 形式検査をGit実状態の成立にしない。
 * @effect N/A: 値検査のみ。
 * @failure 不正値はfalse。
 * @invariant unknownを成功に補完しない。
 * @boundary Snapshotのcodec。
 * @security 外部Authorityを作らない。
 * @concurrency N/A: 局所処理。
 */
export function validWorkspace(value: unknown): value is WorkspaceRecord {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  if (
    Object.keys(record)
      .filter((key) => key !== "merge")
      .sort()
      .join(",") !==
    "baseCommit,generation,head,holdUntil,lastResult,name,pending,phase,primaryFailure,workspaceId"
  )
    return false;
  if (!validWorkspaceDisplayName(record.name)) return false;
  if (
    Object.hasOwn(record, "merge") &&
    record.merge !== null &&
    (!validWorkspaceMerge(record.merge) ||
      (record.phase !== "ready" && record.phase !== "discarding"))
  )
    return false;
  if (
    !(
      record.primaryFailure === null ||
      (typeof record.primaryFailure === "string" &&
        /^worktree_[a-z_]+$/u.test(record.primaryFailure))
    )
  )
    return false;
  if (
    typeof record.workspaceId !== "string" ||
    !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u.test(
      record.workspaceId,
    ) ||
    !Number.isSafeInteger(record.generation) ||
    Number(record.generation) < 1 ||
    ![record.baseCommit, record.head].every(
      (item) =>
        typeof item === "string" &&
        /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u.test(item),
    ) ||
    !["creating", "ready", "discarding"].includes(String(record.phase)) ||
    !(
      record.holdUntil === null ||
      (typeof record.holdUntil === "string" &&
        Number.isFinite(Date.parse(record.holdUntil)))
    )
  )
    return false;
  if (record.phase === "ready" && record.pending !== null) return false;
  if (record.pending !== null) {
    if (typeof record.pending !== "object" || Array.isArray(record.pending))
      return false;
    const pending = record.pending as Record<string, unknown>;
    if (
      Object.keys(pending).sort().join(",") !==
        "discardChanges,expectedHead,kind,operationId" ||
      typeof pending.operationId !== "string" ||
      !/^[a-f0-9-]{36}$/u.test(pending.operationId) ||
      pending.kind !== (record.phase === "creating" ? "create" : "discard") ||
      pending.expectedHead !== record.head ||
      typeof pending.discardChanges !== "boolean"
    )
      return false;
  } else if (record.phase !== "ready") return false;
  if (record.lastResult !== null) {
    if (
      typeof record.lastResult !== "object" ||
      Array.isArray(record.lastResult)
    )
      return false;
    const result = record.lastResult as Record<string, unknown>;
    if (
      Object.keys(result).sort().join(",") !==
        "branch,branchRemoved,effectIssued,expectedCommit,observation,reason,relativePath,status,workspaceDirectoryRetained,workspaceId,worktreeRemoved" ||
      result.workspaceId !== record.workspaceId ||
      !["completed", "blocked"].includes(String(result.status)) ||
      typeof result.reason !== "string" ||
      !/^worktree_[a-z_]+$/u.test(result.reason) ||
      !(
        result.relativePath === null ||
        result.relativePath ===
          `.crdd/workspaces/${record.workspaceId}/worktree`
      ) ||
      !(
        result.branch === null ||
        result.branch === `crdd/workspace/${record.workspaceId}`
      ) ||
      !(
        result.expectedCommit === null ||
        (typeof result.expectedCommit === "string" &&
          /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u.test(result.expectedCommit))
      ) ||
      typeof result.effectIssued !== "boolean" ||
      ![
        result.worktreeRemoved,
        result.branchRemoved,
        result.workspaceDirectoryRetained,
      ].every((item) => item === null || typeof item === "boolean")
    )
      return false;
    if (result.observation !== null) {
      if (
        !result.observation ||
        typeof result.observation !== "object" ||
        Array.isArray(result.observation)
      )
        return false;
      const observation = result.observation as Record<string, unknown>;
      if (
        Object.keys(observation).sort().join(",") !==
          "branchHead,directoryPresent,dirty,head,locked,prunable,registered" ||
        ![
          observation.registered,
          observation.directoryPresent,
          observation.locked,
          observation.prunable,
        ].every((item) => typeof item === "boolean") ||
        ![observation.head, observation.branchHead].every(
          (item) =>
            item === null ||
            (typeof item === "string" &&
              /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u.test(item)),
        ) ||
        !(observation.dirty === null || typeof observation.dirty === "boolean")
      )
        return false;
    }
  }
  return true;
}

/** 通常コミットの確定マージ結果を検査する。 */
export function validWorkspaceMerge(
  value: unknown,
): value is WorkspaceMergeRecord {
  if (
    !isStateObject(value) ||
    !hasStateKeys(value, [
      "operationId",
      "queueId",
      "sourceCommit",
      "targetBranch",
      "expectedTargetHead",
      "mergeCommit",
    ])
  )
    return false;
  const oid = (id: unknown) =>
    typeof id === "string" && /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u.test(id);
  return (
    typeof value.operationId === "string" &&
    /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u.test(value.operationId) &&
    typeof value.queueId === "string" &&
    WORKSPACE_BINDING_IDENTITY.test(value.queueId) &&
    typeof value.targetBranch === "string" &&
    /^[A-Za-z0-9][A-Za-z0-9._/-]*$/u.test(value.targetBranch) &&
    oid(value.sourceCommit) &&
    oid(value.expectedTargetHead) &&
    oid(value.mergeCommit)
  );
}

/**
 * 公開結果の閉じた保存値を確認する。
 * @responsibility 旧入力と統合保存で同じ結果契約を検証する。
 * @trace ARCH-000005
 * @input value: JSONから復号した値。
 * @returns 既存結果Recordとして有効か。
 * @precondition getterやtoJSONを持たないJSON値を渡す。
 * @postcondition 結合ID、kind、Identity、内容Hashを確認する。
 * @effect N/A: 値の検証のみ。
 * @failure 不正形状はfalse。
 * @invariant 結果Recordの受理を実適用や既読へ読み替えない。
 * @boundary 保存JSONと既存結果契約。
 * @security Authorityを生成しない。
 * @concurrency N/A: 同期の純粋検証。
 */
export function validWorkspaceMergeReceiptRecord(
  value: unknown,
): value is WorkspaceMergeReceiptRecord {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  return (
    JSON.stringify(Object.keys(record).sort()) ===
      JSON.stringify(
        [
          "contract",
          "repositoryBindingId",
          "projectId",
          "milestoneId",
          "queueId",
          "identity",
          "contentHash",
          "value",
        ].sort(),
      ) &&
    record.contract === WORKSPACE_MERGE_RECEIPT_CONTRACT &&
    validWorkspaceMergeReceipt(record.value, record.queueId) &&
    record.identity === `workspace-merge-${record.value.operationId}` &&
    [record.repositoryBindingId, record.projectId, record.queueId].every(
      (id) => typeof id === "string" && WORKSPACE_BINDING_IDENTITY.test(id),
    ) &&
    ((typeof record.milestoneId === "string" &&
      WORKSPACE_BINDING_IDENTITY.test(record.milestoneId)) ||
      record.milestoneId === null) &&
    record.contentHash ===
      createHash("sha256").update(encodeStateValue(record.value)).digest("hex")
  );
}

/** 確定したレシートを、後続の状態更新でも同じ本文で保持する。 @trace ARCH-000008 */
export function retainsWorkspaceMergeReceipts(
  current: readonly WorkspaceMergeReceiptRecord[],
  next: readonly WorkspaceMergeReceiptRecord[],
): boolean {
  if (current.length > next.length) return false;
  if (current.length === 0 || current === next) return true;
  const records = new Set(next.map((record) => encodeStateValue(record)));
  return current.every((record) => records.has(encodeStateValue(record)));
}

function validWorkspaceMergeReceipt(
  value: unknown,
  queueId: unknown,
): value is WorkspaceMergeReceipt {
  if (
    !isStateObject(value) ||
    !hasStateKeys(value, [
      "recordKind",
      "workspaceId",
      "baseCommit",
      "operationId",
      "sourceCommit",
      "targetBranch",
      "expectedTargetHead",
      "mergeCommit",
    ])
  )
    return false;
  const { recordKind, workspaceId, baseCommit, ...merge } = value;
  return (
    recordKind === "workspace-merge" &&
    typeof workspaceId === "string" &&
    /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u.test(workspaceId) &&
    isWorkspaceCommitId(baseCommit) &&
    validWorkspaceMerge({ ...merge, queueId })
  );
}

export const WORKSPACE_MERGE_RECEIPT_CONTRACT =
  "crdd-execution-model/workspace-merge-receipt/v1" as const;

const WORKSPACE_BINDING_IDENTITY = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,511}$/u;

const COMMIT_ID = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u;

/**
 * 説明用の一行名を検査する。
 * @responsibility 制御文字・空名・過大入力をMessageへ流さない。
 * @trace ARCH-000009
 * @input value: 任意表示名。
 * @returns 説明用として有効か。
 * @precondition N/A: 未検証値も受け付ける。
 * @postcondition Identity・認可判定は変えない。
 * @effect N/A: 値検査。
 * @failure 不正値はfalse。
 * @invariant nullは名前省略。
 * @boundary 同一Process。
 * @security Shell・Ref用の安全性を意味しない。
 * @concurrency N/A: 状態なし。
 */
export function validWorkspaceDisplayName(
  value: unknown,
): value is string | null {
  return (
    value === null ||
    (typeof value === "string" &&
      value.trim() === value &&
      value.length > 0 &&
      !/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(value))
  );
}

/**
 * Workspaceの固定Commit ID文法を検査する。
 * @responsibility SHA-1／SHA-256の既存閉形式だけを判定する。
 * @trace ARCH-000004
 * @input value: 未信頼のCommit ID候補。
 * @returns 固定文法に一致する文字列だけtrue。
 * @precondition N/A: 任意値を拒否できる。
 * @postcondition 検査に使う可変実体を利用側へ返さない。
 * @effect N/A: 純粋な値検査。
 * @failure 不正値はfalse。
 * @invariant 文法一致からCommitの存在・採用・権限を推定しない。
 * @boundary Domainの値とVersion Controlの技術操作。
 * @security 正規表現の変更口を公開しない。
 * @concurrency N/A: 共有可変状態を更新しない。
 */
export function isWorkspaceCommitId(value: unknown): value is string {
  return typeof value === "string" && COMMIT_ID.test(value);
}
