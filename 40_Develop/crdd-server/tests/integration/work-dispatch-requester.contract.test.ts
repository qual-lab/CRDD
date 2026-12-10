/**
 * 取り出し役が、保存済みの開始者と現在の本人を照合して起動の可否を決めることを確認する。
 * @responsibility 単体は同じGitメールだけを許可し、別・形式不正・未設定のメール、共有の開始者、開始者なしは失効、
 * Git設定を読めない場合と、本人は一致しても対象を確認できない場合は判定不能とする。
 * 共有は受付の単位と本人ごとに保持した資格で判定し、資格がない場合（Serverの再起動後を含む）・ログアウト・期限切れを失効とする。
 * 経路ごとの資格の失効は、その経路で受け付けた単位の判定だけに効く。
 * @trace PRL-IT-005
 * @level IT
 * @boundary 実Gitの設定と実Manifestを読む。先頭の評価と共有の資格は代役に置き換え、保存・Provider・Dockerは使わない。
 */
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
import { createRepositoryTestDirectory } from "../../../execution-model/tests/support/repository-test-directory.ts";
import {
  createWorkDispatcher,
  type WorkDispatchDependencies,
  type WorkDispatchSource,
} from "../../src/service/dispatch.ts";
import type { SharedAccessSession } from "../../src/session/access.ts";

type Evaluate = Awaited<
  ReturnType<NonNullable<WorkDispatchDependencies["evaluate"]>>
>;

const repositoryId = "repository.fixture";
const email = "test@example.invalid";

