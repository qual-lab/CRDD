/**
 * Repository操作をVersion Controlの完成操作へ接続し、Coordinatorへ渡すリポジトリ環境を組み立てる。
 * @packageDocumentation
 * @responsibility 検査・認可済みの操作要求を対応するVersion Control操作へ渡す。Coordinatorが受け取るリポジトリ環境をVersion Controlと設定モデルから組み立て、書込みを伴う準備では`.crdd/`と`.crdd-tmp/`のローカル除外をRoot直下だけに効く行（`/.crdd/`・`/.crdd-tmp/`）として一度登録する。設定は呼出しごとに設定モデルで読み・検査し、Coordinatorの入力の形へ変換して渡す。
 * @trace ARCH-000004
 * @trace ARCH-000009
 * @trace ARCH-000012
 * @boundary ServerのRepository操作とVersion Control・設定モデル、およびCoordinatorへの環境の受渡し。
 */

import os from "node:os";
import { getModelCatalog } from "@qual-lab/crdd-ai-adapter";
import {
  readCoordinatorConfig,
  readExecutionIntelligenceConfig,
  readNetworkPolicy,
  readRepositoryAiSelection,
  readRepositoryManifest,
} from "@qual-lab/crdd-configuration-model";
import type {
  CoordinatorDiagnosticSink,
  RepositoryEnvironment,
  RepositoryEnvironmentOperations,
} from "@qual-lab/crdd-coordinator";
import {
  type IsolationSettings,
  initializeIsolation,
} from "@qual-lab/crdd-docker-isolation";
import {
  containsRecognizedSecretText,
  observeAuthorizedWorkspaceRegistration,
  runAuthorizedWorkWorkspaceMutation,
} from "@qual-lab/crdd-execution-model";
import {
  assessWorkspacePlacement,
  type ChangesResult,
  commitChanges,
  getRepository,
  pushAuthorizedWorkspaceRevision,
  pushRepositoryRevision,
  type RemoteTarget,
  type Repository,
  type RetiredSubmodule,
  readRemoteTarget,
  readRepositoryLocation,
  readRepositoryRevision,
  readRepositorySnapshot,
  readWorkingChanges,
  resolveVerifiedRepositoryRoot,
  stagePaths,
  unstagePaths,
  type WorkingChanges,
  workspaceWorktreeTarget,
} from "@qual-lab/crdd-version-control";
import type { GitHostCommitIdentity } from "../git-host/host.ts";
import {
  prepareRepositoryWorkDirectory,
  type SharedPublicationCredential,
} from "../session/access.ts";
import {
  GIT_OBJECT_ID,
  UUID,
  WORKSPACE_COMMIT_MESSAGE,
  WORKSPACE_COMMIT_MESSAGE_MAX_LENGTH,
  WORKSPACE_INDEX_PATH,
  WORKSPACE_INDEX_PATH_MAX_LENGTH,
} from "../transport/parse-json.ts";

/** Serverの実行管理または管理CLIの開始時に、DIが検証するHost所在を一度だけ渡す。 @trace ARCH-000012 */
export function initializeServerIsolation(): IsolationSettings | null {
  try {
    const windows = process.platform === "win32";
    const userDataDirectory = windows ? process.env.LOCALAPPDATA : undefined;
    return initializeIsolation({
      ...(windows && { windowsDirectory: process.env.SystemRoot ?? "" }),
      userHomeDirectory: os.userInfo().homedir,
      ...(userDataDirectory && { desktop: { userDataDirectory } }),
    });
  } catch {
    return null;
  }
}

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
          return pushRepositoryRevision(repository, request, current);
        return publication
          ? pushAuthorizedWorkspaceRevision(
              repository,
              request,
              publication,
              current,
            )
          : repositoryActionBlocked("repository_action_not_authorized");
      }
      if (request.operation === "create_commit")
        return commitIdentity === null
          ? repositoryActionBlocked("git_commit_identity_unavailable")
          : commitChanges(
              repository,
              {
                message: request.message,
                ...target,
                ...(commitIdentity && { identity: commitIdentity }),
              },
              current,
            );
      const selected = { paths: request.paths, ...target };
      return request.operation === "prepare"
        ? // ステージは必ず既知の機密の検査を通す。指定がなければ既定の判定を使う。
          stagePaths(repository, selected, {
            authorize: current,
            containsSecret: stageSecretPolicy ?? containsRecognizedSecretText,
          })
        : unstagePaths(repository, selected, current);
    },
    // Directのコミットは宣言から外れた子のDirectの手元のコピーを消し得るため、
    // Directの実行枠に続けて登録の排他も待たずに取る（H8）。
    workspaceId === "direct" && request.operation === "create_commit"
      ? { includeRegistration: true }
      : undefined,
  );
  if (result.status === "completed") return result.value;
  if (result.status === "blocked")
    return repositoryActionBlocked(
      result.reason === "workspace_busy"
        ? "workspace_busy"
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
    revisionIdentity: null,
  };
}

