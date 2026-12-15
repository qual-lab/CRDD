/**
 * Worktreeの作成・観測・明示破棄を合成Repositoryの実Gitで確認する。
 * @packageDocumentation
 * @responsibility dirty非継承、残存回収、対象拘束と途中失敗の反証。
 * @trace RFD-IT-029
 * @level IT
 * @scope Version Control技術APIのみ。上位Task・Merge判断・Dockerは対象外。
 * @boundary Repository-local試験領域とローカル実Git。
 */
import assert from "node:assert/strict";
import childProcess, { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { devNull } from "node:os";
import path from "node:path";
import test, { type TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import {
  commitChanges,
  createWorktree,
  getRepository,
  getWorktree,
  mergeWorkspaceCommit,
  readPrimaryMergeTarget,
  readWorktreeCreationSource,
  removeWorktree,
  stagePaths,
} from "../../src/index.ts";
import { inspectGitRepositoryLayout } from "../../src/layout.ts";
import { assessWorkspacePlacement } from "../../src/placement.ts";
import { observeWorkspaceMerge } from "../../src/worktree.ts";
import { createRepositoryTestDirectory } from "../support/repository-test-directory.ts";

/** 本番の入口で配置を判定し、使える場合の配置だけを取り出す。拒否はnull。 */
function readyPlacement(...input: Parameters<typeof assessWorkspacePlacement>) {
  const assessed = assessWorkspacePlacement(...input);
  return assessed.status === "ready" ? assessed.placement : null;
}

/** 旧来の「Isolationから正本へ」の取り込みを、一般化した取り込みの入力で呼ぶ。 */
function mergeIntoDirect(
  repository: Parameters<typeof mergeWorkspaceCommit>[0],
  sourceWorkspaceId: string,
  sourceCommit: string,
  authorize: () => boolean,
) {
  return mergeWorkspaceCommit(
    repository,
    {
      workspaceId: "direct",
      sourceWorkspaceId,
      sourceCommit,
      identity: { name: "Fixture", email: "fixture@example.invalid" },
    },
    authorize,
  );
}

const repository = path.resolve(
  fileURLToPath(new URL("../../../..", import.meta.url)),
);
const testsRoot = path.join(repository, ".crdd-tmp", "tests");
const empty = process.platform === "win32" ? "NUL" : devNull;

/**
 * 作業ツリーの明示破棄は走査件数だけを理由に拒否しない。
 * @trace RFD-IT-029
 * @precondition 自己生成したGit作業ツリーを使い、通常ファイルの一覧だけを合成する。
 * @oracle 通常ファイルは100001件を走査して対象の作業ツリーとブランチだけを除く。
 * @cleanup 既存のfixtureが今回の試験Rootを片付ける。
 */
test("Worktree安全走査は100001項目を量だけで拒否しない", (t) => {
  const f = fixture(t);
  const id = randomUUID();
  const target = workspaceWorktreeTarget(id);
  const directory = f.target(id);
  assert.equal(
    createWorktree(f.capability, {
      isCurrent: () => true,
      ...target,
      baseCommit: f.base,
    }).status,
    "completed",
  );

  const request = {
    ...target,
    expectedHead: f.base,
    discardChanges: true,
    isCurrent: () => true,
  };

  const count = 100_001;
  let checked = 0;
  const entries = Array.from({ length: count }, (_, index) => ({
    name: `fixture-file-${index}`,
    isSymbolicLink: () => false,
    isDirectory: () => {
      checked += 1;
      return false;
    },
  }));
  const read = fs.readdirSync;
  const listing = t.mock.method(fs, "readdirSync", (...args: unknown[]) => {
    const actual: unknown = Reflect.apply(read, fs, args);
    if (
      args[0] !== directory ||
      !args[1] ||
      typeof args[1] !== "object" ||
      !("withFileTypes" in args[1]) ||
      args[1].withFileTypes !== true
    )
      return actual;
    assert.ok(Array.isArray(actual));
    return [...actual, ...entries];
  });

  let removed: ReturnType<typeof removeWorktree>;
  try {
    removed = removeWorktree(f.capability, request);
  } finally {
    listing.mock.restore();
  }
  assert.equal(checked, count);
  assert.equal(removed.status, "completed");
  assert.equal(removed.worktreeRemoved, true);
  assert.equal(removed.branchRemoved, true);
  assert.equal(fs.existsSync(directory), false);
  assert.equal(getWorktree(f.capability, target).observation?.branchHead, null);
  assert.equal(git(f.root, ["rev-parse", "HEAD"]), f.base);
});

/**
 * リポジトリの公開受付で長さによる拒否と形式不正を区別する。
 * @trace RFD-IT-029
 * @precondition 4096文字を超える自己生成候補を使い、OSのパス長制約には依存しない。
 * @oracle 長い候補は同じパスをFilesystemに問い合わせ、制御文字を含む候補は問い合わせない。
 * @cleanup メモリ内の観測だけを復元し、候補のディレクトリは作らない。
 */
test("リポジトリ受付は長い絶対パスを観測し制御文字を観測前に拒否する", (t) => {
  const root = path.join(
    testsRoot,
    `path-validation/fixture/${"segment/".repeat(600)}missing`,
  );
  assert.ok(root.length > 4096);
  const paths: unknown[] = [];
  const stat = t.mock.method(fs, "lstatSync", (candidate: unknown) => {
    paths.push(candidate);
    throw Object.assign(new Error("fixture_root_missing"), { code: "ENOENT" });
  });
  try {
    assert.equal(getRepository(root).reason, "repository_root_invalid");
    assert.ok(paths.length > 0);
    assert.deepEqual([...new Set(paths)], [root]);
    paths.length = 0;
    assert.equal(
      inspectGitRepositoryLayout(
        Object.assign(Object.create(null), { repositoryRoot: root }),
      ).reason,
      "repository_worktree_required",
    );
    assert.deepEqual(paths, [root]);
    paths.length = 0;
    assert.equal(getRepository(`${root}\0`).reason, "repository_root_invalid");
    assert.equal(
      inspectGitRepositoryLayout(
        Object.assign(Object.create(null), { repositoryRoot: `${root}\0` }),
      ).reason,
      "repository_git_layout_input_invalid",
    );
    assert.deepEqual(paths, []);
  } finally {
    stat.mock.restore();
  }
});

/** Git起動の失敗を未発行の観測不能として返す。 @trace RFD-IT-029 */
test("Git起動に失敗したWorktree観測はEffectなしの観測不能を返す", (t) => {
  const f = fixture(t);
  const original = childProcess.spawnSync;
  childProcess.spawnSync = (() => ({
    error: Object.assign(new Error("synthetic spawn failure"), {
      code: "ENOENT",
    }),
    signal: null,
    status: null,
    stdout: null,
    stderr: null,
    output: [],
    pid: 0,
  })) as unknown as typeof childProcess.spawnSync;
  syncBuiltinESMExports();
  try {
    const unavailable = getWorktree(
      f.capability,
      workspaceWorktreeTarget(randomUUID()),
    );
    assert.equal(unavailable.reason, "worktree_git_outcome_unknown");
    assert.equal(unavailable.effectIssued, false);
  } finally {
    childProcess.spawnSync = original;
    syncBuiltinESMExports();
  }
});

/**
 * 自己生成fixtureへ準備用Gitを発行する。
 * @responsibility 実験の対照とCommit操作を製品入口から区別する。
 * @trace RFD-IT-029
 * @precondition rootは本試験所有領域。
 * @stimulus 明示したGit引数。
 * @observation stdoutと終了値。
 * @oracle 正常終了だけを返す。
 * @cleanup fixture終了時にまとめて回収。
 * @boundary 実Git、外部通信なし。
 */
function git(root: string, args: string[], hooks = false) {
  return execFileSync(
    "git",
    [
      "-C",
      root,
      "-c",
      "commit.gpgSign=false",
      ...(!hooks ? ["-c", `core.hooksPath=${empty}`] : []),
      ...args,
    ],
    {
      env: {
        ...Object.fromEntries(
          Object.entries(process.env).filter(([key]) => !/^GIT_/iu.test(key)),
        ),
        GIT_CONFIG_GLOBAL: empty,
        GIT_CONFIG_SYSTEM: empty,
        GIT_TERMINAL_PROMPT: "0",
      },
      encoding: "utf8",
      windowsHide: true,
      timeout: 10_000,
    },
  ).trim();
}

/**
 * 固定Root内に合成Repositoryと回収hookを用意する。
 * @responsibility 全生成物をRepository-localへ閉じる。
 * @trace RFD-IT-029
 * @precondition 試験ディレクトリ補助が`.crdd-tmp/tests`の実体を確認できる。
 * @stimulus 最小Commitとignoreを生成。
 * @observation Base Commitと検証済みRoot。
 * @oracle 検証成功、試験終了後Root不存在。
 * @cleanup 自己生成Rootのみをafterで削除。
 * @boundary 本体Git・認証・Dockerには触れない。
 */
function fixture(t: TestContext) {
  const area = createRepositoryTestDirectory("worktree-management-");
  const root = area.path;
  t.after(area.cleanup);
  git(root, ["init", "--initial-branch=main", "--template="]);
  git(root, ["config", "user.name", "Synthetic Test"]);
  git(root, ["config", "user.email", "test@example.invalid"]);
  fs.writeFileSync(
    path.join(root, ".gitignore"),
    ".crdd/\nignored.txt\n.env\n",
  );
  fs.writeFileSync(path.join(root, "source.txt"), "base\n");
  git(root, ["add", "."]);
  git(root, ["commit", "-m", "base"]);
  const base = git(root, ["rev-parse", "HEAD"]);
  const verified = getRepository(root);
  assert.equal(verified.status, "completed");
  if (verified.status !== "completed") throw new Error("fixture_root_invalid");
  /**
   * 所有Worktreeの固定相対配置を試験Rootへ結合する。
   * @responsibility 所有Worktreeの固定相対配置を試験Rootへ結合する。
   * @trace RFD-IT-029
   * @precondition fixtureのRepo Rootと試験UUID。
   * @stimulus 固定workspaces配置へidを結合する。
   * @observation 期待するWorktree絶対Path。
   * @oracle 作成・観測・削除の結果を同じ対象Pathへ照合する。
   * @cleanup 実WorktreeとRefは呼出し元が正式処理で回収する。
   * @boundary 試験の期待Path計算のみ。資源は生成しない。
   */
  const target = (id: string) =>
    path.join(root, ".crdd", "workspaces", id, "worktree");
  return { root, base, capability: verified.capability, target };
}

/** GitのロックとHEAD、短期保存用の物理実体の再照合を区別する。 @trace RFD-IT-029 */
test("Workspace配置は専用WorktreeのGitロックとHEAD変更を実行時に再確認する", (t) => {
  const f = fixture(t);
  const workspaceId = randomUUID();
  const target = workspaceWorktreeTarget(workspaceId);
  assert.equal(
    createWorktree(f.capability, {
      isCurrent: () => true,
      ...target,
      baseCommit: f.base,
    }).status,
    "completed",
  );
  const directory = f.target(workspaceId);
  const observed = readyPlacement(f.root, workspaceId);
  assert.equal(observed?.placement.directory, directory);
  assert.equal(observed?.placement.head, f.base);
  assert.equal(observed?.canStillLaunch(), true);
  assert.equal(readyPlacement(directory, "direct"), null);

  git(f.root, ["worktree", "lock", directory]);
  assert.equal(readyPlacement(f.root, workspaceId), null);
  assert.equal(observed?.directoryIsCurrent(), true);
  assert.equal(observed?.canStillLaunch(), false);
  assert.equal(readyPlacement(f.root, "direct")?.placement.head, f.base);
  git(f.root, ["worktree", "unlock", directory]);

  git(directory, ["commit", "--allow-empty", "-m", "advance workspace"]);
  const nextHead = git(directory, ["rev-parse", "HEAD"]);
  assert.notEqual(nextHead, f.base);
  assert.equal(observed?.directoryIsCurrent(), true);
  assert.equal(observed?.canStillLaunch(), false);
  assert.equal(readyPlacement(f.root, workspaceId)?.placement.head, nextHead);
});

/**
 * 共有dirty非継承、linked起動、明示破棄と全不存在への再入場を確認する。
 * @responsibility 既存Treeと他Workspace保全、dirty等の削除許可を検証。
 * @trace RFD-IT-029
 * @precondition 固定Baseと二つのUUID。
 * @stimulus 作成、linkedから二件目作成、未採用変更を破棄。
 * @observation Tree内容、登録、専用Ref、元dirty。
 * @oracle 対象だけ消え、他作業は残る。
 * @cleanup fixtureのafter。
 * @boundary 実Git技術API、上位採否は代役。
 */
test("dirty共有Treeから独立作成し、明示破棄でWorktreeと未mergeBranchを残さない", (t) => {
  const f = fixture(t);
  const first = randomUUID();
  const second = randomUUID();
  fs.writeFileSync(path.join(f.root, "source.txt"), "human dirty\n");
  git(f.root, ["add", "source.txt"]);
  const originalIndex = fs.readFileSync(path.join(f.root, ".git", "index"));
  const created = createWorktree(f.capability, {
    isCurrent: () => true,
    ...workspaceWorktreeTarget(first),
    baseCommit: f.base,
  });
  assert.equal(created.status, "completed", JSON.stringify(created));
  assert.equal(created.observation?.dirty, null);
  assert.equal(
    fs.readFileSync(path.join(f.target(first), "source.txt"), "utf8"),
    "base\n",
  );
  const linked = getRepository(f.target(first));
  assert.equal(linked.status, "completed");
  if (linked.status !== "completed") return;
  const spawn = childProcess.spawnSync;
  const externalChange = t.mock.method(childProcess, "spawnSync", ((
    ...args: Parameters<typeof spawn>
  ) => {
    const result = Reflect.apply(spawn, childProcess, args);
    if (
      Array.isArray(args[1]) &&
      args[1].includes("worktree") &&
      args[1].includes("add") &&
      result.status === 0
    )
      fs.writeFileSync(
        path.join(f.target(second), "external.txt"),
        "external change\n",
      );
    return result;
  }) as typeof spawn);
  syncBuiltinESMExports();
  let other: ReturnType<typeof createWorktree>;
  try {
    other = createWorktree(linked.capability, {
      isCurrent: () => true,
      ...workspaceWorktreeTarget(second),
      baseCommit: f.base,
    });
  } finally {
    externalChange.mock.restore();
    syncBuiltinESMExports();
  }
  assert.equal(other.status, "completed", JSON.stringify(other));
  assert.equal(other.observation?.dirty, null);
  assert.equal(
    getWorktree(f.capability, workspaceWorktreeTarget(second)).observation
      ?.dirty,
    true,
  );
  fs.unlinkSync(path.join(f.target(second), "external.txt"));
  assert.equal(fs.existsSync(path.join(f.target(first), ".crdd")), false);
  fs.writeFileSync(
    path.join(f.target(first), "source.txt"),
    "rejected staged\n",
  );
  git(f.target(first), ["add", "source.txt"]);
  git(f.target(first), ["commit", "-m", "rejected commit"]);
  const head = git(f.target(first), ["rev-parse", "HEAD"]);
  fs.writeFileSync(
    path.join(f.target(first), "source.txt"),
    "rejected dirty\n",
  );
  fs.writeFileSync(path.join(f.target(first), "untracked.txt"), "untracked\n");
  fs.writeFileSync(path.join(f.target(first), "ignored.txt"), "generated\n");
  fs.writeFileSync(
    path.join(f.target(first), ".env"),
    "SYNTHETIC=not-a-credential\n",
  );
  let statusReads = 0;
  const observeStatus = t.mock.method(childProcess, "spawnSync", ((
    ...args: Parameters<typeof spawn>
  ) => {
    if (Array.isArray(args[1]) && args[1].includes("--porcelain=v1"))
      statusReads++;
    return Reflect.apply(spawn, childProcess, args);
  }) as typeof spawn);
  syncBuiltinESMExports();
  let disposed: ReturnType<typeof removeWorktree>;
  try {
    const denied = removeWorktree(f.capability, {
      isCurrent: () => true,
      ...workspaceWorktreeTarget(first),
      expectedHead: head,
    });
    assert.equal(denied.reason, "worktree_changes_not_discarded");
    assert.equal(denied.effectIssued, false);
    assert.equal(statusReads, 1);
    statusReads = 0;
    disposed = removeWorktree(linked.capability, {
      isCurrent: () => true,
      ...workspaceWorktreeTarget(first),
      expectedHead: head,
      discardChanges: true,
    });
    assert.equal(statusReads, 0);
  } finally {
    observeStatus.mock.restore();
    syncBuiltinESMExports();
  }
  assert.equal(disposed.status, "completed", JSON.stringify(disposed));
  assert.equal(disposed.worktreeRemoved, true);
  assert.equal(disposed.branchRemoved, true);
  assert.equal(disposed.parentDirectoryRetained, true);
  assert.equal(fs.existsSync(path.dirname(f.target(first))), true);
  assert.equal(
    getWorktree(f.capability, workspaceWorktreeTarget(first)).observation
      ?.branchHead,
    null,
  );
  assert.equal(
    removeWorktree(f.capability, {
      isCurrent: () => true,
      ...workspaceWorktreeTarget(first),
      expectedHead: head,
    }).status,
    "completed",
  );
  assert.equal(
    getWorktree(f.capability, workspaceWorktreeTarget(second)).observation
      ?.registered,
    true,
  );
  assert.equal(
    fs.readFileSync(path.join(f.root, "source.txt"), "utf8"),
    "human dirty\n",
  );
  assert.deepEqual(
    fs.readFileSync(path.join(f.root, ".git", "index")),
    originalIndex,
  );
  assert.equal(git(f.root, ["branch", "--show-current"]), "main");
  assert.equal(git(f.root, ["cat-file", "-t", head]), "commit");
  assert.equal(
    removeWorktree(f.capability, {
      isCurrent: () => true,
      ...workspaceWorktreeTarget(second),
      expectedHead: f.base,
    }).status,
    "completed",
  );
});

/**
 * 採用取込後の不要WorktreeとBranchを回収する。
 * @responsibility 取込成果保全と親判断資料のOwner境界を検証。
 * @trace RFD-IT-029
 * @precondition 合成mainへfast-forward済み。
 * @stimulus 対象の明示終了。
 * @observation main内容、Refと親資料。
 * @oracle 採用成果・資料が残り、専用TreeとBranchは消える。
 * @cleanup fixtureのafter。
 * @boundary 採用判断は試験が代役、Git削除は製品API。
 */
test("採用取込後は成果をmainへ残し専用資源だけ削除する", (t) => {
  const f = fixture(t);
  const id = randomUUID();
  assert.equal(
    createWorktree(f.capability, {
      isCurrent: () => true,
      ...workspaceWorktreeTarget(id),
      baseCommit: f.base,
    }).status,
    "completed",
  );
  fs.writeFileSync(path.join(f.target(id), "source.txt"), "adopted\n");
  git(f.target(id), ["add", "source.txt"]);
  git(f.target(id), ["commit", "-m", "adopted"]);
  const head = git(f.target(id), ["rev-parse", "HEAD"]);
  git(f.root, ["merge", "--ff-only", `crdd/workspace/${id}`]);
  const record = path.join(path.dirname(f.target(id)), "merge-result.md");
  fs.writeFileSync(record, "synthetic adoption record\n");
  const result = removeWorktree(f.capability, {
    isCurrent: () => true,
    ...workspaceWorktreeTarget(id),
    expectedHead: head,
  });
  assert.equal(result.status, "completed", JSON.stringify(result));
  assert.equal(result.parentDirectoryRetained, true);
  assert.equal(
    fs.readFileSync(path.join(f.root, "source.txt"), "utf8"),
    "adopted\n",
  );
  assert.equal(fs.existsSync(record), true);
  assert.equal(fs.existsSync(f.target(id)), false);
});

/**
 * 衝突・期待HEAD・lock・入れ子Git・祖先linkを拒否する。
 * @responsibility 明示破棄でも技術対象の確認を省略しない。
 * @trace RFD-IT-029
 * @precondition 自己生成Worktreeと別Repository。
 * @stimulus 不正ID、既存対象、lock、gitlink、入れ子Git。
 * @observation Effect発行なしと資源保持。
 * @oracle Direct通常Branch・別対象の破壊0。
 * @cleanup fixtureのafter。
 * @boundary 実Git／Filesystem。
 */
test("衝突・lock・別HEAD・入れ子Gitは明示破棄でも拒否する", (t) => {
  const f = fixture(t);
  const id = randomUUID();
  assert.equal(
    createWorktree(f.capability, {
      isCurrent: () => true,
      ...workspaceWorktreeTarget("../main"),
      baseCommit: f.base,
    }).reason,
    "worktree_target_invalid",
  );
  assert.equal(
    createWorktree(f.capability, {
      isCurrent: () => true,
      ...workspaceWorktreeTarget(id),
      baseCommit: "main",
    }).effectIssued,
    false,
  );
  assert.equal(
    createWorktree(f.capability, {
      isCurrent: () => true,
      ...workspaceWorktreeTarget(id),
      baseCommit: f.base,
    }).status,
    "completed",
  );
  assert.equal(
    createWorktree(f.capability, {
      isCurrent: () => true,
      ...workspaceWorktreeTarget(id),
      baseCommit: f.base,
    }).reason,
    "worktree_target_exists",
  );
  assert.equal(
    removeWorktree(f.capability, {
      isCurrent: () => true,
      ...workspaceWorktreeTarget(id),
      expectedHead: "0".repeat(40),
      discardChanges: true,
    }).reason,
    "worktree_head_changed",
  );
  git(f.root, ["worktree", "lock", f.target(id)]);
  assert.equal(
    removeWorktree(f.capability, {
      isCurrent: () => true,
      ...workspaceWorktreeTarget(id),
      expectedHead: f.base,
      discardChanges: true,
    }).reason,
    "worktree_locked",
  );
  git(f.root, ["worktree", "unlock", f.target(id)]);
  const nested = path.join(f.target(id), "nested");
  fs.mkdirSync(nested);
  const marker = path.join(nested, ".git");
  const separate = path.join(f.root, ".crdd", "nested-git-dir");
  for (const storage of ["directory", "gitfile"] as const) {
    git(nested, [
      "init",
      "--template=",
      ...(storage === "gitfile" ? ["--separate-git-dir", separate] : []),
    ]);
    const markerMode = fs.lstatSync(marker);
    const gitfile = storage === "gitfile" ? fs.readFileSync(marker) : null;
    assert.equal(markerMode.isFile(), storage === "gitfile");
    assert.equal(markerMode.isDirectory(), storage === "directory");
    const nestedHead = path.join(
      storage === "gitfile" ? separate : marker,
      "HEAD",
    );
    const before = fs.readFileSync(nestedHead);
    const nestedRefusal = removeWorktree(f.capability, {
      isCurrent: () => true,
      ...workspaceWorktreeTarget(id),
      expectedHead: f.base,
      discardChanges: true,
    });
    assert.equal(
      nestedRefusal.reason,
      "worktree_nested_repository_unsupported",
    );
    assert.equal(nestedRefusal.effectIssued, false);
    assert.deepEqual(fs.readFileSync(nestedHead), before);
    assert.equal(fs.lstatSync(marker).mode, markerMode.mode);
    if (gitfile) assert.deepEqual(fs.readFileSync(marker), gitfile);
    const observed = getWorktree(
      f.capability,
      workspaceWorktreeTarget(id),
    ).observation;
    assert.equal(observed?.registered, true);
    assert.equal(observed?.branchHead, f.base);
  }
  fs.rmSync(nested, { recursive: true, force: true });
  git(f.target(id), [
    "update-index",
    "--add",
    "--cacheinfo",
    `160000,${f.base},module`,
  ]);
  assert.equal(
    removeWorktree(f.capability, {
      isCurrent: () => true,
      ...workspaceWorktreeTarget(id),
      expectedHead: f.base,
    }).reason,
    "worktree_changes_not_discarded",
  );
  git(f.target(id), ["update-index", "--force-remove", "module"]);
  const moved = path.join(f.root, ".crdd", "moved");
  git(f.root, ["worktree", "move", f.target(id), moved]);
  assert.equal(
    removeWorktree(f.capability, {
      isCurrent: () => true,
      ...workspaceWorktreeTarget(id),
      expectedHead: f.base,
      discardChanges: true,
    }).reason,
    "worktree_branch_in_use",
  );
  git(f.root, ["worktree", "move", moved, f.target(id)]);
  assert.equal(
    removeWorktree(f.capability, {
      isCurrent: () => true,
      ...workspaceWorktreeTarget(id),
      expectedHead: f.base,
      discardChanges: true,
    }).status,
    "completed",
  );
  assert.equal(git(f.root, ["branch", "--show-current"]), "main");
  const reassigned = workspaceWorktreeTarget(randomUUID());
  assert.equal(
    createWorktree(f.capability, {
      isCurrent: () => true,
      ...reassigned,
      baseCommit: f.base,
    }).status,
    "completed",
  );
  const from = path.join(f.root, reassigned.relativePath);
  const to = path.join(path.dirname(from), "other-worktree");
  git(f.root, ["worktree", "move", from, to]);
  const refused = removeWorktree(f.capability, {
    isCurrent: () => true,
    ...reassigned,
    expectedHead: f.base,
    discardChanges: true,
  });
  assert.equal(refused.reason, "worktree_branch_in_use");
  assert.equal(refused.effectIssued, false);
  assert.equal(git(to, ["branch", "--show-current"]), reassigned.branch);
});

/**
 * 作成後の一覧で登録が確認できない場合を反証する。
 * @responsibility 作成Effectと完了確認を区別する。
 * @trace RFD-IT-029
 * @precondition 固定Gitの実処理に限定したProcess代役。
 * @stimulus Gitが作成した後の一覧観測に、作成準備時の登録一覧を返す。
 * @observation 返却段階と実Git登録・Ref。
 * @oracle Effect発行を保持してblockedとし、同IDで実観測・回収できる。
 * @cleanup Process差替えを必ず復元しfixture回収。
 * @boundary 実Git＋読戻し応答の故障代役。
 */
test("作成後の登録を読戻せなければ実作成が済んでも成功にしない", (t) => {
  const f = fixture(t);
  const target = workspaceWorktreeTarget(randomUUID());
  const spawn = childProcess.spawnSync;
  let injected = false;
  let beforeList: Buffer | undefined;
  const fault = t.mock.method(childProcess, "spawnSync", ((
    ...args: Parameters<typeof spawn>
  ) => {
    const result = Reflect.apply(spawn, childProcess, args);
    if (
      Array.isArray(args[1]) &&
      args[1].includes("worktree") &&
      args[1].includes("list")
    ) {
      if (beforeList !== undefined) {
        injected = true;
        return { ...result, stdout: beforeList };
      }
      assert.ok(Buffer.isBuffer(result.stdout));
      beforeList = result.stdout;
    }
    return result;
  }) as typeof spawn);
  syncBuiltinESMExports();
  try {
    const outcome = createWorktree(f.capability, {
      isCurrent: () => true,
      ...target,
      baseCommit: f.base,
    });
    assert.equal(injected, true);
    assert.equal(outcome.status, "blocked");
    assert.equal(outcome.reason, "worktree_create_unconfirmed");
    assert.equal(outcome.effectIssued, true);
  } finally {
    fault.mock.restore();
    syncBuiltinESMExports();
  }
  assert.equal(getWorktree(f.capability, target).observation?.head, f.base);
  const removed = removeWorktree(f.capability, {
    isCurrent: () => true,
    ...target,
    expectedHead: f.base,
  });
  assert.equal(removed.status, "completed", JSON.stringify(removed));
});

/**
 * 実作成後の通知喪失とBranch削除失敗を同対象で再入場する。
 * @responsibility 過去のunknownを成功化せず現在状態から終了する。
 * @trace RFD-IT-029
 * @precondition 固定Gitの実処理に限定したProcess代役。
 * @stimulus 作成実行後timeout、Worktree除去後Ref失敗。
 * @observation 返却段階と実Git登録・Ref。
 * @oracle 同IDで再観測・回収、別ID再試行なし。
 * @cleanup Process差替えを必ず復元しfixture回収。
 * @boundary 実Git＋失敗通知代役。実時間timeoutの実証ではない。
 */
test("部分作成とWorktree削除後のBranch失敗は同じ対象で収束する", (t) => {
  const f = fixture(t);
  const id = randomUUID();
  const original = childProcess.spawnSync;
  t.after(() => {
    childProcess.spawnSync = original;
    syncBuiltinESMExports();
  });
  childProcess.spawnSync = ((
    ...args: Parameters<typeof childProcess.spawnSync>
  ) => {
    const result = Reflect.apply(original, childProcess, args);
    if (
      Array.isArray(args[1]) &&
      args[1].includes("add") &&
      args[1].includes("worktree")
    )
      return {
        ...result,
        error: Object.assign(new Error("synthetic timeout"), {
          code: "ETIMEDOUT",
        }),
      };
    return result;
  }) as typeof childProcess.spawnSync;
  syncBuiltinESMExports();
  const created = createWorktree(f.capability, {
    isCurrent: () => true,
    ...workspaceWorktreeTarget(id),
    baseCommit: f.base,
  });
  assert.equal(created.reason, "worktree_git_outcome_unknown");
  assert.equal(created.effectIssued, true);
  assert.equal(created.relativePath, workspaceWorktreeTarget(id).relativePath);
  childProcess.spawnSync = original;
  syncBuiltinESMExports();
  assert.equal(
    getWorktree(f.capability, workspaceWorktreeTarget(id)).observation
      ?.registered,
    true,
  );
  childProcess.spawnSync = ((
    ...args: Parameters<typeof childProcess.spawnSync>
  ) => {
    if (Array.isArray(args[1]) && args[1].includes("update-ref"))
      return {
        pid: 0,
        output: [],
        stdout: "",
        stderr: "synthetic",
        status: 1,
        signal: null,
      };
    return Reflect.apply(original, childProcess, args);
  }) as typeof childProcess.spawnSync;
  syncBuiltinESMExports();
  const disposed = removeWorktree(f.capability, {
    isCurrent: () => true,
    ...workspaceWorktreeTarget(id),
    expectedHead: f.base,
  });
  assert.equal(disposed.reason, "worktree_branch_remove_failed");
  assert.equal(disposed.worktreeRemoved, true);
  assert.equal(disposed.branchRemoved, null);
  childProcess.spawnSync = original;
  syncBuiltinESMExports();
  const middle = getWorktree(f.capability, workspaceWorktreeTarget(id));
  assert.deepEqual(middle.observation, {
    registered: false,
    directoryPresent: false,
    branchHead: f.base,
    head: null,
    locked: false,
    prunable: false,
    dirty: null,
  });
  const retried = removeWorktree(f.capability, {
    isCurrent: () => true,
    ...workspaceWorktreeTarget(id),
    expectedHead: f.base,
  });
  assert.equal(retried.status, "completed", JSON.stringify(retried));
  assert.equal(retried.branchRemoved, true);
});

/**
 * 外部filter設定を拒否し、checkout hookを起動しない。
 * @responsibility 版展開は読取りdiffと別境界として反証する。
 * @trace RFD-IT-029
 * @precondition 無害なmarkerの発火対照。
 * @stimulus post-checkout hookとsmudge設定。
 * @observation markerとAPI結果。
 * @oracle 対照は発火、本番は非発火／要求前拒否。
 * @cleanup fixtureのafter。
 * @boundary 実Gitと合成shell hookのみ。外部通信なし。
 */
test("checkout hookを抑止しclean・smudge・process設定を拒否する", (t) => {
  const f = fixture(t);
  const marker = path.join(f.root, ".crdd", "hook-marker");
  fs.mkdirSync(path.dirname(marker), { recursive: true });
  const hook = path.join(f.root, ".git", "hooks", "post-checkout");
  fs.mkdirSync(path.dirname(hook), { recursive: true });
  fs.writeFileSync(
    hook,
    `#!/bin/sh\nprintf fired > '${marker.replaceAll("\\", "/")}'\n`,
    { mode: 0o755 },
  );
  git(f.root, ["checkout", "main"], true);
  assert.equal(fs.existsSync(marker), true);
  fs.unlinkSync(marker);
  const id = randomUUID();
  assert.equal(
    createWorktree(f.capability, {
      isCurrent: () => true,
      ...workspaceWorktreeTarget(id),
      baseCommit: f.base,
    }).status,
    "completed",
  );
  assert.equal(fs.existsSync(marker), false);
  assert.equal(
    removeWorktree(f.capability, {
      isCurrent: () => true,
      ...workspaceWorktreeTarget(id),
      expectedHead: f.base,
    }).status,
    "completed",
  );
  for (const type of ["clean", "smudge", "process"]) {
    git(f.root, ["config", `filter.synthetic.${type}`, "must-not-execute"]);
    const result = createWorktree(f.capability, {
      isCurrent: () => true,
      ...workspaceWorktreeTarget(randomUUID()),
      baseCommit: f.base,
    });
    assert.equal(result.reason, "worktree_external_filter_unsupported");
    assert.equal(result.effectIssued, false);
    git(f.root, ["config", "--unset", `filter.synthetic.${type}`]);
  }
  // 実checkoutがsmudgeを起動する対照を作り、本番拒否の根拠とする。
  fs.writeFileSync(
    path.join(f.root, ".gitattributes"),
    "source.txt filter=synthetic\n",
  );
  git(f.root, ["add", ".gitattributes"]);
  git(f.root, ["commit", "-m", "attribute"]);
  const current = git(f.root, ["rev-parse", "HEAD"]);
  const filterMarker = path.join(f.root, ".crdd", "filter-marker");
  const script = path.join(f.root, ".crdd", "filter.ts");
  fs.writeFileSync(
    script,
    `import fs from 'node:fs'; fs.writeFileSync(${JSON.stringify(filterMarker)}, 'fired'); process.stdout.write(fs.readFileSync(0));`,
  );
  git(f.root, [
    "config",
    "filter.synthetic.smudge",
    `"${process.execPath.replaceAll("\\", "/")}" "${script.replaceAll("\\", "/")}"`,
  ]);
  const control = path.join(f.root, ".crdd", "control");
  git(f.root, ["worktree", "add", "--detach", control, current]);
  assert.equal(fs.existsSync(filterMarker), true);
  fs.unlinkSync(filterMarker);
  const rejected = createWorktree(f.capability, {
    isCurrent: () => true,
    ...workspaceWorktreeTarget(randomUUID()),
    baseCommit: current,
  });
  assert.equal(rejected.reason, "worktree_external_filter_unsupported");
  assert.equal(rejected.effectIssued, false);
  assert.equal(fs.existsSync(filterMarker), false);
  git(f.root, ["worktree", "remove", "--force", control]);
});

/**
 * 祖先junction／symlinkと既存Branchは衝突として停止する。
 * @responsibility 別Pathへの作成・削除0を実Filesystemで反証する。
 * @trace RFD-IT-029
 * @precondition 自己生成Directory間のlink。
 * @stimulus workspaces祖先差替えと専用Branchだけの残存。
 * @observation blocked、marker、Ref。
 * @oracle link先非変更、既存Branch非変更。
 * @cleanup fixtureのafter。
 * @boundary ローカル合成Filesystemのみ。
 */
test("祖先linkと既存Branchを上書きしない", (t) => {
  const f = fixture(t);
  const id = randomUUID();
  fs.mkdirSync(path.join(f.root, ".crdd"));
  const elsewhere = path.join(f.root, "elsewhere");
  fs.mkdirSync(elsewhere);
  const link = path.join(f.root, ".crdd", "workspaces");
  fs.symlinkSync(
    elsewhere,
    link,
    process.platform === "win32" ? "junction" : "dir",
  );
  const linked = createWorktree(f.capability, {
    isCurrent: () => true,
    ...workspaceWorktreeTarget(id),
    baseCommit: f.base,
  });
  assert.equal(linked.reason, "worktree_path_invalid");
  assert.equal(linked.effectIssued, false);
  assert.deepEqual(fs.readdirSync(elsewhere), []);
  fs.unlinkSync(link);
  git(f.root, ["branch", `crdd/workspace/${id}`, f.base]);
  assert.equal(
    createWorktree(f.capability, {
      isCurrent: () => true,
      ...workspaceWorktreeTarget(id),
      baseCommit: f.base,
    }).reason,
    "worktree_target_exists",
  );
  assert.equal(
    removeWorktree(f.capability, {
      isCurrent: () => true,
      ...workspaceWorktreeTarget(id),
      expectedHead: f.base,
    }).status,
    "completed",
  );
});

/** 同名の未解決間接Refと観測失敗を、明示不存在として扱わない。 @trace RFD-IT-029 */
test("作成前の同名Refは間接参照も衝突とし観測不能も停止する", (t) => {
  const f = fixture(t);
  const target = workspaceWorktreeTarget(randomUUID());
  const name = `refs/heads/${target.branch}`;
  const missing = "refs/heads/missing-destination";
  git(f.root, ["symbolic-ref", name, missing]);
  const collision = createWorktree(f.capability, {
    isCurrent: () => true,
    ...target,
    baseCommit: f.base,
  });
  assert.equal(collision.reason, "worktree_target_exists");
  assert.equal(collision.effectIssued, false);
  assert.equal(fs.existsSync(path.join(f.root, target.relativePath)), false);
  assert.equal(git(f.root, ["symbolic-ref", name]), missing);
  git(f.root, ["symbolic-ref", "--delete", name]);
  const spawn = childProcess.spawnSync;
  const probe = t.mock.method(childProcess, "spawnSync", ((
    ...args: Parameters<typeof spawn>
  ) => {
    const real = Reflect.apply(spawn, childProcess, args);
    if (
      Array.isArray(args[1]) &&
      args[1].includes("show-ref") &&
      args[1].includes("--exists")
    )
      return {
        ...real,
        status: 1,
        stdout: Buffer.alloc(0),
        stderr: Buffer.from("synthetic read error\n"),
      };
    return real;
  }) as typeof spawn);
  syncBuiltinESMExports();
  try {
    const unavailable = createWorktree(f.capability, {
      isCurrent: () => true,
      ...target,
      baseCommit: f.base,
    });
    assert.equal(unavailable.reason, "worktree_ref_unavailable");
    assert.equal(unavailable.effectIssued, false);
    assert.equal(fs.existsSync(path.join(f.root, target.relativePath)), false);
  } finally {
    probe.mock.restore();
    syncBuiltinESMExports();
  }
});

/** 確認済み基準を流用できるのは同一Repository・同一OIDだけ。 @trace RFD-IT-029 */
test("Worktree作成は別OIDや別Repositoryの確認済み基準を使わない", (t) => {
  const f = fixture(t);
  const target = workspaceWorktreeTarget(randomUUID());
  const checked = readWorktreeCreationSource(f.capability, "main").observedBase;
  assert.ok(checked);
  git(f.root, ["config", "filter.fixture.smudge", "unused-fixture-filter"]);
  const stale = createWorktree(f.capability, {
    isCurrent: () => true,
    ...target,
    baseCommit: f.base,
    observedBase: checked,
  });
  assert.equal(stale.reason, "worktree_external_filter_unsupported");
  assert.equal(stale.effectIssued, false);
  git(f.root, ["config", "--unset", "filter.fixture.smudge"]);
  const tree = git(f.root, ["rev-parse", "HEAD^{tree}"]);
  const otherCommit = git(f.root, [
    "commit-tree",
    tree,
    "-p",
    f.base,
    "-m",
    "different commit",
  ]);
  const another = fixture(t);
  // 同じCommitが別Repositoryでも読める状態を作り、単なるObject欠測で落ちない反証にする。
  const object = path.join(
    ".git",
    "objects",
    f.base.slice(0, 2),
    f.base.slice(2),
  );
  const destination = path.join(another.root, object);
  if (!fs.existsSync(destination)) {
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.copyFileSync(
      path.join(f.root, object),
      destination,
      fs.constants.COPYFILE_EXCL,
    );
  }
  assert.equal(
    git(another.root, ["rev-parse", "--verify", `${f.base}^{commit}`]),
    f.base,
  );
  for (const result of [
    createWorktree(f.capability, {
      isCurrent: () => true,
      ...target,
      baseCommit: tree,
    }),
    createWorktree(f.capability, {
      isCurrent: () => true,
      ...target,
      baseCommit: otherCommit,
      observedBase: checked,
    }),
    createWorktree(another.capability, {
      isCurrent: () => true,
      ...target,
      baseCommit: f.base,
      observedBase: checked,
    }),
  ]) {
    assert.equal(result.reason, "worktree_commit_invalid");
    assert.equal(result.effectIssued, false);
  }
  git(f.root, ["update-ref", "refs/heads/bad-target", f.base]);
  const refFile = path.join(f.root, ".git", "refs", "heads", "bad-target");
  fs.writeFileSync(refFile, `${tree}\n`);
  assert.equal(
    readWorktreeCreationSource(f.capability, "bad-target").observedBase,
    null,
  );
});

/**
 * gitlink付き作成と、廃棄時のgitlink・ignored・直前変更の境界を確認する。
 * @responsibility 同時刺激で隠れる拒否条件を独立Oracleにする。
 * @trace RFD-IT-029
 * @precondition 各刺激前は条件外のclean状態。
 * @stimulus gitlink Baseから作成し、空と内容ありのgitlink先、ignored一件、二観測間の変更を廃棄へ渡す。
 * @observation Effect発行、remove要求数、元内容とRef。
 * @oracle 空のgitlink先は通常廃棄、実内容のあるgitlink先と既存の停止条件ではremove要求0。
 * @cleanup Process差替え復元、自己生成fixture回収。
 * @boundary 実Gitと二観測間の変更を発生させる代役。
 */
test("空のgitlink先は廃棄でき、内容・ignored・直前変更の保護は残る", (t) => {
  const f = fixture(t);
  const moduleTarget = workspaceWorktreeTarget(randomUUID());
  git(f.root, [
    "update-index",
    "--add",
    "--cacheinfo",
    `160000,${f.base},module`,
  ]);
  git(f.root, ["commit", "-m", "gitlink base"]);
  const gitlinkBase = git(f.root, ["rev-parse", "HEAD"]);
  const created = createWorktree(f.capability, {
    isCurrent: () => true,
    ...moduleTarget,
    baseCommit: gitlinkBase,
  });
  assert.equal(created.status, "completed", JSON.stringify(created));
  assert.equal(created.observation?.head, gitlinkBase);
  const module = path.join(f.root, moduleTarget.relativePath, "module");
  fs.mkdirSync(module, { recursive: true });
  const content = path.join(module, "local.txt");
  fs.writeFileSync(content, "keep local content\n");
  const rejectedModuleDiscard = removeWorktree(f.capability, {
    isCurrent: () => true,
    ...moduleTarget,
    expectedHead: gitlinkBase,
    discardChanges: true,
  });
  assert.equal(
    rejectedModuleDiscard.reason,
    "worktree_nested_repository_unsupported",
  );
  assert.equal(rejectedModuleDiscard.effectIssued, false);
  assert.equal(fs.readFileSync(content, "utf8"), "keep local content\n");
  fs.unlinkSync(content);
  const admin = git(path.dirname(module), ["rev-parse", "--absolute-git-dir"]);
  const modules = path.join(admin, "modules");
  fs.mkdirSync(modules);
  git(path.dirname(module), ["update-index", "--force-remove", "module"]);
  const rejectedAdmin = removeWorktree(f.capability, {
    isCurrent: () => true,
    ...moduleTarget,
    expectedHead: gitlinkBase,
    discardChanges: true,
  });
  assert.equal(rejectedAdmin.reason, "worktree_nested_repository_unsupported");
  assert.equal(rejectedAdmin.effectIssued, false);
  assert.equal(fs.existsSync(modules), true);
  git(path.dirname(module), [
    "update-index",
    "--add",
    "--cacheinfo",
    `160000,${f.base},module`,
  ]);
  fs.rmdirSync(modules);
  const realpath = fs.realpathSync.native;
  const unavailable = t.mock.method(fs.realpathSync, "native", ((
    ...args: Parameters<typeof realpath>
  ) => {
    if (args[0] === module)
      throw Object.assign(new Error("synthetic missing during realpath"), {
        code: "ENOENT",
      });
    return Reflect.apply(realpath, fs.realpathSync, args);
  }) as typeof realpath);
  try {
    const refusedUnknown = removeWorktree(f.capability, {
      isCurrent: () => true,
      ...moduleTarget,
      expectedHead: gitlinkBase,
      discardChanges: true,
    });
    assert.equal(refusedUnknown.status, "blocked");
    assert.equal(refusedUnknown.effectIssued, false);
    assert.equal(fs.existsSync(module), true);
  } finally {
    unavailable.mock.restore();
  }
  const disposedModule = removeWorktree(f.capability, {
    isCurrent: () => true,
    ...moduleTarget,
    expectedHead: gitlinkBase,
  });
  assert.equal(
    disposedModule.status,
    "completed",
    JSON.stringify(disposedModule),
  );
  assert.equal(disposedModule.worktreeRemoved, true);
  assert.equal(disposedModule.branchRemoved, true);
  assert.equal(fs.existsSync(module), false);
  const absentId = randomUUID();
  const absentTarget = workspaceWorktreeTarget(absentId);
  assert.equal(
    createWorktree(f.capability, {
      isCurrent: () => true,
      ...absentTarget,
      baseCommit: gitlinkBase,
    }).status,
    "completed",
  );
  const absentPath = path.join(f.target(absentId), "module");
  if (fs.existsSync(absentPath)) fs.rmdirSync(absentPath);
  const refusedAbsent = removeWorktree(f.capability, {
    isCurrent: () => true,
    ...absentTarget,
    expectedHead: gitlinkBase,
  });
  assert.equal(refusedAbsent.reason, "worktree_changes_not_discarded");
  assert.equal(refusedAbsent.effectIssued, false);
  const disposedAbsent = removeWorktree(f.capability, {
    isCurrent: () => true,
    ...absentTarget,
    expectedHead: gitlinkBase,
    discardChanges: true,
  });
  assert.equal(
    disposedAbsent.status,
    "completed",
    JSON.stringify(disposedAbsent),
  );
  const id = randomUUID();
  assert.equal(
    createWorktree(f.capability, {
      isCurrent: () => true,
      ...workspaceWorktreeTarget(id),
      baseCommit: f.base,
    }).status,
    "completed",
  );
  const ignored = path.join(f.target(id), "ignored.txt");
  fs.writeFileSync(ignored, "keep until explicit discard\n");
  const refused = removeWorktree(f.capability, {
    isCurrent: () => true,
    ...workspaceWorktreeTarget(id),
    expectedHead: f.base,
  });
  assert.equal(refused.reason, "worktree_changes_not_discarded");
  assert.equal(refused.effectIssued, false);
  assert.equal(
    fs.readFileSync(ignored, "utf8"),
    "keep until explicit discard\n",
  );
  fs.unlinkSync(ignored);
  const original = childProcess.spawnSync;
  let statusCount = 0;
  let removes = 0;
  t.after(() => {
    childProcess.spawnSync = original;
    syncBuiltinESMExports();
  });
  childProcess.spawnSync = ((
    ...args: Parameters<typeof childProcess.spawnSync>
  ) => {
    if (Array.isArray(args[1]) && args[1].includes("remove")) removes++;
    const result = Reflect.apply(original, childProcess, args);
    if (
      Array.isArray(args[1]) &&
      args[1].includes("status") &&
      ++statusCount === 1
    )
      fs.writeFileSync(ignored, "late ignored\n");
    return result;
  }) as typeof childProcess.spawnSync;
  syncBuiltinESMExports();
  const late = removeWorktree(f.capability, {
    isCurrent: () => true,
    ...workspaceWorktreeTarget(id),
    expectedHead: f.base,
  });
  childProcess.spawnSync = original;
  syncBuiltinESMExports();
  assert.equal(statusCount, 2);
  assert.equal(removes, 0);
  assert.equal(late.reason, "worktree_changes_not_discarded");
  assert.equal(late.effectIssued, false);
  assert.equal(fs.readFileSync(ignored, "utf8"), "late ignored\n");
  assert.equal(
    getWorktree(f.capability, workspaceWorktreeTarget(id)).observation
      ?.registered,
    true,
  );
  assert.equal(
    removeWorktree(f.capability, {
      isCurrent: () => true,
      ...workspaceWorktreeTarget(id),
      expectedHead: f.base,
      discardChanges: true,
    }).status,
    "completed",
  );
});

function workspaceWorktreeTarget(workspaceId: string) {
  return {
    relativePath: `.crdd/workspaces/${workspaceId}/worktree`,
    branch: `crdd/workspace/${workspaceId}`,
  };
}

/**
 * 用途名を持たない対象でMain／Linkedを同じ入口から観測する。
 * @responsibility Path／Branch選択が利用側にあり、Mainを削除しないことを確認する。
 * @trace RFD-IT-029
 * @precondition 自己生成Repository。
 * @stimulus Main取得、任意の技術名でLinked生成・取得・削除。
 * @observation 実HEAD・Branch・登録・親Directory。
 * @oracle 同じ入口で対象が一致し、共有HEADと既存親は不変。
 * @cleanup fixture afterで今回領域だけを回収。
 * @boundary ローカル実Gitのみ。
 */
test("Worktreeは用途名なしのPathとBranchでMain／Linkedを共通観測する", (t) => {
  const f = fixture(t);
  const main = getWorktree(f.capability);
  assert.equal(main.status, "completed", main.reason);
  assert.equal(main.relativePath, ".");
  assert.equal(main.branch, "main");
  assert.equal(main.observation?.head, f.base);
  for (const branch of [
    "bad..name",
    "bad.lock",
    "bad//child",
    "bad/",
    "bad.",
    "bad/.child",
  ]) {
    assert.equal(
      getWorktree(
        f.capability,
        { relativePath: ".crdd/missing", branch },
        "target",
      ).status,
      "blocked",
      branch,
    );
  }
  const target = {
    relativePath: `.crdd/technical/${randomUUID()}/tree`,
    branch: `synthetic/${randomUUID()}`,
  };
  fs.mkdirSync(path.dirname(path.join(f.root, target.relativePath)), {
    recursive: true,
  });
  const created = createWorktree(f.capability, {
    isCurrent: () => true,
    ...target,
    baseCommit: f.base,
  });
  assert.equal(created.status, "completed", created.reason);
  const linked = getRepository(path.join(f.root, target.relativePath));
  assert.equal(linked.status, "completed");
  if (linked.status !== "completed") throw Error("linked_unavailable");
  const current = getWorktree(linked.capability);
  assert.equal(current.status, "completed", current.reason);
  assert.equal(current.relativePath, target.relativePath);
  assert.equal(current.branch, target.branch);
  assert.equal(current.observation?.head, f.base);
  const untracked = path.join(f.root, target.relativePath, "untracked.txt");
  fs.writeFileSync(untracked, "synthetic untracked change\n");
  try {
    const observed = getWorktree(f.capability, target, "target");
    assert.equal(observed.status, "completed", observed.reason);
    assert.equal(observed.observation?.dirty, null);
    assert.equal(observed.observation?.head, f.base);
    assert.equal(observed.observation?.branchHead, f.base);
    assert.equal(getWorktree(f.capability, target).observation?.dirty, true);
    const ref = `refs/heads/${target.branch}`;
    git(f.root, ["symbolic-ref", ref, "refs/heads/main"]);
    try {
      assert.equal(
        getWorktree(f.capability, target, "target").reason,
        "worktree_branch_not_direct",
      );
      git(f.root, ["symbolic-ref", ref, "refs/heads/not-created"]);
      assert.equal(
        getWorktree(f.capability, target, "target").reason,
        "worktree_branch_not_direct",
      );
    } finally {
      git(f.root, ["update-ref", "--no-deref", ref, f.base]);
    }
  } finally {
    fs.unlinkSync(untracked);
  }
  const mainRemoval = removeWorktree(f.capability, {
    isCurrent: () => true,
    relativePath: ".",
    branch: "main",
    expectedHead: f.base,
  });
  assert.equal(mainRemoval.status, "blocked");
  assert.equal(mainRemoval.effectIssued, false);
  const removed = removeWorktree(linked.capability, {
    isCurrent: () => true,
    ...target,
    expectedHead: f.base,
  });
  assert.equal(removed.status, "completed", removed.reason);
  assert.equal(removed.parentDirectoryRetained, true);
  assert.equal(
    fs
      .lstatSync(path.dirname(path.join(f.root, target.relativePath)))
      .isDirectory(),
    true,
  );
  assert.equal(git(f.root, ["rev-parse", "HEAD"]), f.base);
});

/**
 * Main外の正規Linkedと未CommitのMainを実体から区別する。
 * @responsibility 相対Pathの見かけや全0HEADを実Commitへ昇格しない。
 * @trace RFD-IT-029
 * @precondition 新品試験Rootと正規Git登録。
 * @stimulus Main兄弟のLinked取得、未Commit Repository取得。
 * @observation 同じRepositoryのHEADとnullable head。
 * @oracle Linkedを正常観測し、未Commitはnull。
 * @cleanup 今回作成したexact Rootだけ回収する。
 * @boundary 非AI・非Dockerの実Git。
 */
test("getWorktreeはMain外の正規Linkedと未Commitを原本から観測する", (t) => {
  const f = fixture(t);
  const siblingArea = createRepositoryTestDirectory("worktree-linked-");
  t.after(siblingArea.cleanup);
  const sibling = path.join(siblingArea.path, "linked");
  git(f.root, ["worktree", "add", "--detach", sibling, f.base]);
  const linked = getRepository(sibling);
  assert.equal(linked.status, "completed");
  if (linked.status !== "completed") throw Error("linked_missing");
  const observed = getWorktree(linked.capability);
  assert.equal(observed.status, "completed", observed.reason);
  assert.equal(observed.observation?.head, f.base);
  const unbornArea = createRepositoryTestDirectory("worktree-unborn-");
  t.after(unbornArea.cleanup);
  const unborn = unbornArea.path;
  git(unborn, ["init", "--initial-branch=main", "--template="]);
  const root = getRepository(unborn);
  assert.equal(root.status, "completed");
  if (root.status !== "completed") throw Error("unborn_root_missing");
  const empty = getWorktree(root.capability);
  assert.equal(empty.status, "completed", empty.reason);
  assert.equal(empty.observation?.head, null);
  assert.equal(empty.observation?.branchHead, null);
});

/** Gitが長い競合一覧を追記しても、元のマージ競合を分類する。 @trace RFD-IT-029 */
test("MERGE_MSGの競合一覧が16 KiBを超えてもGitの競合を識別する", (t) => {
  const f = fixture(t);
  const files = Array.from(
    { length: 240 },
    (_, index) => `conflict-${index}-${"c".repeat(70)}.txt`,
  );
  const commit = (root: string, content: string) => {
    for (const file of files)
      fs.writeFileSync(path.join(root, file), `${content}\n`);
    git(root, ["add", "--", "conflict-*.txt"]);
    git(root, ["commit", "-m", content]);
    return git(root, ["rev-parse", "HEAD"]);
  };
  const base = commit(f.root, "base for conflict");
  const workspaceId = randomUUID();
  const target = workspaceWorktreeTarget(workspaceId);
  const created = createWorktree(f.capability, {
    isCurrent: () => true,
    ...target,
    baseCommit: base,
  });
  assert.equal(created.status, "completed", created.reason);
  const sourceCommit = commit(
    path.join(f.root, target.relativePath),
    "source conflict",
  );
  const expectedHead = commit(f.root, "primary conflict");
  const outcome = mergeIntoDirect(
    f.capability,
    workspaceId,
    sourceCommit,
    () => true,
  );
  assert.deepEqual(outcome, {
    status: "blocked",
    reason: "commit_merge_conflict",
  });
  assert.ok(fs.statSync(path.join(f.root, ".git", "MERGE_MSG")).size > 16_384);
  assert.equal(git(f.root, ["rev-parse", "HEAD"]), expectedHead);
  assert.equal(git(f.root, ["rev-parse", "MERGE_HEAD"]), sourceCommit);
});

/** 競合解消は別のマージを発行せず、既存のステージとコミットで確定する。 @trace RFD-IT-029 */
test("通常のステージとコミットでDirectのマージ競合を解消する", (t) => {
  const f = fixture(t);
  const workspaceId = randomUUID();
  const target = workspaceWorktreeTarget(workspaceId);
  const created = createWorktree(f.capability, {
    isCurrent: () => true,
    ...target,
    baseCommit: f.base,
  });
  assert.equal(created.status, "completed", created.reason);
  const commitBranch = (root: string, content: string) => {
    fs.writeFileSync(path.join(root, "source.txt"), `${content}\n`);
    git(root, ["add", "--", "source.txt"]);
    git(root, ["commit", "-m", content]);
    return git(root, ["rev-parse", "HEAD"]);
  };
  const sourceCommit = commitBranch(
    path.join(f.root, target.relativePath),
    "source",
  );
  const expectedHead = commitBranch(f.root, "target");
  const merge = () =>
    mergeIntoDirect(f.capability, workspaceId, sourceCommit, () => true);
  assert.deepEqual(merge(), {
    status: "blocked",
    reason: "commit_merge_conflict",
  });
  assert.equal(observeWorkspaceMerge(f.capability).status, "in_progress");
  assert.equal(git(f.root, ["rev-parse", "MERGE_HEAD"]), sourceCommit);
  assert.match(git(f.root, ["ls-files", "--unmerged"]), /\tsource\.txt/u);
  assert.equal(readyPlacement(f.root, "direct"), null);
  const placement = readyPlacement(f.root, "direct", "standalone_task");
  assert.ok(placement);
  assert.deepEqual(placement.mergeConflictPaths, ["source.txt"]);
  assert.equal(placement.canStillAdmit(), true);
  assert.equal(placement.canStillLaunch(), true);
  fs.writeFileSync(path.join(f.root, "source.txt"), "resolved\n");
  const staged = stagePaths(
    f.capability,
    { paths: ["source.txt"] },
    { authorize: () => true, containsSecret: () => false },
  );
  assert.equal(staged.status, "completed", staged.reason);
  assert.equal(git(f.root, ["ls-files", "--unmerged"]), "");
  assert.equal(placement.canStillAdmit(), false);
  assert.equal(placement.canStillLaunch(), false);
  assert.equal(readyPlacement(f.root, "direct", "standalone_task"), null);
  const commit = commitChanges(
    f.capability,
    { message: "resolve merge" },
    () => true,
  );
  assert.equal(commit.status, "completed", commit.reason);
  assert.equal(
    git(f.root, ["show", "-s", "--format=%P"]),
    `${expectedHead} ${sourceCommit}`,
  );
  assert.equal(git(f.root, ["show", "HEAD:source.txt"]), "resolved");
  assert.equal(observeWorkspaceMerge(f.capability).status, "clear");
  const resolvedHead = git(f.root, ["rev-parse", "HEAD"]);
  assert.deepEqual(merge(), {
    status: "already_integrated",
    head: resolvedHead,
  });
  assert.equal(git(f.root, ["rev-parse", "HEAD"]), resolvedHead);
});

/** 隔離先固有の競合を直接観測し、親の状態やObjective受付と混同しない。 @trace RFD-IT-029 */
test("Isolationの競合はその作業領域の単発Taskだけに見える", (t) => {
  const f = fixture(t);
  const workspaceId = randomUUID();
  const target = workspaceWorktreeTarget(workspaceId);
  const isolated = path.join(f.root, target.relativePath);
  const created = createWorktree(f.capability, {
    isCurrent: () => true,
    ...target,
    baseCommit: f.base,
  });
  assert.equal(created.status, "completed", created.reason);
  for (const [directory, text] of [
    [f.root, "primary"],
    [isolated, "isolated"],
  ] as const) {
    fs.writeFileSync(path.join(directory, "source.txt"), `${text}\n`);
    git(directory, ["add", "--", "source.txt"]);
    git(directory, ["commit", "-m", text]);
  }
  const primary = git(f.root, ["rev-parse", "HEAD"]);
  assert.throws(() => git(isolated, ["merge", "--no-edit", primary]), {
    status: 1,
  });
  assert.equal(readyPlacement(f.root, "direct")?.mergeConflictPaths, null);
  assert.equal(readyPlacement(f.root, workspaceId), null);
  const placement = readyPlacement(f.root, workspaceId, "standalone_task");
  assert.ok(placement);
  assert.deepEqual(placement.mergeConflictPaths, ["source.txt"]);
  assert.equal(placement.canStillLaunch(), true);
  fs.writeFileSync(path.join(isolated, "source.txt"), "resolved\n");
  assert.equal(
    stagePaths(
      f.capability,
      { workspaceId, paths: ["source.txt"] },
      { authorize: () => true, containsSecret: () => false },
    ).status,
    "completed",
  );
  assert.equal(placement.canStillLaunch(), false);
  const committed = commitChanges(
    f.capability,
    {
      workspaceId,
      message: "resolve merge",
    },
    () => true,
  );
  assert.equal(committed.status, "completed", committed.reason);
  assert.equal(readyPlacement(f.root, workspaceId)?.mergeConflictPaths, null);
  assert.equal(git(f.root, ["rev-parse", "HEAD"]), primary);
});

/** 明示した確定Commitと正本だけを変更し、直前の不一致・認可喪失では書き込まない。 @trace RFD-IT-029 */
test("通常のWorkspaceマージは正本と取込元を照合し、別対象や不明な処置を発行しない", (t) => {
  const f = fixture(t);
  const workspaceId = randomUUID();
  const target = workspaceWorktreeTarget(workspaceId);
  const created = createWorktree(f.capability, {
    isCurrent: () => true,
    ...target,
    baseCommit: f.base,
  });
  assert.equal(created.status, "completed", created.reason);
  const tree = path.join(f.root, target.relativePath);
  const source = path.join(tree, "source.txt");
  fs.writeFileSync(source, "ordinary commit\n");
  git(tree, ["add", "--", "source.txt"]);
  git(tree, ["commit", "-m", "ordinary staged work"]);
  const sourceCommit = git(tree, ["rev-parse", "HEAD"]);
  fs.writeFileSync(source, "unstaged must stay out\n");
  const merge = (commit = sourceCommit, authorize = () => true) =>
    mergeIntoDirect(f.capability, workspaceId, commit, authorize);
  const mainIndex = path.join(f.root, ".git", "index");
  const initialIndex = fs.readFileSync(mainIndex);
  git(f.root, ["branch", "same-head", f.base]);
  const sourceTree = git(f.root, ["rev-parse", `${f.base}^{tree}`]);
  const unrelated = git(f.root, [
    "commit-tree",
    sourceTree,
    "-p",
    f.base,
    "-m",
    "other source",
  ]);
  const original = childProcess.spawnSync;
  let mergeCommands = 0;
  let switchDuringObservation = false;
  let didSwitch = false;
  const observed = t.mock.method(
    childProcess,
    "spawnSync",
    (...args: Parameters<typeof original>) => {
      const argv = args[1];
      if (Array.isArray(argv)) {
        if (argv.includes("merge")) mergeCommands++;
        if (
          switchDuringObservation &&
          !didSwitch &&
          argv.includes("worktree") &&
          argv.includes("list")
        ) {
          didSwitch = true;
          git(f.root, ["symbolic-ref", "HEAD", "refs/heads/same-head"]);
        }
      }
      return Reflect.apply(original, childProcess, args);
    },
  );
  syncBuiltinESMExports();
  try {
    assert.deepEqual(merge(unrelated), {
      status: "blocked",
      reason: "commit_merge_source_changed",
    });
    git(f.root, ["config", "merge.example.driver", "not-used"]);
    assert.deepEqual(merge(), {
      status: "blocked",
      reason: "commit_merge_driver_unsupported",
    });
    git(f.root, ["config", "--unset", "merge.example.driver"]);
    git(f.root, ["pack-refs", "--all", "--prune"]);
    assert.deepEqual(readPrimaryMergeTarget(f.capability), {
      targetBranch: "main",
      expectedTargetHead: f.base,
    });
    assert.equal(
      getWorktree(f.capability, target, "target").observation?.branchHead,
      sourceCommit,
    );
    let checks = 0;
    assert.deepEqual(
      merge(sourceCommit, () => ++checks === 1),
      {
        status: "blocked",
        reason: "not_authorized",
      },
    );
    assert.equal(checks, 2);

    switchDuringObservation = true;
    assert.deepEqual(merge(), {
      status: "blocked",
      reason: "commit_merge_target_changed",
    });
    assert.equal(didSwitch, true);
    git(f.root, ["symbolic-ref", "HEAD", "refs/heads/main"]);

    const reservedBranch = "crdd/workspace/reserved-fixture";
    git(f.root, ["branch", reservedBranch, f.base]);
    git(f.root, ["symbolic-ref", "HEAD", `refs/heads/${reservedBranch}`]);
    assert.deepEqual(merge(), {
      status: "unconfirmed",
      reason: "commit_merge_outcome_unknown",
    });
    git(f.root, ["symbolic-ref", "HEAD", "refs/heads/main"]);

    assert.equal(mergeCommands, 0);
    assert.equal(git(f.root, ["rev-parse", "HEAD"]), f.base);
    assert.deepEqual(fs.readFileSync(mainIndex), initialIndex);
  } finally {
    observed.mock.restore();
    syncBuiltinESMExports();
  }

  git(f.root, ["commit", "--allow-empty", "-m", "diverged target"]);
  const primaryHead = git(f.root, ["rev-parse", "HEAD"]);
  git(f.root, [
    "merge",
    "--no-ff",
    "--no-commit",
    "-m",
    "foreign merge",
    sourceCommit,
  ]);
  assert.deepEqual(merge(), {
    status: "blocked",
    reason: "commit_merge_in_progress",
  });
  assert.equal(git(f.root, ["rev-parse", "HEAD"]), primaryHead);
  assert.equal(git(f.root, ["rev-parse", "MERGE_HEAD"]), sourceCommit);
  git(f.root, ["merge", "--abort"]);

  const merged = merge();
  assert.equal(merged.status, "merged", JSON.stringify(merged));
  assert.equal(
    git(f.root, ["rev-list", "--parents", "-1", "HEAD"]),
    `${merged.head} ${primaryHead} ${sourceCommit}`,
  );
  assert.equal(git(f.root, ["show", "HEAD:source.txt"]), "ordinary commit");
  assert.equal(fs.readFileSync(source, "utf8"), "unstaged must stay out\n");
  assert.deepEqual(merge(), {
    status: "already_integrated",
    head: merged.head,
  });
  git(f.root, ["commit", "--allow-empty", "-m", "advance target"]);
  const advanced = git(f.root, ["rev-parse", "HEAD"]);
  assert.deepEqual(merge(), { status: "already_integrated", head: advanced });
  assert.equal(git(f.root, ["rev-parse", "HEAD"]), advanced);
});

/** Linked Worktreeを正本の代用にせず、両方のHEADとIndexを保持する。 @trace RFD-IT-029 */
test("WorkspaceマージはLinkedを正本として扱わない", (t) => {
  const f = fixture(t);
  const workspaceId = randomUUID();
  const worktree = workspaceWorktreeTarget(workspaceId);
  const created = createWorktree(f.capability, {
    isCurrent: () => true,
    ...worktree,
    baseCommit: f.base,
  });
  assert.equal(created.status, "completed", created.reason);
  const linkedRoot = path.join(f.root, worktree.relativePath);
  const linked = getRepository(linkedRoot);
  assert.ok(linked.capability);
  const mainIndex = fs.readFileSync(path.join(f.root, ".git", "index"));
  assert.deepEqual(
    mergeIntoDirect(linked.capability, workspaceId, f.base, () => true),
    { status: "unconfirmed", reason: "commit_merge_outcome_unknown" },
  );
  assert.equal(git(f.root, ["rev-parse", "HEAD"]), f.base);
  assert.equal(git(linkedRoot, ["rev-parse", "HEAD"]), f.base);
  assert.deepEqual(
    fs.readFileSync(path.join(f.root, ".git", "index")),
    mainIndex,
  );
});
