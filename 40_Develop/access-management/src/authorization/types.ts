/**
 * アクセス管理で使うアカウントの紐付けと本人の型を定める。
 * @responsibility 認証済みのアカウントと、現在の管理状態から確認した操作主体を区別する。
 * @trace ARCH-000013
 */

import type { AccessRole } from "../role/types.ts";

/** 信頼済みの受付で確認した外部アカウントの紐付け。 @trace ARCH-000013 */
export type AccountBinding = Readonly<{
  userId: string;
  accountBindingId: string;
}>;

/** 有効期限を伴う認証済み主体。 @trace ARCH-000013 */
export type AccountAccessPrincipal = AccountBinding &
  Readonly<{
    kind: "account";
    expiresAt: number;
  }>;

/** 現在状態から読み取った本人と管理ロール。 @trace ARCH-000013 */
export type AccessActor = Readonly<{
  revision: number;
  userId: string;
  username: string;
  role: AccessRole;
}>;
