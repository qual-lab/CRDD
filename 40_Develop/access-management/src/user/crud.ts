/**
 * ユーザー管理と現在管理情報の取得を既存の認可・保存へ接続する。
 * @packageDocumentation
 * @responsibility 既存の操作・認可・保存境界を維持し、この責務の実装を集約する。
 * @trace ARCH-000013
 */

import crypto from "node:crypto";
import type { FilesystemStoreRoot } from "../initialization/root.ts";
import { projectManagementOperationResult } from "../authorization/management.ts";
import {
  canRenewUserInvitation,
  evaluateManagementPermission,
} from "../permission/validation.ts";
import {
  isUnexpiredAccountPrincipal,
  resolveAccessPrincipal,
} from "../authorization/principal.ts";
import type { AccountAccessPrincipal } from "../authorization/types.ts";
import type { ManagementOperationOutcome } from "../permission/types.ts";
import { isAccessRole } from "../permission/validation.ts";
import { locked } from "../storage/lock.ts";
import {
  isInvitationDigest,
  isInvitationEmail,
  parseAccessManagementState,
  UUID_V4,
} from "../storage/parse.ts";
import {
  invitationChange,
  ordinaryChange,
  publishState,
  readCurrent,
  serialize,
  settlePending,
} from "../storage/store.ts";
import type { AccessManagementState } from "../storage/types.ts";
import type {
  PreparedUserRoleChange,
  UserRoleChange,
  UserRoleManagementResult,
} from "./types.ts";

/**
 * 表示名を既存状態Schemaと同じ条件で検査する。
 * @responsibility 空・暗黙正規化・制御文字を受理しない。
 * @trace ARCH-000013
 * @input 信頼しない表示名。
 * @returns 正規化不要な1〜128文字の場合だけtrue。
 * @precondition N/A: 任意値を受ける。
 * @postcondition 値を変更せず、objectを文字列化しない。
 * @effect N/A: primitiveの同期検査だけ。
 * @failure 不正値はfalse。
 * @invariant 同名ユーザーを禁止する新条件を追加しない。
 * @boundary 通常ユーザー管理の入力検査。
 * @security getter・toStringを実行しない。
 * @concurrency N/A: 局所値だけ。
 */
function isUserName(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length <= 256 &&
    value === value.trim() &&
    [...value].length >= 1 &&
    [...value].length <= 128 &&
    !/[\p{Cc}\p{Cs}]/u.test(value)
  );
}

/**
 * 同じ現在状態で管理認可と対象を確認し変更候補を作る。
 * @responsibility 変更前認可を使い、利用者登録・表示名変更・招待更新の候補を作る。
 * @trace ARCH-000013
 * @input 確認済みアカウント主体、完全検査済み現在状態、利用者操作入力、期待改訂、受付UUID。
 * @returns 所有済み候補または非開示拒否のnull。
 * @precondition 保存Ownerが同じLock内で読み取ったSnapshotだけを渡す。
 * @postcondition 入力状態は変更せず、候補は対象の利用者操作・改訂・操作IDだけを反映する。
 * @effect N/A: 認証計算とメモリ候補だけ。乱数・保存なし。
 * @failure 未認証・固定分担拒否・途中初回・対象差・不正入力はnull。
 * @invariant administratorの表示名変更はadministratorだけに許可する。
 * @boundary 操作固有判断と物理保存の境界。
 * @security 返却Snapshotは保存Owner限定。古い認証DTOをAuthorityにしない。
 * @concurrency 同期Lock区間内で現在認可を再評価する。
 */
