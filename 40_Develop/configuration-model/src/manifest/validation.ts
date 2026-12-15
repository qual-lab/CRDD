/**
 * runtime-data-contractに属する責務をまとめる。
 *
 * @responsibility RepositoryManifestを中心とする実装、型および境界を同じModuleで所有する。
 * @trace ARCH-000011
 */
import type { RepositoryManifest } from "./types.ts";

const ID = /^[a-z0-9](?:[a-z0-9._-]{0,126}[a-z0-9])?$/u;

/**
 * 記録をPlain Dataとして検証する。
 *
 * @responsibility 記録の許可Property、入れ子値、拒否境界を所有する。
 * @trace ARCH-000011
 * @input value: unknown
 * @returns Readonly<Record<string, unknown>> | nullを返す。
 * @precondition 「value: unknown」がplainRecordの入力契約を満たす。
 * @postcondition plainRecordの責務を完了した結果だけを返す。
 * @effect N/A: plainRecordは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: plainRecordは独自の失敗分岐を所有しない。
 * @invariant plainRecordは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: plainRecordはProcess内の同一Subsystemで完結する。
 * @security N/A: plainRecordはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: plainRecordは共有非同期状態を持たない同期処理である。
 */
function plainRecord(value: unknown): Readonly<Record<string, unknown>> | null {
  if (
    typeof value !== "object" ||
    value === null ||
    Array.isArray(value) ||
    Object.getPrototypeOf(value) !== Object.prototype
  )
    return null;
  return value as Readonly<Record<string, unknown>>;
}

/**
 * Keysが完全一致するか判定する。
 *
 * @responsibility Keysの比較対象、完全一致条件、判定結果境界を所有する。
 * @trace ARCH-000011
 * @input value: Readonly<Record<string, unknown>>、keys: string[]
 * @returns exactKeysの計算結果を返す。
 * @precondition 「value: Readonly<Record<string, unknown>>、keys: string[]」がexactKeysの入力契約を満たす。
 * @postcondition exactKeysの責務を完了した結果だけを返す。
 * @effect N/A: exactKeysは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: exactKeysは独自の失敗分岐を所有しない。
 * @invariant exactKeysは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: exactKeysはProcess内の同一Subsystemで完結する。
 * @security N/A: exactKeysはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: exactKeysは共有非同期状態を持たない同期処理である。
 */
function exactKeys(value: Readonly<Record<string, unknown>>, keys: string[]) {
  const actualKeys = Object.keys(value).sort();
  return (
    actualKeys.length === keys.length &&
    actualKeys.every((key, index) => key === keys[index])
  );
}

/**
 * Repository Manifestを観測する。
 *
 * @responsibility Repository Manifestの観測対象、取得根拠、観測不能結果の境界を所有する。
 * @trace ARCH-000011
 * @input value: unknown
 * @returns RepositoryManifest | nullを返す。
 * @precondition 「value: unknown」がinspectRepositoryManifestの入力契約を満たす。
 * @postcondition inspectRepositoryManifestの責務を完了した結果だけを返す。
 * @effect N/A: inspectRepositoryManifestは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure 必須項目が欠けている、識別子が不正、または三つの識別以外の欄（撤去した表示名・能力・文脈・送信方針の欄を含む旧形式）を持つ入力はnullを返す。
 * @invariant inspectRepositoryManifestは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: inspectRepositoryManifestはProcess内の同一Subsystemで完結する。
 * @security N/A: inspectRepositoryManifestはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: inspectRepositoryManifestは共有非同期状態を持たない同期処理である。
 */
export function inspectRepositoryManifest(
  value: unknown,
): RepositoryManifest | null {
  const record = plainRecord(value);
  if (
    !record ||
    !exactKeys(record, ["projectId", "repositoryId", "repositoryRole"]) ||
    typeof record.projectId !== "string" ||
    !ID.test(record.projectId) ||
    typeof record.repositoryId !== "string" ||
    !ID.test(record.repositoryId) ||
    record.repositoryId === record.projectId ||
    typeof record.repositoryRole !== "string" ||
    !ID.test(record.repositoryRole)
  )
    return null;
  return Object.freeze({
    projectId: record.projectId,
    repositoryId: record.repositoryId,
    repositoryRole: record.repositoryRole,
  });
}
