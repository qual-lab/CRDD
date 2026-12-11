/**
 * HTTP／MCP共通の作業領域管理を所有する。
 * @responsibility 対象・世代を照合し、実行モデルへの保存とVersion Controlの処置を接続する。
 * @trace ARCH-000005, ARCH-000012
 * @boundary 確認済みの要求、既存の実行・採用排他、Worktreeの操作。
 */

import fs from "node:fs";
import path from "node:path";
import {
  containsRecognizedSecretMaterial,
  containsRecognizedSecretText,
} from "@qual-lab/crdd-coordinator";
import {
  createAuthorizedWorkWorkspace,
  deleteAuthorizedWorkWorkspace,
  isWorkspaceDisplayName,
  renameAuthorizedWorkWorkspace,
  observeAuthorizedWorkspaceRegistration,
  runAuthorizedWorkWorkspaceMutation,
} from "@qual-lab/crdd-execution-model";
import {
  accessWorkspaceIgnore,
  createWorktree,
  expandWorkspaceSubmoduleAt,
  listWorkspaceSubmodules,
  getRepository,
  getWorktree,
  mergeRegisteredWorkspaceCommit,
  type Repository,
  readCommitDiff,
  readCommitMergeBase,
  readFile,
  readPrimaryMergeTarget,
  readRepositoryRevision,
  readTree,
  readWorkingChanges,
  readWorktreeFileContents,
  readWorkspaceStagingDiff,
  readWorktreeCreationSource,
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
} from "./work-access.ts";
import { GIT_OBJECT_ID, UUID } from "../transport/parse-json.ts";
import { readWorkspaceGitStatus } from "./repository.ts";
import { readDirectoryIdentity } from "./scope.ts";
import {
  isWorkspaceDiffPath,
  WORKSPACE_BASE_BRANCH,
  type WorkspaceDiffComparison,
} from "./workspace-request.ts";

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
    return containsRecognizedSecretText(lines.join("\n"));
  });
}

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
            prepareRepositoryWorkDirectory(repository.capability),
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
  if (containsRecognizedSecretMaterial(path, "")) return secret;
  try {
    const bytes = readWorktreeFileContents(repository, path);
    if (bytes === null) return missing;
    if (containsRecognizedSecretText(bytes)) return secret;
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
  primaryHead: string;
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
  if (containsWorkspaceOutputSecret(projection))
    throw Error("workspace_unavailable");
  return projection;
}

/** 除外の参照・編集を、同じ認可済み作業領域への操作として扱う。 @trace ARCH-000005, ARCH-000012 */
export function executeRegisteredWorkspaceIgnore(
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
        containsRecognizedSecretText(request.pattern)
      )
        return secret;
      const result = accessWorkspaceIgnore(
        repo.capability,
        workspaceId,
        request,
        () => current() && registration.current(),
      );
      return result.status === "available" &&
        containsWorkspaceOutputSecret(result)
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

/** 子（サブモジュール）の一覧と手動の展開の要求。 */
export type WorkspaceSubmoduleRequest =
  | Readonly<{ kind: "list" }>
  | Readonly<{ kind: "expand"; path: string }>;

/**
 * 作業領域の子を一覧し、指定した子を手元のコピーから展開する。DirectとIsolationで同じ規則を使う。
 * @trace ARCH-000009, ARCH-000012
 * @effect 一覧は読取りだけ。展開は同じ作業領域のGit書込みと排他して、子の作業ツリーだけへ書く。ステージ・コミット・通信はしない。
 */
export function executeWorkspaceSubmodules(
  access: ResolvedWorkAccess,
  workspaceId: string,
  request: WorkspaceSubmoduleRequest,
) {
  const unknown = {
    status: "unknown",
    reason: "workspace_submodule_unconfirmed",
  } as const;
  const denied = {
    status: "blocked",
    reason: "workspace_submodule_not_authorized",
  } as const;
  const invalid = {
    status: "blocked",
    reason: "workspace_submodule_invalid_input",
  } as const;
  if (workspaceId !== "direct" && !UUID.test(workspaceId)) return invalid;
  if (
    request.kind === "expand" &&
    !isWorkspaceDiffPath(request.path, "working")
  )
    return invalid;
  const write = request.kind === "expand";
  const authorized = write
    ? access.authorizeWorkWrite
    : access.authorizeWorkRead;
  const root = access.root.directory;
  try {
    if (!authorized()) return denied;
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
        return authorized() ? ({ status: "missing" } as const) : denied;
      return registration.reason === "not_authorized" ? denied : unknown;
    }
    const current = () => authorized() && registration.current();
    if (request.kind === "list") {
      const listed = listWorkspaceSubmodules(root, workspaceId);
      if (!listed || !current()) return unknown;
      const value = { status: "available", ...listed } as const;
      return containsWorkspaceOutputSecret(value)
        ? ({
            status: "blocked",
            reason: "workspace_submodule_secret_detected",
          } as const)
        : value;
    }
    const mutation = runAuthorizedWorkWorkspaceMutation(
      root,
      workspaceId,
      authorized,
      (lease) =>
        expandWorkspaceSubmoduleAt(
          root,
          workspaceId,
          request.path,
          () => lease() && registration.current(),
        ),
    );
    if (mutation.status === "blocked")
      return mutation.reason === "workspace_busy"
        ? ({ status: "blocked", reason: "workspace_busy" } as const)
        : denied;
    if (mutation.status !== "completed") return unknown;
    switch (mutation.value) {
      case "expanded":
        return { status: "completed", path: request.path } as const;
      case "not_found":
        return { status: "missing" } as const;
      case "missing":
        return {
          status: "blocked",
          reason: "workspace_submodule_fetch_required",
        } as const;
      case "changed":
        return {
          status: "blocked",
          reason: "workspace_submodule_changed",
        } as const;
      default:
        return unknown;
    }
  } catch {
    return unknown;
  }
}

