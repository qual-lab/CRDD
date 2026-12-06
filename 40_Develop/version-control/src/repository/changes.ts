/**
 * 選択FileのIndex／作業内容の差分を固定Git実装から読み取る。
 * @responsibility 原本・Pathの確認、差分の区分と観測不能時の拒否を所有する。
 * @trace ARCH-000002
 * @trace ARCH-000009
 */

import { runGitReadCommand } from "../git/read.ts";
import { isCommitId, isCommitPath } from "./commit.ts";
import { validateRelativePath } from "./files.ts";
import {
  type EntitySnapshot,
  verifyEntitySnapshot,
  verifySnapshot,
} from "./layout.ts";
import {
  observeVerifiedRepositoryLayout,
  type Repository,
  resolveVerifiedRepositoryRoot,
} from "./location.ts";
import type {
  CommitDiff,
  CommitDiffRequest,
  WorkspaceStagingDiff,
} from "./types.ts";

/**
 * Git Commandを固定Repository Rootで実行する。
 *
 * @responsibility Shellを介さず固定Git引数を実行し、成功した標準出力だけを返す。
 * @trace ARCH-000002
 * @trace ARCH-000009
 * @input repositoryRoot: 検証済みRoot、gitArguments: 固定Git引数集合。
 * @returns Git標準出力のBuffer。
 * @precondition 引数は呼出し側が固定Commandと`--`境界を構成済みである。
 * @postcondition exit code 0かつProcess Errorなしの場合だけBufferを返す。
 * @effect Git子Processを一回起動する。
 * @failure 起動失敗、Timeoutまたは非0終了を固定Errorへ閉じる。
 * @invariant Shellを使わずRepository Rootを変更しない。
 * @boundary Version ControlとGit Processの境界。
 * @security 未信頼文字列をCommand Lineへ連結しない。
 * @concurrency 呼出しごとに同期Processを所有し、Handleを保持しない。
 */
function readPatchBytes(
  repositoryRoot: string,
  gitArguments: readonly string[],
  plainConfig?: EntitySnapshot,
  gitDirectory?: string,
) {
  try {
    const result = runGitReadCommand(
      repositoryRoot,
      gitArguments,
      plainConfig,
      gitDirectory,
    );
    if (result.error === undefined && result.status === 0) return result.stdout;
  } catch {
    // 設定の再観測が失敗しても、内部エラーやパスは公開しない。
  }
  throw new Error("repository_worktree_observation_failed");
}

/**
 * Gitから取得したPatch全体をUTF-8 Textへ変換する。
 *
 * @responsibility 取得した差分を独自の表示容量で切り詰めず返す。
 * @trace ARCH-000002
 * @trace ARCH-000009
 * @input bytes: Gitから得たPatch Buffer。
 * @returns 取得したPatch全体のUTF-8 Text。
 * @precondition bytesは現在のGit Process出力である。
 * @postcondition 取得済みの差分を途中で欠落させない。
 * @effect N/A: Bufferを読取るだけである。
 * @failure N/A: Buffer入力だけを扱う。
 * @invariant 容量だけを理由に差分を不完全な表示へ変換しない。
 * @boundary Git Byte出力とWorkbench Diff Textの境界。
 * @security Path・外部変換の制限は読取りOwnerが保持する。
 * @concurrency N/A: 共有状態を持たない同期処理である。
 */
function patchText(bytes: Buffer): string {
  return new TextDecoder("utf-8").decode(bytes);
}

