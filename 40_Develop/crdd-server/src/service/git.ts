/**
 * 作業領域どうしの取り込み、上流の取得・プルと、作業領域のGit操作の要求の読取り・名義・結果の写しを所有する。
 * @responsibility 入力の検査、本人と登録済み作業領域の確認、実行枠の固定順の取得（待たない）を行い、Version Controlの完成操作へ渡す。子の追加・切替え・外す・取得も同じ受付・実行枠・結果の写しで扱い、完成操作の呼出しは service/submodule.ts へ渡す。
 * @trace ARCH-000009, ARCH-000012
 * @boundary RESTとMCPが共用する作業領域のGit操作とVersion Control。実行枠の取得は service/workspace.ts、子の操作は service/submodule.ts、通信方式の分類は transport が所有する。
 * @security 応答と例外へURL・Gitの出力・絶対パス・トークンを含めない。資格は呼出し側が要求ごとに確認したものだけを使う。
 */

import {
  observeAuthorizedWorkspaceRegistration,
  type WorkHistoryOperation,
} from "@qual-lab/crdd-execution-model";
import {
  fetchWorkspaceUpstream,
  type GitRetrievalCredential,
  getRepository,
  isCommitIdentity,
  mergeWorkspaceCommit,
  pullWorkspaceUpstream,
  readGitUser,
  type RetiredSubmodule,
  type SubmoduleConflictDetails,
} from "@qual-lab/crdd-version-control";
import { GIT_OBJECT_ID, UUID } from "../transport/parse-json.ts";
import { classifyWorkHistoryOutcome, recordWorkHistory } from "./history.ts";
import {
  executeWorkspaceSubmoduleChange,
  isRevisionName,
  isSubmoduleName,
  isSubmodulePath,
  isSubmoduleUrl,
  type WorkspaceSubmoduleChangeRequest,
} from "./submodule.ts";
import {
  containsWorkspaceOutputSecret,
  lockOrder,
  runInWorkspaces,
  type WorkspaceSecretInspection,
} from "./workspace.ts";

/** 作業領域のGit操作に必要な、照合済みの保存先・本人・書込み認可。 @trace ARCH-000012 */
export type WorkspaceGitAccess = Readonly<{
  root: Readonly<{ directory: string }>;
  principalId: string;
  authorizeWorkWrite: () => boolean;
}>;

/** マージ・プルの名義（作成者とコミッター）。 @trace ARCH-000009 */
export type WorkspaceCommitIdentity = Readonly<{ name: string; email: string }>;

/**
 * 要求ごとの資格と名義。sharedは受付で確認した本人の資格と連携した名義、localはローカルのGit設定を使う。
 * @trace ARCH-000012
 */
export type WorkspaceGitCredentials =
  | Readonly<{
      kind: "shared";
      retrieval: GitRetrievalCredential | null;
      identity: WorkspaceCommitIdentity | null;
    }>
  | Readonly<{ kind: "local" }>;

/** 作業領域のGit操作の要求。workspaceIdはパスの作業領域（取り込み先・操作の対象）。 @trace ARCH-000012 */
export type WorkspaceGitRequest =
  | Readonly<{
      kind: "merge";
      sourceWorkspaceId: string;
      sourceCommit: string;
    }>
  | Readonly<{ kind: "fetch" }>
  | Readonly<{ kind: "pull"; revisionIdentity: string }>
  | WorkspaceSubmoduleChangeRequest;

/**
 * 公開する結果。取り込みとプルは同じ形（merged・already_integrated）を返す。
 * blocked・unconfirmedの理由は transport の明示表で分類する。
 * @trace ARCH-000012
 */
export type WorkspaceGitOutcome =
  | Readonly<{
      status: "merged";
      workspaceId: string;
      head: string;
      staleSubmodules?: readonly string[];
      retiredSubmodules?: readonly RetiredSubmodule[];
      sourceWorkspaceId?: string;
      sourceCommit?: string;
    }>
  | Readonly<{
      status: "already_integrated";
      workspaceId: string;
      head: string;
      sourceWorkspaceId?: string;
      sourceCommit?: string;
    }>
  | Readonly<{
      status: "fetched";
      workspaceId: string;
      branch: string;
      revision: string;
    }>
  | Readonly<{
      status: "completed";
      workspaceId: string;
      path: string;
      head: string | null;
    }>
  | Readonly<{
      status: "blocked";
      reason: string;
      details?: SubmoduleConflictDetails;
    }>
  | Readonly<{ status: "unconfirmed"; reason: string }>;