function git(root: string, ...args: string[]) {
  execFileSync("git", ["-C", root, ...args], {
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
      schema: "crdd/repository-manifest/v2",
      projectId: "project.fixture",
      repositoryId,
      displayName: "試験リポジトリ",
      repositoryRole: "development",
      capabilities: ["domain-model", "mcp-server"],
      contextSurfaces: ["crdd-context"],
      externalSendPolicy: null,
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
  requester: WorkRequester | undefined,
  shared?: Readonly<{
    remember?: SharedAccessSession;
    /** 資格を記憶する単位。省略時は判定と同じ単位。 */
    rememberUnit?: WorkspaceRequesterUnit;
    /** 同じ単位へ続けて記憶する、別の本人の資格。 */
    others?: readonly SharedAccessSession[];
    /** 別の単位へ記憶する資格。 */
    elsewhere?: readonly Readonly<{
      session: SharedAccessSession;
      unit: WorkspaceRequesterUnit;
    }>[];
    afterRemember?: () => void;
  }>,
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
        _workspaceId: string,
        signal: AbortSignal,
        authorize: (
          requester: WorkRequester | undefined,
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
  if (shared?.remember)
    dispatcher.rememberRequester(shared.remember, shared.rememberUnit ?? unit);
  for (const other of shared?.others ?? [])
    dispatcher.rememberRequester(other, shared?.rememberUnit ?? unit);
  for (const { session, unit: other } of shared?.elsewhere ?? [])
    dispatcher.rememberRequester(session, other);
  shared?.afterRemember?.();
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

const localRequester = (address: string): WorkRequester => {
  const principalId = createLocalPrincipalId(address);
  assert.ok(principalId);
  return { kind: "local", principalId };
};

test("保存済みの開始者と現在のGitメールが同じなら起動を許可する", async (t) => {
  const { root, repository } = prepareRepository(t);
  const result = await judge(t, root, repository, localRequester(email));
  assert.equal(result?.status, "allowed");
  assert.ok(result?.status === "allowed");
  assert.equal(result.access.principalId, localRequester(email).principalId);
  assert.equal(result.access.root.directory, root);
  assert.equal(result.confirmPrincipal?.(), true);
  // 引渡し直前の確認も、その時点のGitメールで判定し直す。
  git(root, "config", "user.email", "other@example.invalid");
  assert.equal(result.confirmPrincipal?.(), false);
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
    fs.readFileSync(manifest, "utf8").replace("試験リポジトリ", "別の表示名"),
  );
  assert.equal(result.access.revalidate(), false);
  // 本人は一致していても対象を確認できない場合は、失効ではなく判定不能にする。
  assert.equal(result.confirmPrincipal?.(), "unknown");
});

test("Gitメールが変わった後は、保存済みの開始者を失効として扱う", async (t) => {
  const { root, repository } = prepareRepository(t);
  git(root, "config", "user.email", "other@example.invalid");
  assert.deepEqual(await judge(t, root, repository, localRequester(email)), {
    status: "denied",
  });
});

test("開始者のない記録と共有で開始した記録は、単体の本人として起動しない", async (t) => {
  const { root, repository } = prepareRepository(t);
  assert.deepEqual(await judge(t, root, repository, undefined), {
    status: "denied",
  });
  assert.deepEqual(
    await judge(t, root, repository, {
      kind: "shared",
      principalId: localRequester(email).principalId,
      accountBindingId: "account-binding",
      repositoryBindingId: "repository-binding",
    } as unknown as WorkRequester),
    { status: "denied" },
  );
});

test("Gitメールが形式不正なら、本人を確定できない設定として失効にする", async (t) => {
  const { root, repository } = prepareRepository(t);
  git(root, "config", "user.email", "not-an-email");
  const result = await judge(t, root, repository, localRequester(email));
  assert.equal(result?.status, "denied");
});

test("Gitメールが未設定なら、本人を確定できない設定として失効にする", async (t) => {
  const { root, repository } = prepareRepository(t);
  // 判定はリポジトリの設定だけを読む。利用者全体の設定は使わない。
  git(root, "config", "--unset", "user.email");
  const result = await judge(t, root, repository, localRequester(email));
  assert.equal(result?.status, "denied");
});

test("Git設定を読めない場合は、失効にせず判定不能として残す", async (t) => {
  const { root, repository } = prepareRepository(t);
  fs.appendFileSync(path.join(root, ".git", "config"), "\n[broken\n");
  assert.deepEqual(await judge(t, root, repository, localRequester(email)), {
    status: "unknown",
  });
});

const sharedRequester = {
  kind: "shared",
  principalId: "user-one",
  accountBindingId: "account-binding-one",
  repositoryBindingId: "repository-binding-one",
} as unknown as WorkRequester;

/** 共有の照会へ進まない段階だけを使う、本人の資格の代役。 */
function sharedSession(options: {
  expiresAt: number;
  current: () => boolean;
  userId?: string;
}) {
  return {
    principal: {
      userId: options.userId ?? "user-one",
      accountBindingId: "account-binding-one",
      expiresAt: options.expiresAt,
    },
    isCurrent: options.current,
  } as unknown as SharedAccessSession;
}

test("共有の開始者は、本人の資格を保持していなければ失効とし、Serverの再起動後も同じ扱いにする", async (t) => {
  const { root, repository } = prepareRepository(t);
  // 新しく起動した取り出し役は本人の資格を持たない。
  assert.deepEqual(await judge(t, root, repository, sharedRequester, {}), {
    status: "denied",
  });
  // 単体の開始者は共有の本人として起動しない。
  assert.deepEqual(
    await judge(t, root, repository, localRequester(email), {}),
    { status: "denied" },
  );
});

test("共有の開始者がログアウト・期限切れになった後は失効とする", async (t) => {
  const { root, repository } = prepareRepository(t);
  let current = true;
  assert.deepEqual(
    await judge(t, root, repository, sharedRequester, {
      remember: sharedSession({
        expiresAt: Date.now() + 60_000,
        current: () => current,
      }),
      afterRemember: () => {
        current = false;
      },
    }),
    { status: "denied" },
  );
  assert.deepEqual(
    await judge(t, root, repository, sharedRequester, {
      remember: sharedSession({
        expiresAt: Date.now() - 1,
        current: () => true,
      }),
    }),
    { status: "denied" },
  );
});

test("共有の資格は受け付けた単位と本人ごとに保持し、別の単位や別の本人の資格では判定しない", async (t) => {
  const { root, repository } = prepareRepository(t);
  const valid = (userId?: string) =>
    sharedSession({
      expiresAt: Date.now() + 60_000,
      current: () => true,
      ...(userId !== undefined && { userId }),
    });
  // 同じ本人でも、別のTaskで受け付けた資格では判定しない。
  assert.deepEqual(
    await judge(t, root, repository, sharedRequester, {
      remember: valid(),
      rememberUnit: { kind: "task", taskId: "task.other" },
    }),
    { status: "denied" },
  );
  // Objectiveで受け付けた資格は、単発Taskの判定に使わない。
  assert.deepEqual(
    await judge(t, root, repository, sharedRequester, {
      remember: valid(),
      rememberUnit: { kind: "objective", objectiveId: "objective.fixture" },
    }),
    { status: "denied" },
  );
  // 同じ単位へ別の本人が後から受付を送っても、元の本人の資格は残る。
  // 代役の保存先では照会を確定できないため、資格が見つかった場合は判定不能になる。
  assert.deepEqual(
    await judge(t, root, repository, sharedRequester, {
      remember: valid(),
      others: [valid("user-two")],
    }),
    { status: "unknown" },
  );
});

// 経路ごとの資格の有効性は代役で与える。MCPのトークン取消・ブラウザーのログアウトが実際に
// 資格を無効にする結合は、この試験では確認しない。
test("経路ごとの資格の失効は、その経路で受け付けた単位の判定だけに効く", async (t) => {
  const { root, repository } = prepareRepository(t);
  const browserUnit = { kind: "task", taskId: "task.browser" } as const;
  const mcpUnit = { kind: "task", taskId: "task.mcp" } as const;
  const session = (current: boolean, expiresAt = Date.now() + 60_000) =>
    sharedSession({ expiresAt, current: () => current });
  const cases = [
    // MCPのトークンだけを取り消した場合。
    {
      browser: session(true),
      mcp: session(false),
      expect: ["unknown", "denied"],
    },
    // ブラウザーの資格だけが期限切れになった場合。
    {
      browser: session(true, Date.now() - 1),
      mcp: session(true),
      expect: ["denied", "unknown"],
    },
    // 明示ログアウトは同じ利用者のMCPトークンも失効させる。
    {
      browser: session(false),
      mcp: session(false),
      expect: ["denied", "denied"],
    },
  ] as const;
  for (const { browser, mcp, expect } of cases) {
    const remembered = [
      { session: browser, unit: browserUnit },
      { session: mcp, unit: mcpUnit },
    ];
    const observed = [];
    for (const unit of [browserUnit, mcpUnit])
      observed.push(
        (
          await judge(
            t,
            root,
            repository,
            sharedRequester,
            { elsewhere: remembered },
            unit,
          )
        )?.status,
      );
    // 代役の保存先では照会を確定できないため、資格が有効なら判定不能になる。
    assert.deepEqual(observed, expect);
  }
});