/** Gitのraw recordから対象Pathを取り、同じ起動のpatchを分離する。 */
function readDiffWithPaths(
  root: string,
  args: readonly string[],
  plainConfig?: EntitySnapshot,
  gitDirectory?: string,
) {
  const combined = readPatchBytes(
    root,
    ["diff", "--raw", "--patch", "-z", ...args],
    plainConfig,
    gitDirectory,
  );
  if (combined.length === 0) return { paths: [], patch: combined };
  const separator = combined.indexOf("\0\0");
  if (separator < 0) throw Error("repository_worktree_observation_failed");
  const raw = new TextDecoder("utf-8", { fatal: true })
    .decode(combined.subarray(0, separator))
    .split("\0");
  if (
    raw.length % 2 !== 0 ||
    raw.some(
      (field, index) =>
        index % 2 === 0 &&
        !/^:[0-7]{6} [0-7]{6} [0-9a-f]+ [0-9a-f]+ [ADMT]$/u.test(field),
    )
  )
    throw Error("repository_worktree_observation_failed");
  return {
    paths: raw.filter((_, index) => index % 2 === 1),
    patch: combined.subarray(separator + 2),
  };
}

/**
 * 選択FileのPrepared／Working差分を観測する。
 *
 * @responsibility Treeで選択した一Fileの差分区分と取得した差分全体を公開する。
 * @trace ARCH-000009
 * @input 対象Worktreeのcapabilityと選択Pathを受け取る。
 * @returns ステージ済み・未ステージの差分と未追跡状態を返す。
 * @precondition Pathは現在の選択File、またはステージ済み削除の対象である。
 * @postcondition PathとPatch以外のRepository Identityを公開しない。
 * @effect RepositoryとVersion Control Metadataを読取る。
 * @failure 不正・不存在・Directory Pathまたは観測失敗を例外で拒否する。
 * @invariant 未追跡Fileの内容を暗黙に読取らず、未追跡状態だけを返す。
 * @boundary Workbench File Diff要求とVersion Controlの境界。
 * @security `--`でPath optionを分離し、絶対Pathを結果へ含めない。
 * @concurrency Patchは当該Git読取りの観測時点に限る。
 */
export function readWorkspaceStagingDiff(
  capability: Repository,
  pathValue: unknown,
): WorkspaceStagingDiff {
  const observed = observeVerifiedRepositoryLayout(capability);
  if (!observed) throw new Error("verified_repository_root_required");
  const { root, layout } = observed;
  const gitDirectory = layout.gitDirectory.realPath;
  const selectedPath = validateRelativePath(pathValue, false);
  const entries = patchText(
    readPatchBytes(
      root,
      [
        "ls-files",
        "-t",
        "-z",
        "--cached",
        "--others",
        "--exclude-standard",
        "--",
        selectedPath,
      ],
      undefined,
      gitDirectory,
    ),
  )
    .split("\0")
    .filter((entry) => entry.slice(2) === selectedPath);
  const plainConfig =
    layout.kind === "normal_worktree" &&
    layout.gitDirectory === layout.commonDirectory &&
    layout.plainConfig
      ? layout.configSnapshot
      : undefined;
  const argumentsFor = (options: readonly string[]) => [
    ...options,
    "--no-ext-diff",
    "--no-textconv",
    "--no-renames",
    "--unified=3",
    "--",
    selectedPath,
  ];
  const compare = (options: readonly string[]) =>
    patchText(
      readPatchBytes(
        root,
        ["diff", ...argumentsFor(options)],
        plainConfig,
        gitDirectory,
      ),
    );
  let stagedPatch: string;
  if (entries.length) stagedPatch = compare(["--cached"]);
  else {
    // Indexから消えた既存ファイルは、選択Pathの削除だけをGitのraw出力で確認する。
    const { paths, patch } = readDiffWithPaths(
      root,
      argumentsFor(["--cached", "--diff-filter=D"]),
      plainConfig,
      gitDirectory,
    );
    if (!paths.includes(selectedPath)) throw Error("repository_file_not_found");
    if (paths.length !== 1)
      throw Error("repository_worktree_observation_failed");
    stagedPatch = patchText(patch);
  }
  const unstagedPatch = entries.some((entry) => !entry.startsWith("? "))
    ? compare([])
    : "";
  try {
    for (const entity of layout.structuralGraph) {
      if (entity.identity.type === "directory") verifyEntitySnapshot(entity);
      else verifySnapshot(entity);
    }
  } catch {
    throw Error("repository_worktree_observation_failed");
  }
  return Object.freeze({
    path: selectedPath,
    stagedPatch,
    unstagedPatch,
    untracked: entries.some((entry) => entry.startsWith("? ")),
  });
}

