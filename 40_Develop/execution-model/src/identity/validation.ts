/**
 * 実行モデルの主体IDとリソースIDの形式を所有する。
 * @trace ARCH-000004、ARCH-000008
 * @boundary 値の構築・検査だけを行い、本人確認・保存・実体の解決は行わない。
 */

const LOCAL_EMAIL_PREFIX = "local.email.";

export const RESOURCE_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/u;

export const REVISION = /^[0-9a-f]{40,64}$/u;

/**
 * nullable Idを決定する。
 *
 * @responsibility nullable Idの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000004
 * @input value: unknown
 * @returns nullableIdの計算結果を返す。
 * @precondition 「value: unknown」がnullableIdの入力契約を満たす。
 * @postcondition nullableIdの責務を完了した結果だけを返す。
 * @effect N/A: nullableIdは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: nullableIdは独自の失敗分岐を所有しない。
 * @invariant nullableIdは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: nullableIdはProcess内の同一Subsystemで完結する。
 * @security nullableIdはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: nullableIdは共有非同期状態を持たない同期処理である。
 */
export function nullableId(value: unknown) {
  return value === null || isResourceId(value);
}

/** 保存形式に依存せず、128文字までのリソースIDを確認する。 */
export function isResourceId(value: unknown): value is string {
  return typeof value === "string" && RESOURCE_ID.test(value);
}

/** 明示されたメールの大小文字を保ってローカル主体IDを作る。 */
export function createLocalPrincipalId(email: unknown): string | null {
  if (
    typeof email !== "string" ||
    email.length > 254 ||
    !/^[^\s@<>\\\u0000-\u001f\u007f]+@[^\s@<>\\\u0000-\u001f\u007f]+$/u.test(
      email,
    )
  )
    return null;
  return `${LOCAL_EMAIL_PREFIX}${email}`;
}

/** 主体の形式だけを確認する。予約prefixから既存形式へfallbackしない。 */
export function isPrincipalId(value: unknown): value is string {
  if (typeof value !== "string") return false;
  if (value.startsWith(LOCAL_EMAIL_PREFIX)) {
    return (
      createLocalPrincipalId(value.slice(LOCAL_EMAIL_PREFIX.length)) === value
    );
  }
  return isResourceId(value);
}
