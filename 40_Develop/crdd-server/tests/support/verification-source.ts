/**
 * Serverの手動検証が実際に読み込む実装をGit改訂と照合する。
 * @responsibility 同じチェックアウトと観測前後の同一性を確認し、検証結果の意味付けは利用側に任せる。
 * @trace ARCH-000004
 * @boundary 確定したリポジトリと開発ソースの読取り。実行・認可・外部送信は行わない。
 */
import path from "node:path";
import {
  readRepositorySnapshot,
  type Repository,
  resolveVerifiedRepositoryRoot,
} from "@qual-lab/crdd-version-control";
import { observeAdditionalDevelopmentSource } from "../../../coordinator/scripts/benchmark.ts";

/** Coordinatorの照合範囲にServerを加え、観測できなければ結果を返さない。 @trace ARCH-000004 */
function observeServerDevelopmentSource() {
  return observeAdditionalDevelopmentSource(
    "crdd-server/development-source-snapshot/v1",
    ["crdd-server"],
  );
}

/** 作業領域の検証結果を、実行コードの実体と同じチェックアウトのGit改訂に結び付ける。 @trace ARCH-000004 */
export function observeWorkspaceVerificationSource(repository: Repository) {
  const root = path.resolve(import.meta.dirname, "../../../..");
  if (resolveVerifiedRepositoryRoot(repository) !== root) return null;

  const before = readRepositorySnapshot(repository);
  if (!before) return null;
  const source = observeServerDevelopmentSource();
  const after = readRepositorySnapshot(repository);
  if (
    !source ||
    !after ||
    before.revisionIdentity !== after.revisionIdentity ||
    before.snapshotIdentity !== after.snapshotIdentity ||
    before.repositoryIdentity !== after.repositoryIdentity ||
    before.repositoryInstanceIdentity !== after.repositoryInstanceIdentity
  )
    return null;
  return Object.freeze({
    ...source,
    crddCommit: before.revisionIdentity,
    crddTree: before.snapshotIdentity,
  });
}