const blocked = (reason: string) =>
  Object.freeze({ status: "blocked", reason }) as WorkspaceGitOutcome;
const unconfirmed = (reason: string) =>
  Object.freeze({ status: "unconfirmed", reason }) as WorkspaceGitOutcome;
const invalid = blocked("invalid_input");
const denied = blocked("not_authorized");
const unavailable = blocked("workspace_unavailable");

const isWorkspaceId = (value: unknown): value is string =>
  typeof value === "string" && (value === "direct" || UUID.test(value));
const isGitObjectId = (value: unknown): value is string =>
  typeof value === "string" && GIT_OBJECT_ID.test(value);

/**
 * 入力を閉じた形で検査する。値を文字列化しない。
 * @trace ARCH-000012
 * @returns 正しい要求か、null（invalid_input）。
 */
export function readWorkspaceGitRequest(
  secrets: WorkspaceSecretInspection,
  kind: WorkspaceGitRequest["kind"],
  input: Readonly<Record<string, unknown>>,
): WorkspaceGitRequest | null {
  const keys = Object.keys(input).sort().join(",");
  const exact = (...fields: string[]) => keys === [...fields].sort().join(",");
  let request: WorkspaceGitRequest | null = null;
  switch (kind) {
    case "merge":
      request =
        exact("sourceWorkspaceId", "sourceCommit") &&
        isWorkspaceId(input.sourceWorkspaceId) &&
        isGitObjectId(input.sourceCommit)
          ? {
              kind,
              sourceWorkspaceId: input.sourceWorkspaceId,
              sourceCommit: input.sourceCommit,
            }
          : null;
      break;
    case "fetch":
      request = exact() ? { kind } : null;
      break;
    case "pull":
      request =
        exact("revisionIdentity") && isGitObjectId(input.revisionIdentity)
          ? { kind, revisionIdentity: input.revisionIdentity }
          : null;
      break;
    case "add_submodule": {
      const named = Object.hasOwn(input, "name");
      request =
        (named
          ? exact("path", "url", "revision", "name")
          : exact("path", "url", "revision")) &&
        isSubmodulePath(input.path) &&
        isSubmoduleUrl(input.url) &&
        isRevisionName(input.revision) &&
        (!named || isSubmoduleName(input.name))
          ? {
              kind,
              path: input.path,
              url: input.url,
              revision: input.revision,
              ...(named && { name: input.name as string }),
            }
          : null;
      break;
    }
    case "update_submodule":
      request =
        exact("path", "revision") &&
        isSubmodulePath(input.path) &&
        isRevisionName(input.revision)
          ? { kind, path: input.path, revision: input.revision }
          : null;
      break;
    case "remove_submodule":
      request =
        exact("path") && isSubmodulePath(input.path)
          ? { kind, path: input.path }
          : null;
      break;
    case "fetch_submodule":
      request =
        exact("path") && isSubmodulePath(input.path)
          ? { kind, path: input.path }
          : null;
      break;
  }
  // 既知の機密を含む入力は保存・送信先へ渡さない。
  return request &&
    !Object.values(request).some(
      (value) =>
        typeof value === "string" &&
        secrets.containsRecognizedSecretText(value),
    )
    ? request
    : null;
}

/** 実行枠を取る作業領域と、登録の排他の要否。 */
function workspacesFor(
  workspaceId: string,
  request: WorkspaceGitRequest,
): Readonly<{ ids: readonly string[]; registration: boolean }> {
  switch (request.kind) {
    case "merge":
      // Directが取り込み先なら、宣言から外れた子のDirectの手元のコピーを消し得るため、登録の排他も取る（H1）。
      return {
        ids: [workspaceId, request.sourceWorkspaceId],
        registration: workspaceId === "direct",
      };
    case "fetch":
      return { ids: [workspaceId], registration: false };
    case "remove_submodule":
      // Directの子を外すときはDirectの手元のコピーを消すため、Isolationの作成と排他する（H1）。
      // Isolationだけを対象にする場合は自分の実行枠だけを取る（他の作業領域のコピーは消さない）。
      return {
        ids: [workspaceId],
        registration: workspaceId === "direct",
      };
    case "pull":
    case "add_submodule":
    case "update_submodule":
    case "fetch_submodule":
      // 子の手元のコピーはDirectにあるため、Directと対象の両方を取る（Q7・Q10）。
      return { ids: ["direct", workspaceId], registration: true };
  }
}

