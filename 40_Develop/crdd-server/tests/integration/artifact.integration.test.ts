/**
 * 選択Repositoryの成果物原文を実HTTPで検証する。
 * @packageDocumentation
 * @responsibility 出所、入力拒否、現在認可と読取り終了を相関する。
 * @trace RFD-IT-024
 * @trace EST-IT-002
 * @trace EST-IT-010
 * @trace EST-IT-014
 * @level IT
 * @scope 自己生成AM／二Repository→本番Server→閉artifact Model。
 * @boundary 実Browser表示と公開Launcherは別試験。
 */
import { fixtureGitEnv } from "../support/fixture-git.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import { request, ServerResponse } from "node:http";
import { syncBuiltinESMExports } from "node:module";
import path from "node:path";
import test from "node:test";
import { resolveVerifiedRepositoryRootFromWorkingDirectory } from "@qual-lab/crdd-version-control";
import { prepareAccessStore } from "../support/access-store.ts";
import {
  deriveRepositoryBindingId,
  type AccessManagementState,
} from "../support/access-state.ts";
import {
  prepareSharedSignIn,
  startSharedFixture,
  testIssuer,
} from "../support/shared-sign-in.ts";
import { createRepositoryTestDirectory } from "../support/repository-test-directory.ts";
import { testWorkbenchAssets } from "../support/workbench-assets.ts";

/**
 * 同名本文の選択、閉Queryと読取り後の失効／取消を反証する。
 * @responsibility 現在Root外本文・旧認可・遅延読取りを公開しないことを確認する。
 * @trace RFD-IT-024
 * @trace EST-IT-002
 * @trace EST-IT-010
 * @trace EST-IT-014
 * @precondition 検証済みRepository内の自己生成Rootだけ。
 * @stimulus A／B選択、不正入力、Catalog欠測、Link、過大、読取り中の変更・切断。
 * @observation 原文Model、Reader件数、固定拒否、実closeと成功本文件数。
 * @oracle 原文・出所が一致し、不正入力Reader0、読取り後の不成立で本文0。
 * @cleanup 所有Serverをcloseし、exact試験Rootだけ削除する。
 * @boundary Filesystemの途中強制取消を主張せず、Reader終了をjoinする。
 */