/** 登録済みのDirect・Isolationの変更をGitから読む。Gitにも保存にも書かない。 @trace ARCH-000005, ARCH-000012 */
export function readRegisteredWorkspace(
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
        containsWorkspaceOutputSecret(request.path)))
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
          primaryHead: primary?.expectedTargetHead ?? workspace.head,
          baseCommit,
          committedPaths: revisionChanges,
          stagedPaths: preparedChanges,
          workingPaths: workingChanges,
          untrackedPaths: unregisteredPaths,
        } satisfies RegisteredWorkspaceChanges;
      }
      if (request.comparison === "staging")
        return projectWorkspaceStagingDiff(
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
      !(value.kind === "diff" && value.comparison === "staging") &&
      containsWorkspaceOutputSecret(value)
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

/** 旧保存を経由せず、同じリポジトリの登録済みIsolationからDirectへ通常マージする。 @trace ARCH-000012 */
function mergeWorkspaceRegistration(
  access: WorkspaceRegistrationWriteAccess,
  workspaceId: string,
  sourceCommit: string,
) {
  const unavailable = {
    status: "unconfirmed",
    reason: "commit_merge_outcome_unknown",
  } as const;
  const rejected = { status: "blocked", reason: "not_authorized" } as const;
  if (!UUID.test(workspaceId) || !isGitObjectId(sourceCommit))
    return { status: "blocked", reason: "invalid_input" } as const;
  if (!access.authorizeWorkWrite()) return rejected;
  let valid = true;
  const authorize = () => (valid = valid && access.authorizeWorkWrite());
  const authority = {
    root: access.root,
    principalId: access.principalId,
    revalidate: authorize,
  };
  const source = observeAuthorizedWorkspaceRegistration(authority, workspaceId);
  if (source.status === "missing")
    return { status: "blocked", reason: "workspace_missing" } as const;
  if (source.status !== "available")
    return source.reason === "not_authorized" ? rejected : unavailable;
  const destination = observeAuthorizedWorkspaceRegistration(
    authority,
    "direct",
  );
  if (destination.status !== "available")
    return destination.status === "blocked" &&
      destination.reason === "not_authorized"
      ? rejected
      : unavailable;
  const directory = access.root.directory;
  // 対象の順は常に正本→Isolation。既存の実行枠は待たずに取れなければ止める。
  const result = runAuthorizedWorkWorkspaceMutation(
    directory,
    "direct",
    authorize,
    (directCurrent) =>
      runAuthorizedWorkWorkspaceMutation(
        directory,
        workspaceId,
        authorize,
        (workspaceCurrent) => {
          const current = () =>
            authorize() &&
            directCurrent() &&
            workspaceCurrent() &&
            destination.current() &&
            source.current();
          if (!current()) return unavailable;
          const repository = getRepository(directory, "placement");
          if (
            repository.status !== "completed" ||
            repository.placement.directory !== directory ||
            repository.placement.linked
          )
            return unavailable;
          const merge = mergeRegisteredWorkspaceCommit(
            repository.capability,
            workspaceId,
            sourceCommit,
            current,
          );
          return merge.status === "blocked" &&
            merge.reason === "not_authorized" &&
            valid
            ? unavailable
            : merge;
        },
      ),
  );
  if (result.status === "blocked") return result;
  if (result.status === "unconfirmed") return unavailable;
  const isolated = result.value;
  if (isolated.status === "blocked") return isolated;
  if (isolated.status === "unconfirmed") return unavailable;
  if (!authorize() || !source.current() || !destination.current())
    return unavailable;
  const merge = isolated.value;
  return merge.status === "merged" || merge.status === "already_integrated"
    ? { ...merge, workspaceId, sourceCommit }
    : merge;
}

/** 認可済みの作業領域登録を操作し、Git・内部Lock・Host Pathは公開しない。 @trace ARCH-000005, ARCH-000012 */
function changeWorkspaceRegistration(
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
        containsWorkspaceOutputSecret(input)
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
      const recoveryId =
        "recoveryId" in result && typeof result.recoveryId === "string"
          ? result.recoveryId
          : undefined;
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
type WorkspaceRegistrationMerge = Readonly<{
  kind: "merge";
  sourceCommit: string;
}>;

/** RESTとMCPが同じ対象と認可で登録操作を実行する。 @trace ARCH-000012 */
export function executeWorkspaceRegistrationMutation(
  access: WorkspaceRegistrationWriteAccess,
  workspaceId: string,
  operation: WorkspaceRegistrationChange,
): WorkspaceRegistrationOutcome;
export function executeWorkspaceRegistrationMutation(
  access: WorkspaceRegistrationWriteAccess,
  workspaceId: string,
  operation: WorkspaceRegistrationMerge,
): ReturnType<typeof mergeWorkspaceRegistration>;
export function executeWorkspaceRegistrationMutation(
  access: WorkspaceRegistrationWriteAccess,
  workspaceId: string,
  operation: WorkspaceRegistrationChange | WorkspaceRegistrationMerge,
) {
  if (operation.kind === "update") {
    const { name } = operation.fields;
    if (
      Object.keys(operation.fields).join(",") !== "name" ||
      !isWorkspaceDisplayName(name) ||
      containsWorkspaceOutputSecret(operation.fields)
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
  return operation.kind === "merge"
    ? mergeWorkspaceRegistration(access, workspaceId, operation.sourceCommit)
    : changeWorkspaceRegistration(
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
    | WorkspaceRegistrationOutcome
    | ReturnType<typeof mergeWorkspaceRegistration>,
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
