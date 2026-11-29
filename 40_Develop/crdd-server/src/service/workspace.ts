/**
 * HTTP／MCP共通の作業領域管理を所有する。
 * @responsibility 対象・世代を照合し、実行モデルへの保存とVersion Controlの処置を接続する。
 * @trace ARCH-000005, ARCH-000012
 * @boundary 確認済みの要求、既存の実行・採用排他、Worktreeの操作。
 */

import { GIT_OBJECT_ID, RESOURCE_ID, UUID } from "./identity.ts";
import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { types } from "node:util";
import {
  beginWorkspaceOperation,
  type RepositoryWorktreeResult,
  type readObjectiveAdmission,
  readWorkspaceState,
  updateWorkspaceMetadata,
  type WorkspaceMergeRecord,
  type WorkspaceRecord,
} from "@qual-lab/crdd-execution-model";
import {
  type CommitMergeResult,
  createWorktree,
  getRepository,
  getWorktree,
  mergeWorkspaceCommit,
  readPrimaryMergeTarget,
  retireIntegratedCandidateReference,
  readCommitDiff,
  readFile,
  readRepositoryLocation,
  readWorkingChanges,
  readWorktreeCreationSource,
  removeWorktree,
  resolveVerifiedRepositoryRoot,
  type WorktreeResult,
  type WorktreeTarget,
} from "@qual-lab/crdd-version-control";
import {
  resolveRepositoryExecutionDataPaths,
  type PreparedWorkspaceTarget,
  deriveCoordinatorRepositoryBindingId,
  validIdentity,
  containsRecognizedSecretText,
  snapshotPlainRecord,
} from "@qual-lab/crdd-coordinator";
import { isWorkspaceRead, WorkspaceReadFailure } from "./workspace-request.ts";
import { readLocalManifestBinding } from "./repository-scope.ts";

/** 認可済みProjectのWorkspace記録から実行候補を渡す。実Worktreeは実行側が排他内で確認する。 @trace ARCH-000005 */
export function prepareWorkspaceExecutionTarget(
  ownerRepositoryRoot: string,
  projectId: string,
  workspaceId: string | null | undefined,
): PreparedWorkspaceTarget | null {
  return observeWorkspaceExecutionTarget(
    ownerRepositoryRoot,
    projectId,
    workspaceId,
  ).value;
}

/** 一時的な保存競合と対象の不在を区別して実行受付へ渡す。 @trace ARCH-000012 */
export function observeWorkspaceExecutionTarget(
  ownerRepositoryRoot: string,
  projectId: string,
  workspaceId: string | null | undefined,
  admission?: Readonly<{
    workspace: NonNullable<
      Extract<
        ReturnType<typeof readObjectiveAdmission>,
        { status: "completed" }
      >["value"]
    >["workspace"];
  }>,
) {
  const observed = (value: PreparedWorkspaceTarget | null) => ({
    status: "completed" as const,
    reason: value
      ? "coordinator_workspace_target_observed"
      : "coordinator_workspace_target_changed",
    value,
  });
  if (!isWorkspaceId(workspaceId)) return observed(null);
  try {
    let record = admission?.workspace;
    if (
      record &&
      (record.repositoryRoot !== ownerRepositoryRoot ||
        record.projectId !== projectId ||
        record.workspaceId !== workspaceId)
    )
      return observed(null);
    if (!admission) {
      const snapshot = readWorkspaceState(
        { directory: ownerRepositoryRoot },
        deriveCoordinatorRepositoryBindingId(ownerRepositoryRoot),
      );
      if (snapshot.status !== "completed") return snapshot;
      if (
        !snapshot.value?.queueEntries.some(
          (queue) =>
            queue.projectId === projectId && queue.workspaceId === workspaceId,
        )
      )
        return observed(null);
      const entry = snapshot.value.workspaces.find(
        (item) => item.workspaceId === workspaceId,
      );
      record = entry
        ? {
            repositoryRoot: ownerRepositoryRoot,
            projectId,
            workspaceId,
            phase: entry.phase,
            holdUntil: entry.holdUntil,
            relativePath: entry.lastResult?.relativePath,
            branch: entry.lastResult?.branch,
            baseCommit: entry.baseCommit,
          }
        : null;
    }
    if (record?.phase !== "ready" || record.holdUntil !== null)
      return observed(null);
    const worktree = Object.freeze(workspaceWorktreeTarget(workspaceId));
    if (
      record.relativePath !== worktree.relativePath ||
      record.branch !== worktree.branch
    )
      return observed(null);
    return observed(
      Object.freeze({
        ownerRepositoryRoot,
        workspaceId,
        executionTree: path.join(ownerRepositoryRoot, worktree.relativePath),
        baseCommit: record.baseCommit,
        worktree,
      }),
    );
  } catch {
    return {
      status: "blocked" as const,
      reason: "coordinator_workspace_target_observation_unconfirmed",
      manualRecoveryRequired: true,
      recoveryId: null,
      value: null,
    };
  }
}

/**
 * 単体接続を起動時のRepositoryと現在のManifestへ結合する。
 * @responsibility 指定IDが起動対象と一致し、処置前後に同じ実体を認識できる場合だけ許可する。
 * @trace ARCH-000012
 * @trace ARCH-000017
 * @boundary 単体の起動構成とCoordinatorのWorkspace操作。
 */
export function resolveLocalWorkspaceAccess(
  repositoryRoot: string,
  repositoryId: string,
  signal: AbortSignal,
) {
  const verified = getRepository(repositoryRoot);
  if (verified.status !== "completed") return null;
  const initial = readLocalManifestBinding(repositoryRoot, repositoryId);
  if (initial.status !== "ready") return null;
  return {
    ownerRoot: repositoryRoot,
    projectId: initial.manifest.projectId,
    authorize: () => {
      if (
        signal.aborted ||
        resolveVerifiedRepositoryRoot(verified.capability) !== repositoryRoot
      )
        return false;
      return initial.isCurrent();
    },
  };
}

/**
 * 内部Workspace記録を必要最小限の現在投影へ変換する。
 * @responsibility 候補の同一性・元失敗・清掃失敗を保持する。
 * @trace ARCH-000004
 * @input 所属確認済み記録。
 * @returns Root・内部一時物を持たない投影。
 * @precondition 現在認可済み。
 * @postcondition 保存記録をそのまま公開しない。
 * @effect N/A: 値投影。
 * @failure N/A: 型検査済み入力。
 * @invariant 未実施・不明を成功にしない。
 * @boundary Coordinator→Surface。
 * @security 本文・資格を複製しない。
 * @concurrency 取得した一Snapshotだけを投影する。
 */
