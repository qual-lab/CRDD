/** AMの登録試験へ、自己生成Repositoryの配置観測を渡す。Manifestの宣言は別の読取り関数で渡す。 @trace RFD-IT-021 */
import {
  type RepositoryManifest,
  readRepositoryManifest,
} from "@qual-lab/crdd-configuration-model";
import { readRepositoryLocation } from "@qual-lab/crdd-version-control";

export function observeRegistrationDirectory(directory: string) {
  const root = readRepositoryLocation(directory)?.directory;
  return root
    ? {
        directory: root,
        isCurrent: () => readRepositoryLocation(root)?.directory === root,
      }
    : null;
}

/** 本番の利用側と同じく、設定モデルで読めたManifestの宣言だけを返す。 @trace RFD-IT-021 */
export function readRegistrationManifest(
  root: string,
): RepositoryManifest | null {
  const read = readRepositoryManifest(root);
  return read.status === "ready" ? read.manifest : null;
}
