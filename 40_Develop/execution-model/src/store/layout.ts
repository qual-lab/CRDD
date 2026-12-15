/**
 * 実行モデルの保存先の名前と、リポジトリ相対パスの規則を所有する。
 * @responsibility 固定の保存配置と対象識別子から実行モデルが使う名前を定める。
 * @trace ARCH-000004、ARCH-000008
 * @boundary ファイルシステムの実体や認可は確認しない。
 */
import path from "node:path";
import { isResourceId } from "./value.ts";

const workspaceUuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u;
export const WORK_UUID =
  /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/u;
const windowsReserved = /^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/iu;

/** 検証済みRepository Rootから実行保存の固定所在を組み立てる（認可・物理確認は呼出し側）。 */
export function executionStorageRoot(repositoryRoot: string): string {
  return path.join(repositoryRoot, ".crdd");
}

/**
 * 操作の一時領域（使い捨ての`.crdd-tmp/tmp/<操作ID>`）の所在を組み立てる（物理確認は呼出し側）。
 * 操作の技術記録が終端したかを見るときに、この所在の不存在を確かめる。
 */
export function operationTemporaryDirectory(
  repositoryRoot: string,
  operationId: string,
): string {
  return path.join(repositoryRoot, ".crdd-tmp", "tmp", operationId);
}

/** 実行モデルが`.crdd`直下に持つ領域。他のモデルの領域はここで組み立てない。 */
export type ExecutionStorageArea =
  | "works"
  | "workspaces"
  | "recovery"
  | "history"
  | "lock";

/** 検証済みRepository Rootから実行モデルの領域の所在を組み立てる（物理確認は呼出し側）。 @trace ARCH-000008 */
export function executionStorageArea(
  repositoryRoot: string,
  area: ExecutionStorageArea,
): string {
  return path.join(executionStorageRoot(repositoryRoot), area);
}

/** 検証済みRepository Rootを起点にTaskとObjectiveの正本の所在を組み立てる。 @trace ARCH-000008 */
export function workDefinitionLocations(repositoryRoot: string) {
  const works = executionStorageArea(repositoryRoot, "works");
  const tasks = path.join(works, "tasks");
  const objectives = path.join(works, "objectives");
  return {
    tasks,
    objectives,
    taskFile: (id: string) => path.join(tasks, `${id}.json`),
    objectiveFile: (id: string) => path.join(objectives, `${id}.json`),
  };
}

export function usableRecordId(value: unknown): value is string {
  return isResourceId(value) && !windowsReserved.test(value);
}

export function isWorkUuid(value: unknown): value is string {
  return typeof value === "string" && WORK_UUID.test(value);
}

export function isWorkspaceId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    (value === "direct" || workspaceUuid.test(value))
  );
}

/**
 * HostのFilesystemを参照せずRepository相対Pathを正規化する。
 *
 * @responsibility Repository Relative Pathの入力検証、正規化規則、不正値の拒否境界を所有する。
 * @trace ARCH-000004
 * @input value: unknown
 * @returns string | nullを返す。
 * @precondition 「value: unknown」がnormalizeRepositoryRelativePathの入力契約を満たす。
 * @postcondition normalizeRepositoryRelativePathの責務を完了した結果だけを返す。
 * @effect N/A: normalizeRepositoryRelativePathは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: normalizeRepositoryRelativePathは独自の失敗分岐を所有しない。
 * @invariant normalizeRepositoryRelativePathは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: normalizeRepositoryRelativePathはProcess内の同一Subsystemで完結する。
 * @security N/A: normalizeRepositoryRelativePathはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: normalizeRepositoryRelativePathは共有非同期状態を持たない同期処理である。
 */
export function normalizeRepositoryRelativePath(value: unknown): string | null {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    /[\u0000-\u001f\u007f]/u.test(value)
  )
    return null;
  const normalized = value.replaceAll("\\", "/");
  if (
    normalized.startsWith("/") ||
    /^[A-Za-z]:($|\/)/u.test(normalized) ||
    normalized
      .split("/")
      .some((segment) => segment === "" || segment === "." || segment === "..")
  )
    return null;
  return normalized;
}

/**
 * repository Path Withinを決定する。
 *
 * @responsibility repository Path Withinの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000004
 * @input candidate: string、roots: readonly string[]
 * @returns repositoryPathWithinの計算結果を返す。
 * @precondition 「candidate: string、roots: readonly string[]」がrepositoryPathWithinの入力契約を満たす。
 * @postcondition repositoryPathWithinの責務を完了した結果だけを返す。
 * @effect N/A: repositoryPathWithinは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: repositoryPathWithinは独自の失敗分岐を所有しない。
 * @invariant repositoryPathWithinは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: repositoryPathWithinはProcess内の同一Subsystemで完結する。
 * @security N/A: repositoryPathWithinはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: repositoryPathWithinは共有非同期状態を持たない同期処理である。
 */
export function repositoryPathWithin(
  candidate: string,
  roots: readonly string[],
) {
  const normalizedCandidate = normalizeRepositoryRelativePath(candidate);
  if (normalizedCandidate === null) return false;
  const candidateKey = normalizedCandidate.toUpperCase();
  return roots.some((rootValue) => {
    const root = normalizeRepositoryRelativePath(rootValue);
    if (root === null) return false;
    const rootKey = root.toUpperCase();
    return candidateKey === rootKey || candidateKey.startsWith(`${rootKey}/`);
  });
}