function prepareUserChange(
  principal: AccountAccessPrincipal,
  current: AccessManagementState,
  change: Extract<
    UserRoleChange,
    { operation: "registerUser" | "updateUserName" | "renewInvitation" }
  >,
  expectedRevision: number,
  operationId: string,
): PreparedUserRoleChange | null {
  const actor = resolveAccessPrincipal(principal, current);
  if (!actor || current.initialization.stage !== "completed") return null;
  if (
    current.revision !== expectedRevision ||
    current.operationId === operationId
  )
    return null;
  const next = structuredClone(current);
  next.revision++;
  next.operationId = operationId;
  let userId: string | null = null;
  const invitation = "invitation" in change ? change.invitation : undefined;
  if (
    invitation &&
    (!isInvitationEmail(invitation.email) ||
      !isInvitationDigest(invitation.digest) ||
      !Number.isSafeInteger(invitation.expiresAt) ||
      invitation.expiresAt <= Date.now())
  )
    return null;
  if (change.operation === "registerUser") {
    if (!isUserName(change.username) || !isAccessRole(change.plannedRole))
      return null;
    if (
      evaluateManagementPermission(actor.role, {
        operation: "registerUser",
        plannedRole: change.plannedRole,
      }) !== "allowed"
    )
      return null;
    next.users.push({
      userId: "00000000-0000-4000-8000-000000000000",
      username: change.username,
      role: change.plannedRole,
      ...(invitation ? { invitation: { ...invitation } } : {}),
    });
  } else {
    if (typeof change.userId !== "string") return null;
    const target = next.users.find((item) => item.userId === change.userId);
    if (!target) return null;
    userId = target.userId;

    if (change.operation === "renewInvitation") {
      if (
        !canRenewUserInvitation(actor.role, target.accountLinks !== undefined)
      )
        return null;
      target.invitation = { ...change.invitation };
      return { next, registersUser: false, userId };
    }

    if (
      !isUserName(change.username) ||
      evaluateManagementPermission(actor.role, {
        operation: change.operation,
        targetRole: target.role,
      }) !== "allowed"
    )
      return null;
    target.username = change.username;
  }
  return { next, registersUser: change.operation === "registerUser", userId };
}

/**
 * 利用者操作の現在認可・変更・保存を直列化する。
 * @responsibility 非開示拒否と今回出版事実を既存保存部品へ接続する。
 * @trace ARCH-000013
 * @input 検証済みRoot、確認済みアカウント主体、期待改訂、受付UUID、利用者操作入力。
 * @returns 非秘密の管理結果。
 * @precondition 用途限定Rootを使う内部Consumerだけが呼ぶ。入力は本関数も検査する。
 * @postcondition 今回の出版・読戻し・材料とLock清掃確認時だけcompleted。
 * @effect 既存Lock、登録時だけUUID一回、既存pending／replace／current出版。
 * @failure 認可前は固定拒否。認可後は最初の失敗と今回出版事実を保持する。
 * @invariant 先行pendingの出版を今回操作へ帰属せず、今回の利用者操作で既存のアカウント紐付け・初期設定・リポジトリ登録を変更しない。
 * @boundary 通常User／Role管理と私有Filesystem保存。
 * @security 未認証・未許可に状態情報を返さず、資格材料と回復参照は常に非公開。
 * @concurrency 同じ既存Lock内で現在認証・期待改訂・容量・保存を評価する。
 */
