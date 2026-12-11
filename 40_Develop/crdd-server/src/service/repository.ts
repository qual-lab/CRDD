/**
 * Repository操作をVersion Controlの完成操作へ接続する。
 * @packageDocumentation
 * @responsibility 検査・認可済みの操作要求を対応するVersion Control操作へ渡す。
 * @trace ARCH-000009
 * @trace ARCH-000012
 * @boundary ServerのRepository操作とVersion Control。
 */

import {
  observeAuthorizedWorkspaceRegistration,
  runAuthorizedWorkWorkspaceMutation,
} from "@qual-lab/crdd-execution-model";
import {
  type ChangesResult,
  commitChanges,
  pushAuthorizedWorkspaceRevision,
  pushRepositoryRevision,
  type RemoteTarget,
  type Repository,
  readRemoteTarget,
  readWorkingChanges,
  resolveVerifiedRepositoryRoot,
  stagePaths,
  unstagePaths,
  type WorkingChanges,
} from "@qual-lab/crdd-version-control";
import type { GitHostCommitIdentity } from "../git-host/host.ts";
import type { SharedPublicationCredential } from "../session/access.ts";
import { GIT_OBJECT_ID, UUID } from "../transport/parse-json.ts";
import {
  workspaceCommitMessageSchema,
  workspaceIndexPathSchema,
} from "./workspace-request.ts";

/**
 * Workbenchの確定済み操作をGitの完成操作へ対応付ける。
 * @responsibility UI操作名を技術要求へ変換し、認可・搬送・保存は呼出し側に残す。
 * @trace ARCH-000009
 * @trace ARCH-000012
 * @input 現在認可を確認済みのRepositoryと閉形式のUI操作要求。
 * @returns VCの元の技術結果をそのまま返す。
 * @precondition HTTPの対象・資格・現在許可は呼出し側で確認済み。
 * @postcondition 一要求を一つのVC完成操作へ配送する。
 * @effect 操作に応じIndex・Commit・確認済みRemoteへEffectを発行し得る。
 * @failure VCのunknown・発行済み・未確認を成功や未実施へ畳まない。
 * @invariant 自動再送・Force操作・新しい保存状態を追加しない。
 * @boundary WorkbenchのUI要求とGit技術操作。
 * @security 任意Commandや未定義fieldを下位へ渡さない。
 * @concurrency 呼出し側の既存認可・実行調停の範囲で同期実行する。
 */
export function executeRepositoryAction(
  repository: Repository,
  request: RepositoryActionRequest,
  authorized: () => boolean,
  principalId?: string,
  stageSecretPolicy?: (bytes: Uint8Array) => boolean,
  publication?: SharedPublicationCredential | null,
  commitIdentity?: GitHostCommitIdentity | null,
): ChangesResult {
  const directory = resolveVerifiedRepositoryRoot(repository);
  if (!directory) throw Error("repository_action_outcome_unconfirmed");
  const { workspaceId } = request;
  const result = runAuthorizedWorkWorkspaceMutation(
    directory,
    workspaceId,
    authorized,
    (current) => {
      // DirectもIsolationも、本人と登録済みの作業領域を同じ規則で確かめる。
      if (!principalId)
        return repositoryActionBlocked("repository_action_not_authorized");
      const registration = observeAuthorizedWorkspaceRegistration(
        { root: { directory }, principalId, revalidate: current },
        workspaceId,
      );
      if (registration.status === "missing")
        return repositoryActionBlocked("workspace_missing");
      if (registration.status !== "available")
        return repositoryActionBlocked(
          registration.reason === "not_authorized" && !authorized()
            ? "repository_action_not_authorized"
            : "workspace_unavailable",
        );
      const target = workspaceId === "direct" ? {} : { workspaceId };
      if (request.operation === "push_commit") {
        if ("destination" in request)
          return pushRepositoryRevision(repository, request);
        return publication
          ? pushAuthorizedWorkspaceRevision(repository, request, {
              address: publication.address,
              readAccessToken: () =>
                current() ? publication.readAccessToken() : null,
            })
          : repositoryActionBlocked("repository_action_not_authorized");
      }
      if (request.operation === "create_commit")
        return commitIdentity === null
          ? repositoryActionBlocked("git_commit_identity_unavailable")
          : commitChanges(repository, {
              message: request.message,
              ...target,
              ...(commitIdentity && { identity: commitIdentity }),
            });
      const selected = { paths: request.paths, ...target };
      return request.operation === "prepare"
        ? stagePaths(
            repository,
            selected,
            stageSecretPolicy && {
              authorize: current,
              containsSecret: stageSecretPolicy,
            },
          )
        : unstagePaths(repository, selected);
    },
  );
  if (result.status === "completed") return result.value;
  if (result.status === "blocked")
    return repositoryActionBlocked(
      result.reason === "workspace_busy"
        ? "coordinator_lease_unavailable"
        : "repository_action_not_authorized",
    );
  throw Error("repository_action_outcome_unconfirmed", { cause: result });
}