function workspaceView(record: WorkspaceRecord): WorkspaceView {
  return {
    workspaceId: record.workspaceId,
    name: record.name,
    generation: record.generation,
    baseCommit: record.baseCommit,
    head: record.head,
    phase: record.phase,
    holdUntil: record.holdUntil,
    primaryFailure: record.primaryFailure,
    merge: record.merge?.mergeCommit ? record.merge : null,
    legacyCandidateRetained: record.candidate !== null,
  };
}

/**
 * 公開現在投影の型を共有する。
 * @responsibility Browserに内部保存型を流用させない。
 * @trace ARCH-000004
 * @shape workspaceViewが選択した非秘密fieldだけ。
 * @invariant 型だけを認可へ使わない。
 * @boundary 公開投影の利用側。
 * @security 内部一時物とRootを含まない。
 * @compatibility 投影の変更時に両Surfaceを確認する。
 */
export interface WorkspaceView
  extends Pick<
    WorkspaceRecord,
    | "workspaceId"
    | "name"
    | "generation"
    | "baseCommit"
    | "head"
    | "phase"
    | "holdUntil"
    | "primaryFailure"
  > {
  readonly legacyCandidateRetained: boolean;
  readonly merge: WorkspaceMergeRecord | null;
}

/**
 * 公開する文字列をJSON化前に既存の秘密判定へ渡す。
 * @responsibility raw本文と差分の削除行も同じ出力境界で検査する。
 * @trace ARCH-000004
 * @input Ownerが構築した投影。未検証外部objectは受けない。
 * @returns 既知秘密を含む場合true。
 * @precondition 閉入力又は内部のplain投影。
 * @postcondition 表示本文を編集・redactしない。
 * @effect N/A: 値検査のみ。
 * @failure 検出時は呼出し元が固定拒否へ閉じる。
 * @invariant 検査成功は未知秘密不存在の保証ではない。
 * @boundary 公開前のCoordinator投影。
 * @security patchは元値とhunkの検査用本文を両方確認する。
 * @concurrency N/A: 局所値のみ。
 */
function containsWorkspaceOutputSecret(value: unknown): boolean {
  if (typeof value === "string") return containsRecognizedSecretText(value);
  if (Array.isArray(value)) return value.some(containsWorkspaceOutputSecret);
  if (!value || typeof value !== "object") return false;
  return Object.entries(value).some(([key, item]) => {
    if (containsWorkspaceOutputSecret(item)) return true;
    if (key !== "patch" || typeof item !== "string") return false;
    let inHunk = false;
    const lines: string[] = [];
    for (const line of item.split(/\r?\n/u)) {
      if (line.startsWith("diff --git ")) inHunk = false;
      else if (line.startsWith("@@ ")) inHunk = true;
      else if (inHunk && /^[ +-]/u.test(line)) lines.push(line.slice(1));
    }
    return containsRecognizedSecretText(lines.join("\n"));
  });
}

/**
 * 公開操作を検証済み固定Ownerへ一回配送する。
 * @responsibility 所属・世代・現在認可と既存Lease／Writerを接続する。
 * @trace ARCH-000004
 * @trace ARCH-000012
 * @input Server解決Root・Project、閉入力、現在認可callback、Signal。
 * @returns 検証した現在投影と技術処置結果。
 * @precondition Root／Project／callbackは外部JSONでなくServer構成が所有。
 * @postcondition 返却直前の現在許可不成立では公開しない。
 * @effect 読取り又は明示された既存Git／Snapshot操作。
 * @failure 不明・不一致は固定理由で停止。発行後取消はrollbackしない。
 * @invariant 新State・Lock・自動再送なし。
 * @boundary Surface→Coordinator→VC。
 * @security 保存BindingとHost Pathを返さない。
 * @concurrency 同期Ownerの終了を待ち、操作内でも現在許可を再検査する。
 */