/** ローカルのGit設定から名義を読む。使えなければnull。 */
function readLocalCommitIdentity(
  directory: string,
): WorkspaceCommitIdentity | null {
  const repository = getRepository(directory);
  if (repository.status !== "completed") return null;
  const user = readGitUser(repository.capability);
  if (user.status !== "completed") return null;
  const identity = { name: user.name, email: user.email };
  return isCommitIdentity(identity) ? identity : null;
}

/** VCの結果を、公開する形と固定理由へ写す。 */
function project(
  workspaceId: string,
  request: WorkspaceGitRequest,
  result: Readonly<Record<string, unknown> & { status: string }>,
): WorkspaceGitOutcome {
  const reason = typeof result.reason === "string" ? result.reason : "";
  switch (result.status) {
    case "merged":
    case "already_integrated": {
      const head = result.head;
      if (!isGitObjectId(head))
        return unconfirmed("commit_merge_outcome_unknown");
      const stale = Array.isArray(result.staleSubmodules)
        ? (result.staleSubmodules as unknown[]).filter(
            (entry): entry is string => typeof entry === "string",
          )
        : [];
      const retired = readRetiredSubmodules(result.retiredSubmodules);
      if (retired === null) return unconfirmed("commit_merge_outcome_unknown");
      return {
        status: result.status,
        workspaceId,
        head,
        ...(result.status === "merged" &&
          stale.length > 0 && { staleSubmodules: stale }),
        ...(result.status === "merged" &&
          retired.length > 0 && { retiredSubmodules: retired }),
        ...(request.kind === "merge" && {
          sourceWorkspaceId: request.sourceWorkspaceId,
          sourceCommit: request.sourceCommit,
        }),
      } as WorkspaceGitOutcome;
    }
    case "fetched":
      if (request.kind === "fetch") {
        const { branch, revision } = result;
        return typeof branch === "string" && isGitObjectId(revision)
          ? { status: "fetched", workspaceId, branch, revision }
          : unconfirmed("retrieval_outcome_unknown");
      }
      break;
    case "completed":
      if (
        request.kind === "add_submodule" ||
        request.kind === "update_submodule" ||
        request.kind === "remove_submodule" ||
        request.kind === "fetch_submodule"
      ) {
        const head = result.head;
        if (result.path !== request.path)
          return unconfirmed("workspace_submodule_outcome_unknown");
        if (request.kind === "remove_submodule" && head === "")
          return {
            status: "completed",
            workspaceId,
            path: request.path,
            head: null,
          };
        return isGitObjectId(head)
          ? { status: "completed", workspaceId, path: request.path, head }
          : unconfirmed("workspace_submodule_outcome_unknown");
      }
      break;
    case "blocked": {
      // 衝突した既存の子（残骸を含む）だけを、名前とパスに絞って返す（M2）。
      const details = readConflictDetails(result.details);
      return reason === "workspace_submodule_conflict" && details
        ? Object.freeze({ status: "blocked", reason, details })
        : blocked(reason || "workspace_unavailable");
    }
    case "unconfirmed":
      return unconfirmed(reason || "workspace_unavailable");
  }
  return unconfirmed("workspace_unavailable");
}

const retiredResults = new Set<string>([
  "removed",
  "kept_uncommitted",
  "kept_in_use",
  "kept_unobservable",
  "kept_unauthorized",
  "removal_unconfirmed",
]);

/**
 * VCの宣言から外れた子の処置を、閉じた形（name・path・result）だけで読む。
 * 欄がなければ空、形が合わなければnull（結果を確かめられない）。
 */
function readRetiredSubmodules(
  value: unknown,
): readonly RetiredSubmodule[] | null {
  if (value === undefined) return [];
  if (!Array.isArray(value)) return null;
  const entries: RetiredSubmodule[] = [];
  for (const entry of value as unknown[]) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry))
      return null;
    const { name, path, result } = entry as Record<string, unknown>;
    if (
      Object.keys(entry).length !== 3 ||
      !isSubmoduleName(name) ||
      !isSubmodulePath(path) ||
      typeof result !== "string" ||
      !retiredResults.has(result)
    )
      return null;
    entries.push(
      Object.freeze({
        name,
        path,
        result: result as RetiredSubmodule["result"],
      }),
    );
  }
  return Object.freeze(entries);
}

