/**
 * 作業領域の子（サブモジュール）の操作を所有する。一覧・手動の展開と、追加・版の切替え・外す・取得。
 * @responsibility 子の要求の形式を検査し、一覧・展開は本人と登録済み作業領域を確かめてVersion Controlへ渡す。追加・切替え・外す・取得は、作業領域のGit操作が取った実行枠の中でVersion Controlの完成操作を一回呼ぶ。
 * @trace ARCH-000009, ARCH-000012
 * @boundary RESTとMCPが共用する子の操作とVersion Control。追加・切替え・外す・取得の受付・実行枠・結果の写しは service/git.ts、通信方式の分類は transport が所有する。
 * @security 応答と例外へURL・Gitの出力・絶対パス・トークンを含めない。一覧は既存の機密検査を通ったものだけを返す。
 */

import {
  observeAuthorizedWorkspaceRegistration,
  runAuthorizedWorkWorkspaceMutation,
} from "@qual-lab/crdd-execution-model";
import {
  addWorkspaceSubmodule,
  expandWorkspaceSubmoduleAt,
  fetchWorkspaceSubmodule,
  getRepository,
  type GitRetrievalCredential,
  listWorkspaceSubmodules,
  removeWorkspaceSubmodule,
  type Repository,
  updateWorkspaceSubmodule,
} from "@qual-lab/crdd-version-control";
import type { ResolvedWorkAccess } from "../session/access.ts";
import { isWorkspaceDiffPath, UUID } from "../transport/parse-json.ts";
import {
  containsWorkspaceOutputSecret,
  type WorkspaceSecretInspection,
} from "./workspace.ts";

/** 子（サブモジュール）の一覧と手動の展開の要求。 */
export type WorkspaceSubmoduleRequest =
  | Readonly<{ kind: "list" }>
  | Readonly<{ kind: "expand"; path: string }>;

/** 子の追加・版の切替え・外す・取得の要求。作業領域のGit操作の要求の一部として読む。 @trace ARCH-000012 */
export type WorkspaceSubmoduleChangeRequest =
  | Readonly<{
      kind: "add_submodule";
      path: string;
      url: string;
      revision: string;
      name?: string;
    }>
  | Readonly<{ kind: "update_submodule"; path: string; revision: string }>
  | Readonly<{ kind: "remove_submodule"; path: string }>
  | Readonly<{ kind: "fetch_submodule"; path: string }>;

/** 子の版の指定（完全なコミットIDかリモートのブランチ名、Q17）。形式だけを見て、解決はVCが行う。 */
export const isRevisionName = (value: unknown): value is string =>
  typeof value === "string" &&
  value.length > 0 &&
  value.length <= 256 &&
  !value.startsWith("-") &&
  !/[\u0000- \u007f\\]/u.test(value);
/** 子のURL。形式・方式・ホストの検査はVCが取得のたびに行う。 */
export const isSubmoduleUrl = (value: unknown): value is string =>
  typeof value === "string" &&
  value.length > 0 &&
  value.length <= 4096 &&
  !/[\u0000- \u007f]/u.test(value);
/** 子の名前。作業ツリーのパスと同じ形式に限る。 */
export const isSubmoduleName = (value: unknown): value is string =>
  typeof value === "string" &&
  value.length <= 4096 &&
  isWorkspaceDiffPath(value, "working");
/** 子のパス。作業ツリーのパスの形式に限る。 */
export const isSubmodulePath = (value: unknown): value is string =>
  typeof value === "string" &&
  value.length <= 4096 &&
  isWorkspaceDiffPath(value, "working");

/**
 * 子の追加・版の切替え・外す・取得をVersion Controlの完成操作へ一回渡す。
 * @trace ARCH-000009, ARCH-000012
 * @input repository: 確認済みのリポジトリ。credential: 取得に使う資格（外す操作では使わない）。current: 実行枠・認可・登録の現在性。
 * @returns Version Controlの結果。公開する形への写しは呼出し側が行う。
 * @precondition 呼出し側が本人・登録済み作業領域を確かめ、必要な実行枠を取っている。取得を伴う操作では資格を確認済み。
 * @effect 子の作業ツリーと管理領域・Directの手元のコピーへ書き込む。外す操作以外は外部と通信し得る。
 * @concurrency 同期実行。実行枠の中でだけ呼ぶ。
 */
export function executeWorkspaceSubmoduleChange(
  repository: Repository,
  workspaceId: string,
  request: WorkspaceSubmoduleChangeRequest,
  credential: GitRetrievalCredential | null,
  current: () => boolean,
): Readonly<Record<string, unknown> & { status: string }> {
  switch (request.kind) {
    case "add_submodule":
      return addWorkspaceSubmodule(
        repository,
        {
          workspaceId,
          path: request.path,
          url: request.url,
          revision: request.revision,
          ...(request.name !== undefined && { name: request.name }),
        },
        credential as GitRetrievalCredential,
        current,
      );
    case "update_submodule":
      return updateWorkspaceSubmodule(
        repository,
        { workspaceId, path: request.path, revision: request.revision },
        credential as GitRetrievalCredential,
        current,
      );
    case "remove_submodule":
      return removeWorkspaceSubmodule(
        repository,
        { workspaceId, path: request.path },
        current,
      );
    case "fetch_submodule":
      return fetchWorkspaceSubmodule(
        repository,
        { workspaceId, path: request.path },
        credential as GitRetrievalCredential,
        current,
      );
  }
}

/**
 * 作業領域の子を一覧し、指定した子を手元のコピーから展開する。DirectとIsolationで同じ規則を使う。
 * @trace ARCH-000009, ARCH-000012
 * @effect 一覧は読取りだけ。展開は同じ作業領域のGit書込みと排他して、子の作業ツリーだけへ書く。ステージ・コミット・通信はしない。
 */
export function executeWorkspaceSubmodules(
  secrets: WorkspaceSecretInspection,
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
      return containsWorkspaceOutputSecret(secrets, value)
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
      (lease) => {
        const repository = getRepository(root, "placement");
        if (
          repository.status !== "completed" ||
          repository.placement.directory !== root ||
          repository.placement.linked
        )
          return "unavailable" as const;
        return expandWorkspaceSubmoduleAt(
          repository.capability,
          workspaceId,
          request.path,
          () => lease() && registration.current(),
        );
      },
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
