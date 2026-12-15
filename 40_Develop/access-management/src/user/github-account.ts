/**
 * 実行監視に使う本人のGitHub連携を管理する。
 * @responsibility OAuthで確認済みの安定アカウントIDと連携IDだけを、現在の本人紐付けに保存する。
 * @trace ARCH-000013
 * @boundary OAuth応答と受付セッションの確認はServerに任せる。トークンを受け取らない。
 */
import { randomUUID } from "node:crypto";
import { isUnexpiredAccountPrincipal } from "../authorization/principal.ts";
import type { AccountAccessPrincipal } from "../authorization/types.ts";
import type { FilesystemStoreRoot } from "../initialization/root.ts";
import { locked } from "../storage/lock.ts";
import {
  isGitHubAccountId,
  parseAccessManagementState,
  UUID_V4,
} from "../storage/parse.ts";
import {
  publishState,
  readCurrent,
  serialize,
  settlePending,
} from "../storage/store.ts";
import { findAccountLink, resolveAccountBinding } from "./account-link.ts";

/**
 * 同じ本人の連携IDを更新・解除し、現在の保存への出版と読戻しを確かめる。
 * @precondition `reserve` は対話資格の参照を同期で確保し、保存ロック内でI/Oを行わない。
 */
export function updateGitHubAccountLink(
  root: FilesystemStoreRoot,
  principal: AccountAccessPrincipal,
  operation: Readonly<
    | {
        kind: "link";
        accountId: string;
        reserve: (gitHubBindingId: string) => boolean;
      }
    | { kind: "unlink"; gitHubBindingId: string }
  >,
  isCurrent: () => boolean,
) {
  const rejected = { status: "rejected" } as const;
  if (
    !isUnexpiredAccountPrincipal(principal) ||
    (operation.kind === "link"
      ? !isGitHubAccountId(operation.accountId) ||
        typeof operation.reserve !== "function"
      : !UUID_V4.test(operation.gitHubBindingId))
  )
    return rejected;
  const result = locked(root, () => {
    const current = readCurrent(root);
    const principalIsCurrent = () =>
      isCurrent() && isUnexpiredAccountPrincipal(principal);
    const unchanged = (gitHubBindingId: string | null) => ({
      status: "completed" as const,
      value: gitHubBindingId,
      publication: "not_attempted" as const,
      revision: current.state.revision,
      cleanupConfirmed: true as const,
    });
    if (
      !principalIsCurrent() ||
      !resolveAccountBinding(current.state, principal)
    )
      return unchanged(null);
    settlePending(root, current, () => {});
    const next = structuredClone(current.state);
    const link = findAccountLink(next, principal);
    if (!link) return unchanged(null);
    const accounts = link.gitHubAccounts ?? [];
    const existing = accounts.find((entry) =>
      operation.kind === "link"
        ? entry.accountId === operation.accountId
        : entry.gitHubBindingId === operation.gitHubBindingId,
    );
    if (operation.kind === "link" && existing) {
      return unchanged(
        !principalIsCurrent() || !operation.reserve(existing.gitHubBindingId)
          ? null
          : existing.gitHubBindingId,
      );
    }
    if (operation.kind === "unlink" && !existing)
      return unchanged(operation.gitHubBindingId);
    const gitHubBindingId =
      operation.kind === "link" ? randomUUID() : operation.gitHubBindingId;
    if (operation.kind === "link")
      link.gitHubAccounts = [
        ...accounts,
        { accountId: operation.accountId, gitHubBindingId },
      ];
    else if (accounts.length === 1) delete link.gitHubAccounts;
    else
      link.gitHubAccounts = accounts.filter(
        (entry) => entry.gitHubBindingId !== gitHubBindingId,
      );
    next.operationId = randomUUID();
    next.revision += 1;
    if (
      parseAccessManagementState(serialize(next)).status !== "parsed" ||
      next.operationId === current.state.operationId
    )
      throw new Error("github_account_link_unavailable");
    if (!principalIsCurrent()) return unchanged(null);
    // 対話資格の参照が確保できないときは、候補のIDを保存しない。
    if (operation.kind === "link" && !operation.reserve(gitHubBindingId))
      return unchanged(null);
    const published = publishState(
      root,
      current,
      next,
      "github-account",
      principal.accountBindingId,
    );
    return published.status === "completed"
      ? { ...published, value: gitHubBindingId }
      : published;
  });
  if (result.status !== "completed") return { status: "unavailable" } as const;
  return result.value
    ? { status: "completed" as const, gitHubBindingId: result.value }
    : rejected;
}