export function executeWorkspace(
  ownerRoot: string,
  projectId: string,
  raw: unknown,
  authorize: () => boolean,
  signal: AbortSignal = new AbortController().signal,
) {
  const command = inspectWorkspaceCommand(raw);
  if (!command || command.projectId !== projectId)
    throw new Error("workspace_input_invalid");
  if (containsWorkspaceOutputSecret(command))
    throw new Error("workspace_input_invalid");
  const allowed = () => !signal.aborted && authorize();
  if (!allowed()) throw new Error("workspace_access_unavailable");
  const read = isWorkspaceRead(command.operation);
  const readsContent =
    command.operation === "get" || command.operation === "inspect";
  const contentRepository = readsContent
    ? getRepository(ownerRoot, "placement")
    : null;
  const directory =
    contentRepository === null
      ? readRepositoryLocation(ownerRoot)?.directory
      : contentRepository.status === "completed"
        ? contentRepository.placement.directory
        : null;
  if (directory !== ownerRoot) {
    if (read)
      throw new WorkspaceReadFailure(
        503,
        "coordinator_workspace_git_unavailable",
      );
    throw new Error("workspace_access_unavailable");
  }
  const binding = deriveCoordinatorRepositoryBindingId(ownerRoot);
  const snapshot = readWorkspaceState({ directory: ownerRoot }, binding);
  if (snapshot.status !== "completed" || !snapshot.value) {
    if (read)
      throw new WorkspaceReadFailure(
        503,
        "coordinator_workspace_state_unavailable",
      );
    throw new Error("workspace_state_unavailable");
  }
  const current = snapshot.value;
  const queues = current.queueEntries
    .filter((q) => q.projectId === projectId)
    .sort((a, b) =>
      a.queueId < b.queueId ? -1 : a.queueId > b.queueId ? 1 : 0,
    );
  const record =
    command.operation === "list"
      ? null
      : (current.workspaces.find(
          (w) => w.workspaceId === command.workspaceId,
        ) ?? null);
  const queue =
    command.operation === "list"
      ? null
      : queues.find((q) => q.queueId === command.queueId);
  if (command.operation !== "list") {
    if (
      !queue ||
      (command.operation !== "create" && !record) ||
      (record && !queues.some((q) => q.workspaceId === record.workspaceId)) ||
      (command.operation !== "create" &&
        command.operation !== "select" &&
        queue.workspaceId !== command.workspaceId)
    ) {
      if (read)
        throw new WorkspaceReadFailure(404, "coordinator_workspace_not_found");
      throw new Error("workspace_target_unavailable");
    }
  }
  let data: unknown;
  if (command.operation === "list") {
    let after = "";
    if (command.cursor !== null) {
      let cursor: unknown;
      try {
        cursor = JSON.parse(
          Buffer.from(command.cursor, "base64url").toString("utf8"),
        );
      } catch {
        throw new WorkspaceReadFailure(400, "workspace_cursor_invalid");
      }
      if (
        !Array.isArray(cursor) ||
        cursor.length !== 3 ||
        cursor[0] !== projectId ||
        cursor[1] !== current.snapshotRevision ||
        !validIdentity(cursor[2])
      )
        throw new WorkspaceReadFailure(409, "workspace_cursor_stale");
      after = cursor[2];
    }
    const remaining = queues.filter((q) => q.queueId > after);
    const page = remaining.slice(0, command.limit);
    data = {
      entries: page.map((q) => ({
        queueId: q.queueId,
        state: q.state,
        workspace: q.workspaceId
          ? workspaceView(
              current.workspaces.find(
                (w) => w.workspaceId === q.workspaceId,
              ) as WorkspaceRecord,
            )
          : null,
      })),
      nextCursor:
        remaining.length > page.length
          ? Buffer.from(
              JSON.stringify([
                projectId,
                current.snapshotRevision,
                page.at(-1)?.queueId,
              ]),
            ).toString("base64url")
          : null,
    };
  } else if (command.operation === "get" || command.operation === "inspect") {
    if (!record)
      throw new WorkspaceReadFailure(404, "coordinator_workspace_not_found");
    if (contentRepository?.status !== "completed")
      throw new Error("workspace_access_unavailable");
    if (record.phase !== "ready")
      throw new WorkspaceReadFailure(
        503,
        "coordinator_workspace_target_unconfirmed",
      );
    const worktree = workspaceWorktreeTarget(record.workspaceId);
    const observe = () => {
      const result = getWorktree(
        contentRepository.capability,
        worktree,
        "target",
      );
      if (
        result.reason === "worktree_target_mismatch" ||
        (result.status === "completed" &&
          (!result.observation?.registered ||
            !result.observation.directoryPresent ||
            result.observation.locked ||
            result.observation.prunable ||
            result.observation.branchHead !== result.observation.head))
      )
        throw new WorkspaceReadFailure(
          409,
          "coordinator_workspace_target_mismatch",
        );
      if (
        result.status !== "completed" ||
        !result.relativePath ||
        !result.observation?.head
      )
        throw new WorkspaceReadFailure(
          503,
          "coordinator_workspace_git_unavailable",
        );
      return {
        relativePath: result.relativePath,
        head: result.observation.head,
      };
    };
    const observed = observe();
    const committed = observed.head !== record.head;
    const readCommitted = (selectedPath?: string) => {
      try {
        return readCommitDiff(contentRepository.capability, {
          baseCommit: record.baseCommit,
          commitId: observed.head,
          expectedAncestor: record.head,
          ...(selectedPath === undefined
            ? { pathsOnly: true }
            : { path: selectedPath }),
        });
      } catch (error) {
        if (
          error instanceof Error &&
          error.message === "commit_diff_ancestor_mismatch"
        )
          throw new WorkspaceReadFailure(
            409,
            "coordinator_workspace_target_changed",
          );
        throw error;
      }
    };
    if (command.operation === "inspect" && committed) {
      const diff = readCommitted(command.path);
      if (
        diff.changedPaths.length !== 1 ||
        diff.changedPaths[0] !== command.path
      )
        throw new WorkspaceReadFailure(404, "coordinator_workspace_not_found");
      data = {
        committed: true,
        baseCommit: diff.baseCommit,
        head: diff.commitId,
        path: command.path,
        content: null,
        binary: diff.binary,
        patch: diff.patch,
      };
    } else if (command.operation === "inspect") {
      try {
        data = {
          ...readFile(contentRepository.capability, {
            baseCommit: record.baseCommit,
            path: command.path,
            worktree: { ...worktree, expectedHead: observed.head },
          }),
          committed: false,
          path: command.path,
        };
      } catch (error) {
        if (
          error instanceof Error &&
          [
            "repository_file_worktree_mismatch",
            "worktree_target_mismatch",
            "worktree_branch_in_use",
            "worktree_branch_not_direct",
          ].includes(error.message)
        )
          throw new WorkspaceReadFailure(
            409,
            "coordinator_workspace_target_mismatch",
          );
        if (
          error instanceof Error &&
          error.message === "repository_file_not_found"
        )
          throw new WorkspaceReadFailure(
            404,
            "coordinator_workspace_not_found",
          );
        throw error;
      }
    } else if (committed) {
      data = {
        workspace: workspaceView(record),
        observedHead: observed.head,
        changedPaths: readCommitted().changedPaths,
      };
    } else {
      const target = getRepository(path.join(ownerRoot, observed.relativePath));
      if (target.status !== "completed")
        throw new WorkspaceReadFailure(
          503,
          "coordinator_workspace_git_unavailable",
        );
      const changes = readWorkingChanges(target.capability, record.baseCommit);
      data = {
        workspace: workspaceView(record),
        observedHead: observed.head,
        changedPaths: changes.changedPaths,
      };
    }
    // 読取り前後の同じ登録・BranchとHEADを確認する。保存済み世代・HEADは更新しない。
    const after = observe();
    if (
      after.head !== observed.head ||
      after.relativePath !== observed.relativePath
    )
      throw new WorkspaceReadFailure(
        409,
        "coordinator_workspace_target_changed",
      );
  } else {
    const { operation, ...input } = command;
    const result = manageWorkspace({
      ...input,
      operation,
      ...(operation === "create" && command.name === null
        ? { name: undefined }
        : {}),
      ownerRepositoryRoot: ownerRoot,
      repositoryBindingId: binding,
      authorize: allowed,
    } as Parameters<typeof manageWorkspace>[0]);
    data = {
      status: result.status,
      reason: result.reason,
      workspace:
        result.workspace === null ? null : workspaceView(result.workspace),
      gitEffectIssued:
        result.legacyRetirementEffectIssued ||
        result.mergeResult?.effectIssued === true ||
        result.gitResult?.effectIssued === true,
      ...(operation === "merge" ? { merge: result.mergeResult } : {}),
      manualRecoveryRequired: result.manualRecoveryRequired,
      recoveryId: result.recoveryId,
      releaseFailure: result.releaseFailure,
      releaseRecoveryId: result.releaseRecoveryId,
    };
  }
  if (!allowed()) throw new Error("workspace_result_unavailable");
  if (containsWorkspaceOutputSecret(data))
    throw new Error("workspace_content_unavailable");
  return {
    contract: "crdd-server/workspace-surface/v1" as const,
    projectId,
    operation: command.operation,
    data,
  };
}