function executeUserRoleManagementMutation(
  root: FilesystemStoreRoot,
  principal: AccountAccessPrincipal,
  expectedRevision: number | undefined,
  operationId: string,
  change: Extract<
    UserRoleChange,
    { operation: "registerUser" | "updateUserName" | "renewInvitation" }
  >,
): UserRoleManagementResult {
  if (
    !isUnexpiredAccountPrincipal(principal) ||
    (change.operation === "registerUser" && !change.invitation) ||
    (expectedRevision !== undefined &&
      (!Number.isSafeInteger(expectedRevision) || expectedRevision < 1)) ||
    typeof operationId !== "string" ||
    !UUID_V4.test(operationId)
  )
    return { status: "unavailable", reason: "management_operation_rejected" };
  let admitted = false;
  let baseline = expectedRevision;
  let targetUserId: string | null = null;
  let currentPublication: "not_attempted" | "unconfirmed" | "confirmed" =
    "not_attempted";
  const result = locked(root, () => {
    let revision: number | null = null;
    let stage = "read";
    let materialsConfirmed = false;
    try {
      const current = readCurrent(root);
      revision = current.state.revision;
      baseline ??= revision;
      stage = "authorization";
      if (revision < baseline || current.state.operationId === operationId)
        return {
          status: "unavailable" as const,
          reason: "management_operation_rejected",
          publication: "not_attempted" as const,
          revision,
          cleanupConfirmed: true,
        };
      const prepared = prepareUserChange(
        principal,
        current.state,
        change,
        current.state.revision,
        operationId,
      );
      if (!prepared)
        return {
          status: "unavailable" as const,
          reason: "management_operation_rejected",
          publication: "not_attempted" as const,
          revision,
          cleanupConfirmed: true,
        };
      admitted = true;
      if (revision !== baseline)
        return {
          status: "unavailable" as const,
          reason: "state_store_revision_conflict",
          publication: "not_attempted" as const,
          revision,
          cleanupConfirmed: true,
        };
      targetUserId = prepared.userId;
      stage = "pending";
      const settled = settlePending(root, current, () => {});
      materialsConfirmed = true;
      if (settled !== "none")
        return {
          status: "unavailable" as const,
          reason: "state_store_previous_pending_settled",
          publication: "not_attempted" as const,
          revision,
          cleanupConfirmed: true,
        };
      if (prepared.registersUser) {
        stage = "identity";
        const userId = crypto.randomUUID();
        if (
          !UUID_V4.test(userId) ||
          userId === operationId ||
          current.state.users.some((user) => user.userId === userId)
        )
          throw new Error("user_identity_invalid");
        const user = prepared.next.users.at(-1);
        if (!user) throw new Error("user_candidate_invalid");
        user.userId = userId;
        targetUserId = userId;
      }
      stage = "candidate";
      const parsed = parseAccessManagementState(serialize(prepared.next));
      const inviteTarget =
        "invitation" in change && change.invitation
          ? (targetUserId ?? undefined)
          : undefined;
      if (
        parsed.status !== "parsed" ||
        !(inviteTarget
          ? invitationChange(current.state, parsed.state, inviteTarget)
          : ordinaryChange(current.state, parsed.state))
      )
        throw new Error("user_role_candidate_invalid");
      const published = publishState(
        root,
        current,
        parsed.state,
        inviteTarget ? "account-invitation" : "management",
        inviteTarget,
      );
      currentPublication = published.publication;
      return published;
    } catch {
      return {
        status: "unavailable" as const,
        reason: `state_store_${stage}_failed`,
        publication: currentPublication,
        revision,
        cleanupConfirmed: materialsConfirmed,
      };
    }
  });
  if (!admitted || baseline === undefined)
    return { status: "unavailable", reason: "management_operation_rejected" };
  if (result.status === "completed")
    return {
      status: "completed",
      operationId,
      expectedRevision: baseline,
      revision: result.value.revision,
      userId: targetUserId,
      publication: "confirmed",
      cleanupConfirmed: true,
    };
  return {
    status: "unavailable",
    reason: "management_operation_unavailable",
    primaryFailure: result.reason,
    operationId,
    expectedRevision: baseline,
    observedRevision: result.revision,
    publication: currentPublication,
    cleanupConfirmed: result.cleanupConfirmed,
  };
}

/** 現在のadministratorが、未紐付けの既存利用者の招待を再発行する。 */
export function renewInvitation(
  root: FilesystemStoreRoot,
  principal: AccountAccessPrincipal,
  expectedRevision: number | undefined,
  operationId: string,
  userId: string,
  invitation: Extract<
    UserRoleChange,
    { operation: "renewInvitation" }
  >["invitation"],
): ManagementOperationOutcome {
  return projectManagementOperationResult(
    executeUserRoleManagementMutation(
      root,
      principal,
      expectedRevision,
      operationId,
      { operation: "renewInvitation", userId, invitation },
    ),
  );
}

/**
 * 現在管理者が新しい最小ユーザーを登録する。
 * @responsibility 予定Roleの固定管理許可からUser一件だけを保存する。
 * @trace ARCH-000013
 * @input Root、確認済みアカウント主体、期待改訂、受付UUID、表示名、予定Role。
 * @returns 新User IDと保存観測、または非秘密拒否。
 * @precondition 初回設定が完了した用途限定Storeを使用する。
 * @postcondition 資格を発行せずUser一件だけ追加する。
 * @effect 認可・容量確認後のUUID一回と既存保存。
 * @failure 非認可・不正入力・競合・容量・生成・保存・清掃不明で未完了。
 * @invariant managerはadministratorを登録できない。
 * @boundary 通常ユーザー管理と同じLock内の保存。
 * @security 鍵・全内部状態を結果へ返さない。
 * @concurrency 現在資格と予定Roleの許可を保存直前に再評価する。
 */
