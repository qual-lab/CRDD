/**
 * Workspaceと統合結果の完成した保存・読取り操作を提供する。
 * @responsibility 共通保存処理へ接続し、既存の排他・改訂検査・通知順序を維持する。
 * @trace ARCH-000008
 */

import { acquireLock, type Lock } from "@qual-lab/crdd-lock";
import {
  blocked,
  completed,
  type StorageRootInput,
  type StoreResult,
} from "../storage/lock.ts";
import {
  observeSnapshotLeaseResources,
  withSnapshotOperation,
  workspaceManagementIdentity,
  workspaceManagementResourcesAbsent,
  workspaceRegistrationIdentity,
} from "../composition/crud.ts";
import {
  encodeStateValue,
  isStateObject,
  leaseIdentity,
  leaseScopeOccupied,
  snapshotStateRecord,
  validId,
} from "../composition/validation.ts";
import type { Snapshot } from "../composition/types.ts";
import type {
  RepositoryWorktreeResult,
  WorkspaceMergeRecord,
  WorkspaceRecord,
} from "./types.ts";

import {
  prepareIntegrationRecordCreation,
  prepareWorkspaceCreationUpdate,
  prepareWorkspaceDiscardUpdate,
  prepareWorkspaceObservationUpdate,
  prepareWorkspaceMetadataUpdate,
  validWorkspaceMerge,
} from "./validation.ts";