/**
 * 公開入力の閉じた操作集合。
 * @responsibility 読取り・固定・採用・終了を別要求にする。
 * @trace ARCH-000004
 * @shape Project／Queue／Workspace IDと確認済み操作値。
 * @invariant Root・Binding・認可関数を含めない。
 * @boundary JSON入力。
 * @security 参照解放の自己申告を受けない。
 * @compatibility 新Workspace専用、旧Bundleの採用契約とは別。
 */
export type WorkspaceCommand =
  | Readonly<{
      operation: "list";
      projectId: string;
      cursor: string | null;
      limit: number;
    }>
  | (Readonly<{ projectId: string; queueId: string; workspaceId: string }> &
      (
        | { operation: "get" }
        | { operation: "inspect"; path: string }
        | { operation: "merge"; sourceCommit: string }
        | (Readonly<{ expectedGeneration: number }> &
            (
              | {
                  operation: "create";
                  baseBranch: string;
                  baseCommit: string;
                  name: string | null;
                  acceptUncommittedChangesExcluded?: boolean;
                }
              | { operation: "select" }
              | { operation: "rename"; name: string | null }
              | { operation: "hold"; until: string | null }
              | {
                  operation: "discard";
                  expectedHead: string;
                  discardChanges: boolean;
                }
            ))
      ));

/**
 * 公開入力の既存安定ID形式を検査する。
 * @responsibility Project・Queue IDの字句境界だけを扱う。
 * @trace ARCH-000004
 * @input 未検証値。
 * @returns 安定ID形式か。
 * @precondition N/A: 未検証値。
 * @postcondition 所属・認可は別に検査する。
 * @effect N/A: 純粋値検査。
 * @failure 不正はfalse。
 * @invariant ID形式はAuthorityではない。
 * @boundary 公開入力。
 * @security Pathを解決しない。
 * @concurrency N/A: 状態なし。
 */
const isStableId = (value: unknown): value is string =>
  typeof value === "string" && RESOURCE_ID.test(value);

/**
 * WorkspaceのUUID形式を検査する。
 * @responsibility 任意PathをWorkspace IDとして受けない。
 * @trace ARCH-000004
 * @input 未検証値。
 * @returns UUID形式か。
 * @precondition N/A: 未検証値。
 * @postcondition 存在は別に観測する。
 * @effect N/A: 純粋値検査。
 * @failure 不正はfalse。
 * @invariant UUID形式は所有根拠ではない。
 * @boundary 公開入力。
 * @security IDから任意Rootを受理しない。
 * @concurrency N/A: 状態なし。
 */
const isWorkspaceId = (value: unknown): value is string =>
  typeof value === "string" && UUID.test(value);

/**
 * 対応するGit Object IDの字句形式を検査する。
 * @responsibility Ref名と固定Object IDを混同しない。
 * @trace ARCH-000009
 * @input 未検証値。
 * @returns SHA-1又はSHA-256のGit Object ID形式か。
 * @precondition N/A: 未検証値。
 * @postcondition Object実在はVCが観測する。
 * @effect N/A: 純粋値検査。
 * @failure 不正はfalse。
 * @invariant 形式だけで固定内容を保証しない。
 * @boundary 公開入力。
 * @security Git命令を発行しない。
 * @concurrency N/A: 状態なし。
 */
const isGitObjectId = (value: unknown): value is string =>
  typeof value === "string" && GIT_OBJECT_ID.test(value);

/** コマンドの表示名を検査する。保存値の成立はEMのWriterが別に確認する。 */
const validDisplayName = (value: unknown): value is string | null =>
  value === null ||
  (typeof value === "string" &&
    value.trim() === value &&
    value.length > 0 &&
    !/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(value));

/** コマンドが指定する相対File Pathを検査し、仮のCandidateを組み立てない。 */
const validFilePath = (value: unknown): value is string =>
  typeof value === "string" &&
  !value
    .split("/")
    .some(
      (segment) =>
        !segment ||
        segment === "." ||
        segment === ".." ||
        segment.trim() !== segment ||
        /[. ]$/u.test(segment) ||
        /^\.(?:git|crdd)$/iu.test(segment) ||
        /[\\:\x00-\x1f\x7f*?[\]]/u.test(segment),
    );

const fields: Readonly<Record<string, readonly string[]>> = {
  get: [],
  inspect: ["path"],
  create: ["baseBranch", "baseCommit", "name"],
  select: [],
  rename: ["name"],
  hold: ["until"],
  discard: ["expectedHead", "discardChanges"],
  merge: ["sourceCommit"],
};

/**
 * 公開操作を認可・Root観測より前に閉検査する。
 * @responsibility 未知field、callback、Host指定と不正選択を拒否する。
 * @trace ARCH-000004
 * @input 未検証JSON値。
 * @returns 閉じた操作又はnull。
 * @precondition N/A: 未検証入力を受ける。
 * @postcondition 形式成立を認可へ変換しない。
 * @effect N/A: 値検査。
 * @failure 不正値はnull。
 * @invariant 固定と採用を一要求にしない。
 * @boundary 公開JSON。
 * @security Proxy・Accessorを実行しない。
 * @concurrency N/A: 局所値のみ。
 */
export function inspectWorkspaceCommand(
  value: unknown,
): WorkspaceCommand | null {
  if (!value || typeof value !== "object" || types.isProxy(value)) return null;
  const operation = Object.getOwnPropertyDescriptor(value, "operation")?.value;
  if (operation === "list") {
    const r = snapshotPlainRecord(
      value,
      new Set(["operation", "projectId", "cursor", "limit"]),
    );
    return r &&
      isStableId(r.projectId) &&
      (r.cursor === null ||
        (typeof r.cursor === "string" && r.cursor.length <= 1024)) &&
      Number.isSafeInteger(r.limit) &&
      Number(r.limit) >= 1 &&
      Number(r.limit) <= 50
      ? (r as WorkspaceCommand)
      : null;
  }
  if (typeof operation !== "string" || !Object.hasOwn(fields, operation))
    return null;
  const read = operation === "get" || operation === "inspect";
  const generationRequired = !read && operation !== "merge";
  const r = snapshotPlainRecord(
    value,
    new Set([
      "operation",
      "projectId",
      "queueId",
      "workspaceId",
      ...(generationRequired ? ["expectedGeneration"] : []),
      ...(fields[operation] ?? []),
      ...(operation === "create" &&
      Object.hasOwn(value, "acceptUncommittedChangesExcluded")
        ? ["acceptUncommittedChangesExcluded"]
        : []),
    ]),
  );
  if (
    !r ||
    !isStableId(r.projectId) ||
    !isStableId(r.queueId) ||
    !isWorkspaceId(r.workspaceId) ||
    (generationRequired &&
      (!Number.isSafeInteger(r.expectedGeneration) ||
        Number(r.expectedGeneration) < 0))
  )
    return null;
  if (
    (operation === "rename" || operation === "create") &&
    !validDisplayName(r.name)
  )
    return null;
  if (
    operation === "create" &&
    (!isGitObjectId(r.baseCommit) ||
      typeof r.baseBranch !== "string" ||
      !r.baseBranch ||
      /[\u0000-\u0020\u007f]/u.test(r.baseBranch) ||
      (Object.hasOwn(r, "acceptUncommittedChangesExcluded") &&
        typeof r.acceptUncommittedChangesExcluded !== "boolean") ||
      r.expectedGeneration !== 0)
  )
    return null;
  if (
    operation === "hold" &&
    !(
      r.until === null ||
      (typeof r.until === "string" && Number.isFinite(Date.parse(r.until)))
    )
  )
    return null;
  if (
    operation === "discard" &&
    (!isGitObjectId(r.expectedHead) || typeof r.discardChanges !== "boolean")
  )
    return null;
  if (operation === "merge" && !isGitObjectId(r.sourceCommit)) return null;
  if (operation === "inspect" && !validFilePath(r.path)) return null;
  return r as WorkspaceCommand;
}

