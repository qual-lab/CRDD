/**
 * 取り出し役が、保存済みの開始者と現在の本人を照合して起動の可否を決めることを確認する。
 * @responsibility 単体は現在のGitメールを読めることとリポジトリの一致だけで許可し（開始者のメールとの一致は求めない）、
 * 共有の開始者は失効、Git設定を読めない・メールが未設定や形式不正・対象を確認できない場合は判定不能とする。
 * 共有の対象を観測できない場合は失効にせず、単体の開始者を共有の主体に読み替えない。
 * @trace PRL-IT-005
 * @level IT
 * @boundary 実Gitの設定と実Manifestを読む。先頭の評価は代役で、保存・Provider・Dockerは使わない。
 */
import { fixtureGitEnv } from "../support/fixture-git.ts";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test, { type TestContext } from "node:test";
import type { FilesystemStoreRoot } from "@qual-lab/crdd-access-management";
import type {
  WorkspaceEvaluation,
  WorkspaceRequesterAuthority,
  WorkspaceRequesterUnit,
} from "@qual-lab/crdd-coordinator";
import {
  createLocalPrincipalId,
  type WorkRequester,
} from "@qual-lab/crdd-execution-model";
import { getRepository } from "@qual-lab/crdd-version-control";
import { createRepositoryTestDirectory } from "../support/repository-test-directory.ts";
import {
  createWorkDispatcher,
  type WorkDispatchDependencies,
  type WorkDispatchSource,
} from "../../src/service/dispatch.ts";

type Evaluate = Awaited<
  ReturnType<NonNullable<WorkDispatchDependencies["evaluate"]>>
>;

const repositoryId = "repository.fixture";
const email = "test@example.invalid";

function git(root: string, ...args: string[]) {
  execFileSync("git", ["-C", root, ...args], {
    env: fixtureGitEnv(root, args),
    windowsHide: true,
    stdio: "pipe",
  });
}

function prepareRepository(t: TestContext) {
  const { path: created, cleanup } = createRepositoryTestDirectory(
    "work-dispatch-local-",
  );
  t.after(cleanup);
  const root = fs.realpathSync.native(created);
  git(root, "init", "--quiet", "--template=");
  git(root, "config", "user.email", email);
  fs.mkdirSync(path.join(root, ".git", "info"), { recursive: true });
  fs.writeFileSync(path.join(root, ".git", "info", "exclude"), "# fixture\n");
  const config = path.join(root, ".crdd", "config");
  fs.mkdirSync(config, { recursive: true });
  fs.writeFileSync(
    path.join(config, "repository-manifest.json"),
    JSON.stringify({
      projectId: "project.fixture",
      repositoryId,
      repositoryRole: "development",
    }),
  );
  const repository = getRepository(root);
  assert.equal(repository.status, "completed");
  return { root, repository: repository.capability };
}

/** 代役の評価から開始者の判定だけを呼び、結果を返して待機で止める。 */
async function judge(
  t: TestContext,
  root: string,
  repository: ReturnType<typeof prepareRepository>["repository"],
  requester: WorkRequester,
  shared = false,
  unit: WorkspaceRequesterUnit = { kind: "task", taskId: "task.fixture" },
) {
  let observed: WorkspaceRequesterAuthority | undefined;
  let resolveJudged!: () => void;
  const judged = new Promise<void>((resolve) => {
    resolveJudged = resolve;
  });
  const dispatcher = createWorkDispatcher({
    evaluate: async () =>
      (async (
        _reader: unknown,
        _environment: unknown,
        _workspaceId: string,
        signal: AbortSignal,
        authorize: (
          requester: WorkRequester,
          signal: AbortSignal,
          unit: WorkspaceRequesterUnit,
        ) => WorkspaceRequesterAuthority | Promise<WorkspaceRequesterAuthority>,
      ) => {
        try {
          observed = await authorize(requester, signal, unit);
          if (observed.status === "allowed") await observed.release?.();
        } finally {
          resolveJudged();
        }
        return {
          status: "waiting",
          reason: "workspace_busy",
        } as unknown as WorkspaceEvaluation;
      }) as unknown as Evaluate,
    createExecutionScope: () => assert.fail("scope_created"),
  });
  t.after(() => dispatcher.close());
  const source: WorkDispatchSource = shared
    ? { kind: "shared", root: Object.freeze({}) as FilesystemStoreRoot }
    : { kind: "local", repository };
  assert.equal(
    dispatcher.wake({
      repositoryId,
      directory: root,
      workspaceId: "direct",
      source,
    }),
    true,
  );
  await judged;
  await dispatcher.close();
  return observed;
}

/**
 * 利用者全体のGit設定（HOME・XDG配下）を読ませない間だけfnを実行する。
 * GitはGIT_以外の環境から利用者の設定を探すため、試験の間だけ空の場所を指す。
 */
async function withoutUserGitConfiguration<T>(
  home: string,
  fn: () => T | Promise<T>,
): Promise<T> {
  const keys = ["HOME", "USERPROFILE", "XDG_CONFIG_HOME"] as const;
  const saved = keys.map((key) => [key, process.env[key]] as const);
  for (const key of keys) process.env[key] = home;
  try {
    return await fn();
  } finally {
    for (const [key, value] of saved)
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
  }
}

const localRequester = (address: string): WorkRequester => {
  const principalId = createLocalPrincipalId(address);
  assert.ok(principalId);
  return { kind: "local", principalId };
};

