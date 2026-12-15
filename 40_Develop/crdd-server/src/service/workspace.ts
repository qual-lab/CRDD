/**
 * HTTP／MCP共通の作業領域そのもの（作成・破棄・改名・閲覧・無視の設定）と、複数の作業領域の実行枠の取得を所有する。
 * @responsibility 対象・世代を照合し、実行モデルへの保存とVersion Controlの処置を接続する。複数の作業領域の実行枠を固定順で待たずに取り、処置後に取り出し役へ評価のきっかけを送る。
 * @trace ARCH-000005, ARCH-000012
 * @boundary 確認済みの要求、既存の実行・採用排他、Worktreeの操作。子の操作は service/submodule.ts、取り込み・取得・プルは service/git.ts が所有する。
 */

import fs from "node:fs";
import path from "node:path";
import {
  containsRecognizedSecretMaterial,
  containsRecognizedSecretText,
  createAuthorizedWorkWorkspace,
  deleteAuthorizedWorkWorkspace,
  isWorkspaceDisplayName,
  observeAuthorizedWorkspaceRegistration,
  renameAuthorizedWorkWorkspace,
  runAuthorizedWorkWorkspaceMutation,
} from "@qual-lab/crdd-execution-model";
import {
  accessWorkspaceIgnore,
  createWorktree,
  getRepository,
  getWorktree,
  type Repository,
  readCommitDiff,
  readCommitMergeBase,
  readFile,
  readPrimaryMergeTarget,
  readRepositoryRevision,
  readTree,
  readWorkingChanges,
  readWorkspaceStagingDiff,
  readWorktreeCreationSource,
  readWorktreeFileContents,
  removeWorktree,
  type TreePage,
  type WorkspaceIgnoreRequest,
  type WorkspaceIgnoreResult,
  type WorkspaceStagingDiff,
  workspaceWorktreeTarget,
} from "@qual-lab/crdd-version-control";
import {
  prepareRepositoryWorkDirectory,
  type ResolvedWorkAccess,
  type WorkRequestScope,
} from "../session/access.ts";
import {
  GIT_OBJECT_ID,
  isWorkspaceDiffPath,
  UUID,
  WORKSPACE_BASE_BRANCH,
  type WorkspaceDiffComparison,
} from "../transport/parse-json.ts";
import { type WorkAttemptRuns, workDispatchSource } from "./attempt.ts";
import { classifyWorkHistoryOutcome, recordWorkHistory } from "./history.ts";
import { readWorkspaceGitStatus } from "./repository.ts";
import { readDirectoryIdentity } from "./scope.ts";

/** 実行モデルが所有する機密判定。作業領域の処置・権限は含まない。 @trace ARCH-000012 */
export type WorkspaceSecretInspection = Readonly<{
  containsRecognizedSecretText(value: string | Uint8Array): boolean;
  containsRecognizedSecretMaterial(
    path: string | null,
    value: string | Uint8Array,
  ): boolean;
}>;

/** 作業領域の処置と公開前の検査に渡す、実行モデルの機密判定。 @trace ARCH-000012 */
export const workspaceSecretInspection: WorkspaceSecretInspection =
  Object.freeze({
    containsRecognizedSecretMaterial,
    containsRecognizedSecretText,
  });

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
export function containsWorkspaceOutputSecret(
  secrets: WorkspaceSecretInspection,
  value: unknown,
): boolean {
  if (typeof value === "string")
    return secrets.containsRecognizedSecretText(value);
  if (Array.isArray(value))
    return value.some((item) => containsWorkspaceOutputSecret(secrets, item));
  if (!value || typeof value !== "object") return false;
  return Object.entries(value).some(([key, item]) => {
    if (containsWorkspaceOutputSecret(secrets, item)) return true;
    if (
      (key !== "patch" && key !== "stagedPatch" && key !== "unstagedPatch") ||
      typeof item !== "string"
    )
      return false;
    let inHunk = false;
    const lines: string[] = [];
    for (const line of item.split(/\r?\n/u)) {
      if (line.startsWith("diff --git ")) inHunk = false;
      else if (line.startsWith("@@ ")) inHunk = true;
      else if (inHunk && /^[ +-]/u.test(line)) lines.push(line.slice(1));
    }
    return secrets.containsRecognizedSecretText(lines.join("\n"));
  });
}