/**
 * 既存Queueに結合したWorkspace操作入力。
 * @responsibility 任意Pathと暗黙作成を受け付けない。
 * @trace ARCH-000004
 * @shape 所属Root・Repository／Project／Queue・UUIDと明示操作。
 * @invariant 採用済みという申告だけでは削除しない。
 * @boundary 内部Package API。Surfaceの認可は呼出し元。
 * @security Root文字列は検証後にだけ使用する。
 * @compatibility 新しい独立Serverや入口は追加しない。
 */
export type WorkspaceManagementRequest = Readonly<{
  ownerRepositoryRoot: string;
  repositoryBindingId: string;
  projectId: string;
  queueId: string;
  workspaceId: string;
  expectedGeneration?: number;
  authorize?: () => boolean;
}> &
  (
    | {
        operation: "create";
        baseBranch: string;
        baseCommit: string;
        name?: string;
        acceptUncommittedChangesExcluded?: boolean;
      }
    | { operation: "rename"; name: string | null }
    | {
        operation: "merge";
        sourceCommit: string;
        authorize: () => boolean;
      }
    | { operation: "observe" | "select" }
    | { operation: "discard"; expectedHead: string; discardChanges?: boolean }
    | { operation: "hold"; until: string | null }
  );

/** 検証済みの操作理由だけを公開結果へ渡すための内部例外。 */
/** Workspace操作が公開する既知の失敗理由。 下位結果の未登録理由に公開上の意味を付与しない。 @trace ARCH-000012 */
export type WorkspaceWriteReason =
  | "commit_merge_ancestry_unavailable"
  | "commit_merge_already_integrated"
  | "commit_merge_base_not_integrated"
  | "commit_merge_conflict"
  | "commit_merge_driver_unsupported"
  | "commit_merge_failed"
  | "commit_merge_in_progress"
  | "commit_merge_input_invalid"
  | "commit_merge_outcome_unknown"
  | "commit_merge_state_unavailable"
  | "commit_merge_source_base_mismatch"
  | "commit_merge_source_changed"
  | "commit_merge_source_unavailable"
  | "commit_merge_target_changed"
  | "commit_merge_target_mismatch"
  | "commit_merge_target_unavailable"
  | "commit_merge_unconfirmed"
  | "coordinator_workspace_not_authorized"
  | "coordinator_workspace_merge_record_unconfirmed"
  | "coordinator_workspace_legacy_candidate_retained"
  | "coordinator_workspace_legacy_candidate_retirement_unconfirmed"
  | "coordinator_workspace_merge_identity_mismatch"
  | "coordinator_lease_binding_invalid"
  | "coordinator_lease_identity_invalid"
  | "coordinator_lease_unavailable"
  | "coordinator_snapshot_binding_invalid"
  | "coordinator_snapshot_input_invalid"
  | "coordinator_snapshot_invalid_or_unconfirmed"
  | "coordinator_snapshot_lock_contended"
  | "coordinator_snapshot_lock_owner_invalid"
  | "coordinator_snapshot_lock_release_unconfirmed"
  | "coordinator_snapshot_lock_unavailable"
  | "coordinator_workspace_already_recorded"
  | "coordinator_workspace_creation_unconfirmed"
  | "coordinator_workspace_discard_mismatch"
  | "coordinator_workspace_generation_conflict"
  | "coordinator_workspace_git_unavailable"
  | "coordinator_workspace_held"
  | "coordinator_workspace_merge_pending"
  | "coordinator_workspace_input_invalid"
  | "coordinator_workspace_lease_release_unconfirmed"
  | "coordinator_workspace_materials_retained"
  | "coordinator_workspace_not_found"
  | "coordinator_workspace_not_ready"
  | "coordinator_workspace_operation_unconfirmed"
  | "coordinator_workspace_record_invalid"
  | "coordinator_workspace_state_unavailable"
  | "coordinator_workspace_target_changed"
  | "coordinator_workspace_target_mismatch"
  | "coordinator_workspace_target_observation_unconfirmed"
  | "coordinator_workspace_target_unconfirmed"
  | "working_tree_status_unavailable"
  | "workspace_creation_branch_head_changed"
  | "workspace_creation_confirmation_required"
  | "workspace_directory_boundary_invalid"
  | "workspace_operation_lock_present"
  | "workspace_operation_lock_requires_manual_review"
  | "worktree_branch_in_use"
  | "worktree_branch_not_direct"
  | "worktree_branch_remove_failed"
  | "worktree_branch_remove_unconfirmed"
  | "worktree_changes_not_discarded"
  | "worktree_create_failed"
  | "worktree_create_unconfirmed"
  | "worktree_deadline_exceeded"
  | "worktree_git_outcome_unknown"
  | "worktree_head_changed"
  | "worktree_locked"
  | "worktree_main_not_removable"
  | "worktree_observation_or_effect_failed"
  | "worktree_owner_invalid"
  | "worktree_parent_cleanup_unconfirmed"
  | "worktree_ref_unavailable"
  | "worktree_remove_failed"
  | "worktree_remove_unconfirmed"
  | "worktree_repository_invalid"
  | "worktree_status_unavailable"
  | "worktree_target_changed"
  | "worktree_target_exists"
  | "worktree_target_mismatch";

