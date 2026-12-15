/**
 * Worktree作成の基準とする直接Branch Refを読み取る。
 * @responsibility 共有の直接Branch Ref（refs/heads/）の文法・実体の照合と作成元の観測。Refの作成・削除と命名・保持判断は所有しない。
 * @trace ARCH-000009
 * @boundary ローカルGitのみ。業務ID、新しいRegistry・Store・自動再送を持たない。Ref単独の削除は公開しない。
 */
import fs from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { readWorktreeCreationDirty } from "./worktree.ts";
import path from "node:path";
import { executeGit } from "./execute.ts";
import {
  isBranchName,
  observeBranchCommit,
  type ObservedBranchCommit,
} from "./read.ts";
import { resolveRepositoryGitLayout, type EntitySnapshot } from "./layout.ts";
import {
  observeVerifiedRepositoryLayout,
  resolveVerifiedRepositoryRoot,
  type Repository,
} from "./location.ts";

/** 通常Fileとして存在するRef祖先だけを許し、packed Refの不存在とは区別する。 @trace ARCH-000009 */
function assertReferencePath(root: string, name: string) {
  let cursor = resolveRepositoryGitLayout(root).commonDirectory.realPath;
  const parts = name.split("/");
  for (const [i, part] of parts.entries()) {
    cursor = path.join(cursor, part);
    try {
      const info = fs.lstatSync(cursor);
      if (
        info.isSymbolicLink() ||
        (i < parts.length - 1
          ? !info.isDirectory()
          : !info.isFile() || info.nlink !== 1)
      )
        throw Error("reference_path_invalid");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") break;
      throw error;
    }
  }
}

/** 作成受付の状態・基準を取り、読取りとcheckoutのfilter設定を一度に照合する。 @trace ARCH-000009 */
export function readWorktreeCreationSource(
  repository: Repository,
  branch: string,
) {
  const before = observeVerifiedRepositoryLayout(repository, true)?.layout
    .configSnapshot;
  const dirty = readWorktreeCreationDirty(repository);
  const after = observeVerifiedRepositoryLayout(repository, true)?.layout
    .configSnapshot;
  return {
    dirty,
    observedBase: observeRepositoryBranchHead(
      repository,
      branch,
      before?.contentSha256 && isDeepStrictEqual(before, after) ? before : null,
    ),
  };
}

/** checkout観測済みの扱いは同じVC受付の中だけで有効化する。 @trace ARCH-000009 */
function observeRepositoryBranchHead(
  repository: Repository,
  branch: string,
  checkedConfiguration: EntitySnapshot | null,
): ObservedBranchCommit | null {
  const root = resolveVerifiedRepositoryRoot(repository);
  if (root === null || !isBranchName(branch) || branch.length > 1013)
    return null;
  const name = `refs/heads/${branch}`;
  try {
    assertReferencePath(root, name);
    return observeBranchCommit(
      repository,
      name,
      (args) => {
        const result = executeGit(root, args, {
          timeout: 30_000,
        });
        if (result.error || result.signal)
          throw Error("reference_observation_unknown");
        return {
          status: result.status,
          stdout: result.stdout.toString("utf8"),
          stderr: result.stderr.toString("utf8"),
        };
      },
      checkedConfiguration,
    );
  } catch {
    return null;
  }
}