/** 対象固有の管理処置と、Repository全体の管理処置の相互排他を取得する。 @trace ARCH-000004 */
export function beginWorkspaceOperation(
  repository: StorageRootInput,
  binding: string,
  projectId: string,
  queueId: string,
  workspaceId: string,
  operation: "create" | "discard" | "observe" | "select" | "merge",
  requestedMergeOperationId?: string,
  mergeSourceCommit?: string,
) {
  type WorktreeChange = Readonly<{
    generation: number | null;
    linkedToProject: boolean;
    record: WorkspaceRecord | null;
    hasCompletedMergeEvidence: boolean;
    legacyCandidateRetirementAllowed: boolean;
    retireLegacyCandidate(
      expectedGeneration: number,
      observation: Readonly<{
        status: string;
        reason: string;
        name: string;
        commitId: string | null;
        present: boolean | null;
      }>,
    ): StoreResult<WorkspaceRecord | null>;
    isHeld(): boolean;
    beginGitRegistration(): StoreResult<null>;
    endGitRegistration(): void;
    completeMerge(
      expectedGeneration: number,
      next: WorkspaceMergeRecord,
      currentHead: boolean,
    ): StoreResult<WorkspaceRecord | null>;
    save(
      expectedGeneration: number,
      next: WorkspaceRecord | null,
    ): StoreResult<WorkspaceRecord | null>;
    saveObservation(
      expectedGeneration: number,
      result: RepositoryWorktreeResult,
    ): StoreResult<WorkspaceRecord | null>;
    release(): StoreResult<Readonly<{ released: true }>>;
  }>;
  if (
    ![binding, projectId, queueId, workspaceId].every(validId) ||
    (operation !== "create" &&
      operation !== "discard" &&
      operation !== "observe" &&
      operation !== "select" &&
      operation !== "merge") ||
    (operation === "merge"
      ? !validId(requestedMergeOperationId)
      : requestedMergeOperationId !== undefined ||
        mergeSourceCommit !== undefined)
  )
    return blocked<WorktreeChange>("coordinator_lease_identity_invalid");
  const repositoryIdentity = leaseIdentity(
    binding,
    projectId,
    queueId,
    "project-operation",
  );
  const scoped = operation === "create" || operation === "discard";
  const identity = scoped
    ? workspaceManagementIdentity(binding, workspaceId)
    : repositoryIdentity;
  let acquired: Lock | null = null;
  const result = withSnapshotOperation<WorktreeChange>(
    repository,
    binding,
    (current, owner) => {
      const queue = current.queueEntries.find(
        (entry) => entry.projectId === projectId && entry.queueId === queueId,
      );
      if (!queue) return blocked("coordinator_lease_binding_invalid");
      if (
        ((operation === "observe" || operation === "merge") &&
          queue.workspaceId !== workspaceId) ||
        (operation === "select" &&
          queue.workspaceId != null &&
          queue.workspaceId !== workspaceId)
      )
        return blocked("coordinator_workspace_target_mismatch");
      for (const item of current.workspaces) {
        if (operation === "merge" && item.candidate?.phase === "merging")
          return blocked("coordinator_workspace_merge_pending");
      }
      if (leaseScopeOccupied(current, workspaceId))
        return blocked("coordinator_lease_unavailable");
      const { absent, area } = observeSnapshotLeaseResources(
        owner.repositoryRoot,
        repositoryIdentity,
      );
      if (!absent) return blocked("workspace_operation_lock_present", true);
      if (
        !workspaceManagementResourcesAbsent(
          owner.repositoryRoot,
          binding,
          scoped ? workspaceId : undefined,
        ) ||
        !observeSnapshotLeaseResources(
          owner.repositoryRoot,
          leaseIdentity(
            binding,
            projectId,
            queueId,
            "project-operation",
            workspaceId,
          ),
        ).absent
      )
        return blocked("workspace_operation_lock_present", true);
      if (area.status !== "ready")
        return blocked("coordinator_workspace_operation_unconfirmed");
      const locked = acquireLock({
        directory: area.directory,
        name: `coordinator.lease.${identity}.lock`,
        identity,
      });
      if (locked.status !== "acquired")
        return blocked(
          "workspace_operation_lock_requires_manual_review",
          !locked.cleanupConfirmed || locked.reason === "lock_exists",
        );
      const lock = locked.lock;
      acquired = lock;
      let registration: Lock | null = null;
      let registrationReleaseConfirmed = true;
      const isHeld = () =>
        lock.assertLive() && (registration?.assertLive() ?? true);
      const endGitRegistration = () => {
        if (!registration) return;
        const owned = registration;
        registration = null;
        try {
          registrationReleaseConfirmed = owned.release();
        } catch {
          registrationReleaseConfirmed = false;
        }
      };
      const rootHash = owner.repositoryRootHash;
      const storage = { directory: owner.repositoryRoot };
      const record =
        current.workspaces.find((item) => item.workspaceId === workspaceId) ??
        null;
      const linkedToProject = current.queueEntries.some(
        (entry) =>
          entry.projectId === projectId && entry.workspaceId === workspaceId,
      );
      const canRetire = (snapshot: Snapshot) =>
        !snapshot.queueEntries.some(
          (entry) =>
            entry.workspaceId === workspaceId &&
            entry.queueId !== queueId &&
            !entry.historySettled,
        );
      const save = (
        update: (fresh: Snapshot) => StoreResult<{
          next: Snapshot | null;
          value: WorkspaceRecord | null;
        }>,
      ) =>
        withSnapshotOperation(storage, binding, (fresh, storageOwner) => {
          if (storageOwner.repositoryRootHash !== rootHash || !isHeld())
            return blocked(
              "workspace_operation_lock_requires_manual_review",
              true,
            );
          return update(fresh);
        });
      return completed("coordinator_workspace_operation_locked", {
        next: null,
        value: Object.freeze({
          generation: record?.generation ?? null,
          record: operation !== "create" && linkedToProject ? record : null,
          hasCompletedMergeEvidence:
            operation === "merge" &&
            current.results.some(
              (entry) =>
                entry.kind === "adoption" &&
                entry.repositoryBindingId === binding &&
                entry.projectId === projectId &&
                entry.queueId === queueId &&
                entry.milestoneId === queue.milestoneId &&
                (entry.identity ===
                  `workspace-merge-${requestedMergeOperationId}` ||
                  (mergeSourceCommit !== undefined &&
                    isStateObject(entry.value) &&
                    entry.value.recordKind === "workspace-merge" &&
                    entry.value.workspaceId === workspaceId &&
                    entry.value.sourceCommit === mergeSourceCommit)),
            ),
          linkedToProject,
          legacyCandidateRetirementAllowed:
            operation === "merge" && canRetire(current),
          isHeld,
          beginGitRegistration() {
            if (
              (operation !== "create" && operation !== "discard") ||
              registration !== null ||
              !registrationReleaseConfirmed ||
              !lock.assertLive()
            )
              return blocked(
                "workspace_operation_lock_requires_manual_review",
                true,
              );
            const key = workspaceRegistrationIdentity(binding);
            const observed = observeSnapshotLeaseResources(
              owner.repositoryRoot,
              key,
            );
            if (
              observed.area.status !== "ready" ||
              observed.area.directory !== area.directory
            )
              return blocked(
                "workspace_operation_lock_requires_manual_review",
                true,
              );
            if (!observed.absent)
              return blocked("workspace_operation_lock_present");
            const held = acquireLock({
              directory: observed.area.directory,
              name: `coordinator.lease.${key}.lock`,
              identity: key,
            });
            if (held.status !== "acquired")
              return held.reason === "lock_exists" &&
                held.cleanupConfirmed &&
                held.descriptorClosed
                ? blocked("workspace_operation_lock_present")
                : blocked(
                    "workspace_operation_lock_requires_manual_review",
                    true,
                  );
            registration = held.lock;
            return completed("coordinator_workspace_registration_locked", null);
          },
          endGitRegistration,
          retireLegacyCandidate(expectedGeneration, observation) {
            const legacy = record?.candidate;
            if (
              operation !== "merge" ||
              !legacy ||
              !linkedToProject ||
              (legacy.phase !== "fixed" && legacy.phase !== "merged") ||
              !legacy.candidateCommit ||
              observation.status !== "completed" ||
              (observation.reason !== "reference_removed" &&
                observation.reason !== "reference_already_absent") ||
              observation.name !==
                `refs/heads/crdd/candidate/${workspaceId}/${legacy.request.operationId}` ||
              observation.commitId !== legacy.candidateCommit ||
              observation.present !== false
            )
              return blocked("coordinator_workspace_legacy_candidate_retained");
            return save((fresh) => {
              const stored = fresh.workspaces.find(
                (item) => item.workspaceId === workspaceId,
              );
              if (
                !stored ||
                stored.generation !== expectedGeneration ||
                !stored.candidate ||
                encodeStateValue(stored.candidate) !==
                  encodeStateValue(legacy) ||
                !canRetire(fresh)
              )
                return blocked("coordinator_workspace_generation_conflict");
              const updated = {
                ...stored,
                generation: stored.generation + 1,
                candidate: null,
              };
              return completed(
                "coordinator_workspace_legacy_candidate_retired",
                {
                  next: {
                    ...fresh,
                    workspaces: fresh.workspaces.map((item) =>
                      item === stored ? updated : item,
                    ),
                  },
                  value: updated,
                },
              );
            });
          },
          completeMerge(expectedGeneration, next, currentHead) {
            if (
              operation !== "merge" ||
              !validWorkspaceMerge(next) ||
              next.mergeCommit === null ||
              next.operationId !== requestedMergeOperationId ||
              next.queueId !== queueId
            )
              return blocked("coordinator_workspace_record_invalid");
            return save((fresh) => {
              const current = fresh.workspaces.find(
                (item) => item.workspaceId === workspaceId,
              );
              if (!current || current.generation !== expectedGeneration)
                return blocked("coordinator_workspace_generation_conflict");
              if (
                current.phase !== "ready" ||
                current.holdUntil !== null ||
                current.candidate !== null
              )
                return blocked("coordinator_workspace_not_ready");
              const updated = {
                ...current,
                generation: current.generation + 1,
                merge: next,
                head: next.sourceCommit,
              };
              const workspaces = fresh.workspaces.map((item) =>
                item === current ? updated : item,
              );
              const identity = `workspace-merge-${next.operationId}`;
              const value = {
                recordKind: "workspace-merge",
                workspaceId,
                baseCommit: current.baseCommit,
                operationId: next.operationId,
                sourceCommit: next.sourceCommit,
                targetBranch: next.targetBranch,
                expectedTargetHead: next.expectedTargetHead,
                mergeCommit: next.mergeCommit,
              };
              const prior = fresh.results.find(
                (entry) =>
                  entry.kind === "adoption" &&
                  entry.identity === identity &&
                  entry.repositoryBindingId === binding &&
                  entry.projectId === projectId &&
                  entry.queueId === queueId &&
                  entry.milestoneId === queue.milestoneId,
              );
              if (prior) {
                // 同じGit結果を別Branchで観測しても、元の品質受入結果と現在Workspaceを書き換えない。
                if (
                  !isStateObject(prior.value) ||
                  typeof prior.value.targetBranch !== "string" ||
                  encodeStateValue(prior.value) !==
                    encodeStateValue({
                      ...value,
                      targetBranch: prior.value.targetBranch,
                    })
                )
                  return blocked("coordinator_result_identity_conflict");
                return completed("coordinator_workspace_merge_recorded", {
                  next: null,
                  value: current,
                });
              }
              // 品質受入の確定結果だけを一度のCASで書く。仮の照合値は保存しない。
              const recorded = prepareIntegrationRecordCreation(
                { ...fresh, workspaces },
                {
                  repositoryBindingId: binding,
                  projectId,
                  queueId,
                  milestoneId: queue.milestoneId,
                },
                {
                  kind: "adoption",
                  identity,
                  value,
                },
              );
              if (recorded.status !== "completed") return recorded;
              const replace =
                currentHead &&
                encodeStateValue(current.merge ?? null) !==
                  encodeStateValue(next);
              const results = recorded.value.next?.results;
              return completed("coordinator_workspace_merge_recorded", {
                next:
                  replace || results
                    ? {
                        ...fresh,
                        workspaces: replace ? workspaces : fresh.workspaces,
                        results: results ?? fresh.results,
                      }
                    : null,
                value: replace ? updated : current,
              });
            });
          },
          save(expectedGeneration, next) {
            if (operation === "discard")
              return save((fresh) =>
                prepareWorkspaceDiscardUpdate(
                  fresh,
                  projectId,
                  queueId,
                  workspaceId,
                  expectedGeneration,
                  next,
                ),
              );
            if (operation !== "create" || !next)
              return blocked("coordinator_workspace_record_invalid");
            return save((fresh) =>
              prepareWorkspaceCreationUpdate(
                fresh,
                projectId,
                queueId,
                workspaceId,
                expectedGeneration,
                next,
              ),
            );
          },
          saveObservation(expectedGeneration, result) {
            if (operation === "merge")
              return blocked("coordinator_workspace_record_invalid");
            let captured: RepositoryWorktreeResult;
            try {
              const fixed: unknown = JSON.parse(encodeStateValue(result));
              if (!fixed || typeof fixed !== "object" || Array.isArray(fixed))
                return blocked("coordinator_workspace_record_invalid");
              captured = fixed as RepositoryWorktreeResult;
            } catch {
              return blocked("coordinator_workspace_record_invalid");
            }
            return save((fresh) =>
              prepareWorkspaceObservationUpdate(
                fresh,
                projectId,
                queueId,
                workspaceId,
                expectedGeneration,
                captured,
                operation,
              ),
            );
          },
          release() {
            endGitRegistration();
            const operationReleased = lock.release();
            return operationReleased && registrationReleaseConfirmed
              ? completed("coordinator_workspace_operation_unlocked", {
                  released: true as const,
                })
              : blocked(
                  "workspace_operation_lock_requires_manual_review",
                  true,
                );
          },
        } satisfies WorktreeChange),
      });
    },
  );
  if (result.status === "blocked" && acquired) {
    const lock: Lock = acquired;
    if (!lock.release()) return blocked<WorktreeChange>(result.reason, true);
  }
  return result;
}