test("成果物本文は選択Rootと現在認可に拘束される", async (t) => {
  const repositoryRoot = resolveVerifiedRepositoryRootFromWorkingDirectory(
    import.meta.dirname,
  );
  const testRoot = path.join(repositoryRoot, ".crdd-tmp", "tests");
  const area = createRepositoryTestDirectory("workbench-artifact-");
  const fixture = area.path;
  assert.equal(path.dirname(fixture), testRoot);
  let handle: Awaited<ReturnType<typeof startSharedFixture>>;
  t.after(async () => {
    await handle?.close();
    area.cleanup();
  });
  const { root, directory: access } = prepareAccessStore(fixture);
  const userId = randomUUID(),
    initialOperationId = randomUUID();
  const subject = "workbench-synthetic-artifact-reader";
  const gitRepositories = [
    { id: 91, full_name: "fixture/artifact-a" },
    { id: 92, full_name: "fixture/artifact-b" },
  ] as const;
  const state: AccessManagementState = {
    contract: "crdd-access-management/state",
    revision: 2,
    operationId: randomUUID(),
    users: [
      {
        userId,
        username: "自己生成管理者",
        role: "administrator",
        accountLinks: [
          { issuer: testIssuer, subject, accountBindingId: randomUUID() },
        ],
      },
    ],
    registeredRepositories: [],
    initialization: {
      stage: "completed",
      attemptId: initialOperationId,
      initialUserId: userId,
      connection: "account_confirmed",
    },
  };
  for (const suffix of ["a", "b"]) {
    const target = path.join(fixture, suffix),
      repositoryId = `repo.${suffix}`;
    const hosted = gitRepositories[suffix === "a" ? 0 : 1];
    fs.mkdirSync(target);
    assert.equal(
      spawnSync("git", ["init", "--quiet", target], {
        env: fixtureGitEnv(target, "init"),
        windowsHide: true,
        encoding: "utf8",
      }).status,
      0,
    );
    for (const args of [
      ["config", "protocol.https.allow", "never"],
      ["remote", "add", "origin", `https://github.com/${hosted.full_name}.git`],
    ]) {
      assert.equal(
        spawnSync("git", args, {
          env: fixtureGitEnv(target, args),
          cwd: target,
          windowsHide: true,
          encoding: "utf8",
        }).status,
        0,
      );
    }
    fs.mkdirSync(path.join(target, ".crdd", "config"), { recursive: true });
    fs.writeFileSync(
      path.join(target, ".crdd", "config", "repository-manifest.json"),
      JSON.stringify({
        projectId: "project.fixture",
        repositoryId,
        repositoryRole: "development",
      }),
    );
    fs.writeFileSync(
      path.join(target, "PROJECT_CONTEXT.md"),
      `# Project Context\n\nProject ID: project.fixture\nRepository ID: ${repositoryId}\nRepository Role: development\n` +
        [
          "今どうなっているか",
          "何が危ない、または止まっているか",
          "今、人間が決めることは何か",
          "なぜこの状態・判断になったか",
          "次に何をすべきか",
        ]
          .map(
            (heading, i) =>
              `\n## ${i + 1}. ${heading}\n\n### 結論\n\n自己生成試験。\n\n| 項目 | 内容 |\n|---|---|\n| 試験 | 固定 |\n`,
          )
          .join(""),
    );
    for (const relative of [
      "99_Roadmap/01_Roadmap.md",
      "99_Roadmap/03_Releases.md",
      "07_Quality/01_Quality_Center.md",
      "99_Roadmap/Changes/CHG-000301/change.md",
    ]) {
      const file = path.join(target, ...relative.split("/"));
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(
        file,
        `# 原文-${suffix}\n<script>globalThis.__artifactProbe=1</script>\n`,
      );
    }
    state.registeredRepositories.push({
      repositoryId,
      repositoryRoot: target,
      repositoryRegistrationId: randomUUID(),
      repositoryBindingId: deriveRepositoryBindingId(repositoryId, target),
      hostedRepository: {
        provider: "github",
        host: "github.com",
        repositoryId: String(hosted.id),
        providerData: { installationId: "24" },
      },
    });
  }
  const current = path.join(access, "access-management.json");
  fs.writeFileSync(current, JSON.stringify(state));
  const session = await prepareSharedSignIn(t, [subject], gitRepositories);
  handle = await startSharedFixture({
    workbenchAssets: testWorkbenchAssets,
    workingDirectory: repositoryRoot,
    sharedAccessRoot: root,
    ...session.options,
    sharedRepositoryRoots: [fixture],
  });
  /**
   * 成果物HTTP要求へRepository選択と主体を固定して配送する。
   * @responsibility 成果物HTTP要求へRepository選択と主体を固定して配送する。
   * @trace RFD-IT-024
   * @precondition Caseが起動したServerと自己生成二Repository。
   * @stimulus id・route・identityを既存HTTP要求へ渡す。
   * @observation 認証結果、本文状態と対象Artifact。
   * @oracle 別Repository・主体への配送を拒否し、認可済みの本文は容量だけで拒否・切詰めしない。
   * @cleanup Serverと所有fixtureの終了はCaseのfinallyで確認する。
   * @boundary 実HTTP→Artifact Reader。外部AIなし。
   */
  const query = (id: string, route: string, identity: string) =>
    route === "/change"
      ? `/api/repositories/${id}/changes/${encodeURIComponent(identity)}`
      : `/api/repositories/${id}/artifacts?${new URLSearchParams({ path: identity })}`;
  try {
    const headers = { cookie: await session.signIn(handle.baseUrl, subject) };
    const linkedStateBytes = fs.readFileSync(current, "utf8");
    const contextUrl = `${handle.baseUrl}/api/session`;
    const originalFetch = globalThis.fetch;
    let requestsToGitHost = 0;
    const observeBootstrap = t.mock.method(
      globalThis,
      "fetch",
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = new URL(
          typeof input === "string" || input instanceof URL ? input : input.url,
        );
        if (url.hostname === "api.github.com") requestsToGitHost++;
        return originalFetch(input, init);
      },
    );
    try {
      const anonymousContext = await fetch(contextUrl);
      assert.equal(anonymousContext.status, 401);
      const { error, details: anonymous } = await anonymousContext.json();
      assert.equal(error, "login_required");
      assert.equal(anonymous.mode, "shared");
      assert.equal(Object.hasOwn(anonymous, "portfolio"), false);
      assert.ok(anonymous.loginProviders.length > 0);
      const signedInContext = await fetch(contextUrl, { headers });
      assert.equal(signedInContext.status, 200);
      const signedIn = await signedInContext.json();
      assert.equal(signedIn.mode, "shared");
      assert.equal(signedIn.actionToken, anonymous.actionToken);
      assert.equal(Object.hasOwn(signedIn, "portfolio"), false);
      try {
        fs.writeFileSync(current, "unreadable state");
        const unavailable = await fetch(contextUrl, { headers });
        assert.equal(unavailable.status, 503);
        assert.deepEqual(await unavailable.json(), {
          error: "session_unavailable",
        });
        const altered = JSON.parse(linkedStateBytes) as AccessManagementState;
        altered.revision++;
        const binding = altered.users[0]?.accountLinks?.[0];
        assert.ok(binding);
        binding.accountBindingId = randomUUID();
        fs.writeFileSync(current, JSON.stringify(altered));
        const revoked = await fetch(contextUrl, { headers });
        assert.equal(revoked.status, 401);
        assert.equal((await revoked.json()).error, "login_required");
      } finally {
        fs.writeFileSync(current, linkedStateBytes);
      }
      assert.equal(requestsToGitHost, 0);
    } finally {
      observeBootstrap.mock.restore();
    }
    headers.cookie = await session.signIn(handle.baseUrl, subject);
    const repositoryContext = `${handle.baseUrl}/api/repositories/repo.a/context`;
    for (const method of ["GET", "HEAD"]) {
      const context = await fetch(repositoryContext, { method, headers });
      assert.equal(context.status, 200);
      assert.equal(context.headers.get("x-crdd-workspace-access"), "write");
      if (method === "HEAD") assert.equal(await context.text(), "");
      else
        assert.equal((await context.json()).sources[0].repositoryId, "repo.a");
    }
    const deniedContext = await fetch(repositoryContext);
    assert.equal(deniedContext.status, 401);
    assert.equal(deniedContext.headers.get("x-crdd-workspace-access"), null);
    for (const suffix of ["a", "b"])
      for (const [route, identity] of [
        ["/change", "CHG-000301"],
        ["/owner-artifact", "99_Roadmap/01_Roadmap.md"],
      ] as const) {
        const response = await fetch(
          handle.baseUrl + query(`repo.${suffix}`, route, identity),
          { headers },
        );
        assert.equal(response.status, 200);
        assert.deepEqual(await response.json(), {
          repositoryId: `repo.${suffix}`,
          scope: "shared",
          kind: route === "/change" ? "change" : "owner",
          identity,
          markdown: `# 原文-${suffix}\n<script>globalThis.__artifactProbe=1</script>\n`,
        });
      }
    const largeRelative = "99_Roadmap/large.md";
    const largeMarkdown = `# 大きい変更計画\n${"x".repeat(524289)}`;
    fs.writeFileSync(path.join(fixture, "a", largeRelative), largeMarkdown);
    fs.appendFileSync(
      path.join(fixture, "a", "PROJECT_CONTEXT.md"),
      `\n[変更計画](${largeRelative})\n`,
    );
    fs.writeFileSync(
      path.join(fixture, "a", "99_Roadmap", "03_Releases.md"),
      [
        "# リリース計画",
        "",
        "## 1. 現在状態",
        "",
        "| 項目 | 現在値 | 正本 |",
        "|---|---|---|",
        "| 公開済みBaseline | v1.0.0 | 試験 |",
        "| 次の対象 | v2.0.0 | 試験 |",
        "| 目標リリース日 | 未設定 | 試験 |",
        "| 現在の作業状態 | 作業中 | 試験 |",
        "| リリース判断 | 未判断 | 試験 |",
        "| 日程リスク | 不明 | 試験 |",
        "",
        "## 2. 現在Scope",
        "",
        "| 段階 | 範囲 | 現在状態 | 正本 |",
        "|---|---|---|---|",
        "| 実装 | 版の照会 | 作業中 | 試験 |",
        "",
        "## 3. 依存と判断",
        "",
        "| 項目 | 現在状態 | 次の処置／判断 |",
        "|---|---|---|",
        "| 試験 | 作業中 | 確認する |",
        "",
      ].join("\n"),
    );
    const roadmapPath = path.join(fixture, "a", "99_Roadmap", "01_Roadmap.md");
    const roadmap = [
      "# ロードマップ",
      "",
      "## 2. 版ごとにできるようになること",
      "",
      "現在のマイルストーン: v2.0.0",
      "",
      "| 版 | 利用者ができるようになること | 成立させる基盤 | この版では行わないこと |",
      "|---|---|---|---|",
      "| v1.0.0 | 公開済みの機能 | 読取り | 更新 |",
      "| v2.0.0 | 版の照会 | ロードマップ | 更新 |",
      "| Phase1 | 作業を一覧にする | 作業定義 | 自動開始 |",
      "",
    ].join("\n");
    fs.writeFileSync(roadmapPath, roadmap);
    const catalogResponse = await fetch(
      `${handle.baseUrl}/api/repositories/repo.a/artifacts`,
      { headers },
    );
    assert.equal(catalogResponse.status, 200);
    const { catalog } = await catalogResponse.json();
    assert.equal(catalog.state, "available");
    const milestoneUrl = `${handle.baseUrl}/api/repositories/repo.a/milestones`;
    const listResponse = await fetch(milestoneUrl, { headers });
    assert.equal(listResponse.status, 200);
    assert.deepEqual(
      (await listResponse.json()).milestones.map(
        ({ milestoneId }: { milestoneId: string }) => milestoneId,
      ),
      ["v1.0.0", "v2.0.0", "Phase1"],
    );
    const previous = await fetch(`${milestoneUrl}/v1.0.0`, { headers });
    assert.equal(previous.status, 200);
    const previousMilestone = await previous.json();
    assert.equal(previousMilestone.milestone.milestoneId, "v1.0.0");
    assert.equal(previousMilestone.state, "published_baseline");
    assert.equal(
      (await fetch(`${milestoneUrl}/v9.9.9`, { headers })).status,
      404,
    );
    const statusUrl = `${milestoneUrl}/current`;
    const statusResponse = await fetch(statusUrl, { headers });
    assert.equal(statusResponse.status, 200);
    const statusProjection = await statusResponse.json();
    assert.deepEqual(Object.keys(statusProjection).sort(), [
      "milestone",
      "releasePlan",
      "repositoryId",
    ]);
    assert.equal(statusProjection.repositoryId, "repo.a");
    assert.equal(statusProjection.milestone.milestoneId, "v2.0.0");
    assert.equal(
      Object.hasOwn(statusProjection.releasePlan, "targetVersion"),
      false,
    );
    const explicitCurrent = await (
      await fetch(`${milestoneUrl}/v2.0.0`, { headers })
    ).json();
    assert.equal(explicitCurrent.state, "current");
    assert.deepEqual(explicitCurrent.releasePlan, statusProjection.releasePlan);
    for (const [path, status] of [
      [milestoneUrl, 200],
      [statusUrl, 200],
      [`${milestoneUrl}/v1.0.0`, 200],
      [`${milestoneUrl}/v9.9.9`, 404],
    ] as const) {
      const head = await fetch(path, { method: "HEAD", headers });
      assert.equal(head.status, status);
      assert.equal(await head.text(), "");
    }
    fs.writeFileSync(
      roadmapPath,
      roadmap.replace(
        "現在のマイルストーン: v2.0.0",
        "現在のマイルストーン: Phase1",
      ),
    );
    const phaseResponse = await fetch(statusUrl, { headers });
    assert.equal(phaseResponse.status, 200);
    assert.deepEqual(await phaseResponse.json(), {
      repositoryId: "repo.a",
      milestone: {
        milestoneId: "Phase1",
        outcome: "作業を一覧にする",
        foundations: "作業定義",
        outOfScope: "自動開始",
      },
      releasePlan: null,
    });
    assert.equal((await fetch(statusUrl)).status, 401);
    const fixtureFetch = globalThis.fetch;
    for (const [gitHostResponse, status, error] of [
      [() => new Response(null, { status: 503 }), 503, "milestone_unavailable"],
      [
        () =>
          Response.json({
            total_count: 1,
            repositories: [
              {
                ...gitRepositories[0],
                permissions: { pull: false, push: false },
              },
            ],
          }),
        403,
        "artifact_access_unavailable",
      ],
    ] as const) {
      const fault = t.mock.method(
        globalThis,
        "fetch",
        async (input: RequestInfo | URL, init?: RequestInit) => {
          const url = new URL(
            typeof input === "string" || input instanceof URL
              ? input
              : input.url,
          );
          if (
            url.origin === "https://api.github.com" &&
            url.pathname === "/user/installations/24/repositories"
          )
            return gitHostResponse();
          return fixtureFetch(input, init);
        },
      );
      try {
        const failed = await fetch(statusUrl, { headers });
        assert.equal(failed.status, status);
        assert.deepEqual(await failed.json(), { error });
      } finally {
        fault.mock.restore();
      }
    }
    assert.equal(
      catalog.artifacts.find(
        (entry: { relativePath: string }) =>
          entry.relativePath === largeRelative,
      )?.title,
      "大きい変更計画",
    );
    const largeResponse = await fetch(
      handle.baseUrl + query("repo.a", "/owner-artifact", largeRelative),
      { headers },
    );
    assert.equal(largeResponse.status, 200);
    assert.deepEqual(await largeResponse.json(), {
      repositoryId: "repo.a",
      scope: "shared",
      kind: "owner",
      identity: largeRelative,
      markdown: largeMarkdown,
    });
    const anonymous = await fetch(
      handle.baseUrl + query("repo.a", "/change", "CHG-000301"),
    );
    assert.equal(anonymous.status, 401);
    assert.deepEqual(await anonymous.json(), { error: "login_required" });
    const head = await fetch(
      handle.baseUrl + query("repo.a", "/change", "CHG-000301"),
      { method: "HEAD", headers },
    );
    assert.equal(head.status, 200);
    assert.equal(await head.text(), "");
    assert.ok(Number(head.headers.get("content-length")) > 0);
    const shell = await fetch(
      `${handle.baseUrl}/change?repositoryId=repo.a&id=CHG-000301`,
    );
    const shellBody = await shell.text();
    assert.match(shellBody, /data-workbench-react-root/u);
    assert.equal(shellBody.includes("原文-a"), false);
    const originalRead = fs.promises.readFile;
    let bodyReads = 0;
    const observe = t.mock.method(
      fs.promises,
      "readFile",
      async (...args: Parameters<typeof originalRead>) => {
        if (
          String(args[0]).startsWith(fixture) &&
          String(args[0]).endsWith(".md")
        )
          bodyReads++;
        return originalRead(...args);
      },
    );
    syncBuiltinESMExports();
    try {
      for (const suffix of [
        "?id=CHG-000301",
        "?path=a.md",
        "?route=%2Fowner-artifact",
        "?repositoryId=repo.b",
        "?unknown=x",
      ]) {
        const response = await fetch(
          handle.baseUrl + query("repo.a", "/change", "CHG-000301") + suffix,
          { headers },
        );
        assert.equal(response.status, 400);
      }
      for (const identity of [
        "../outside.md",
        "https://example.invalid/a.md",
        "/outside.md",
        "a\\b.md",
        "a.txt",
      ]) {
        const response = await fetch(
          handle.baseUrl + query("repo.a", "/owner-artifact", identity),
          { headers },
        );
        assert.equal(response.status, 400);
      }
      assert.equal(bodyReads, 0);
      const control = await fetch(
        handle.baseUrl + query("repo.a", "/change", "CHG-000301"),
        { headers },
      );
      assert.equal(control.status, 200);
      await control.arrayBuffer();
      assert.ok(bodyReads > 0, "artifact_reader_positive_control");
    } finally {
      observe.mock.restore();
      syncBuiltinESMExports();
    }
    for (const identity of ["not-catalogued.md", "99_Roadmap/unknown.md"]) {
      const response = await fetch(
        handle.baseUrl + query("repo.a", "/owner-artifact", identity),
        { headers },
      );
      assert.equal(response.status, 403);
    }
    const quality = path.join(
        fixture,
        "b",
        "07_Quality",
        "01_Quality_Center.md",
      ),
      savedQuality = fs.readFileSync(quality, "utf8");
    fs.unlinkSync(quality);
    try {
      assert.equal(
        (
          await fetch(
            handle.baseUrl +
              query("repo.b", "/owner-artifact", "99_Roadmap/01_Roadmap.md"),
            { headers },
          )
        ).status,
        403,
      );
    } finally {
      fs.writeFileSync(quality, savedQuality);
    }
    {
      const target = path.join(fixture, "a", "99_Roadmap", "01_Roadmap.md");
      const registeredState = fs.readFileSync(current, "utf8");
      const originalOpen = fs.promises.open;
      let catalogOpened = false;
      let bodyReads = 0;
      const body = t.mock.method(
        fs.promises,
        "readFile",
        async (...args: Parameters<typeof originalRead>) => {
          if (
            path.resolve(String(args[0])).toLowerCase() === target.toLowerCase()
          )
            bodyReads++;
          return originalRead(...args);
        },
      );
      const catalog = t.mock.method(
        fs.promises,
        "open",
        async (...args: Parameters<typeof originalOpen>) => {
          if (
            path.resolve(String(args[0])).toLowerCase() === target.toLowerCase()
          ) {
            const altered = JSON.parse(
              registeredState,
            ) as AccessManagementState;
            altered.revision++;
            altered.registeredRepositories =
              altered.registeredRepositories.filter(
                (repository) => repository.repositoryId !== "repo.a",
              );
            fs.writeFileSync(current, JSON.stringify(altered));
            catalogOpened = true;
          }
          return originalOpen(...args);
        },
      );
      syncBuiltinESMExports();
      try {
        const response = await fetch(
          handle.baseUrl +
            query("repo.a", "/owner-artifact", "99_Roadmap/01_Roadmap.md"),
          { headers },
        );
        assert.equal(catalogOpened, true, "catalog_fixture_must_revoke_access");
        assert.equal(response.status, 403);
        assert.equal(bodyReads, 0);
      } finally {
        catalog.mock.restore();
        body.mock.restore();
        syncBuiltinESMExports();
        fs.writeFileSync(current, registeredState);
      }
    }
    const file = path.join(
        fixture,
        "a",
        "99_Roadmap",
        "Changes",
        "CHG-000301",
        "change.md",
      ),
      savedBody = fs.readFileSync(file, "utf8");
    const largeChange = "x".repeat(524289);
    const assertLargeChangeBody = async () => {
      const response = await fetch(
        handle.baseUrl + query("repo.a", "/change", "CHG-000301"),
        { headers },
      );
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), {
        repositoryId: "repo.a",
        scope: "shared",
        kind: "change",
        identity: "CHG-000301",
        markdown: largeChange,
      });
    };
    fs.writeFileSync(file, largeChange);
    try {
      await assertLargeChangeBody();
    } finally {
      fs.writeFileSync(file, savedBody);
    }
    const expanded = t.mock.method(
      fs.promises,
      "readFile",
      async (...args: Parameters<typeof originalRead>) => {
        const value = await originalRead(...args);
        return path.resolve(String(args[0])).toLowerCase() ===
          file.toLowerCase()
          ? largeChange
          : value;
      },
    );
    syncBuiltinESMExports();
    try {
      await assertLargeChangeBody();
    } finally {
      expanded.mock.restore();
      syncBuiltinESMExports();
    }
    const outside = path.join(fixture, "outside");
    fs.mkdirSync(outside);
    fs.writeFileSync(path.join(outside, "change.md"), "# 境界外自己生成\n");
    const link = path.join(fixture, "a", "99_Roadmap", "Changes", "CHG-000302");
    fs.symlinkSync(
      outside,
      link,
      process.platform === "win32" ? "junction" : "dir",
    );
    assert.equal(
      (
        await fetch(handle.baseUrl + query("repo.a", "/change", "CHG-000302"), {
          headers,
        })
      ).status,
      403,
    );
    for (const change of [
      "account-link",
      "registration",
      "manifest",
    ] as const) {
      const registeredState = fs.readFileSync(current, "utf8");
      let entered!: () => void, release!: () => void;
      const started = new Promise<void>((resolve) => {
          entered = resolve;
        }),
        held = new Promise<void>((resolve) => {
          release = resolve;
        });
      let reads = 0;
      const hold = t.mock.method(
        fs.promises,
        "readFile",
        async (...args: Parameters<typeof originalRead>) => {
          const value = await originalRead(...args);
          if (
            path.resolve(String(args[0])).toLowerCase() === file.toLowerCase()
          ) {
            reads++;
            entered();
            await held;
          }
          return value;
        },
      );
      syncBuiltinESMExports();
      const manifest = path.join(
          fixture,
          "a",
          ".crdd",
          "config",
          "repository-manifest.json",
        ),
        oldManifest = fs.readFileSync(manifest, "utf8");
      try {
        const pending = fetch(
          handle.baseUrl + query("repo.a", "/change", "CHG-000301"),
          { headers },
        );
        await started;
        if (change === "manifest") {
          const altered = JSON.parse(oldManifest);
          altered.repositoryRole = "changing";
          fs.writeFileSync(manifest, JSON.stringify(altered));
        } else {
          const altered = JSON.parse(registeredState) as AccessManagementState;
          altered.revision++;
          if (change === "account-link") {
            const actor = altered.users[0];
            assert.ok(actor);
            delete actor.accountLinks;
          } else
            altered.registeredRepositories =
              altered.registeredRepositories.filter(
                (row) => row.repositoryId !== "repo.a",
              );
          fs.writeFileSync(current, JSON.stringify(altered));
        }
        release();
        const response = await pending;
        assert.equal(response.status, 403);
        assert.equal((await response.text()).includes("原文-a"), false);
        assert.equal(reads, 1);
      } finally {
        release();
        hold.mock.restore();
        syncBuiltinESMExports();
        fs.writeFileSync(current, registeredState);
        fs.writeFileSync(manifest, oldManifest);
      }
      if (change === "account-link")
        headers.cookie = await session.signIn(handle.baseUrl, subject);
    }
    let entered!: () => void, release!: () => void, closed!: () => void;
    const started = new Promise<void>((resolve) => {
        entered = resolve;
      }),
      held = new Promise<void>((resolve) => {
        release = resolve;
      }),
      responseClosed = new Promise<void>((resolve) => {
        closed = resolve;
      });
    let successBodies = 0;
    const hold = t.mock.method(
      fs.promises,
      "readFile",
      async (...args: Parameters<typeof originalRead>) => {
        const value = await originalRead(...args);
        if (
          path.resolve(String(args[0])).toLowerCase() === file.toLowerCase()
        ) {
          entered();
          await held;
        }
        return value;
      },
    );
    const originalAssign = ServerResponse.prototype.assignSocket,
      originalEnd = ServerResponse.prototype.end;
    const assign = t.mock.method(
      ServerResponse.prototype,
      "assignSocket",
      function (
        this: ServerResponse,
        ...args: Parameters<typeof originalAssign>
      ) {
        this.once("close", closed);
        return originalAssign.apply(this, args);
      },
    );
    const end = t.mock.method(
      ServerResponse.prototype,
      "end",
      function (this: ServerResponse, ...args: Parameters<typeof originalEnd>) {
        if (this.statusCode === 200 && args[0] !== undefined) successBodies++;
        return originalEnd.apply(this, args);
      },
    );
    syncBuiltinESMExports();
    try {
      const client = request(
        handle.baseUrl + query("repo.a", "/change", "CHG-000301"),
        { headers },
      );
      client.on("error", () => {});
      client.end();
      await started;
      client.destroy();
      await Promise.race([
        responseClosed,
        new Promise<never>((_, reject) => {
          const timer = setTimeout(
            () => reject(new Error("artifact_response_close_unconfirmed")),
            5000,
          );
          timer.unref();
        }),
      ]);
      release();
      await handle.close();
      assert.equal(successBodies, 0);
    } finally {
      release();
      hold.mock.restore();
      assign.mock.restore();
      end.mock.restore();
      syncBuiltinESMExports();
    }
  } finally {
    await handle.close();
  }
});