class WorkspaceOperationFailure extends Error {}

function knownWorkspaceFailure(reason: WorkspaceWriteReason) {
  return new WorkspaceOperationFailure(reason);
}

/**
 * 同じSnapshotと既存操作Leaseを用いてWorkspaceを処置する。
 * @responsibility Git結果と保存結果を分離し、同IDの再入場情報を返す。
 * @trace ARCH-000004
 * @input request: 実在するProject／Queueの明示操作。
 * @returns 一次理由、現在値、Git段階とLease解放結果。
 * @precondition 上位が認可・破棄の決定権限を確認する。
 * @postcondition 未確定保存を成功にせず、Task終端だけでは削除しない。
 * @effect 既存stateと専用Worktree／Refの更新。
 * @failure 採用証拠未接続・使用中・保留・不明は停止。
 * @invariant 新Lock／台帳なし、Git中は短期Snapshot排他を解放する。
 * @boundary Coordinator→VC公開APIと既存Writer。
 * @security Directの通常Treeを削除しない。
 * @concurrency 既存binding-wide操作Leaseを維持する。
 */
export function manageWorkspace(request: WorkspaceManagementRequest) {
  const result = {
    status: "blocked" as "completed" | "blocked",
    reason: "coordinator_workspace_input_invalid",
    workspaceId: request.workspaceId,
    workspace: null as WorkspaceRecord | null,
    gitResult: null as RepositoryWorktreeResult | null,
    mergeResult: null as CommitMergeResult | null,
    legacyRetirementEffectIssued: false,
    leaseReleased: null as boolean | null,
    manualRecoveryRequired: false,
    recoveryId: null as string | null,
    releaseFailure: null as string | null,
    releaseRecoveryId: null as string | null,
  };
  if (request.operation === "rename" || request.operation === "hold") {
    const location = readRepositoryLocation(request.ownerRepositoryRoot);
    if (!location || location.linked) return result;
    try {
      if (request.authorize && !request.authorize())
        return { ...result, reason: "coordinator_workspace_not_authorized" };
      const saved = updateWorkspaceMetadata(
        { directory: location.directory },
        request.repositoryBindingId,
        request.projectId,
        request.queueId,
        request.workspaceId,
        request.expectedGeneration,
        request.operation === "rename"
          ? { kind: "rename", value: request.name }
          : { kind: "hold", value: request.until },
      );
      return saved.status === "completed"
        ? {
            ...result,
            status: "completed" as const,
            reason: "coordinator_workspace_operation_completed",
            workspace: saved.value,
          }
        : {
            ...result,
            reason: saved.reason,
            manualRecoveryRequired: saved.manualRecoveryRequired,
            recoveryId: saved.recoveryId,
          };
    } catch {
      return {
        ...result,
        reason: "coordinator_workspace_operation_unconfirmed",
      };
    }
  }
  const verified = getRepository(request.ownerRepositoryRoot, "placement");
  if (verified.status !== "completed" || verified.placement.linked)
    return result;
  // Gitの操作はVCで確認する。EMへ渡す保存先はこの操作の受付で確定する。
  const storage = { directory: verified.placement.directory };
  // GitをまたぐWorkspace操作は短期排他内でStateを読み、共通の操作Lockを取る。
  const mergeOperationId =
    request.operation === "merge"
      ? createHash("sha256")
          .update(
            JSON.stringify([
              "crdd-workspace-git-merge/v1",
              request.repositoryBindingId,
              request.projectId,
              request.queueId,
              request.workspaceId,
              request.sourceCommit,
            ]),
          )
          .digest("hex")
          .slice(0, 32)
          .replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/u, "$1-$2-$3-$4-$5")
      : undefined;
  const lease = beginWorkspaceOperation(
    storage,
    request.repositoryBindingId,
    request.projectId,
    request.queueId,
    request.workspaceId,
    request.operation,
    mergeOperationId,
    request.operation === "merge" ? request.sourceCommit : undefined,
  );
  if (lease.status !== "completed")
    return {
      ...result,
      reason: lease.reason,
      manualRecoveryRequired: lease.manualRecoveryRequired,
      recoveryId: lease.recoveryId,
    };
  try {
    const worktreeChange = lease.value;
    let record = worktreeChange.record;
    if (
      request.expectedGeneration !== undefined &&
      request.expectedGeneration !== (worktreeChange.generation ?? 0)
    )
      throw knownWorkspaceFailure("coordinator_workspace_generation_conflict");
    if (request.authorize && !request.authorize())
      throw knownWorkspaceFailure("coordinator_workspace_not_authorized");
    const consumeSave = (saved: ReturnType<typeof worktreeChange.save>) => {
      if (saved.status !== "completed") {
        result.manualRecoveryRequired = saved.manualRecoveryRequired;
        result.recoveryId = saved.recoveryId;
        throw new WorkspaceOperationFailure(saved.reason);
      }
      record = saved.value;
      result.workspace = record;
    };
    const assertOperationHeld = () => {
      if (!worktreeChange.isHeld()) {
        result.manualRecoveryRequired = true;
        throw knownWorkspaceFailure(
          "workspace_operation_lock_requires_manual_review",
        );
      }
    };
    const beginGitRegistration = () => {
      const acquired = worktreeChange.beginGitRegistration();
      if (acquired.status !== "completed") {
        result.manualRecoveryRequired = acquired.manualRecoveryRequired;
        result.recoveryId = acquired.recoveryId;
        throw new WorkspaceOperationFailure(acquired.reason);
      }
    };
    const save = (next: WorkspaceRecord | null) => {
      consumeSave(worktreeChange.save(record?.generation ?? 0, next));
    };
    if (worktreeChange.generation !== null && !worktreeChange.linkedToProject)
      throw knownWorkspaceFailure("coordinator_workspace_target_mismatch");
    if (request.operation === "merge") {
      if (!mergeOperationId || !isGitObjectId(request.sourceCommit))
        throw knownWorkspaceFailure("commit_merge_input_invalid");
      if (record?.phase !== "ready" || record.holdUntil !== null)
        throw knownWorkspaceFailure("coordinator_workspace_not_ready");
      if (!request.authorize())
        throw knownWorkspaceFailure("coordinator_workspace_not_authorized");
      if (record.candidate) {
        const legacy = record.candidate;
        if (
          !worktreeChange.legacyCandidateRetirementAllowed ||
          (legacy.phase !== "fixed" && legacy.phase !== "merged") ||
          !isGitObjectId(legacy.candidateCommit) ||
          legacy.lastResult?.temporary !== null ||
          !legacy.lastResult.cleanupConfirmed
        )
          throw knownWorkspaceFailure(
            "coordinator_workspace_legacy_candidate_retained",
          );
        assertOperationHeld();
        const target = readPrimaryMergeTarget(verified.capability);
        const retirement = retireIntegratedCandidateReference(
          verified.capability,
          {
            workspaceId: request.workspaceId,
            operationId: legacy.request.operationId,
            candidateCommit: legacy.candidateCommit,
            ...target,
          },
        );
        result.legacyRetirementEffectIssued = retirement.effectIssued;
        if (retirement.status !== "completed") {
          if (retirement.effectIssued || retirement.status === "unknown") {
            result.manualRecoveryRequired = true;
            throw knownWorkspaceFailure(
              "coordinator_workspace_legacy_candidate_retirement_unconfirmed",
            );
          }
          throw knownWorkspaceFailure(
            "coordinator_workspace_legacy_candidate_retained",
          );
        }
        const saved = worktreeChange.retireLegacyCandidate(
          record.generation,
          retirement,
        );
        if (saved.status !== "completed") {
          result.manualRecoveryRequired = true;
          result.recoveryId = saved.recoveryId;
          throw knownWorkspaceFailure(
            "coordinator_workspace_legacy_candidate_retirement_unconfirmed",
          );
        }
        consumeSave(saved);
        record = result.workspace;
        if (!record)
          throw knownWorkspaceFailure(
            "coordinator_workspace_legacy_candidate_retained",
          );
      }
      if (!request.authorize())
        throw knownWorkspaceFailure("coordinator_workspace_not_authorized");
      let target: Pick<
        WorkspaceMergeRecord,
        "targetBranch" | "expectedTargetHead"
      >;
      try {
        target = readPrimaryMergeTarget(verified.capability);
      } catch (error) {
        throw knownWorkspaceFailure(
          error instanceof Error &&
            error.message === "commit_merge_target_mismatch"
            ? "commit_merge_target_mismatch"
            : "commit_merge_target_unavailable",
        );
      }
      assertOperationHeld();
      const merged = mergeWorkspaceCommit(verified.capability, {
        baseCommit: record.baseCommit,
        sourceCommit: request.sourceCommit,
        targetBranch: target.targetBranch,
        expectedHead: target.expectedTargetHead,
        worktree: workspaceWorktreeTarget(request.workspaceId),
        operationId: mergeOperationId,
        observeOnly: worktreeChange.hasCompletedMergeEvidence,
      });
      const { targetParent, ...publicMerge } = merged;
      result.mergeResult = publicMerge;
      if (merged.status !== "completed")
        throw new WorkspaceOperationFailure(merged.reason);
      if (merged.commitId !== null) {
        if (!targetParent || !request.authorize()) {
          throw knownWorkspaceFailure(
            "coordinator_workspace_merge_record_unconfirmed",
          );
        }
        assertOperationHeld();
        let updateWorkspace = merged.effectIssued;
        if (
          !updateWorkspace &&
          merged.commitId === target.expectedTargetHead &&
          record.head !== request.sourceCommit
        ) {
          const source = getWorktree(
            verified.capability,
            workspaceWorktreeTarget(request.workspaceId),
            "target",
          );
          updateWorkspace =
            source.status === "completed" &&
            source.observation?.registered === true &&
            source.observation.directoryPresent &&
            !source.observation.locked &&
            !source.observation.prunable &&
            source.observation.head === request.sourceCommit &&
            source.observation.branchHead === request.sourceCommit;
        }
        const saved = worktreeChange.completeMerge(
          record.generation,
          {
            operationId: mergeOperationId,
            queueId: request.queueId,
            sourceCommit: request.sourceCommit,
            targetBranch: target.targetBranch,
            expectedTargetHead: targetParent,
            mergeCommit: merged.commitId,
          },
          updateWorkspace,
        );
        if (saved.status !== "completed")
          throw knownWorkspaceFailure(
            "coordinator_workspace_merge_record_unconfirmed",
          );
        consumeSave(saved);
      }
    } else if (request.operation === "create") {
      if (worktreeChange.generation !== null)
        throw knownWorkspaceFailure("coordinator_workspace_already_recorded");
      if (request.authorize && !request.authorize())
        throw knownWorkspaceFailure("coordinator_workspace_not_authorized");
      let source: ReturnType<typeof readWorktreeCreationSource>;
      try {
        source = readWorktreeCreationSource(
          verified.capability,
          request.baseBranch,
        );
      } catch {
        // まだ作成Intentは保存していない。読取りの失敗を結果未確定と混同しない。
        throw knownWorkspaceFailure("working_tree_status_unavailable");
      }
      const { dirty, observedBase } = source;
      if (!observedBase || observedBase.commitId !== request.baseCommit)
        throw knownWorkspaceFailure("workspace_creation_branch_head_changed");
      if (request.authorize && !request.authorize())
        throw knownWorkspaceFailure("coordinator_workspace_not_authorized");
      if (dirty && request.acceptUncommittedChangesExcluded !== true)
        throw knownWorkspaceFailure("workspace_creation_confirmation_required");
      beginGitRegistration();
      save({
        workspaceId: request.workspaceId,
        name: request.name ?? null,
        candidate: null,
        generation: 1,
        baseCommit: request.baseCommit,
        head: request.baseCommit,
        phase: "creating",
        holdUntil: null,
        pending: {
          operationId: randomUUID(),
          kind: "create",
          expectedHead: request.baseCommit,
          discardChanges: false,
        },
        lastResult: null,
        primaryFailure: null,
      });
      if (request.authorize && !request.authorize())
        throw knownWorkspaceFailure("coordinator_workspace_not_authorized");
      assertWorkspaceDirectoryAvailable(
        request.ownerRepositoryRoot,
        request.workspaceId,
      );
      if (!worktreeChange?.isHeld()) {
        result.manualRecoveryRequired = true;
        throw knownWorkspaceFailure(
          "workspace_operation_lock_requires_manual_review",
        );
      }
      result.gitResult = workspaceWorktreeResult(
        request.ownerRepositoryRoot,
        request.workspaceId,
        createWorktree(verified.capability, {
          ...workspaceWorktreeTarget(request.workspaceId),
          baseCommit: request.baseCommit,
          observedBase,
        }),
        false,
      );
      worktreeChange.endGitRegistration();
    } else {
      if (!record)
        throw knownWorkspaceFailure("coordinator_workspace_not_found");
      if (request.operation === "discard") {
        if (record.candidate)
          throw knownWorkspaceFailure(
            "coordinator_workspace_legacy_candidate_retained",
          );
        if (record.holdUntil !== null)
          throw knownWorkspaceFailure("coordinator_workspace_held");
        if (
          record.head !== request.expectedHead ||
          (record.pending?.kind === "discard" &&
            record.pending.discardChanges !== (request.discardChanges === true))
        )
          throw knownWorkspaceFailure("coordinator_workspace_discard_mismatch");
        beginGitRegistration();
        save({
          ...record,
          ...(record.merge?.mergeCommit === null ? { merge: null } : {}),
          generation: record.generation + 1,
          phase: "discarding",
          pending:
            record.pending?.kind === "discard"
              ? record.pending
              : {
                  operationId: randomUUID(),
                  kind: "discard",
                  expectedHead: request.expectedHead,
                  discardChanges: request.discardChanges === true,
                },
        });
        if (request.authorize && !request.authorize())
          throw knownWorkspaceFailure("coordinator_workspace_not_authorized");
        if (!worktreeChange?.isHeld()) {
          result.manualRecoveryRequired = true;
          throw knownWorkspaceFailure(
            "workspace_operation_lock_requires_manual_review",
          );
        }
        result.gitResult = workspaceWorktreeResult(
          request.ownerRepositoryRoot,
          request.workspaceId,
          removeWorktree(verified.capability, {
            ...workspaceWorktreeTarget(request.workspaceId),
            expectedHead: request.expectedHead,
            discardChanges: request.discardChanges === true,
          }),
          true,
        );
        worktreeChange.endGitRegistration();
      } else {
        if (!worktreeChange?.isHeld()) {
          result.manualRecoveryRequired = true;
          throw knownWorkspaceFailure(
            "workspace_operation_lock_requires_manual_review",
          );
        }
        result.gitResult = workspaceWorktreeResult(
          request.ownerRepositoryRoot,
          request.workspaceId,
          getWorktree(
            verified.capability,
            workspaceWorktreeTarget(request.workspaceId),
          ),
        );
      }
    }
    if (result.gitResult && record) {
      const gitResult = result.gitResult;
      consumeSave(worktreeChange.saveObservation(record.generation, gitResult));
      if (request.operation === "discard" && gitResult.status === "completed") {
        if (gitResult.workspaceDirectoryRetained)
          throw knownWorkspaceFailure(
            "coordinator_workspace_materials_retained",
          );
        save(null);
      }
      if (gitResult.status !== "completed")
        throw new WorkspaceOperationFailure(gitResult.reason);
      if (record?.phase === "creating")
        throw knownWorkspaceFailure(
          "coordinator_workspace_creation_unconfirmed",
        );
    }
    result.status = "completed";
    result.reason = "coordinator_workspace_operation_completed";
    result.workspace = record;
  } catch (error) {
    result.reason =
      error instanceof WorkspaceOperationFailure
        ? error.message
        : "coordinator_workspace_operation_unconfirmed";
    // 返却値が未確定でも、保存された同UUIDの意図は消さない。
  } finally {
    try {
      const released = lease.value.release();
      result.leaseReleased = released.status === "completed";
      if (released.status !== "completed") {
        if (result.status === "completed") result.reason = released.reason;
        result.releaseFailure = released.reason;
        result.releaseRecoveryId = released.recoveryId;
        result.manualRecoveryRequired ||= released.manualRecoveryRequired;
        result.recoveryId ??= released.recoveryId;
        result.status = "blocked";
      }
    } catch {
      if (result.status === "completed")
        result.reason = "coordinator_workspace_lease_release_unconfirmed";
      result.releaseFailure = "coordinator_workspace_lease_release_unconfirmed";
      result.leaseReleased = false;
      result.manualRecoveryRequired = true;
      result.status = "blocked";
    }
  }
  return result;
}