/** 公開のステージだけで既存の機密判定を使う。Git書込みの実行枠内で検査を行う。 @trace ARCH-000009, ARCH-000012 */
export async function executePublicRepositoryAction(
  repository: Repository,
  request: RepositoryActionRequest,
  authorized: () => boolean,
  principalId?: string,
  publication?: SharedPublicationCredential | null,
  commitIdentity?: GitHostCommitIdentity | null,
) {
  if (request.operation !== "prepare")
    return executeRepositoryAction(
      repository,
      request,
      authorized,
      principalId,
      undefined,
      publication,
      commitIdentity,
    );
  const { containsRecognizedSecretText } = await import(
    "@qual-lab/crdd-coordinator"
  );
  const { rejectedPath, ...result } = executeRepositoryAction(
    repository,
    request,
    authorized,
    principalId,
    containsRecognizedSecretText,
  );
  return rejectedPath !== undefined &&
    !containsRecognizedSecretText(rejectedPath)
    ? { ...result, rejectedPath }
    : result;
}

function repositoryActionBlocked(reason: string): ChangesResult {
  return {
    status: "blocked",
    reason,
    effectIssued: false,
    effectConfirmed: false,
    revisionIdentity: null,
    automaticRetryIssued: false,
    forcePublicationIssued: false,
  };
}

/** 現在のGit変更と公開先を表す、作業ツリー資源の成功結果。 @trace ARCH-000012 */
export type WorkspaceGitStatus = Readonly<{
  state: "available";
  changeSet: Omit<WorkingChanges, "changedPaths">;
  publicationTarget: RemoteTarget;
  reason: null;
}>;

/** 照合済み作業領域の変更一覧と公開先。ファイル差分や外部照会は行わない。 */
export function readWorkspaceGitStatus(
  repository: Repository,
  repositoryId: string,
  workspaceId: string,
): WorkspaceGitStatusResponse {
  const changes = readWorkingChanges(repository, "HEAD");
  return Object.freeze({
    kind: "status",
    repositoryId,
    workspaceId,
    worktree: {
      state: "available" as const,
      changeSet: Object.freeze({
        contract: changes.contract,
        contractRevision: changes.contractRevision,
        revisionChanges: changes.revisionChanges,
        preparedChanges: changes.preparedChanges,
        workingChanges: changes.workingChanges,
        unregisteredPaths: changes.unregisteredPaths,
        observationComplete: changes.observationComplete,
        repositoryPathReported: changes.repositoryPathReported,
      }),
      publicationTarget: readRemoteTarget(repository),
      reason: null,
    },
  });
}

type WorkspaceGitStatusResponse = Readonly<{
  repositoryId: string;
  workspaceId: string;
  kind: "status";
  worktree: WorkspaceGitStatus;
}>;