test("現在のGitメールを読めてリポジトリが一致すれば、開始者の名義のまま起動を許可する", async (t) => {
  const { root, repository } = prepareRepository(t);
  const result = await judge(t, root, repository, localRequester(email));
  assert.equal(result?.status, "allowed");
  assert.ok(result?.status === "allowed");
  assert.equal(result.access.principalId, localRequester(email).principalId);
  assert.equal(result.access.root.directory, root);
  assert.equal(result.confirmPrincipal?.(), true);
  // 引渡し直前の確認もメールを読めることだけを見る。別のメールでも本人一致は求めない。
  git(root, "config", "user.email", "other@example.invalid");
  assert.equal(result.confirmPrincipal?.(), true);
  // メールを読めない（未設定）なら判定不能にする。
  git(root, "config", "--unset", "user.email");
  assert.equal(
    await withoutUserGitConfiguration(root, () => result.confirmPrincipal?.()),
    "unknown",
  );
});

test("保存I/Oの各段の確認は実体の識別だけを見て、差替えを検出し、引渡し直前は全体を確認し直す", async (t) => {
  const { root, repository } = prepareRepository(t);
  const result = await judge(t, root, repository, localRequester(email));
  assert.ok(result?.status === "allowed");
  assert.equal(result.access.revalidate(), true);
  assert.equal(result.confirmPrincipal?.(), true);
  // Git設定の破損は各段の軽い確認では見ず、引渡し直前の確認で止める。
  const config = path.join(root, ".git", "config");
  const original = fs.readFileSync(config);
  fs.appendFileSync(config, "\n[broken\n");
  assert.equal(result.access.revalidate(), true);
  // 本人を読めないだけなら失効にせず、判定不能として返す。
  assert.equal(result.confirmPrincipal?.(), "unknown");
  fs.writeFileSync(config, original);
  assert.equal(result.confirmPrincipal?.(), true);
  // `.git` を別の実体へ差し替えると、各段の確認で止める。
  fs.renameSync(path.join(root, ".git"), path.join(root, ".git-moved"));
  fs.cpSync(path.join(root, ".git-moved"), path.join(root, ".git"), {
    recursive: true,
  });
  assert.equal(result.access.revalidate(), false);
  // Manifestの変更も各段の確認で止める。
  fs.rmSync(path.join(root, ".git"), { recursive: true, force: true });
  fs.renameSync(path.join(root, ".git-moved"), path.join(root, ".git"));
  assert.equal(result.access.revalidate(), true);
  const manifest = path.join(
    root,
    ".crdd",
    "config",
    "repository-manifest.json",
  );
  fs.writeFileSync(
    manifest,
    fs.readFileSync(manifest, "utf8").replace('"development"', '"replaced"'),
  );
  assert.equal(result.access.revalidate(), false);
  // 本人は一致していても対象を確認できない場合は、失効ではなく判定不能にする。
  assert.equal(result.confirmPrincipal?.(), "unknown");
});

test("Gitメールが変わった後も、保存済みの開始者の名義で起動を許可する", async (t) => {
  const { root, repository } = prepareRepository(t);
  git(root, "config", "user.email", "other@example.invalid");
  const result = await judge(t, root, repository, localRequester(email));
  assert.ok(result?.status === "allowed");
  // 試行の名義は保存済みの開始者を維持し、現在のメールへ置き換えない。
  assert.equal(result.access.principalId, localRequester(email).principalId);
});

test("共有で開始した記録は、単体の本人として起動しない", async (t) => {
  const { root, repository } = prepareRepository(t);
  assert.deepEqual(
    await judge(t, root, repository, {
      kind: "shared",
      principalId: localRequester(email).principalId,
      accountBindingId: "account-binding",
      gitHubBindingId: "github-binding",
      repositoryBindingId: "repository-binding",
      repositoryRegistrationId: "repository-registration",
    } as unknown as WorkRequester),
    { status: "denied" },
  );
});

test("Gitメールが形式不正なら、メールを読めないとして判定不能にする", async (t) => {
  const { root, repository } = prepareRepository(t);
  git(root, "config", "user.email", "not-an-email");
  const result = await judge(t, root, repository, localRequester(email));
  assert.deepEqual(result, { status: "unknown" });
});

test("Gitメールが未設定なら、メールを読めないとして判定不能にする", async (t) => {
  const { root, repository } = prepareRepository(t);
  // リポジトリにも利用者全体にもメールがない状態で判定する。
  git(root, "config", "--unset", "user.email");
  const result = await withoutUserGitConfiguration(root, () =>
    judge(t, root, repository, localRequester(email)),
  );
  assert.deepEqual(result, { status: "unknown" });
});

test("Git設定を読めない場合は、失効にせず判定不能として残す", async (t) => {
  const { root, repository } = prepareRepository(t);
  fs.appendFileSync(path.join(root, ".git", "config"), "\n[broken\n");
  assert.deepEqual(await judge(t, root, repository, localRequester(email)), {
    status: "unknown",
  });
});

test("新しく起動した取り出し役が共有の対象を確認できない場合は、失効と確定しない", async (t) => {
  const { root, repository } = prepareRepository(t);
  const requester: WorkRequester = {
    kind: "shared",
    principalId: "user-one",
    accountBindingId: "account-binding",
    gitHubBindingId: "github-binding",
    repositoryBindingId: "repository-binding",
    repositoryRegistrationId: "repository-registration",
  };
  assert.deepEqual(await judge(t, root, repository, requester, true), {
    status: "unknown",
  });
  assert.deepEqual(
    await judge(t, root, repository, localRequester(email), true),
    { status: "denied" },
  );
});
