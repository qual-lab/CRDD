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
import { deriveRepositoryBindingId } from "../../../access-management/src/repository/binding.ts";
import type { AccessManagementState } from "../../../access-management/src/storage/types.ts";
import {
  prepareSharedSignIn,
  startSharedFixture,
  testIssuer,
} from "../support/shared-sign-in.ts";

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
  const testRoot = path.join(repositoryRoot, ".crdd", "tests");
  fs.mkdirSync(testRoot, { recursive: true });
  const fixture = fs.mkdtempSync(path.join(testRoot, "workbench-artifact-"));
  assert.equal(path.dirname(fixture), testRoot);
  let handle: Awaited<ReturnType<typeof startSharedFixture>>;
  t.after(async () => {
    await handle?.close();
    assert.equal(path.dirname(fixture), testRoot);
    fs.rmSync(fixture, { recursive: true, force: true });
    assert.equal(fs.existsSync(fixture), false);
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
    schemaRevision: 5,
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
        schema: "crdd/repository-manifest/v2",
        projectId: "project.fixture",
        repositoryId,
        displayName: "試験",
        repositoryRole: "development",
        capabilities: [],
        contextSurfaces: [],
        externalSendPolicy: null,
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
    const contextUrl = `${handle.baseUrl}/api/workbench/context`;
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
      assert.equal(anonymousContext.status, 200);
      const {
        contract,
        mode,
        access: anonymous,
      } = await anonymousContext.json();
      assert.equal(contract, "crdd/workbench/context/v1");
      assert.equal(mode, "shared");
      assert.equal(anonymous.authenticated, false);
      assert.equal(Object.hasOwn(anonymous, "portfolio"), false);
      assert.ok(anonymous.loginProviders.length > 0);
      const signedInContext = await fetch(contextUrl, { headers });
      assert.equal(signedInContext.status, 200);
      const signedIn = await signedInContext.json();
      assert.equal(signedIn.contract, contract);
      assert.equal(signedIn.mode, mode);
      assert.equal(signedIn.access.authenticated, true);
      assert.equal(Object.hasOwn(signedIn.access, "portfolio"), false);
      try {
        const altered = structuredClone(state);
        altered.revision++;
        const binding = altered.users[0]?.accountLinks?.[0];
        assert.ok(binding);
        binding.accountBindingId = randomUUID();
        fs.writeFileSync(current, JSON.stringify(altered));
        const revoked = await fetch(contextUrl, { headers });
        assert.equal(revoked.status, 200);
        assert.equal((await revoked.json()).access.authenticated, false);

        fs.writeFileSync(current, "unreadable state");
        const unavailable = await fetch(contextUrl, { headers });
        assert.equal(unavailable.status, 503);
        assert.deepEqual(await unavailable.json(), {
          error: "workbench_context_unavailable",
        });
      } finally {
        fs.writeFileSync(current, JSON.stringify(state));
      }
      assert.equal(requestsToGitHost, 0);
    } finally {
      observeBootstrap.mock.restore();
    }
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
    fs.copyFileSync(
      path.join(repositoryRoot, "99_Roadmap", "03_Releases.md"),
      path.join(fixture, "a", "99_Roadmap", "03_Releases.md"),
    );
    const main = await (
      await fetch(
        `${handle.baseUrl}/api/workbench/overview?repositoryId=repo.a`,
        {
          headers,
        },
      )
    ).json();
    assert.equal(main.view, "main");
    assert.equal(main.projectData.ownerArtifacts.state, "available");
    assert.equal(main.projectData.plan.state, "available");
    assert.equal(main.projectData.plan.projection.targetVersion, "v0.22.0");
    assert.equal(
      main.projectData.ownerArtifacts.artifacts.find(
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
            const altered = structuredClone(state);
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
        assert.equal(response.status, 403);
        assert.equal(catalogOpened, true);
        assert.equal(bodyReads, 0);
      } finally {
        catalog.mock.restore();
        body.mock.restore();
        syncBuiltinESMExports();
        fs.writeFileSync(current, JSON.stringify(state));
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
          altered.displayName = "変更中";
          fs.writeFileSync(manifest, JSON.stringify(altered));
        } else {
          const altered = structuredClone(state);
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
        fs.writeFileSync(current, JSON.stringify(state));
        fs.writeFileSync(manifest, oldManifest);
      }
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