/** 衝突した既存の子を閉じた形で読む。形が合わなければnull（detailsを返さない）。 */
function readConflictDetails(value: unknown): SubmoduleConflictDetails | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const { name, path } = value as Record<string, unknown>;
  return Object.keys(value).length === 2 &&
    isSubmoduleName(name) &&
    (path === null || isSubmodulePath(path))
    ? Object.freeze({ name, path })
    : null;
}

/**
 * 作業領域のGit操作を実行する。DirectとIsolationを区別しない。
 * @responsibility 本人と登録済みの作業領域を確かめ、必要な実行枠を固定順（direct→UUID昇順）で待たずに取り、Version Controlの完成操作を一回呼ぶ。
 * @trace ARCH-000009, ARCH-000012
 * @input access: 書込み認可を確認済みの保存先と本人。workspaceId: パスの作業領域。request: 閉じた形の要求。credentials: 要求ごとの資格・名義。
 * @returns 公開する結果。拒否・結果不明の理由は transport が明示表で分類する。
 * @precondition 呼出し側が通信方式ごとの受付（共有のaction token・Origin・本人の資格の受入れ、単体のManifest・Gitメール）を済ませている。
 * @postcondition 実行枠を取って処置した場合は、関係する作業領域をonSettledで知らせる（取り出し役のきっかけ）。
 * @effect 操作に応じて作業領域のGit状態・子の作業ツリーと管理領域・Directの手元のコピー・上流の追跡参照へ書き込む。取得・プル・子の追加・切替え・取得は外部と通信し得る。
 * @failure 実行枠の使用中はworkspace_busy、認可の喪失はnot_authorized、処置後に確かめられない場合はunconfirmed。
 * @invariant 新しいロック・回復記録・管理台帳を作らない。自動再送しない。ステージしない。
 * @security URL・Gitの出力・絶対パス・トークンを返さない。
 * @concurrency 同期実行。実行枠は待たずに取る。
 */
export function executeWorkspaceGitOperation(
  secrets: WorkspaceSecretInspection,
  access: WorkspaceGitAccess,
  workspaceId: string,
  request: WorkspaceGitRequest,
  credentials: WorkspaceGitCredentials,
  onSettled?: (workspaceIds: readonly string[]) => void,
  repositoryId?: string,
): WorkspaceGitOutcome {
  const result = runWorkspaceGitOperation(
    secrets,
    access,
    workspaceId,
    request,
    credentials,
    onSettled,
  );
  // 処置の確定後に、操作の履歴へ分類値とIDだけを記録する。パス・URL・版は残さない。
  if (repositoryId !== undefined && isWorkspaceId(workspaceId))
    recordWorkHistory(
      access,
      repositoryId,
      gitHistoryOperation[request.kind],
      classifyWorkHistoryOutcome(result, [
        "merged",
        "already_integrated",
        "fetched",
        "completed",
      ]),
      {
        workspaceId,
        ...(request.kind === "merge" &&
          isWorkspaceId(request.sourceWorkspaceId) && {
            sourceWorkspaceId: request.sourceWorkspaceId,
          }),
      },
    );
  return result;
}

const gitHistoryOperation = {
  merge: "workspace.merge",
  fetch: "git.fetch",
  pull: "git.pull",
  add_submodule: "submodule.add",
  update_submodule: "submodule.update",
  remove_submodule: "submodule.remove",
  fetch_submodule: "submodule.fetch",
} as const satisfies Record<WorkspaceGitRequest["kind"], WorkHistoryOperation>;