/** 固定した二つのコミットの共通祖先を、Gitが一つに確定できる場合だけ返す。 @trace ARCH-000002 */
export function readCommitMergeBase(
  repository: Repository,
  left: string,
  right: string,
): string {
  if (!isCommitId(left) || !isCommitId(right) || left.length !== right.length)
    throw Error("commit_diff_input_invalid");
  const root = resolveVerifiedRepositoryRoot(repository);
  if (root === null) throw Error("verified_repository_root_required");
  const result = runGitReadCommand(root, ["merge-base", "--all", left, right]);
  const base = result.stdout.toString("utf8").trim();
  if (
    result.error ||
    result.signal ||
    result.status !== 0 ||
    !isCommitId(base) ||
    base.length !== left.length
  )
    throw Error("repository_worktree_observation_failed");
  return base;
}

/** 現在FileやIndexを混ぜず、二つの固定Commit間の差分と変更Pathを読む。 */
export function readCommitDiff(
  repository: Repository,
  request: CommitDiffRequest,
): CommitDiff {
  if (
    !isCommitId(request.baseCommit) ||
    !isCommitId(request.commitId) ||
    (request.expectedAncestor !== undefined &&
      !isCommitId(request.expectedAncestor)) ||
    (request.path !== undefined && !isCommitPath(request.path))
  )
    throw Error("commit_diff_input_invalid");
  const observed = observeVerifiedRepositoryLayout(repository);
  if (observed === null) throw Error("verified_repository_root_required");
  const { root, layout } = observed;
  const plainConfig =
    layout.kind === "normal_worktree" &&
    layout.gitDirectory === layout.commonDirectory &&
    layout.plainConfig
      ? layout.configSnapshot
      : undefined;
  if (request.expectedAncestor !== undefined) {
    const ancestor = runGitReadCommand(root, [
      "merge-base",
      "--is-ancestor",
      request.expectedAncestor,
      request.commitId,
    ]);
    if (ancestor.error !== undefined || ancestor.status !== 0)
      throw Error(
        ancestor.status === 1 && ancestor.error === undefined
          ? "commit_diff_ancestor_mismatch"
          : "repository_worktree_observation_failed",
      );
  }
  const paths = request.path === undefined ? [] : [request.path];
  const diffArgs = [
    "--no-ext-diff",
    "--no-textconv",
    "--no-renames",
    request.baseCommit,
    request.commitId,
    "--",
    ...paths,
  ];
  const decode = new TextDecoder("utf-8", { fatal: true });
  const readPaths = () =>
    decode
      .decode(
        readPatchBytes(
          root,
          ["diff", "--name-only", "-z", ...diffArgs],
          plainConfig,
        ),
      )
      .split("\0")
      .filter(Boolean);
  let changedPaths: string[] = [];
  let bytes: Buffer = Buffer.alloc(0);
  if (request.pathsOnly === true) {
    changedPaths = readPaths();
  } else if (request.path === undefined) {
    changedPaths = readPaths();
    bytes = readPatchBytes(root, ["diff", ...diffArgs], plainConfig);
  } else {
    const observed = readDiffWithPaths(root, diffArgs, plainConfig);
    changedPaths = observed.paths;
    bytes = observed.patch;
  }
  if (changedPaths.some((value) => !isCommitPath(value)))
    throw Error("commit_diff_path_invalid");
  const patch = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  return {
    baseCommit: request.baseCommit,
    commitId: request.commitId,
    path: request.path ?? null,
    changedPaths: Object.freeze(changedPaths),
    binary: patch.includes("Binary files "),
    patch,
  };
}