/**
 * WorkbenchのRepository操作要求を定義する。
 * @responsibility UI／HTTPの操作名を所有し、Git技術APIへ業務上の操作集合を持ち込まない。
 * @trace ARCH-000009
 * @trace ARCH-000012
 * @boundary 既存Form／JSONの形状を維持する。新しい実行許可を発行しない。
 */
type WorkspaceIndexAction = Readonly<{
  operation: "prepare" | "unprepare";
  workspaceId: string;
  paths: readonly string[];
}>;

const workspaceIndexPath = new RegExp(workspaceIndexPathSchema.pattern, "u");

export function isWorkspaceFilePath(path: unknown): path is string {
  return (
    typeof path === "string" &&
    path.length <= workspaceIndexPathSchema.maxLength &&
    workspaceIndexPath.test(path)
  );
}

/** 通信方式によらず、選択されたWorkspaceとリポジトリ相対Pathだけを受け付ける。 */
export function readWorkspaceIndexAction(
  operation: WorkspaceIndexAction["operation"],
  workspaceId: unknown,
  selectedPath: unknown,
): WorkspaceIndexAction | null {
  if (
    typeof workspaceId !== "string" ||
    (workspaceId !== "direct" && !UUID.test(workspaceId)) ||
    !isWorkspaceFilePath(selectedPath)
  )
    return null;
  return { operation, workspaceId, paths: [selectedPath] };
}

type SharedWorkspacePushAction = Readonly<{
  operation: "push_commit";
  workspaceId: string;
  revisionIdentity: string;
}>;

export type RepositoryActionRequest =
  | SharedWorkspacePushAction
  | WorkspaceIndexAction
  | WorkspaceCommitAction
  | Readonly<{
      operation: "push_commit";
      workspaceId: string;
      destination: string;
      destinationIdentity: string;
      branch: string;
      revisionIdentity: string;
      humanConfirmed: true;
    }>;

type WorkspaceCommitAction = Readonly<{
  operation: "create_commit";
  workspaceId: string;
  message: string;
}>;

const workspaceCommitMessage = new RegExp(
  workspaceCommitMessageSchema.pattern,
  "u",
);

export function readWorkspaceCommitAction(
  workspaceId: unknown,
  message: unknown,
): WorkspaceCommitAction | null {
  return typeof workspaceId === "string" &&
    (workspaceId === "direct" || UUID.test(workspaceId)) &&
    typeof message === "string" &&
    message.length <= workspaceCommitMessageSchema.maxLength &&
    workspaceCommitMessage.test(message)
    ? { operation: "create_commit", workspaceId, message }
    : null;
}

/** 共有の送信先は対象の上流設定と登録済みoriginから決める。 */
export function readSharedWorkspacePushAction(
  workspaceId: unknown,
  revisionIdentity: unknown,
): SharedWorkspacePushAction | null {
  return typeof workspaceId === "string" &&
    (workspaceId === "direct" || UUID.test(workspaceId)) &&
    typeof revisionIdentity === "string" &&
    GIT_OBJECT_ID.test(revisionIdentity)
    ? { operation: "push_commit", workspaceId, revisionIdentity }
    : null;
}

/** Gitが保証した結果から公開項目を取り出し、push先に渡したコミットと相関する。 @trace ARCH-000009 */
export function projectRepositoryActionResult(
  request: RepositoryActionRequest,
  result: ChangesResult,
): ChangesResult {
  if (
    request.operation === "push_commit" &&
    (result.status === "completed" || result.revisionIdentity !== null) &&
    result.revisionIdentity !== request.revisionIdentity
  )
    throw new Error("repository_action_result_mismatch");
  return {
    status: result.status,
    reason: result.reason,
    ...(result.rejectedPath !== undefined && {
      rejectedPath: result.rejectedPath,
    }),
    effectIssued: result.effectIssued,
    effectConfirmed: result.effectConfirmed,
    revisionIdentity: result.revisionIdentity,
    automaticRetryIssued: result.automaticRetryIssued,
    forcePublicationIssued: result.forcePublicationIssued,
  };
}