function runWorkspaceGitOperation(
  secrets: WorkspaceSecretInspection,
  access: WorkspaceGitAccess,
  workspaceId: string,
  request: WorkspaceGitRequest,
  credentials: WorkspaceGitCredentials,
  onSettled?: (workspaceIds: readonly string[]) => void,
): WorkspaceGitOutcome {
  if (!isWorkspaceId(workspaceId)) return invalid;
  if (request.kind === "merge" && request.sourceWorkspaceId === workspaceId)
    return invalid;
  if (!access.authorizeWorkWrite()) return denied;
  let valid = true;
  const authorize = () => (valid = valid && access.authorizeWorkWrite());
  const directory = access.root.directory;
  // VCの完成操作を呼んだか。呼ぶ前の失敗は結果不明にしない（F3）。
  let issued = false;
  try {
    const retrieves =
      request.kind === "fetch" ||
      request.kind === "pull" ||
      request.kind === "add_submodule" ||
      request.kind === "update_submodule" ||
      request.kind === "fetch_submodule";
    const credential: GitRetrievalCredential | null =
      credentials.kind === "local" ? { kind: "local" } : credentials.retrieval;
    if (retrieves && !credential) return blocked("retrieval_not_authorized");
    const named = request.kind === "merge" || request.kind === "pull";
    const identity = !named
      ? null
      : credentials.kind === "local"
        ? readLocalCommitIdentity(directory)
        : credentials.identity;
    if (named && !identity) return blocked("git_commit_identity_unavailable");
    const { ids, registration } = workspacesFor(workspaceId, request);
    const authority = {
      root: access.root,
      principalId: access.principalId,
      revalidate: authorize,
    };
    const registrations: (() => boolean)[] = [];
    for (const id of lockOrder(ids)) {
      const observed = observeAuthorizedWorkspaceRegistration(authority, id);
      if (observed.status === "missing") {
        if (!authorize()) return denied;
        return blocked("workspace_missing");
      }
      // VCを呼ぶ前の観測不能は、何も書いていないため拒否として返す（F3）。
      if (observed.status !== "available")
        return observed.reason === "not_authorized" && !authorize()
          ? denied
          : unavailable;
      registrations.push(observed.current);
    }
    const settled = runInWorkspaces(
      directory,
      ids,
      authorize,
      registration,
      (slots) => {
        const current = () =>
          authorize() && slots() && registrations.every((same) => same());
        if (!current()) return unavailable;
        issued = true;
        const run = (): Readonly<
          Record<string, unknown> & { status: string }
        > => {
          const repository = getRepository(directory, "placement");
          if (
            repository.status !== "completed" ||
            repository.placement.directory !== directory ||
            repository.placement.linked
          )
            return unconfirmed("workspace_unavailable");
          switch (request.kind) {
            case "merge":
            case "fetch":
            case "pull": {
              if (request.kind === "merge")
                return mergeWorkspaceCommit(
                  repository.capability,
                  {
                    workspaceId,
                    sourceWorkspaceId: request.sourceWorkspaceId,
                    sourceCommit: request.sourceCommit,
                    identity: identity as WorkspaceCommitIdentity,
                  },
                  current,
                );
              if (request.kind === "fetch")
                return fetchWorkspaceUpstream(
                  repository.capability,
                  { workspaceId },
                  credential as GitRetrievalCredential,
                  current,
                );
              return pullWorkspaceUpstream(
                repository.capability,
                {
                  workspaceId,
                  revisionIdentity: request.revisionIdentity,
                  identity: identity as WorkspaceCommitIdentity,
                },
                credential as GitRetrievalCredential,
                current,
              );
            }
            case "add_submodule":
            case "update_submodule":
            case "remove_submodule":
            case "fetch_submodule":
              return executeWorkspaceSubmoduleChange(
                repository.capability,
                workspaceId,
                request,
                credential,
                current,
              );
          }
        };
        const outcome = project(workspaceId, request, run());
        // VCの認可拒否（発行前）は、本人の権限が続いているなら対象の変化として扱う。
        if (
          outcome.status === "blocked" &&
          (outcome.reason === "not_authorized" ||
            outcome.reason === "workspace_submodule_not_authorized")
        )
          return valid ? unconfirmed("workspace_unavailable") : denied;
        return outcome;
      },
    );
    if (settled.status === "blocked")
      return settled.reason === "workspace_busy"
        ? blocked("workspace_busy")
        : denied;
    if (settled.status === "unconfirmed")
      return issued ? unconfirmed(unknownReason(request)) : unavailable;
    onSettled?.(lockOrder(ids));
    const outcome = settled.value;
    if (
      outcome.status === "unconfirmed" &&
      outcome.reason === "workspace_unavailable"
    )
      return unconfirmed(unknownReason(request));
    // 処置の後に認可を確かめられなければ、結果を公開しない。
    if (!access.authorizeWorkWrite())
      return issued ? unconfirmed(unknownReason(request)) : denied;
    return containsWorkspaceOutputSecret(secrets, outcome)
      ? unconfirmed("workspace_result_withheld")
      : outcome;
  } catch {
    return issued ? unconfirmed(unknownReason(request)) : unavailable;
  }
}

/** 実行枠の外で確かめられなかった場合の、操作ごとの結果不明の理由。 */
function unknownReason(request: WorkspaceGitRequest) {
  switch (request.kind) {
    case "merge":
    case "pull":
      return "commit_merge_outcome_unknown";
    case "fetch":
      return "retrieval_outcome_unknown";
    default:
      return "workspace_submodule_outcome_unknown";
  }
}