/**
 * 処置後に結果を確かめられない応答へ添える回復参照を、空でない文字列の場合だけ取り出す。
 * 定義・試行・作業領域の公開で同じ判定を使い、形の違う値を回復参照として返さない。
 * @trace ARCH-000012
 */
export function readRecoveryReference(result: object): string | undefined {
  const value = "recoveryId" in result ? result.recoveryId : undefined;
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

/** Workspaceの作成・破棄の判定に使う内部の拒否理由。 @trace ARCH-000012 */
type WorkspaceWriteReason =
  | "coordinator_workspace_not_authorized"
  | "coordinator_workspace_git_unavailable"
  | "working_tree_status_unavailable"
  | "workspace_creation_branch_head_changed"
  | "workspace_creation_confirmation_required";

/** 独立作業領域を作り、Git登録の確定後にだけ保存領域を公開する。 @trace ARCH-000005 */
export function createWorkspace(
  directory: string,
  request: Readonly<{
    workspaceId: string;
    name: string;
    baseBranch: string;
    baseCommit: string;
    acceptUncommittedChangesExcluded?: boolean;
  }>,
  authorize: () => boolean,
  principalId?: string,
) {
  if (!authorize())
    throw knownWorkspaceFailure("coordinator_workspace_not_authorized");
  const repository = getRepository(directory, "placement");
  if (
    repository.status !== "completed" ||
    repository.placement.linked ||
    repository.placement.directory !== directory
  )
    throw knownWorkspaceFailure("coordinator_workspace_git_unavailable");
  const target = workspaceWorktreeTarget(request.workspaceId);
  const { observedBase, dirty } = confirmWorkspaceCreationSource(
    repository.capability,
    request,
  );
  if (!authorize())
    throw knownWorkspaceFailure("coordinator_workspace_not_authorized");
  if (dirty && request.acceptUncommittedChangesExcluded !== true)
    throw knownWorkspaceFailure("workspace_creation_confirmation_required");
  return createAuthorizedWorkWorkspace(
    directory,
    request.workspaceId,
    request.name,
    authorize,
    (isCurrent) =>
      createWorktree(repository.capability, {
        ...target,
        baseCommit: request.baseCommit,
        observedBase,
        expandLocalSubmodules: true,
        isCurrent,
      }),
    principalId === undefined
      ? undefined
      : {
          principalId,
          prepareDirectory: () =>
            prepareRepositoryWorkDirectory(repository.capability, authorize),
        },
  );
}

/** 分割WorkのIsolationを旧Snapshotなしで破棄する。Directへの変換は行わない。 @trace ARCH-000005 */
export function deleteWorkspace(
  directory: string,
  workspaceId: string,
  authorize: () => boolean,
) {
  if (!authorize())
    throw knownWorkspaceFailure("coordinator_workspace_not_authorized");
  const repository = getRepository(directory, "placement");
  if (
    repository.status !== "completed" ||
    repository.placement.linked ||
    repository.placement.directory !== directory
  )
    throw knownWorkspaceFailure("coordinator_workspace_git_unavailable");
  const target = workspaceWorktreeTarget(workspaceId);
  return deleteAuthorizedWorkWorkspace(
    directory,
    workspaceId,
    authorize,
    (phase) => {
      const observe = () =>
        getWorktree(repository.capability, target, "target");
      const noGitResources = (
        facts: ReturnType<typeof observe>["observation"],
      ) =>
        !!facts &&
        !facts.registered &&
        !facts.directoryPresent &&
        !facts.branchHead;
      const result = observe();
      const facts = result.observation;
      if (result.status !== "completed" || !facts)
        return { status: "blocked", reason: result.reason };
      if (phase !== "initial" && noGitResources(facts))
        return {
          status: "ready",
          metadataOnly: true,
          remove: () => {
            // メタデータの削除前に、Gitへ何も発行しない根拠を照合し直す。
            const current = observe();
            if (current.status === "blocked") return current;
            return noGitResources(current.observation)
              ? { ...current, worktreeRemoved: true, branchRemoved: true }
              : ({
                  ...current,
                  status: "blocked",
                  reason: "worktree_target_mismatch",
                } as const);
          },
        };
      if (
        phase === "empty" ||
        facts.registered !== facts.directoryPresent ||
        !facts.branchHead ||
        facts.prunable ||
        (facts.registered && facts.head !== facts.branchHead) ||
        ((phase === "initial" || phase === "incomplete") && !facts.registered)
      )
        return { status: "blocked", reason: "worktree_target_mismatch" };
      if (facts.locked) return { status: "blocked", reason: "worktree_locked" };
      const expectedHead = facts.branchHead;
      return {
        status: "ready",
        remove: (isCurrent: () => boolean) =>
          removeWorktree(repository.capability, {
            ...target,
            expectedHead,
            discardChanges: true,
            isCurrent,
          }),
      };
    },
  );
}

/** 取得可能な本文、対象外、機密または取得不能を区別する。 */
export type WorkspaceFileResult =
  | Readonly<{ status: "missing" }>
  | Readonly<{
      status: "blocked";
      reason: "workspace_file_secret_detected" | "workspace_unavailable";
    }>
  | Readonly<{
      status: "available";
      value: Readonly<{
        kind: "file";
        workspaceId: string;
        path: string;
        encoding: "utf-8" | "base64";
        content: string;
      }>;
    }>;

/** 通信とは独立して、作業領域の本文を既存の機密検査にかける。 */
export function readWorkspaceFileContents(
  secrets: WorkspaceSecretInspection,
  repository: Repository,
  workspaceId: string,
  path: string,
): WorkspaceFileResult {
  const missing = { status: "missing" } as const;
  if (path.split("/").some((part) => /^\.(?:git|crdd)$/iu.test(part)))
    return missing;
  const secret = {
    status: "blocked",
    reason: "workspace_file_secret_detected",
  } as const;
  if (secrets.containsRecognizedSecretMaterial(path, "")) return secret;
  try {
    const bytes = readWorktreeFileContents(repository, path);
    if (bytes === null) return missing;
    if (secrets.containsRecognizedSecretText(bytes)) return secret;
    let encoding: "utf-8" | "base64" = "utf-8";
    let content: string;
    try {
      if (bytes.includes(0)) throw Error("binary_content");
      content = new TextDecoder("utf-8", {
        fatal: true,
        ignoreBOM: true,
      }).decode(bytes);
    } catch {
      encoding = "base64";
      content = bytes.toString("base64");
    }
    return {
      status: "available",
      value: { kind: "file", workspaceId, path, encoding, content },
    } as const;
  } catch (error) {
    if (error instanceof Error) {
      if (
        error.message === "repository_file_path_invalid" ||
        error.message === "commit_create_path_invalid"
      )
        return missing;
    }
    return { status: "blocked", reason: "workspace_unavailable" } as const;
  }
}

type RegisteredWorkspaceRead =
  | Readonly<{ kind: "details" }>
  | Readonly<{ kind: "status" }>
  | Readonly<{ kind: "changes" }>
  | Readonly<{ kind: "file"; path: string }>
  | Readonly<{
      kind: "tree";
      directory: string;
      cursor?: string | undefined;
      ignored?: boolean;
    }>
  | Readonly<{
      kind: "diff";
      path: string;
      comparison: WorkspaceDiffComparison;
    }>;

export type RegisteredWorkspaceChanges = Readonly<{
  kind: "changes";
  workspaceId: string;
  head: string;
  baseCommit: string;
  committedPaths: readonly string[];
  stagedPaths: readonly string[];
  workingPaths: readonly string[];
  untrackedPaths: readonly string[];
}>;

export type RegisteredWorkspaceTree = Readonly<{
  kind: "tree";
  workspaceId: string;
  tree: TreePage;
}>;

export type RegisteredWorkspaceDiff = Readonly<{
  kind: "diff";
  workspaceId: string;
  head: string;
  baseCommit: string;
  comparison: "working" | "committed";
  path: string;
  binary: boolean;
  patch: string;
}>;

/** 同じGit作業領域の選択ファイルで、HEAD→IndexとIndex→作業ツリーを分ける。 */
export type WorkspaceStagingDiffResponse = WorkspaceStagingDiff &
  Readonly<{
    kind: "diff";
    comparison: "staging";
    repositoryId: string;
    workspaceId: string;
    head: string;
  }>;

/** 認可・HEAD固定済みの作業領域だけから、公開可能なステージ差分を投影する。 */
export function projectWorkspaceStagingDiff(
  secrets: WorkspaceSecretInspection,
  repositoryId: string,
  workspaceId: string,
  head: string,
  diff: WorkspaceStagingDiff,
): WorkspaceStagingDiffResponse {
  const projection = {
    ...diff,
    kind: "diff",
    comparison: "staging",
    repositoryId,
    workspaceId,
    head,
  } as const;
  if (containsWorkspaceOutputSecret(secrets, projection))
    throw Error("workspace_unavailable");
  return projection;
}

/** 除外の参照・編集を、同じ認可済み作業領域への操作として扱う。 @trace ARCH-000005, ARCH-000012 */
export function executeRegisteredWorkspaceIgnore(
  secrets: WorkspaceSecretInspection,
  access: ResolvedWorkAccess,
  workspaceId: string,
  request: WorkspaceIgnoreRequest,
):
  | WorkspaceIgnoreResult
  | Readonly<{ status: "missing" }>
  | Readonly<{ status: "blocked"; reason: "workspace_busy" }> {
  const unknown = {
    status: "unknown",
    reason: "workspace_ignore_unconfirmed",
  } as const;
  const denied = {
    status: "blocked",
    reason: "workspace_ignore_not_authorized",
  } as const;
  if (workspaceId !== "direct" && !UUID.test(workspaceId))
    return { status: "blocked", reason: "workspace_ignore_invalid_input" };
  const write = request.kind === "add" || request.kind === "remove";
  const authorized = write
    ? access.authorizeWorkWrite
    : access.authorizeWorkRead;
  const root = access.root.directory;
  try {
    if (!authorized()) return denied;
    // DirectもIsolationも、登録済みの作業領域として同じ規則で確かめる。
    const registration = observeAuthorizedWorkspaceRegistration(
      {
        root: access.root,
        principalId: access.principalId,
        revalidate: authorized,
      },
      workspaceId,
    );
    if (registration.status !== "available") {
      if (registration.status === "missing")
        return authorized() ? { status: "missing" } : denied;
      return registration.reason === "not_authorized" ? denied : unknown;
    }
    const repo = getRepository(root, "placement");
    if (
      repo.status !== "completed" ||
      repo.placement.directory !== root ||
      repo.placement.linked
    )
      return unknown;
    const apply = (current: () => boolean): WorkspaceIgnoreResult => {
      const secret = {
        status: "blocked",
        reason: "workspace_ignore_secret_detected",
      } as const;
      if (
        request.kind === "add" &&
        secrets.containsRecognizedSecretText(request.pattern)
      )
        return secret;
      const result = accessWorkspaceIgnore(
        repo.capability,
        workspaceId,
        request,
        () => current() && registration.current(),
      );
      return result.status === "available" &&
        containsWorkspaceOutputSecret(secrets, result)
        ? secret
        : result;
    };
    if (!write) return apply(authorized);
    const mutation = runAuthorizedWorkWorkspaceMutation(
      root,
      workspaceId,
      authorized,
      apply,
    );
    if (mutation.status === "completed") return mutation.value;
    if (mutation.status === "blocked")
      return mutation.reason === "workspace_busy"
        ? { status: "blocked", reason: "workspace_busy" }
        : denied;
    return unknown;
  } catch {
    return unknown;
  }
}

/** 登録済みのDirect・Isolationの変更をGitから読む。Gitにも保存にも書かない。 @trace ARCH-000005, ARCH-000012 */
export function readRegisteredWorkspace(
  secrets: WorkspaceSecretInspection,
  access: ResolvedWorkAccess,
  repositoryId: string,
  workspaceId: string,
  request: RegisteredWorkspaceRead,
) {
  const unavailable = {
    status: "blocked",
    reason: "workspace_unavailable",
  } as const;
  const missing = { status: "missing" } as const;
  if (
    (!UUID.test(workspaceId) && workspaceId !== "direct") ||
    (request.kind === "diff" &&
      (!isWorkspaceDiffPath(request.path, request.comparison) ||
        containsWorkspaceOutputSecret(secrets, request.path)))
  )
    return { status: "blocked", reason: "invalid_input" } as const;
  const registration = observeAuthorizedWorkspaceRegistration(
    {
      root: access.root,
      principalId: access.principalId,
      revalidate: access.authorizeWorkRead,
    },
    workspaceId,
  );
  if (registration.status === "missing") return missing;
  if (registration.status !== "available")
    return registration.reason === "not_authorized"
      ? ({ status: "blocked", reason: "not_authorized" } as const)
      : unavailable;
  if (request.kind === "details")
    return registration.current()
      ? ({
          status: "available",
          value: { workspaceId, name: registration.name },
        } as const)
      : unavailable;
  const root = access.root.directory;
  try {
    const repo = getRepository(root, "placement");
    if (
      repo.status !== "completed" ||
      repo.placement.directory !== root ||
      repo.placement.linked
    )
      return unavailable;
    const target =
      workspaceId === "direct" ? null : workspaceWorktreeTarget(workspaceId);
    const observe = () => {
      if (!target) {
        const revision = readRepositoryRevision(repo.capability);
        if (!revision) throw Error("registered_workspace_unconfirmed");
        return {
          identity: `${revision.repositoryIdentity}:${revision.repositoryInstanceIdentity}`,
          head: revision.revisionIdentity,
        };
      }
      const directory = path.join(root, target.relativePath);
      const identity = readDirectoryIdentity(directory);
      if (!identity || fs.realpathSync.native(directory) !== directory)
        throw Error("registered_workspace_unconfirmed");
      const result = getWorktree(repo.capability, target, "target");
      const facts = result.observation;
      if (
        result.status !== "completed" ||
        result.relativePath !== target.relativePath ||
        !facts?.registered ||
        !facts.directoryPresent ||
        facts.locked ||
        facts.prunable ||
        !facts.head ||
        facts.head !== facts.branchHead
      )
        throw Error("registered_workspace_unconfirmed");
      return { identity, head: facts.head };
    };
    const workspace = observe();
    const primary =
      !target ||
      request.kind === "tree" ||
      request.kind === "file" ||
      request.kind === "status" ||
      (request.kind === "diff" && request.comparison !== "committed")
        ? null
        : readPrimaryMergeTarget(repo.capability);
    if (!registration.current()) return unavailable;
    const baseCommit = primary
      ? readCommitMergeBase(
          repo.capability,
          primary.expectedTargetHead,
          workspace.head,
        )
      : workspace.head;
    const getTargetRepository = () => {
      const selected = target
        ? getRepository(path.join(root, target.relativePath), "placement")
        : repo;
      if (
        selected.status !== "completed" ||
        (target &&
          (!selected.placement.linked ||
            selected.placement.directory !==
              path.join(root, target.relativePath)))
      )
        throw Error("registered_workspace_unconfirmed");
      return selected.capability;
    };
    const project = () => {
      if (request.kind === "file")
        return readWorkspaceFileContents(
          secrets,
          getTargetRepository(),
          workspaceId,
          request.path,
        );
      if (request.kind === "status")
        return readWorkspaceGitStatus(
          getTargetRepository(),
          repositoryId,
          workspaceId,
        );
      if (request.kind === "tree") {
        const tree = getTargetRepository();
        const changes = request.ignored
          ? null
          : readWorkingChanges(
              repo.capability,
              workspace.head,
              target
                ? { workspaceId, expectedHead: workspace.head }
                : undefined,
            );
        return {
          kind: "tree" as const,
          workspaceId,
          tree: readTree(tree, changes, request.directory, request.cursor, 50),
        } satisfies RegisteredWorkspaceTree;
      }
      if (request.kind === "changes") {
        const {
          revisionChanges,
          preparedChanges,
          workingChanges,
          unregisteredPaths,
        } = readWorkingChanges(
          repo.capability,
          baseCommit,
          target
            ? {
                workspaceId,
                expectedHead: workspace.head,
              }
            : undefined,
        );
        return {
          kind: "changes" as const,
          workspaceId,
          head: workspace.head,
          baseCommit,
          committedPaths: revisionChanges,
          stagedPaths: preparedChanges,
          workingPaths: workingChanges,
          untrackedPaths: unregisteredPaths,
        } satisfies RegisteredWorkspaceChanges;
      }
      if (request.comparison === "staging")
        return projectWorkspaceStagingDiff(
          secrets,
          repositoryId,
          workspaceId,
          workspace.head,
          readWorkspaceStagingDiff(getTargetRepository(), request.path),
        );
      if (!target && request.comparison === "committed") return missing;
      const diff = primary
        ? readCommitDiff(repo.capability, {
            baseCommit,
            commitId: workspace.head,
            path: request.path,
          })
        : readFile(repo.capability, {
            baseCommit,
            path: request.path,
            trackedOnly: true,
            ...(target && {
              worktree: { ...target, expectedHead: workspace.head },
            }),
          });
      if ("changedPaths" in diff && !diff.changedPaths.includes(request.path))
        return missing;
      return {
        kind: "diff" as const,
        workspaceId,
        head: workspace.head,
        comparison: request.comparison,
        baseCommit,
        path: request.path,
        binary: diff.binary,
        patch: diff.patch,
      } satisfies RegisteredWorkspaceDiff;
    };
    let value: ReturnType<typeof project>;
    try {
      value = project();
    } catch (error) {
      if (
        !(error instanceof Error) ||
        (error.message !== "repository_file_not_found" &&
          error.message !== "repository_worktree_directory_not_found")
      )
        throw error;
      value = missing;
    }
    const after = observe();
    const primaryAfter = primary && readPrimaryMergeTarget(repo.capability);
    if (
      after.head !== workspace.head ||
      after.identity !== workspace.identity ||
      (primary &&
        (!primaryAfter ||
          primaryAfter.targetBranch !== primary.targetBranch ||
          primaryAfter.expectedTargetHead !== primary.expectedTargetHead)) ||
      !registration.current()
    )
      return unavailable;
    if ("status" in value) return value;
    if (
      !(
        "kind" in value &&
        value.kind === "diff" &&
        value.comparison === "staging"
      ) &&
      containsWorkspaceOutputSecret(secrets, value)
    )
      return unavailable;
    return { status: "available", value } as const;
  } catch {
    return unavailable;
  }
}

type WorkspaceRegistrationOutcome =
  | Readonly<{
      status: "renamed";
      workspace: Readonly<{ workspaceId: string; name: string }>;
    }>
  | Readonly<{
      status: "created" | "discarded";
      workspaceId: string;
    }>
  | Readonly<{
      status: "blocked";
      reason:
        | "invalid_input"
        | "not_authorized"
        | "workspace_missing"
        | "workspace_exists"
        | "workspace_discard_pending"
        | "lock_contended"
        | "workspace_busy"
        | "workspace_materials_retained"
        | "workspace_creation_confirmation_required"
        | "workspace_creation_branch_head_changed";
    }>
  | Readonly<{
      status: "unconfirmed";
      reason: "workspace_unavailable";
      workspaceId?: string;
      recoveryId?: string;
    }>;

/** 認可済みの作業領域登録を操作し、Git・内部Lock・Host Pathは公開しない。 @trace ARCH-000005, ARCH-000012 */
function changeWorkspaceRegistration(
  secrets: WorkspaceSecretInspection,
  directory: string,
  principalId: string,
  operation: "create" | "delete",
  workspaceId: string,
  input: Readonly<Record<string, unknown>>,
  authorize: () => boolean,
): WorkspaceRegistrationOutcome {
  const rejected = { status: "blocked", reason: "not_authorized" } as const;
  const invalid = { status: "blocked", reason: "invalid_input" } as const;
  if (!authorize()) return rejected;
  let current = true;
  const authorized = () => (current = current && authorize());
  const changed = () =>
    ({
      status: "unconfirmed",
      reason: "workspace_unavailable",
    }) as const;
  if (!UUID.test(workspaceId)) return invalid;
  const { name, baseBranch, baseCommit, acceptUncommittedChangesExcluded } =
    input;
  const keys = Object.keys(input);
  if (
    operation === "create"
      ? !isWorkspaceDisplayName(name) ||
        typeof baseBranch !== "string" ||
        !WORKSPACE_BASE_BRANCH.test(baseBranch) ||
        typeof baseCommit !== "string" ||
        !GIT_OBJECT_ID.test(baseCommit) ||
        (Object.hasOwn(input, "acceptUncommittedChangesExcluded") &&
          typeof acceptUncommittedChangesExcluded !== "boolean") ||
        keys.some(
          (key) =>
            key !== "name" &&
            key !== "baseBranch" &&
            key !== "baseCommit" &&
            key !== "acceptUncommittedChangesExcluded",
        ) ||
        containsWorkspaceOutputSecret(secrets, input)
      : keys.length !== 0
  )
    return invalid;
  const unknown = () =>
    ({
      status: "unconfirmed",
      reason: "workspace_unavailable",
      workspaceId,
    }) as const;
  const blocked = (reason: string): WorkspaceRegistrationOutcome => {
    switch (reason) {
      case "not_authorized":
      case "coordinator_workspace_not_authorized":
        return rejected;
      case "invalid_workspace":
        return invalid;
      case "lock_contended":
        return { status: "blocked", reason };
      case "worktree_locked":
      case "worktree_branch_in_use":
      case "worktree_target_mismatch":
        return { status: "blocked", reason: "workspace_busy" };
      case "workspace_missing":
      case "workspace_exists":
      case "workspace_discard_pending":
      case "workspace_busy":
      case "workspace_materials_retained":
      case "workspace_creation_confirmation_required":
      case "workspace_creation_branch_head_changed":
        return { status: "blocked", reason };
      default:
        return unknown();
    }
  };
  try {
    const result =
      operation === "create" &&
      typeof name === "string" &&
      typeof baseBranch === "string" &&
      typeof baseCommit === "string"
        ? createWorkspace(
            directory,
            {
              workspaceId,
              name,
              baseBranch,
              baseCommit,
              ...(typeof acceptUncommittedChangesExcluded === "boolean" && {
                acceptUncommittedChangesExcluded,
              }),
            },
            authorized,
            principalId,
          )
        : deleteWorkspace(directory, workspaceId, authorized);
    if (result.status === "blocked" && result.reason === "not_authorized")
      return rejected;
    if (!authorized()) return changed();
    if (result.status === "unconfirmed") {
      const recoveryId = readRecoveryReference(result);
      return recoveryId ? { ...unknown(), recoveryId } : unknown();
    }
    if (result.status === "blocked") return blocked(result.reason);
    if (result.value.status === "blocked") return blocked(result.value.reason);
    const git = result.value.git;
    if (git.status !== "completed") {
      if (!git.effectIssued) return blocked(git.reason);
      return unknown();
    }
    return {
      status: operation === "create" ? "created" : "discarded",
      workspaceId,
    };
  } catch (error) {
    if (
      error instanceof WorkspaceOperationFailure &&
      error.message === "coordinator_workspace_not_authorized"
    )
      return rejected;
    if (!authorized()) return changed();
    return error instanceof WorkspaceOperationFailure
      ? blocked(error.message)
      : unknown();
  }
}

type WorkspaceRegistrationWriteAccess = Pick<
  ResolvedWorkAccess,
  "root" | "principalId" | "authorizeWorkWrite"
>;

type WorkspaceRegistrationChange = Readonly<{
  kind: "create" | "delete" | "update";
  fields: Readonly<Record<string, unknown>>;
}>;
/** RESTとMCPが同じ対象と認可で登録操作を実行する。 @trace ARCH-000012 */
export function executeWorkspaceRegistrationMutation(
  secrets: WorkspaceSecretInspection,
  access: WorkspaceRegistrationWriteAccess,
  workspaceId: string,
  operation: WorkspaceRegistrationChange,
  repositoryId?: string,
): WorkspaceRegistrationOutcome {
  const result = changeRegisteredWorkspace(
    secrets,
    access,
    workspaceId,
    operation,
  );
  // 登録・改名・破棄の確定後に、操作の履歴へ分類値とIDだけを記録する。
  if (repositoryId !== undefined)
    recordWorkHistory(
      access,
      repositoryId,
      operation.kind === "create"
        ? "workspace.create"
        : operation.kind === "update"
          ? "workspace.rename"
          : "workspace.delete",
      classifyWorkHistoryOutcome(result, ["created", "renamed", "discarded"]),
      { workspaceId },
    );
  return result;
}

function changeRegisteredWorkspace(
  secrets: WorkspaceSecretInspection,
  access: WorkspaceRegistrationWriteAccess,
  workspaceId: string,
  operation: WorkspaceRegistrationChange,
): WorkspaceRegistrationOutcome {
  if (operation.kind === "update") {
    const { name } = operation.fields;
    if (
      Object.keys(operation.fields).join(",") !== "name" ||
      !isWorkspaceDisplayName(name) ||
      containsWorkspaceOutputSecret(secrets, operation.fields)
    )
      return { status: "blocked", reason: "invalid_input" } as const;
    const result = renameAuthorizedWorkWorkspace(
      access.root.directory,
      workspaceId,
      name,
      access.authorizeWorkWrite,
    );
    if (result.status === "blocked") return result;
    if (result.status === "unconfirmed")
      return {
        status: "unconfirmed",
        reason: "workspace_unavailable",
        workspaceId,
      } as const;
    return result.value.status === "missing"
      ? ({ status: "blocked", reason: "workspace_missing" } as const)
      : result.value;
  }
  return changeWorkspaceRegistration(
    secrets,
    access.root.directory,
    access.principalId,
    operation.kind,
    workspaceId,
    operation.fields,
    access.authorizeWorkWrite,
  );
}

/** 明示的な書込み拒否は固定理由だけ返し、それ以外は公開直前の認可を要する。 @trace ARCH-000012 */
export function canPublishWorkspaceRegistrationResult(
  access: Pick<ResolvedWorkAccess, "authorizeWorkRead" | "authorizeWorkWrite">,
  mode: "read" | "write",
  result:
    | ReturnType<typeof readRegisteredWorkspace>
    | WorkspaceRegistrationOutcome,
): boolean {
  return mode === "read"
    ? access.authorizeWorkRead()
    : (result.status === "blocked" &&
        "reason" in result &&
        result.reason === "not_authorized") ||
        access.authorizeWorkWrite();
}

class WorkspaceOperationFailure extends Error {}

function knownWorkspaceFailure(reason: WorkspaceWriteReason) {
  return new WorkspaceOperationFailure(reason);
}

function confirmWorkspaceCreationSource(
  repository: Repository,
  request: Readonly<{ baseBranch: string; baseCommit: string }>,
) {
  let source: ReturnType<typeof readWorktreeCreationSource>;
  try {
    source = readWorktreeCreationSource(repository, request.baseBranch);
  } catch {
    throw knownWorkspaceFailure("working_tree_status_unavailable");
  }
  if (source.observedBase?.commitId !== request.baseCommit)
    throw knownWorkspaceFailure("workspace_creation_branch_head_changed");
  return { observedBase: source.observedBase, dirty: source.dirty };
}

/** 複数の作業領域の実行枠を取った結果。使用中・認可の喪失・確かめられない場合を区別する。 @trace ARCH-000012 */
export type SlotsResult<T> =
  | Readonly<{ status: "completed"; value: T }>
  | Readonly<{ status: "blocked"; reason: "workspace_busy" | "not_authorized" }>
  | Readonly<{ status: "unconfirmed" }>;

/** 実行枠を取る順。Directを先、次にIsolationのUUIDの昇順。 @trace ARCH-000012 */
export function lockOrder(ids: readonly string[]) {
  return [...new Set(ids)].sort((a, b) => {
    if (a === b) return 0;
    if (a === "direct") return -1;
    if (b === "direct") return 1;
    const left = a.toLowerCase();
    const right = b.toLowerCase();
    return left < right ? -1 : left > right ? 1 : 0;
  });
}

/**
 * 既存の実行枠を固定順に入れ子で取り、どれかが使用中なら待たずに止める。
 * registrationがtrueなら、Directの実行枠に続けて登録の排他（Isolationの作成・破棄と同じ）も取る。
 * @trace ARCH-000012
 * @failure 使用中はworkspace_busy、認可の喪失はnot_authorized、取得・解放を確かめられない場合はunconfirmed。
 * @invariant 新しいロックを作らない。実行モデルの既存の実行枠と登録の排他だけを使う。
 * @concurrency 同期実行。待たずに取り、bodyの終了後に取得と逆の順で解放する。
 */
export function runInWorkspaces<T>(
  directory: string,
  ids: readonly string[],
  authorize: () => boolean,
  registration: boolean,
  body: (current: () => boolean) => T,
): SlotsResult<T> {
  const ordered = lockOrder(ids);
  const step = (
    index: number,
    held: readonly (() => boolean)[],
  ): SlotsResult<T> => {
    const id = ordered[index];
    if (id === undefined)
      return {
        status: "completed",
        value: body(() => held.every((current) => current())),
      };
    const result = runAuthorizedWorkWorkspaceMutation(
      directory,
      id,
      authorize,
      (current) => step(index + 1, [...held, current]),
      registration && id === "direct"
        ? { includeRegistration: true }
        : undefined,
    );
    if (result.status === "completed") return result.value;
    if (result.status === "blocked")
      return { status: "blocked", reason: result.reason };
    return { status: "unconfirmed" };
  };
  return step(0, []);
}

/**
 * 処置した作業領域ごとに、取り出し役へ評価のきっかけを送る。待機中の試行は実行枠の空きを待っている。
 * @trace ARCH-000012
 */
export function wakeWorkspaceDispatchers(
  runs: WorkAttemptRuns | undefined,
  scope: WorkRequestScope,
  repositoryId: string,
  directory: string,
) {
  return (workspaceIds: readonly string[]) => {
    for (const workspaceId of workspaceIds)
      runs?.wake({
        repositoryId,
        directory,
        workspaceId,
        source: workDispatchSource(scope),
      });
  };
}