/** 作業ツリー資源の現在のGit変更と公開先。 @trace ARCH-000012 */
export type WorkspaceGitStatus = Readonly<{
  repositoryId: string;
  workspaceId: string;
  changeSet: Omit<
    WorkingChanges,
    "changedPaths" | "observationComplete" | "repositoryPathReported"
  >;
  publicationTarget: RemoteTarget;
}>;

/** 照合済み作業領域の変更一覧と公開先。ファイル差分や外部照会は行わない。 */
export function readWorkspaceGitStatus(
  repository: Repository,
  repositoryId: string,
  workspaceId: string,
): WorkspaceGitStatus {
  const changes = readWorkingChanges(repository, "HEAD");
  return Object.freeze({
    repositoryId,
    workspaceId,
    changeSet: Object.freeze({
      revisionChanges: changes.revisionChanges,
      preparedChanges: changes.preparedChanges,
      workingChanges: changes.workingChanges,
      unregisteredPaths: changes.unregisteredPaths,
    }),
    publicationTarget: readRemoteTarget(repository),
  });
}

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

export function isWorkspaceFilePath(path: unknown): path is string {
  return (
    typeof path === "string" &&
    path.length <= WORKSPACE_INDEX_PATH_MAX_LENGTH &&
    WORKSPACE_INDEX_PATH.test(path)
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

export function readWorkspaceCommitAction(
  workspaceId: unknown,
  message: unknown,
): WorkspaceCommitAction | null {
  return typeof workspaceId === "string" &&
    (workspaceId === "direct" || UUID.test(workspaceId)) &&
    typeof message === "string" &&
    message.length <= WORKSPACE_COMMIT_MESSAGE_MAX_LENGTH &&
    WORKSPACE_COMMIT_MESSAGE.test(message)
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
    revisionIdentity: result.revisionIdentity,
    ...(request.operation === "create_commit" &&
      result.status === "completed" &&
      result.retiredSubmodules !== undefined && {
        retiredSubmodules: readRetiredSubmodules(result.retiredSubmodules),
      }),
  };
}

const retiredResults = new Set<string>([
  "removed",
  "kept_uncommitted",
  "kept_in_use",
  "kept_unobservable",
  "kept_unauthorized",
  "removal_unconfirmed",
]);

/** コミットで宣言から外れた子の処置を、閉じた形（name・path・result）だけで写す。形が違えば結果を公開しない。 */
function readRetiredSubmodules(
  value: readonly RetiredSubmodule[],
): readonly RetiredSubmodule[] {
  if (
    !Array.isArray(value) ||
    value.length === 0 ||
    !value.every(
      (entry) =>
        Object.keys(entry).length === 3 &&
        isWorkspaceFilePath(entry.name) &&
        isWorkspaceFilePath(entry.path) &&
        retiredResults.has(entry.result),
    )
  )
    throw new Error("repository_action_result_mismatch");
  return value.map(({ name, path, result }) =>
    Object.freeze({ name, path, result }),
  );
}

/**
 * Coordinatorへ渡すリポジトリ環境をVersion Controlから組み立てる。
 * @responsibility 対象Rootの検証と、Coordinatorが呼出しごとに現在を観測する操作の束ね。書込みを伴う準備では`/.crdd/`と`/.crdd-tmp/`（Root固定）のローカル除外を一度登録する。
 * @trace ARCH-000004
 * @trace ARCH-000012
 * @input directory: 対象Repositoryの正規Root。purpose: 読取り・回復だけなら`read`、作業・修復・隔離診断で保存領域を作り得るなら`write`。
 * @returns リポジトリ環境と、組立てに使ったVersion Controlの参照。Rootを検証できない場合はnull。
 * @precondition 呼出し側が同じRepositoryの現在認可を確認済み。
 * @postcondition 各操作は呼出しの都度Version Controlで観測し、結果を保持しない。
 * @effect `write`だけローカル除外を登録し得る。それ以外はFilesystem観測のみ。
 * @failure 除外登録の失敗は既存の`ExecutionStorageBlockedError`で返す。登録後に除外が消されてもCoordinatorは検知しない。
 * @invariant Version Controlの差替え層を作らず、既存の完成操作をそのまま呼ぶ。
 * @boundary ServerとVersion Control、Coordinator。
 * @security 対象Root以外を操作しない。Rootを公開結果へ含めない。
 * @concurrency 新しい排他を追加しない。除外登録はVersion Controlの既存排他に従う。
 */
export async function prepareRepositoryEnvironment(
  directory: string,
  purpose: "read" | Readonly<{ write: () => boolean }>,
  isolationSettings?: IsolationSettings | null,
): Promise<Readonly<{
  environment: RepositoryEnvironment;
  repository: Repository;
}> | null> {
  const verified = getRepository(directory);
  if (verified.status !== "completed") return null;
  const repository = verified.capability;
  if (purpose !== "read")
    prepareRepositoryWorkDirectory(repository, purpose.write);
  const environment = await buildRepositoryEnvironment(
    directory,
    () => resolveVerifiedRepositoryRoot(repository),
    isolationSettings,
  );
  return Object.freeze({ environment, repository });
}

/**
 * Workspaceの先頭評価へ渡すリポジトリ環境を組み立てる。
 * @responsibility 評価の開始をVersion Controlの検証に依存させない。検証できる場合だけ`/.crdd/`と`/.crdd-tmp/`（Root固定）のローカル除外を一度登録する。
 * @trace ARCH-000004
 * @trace ARCH-000012
 * @input directory: 対象Repositoryの正規Root。
 * @returns 環境。Rootを検証できない間は、Coordinatorの各観測がRootをnullとして受け取る。
 * @precondition 呼出し側が同じWorkspaceの評価の権限を確認済み。
 * @postcondition 開始者の判定など、Repositoryの検証を要しない評価の段階は従来どおり進む。
 * @effect 検証できた場合だけローカル除外を登録し得る。
 * @failure 除外登録の失敗は既存の`ExecutionStorageBlockedError`で返す。
 * @invariant 検証できないRootを検証済みとして扱わない。
 * @boundary ServerとVersion Control、Coordinator。
 * @security 対象Root以外を操作しない。
 * @concurrency 新しい排他を追加しない。
 */
export async function prepareEvaluationEnvironment(
  directory: string,
  authorize: () => boolean,
  isolationSettings?: IsolationSettings | null,
  diagnostics?: CoordinatorDiagnosticSink,
): Promise<RepositoryEnvironment> {
  const verified = getRepository(directory);
  if (verified.status !== "completed")
    // 検証は呼出しごとにやり直し、検証できるまでRootを返さない。
    return buildRepositoryEnvironment(
      directory,
      () => {
        const located = getRepository(directory);
        return located.status === "completed"
          ? resolveVerifiedRepositoryRoot(located.capability)
          : null;
      },
      isolationSettings,
      diagnostics,
    );
  const repository = verified.capability;
  prepareRepositoryWorkDirectory(repository, authorize);
  return buildRepositoryEnvironment(
    directory,
    () => resolveVerifiedRepositoryRoot(repository),
    isolationSettings,
    diagnostics,
  );
}

async function buildRepositoryEnvironment(
  directory: string,
  observeRoot: () => string | null,
  isolationSettings?: IsolationSettings | null,
  diagnostics?: CoordinatorDiagnosticSink,
): Promise<RepositoryEnvironment> {
  const { createRepositoryEnvironment } = await import(
    "@qual-lab/crdd-coordinator"
  );
  // 改訂・Commit・Snapshot・配置は、従来どおり呼出しごとにRootを検証し直してから読む。
  const current = () => {
    const located = getRepository(directory);
    return located.status === "completed" ? located.capability : null;
  };
  return createRepositoryEnvironment({
    directory,
    isolationSettings: isolationSettings ?? null,
    ...(diagnostics && { diagnostics }),
    observeRoot,
    observePlacement: () => {
      const placed = getRepository(directory, "placement");
      return placed.status === "completed" ? placed.placement : null;
    },
    readRevision: () => {
      const capability = current();
      return capability ? readRepositoryRevision(capability) : null;
    },
    readSnapshot: () => readRepositorySnapshot(current()),
    readLocation: ((
      target: string,
      mode?: "placement" | "placement_and_head",
    ) =>
      mode === undefined
        ? readRepositoryLocation(target)
        : readRepositoryLocation(
            target,
            mode,
          )) as RepositoryEnvironmentOperations["readLocation"],
    workspaceTreeDirectory: (workspaceId) =>
      workspaceWorktreeTarget(workspaceId).relativePath,
    assessWorkspace: (workspaceId, purpose) =>
      assessWorkspacePlacement(directory, workspaceId, purpose),
    // 設定は呼出しごとに、Coordinatorが渡したRootを読み直す。結果を保持しない。
    readManifest: (root) => {
      const read = readRepositoryManifest(root);
      return read.status === "ready"
        ? {
            status: "ready",
            projectId: read.manifest.projectId,
            identity: read.identity,
          }
        : read;
    },
    readNetworkPolicy: (root) => {
      const read = readNetworkPolicy(root);
      return read.status === "ready"
        ? { status: "ready", allowedHosts: read.policy.allowedHosts }
        : read;
    },
    // 読み込んだ設定の検査は、同じ時点の技術カタログで設定モデルが行う。
    readAiSelection: (root) =>
      readRepositoryAiSelection(root, getModelCatalog().catalog),
    readExecutionIntelligenceConfig: (root) =>
      readExecutionIntelligenceConfig(root),
    readCoordinatorConfig: (root) => readCoordinatorConfig(root),
  });
}