/** 検証したWorkspace UUIDから上位所有の配置とBranchを導く。Git操作は行わない。 */
export function workspaceWorktreeTarget(workspaceId: string): WorktreeTarget {
  if (!UUID.test(workspaceId)) throw new Error("worktree_id_invalid");
  return {
    relativePath: `.crdd/workspaces/${workspaceId}/worktree`,
    branch: `crdd/workspace/${workspaceId}`,
  };
}

/** exactなRepositoryの名前付き領域から既存Workspace親を得る。作成はしない。 */
function workspaceDirectory(root: string, workspaceId: string): string {
  workspaceWorktreeTarget(workspaceId);
  const repository = getRepository(root);
  const paths =
    repository.status === "completed"
      ? resolveRepositoryExecutionDataPaths(repository.capability)
      : null;
  if (paths === null)
    throw knownWorkspaceFailure("workspace_directory_boundary_invalid");
  return path.join(paths.workspaces, workspaceId);
}

/** 新しいWorkspaceが既存の専用親を引き継がないことを上位で保証する。 */
export function assertWorkspaceDirectoryAvailable(
  root: string,
  workspaceId: string,
): void {
  try {
    fs.lstatSync(workspaceDirectory(root, workspaceId));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return;
    throw error;
  }
  throw knownWorkspaceFailure("worktree_target_exists");
}