export function saveUserRegistration(
  root: FilesystemStoreRoot,
  principal: AccountAccessPrincipal,
  expectedRevision: number | undefined,
  operationId: string,
  username: string,
  plannedRole: unknown,
  invitation?: Extract<
    UserRoleChange,
    { operation: "registerUser" }
  >["invitation"],
): UserRoleManagementResult {
  return executeUserRoleManagementMutation(
    root,
    principal,
    expectedRevision,
    operationId,
    {
      operation: "registerUser",
      username,
      plannedRole,
      ...(invitation ? { invitation } : {}),
    },
  );
}

/**
 * 既存ユーザーの管理用表示名だけを変更する。
 * @responsibility exact Userと現在Roleを確認し名前だけを保存する。
 * @trace ARCH-000013
 * @input Root、確認済みアカウント主体、期待改訂、受付UUID、既存User ID、新表示名。
 * @returns 対象User IDと保存観測、または非秘密拒否。
 * @precondition 完了初期化のStoreを使用する。
 * @postcondition User ID・Role・資格を保持する。
 * @effect 既存状態保存。UUID生成なし。
 * @failure 不正名・対象差・非認可・競合・保存／清掃不明で未完了。
 * @invariant managerはadministratorの表示名を変更できない。
 * @boundary 通常名前管理と保存Owner。
 * @security 他User一覧・資格材料を返さない。
 * @concurrency 同じ現在状態から対象と許可を再評価する。
 */
export function saveUserName(
  root: FilesystemStoreRoot,
  principal: AccountAccessPrincipal,
  expectedRevision: number | undefined,
  operationId: string,
  userId: string,
  username: string,
): UserRoleManagementResult {
  return executeUserRoleManagementMutation(
    root,
    principal,
    expectedRevision,
    operationId,
    { operation: "updateUserName", userId, username },
  );
}

/**
 * 現在管理者が新しい最小ユーザーを登録する。
 * @responsibility 予定Roleの固定管理許可からUser一件だけを保存する。
 * @trace ARCH-000013
 * @input Root、確認済みアカウント主体、期待改訂、受付UUID、表示名、予定Role。
 * @returns 新User IDと保存観測、または非秘密拒否。
 * @precondition 初回設定が完了した用途限定Storeを使用する。
 * @postcondition 資格を発行せずUser一件だけ追加する。
 * @effect 認可・容量確認後のUUID一回と既存保存。
 * @failure 非認可・不正入力・競合・容量・生成・保存・清掃不明で未完了。
 * @invariant managerはadministratorを登録できない。
 * @boundary 通常ユーザー管理と同じLock内の保存。
 * @security 鍵・全内部状態を結果へ返さない。
 * @concurrency 現在資格と予定Roleの許可を保存直前に再評価する。
 */
export function registerUser(
  root: FilesystemStoreRoot,
  principal: AccountAccessPrincipal,
  expectedRevision: number | undefined,
  operationId: string,
  username: string,
  plannedRole: unknown,
  invitation?: Extract<
    UserRoleChange,
    { operation: "registerUser" }
  >["invitation"],
): ManagementOperationOutcome {
  return projectManagementOperationResult(
    saveUserRegistration(
      root,
      principal,
      expectedRevision,
      operationId,
      username,
      plannedRole,
      invitation,
    ),
  );
}

/**
 * 既存ユーザーの管理用表示名だけを変更する。
 * @responsibility exact Userと現在Roleを確認し名前だけを保存する。
 * @trace ARCH-000013
 * @input Root、確認済みアカウント主体、期待改訂、受付UUID、既存User ID、新表示名。
 * @returns 対象User IDと保存観測、または非秘密拒否。
 * @precondition 完了初期化のStoreを使用する。
 * @postcondition User ID・Role・資格を保持する。
 * @effect 既存状態保存。UUID生成なし。
 * @failure 不正名・対象差・非認可・競合・保存／清掃不明で未完了。
 * @invariant managerはadministratorの表示名を変更できない。
 * @boundary 通常名前管理と保存Owner。
 * @security 他User一覧・資格材料を返さない。
 * @concurrency 同じ現在状態から対象と許可を再評価する。
 */
export function updateUserName(
  root: FilesystemStoreRoot,
  principal: AccountAccessPrincipal,
  expectedRevision: number | undefined,
  operationId: string,
  userId: string,
  username: string,
): ManagementOperationOutcome {
  return projectManagementOperationResult(
    saveUserName(
      root,
      principal,
      expectedRevision,
      operationId,
      userId,
      username,
    ),
  );
}