/** 表示名又は保留期限だけを短期保存排他内で更新する。 @trace ARCH-000004
 * @precondition 呼出し側が現在の操作認可を確認している。
 * @effect 既存Stateの比較更新だけ。Worktree・Ref・操作Leaseを作成しない。
 * @failure 既存操作Lease、残存排他、使用中、世代差、保存不明は停止する。
 */
export function updateWorkspaceMetadata(
  repository: StorageRootInput,
  binding: string,
  projectId: string,
  queueId: string,
  workspaceId: string,
  expectedGeneration: number | undefined,
  update: Parameters<typeof prepareWorkspaceMetadataUpdate>[5],
) {
  const captured = snapshotStateRecord(update, new Set(["kind", "value"]));
  if (
    !captured ||
    (captured.kind !== "rename" && captured.kind !== "hold") ||
    (captured.value !== null && typeof captured.value !== "string")
  )
    return blocked("coordinator_snapshot_input_invalid");
  const fixed = { kind: captured.kind, value: captured.value } as const;
  const identity = leaseIdentity(
    binding,
    projectId,
    queueId,
    "project-operation",
  );
  return withSnapshotOperation(
    repository,
    binding,
    (current, owner) =>
      prepareWorkspaceMetadataUpdate(
        current,
        projectId,
        queueId,
        workspaceId,
        expectedGeneration,
        fixed,
        () =>
          observeSnapshotLeaseResources(owner.repositoryRoot, identity)
            .absent &&
          workspaceManagementResourcesAbsent(
            owner.repositoryRoot,
            binding,
            workspaceId,
          ) &&
          observeSnapshotLeaseResources(
            owner.repositoryRoot,
            leaseIdentity(
              binding,
              projectId,
              queueId,
              "project-operation",
              workspaceId,
            ),
          ).absent,
      ),
    "workspace-metadata",
  );
}

/**
 * 同じ成果Identityの統合記録を作成する。
 * @responsibility 同内容の再送は無書込みとし、異内容の同IDとQueue結合差を拒否する。
 * @trace ARCH-000004、ARCH-000008
 * @input workingDirectory、binding: 検証対象と既存結合。対象結合と統合記録。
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
export function saveIntegrationRecord(
  workingDirectory: StorageRootInput,
  binding: string,
  ...input: Parameters<typeof prepareIntegrationRecordCreation> extends [
    unknown,
    ...infer Rest,
  ]
    ? Rest
    : never
) {
  return withSnapshotOperation<
    Extract<
      ReturnType<typeof prepareIntegrationRecordCreation>,
      { status: "completed" }
    >["value"]["value"]
  >(workingDirectory, binding, (current) =>
    prepareIntegrationRecordCreation(current, ...input),
  );
}