/** 既存保存形状へ投影する。廃棄成功時だけ既知のWorkspace親を再照合する。 */
export function workspaceWorktreeResult(
  root: string,
  workspaceId: string,
  value: WorktreeResult,
  removeParent = false,
): RepositoryWorktreeResult {
  let retained = value.parentDirectoryRetained;
  let reason = value.reason;
  let status = value.status;
  if (
    removeParent &&
    status === "completed" &&
    value.worktreeRemoved &&
    value.branchRemoved
  ) {
    const expected = workspaceWorktreeTarget(workspaceId);
    try {
      const parent = workspaceDirectory(root, workspaceId);
      if (
        value.relativePath !== expected.relativePath ||
        value.branch !== expected.branch
      )
        throw new Error();
      let cursor = root;
      for (const segment of path.relative(root, parent).split(path.sep)) {
        cursor = path.join(cursor, segment);
        const info = fs.lstatSync(cursor);
        if (
          !info.isDirectory() ||
          info.isSymbolicLink() ||
          fs.realpathSync.native(cursor) !== cursor
        )
          throw new Error();
      }
      if (fs.readdirSync(parent).length === 0) fs.rmdirSync(parent);
      try {
        fs.lstatSync(parent);
        retained = true;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
        retained = false;
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") retained = false;
      else {
        status = "blocked";
        reason = "worktree_parent_cleanup_unconfirmed";
        retained = null;
      }
    }
  }
  const { parentDirectoryRetained: _parent, ...result } = value;
  return {
    ...result,
    status,
    reason,
    workspaceId,
    workspaceDirectoryRetained: retained,
  };
}
