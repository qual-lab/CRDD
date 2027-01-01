/**
 * crdd-server:integration:production-shellの検証範囲を定義する。
 *
 * @packageDocumentation
 * @responsibility Workbench Production Shellのloopback配信、公式ロゴ、固定RouteおよびListener清掃を直接境界で検証する。
 * @trace CPR-IT-010
 * @trace CPR-IT-012
 * @trace ERB-IT-021
 * @trace ERP-IT-001
 * @trace PPR-IT-002
 * @trace RCM-IT-005
 * @trace RFD-IT-013
 * @trace RFD-IT-014
 * @level IT
 * @scope workbench、localhost、official-logo、route-allowlist、cleanup
 * @boundary ERB-IT-021=Direct Boundary: Repository→Workbench Server→Browser相当Consumer
 * @boundary CPR-IT-010=Workbench操作→Domain保存→改訂・状態・確認結果。
 * @boundary CPR-IT-012=Workbench Form→Local保存先故障→固定HTTP応答。
 */

import { fixtureGitEnv } from "../support/fixture-git.ts";
import assert from "node:assert/strict";
import childProcess, { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import {
  copyFile,
  lstat,
  mkdir,
  readdir,
  readFile,
  rm,
  unlink,
  writeFile,
} from "node:fs/promises";
import { type IncomingMessage, request, Server } from "node:http";
import { syncBuiltinESMExports } from "node:module";
import { connect } from "node:net";
import path from "node:path";
import test from "node:test";
import { fromJsonSchema } from "@modelcontextprotocol/server";
import { getModelCatalog } from "@qual-lab/crdd-ai-adapter";
import {
  readRepositoryAiSelection,
  saveRepositoryAiSelection,
} from "@qual-lab/crdd-configuration-model";
import type {
  FederatedProjectProjection,
  TopicMeetingPage,
} from "@qual-lab/crdd-document-model";
import {
  getRepository,
  resolveVerifiedRepositoryRootFromWorkingDirectory,
} from "@qual-lab/crdd-version-control";
import type { AccessManagementState } from "../support/access-state.ts";
import { selectionConfig } from "../support/ai-selection.ts";
import { storeFixtureAttempt } from "../support/execution-history.ts";
import { startWorkbench } from "../../src/app.ts";
import { readAiHistory } from "../../src/service/activity.ts";
import { readLocalProjectContextDocument } from "../../src/service/project-context.ts";
import { readRepositoryReleaseProjection } from "../../src/service/roadmap.ts";
import { createLocalRecordOperations } from "../../src/session/access.ts";
import type {
  AiSelectionResourceResponse,
  SingleSessionResponse,
} from "../../src/transport/http.ts";
import {
  invokeMcpRequest,
  MCP_COORDINATOR_PROTOCOL_VERSION,
} from "../fixtures/sdk-request.ts";
import { prepareAccessStore } from "../support/access-store.ts";
import { startSharedFixture } from "../support/shared-sign-in.ts";
import { requestRaw, requestTransport } from "../support/workbench-http.ts";
import { testWorkbenchAssets } from "../support/workbench-assets.ts";
import { createRepositoryTestDirectory } from "../support/repository-test-directory.ts";
import { createLocalWorkbenchFixture } from "../support/workbench-repository.ts";
import { projectWorkspaceTrialClaudeUsage } from "../support/workspace-attempt-evidence.ts";

const repositoryRoot = resolveVerifiedRepositoryRootFromWorkingDirectory(
  import.meta.dirname,
);

/** 単体の記録操作が読むManifestを、試験対象として明示して配置する。 @trace CPR-IT-010 */
async function copyRecordFixtureManifest(directory: string): Promise<void> {
  const config = path.join(".crdd", "config");
  const manifest = path.join(config, "repository-manifest.json");
  await mkdir(path.join(directory, config), { recursive: true });
  await copyFile(
    path.join(repositoryRoot, manifest),
    path.join(directory, manifest),
  );
}

/** 公開された記録のスキーマと、実HTTPで搬送した値を照合する。 @trace CPR-IT-010 */
type TestSchema = Parameters<typeof fromJsonSchema>[0];
type SchemaContent = { "application/json": { schema: TestSchema } };
type RecordOpenApi = {
  paths: Record<
    string,
    Record<
      string,
      {
        requestBody?: { content: SchemaContent };
        responses: Record<string, { content: SchemaContent }>;
      }
    >
  >;
};

async function assertRecordSchema(
  schema: TestSchema | undefined,
  value: unknown,
) {
  assert.ok(schema);
  const result = await fromJsonSchema(schema)["~standard"].validate(value);
  assert.equal(result.issues, undefined);
}

async function requestResource<T>(
  baseUrl: string,
  resource: string,
): Promise<T> {
  const response = await requestRaw(baseUrl, resource);
  assert.equal(response.status, 200, resource);
  return JSON.parse(response.body.toString("utf8"));
}

/** 起動先と操作トークンはセッションから取得する。 @trace ERB-IT-021 */
async function requestSingleSession(baseUrl: string) {
  const session = await requestResource<SingleSessionResponse>(
    baseUrl,
    "/api/session",
  );
  assert.equal(session.mode, "single");
  return session;
}

/** リポジトリを指定して、認可対象の文脈一つを得る。 @trace CPR-IT-012 */
async function requestRepositoryContext(baseUrl: string, repositoryId: string) {
  const project = await requestResource<FederatedProjectProjection>(
    baseUrl,
    `/api/repositories/${repositoryId}/context`,
  );
  assert.equal(project.sources.length, 1);
  const source = project.sources[0];
  assert.equal(source?.repositoryId, repositoryId);
  assert.ok(source?.context);
  return source.context;
}

/**
 * Workbench試験Fixture内でGit Commandを実行する。
 *
 * @responsibility Production HTTP境界試験に必要なRepository初期状態だけを構築する。
 * @trace RFD-IT-014
 * @trace CPR-IT-012
 * @trace CPR-IT-010
 * @input cwdと固定Git引数を受け取る。
 * @returns UTF-8 stdoutを返す。
 * @precondition cwdはRepository-local試験領域内である。
 * @postcondition Command完了後に子Processを残さない。
 * @effect 試験Fixture Repositoryだけを変更する。
 * @failure 非0終了を試験失敗として送出する。
 * @invariant 実CRDD RepositoryへGit Effectを発行しない。
 * @stimulus gitの対象操作を実行する。
 * @observation 返却値、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionがSummaryの期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成した一時資源、ListenerまたはProcessを清掃する。
 * @boundary RFD-IT-014=Direct Boundary: workbench Test Source→対象契約
 * @security shellとCredentialを使わない。
 * @concurrency 同一Fixture内で直列実行する。
 * @boundary CPR-IT-012=Workbench Form→Local保存先故障→固定HTTP応答。
 */
function git(cwd: string, ...args: readonly string[]): string {
  return execFileSync("git", args, {
    env: fixtureGitEnv(cwd, args),
    cwd,
    windowsHide: true,
    encoding: "utf8",
  }).trim();
}

/**
 * Direction A Shellと承認済み公式ロゴを固定Routeで配信することを検証する。
 *
 * @responsibility Production入口のBrand、主要Navigation、Runtime Query接続およびSecurity Headerの合否判定を所有する。
 * @trace ERB-IT-021
 * @precondition 起動側が偽の画面配布物とロゴの所在を渡す。画面の生成物の内容は画面側の試験が所有する。
 * @stimulus Shell、CSS、Logo、Health、HEADおよび不許可Methodを要求する。
 * @observation Response内容、Content-Type、Security HeaderおよびHealth結果を観測する。
 * @oracle 公式Logo RouteとDirection A Shellだけをloopbackから取得でき、書込みMethodを拒否する。
 * @cleanup Workbench Handleを閉じる。
 * @boundary ERB-IT-021=Direct Boundary: workbench Test Source→対象契約
 */
test("Direction A Shellと公式ロゴをloopback限定で配信する", async (t) => {
  const distribution = testWorkbenchAssets.clientDirectory;
  for (const file of [
    "index.html",
    "workbench.css",
    "assets/workbench-client.js",
  ]) {
    await t.test(`UI配布物欠落で起動しない: ${file}`, async (context) => {
      const unavailable = path.join(distribution, file);
      const originalRead = fs.promises.readFile;
      const read = context.mock.method(
        fs.promises,
        "readFile",
        async (...args: Parameters<typeof originalRead>) => {
          if (args[0] === unavailable) throw new Error("fixture_asset_missing");
          return originalRead(...args);
        },
      );
      syncBuiltinESMExports();
      try {
        await assert.rejects(
          startWorkbench({
            workbenchAssets: testWorkbenchAssets,
            workingDirectory: repositoryRoot,
          }),
          {
            message: "workbench_client_asset_unavailable",
          },
        );
      } finally {
        read.mock.restore();
        syncBuiltinESMExports();
      }
    });
  }
  await t.test("公式ロゴの欠落で起動しない", async () => {
    await assert.rejects(
      startWorkbench({
        workbenchAssets: {
          ...testWorkbenchAssets,
          logoFile: path.join(distribution, "missing-logo.jpg"),
        },
        workingDirectory: repositoryRoot,
      }),
      { message: "workbench_official_logo_unavailable" },
    );
  });
  const handle = await startWorkbench({
    workbenchAssets: testWorkbenchAssets,
    workingDirectory: repositoryRoot,
  });
  try {
    assert.match(handle.baseUrl, /^http:\/\/127\.0\.0\.1:\d+$/u);
    const shell = await requestRaw(handle.baseUrl, "/");
    const model = await requestSingleSession(handle.baseUrl);
    assert.equal(model.recordActionsConfigured, true);
    const context = await requestRepositoryContext(
      handle.baseUrl,
      model.repositoryId,
    );
    const serializedModel = JSON.stringify(context);
    assert.equal(shell.status, 200);
    assert.deepEqual(
      shell.body,
      await readFile(path.join(distribution, "index.html")),
    );
    assert.match(
      shell.body.toString("utf8"),
      /<title>CRDD Workbench<\/title>/u,
    );
    const configuredModels = await requestResource<AiSelectionResourceResponse>(
      handle.baseUrl,
      `/api/repositories/${model.repositoryId}/ai-selection`,
    );
    assert.ok(
      configuredModels.catalog.catalog.models.some(
        (model) => model.modelIdentifier === "gpt-5.5",
      ),
    );
    assert.equal(Object.hasOwn(model, "logoPath"), false);
    assert.equal(model.repositoryId, "qual-lab.crdd-standard");
    assert.match(serializedModel, /今どうなっているか/u);
    assert.match(serializedModel, /何が危ない、または止まっているか/u);
    assert.equal(Object.hasOwn(model, "executionActivity"), false);
    const planResponse = await requestRaw(
      handle.baseUrl,
      `/api/repositories/${model.repositoryId}/milestones/current`,
    );
    assert.equal(planResponse.status, 200);
    const current = JSON.parse(planResponse.body.toString("utf8"));
    assert.equal(current.repositoryId, model.repositoryId);
    assert.equal(Object.hasOwn(current, "state"), false);
    const projection = (await readRepositoryReleaseProjection(repositoryRoot))
      .projection;
    assert.ok(projection);
    const { targetVersion, ...releasePlan } = projection;
    assert.equal(targetVersion, current.milestone.milestoneId);
    assert.deepEqual(current.releasePlan, releasePlan);

    assert.match(shell.body.toString("utf8"), /data-workbench-react-root/u);
    assert.match(
      shell.body.toString("utf8"),
      /<script\b(?=[^>]*\btype="module")[^>]*\bsrc="\/assets\/workbench-client\.js"[^>]*><\/script>/u,
    );
    assert.match(
      shell.body.toString("utf8"),
      /<link\b(?=[^>]*\brel="stylesheet")[^>]*\bhref="\/workbench\.css"[^>]*>/u,
    );
    assert.match(shell.body.toString("utf8"), /aria-live="polite"/u);
    assert.match(shell.body.toString("utf8"), /Workbenchを読み込んでいます。/u);
    assert.equal(shell.headers["content-type"], "text/html; charset=utf-8");
    assert.match(
      String(shell.headers["content-security-policy"]),
      /default-src 'self'/u,
    );
    assert.match(
      String(shell.headers["content-security-policy"]),
      /script-src 'self'/u,
    );

    const client = await requestRaw(
      handle.baseUrl,
      "/assets/workbench-client.js",
    );
    assert.equal(client.status, 200);
    assert.equal(
      client.headers["content-type"],
      "text/javascript; charset=utf-8",
    );
    assert.deepEqual(
      client.body,
      await readFile(path.join(distribution, "assets/workbench-client.js")),
    );

    const unlistedClientAsset = await requestRaw(
      handle.baseUrl,
      "/assets/other-client.js",
    );
    assert.equal(unlistedClientAsset.status, 404);
    const index = await requestRaw(handle.baseUrl, "/index.html");
    assert.equal(index.status, 200);
    assert.deepEqual(index.body, shell.body);

    const css = await requestRaw(handle.baseUrl, "/workbench.css");
    assert.equal(css.status, 200);
    assert.equal(css.headers["content-type"], "text/css; charset=utf-8");
    assert.deepEqual(
      css.body,
      await readFile(path.join(distribution, "workbench.css")),
    );
    const cssHead = await requestRaw(handle.baseUrl, "/workbench.css", "HEAD");
    assert.equal(cssHead.status, 200);
    assert.equal(cssHead.headers["content-length"], String(css.body.length));
    assert.equal(cssHead.body.length, 0);

    const logo = await requestRaw(
      handle.baseUrl,
      "/assets/crdd-brand-icon.jpg",
    );
    assert.equal(logo.status, 200);
    assert.equal(logo.headers["content-type"], "image/jpeg");
    assert.ok(logo.body.byteLength > 0);
    assert.deepEqual(logo.body, await readFile(testWorkbenchAssets.logoFile));

    const roadmap = await requestRaw(
      handle.baseUrl,
      "/owner-artifact?path=99_Roadmap%2F01_Roadmap.md",
    );
    assert.equal(roadmap.status, 200);
    assert.equal(roadmap.headers["content-type"], "text/html; charset=utf-8");
    assert.match(roadmap.body.toString("utf8"), /data-workbench-react-root/u);
    const home = await requestSingleSession(handle.baseUrl);
    const artifacts = `/api/repositories/${home.repositoryId}/artifacts`;
    const listing = await requestRaw(handle.baseUrl, artifacts);
    assert.equal(listing.status, 200);
    const list = JSON.parse(listing.body.toString("utf8"));
    assert.deepEqual(Object.keys(list).sort(), ["catalog", "repositoryId"]);
    assert.equal(list.repositoryId, home.repositoryId);
    assert.equal(list.catalog.state, "available");
    assert.ok(
      list.catalog.artifacts.some(
        (artifact: { relativePath: string }) =>
          artifact.relativePath === "99_Roadmap/01_Roadmap.md",
      ),
    );
    const listHead = await requestRaw(handle.baseUrl, artifacts, "HEAD");
    assert.equal(listHead.status, 200);
    assert.equal(listHead.body.length, 0);
    assert.equal(
      (await requestRaw(handle.baseUrl, `${artifacts}?other=1`)).status,
      400,
    );
    const roadmapResource = await requestRaw(
      handle.baseUrl,
      `${artifacts}?path=99_Roadmap%2F01_Roadmap.md`,
    );
    assert.equal(roadmapResource.status, 200);
    const roadmapModel = JSON.parse(roadmapResource.body.toString("utf8"));
    assert.equal(roadmapModel.scope, "single");
    assert.match(roadmapModel.markdown, /^# CRDD Roadmap/mu);

    const releaseProjection = await requestRaw(
      handle.baseUrl,
      "/owner-artifact?path=99_Roadmap%2F03_Releases.md",
    );
    assert.equal(releaseProjection.status, 200);
    const releaseResource = await requestRaw(
      handle.baseUrl,
      `${artifacts}?path=99_Roadmap%2F03_Releases.md`,
    );
    assert.equal(releaseResource.status, 200);
    const releaseModel = JSON.parse(releaseResource.body.toString("utf8"));
    assert.equal(releaseModel.scope, "single");
    assert.match(releaseModel.markdown, /^# CRDD Releases/mu);

    const arbitraryDocument = await requestRaw(
      handle.baseUrl,
      `${artifacts}?path=package.json`,
    );
    assert.equal(arbitraryDocument.status, 400);

    const traversal = await requestRaw(
      handle.baseUrl,
      `${artifacts}?path=..%2Foutside.md`,
    );
    assert.equal(traversal.status, 400);

    const health = await requestRaw(handle.baseUrl, "/health");
    assert.deepEqual(JSON.parse(health.body.toString("utf8")), {
      contract: "crdd/server/health",
      status: "ready",
      mode: "repository",
    });

    const head = await requestRaw(handle.baseUrl, "/index.html", "HEAD");
    assert.equal(head.status, 200);
    assert.equal(head.body.byteLength, 0);

    const post = await requestRaw(handle.baseUrl, "/", "POST");
    assert.equal(post.status, 405);
    assert.equal(post.headers.allow, "GET, HEAD");
  } finally {
    await handle.close();
  }
});

/**
 * Route分割の前後でraw URLの解釈とMethod拒否を維持する。
 * @responsibility dot segment・absolute-form・HEADを別操作へ読み替えず、同じ前段から処理する。
 * @trace ERB-IT-021
 * @precondition localhost Serverだけを起動し、処置前拒否に使う不正Workspace Formを用意する。
 * @stimulus 正規化を要するraw Path、管理GETとHEAD、未登録の経路、二重slashを含む絶対URLを逐次要求する。
 * @observation HTTP状態・固定本文・管理の非秘密な未構成結果を取得する。
 * @oracle Workspace不正入力は400、未登録APIはHEADも含め404。二重slash Pathは正常入口へ変化せず、操作を発行しない。
 * @cleanup finallyで所有Serverをjoinし、終了後の接続拒否を確認する。
 * @boundary raw HTTPと現在のURL解釈・操作別Handler。外部AI・Docker・保存は使用しない。
 */
test("Route分割はraw URLを正規化し、未登録APIと既知経路の非対応メソッドを区別する", async () => {
  const handle = await startWorkbench({
    workbenchAssets: testWorkbenchAssets,
    workingDirectory: repositoryRoot,
  });
  try {
    const model = await requestSingleSession(handle.baseUrl);
    const workspacePath = `/api/repositories/${model.repositoryId}/workspaces`;
    for (const requestPath of [
      `/x/..${workspacePath}`,
      `/x/%2e%2e${workspacePath}`,
      `http://workbench.invalid/x/..${workspacePath}`,
    ]) {
      const result = await requestTransport(
        handle.baseUrl,
        requestPath,
        "POST",
        "null",
        {
          Origin: handle.baseUrl,
          "Content-Type": "application/json",
          "x-crdd-action-token": model.actionToken,
        },
      );
      assert.equal(result.status, 400, requestPath);
      assert.equal(result.body.toString("utf8"), '{"error":"invalid_request"}');
    }
    const current = await requestRaw(
      handle.baseUrl,
      "/x/../api/unregistered-fixture?view=current",
    );
    assert.equal(current.status, 404);
    assert.deepEqual(JSON.parse(current.body.toString()), {
      error: "resource_not_found",
    });
    const head = await requestRaw(
      handle.baseUrl,
      "/x/../api/unregistered-fixture?view=current",
      "HEAD",
    );
    assert.equal(head.status, 404);
    assert.equal(head.body.byteLength, 0);
    // 未登録の経路は、APIなら固定JSONの404、それ以外は配信物でなければ固定本文の404。
    const unlistedPage = await requestRaw(
      handle.baseUrl,
      "http://workbench.invalid/x/../unregistered-fixture/action",
      "POST",
    );
    assert.equal(unlistedPage.status, 404);
    assert.equal(unlistedPage.body.toString("utf8"), "not_found\n");
    for (const method of ["GET", "POST"]) {
      const unlistedApi = await requestRaw(
        handle.baseUrl,
        "http://synthetic.invalid/x/../api/unregistered-fixture",
        method,
      );
      assert.equal(unlistedApi.status, 404, method);
      assert.deepEqual(JSON.parse(unlistedApi.body.toString("utf8")), {
        error: "resource_not_found",
      });
    }
    for (const path of ["health", "api/session"]) {
      const result = await requestRaw(
        handle.baseUrl,
        `http://synthetic.invalid//shadow/${path}`,
      );
      assert.equal(result.status, 404, path);
    }
    // 登録済みの書込み経路も、二重slashの前置や末尾のslashでは別の経路として扱わない。
    for (const operation of [
      `api/repositories/${model.repositoryId}/workspaces`,
      `api/repositories/${model.repositoryId}/workspaces/direct/staging`,
    ]) {
      const shadow = await requestRaw(
        handle.baseUrl,
        `http://synthetic.invalid//shadow/${operation}`,
        "POST",
      );
      assert.equal(shadow.status, 404, operation);
      const trailing = await requestRaw(
        handle.baseUrl,
        `/${operation}/`,
        "POST",
      );
      assert.equal(trailing.status, 404, operation);
    }
    const normalized = await requestRaw(
      handle.baseUrl,
      `http://synthetic.invalid/x/../api/repositories/${model.repositoryId}/workspaces/direct/staging`,
      "POST",
    );
    assert.equal(normalized.status, 403);
    assert.deepEqual(JSON.parse(normalized.body.toString("utf8")), {
      error: "repository_action_rejected",
    });
  } finally {
    await handle.close();
  }
  await assert.rejects(requestRaw(handle.baseUrl, "/"));
});

/**
 * リポジトリ横断表示を単体表示と区別して描画することを検証する。
 *
 * @responsibility 許可済みProject、Source Coverageおよび部分状態をWorkbenchへ意味を変えずに搬送する。
 * @trace PPR-IT-002
 * @precondition 現在Repository Contextを含む許可済みPortfolio Projectionを用意する。
 * @stimulus Portfolio付きでWorkbenchを開始しShellを要求する。
 * @observation Project Identity、Source、状態およびFederation表示を観測する。
 * @oracle Projection内の値が表示され、単一Scoreや非開示Projectが追加されない。
 * @cleanup Workbench Handleを閉じる。
 * @boundary PPR-IT-002=Direct Boundary: workbench Test Source→対象契約
 */
test("許可済みPortfolioをSource Coverage付きで表示する", async () => {
  const surface = await readLocalProjectContextDocument(repositoryRoot);
  const handle = await startWorkbench({
    workbenchAssets: testWorkbenchAssets,
    workingDirectory: repositoryRoot,
    portfolio: {
      projects: [
        {
          projectId: surface.projectId,
          state: "partial" as const,
          sources: [
            {
              repositoryId: surface.repositoryId,
              revision: "test-revision",
              state: "complete" as const,
              repositoryRole: surface.repositoryRole,
              context: surface,
            },
            {
              repositoryId: "visible-missing-source",
              revision: null,
              state: "missing" as const,
              repositoryRole: null,
              context: null,
            },
          ],
        },
        ...Array.from({ length: 21 }, (_, index) => ({
          projectId: `PRJ-${String(100000 + index)}`,
          state: "partial" as const,
          sources: [
            {
              repositoryId: `visible-source-${String(index + 1).padStart(2, "0")}`,
              revision: null,
              state: "missing" as const,
              repositoryRole: null,
              context: null,
            },
          ],
        })),
      ].sort((left, right) => left.projectId.localeCompare(right.projectId)),
    },
  });
  try {
    const model = await requestSingleSession(handle.baseUrl);
    assert.equal(model.recordActionsConfigured, false);
    assert.deepEqual(model.repositoryActions, []);
    const readProjects = async (query: string) => {
      const reply = await requestRaw(handle.baseUrl, `/api/projects?${query}`);
      assert.equal(reply.status, 200);
      return JSON.parse(reply.body.toString("utf8"));
    };
    const page = await readProjects("limit=20");
    assert.equal(page.projects.length, 20);
    assert.notEqual(page.nextCursor, null);
    const next = await readProjects(
      `limit=20&cursor=${encodeURIComponent(page.nextCursor)}`,
    );
    assert.equal(next.projects.length, 2);
    assert.equal(next.nextCursor, null);
    const q = `q=${encodeURIComponent(surface.projectId)}&state=partial`;
    const filtered = await readProjects(q);
    assert.deepEqual(
      filtered.projects.map(
        (project: { projectId: string }) => project.projectId,
      ),
      [surface.projectId],
    );
    assert.equal(filtered.projects[0]?.state, "partial");
    assert.equal(filtered.projects[0]?.sources.length, 2);
    assert.equal(
      filtered.projects[0]?.sources[1]?.repositoryId,
      "visible-missing-source",
    );
    assert.equal(filtered.projects[0]?.sources[1]?.state, "missing");
    assert.equal(
      Object.hasOwn(filtered.projects[0]?.sources[0], "context"),
      false,
    );
    const mismatchedCursor = Buffer.from(
      JSON.stringify(["different-query", "partial", "", surface.projectId]),
      "utf8",
    ).toString("base64url");
    const rejectedCursor = await readProjects(
      `${q}&cursor=${encodeURIComponent(mismatchedCursor)}`,
    );
    assert.equal(rejectedCursor.cursorInvalid, true);
    assert.deepEqual(rejectedCursor.projects, []);
    const detail = await requestRaw(
      handle.baseUrl,
      `/api/projects/${encodeURIComponent(surface.projectId)}`,
    );
    assert.equal(detail.status, 200);
    const project = JSON.parse(detail.body.toString("utf8"));
    assert.equal(project.projectId, surface.projectId);
    assert.equal(project.sources.length, 2);
    assert.equal(
      project.sources[0]?.context?.scenes[0]?.title,
      "今どうなっているか",
    );
    assert.equal(project.sources[1]?.context, null);
    const undisclosed = await requestRaw(
      handle.baseUrl,
      "/api/projects/PRJ-UNDISCLOSED",
    );
    assert.equal(undisclosed.status, 404);
  } finally {
    await handle.close();
  }
});

/**
 * 共有の未認証要求はリポジトリ操作を開始しない。 @trace ARCH-000013
 */
test("共有の未認証要求はリポジトリ操作で管理状態を読まず保存しない", async (t) => {
  const area = createRepositoryTestDirectory("workbench-am-");
  const directory = area.path;
  t.after(() => area.cleanup());
  const adminId = "00000000-0000-4000-8000-000000000003";
  const developerId = "00000000-0000-4000-8000-000000000004";
  const state: AccessManagementState = {
    contract: "crdd-access-management/state",
    revision: 2,
    operationId: "00000000-0000-4000-8000-000000000001",
    users: [
      { userId: adminId, username: "管理者", role: "administrator" },
      { userId: developerId, username: "開発者", role: "developer" },
    ],
    registeredRepositories: [],
    initialization: {
      stage: "completed",
      attemptId: "00000000-0000-4000-8000-000000000002",
      initialUserId: adminId,
      connection: "account_confirmed",
    },
  };
  const { root, directory: store } = prepareAccessStore(directory);
  const current = path.join(store, "access-management.json");
  await writeFile(current, JSON.stringify(state));
  const before = await readFile(current);
  const initialEntries = (await readdir(store)).sort();
  const rename = fs.renameSync;
  let publications = 0;
  const observed = t.mock.method(
    fs,
    "renameSync",
    (...args: Parameters<typeof rename>) => {
      if (path.resolve(String(args[1])) === current) publications++;
      return rename(...args);
    },
  );
  t.after(() => observed.mock.restore());
  for (const configuration of [{}, { sharedAccessRoot: root }] as const) {
    const start =
      "sharedAccessRoot" in configuration ? startSharedFixture : startWorkbench;
    const handle = await start({
      workingDirectory: repositoryRoot,
      workbenchAssets: testWorkbenchAssets,
      ...configuration,
    });
    try {
      const runningEntries = (await readdir(store)).sort();
      const model =
        "sharedAccessRoot" in configuration
          ? await (async () => {
              const reply = await requestRaw(handle.baseUrl, "/api/session");
              assert.equal(reply.status, 401);
              const session = JSON.parse(reply.body.toString());
              assert.equal(session.error, "login_required");
              return session.details as { actionToken: string };
            })()
          : await requestSingleSession(handle.baseUrl);
      assert.ok("actionToken" in model);
      const headers = {
        Origin: handle.baseUrl,
        "Content-Type": "application/x-www-form-urlencoded",
      };
      const open = fs.openSync;
      let managementReads = 0;
      const stateReads = t.mock.method(
        fs,
        "openSync",
        (...args: Parameters<typeof open>) => {
          if (String(args[0]) === current) managementReads++;
          return open(...args);
        },
      );
      syncBuiltinESMExports();
      try {
        fs.closeSync(fs.openSync(current, "r"));
        assert.equal(managementReads, 1);
        managementReads = 0;
        if ("sharedAccessRoot" in configuration) {
          const stage = await requestTransport(
            handle.baseUrl,
            "/api/repositories/repository.fixture/workspaces/direct/staging",
            "POST",
            JSON.stringify({ path: "work.txt" }),
            {
              ...headers,
              "Content-Type": "application/json",
              "X-CRDD-Action-Token": model.actionToken,
            },
          );
          assert.equal(stage.status, 401);
          assert.deepEqual(JSON.parse(stage.body.toString()), {
            error: "login_required",
          });
        }
      } finally {
        stateReads.mock.restore();
        syncBuiltinESMExports();
      }
      assert.equal(managementReads, 0);
      assert.equal(publications, 0);
      assert.deepEqual(await readFile(current), before);
      assert.deepEqual((await readdir(store)).sort(), runningEntries);
    } finally {
      await handle.close();
    }
    assert.deepEqual((await readdir(store)).sort(), initialEntries);
  }
});

/**
 * Workbench操作Tokenを通じて選択PathだけをStage・Commitできることを検証する。
 *
 * @responsibility Browser Form→Workbench Application→Version Control Portの直接搬送と再観測を検証する。
 * @trace RFD-IT-014
 * @precondition Repository-local試験領域にProject Context、公式Logoおよび未反映変更を持つ実Git Repositoryを構築する。
 * @stimulus 不正Token、正しいTokenでStage、続けてCommitをHTTP Formから要求する。
 * @observation HTTP結果、再描画したStaged状態および操作結果を観測する。
 * @oracle 不正TokenはEffect 0で拒否され、正しいTokenでは選択Pathだけが処置される。
 * @cleanup Workbenchを閉じ、Fixtureを再帰削除する。
 * @boundary RFD-IT-014=Direct Boundary: workbench Test Source→対象契約
 */
test("Token付きRepository操作で選択PathだけをStage・Commit・通常公開する", async (t) => {
  const fixtureArea = createRepositoryTestDirectory("workbench-repository-");
  const fixture = fixtureArea.path;
  const remoteArea = createRepositoryTestDirectory("workbench-remote-");
  const remote = remoteArea.path;
  let handle: Awaited<ReturnType<typeof startWorkbench>> | null = null;
  try {
    await mkdir(
      path.join(
        fixture,
        "04_UI",
        "Definitions",
        "UI-000024",
        "Assets",
        "Logos",
      ),
      {
        recursive: true,
      },
    );
    await copyFile(
      path.join(
        repositoryRoot,
        "04_UI",
        "Definitions",
        "UI-000024",
        "Assets",
        "Logos",
        "crdd.jpg",
      ),
      path.join(
        fixture,
        "04_UI",
        "Definitions",
        "UI-000024",
        "Assets",
        "Logos",
        "crdd.jpg",
      ),
    );
    await writeFile(
      path.join(fixture, "PROJECT_CONTEXT.md"),
      await readFile(path.join(repositoryRoot, "PROJECT_CONTEXT.md"), "utf8"),
      "utf8",
    );
    await writeFile(path.join(fixture, "work.txt"), "base\n", "utf8");
    git(fixture, "init", "--initial-branch=main");
    git(fixture, "config", "user.name", "CRDD Test");
    git(fixture, "config", "user.email", "crdd-test@example.invalid");
    git(fixture, "add", ".");
    git(fixture, "commit", "--quiet", "--message", "base");
    git(remote, "init", "--bare");
    git(fixture, "remote", "add", "origin", remote);
    git(fixture, "push", "--quiet", "--set-upstream", "origin", "main");
    await writeFile(path.join(fixture, "work.txt"), "changed\n", "utf8");

    handle = await startWorkbench({
      workbenchAssets: testWorkbenchAssets,
      workingDirectory: fixture,
    });
    const initial = await requestSingleSession(handle.baseUrl);
    const token = initial.actionToken;
    const repositoryPath = `/api/repositories/${initial.repositoryId}`;
    const readFiles = (suffix: string, method = "GET") =>
      fetch(
        `${handle?.baseUrl}${repositoryPath}/workspaces/direct/status${suffix}`,
        {
          method,
        },
      );
    const readDirectTree = (query = "", method = "GET") =>
      fetch(
        `${handle?.baseUrl}${repositoryPath}/workspaces/direct/tree${query}`,
        { method },
      );
    const readDirectDiff = (
      query = "?comparison=staging&path=work.txt",
      method = "GET",
    ) =>
      fetch(
        `${handle?.baseUrl}${repositoryPath}/workspaces/direct/diff${query}`,
        { method },
      );
    // Manifestがなければ、Directも理由付きで読まない。
    const withoutManifest = await readDirectTree();
    assert.equal(withoutManifest.status, 403);
    assert.deepEqual(await withoutManifest.json(), {
      error: "repository_manifest_missing",
    });
    const manifestPath = path.join(
      fixture,
      ".crdd",
      "config",
      "repository-manifest.json",
    );
    await mkdir(path.dirname(manifestPath), { recursive: true });
    const startupContext = await requestRepositoryContext(
      handle.baseUrl,
      initial.repositoryId,
    );
    const manifest = {
      repositoryId: initial.repositoryId,
      projectId: startupContext.projectId,
      repositoryRole: startupContext.repositoryRole,
    };
    const replaceManifest = (repositoryId: string) =>
      fs.writeFileSync(
        manifestPath,
        JSON.stringify({ ...manifest, repositoryId }),
      );
    replaceManifest(manifest.repositoryId);
    const dedicatedTree = await readDirectTree();
    assert.equal(dedicatedTree.status, 200);
    const tree = await dedicatedTree.json();
    assert.equal(tree.workspaceId, "direct");
    assert.equal(tree.kind, "tree");
    assert.ok(
      tree.tree.entries.some(
        (entry: { path: string }) => entry.path === "work.txt",
      ),
    );
    assert.equal(Object.hasOwn(tree, "diff"), false);
    const dedicatedDiff = await readDirectDiff();
    assert.equal(dedicatedDiff.status, 200);
    const patch = await dedicatedDiff.json();
    assert.equal(patch.workspaceId, "direct");
    assert.equal(patch.kind, "diff");
    assert.equal(patch.path, "work.txt");
    assert.equal(patch.comparison, "staging");
    assert.equal(patch.stagedPatch, "");
    assert.match(patch.unstagedPatch, /\+changed/u);
    assert.equal(Object.hasOwn(patch, "tree"), false);
    const worktreeResponse = await readFiles("");
    assert.equal(worktreeResponse.status, 200);
    const worktree = await worktreeResponse.json();
    assert.deepEqual(Object.keys(worktree).sort(), [
      "changeSet",
      "publicationTarget",
      "repositoryId",
      "workspaceId",
    ]);
    assert.equal(worktree.repositoryId, initial.repositoryId);
    assert.equal(worktree.workspaceId, "direct");
    assert.deepEqual(Object.keys(worktree.changeSet).sort(), [
      "preparedChanges",
      "revisionChanges",
      "unregisteredPaths",
      "workingChanges",
    ]);
    assert.ok(worktree.changeSet.workingChanges.includes("work.txt"));
    assert.equal((await readFiles("?path=work.txt")).status, 400);
    const head = await readDirectTree("", "HEAD");
    assert.equal(head.status, 200);
    assert.equal(await head.text(), "");
    const methodNotAllowed = await readDirectDiff("", "POST");
    assert.equal(methodNotAllowed.status, 405);
    assert.equal(methodNotAllowed.headers.get("allow"), "GET, HEAD");
    assert.equal(
      (await readDirectDiff("?comparison=staging&path=work.txt&path=elsewhere"))
        .status,
      400,
    );
    assert.equal((await readDirectTree("?directory=..%2Foutside")).status, 503);
    // DirectもIsolationと同じ認可を通るため、別のRepositoryは他の作業経路と同じ403になる。
    for (const mismatch of [
      await fetch(
        `${handle.baseUrl}/api/repositories/repository.other/workspaces/direct/tree`,
      ),
      await (async () => {
        replaceManifest("repository.changed");
        return readDirectDiff();
      })(),
    ]) {
      assert.equal(mismatch.status, 403);
      assert.deepEqual(await mismatch.json(), {
        error: "execution_definition_unavailable",
      });
    }
    replaceManifest(manifest.repositoryId);
    const originalSpawn = childProcess.spawnSync;
    let changedDuringDiff = false;
    const spawned = t.mock.method(
      childProcess,
      "spawnSync",
      (...args: Parameters<typeof originalSpawn>) => {
        const outcome = originalSpawn(...args);
        if (!changedDuringDiff && args[1]?.includes("--unified=3")) {
          changedDuringDiff = true;
          replaceManifest("repository.changed");
        }
        return outcome;
      },
    );
    syncBuiltinESMExports();
    try {
      const interrupted = await readDirectDiff();
      assert.equal(changedDuringDiff, true);
      assert.equal(interrupted.status, 503);
      assert.deepEqual(await interrupted.json(), {
        error: "workspace_unavailable",
      });
    } finally {
      spawned.mock.restore();
      syncBuiltinESMExports();
      replaceManifest(manifest.repositoryId);
    }
    assert.equal((await readDirectDiff()).status, 200);
    const writeGit = (path: string, body: object, actionToken = token) =>
      fetch(`${handle?.baseUrl}${path}`, {
        method: "POST",
        headers: {
          origin: handle?.baseUrl ?? "",
          "content-type": "application/json",
          "x-crdd-action-token": actionToken,
        },
        body: JSON.stringify(body),
      });
    const context = await requestRepositoryContext(
      handle.baseUrl,
      initial.repositoryId,
    );
    assert.equal(context.repositoryId, initial.repositoryId);
    const rejected = await writeGit(
      `${repositoryPath}/workspaces/direct/staging`,
      { path: "work.txt" },
      "wrong",
    );
    assert.equal(rejected.status, 403);
    assert.deepEqual(await rejected.json(), {
      error: "repository_action_rejected",
    });
    const stagePath = `${repositoryPath}/workspaces/direct/staging`;
    const stageBody = JSON.stringify({ path: "work.txt" });
    const stageHeaders = {
      Origin: handle.baseUrl,
      "Content-Type": "application/json",
      "X-CRDD-Action-Token": token,
    };
    for (const [label, headers] of [
      ["missing origin", { ...stageHeaders, Origin: [] }],
      [
        "duplicate origin",
        { ...stageHeaders, Origin: [handle.baseUrl, handle.baseUrl] },
      ],
      ["mismatched host", { ...stageHeaders, Host: "wrong.invalid" }],
      [
        "duplicate action token",
        { ...stageHeaders, "X-CRDD-Action-Token": [token, token] },
      ],
      [
        "duplicate media type",
        {
          ...stageHeaders,
          "Content-Type": ["application/json", "application/json"],
        },
      ],
    ] satisfies [string, Record<string, string | string[]>][]) {
      const denial = await requestTransport(
        handle.baseUrl,
        stagePath,
        "POST",
        stageBody,
        { ...headers },
      );
      const invalidMedia = label === "duplicate media type";
      assert.equal(denial.status, invalidMedia ? 415 : 403, label);
      assert.deepEqual(
        JSON.parse(denial.body.toString()),
        {
          error: invalidMedia
            ? "invalid_content_type"
            : "repository_action_rejected",
        },
        label,
      );
    }
    assert.equal(git(fixture, "diff", "--cached", "--name-only").trim(), "");
    const wrongRepository = await writeGit(
      "/api/repositories/repo.unknown/workspaces/direct/staging",
      { path: "work.txt" },
    );
    // 未登録の対象への書込みは、権限のない書込みと同じく404で存在を開示しない。
    assert.equal(wrongRepository.status, 404);
    assert.equal((await wrongRepository.json()).error, "resource_not_found");

    const staged = await requestTransport(
      handle.baseUrl,
      stagePath,
      "POST",
      stageBody,
      { ...stageHeaders, "Content-Type": "application/json \t; charset=UTF-8" },
    );
    assert.equal(staged.status, 200);
    assert.equal(
      JSON.parse(staged.body.toString()).reason,
      "prepare_completed",
    );
    const afterStage = await readFiles("");
    assert.equal(afterStage.status, 200);
    assert.deepEqual((await afterStage.json()).changeSet.preparedChanges, [
      "work.txt",
    ]);

    const unstage = (query: string, body?: string) =>
      fetch(`${handle?.baseUrl}${stagePath}${query}`, {
        method: "DELETE",
        headers: {
          origin: handle?.baseUrl ?? "",
          "x-crdd-action-token": token,
          ...(body === undefined ? {} : { "content-type": "application/json" }),
        },
        ...(body === undefined ? {} : { body }),
      });
    assert.equal((await unstage("")).status, 400);
    assert.equal((await unstage("?path=work.txt&path=other.txt")).status, 400);
    assert.equal((await unstage("?path=work.txt", stageBody)).status, 400);
    const unstaged = await unstage("?path=work.txt");
    assert.equal(unstaged.status, 200);
    assert.equal((await unstaged.json()).reason, "unprepare_completed");
    assert.equal((await writeGit(stagePath, { path: "work.txt" })).status, 200);

    const committed = await writeGit(
      `${repositoryPath}/workspaces/direct/commits`,
      {
        message: "workbench commit",
      },
    );
    assert.equal(committed.status, 201);
    assert.equal((await committed.json()).reason, "revision_created");
    const revisionIdentity = git(fixture, "rev-parse", "HEAD");
    const { destinationIdentity } = worktree.publicationTarget;
    const published = await writeGit(
      `${repositoryPath}/workspaces/direct/push`,
      {
        destination: "origin",
        destinationIdentity,
        branch: "main",
        revisionIdentity,
        humanConfirmed: true,
      },
    );
    assert.equal(published.status, 200);
    assert.equal((await published.json()).reason, "publication_confirmed");
    assert.deepEqual(await requestSingleSession(handle.baseUrl), initial);
    assert.equal(git(remote, "rev-parse", "refs/heads/main"), revisionIdentity);

    const staleRevision = git(fixture, "rev-parse", "HEAD^");
    const stalePublication = await writeGit(
      `${repositoryPath}/workspaces/direct/push`,
      {
        destination: "origin",
        destinationIdentity,
        branch: "main",
        revisionIdentity: staleRevision,
        humanConfirmed: true,
      },
    );
    assert.equal(stalePublication.status, 409);
    assert.deepEqual(await stalePublication.json(), {
      error: "publication_revision_changed",
      details: {
        status: "blocked",
        reason: "publication_revision_changed",
        effectIssued: false,
        revisionIdentity: null,
      },
    });
    assert.equal(git(remote, "rev-parse", "refs/heads/main"), revisionIdentity);

    await writeFile(
      path.join(fixture, "after-publication.txt"),
      "new\n",
      "utf8",
    );
    await unlink(path.join(fixture, "PROJECT_CONTEXT.md"));
    const completedWithoutProjectContext = await writeGit(
      `${repositoryPath}/workspaces/direct/staging`,
      { path: "after-publication.txt" },
    );
    assert.equal(completedWithoutProjectContext.status, 200);
    assert.equal(
      (await completedWithoutProjectContext.json()).reason,
      "prepare_completed",
    );
    assert.equal(
      git(fixture, "diff", "--cached", "--name-only"),
      "after-publication.txt",
    );
    const worktreeAfterCommit = await readFiles("");
    assert.equal(worktreeAfterCommit.status, 200);
    assert.deepEqual(
      (await worktreeAfterCommit.json()).changeSet.preparedChanges,
      ["after-publication.txt"],
    );
    await writeFile(manifestPath, "{", "utf8");
    const unavailableWorktree = await readFiles("");
    assert.equal(unavailableWorktree.status, 503);
    assert.deepEqual(await unavailableWorktree.json(), {
      error: "execution_definition_unavailable",
    });
  } finally {
    if (handle !== null) await handle.close();
    fixtureArea.cleanup();
    remoteArea.cleanup();
  }
});

/**
 * WorkbenchからTopicを登録・表示・編集・削除するを検証する。
 *
 * @responsibility WorkbenchからTopicを登録・表示・編集・削除するを検証するの検証責務を所有する。
 * @trace CPR-IT-010
 * @trace CPR-IT-012
 * @precondition 対象契約を再現できる固定入力と依存を用意する。
 * @stimulus WorkbenchからTopicを登録・表示・編集・削除するの対象操作を実行する。
 * @observation 返却値、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionがSummaryの期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成した一時資源、ListenerまたはProcessを清掃する。
 * @boundary CPR-IT-010=Direct Boundary: workbench Test Source→対象契約
 * @boundary CPR-IT-012=Workbench Form→Local保存先故障→固定HTTP応答。
 */
test("WorkbenchからTopicを登録・表示・編集・削除する", async (t) => {
  const area = createRepositoryTestDirectory("workbench-topic-");
  const fixture = area.path;
  let handle: Awaited<ReturnType<typeof startWorkbench>> | null = null;
  /**
   * topic用の試験入力または観測処理を提供する。
   *
   * @responsibility topic用の試験入力または観測処理を提供するの検証責務を所有する。
   * @trace CPR-IT-010
   * @trace CPR-IT-012
   * @precondition 対象契約を再現できる固定入力と依存を用意する。
   * @stimulus topicの対象操作を実行する。
   * @observation 返却値、状態、Effectおよび終了後条件を観測する。
   * @oracle Test本文のassertionがSummaryの期待条件を満たす。
   * @cleanup Test本文または登録済みhookが作成した一時資源、ListenerまたはProcessを清掃する。
   * @boundary CPR-IT-010=Direct Boundary: workbench Test Source→対象契約
   * @boundary CPR-IT-012=Workbench Form→Local保存先故障→固定HTTP応答。
   */
  const topic = (revision: number, state = "open") =>
    `# Workbench Topic\n\n成果物種別: Topic\nTopic ID: \`TOPIC-000042\`\nProject ID: \`qual-lab.crdd\`\n状態: \`${state}\`\n改訂: \`${revision}\`\n維持責任者: \`Project Operator\`\n\n## 1. 現在の論点\n\n### 結論\n\nWorkbench CRUDを確認する。\n\n## 3. 関係\n\n| 関係種別 | 対象ID／参照 | このTopicとの関係 |\n|---|---|---|\n| candidate | \`CHG-000010\` | 採用候補 |\n| related | \`TOPIC-999999\` | 欠落Relationの明示 |\n\n## 4. 次の行動\n\n| 行動 | Owner | 期限／再評価契機 | 完了条件 | 状態 |\n|---|---|---|---|---|\n| 確認する | PM | 次回 | 判断する | \`open\` |\n\n## 5. 終了・昇格\n\n| 項目 | 内容 |\n|---|---|\n| 処置 | \`N/A: open／waitingでは未処置\` |\n| 昇格先 | \`N/A: 未昇格\` |\n| 終了理由 | \`N/A: 未終了\` |\n| 残る影響 | \`N/A: 未終了\` |\n`;
  try {
    await mkdir(
      path.join(
        fixture,
        "04_UI",
        "Definitions",
        "UI-000024",
        "Assets",
        "Logos",
      ),
      {
        recursive: true,
      },
    );
    await copyFile(
      path.join(
        repositoryRoot,
        "04_UI",
        "Definitions",
        "UI-000024",
        "Assets",
        "Logos",
        "crdd.jpg",
      ),
      path.join(
        fixture,
        "04_UI",
        "Definitions",
        "UI-000024",
        "Assets",
        "Logos",
        "crdd.jpg",
      ),
    );
    await writeFile(
      path.join(fixture, "PROJECT_CONTEXT.md"),
      await readFile(path.join(repositoryRoot, "PROJECT_CONTEXT.md"), "utf8"),
      "utf8",
    );
    await mkdir(path.join(fixture, "99_Roadmap", "Changes", "CHG-000010"), {
      recursive: true,
    });
    await writeFile(
      path.join(fixture, "99_Roadmap", "Changes", "CHG-000010", "change.md"),
      "# Workbench Relation Change\n",
      "utf8",
    );
    await copyRecordFixtureManifest(fixture);
    git(fixture, "init", "--initial-branch=main");
    git(fixture, "config", "--local", "user.email", "fixture@example.invalid");
    const listen = Server.prototype.listen;
    let listener: Server | undefined;
    const observeListener = t.mock.method(
      Server.prototype,
      "listen",
      function (this: Server, ...args: unknown[]) {
        listener = this;
        return Reflect.apply(listen, this, args);
      },
    );
    handle = await startWorkbench({
      workbenchAssets: testWorkbenchAssets,
      workingDirectory: fixture,
      apiDocumentation: true,
    }).finally(() => observeListener.mock.restore());
    assert.ok(listener);
    const initial = await requestSingleSession(handle.baseUrl);
    const base = handle.baseUrl;
    const repository = `/api/repositories/${initial.repositoryId}`;
    const topics = `${repository}/topics`;
    const spec = await requestResource<RecordOpenApi>(base, "/openapi.json");
    const documentedPath = "/api/repositories/{repositoryId}/topics";
    const successSchema = (path: string, method: string, status: number) =>
      spec.paths[path]?.[method]?.responses[status]?.content["application/json"]
        .schema;
    const check = async (
      path: string,
      method: string,
      status: number,
      body: unknown,
    ) => {
      const schema = successSchema(path, method, status);
      assert.ok(schema, `${method} ${path} ${status}`);
      await assertRecordSchema(schema, body);
    };
    // 未更新の子はマージした場合だけ返し、空の一覧は返さない。
    const mergeSchema = successSchema(
      "/api/repositories/{repositoryId}/workspaces/{workspaceId}/merge",
      "post",
      200,
    );
    assert.ok(mergeSchema);
    const mergeIssues = async (value: object) =>
      (await fromJsonSchema(mergeSchema)["~standard"].validate(value)).issues;
    const mergeBase = {
      head: "a".repeat(40),
      sourceCommit: "b".repeat(40),
      sourceWorkspaceId: "12345678-0000-4000-8000-000000000001",
      workspaceId: "direct",
    };
    for (const value of [
      { status: "merged", ...mergeBase },
      { status: "merged", ...mergeBase, staleSubmodules: ["deps/lib"] },
      { status: "already_integrated", ...mergeBase },
    ])
      assert.equal(await mergeIssues(value), undefined, JSON.stringify(value));
    for (const value of [
      { status: "merged", ...mergeBase, staleSubmodules: [] },
      {
        status: "already_integrated",
        ...mergeBase,
        staleSubmodules: ["deps/lib"],
      },
    ])
      assert.notEqual(
        await mergeIssues(value),
        undefined,
        JSON.stringify(value),
      );
    const topicPath = `${topics}/TOPIC-000042`;
    const writeRecord = (
      target: string,
      method: string,
      body?: object,
      origin = base,
    ) =>
      requestTransport(base, target, method, JSON.stringify(body), {
        "Content-Type": "application/json",
        Origin: origin,
        "x-crdd-action-token": initial.actionToken,
      });
    const topicManifest = path.join(
      fixture,
      ".crdd",
      "config",
      "repository-manifest.json",
    );
    const validManifest = await readFile(topicManifest);
    for (const [cause, expectedStatus] of [
      ["Gitの本人変更", 404],
      ["Manifest観測不能", 503],
    ] as const) {
      await t.test(
        `Topicの本文待機中に認可を確認できなくなった要求は保存しない（${cause}）`,
        {
          timeout: 10_000,
        },
        async () => {
          let notifyReading!: () => void;
          const bodyReading = new Promise<void>((resolve) => {
            notifyReading = resolve;
          });
          let readingBegan = false;
          const observeBody = (message: IncomingMessage) => {
            if (message.method !== "POST" || message.url !== topics) return;
            message.on("newListener", (event) => {
              if (event === "readable") {
                readingBegan = true;
                notifyReading();
              }
            });
          };
          listener?.prependOnceListener("request", observeBody);
          const data = JSON.stringify({ markdown: topic(1) });
          const outgoing = request(new URL(topics, base), {
            method: "POST",
            headers: {
              Origin: base,
              "Content-Type": "application/json",
              "Content-Length": Buffer.byteLength(data),
              "X-CRDD-Action-Token": initial.actionToken,
              Connection: "close",
            },
          });
          const reply = new Promise<IncomingMessage>((resolve, reject) => {
            outgoing.once("response", resolve);
            outgoing.once("error", reject);
            outgoing.setTimeout(5_000, () =>
              outgoing.destroy(new Error("Topicの本文読取りを観測できない")),
            );
          });
          try {
            outgoing.write(data.slice(0, 1));
            await Promise.race([
              bodyReading,
              reply.then((response) => {
                if (readingBegan) return;
                response.resume();
                assert.fail(`本文の読取り前に応答した: ${response.statusCode}`);
              }),
            ]);
            if (cause === "Gitの本人変更")
              git(
                fixture,
                "config",
                "--local",
                "user.email",
                "next@example.invalid",
              );
            else await writeFile(topicManifest, "invalid", "utf8");
            outgoing.end(data.slice(1));
            const rejected = await reply;
            const chunks: Buffer[] = [];
            for await (const chunk of rejected) chunks.push(Buffer.from(chunk));
            assert.equal(rejected.statusCode, expectedStatus);
            assert.deepEqual(
              JSON.parse(Buffer.concat(chunks).toString("utf8")),
              {
                error: "record_unavailable",
              },
            );
            assert.equal(
              fs.existsSync(
                path.join(fixture, "22_Topics", "TOPIC-000042", "topic.md"),
              ),
              false,
            );
          } finally {
            outgoing.destroy();
            listener?.off("request", observeBody);
            if (cause === "Gitの本人変更")
              git(
                fixture,
                "config",
                "--local",
                "user.email",
                "fixture@example.invalid",
              );
            else await writeFile(topicManifest, validManifest);
          }
        },
      );
    }
    const create = await writeRecord(topics, "POST", { markdown: topic(1) });
    assert.equal(create.status, 201);
    await check(
      documentedPath,
      "post",
      201,
      JSON.parse(create.body.toString("utf8")),
    );
    const [page, concurrent] = await Promise.all([
      requestResource<TopicMeetingPage>(base, topics),
      requestResource<TopicMeetingPage>(base, topics),
    ]);
    assert.match(JSON.stringify(page.records[0]), /"topicId":"TOPIC-000042"/u);
    await check(documentedPath, "get", 200, page);
    assert.equal(page.records[0]?.summary, "Workbench CRUDを確認する。");
    assert.deepEqual(concurrent, page);
    assert.deepEqual(
      await requestResource<TopicMeetingPage>(base, topics),
      page,
    );
    for (const query of [
      "topicQuery=Workbench",
      "repositoryId=repo&repositoryId=repo",
      "repositoryId=",
    ]) {
      assert.equal(
        (await requestRaw(base, `${repository}/context?${query}`)).status,
        400,
      );
    }
    const filtered = await requestResource<TopicMeetingPage>(
      handle.baseUrl,
      `${topics}?query=Workbench&states=open&owner=Project%20Operator&sort=title_asc`,
    );
    assert.match(
      JSON.stringify(filtered.records[0]),
      /"topicId":"TOPIC-000042"/u,
    );
    const source = path.join(fixture, "22_Topics", "TOPIC-000042", "topic.md");
    const readFileSync = fs.readFileSync;
    let sourceReads = 0;
    const observeSource = t.mock.method(
      fs,
      "readFileSync",
      (...args: Parameters<typeof fs.readFileSync>) => {
        if (args[0] === source) sourceReads++;
        return readFileSync(...args);
      },
    );
    syncBuiltinESMExports();
    const detail = await requestRaw(handle.baseUrl, topicPath).finally(() => {
      observeSource.mock.restore();
      syncBuiltinESMExports();
    });
    assert.equal(sourceReads, 1);
    await check(
      `${documentedPath}/{topicId}`,
      "get",
      200,
      JSON.parse(detail.body.toString("utf8")),
    );
    assert.equal(detail.status, 200);
    const recordDetail = JSON.parse(detail.body.toString("utf8"));
    assert.equal(recordDetail.record.topicId, "TOPIC-000042");
    assert.equal(recordDetail.repositoryId, initial.repositoryId);
    assert.equal(recordDetail.writable, true);
    assert.equal(recordDetail.relations[0]?.id, "CHG-000010");
    assert.equal(recordDetail.relations[0]?.state, "available");
    assert.match(recordDetail.markdown, /Workbench CRUD/u);
    let revokedDuringRead = false;
    const changePrincipalOnRead = t.mock.method(
      fs,
      "readFileSync",
      (...args: Parameters<typeof fs.readFileSync>) => {
        const value = readFileSync(...args);
        if (!revokedDuringRead && args[0] === source) {
          revokedDuringRead = true;
          git(
            fixture,
            "config",
            "--local",
            "user.email",
            "other@example.invalid",
          );
        }
        return value;
      },
    );
    syncBuiltinESMExports();
    try {
      const revoked = await requestRaw(handle.baseUrl, topicPath);
      assert.equal(revokedDuringRead, true);
      assert.equal(revoked.status, 503);
      assert.deepEqual(JSON.parse(revoked.body.toString("utf8")), {
        error: "record_unavailable",
      });
    } finally {
      changePrincipalOnRead.mock.restore();
      syncBuiltinESMExports();
      git(
        fixture,
        "config",
        "--local",
        "user.email",
        "fixture@example.invalid",
      );
    }
    const change = await requestRaw(handle.baseUrl, "/change?id=CHG-000010");
    assert.equal(change.status, 200);
    assert.match(change.body.toString("utf8"), /data-workbench-react-root/u);
    const changes = `/api/repositories/${initial.repositoryId}/changes`;
    const changeResource = await requestRaw(
      handle.baseUrl,
      `${changes}/CHG-000010`,
    );
    assert.equal(changeResource.status, 200);
    const changeModel = JSON.parse(changeResource.body.toString("utf8"));
    assert.equal(changeModel.scope, "single");
    assert.match(changeModel.markdown, /Workbench Relation Change/u);
    const missingChange = await requestRaw(
      handle.baseUrl,
      `${changes}/CHG-999999`,
    );
    assert.equal(missingChange.status, 404);
    const missingDetail = await requestRaw(
      handle.baseUrl,
      `${topics}/TOPIC-999999`,
    );
    assert.equal(missingDetail.status, 404);
    const update = await writeRecord(topicPath, "PATCH", {
      markdown: topic(1, "waiting"),
    });
    assert.equal(update.status, 200);
    const updated = await requestResource<TopicMeetingPage>(base, topics);
    assert.equal(updated.records[0]?.state, "waiting");
    const conflict = await writeRecord(topicPath, "PATCH", {
      clientNote: "unknown field",
      markdown: topic(3),
    });
    assert.equal(conflict.status, 400);
    const conflicted = await requestResource<TopicMeetingPage>(base, topics);
    assert.equal(conflicted.records[0]?.revision, 2);
    const promote = await writeRecord(`${topicPath}/promote`, "POST", {
      changeId: "CHG-000010",
      reason: "具体的な変更を採用した",
      remainingResponsibility: "CHG完了後にCloseを判断する",
    });
    assert.equal(promote.status, 200);
    const promoted = await requestRaw(handle.baseUrl, topicPath);
    assert.equal(promoted.status, 200);
    const promotedRecord = JSON.parse(promoted.body.toString("utf8"));
    assert.equal(promotedRecord.record.state, "promoted");
    assert.ok(
      promotedRecord.relations.some(
        (relation: { id: string }) => relation.id === "CHG-000010",
      ),
    );
    const unconfirmedDelete = await writeRecord(topicPath, "DELETE", {});
    assert.equal(unconfirmedDelete.status, 400);
    const unconfirmed = await requestResource<TopicMeetingPage>(base, topics);
    assert.equal(unconfirmed.records[0]?.revision, 3);
    const meetings = `${repository}/meetings`;
    const referringMeeting = `# 参照する会議

成果物種別: Meeting
Meeting ID: \`MTG-000042\`
Project ID: \`qual-lab.crdd\`
状態: \`recorded\`
開催日時: \`2026-09-27 10:00 JST\`
改訂: \`1\`
維持責任者: \`PM\`

## 1. 目的と要約

### 結論

Topicの参照を確認する。

## 4. Outcome

| Local ID | 種別 | 内容 | 状態 | Owner | 期限／再評価契機 | 追跡先 |
|---|---|---|---|---|---|---|
| \`OUT-001\` | Action | 確認する | \`transferred\` | PM | 次回 | \`TOPIC-000042\` |
`;
    assert.equal(
      (await writeRecord(meetings, "POST", { markdown: referringMeeting }))
        .status,
      201,
    );
    const referenced = await writeRecord(topicPath, "DELETE");
    assert.equal(referenced.status, 409);
    const blocked = JSON.parse(referenced.body.toString("utf8"));
    assert.equal(blocked.details.reason, "record_relations_require_resolution");
    await check(`${documentedPath}/{topicId}`, "delete", 409, blocked);
    assert.equal(
      (await writeRecord(`${meetings}/MTG-000042`, "DELETE")).status,
      200,
    );
    const remove = await writeRecord(topicPath, "DELETE");
    assert.equal(remove.status, 200);
    const deleted = await requestResource<TopicMeetingPage>(base, topics);
    assert.ok(
      deleted.records.every(
        (record) => !("topicId" in record) || record.topicId !== "TOPIC-000042",
      ),
    );
    const topicDirectory = path.join(fixture, "22_Topics");
    const directoryState = await lstat(topicDirectory);
    assert.equal(directoryState.isSymbolicLink(), false);
    assert.equal(directoryState.isDirectory(), true);
    assert.deepEqual(await readdir(topicDirectory), []);
    await rm(topicDirectory, { recursive: true });
    const faultBytes = "owned-storage-fault\n";
    await writeFile(topicDirectory, faultBytes, "utf8");
    const foreignOrigin = await writeRecord(
      topics,
      "POST",
      { markdown: topic(1) },
      "http://127.0.0.1:1",
    );
    assert.equal(foreignOrigin.status, 403);
    assert.deepEqual(JSON.parse(foreignOrigin.body.toString("utf8")), {
      error: "request_rejected",
    });
    const invalidRoute = await writeRecord(`${repository}/unknown`, "POST", {
      markdown: topic(1),
    });
    assert.equal(invalidRoute.status, 404);
    for (const [target, method, body] of [
      [topics, "POST", { operation: "unknown", markdown: topic(1) }],
      [`${topics}/bad`, "PATCH", { markdown: topic(2) }],
      [topicPath, "PATCH", { clientNote: "unknown", markdown: topic(2) }],
      [
        `${topicPath}/promote`,
        "POST",
        { changeId: "bad", reason: "採用", remainingResponsibility: "確認" },
      ],
      [
        `${repository}/meetings/MTG-000042/outcomes/OUT-001/treat`,
        "POST",
        {
          targetKind: "topic",
          targetReference: "bad",
        },
      ],
      [topics, "POST", { markdown: "invalid" }],
      [`${repository}/meetings`, "POST", { markdown: "invalid" }],
    ] as const) {
      const rejected = await writeRecord(target, method, body);
      assert.equal(rejected.status, 400, `${method} ${target}`);
      assert.deepEqual(JSON.parse(rejected.body.toString("utf8")), {
        error: "invalid_request",
      });
      assert.equal(await readFile(topicDirectory, "utf8"), faultBytes);
    }
    const failed = await writeRecord(topics, "POST", { markdown: topic(1) });
    assert.equal(failed.status, 503);
    assert.deepEqual(JSON.parse(failed.body.toString("utf8")), {
      error: "record_unavailable",
    });
    assert.equal(await readFile(topicDirectory, "utf8"), faultBytes);
    const healthy = await requestRaw(
      handle.baseUrl,
      new URL(handle.healthUrl).pathname,
    );
    assert.equal(healthy.status, 200);
    await unlink(topicDirectory);
    const recoveredView = await requestResource<TopicMeetingPage>(base, topics);
    assert.equal(recoveredView.records.length, 0);
  } finally {
    try {
      if (handle !== null) {
        await handle.close();
        const endpoint = new URL(handle.baseUrl);
        await assert.rejects(
          new Promise<void>((_resolve, reject) => {
            const probe = connect({
              host: endpoint.hostname,
              port: Number(endpoint.port),
            });
            probe.once("connect", () => {
              probe.destroy();
              reject(new Error("closed_listener_still_available"));
            });
            probe.once("error", reject);
          }),
          { code: "ECONNREFUSED" },
        );
      }
    } finally {
      area.cleanup();
    }
  }
});

/**
 * WorkbenchからMeeting Outcomeを処置してCloseするを検証する。
 *
 * @responsibility WorkbenchからMeeting Outcomeを処置してCloseするを検証するの検証責務を所有する。
 * @trace CPR-IT-010
 * @precondition 対象契約を再現できる固定入力と依存を用意する。
 * @stimulus WorkbenchからMeeting Outcomeを処置してCloseするの対象操作を実行する。
 * @observation 返却値、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionがSummaryの期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成した一時資源、ListenerまたはProcessを清掃する。
 * @boundary CPR-IT-010=Direct Boundary: workbench Test Source→対象契約
 */
test("WorkbenchからMeeting Outcomeを処置してCloseする", async () => {
  const area = createRepositoryTestDirectory("workbench-meeting-");
  const fixture = area.path;
  let handle: Awaited<ReturnType<typeof startWorkbench>> | null = null;
  const meeting = `# Workbench Meeting\n\n成果物種別: Meeting\nMeeting ID: \`MTG-000042\`\nProject ID: \`qual-lab.crdd\`\n状態: \`recorded\`\n開催日時: \`2026-09-27 10:00 JST\`\n改訂: \`1\`\n維持責任者: \`PM\`\n\n## 1. 目的と要約\n\n### 結論\n\nWorkbench Outcome処置を確認する。\n\n## 4. Outcome\n\n| Local ID | 種別 | 内容 | 状態 | Owner | 期限／再評価契機 | 追跡先 |\n|---|---|---|---|---|---|---|\n| \`OUT-001\` | Action | 確認する | \`pending\` | PM | 次回 | \`N/A: 未移管\` |\n\n## 5. Actionと移管\n\n| Outcome | 処置 | 追跡先 | 完了条件 | 結果 |\n|---|---|---|---|---|\n| \`OUT-001\` | | | | |\n\n## 6. Close・訂正\n\n| 項目 | 内容 |\n|---|---|\n| Close判定 | \`OPEN: Outcome処置後に評価する\` |\n| 未処置Outcome | \`OUT-001\` |\n| 訂正元／訂正先 | \`N/A: 訂正ではない\` |\n| 残る影響 | |\n`;
  try {
    await mkdir(
      path.join(
        fixture,
        "04_UI",
        "Definitions",
        "UI-000024",
        "Assets",
        "Logos",
      ),
      {
        recursive: true,
      },
    );
    await copyFile(
      path.join(
        repositoryRoot,
        "04_UI",
        "Definitions",
        "UI-000024",
        "Assets",
        "Logos",
        "crdd.jpg",
      ),
      path.join(
        fixture,
        "04_UI",
        "Definitions",
        "UI-000024",
        "Assets",
        "Logos",
        "crdd.jpg",
      ),
    );
    await writeFile(
      path.join(fixture, "PROJECT_CONTEXT.md"),
      await readFile(path.join(repositoryRoot, "PROJECT_CONTEXT.md"), "utf8"),
      "utf8",
    );
    git(fixture, "init", "--initial-branch=main");
    git(fixture, "config", "--local", "user.email", "fixture@example.invalid");
    await copyRecordFixtureManifest(fixture);
    await mkdir(path.join(fixture, "99_Roadmap"));
    await copyFile(
      path.join(repositoryRoot, "99_Roadmap", "01_Roadmap.md"),
      path.join(fixture, "99_Roadmap", "01_Roadmap.md"),
    );
    handle = await startWorkbench({
      workbenchAssets: testWorkbenchAssets,
      workingDirectory: fixture,
      apiDocumentation: true,
    });
    const initial = await requestSingleSession(handle.baseUrl);
    const meetings = `/api/repositories/${initial.repositoryId}/meetings`;
    const spec = await requestResource<RecordOpenApi>(
      handle.baseUrl,
      "/openapi.json",
    );
    const outcomeSpec =
      spec.paths[
        "/api/repositories/{repositoryId}/meetings/{meetingId}/outcomes/{outcomeId}/treat"
      ]?.post;
    const headers = {
      "Content-Type": "application/json",
      Origin: handle.baseUrl,
      "x-crdd-action-token": initial.actionToken,
    };
    const create = await requestTransport(
      handle.baseUrl,
      meetings,
      "POST",
      JSON.stringify({ markdown: meeting }),
      headers,
    );
    assert.equal(create.status, 201);
    const treatment = {
      disposition: "completed",
      owner: "PM",
      reviewTrigger: "処置済み",
      targetKind: "none",
      targetReference: "N/A: 完了",
      treatment: "完了",
      completionCondition: "確認済み",
      result: "完了",
      closeMeeting: true,
    };
    const treatmentSchema =
      outcomeSpec?.requestBody?.content["application/json"].schema;
    assert.ok(treatmentSchema);
    await assertRecordSchema(treatmentSchema, treatment);
    const invalid = await fromJsonSchema(treatmentSchema)["~standard"].validate(
      {
        ...treatment,
        targetKind: "topic",
      },
    );
    assert.ok(invalid.issues?.length);
    const treat = await requestTransport(
      handle.baseUrl,
      `${meetings}/MTG-000042/outcomes/OUT-001/treat`,
      "POST",
      JSON.stringify(treatment),
      headers,
    );
    assert.equal(treat.status, 200);
    const treated = JSON.parse(treat.body.toString("utf8"));
    await assertRecordSchema(
      outcomeSpec?.responses[200]?.content["application/json"].schema,
      treated,
    );
    assert.equal(treated.reason, "meeting_outcome_treated");
    const completed = await requestResource<TopicMeetingPage>(
      handle.baseUrl,
      meetings,
    );
    assert.equal(completed.records[0]?.state, "closed");
    assert.match(
      JSON.stringify(completed.records[0]),
      /"pendingOutcomeCount":0/u,
    );
    const filtered = await requestResource<TopicMeetingPage>(
      handle.baseUrl,
      `${meetings}?occurredFrom=2026-09-27&occurredTo=2026-09-27&states=closed&sort=occurred_desc`,
    );
    assert.match(
      JSON.stringify(filtered.records[0]),
      /"meetingId":"MTG-000042"/u,
    );
    const detail = await requestRaw(handle.baseUrl, `${meetings}/MTG-000042`);
    assert.equal(detail.status, 200);
    const meetingDetail = JSON.parse(detail.body.toString("utf8"));
    assert.equal(meetingDetail.record.meetingId, "MTG-000042");
    assert.equal(meetingDetail.record.pendingOutcomeCount, 0);
    assert.equal(meetingDetail.record.occurredAt, "2026-09-27 10:00 JST");
    const manifestPath = path.join(
      fixture,
      ".crdd",
      "config",
      "repository-manifest.json",
    );
    const manifest = await readFile(manifestPath, "utf8");
    const base = handle.baseUrl;
    const basePath = `/api/repositories/${initial.repositoryId}`;
    const detailPath = `${meetings}/MTG-000042`;
    const document = path.join(
      fixture,
      "23_Meetings",
      "MTG-000042",
      "meeting.md",
    );
    const currentBytes = await readFile(document);
    const checkLocalAccess = async (
      statuses: readonly number[],
      writeStatus = 404,
    ) => {
      const routes = [
        [`${basePath}/ai-history`, "crdd.list_ai_history", {}],
        [
          `${basePath}/milestones/current`,
          "crdd.get_milestone",
          { repositoryId: initial.repositoryId, milestoneId: "current" },
        ],
        [detailPath, "crdd.get_meeting", { id: "MTG-000042" }],
        [meetings, "crdd.list_meetings", {}],
      ] as const;
      for (const [[route, name, args], status] of routes.map(
        (entry, index) => [entry, statuses[index]] as const,
      )) {
        const reply = await requestRaw(base, route);
        assert.equal(reply.status, status, route);
        const mcp = await invokeMcpRequest(
          {
            jsonrpc: "2.0",
            id: 1,
            method: "tools/call",
            params: {
              name,
              arguments: args,
              _meta: {
                "io.modelcontextprotocol/protocolVersion":
                  MCP_COORDINATOR_PROTOCOL_VERSION,
                "io.modelcontextprotocol/clientCapabilities": {},
              },
            },
          },
          {
            workAttempts: { repository: { kind: "local", directory: fixture } },
            aiHistory: {
              repository: { scope: "local", repositoryRoot: fixture },
            },
            topicMeeting: (signal) =>
              createLocalRecordOperations(fixture, undefined, signal),
          },
        );
        assert.equal(mcp.error, undefined, name);
        const result = mcp.result as
          | { isError?: boolean; structuredContent?: unknown }
          | undefined;
        assert.ok(result, name);
        assert.equal(result.isError === true, status !== 200, name);
        if (status === 200) assert.ok(result.structuredContent, name);
      }
      if (statuses.at(-1) !== 200) {
        const removed = await requestTransport(
          base,
          detailPath,
          "DELETE",
          undefined,
          headers,
        );
        assert.equal(removed.status, writeStatus);
        assert.deepEqual(JSON.parse(removed.body.toString("utf8")), {
          error: "record_unavailable",
        });
        assert.deepEqual(await readFile(document), currentBytes);
      }
    };
    await checkLocalAccess([200, 200, 200, 200]);
    // 有効な文脈だけでは記録・活動・版を読む権限にならない。
    await rm(manifestPath);
    await checkLocalAccess([404, 403, 404, 404]);
    await writeFile(manifestPath, "invalid", "utf8");
    await checkLocalAccess([503, 503, 404, 404], 503);
    await writeFile(manifestPath, manifest, "utf8");
    for (const email of ["", "not-an-email"]) {
      git(fixture, "config", "--local", "user.email", email);
      await checkLocalAccess([404, 403, 404, 404]);
    }
    git(fixture, "config", "--local", "user.email", "fixture@example.invalid");
    await writeFile(
      path.join(fixture, "PROJECT_CONTEXT.md"),
      "invalid",
      "utf8",
    );
    await checkLocalAccess([200, 200, 200, 200]);
  } finally {
    await handle?.close();
    area.cleanup();
  }
});

/**
 * 単体セッションと専用AI履歴APIの公開内容を区別する。
 *
 * @responsibility 実在する合成履歴が起動用セッションに混入せず、正しい対象の専用APIだけに出ることを確認する。
 * @trace ERB-IT-021
 * @precondition 新品の試験Repositoryへ識別できる合成履歴の段を一件記録する。
 * @stimulus セッションと、正しい対象・別対象の履歴URLを読む。
 * @observation セッションの欄と、専用APIの件数・段のID・拒否結果。
 * @oracle セッションには履歴がなく、同じ一件は正しい対象の専用APIだけに出る。
 * @cleanup Serverの終了を確認したときだけ、試験Repositoryを清掃する。
 * @boundary ERB-IT-021=Direct Boundary: workbench Test Source→対象契約
 */
test("Workbenchセッションは実行状態を含めず、専用AI履歴APIが対象を確認する", async (t) => {
  const fixture = createLocalWorkbenchFixture(t);
  const repository = getRepository(fixture.directory);
  assert.equal(repository.status, "completed");
  const attemptId = "session-separation-fixture-attempt";
  const startedAt = new Date().toISOString();
  assert.equal(
    storeFixtureAttempt(repository.capability, {
      attemptId,
      taskId: "session-separation-fixture-task",
      startedAt,
      end: { endedAt: startedAt, status: "completed" },
      stages: [
        {
          role: "executor",
          round: 0,
          provider: "codex",
          model: "fixture-model",
          reasoningEffort: "medium",
          startedAt,
          end: { endedAt: startedAt, elapsedMs: 0, status: "completed" },
        },
      ],
    }).status,
    "completed",
  );
  fixture.beforeServerStart();
  const handle = await startWorkbench({
    workbenchAssets: testWorkbenchAssets,
    workingDirectory: fixture.directory,
  });
  try {
    const model = await requestSingleSession(handle.baseUrl);
    assert.deepEqual(Object.keys(model).sort(), [
      "actionToken",
      "mode",
      "recordActionsConfigured",
      "repositoryActions",
      "repositoryId",
    ]);
    assert.equal(JSON.stringify(model).includes(attemptId), false);
    const wrong = await requestRaw(
      handle.baseUrl,
      "/api/repositories/nonexistent.fixture/ai-history",
    );
    assert.equal(wrong.status, 404);
    const activity = await requestRaw(
      handle.baseUrl,
      `/api/repositories/${model.repositoryId}/ai-history`,
    );
    assert.equal(activity.status, 200);
    const observed = JSON.parse(activity.body.toString("utf8"));
    assert.equal(observed.repositoryId, model.repositoryId);
    assert.equal(observed.stages.length, 1);
    assert.equal(observed.stages[0]?.stageId, `${attemptId}.executor.0`);
    assert.equal(observed.nextCursor, null);
  } finally {
    await handle.close();
    fixture.confirmServerClosed();
  }
});

/**
 * AI履歴をリポジトリ単位で新しい順に継続読込できることを検証する。
 *
 * @responsibility 実行履歴の日ごとFile、新しい順、続きの位置、詳細および別リポジトリの非開示を所有する。
 * @trace ERP-IT-001
 * @precondition 隔離Repositoryへ試行2件（一つは編集・レビューの2段）を保存する。
 * @stimulus limit 1で最初と次のPage、および試行の詳細を観測する。
 * @observation 段の順序、続きの位置、二Page間重複、詳細の段の順序を観測する。
 * @oracle 新しい順で返し、続きの位置の後に同じ段を再掲せず、別リポジトリはnullとする。
 * @cleanup 隔離Repositoryを削除する。
 * @boundary ERP-IT-001=Direct Boundary: workbench Test Source→対象契約
 */
test("WorkbenchのAI履歴はリポジトリ単位で新しい順に継続読込する", async () => {
  const area = createRepositoryTestDirectory("workbench-runtime-events-");
  const fixture = area.path;
  try {
    execFileSync("git", ["init", "--quiet", fixture], {
      env: fixtureGitEnv(fixture, "init"),
      windowsHide: true,
    });
    git(fixture, "config", "--local", "user.email", "fixture@example.invalid");
    const verified = getRepository(fixture);
    assert.equal(verified.status, "completed");
    if (verified.status !== "completed") return;
    const at = (offset: number) => new Date(Date.now() - offset).toISOString();
    const stage = (role: "executor" | "reviewer", startedAt: string) => ({
      role,
      round: 0,
      provider: role === "executor" ? "codex" : "claude",
      model: `${role}-model`,
      reasoningEffort: "medium",
      startedAt,
      end: {
        endedAt: startedAt,
        elapsedMs: 1200,
        status: "completed" as const,
      },
    });
    assert.equal(
      storeFixtureAttempt(verified.capability, {
        attemptId: "attempt-old",
        taskId: "task-old",
        startedAt: at(180000),
        end: { endedAt: at(150000), status: "completed" },
        stages: [stage("executor", at(170000))],
      }).status,
      "completed",
    );
    assert.equal(
      storeFixtureAttempt(verified.capability, {
        attemptId: "attempt-new",
        taskId: "task-new",
        objectiveId: "objective-a",
        startedAt: at(120000),
        stages: [
          stage("executor", at(110000)),
          {
            ...stage("reviewer", at(60000)),
            end: {
              endedAt: at(60000),
              elapsedMs: 1200,
              status: "completed",
              usage: {
                source: "claude_result_envelope",
                inputTokens: 10,
                outputTokens: 20,
                cacheReadTokens: 30,
                cacheWriteTokens: 40,
                providerDurationMs: 2500,
                costUsd: 0.12,
              },
            },
          },
        ],
      }).status,
      "completed",
    );
    execFileSync(
      "git",
      [
        "-C",
        fixture,
        "-c",
        "user.name=Fixture",
        "-c",
        "user.email=fixture@example.invalid",
        "commit",
        "--allow-empty",
        "--quiet",
        "-m",
        "Activity fixture",
      ],
      { env: fixtureGitEnv(fixture, "commit"), windowsHide: true },
    );
    await copyRecordFixtureManifest(fixture);
    const manifest = path.join(
      fixture,
      ".crdd",
      "config",
      "repository-manifest.json",
    );
    const seed = JSON.parse(await readFile(manifest, "utf8"));
    await writeFile(
      manifest,
      JSON.stringify({
        ...seed,
        projectId: "project-a",
        repositoryId: "repository.fixture",
      }),
      "utf8",
    );
    const signal = new AbortController().signal;
    const source = { scope: "local", repositoryRoot: fixture } as const;
    const readActivity = (
      query: { limit: number; cursor?: string },
      repositoryId = "repository.fixture",
    ) => readAiHistory(repositoryId, { kind: "list", query }, source, signal);
    const first = await readActivity({ limit: 1 });
    assert.ok(first && "nextCursor" in first);
    assert.equal(first.repositoryId, "repository.fixture");
    assert.equal(first.stages[0]?.stageId, "attempt-new.reviewer.0");
    assert.equal(first.stages[0]?.provider, "claude");
    assert.equal(first.stages[0]?.elapsedMs, 1200);
    // Provider報告の使用量は記録された値をそのまま返し、未観測はnullのまま返す。
    assert.equal(first.stages[0]?.inputTokens, 10);
    assert.equal(first.stages[0]?.outputTokens, 20);
    assert.equal(first.stages[0]?.cacheReadTokens, 30);
    assert.equal(first.stages[0]?.cacheWriteTokens, 40);
    assert.equal(first.stages[0]?.providerDurationMs, 2500);
    assert.deepEqual(first.stages[0]?.cost, {
      amount: 0.12,
      unit: "USD",
      kind: "currency",
      source: "reported",
    });
    assert.ok(first.nextCursor);
    const second = await readActivity({ cursor: first.nextCursor, limit: 2 });
    assert.ok(second && "nextCursor" in second);
    assert.deepEqual(
      second.stages.map((entry) => entry.stageId),
      ["attempt-new.executor.0", "attempt-old.executor.0"],
    );
    assert.equal(second.stages[0]?.inputTokens, null);
    assert.equal(second.stages[0]?.cacheReadTokens, null);
    assert.equal(second.stages[0]?.providerDurationMs, null);
    assert.equal(second.stages[0]?.cost, null);
    assert.equal(second.nextCursor, null);
    const filtered = await readActivity({ limit: 5, role: "reviewer" } as {
      limit: number;
    });
    assert.ok(filtered && "nextCursor" in filtered);
    assert.deepEqual(
      filtered.stages.map((entry) => entry.stageId),
      ["attempt-new.reviewer.0"],
    );
    const detail = await readAiHistory(
      "repository.fixture",
      { kind: "read", attemptId: "attempt-new" },
      source,
      signal,
    );
    assert.ok(detail && "attemptId" in detail);
    assert.equal(detail.status, "open");
    assert.equal(detail.objectiveId, "objective-a");
    // 詳細でも同じ段の使用量を返す。
    assert.equal(detail.stages[1]?.cacheWriteTokens, 40);
    assert.equal(detail.stages[1]?.providerDurationMs, 2500);
    assert.deepEqual(
      detail.stages.map((entry) => entry.role),
      ["executor", "reviewer"],
    );
    assert.equal(
      await readAiHistory(
        "repository.fixture",
        { kind: "read", attemptId: "attempt-missing" },
        source,
        signal,
      ),
      null,
    );
    assert.equal(await readActivity({ limit: 1 }, "repository.other"), null);
    await assert.rejects(
      readActivity({ limit: 1, cursor: "invalid!" }),
      /ai_history_query_invalid/u,
    );
    const verificationTarget = {
      attemptId: "attempt-usage",
      taskId: "task-usage",
    };
    const verificationStages = [0, 1].flatMap((round) => {
      const executor = stage("executor", at(50000 - round * 20000));
      const reviewAt = at(40000 - round * 20000);
      return [
        {
          ...executor,
          round,
          provider: "claude",
          end: {
            ...executor.end,
            usage: {
              source: "claude_result_envelope" as const,
              outputTokens: 24 + round,
            },
          },
        },
        { ...stage("reviewer", reviewAt), round, provider: "codex" },
      ];
    });
    assert.equal(
      storeFixtureAttempt(verified.capability, {
        ...verificationTarget,
        startedAt: at(60000),
        end: { endedAt: at(10000), status: "completed" },
        stages: verificationStages,
      }).status,
      "completed",
    );
    const verificationDetail = await readAiHistory(
      "repository.fixture",
      { kind: "read", attemptId: verificationTarget.attemptId },
      source,
      signal,
    );
    assert.ok(verificationDetail && "attemptId" in verificationDetail);
    const usage = projectWorkspaceTrialClaudeUsage(
      verificationDetail,
      verificationTarget,
      [0, 1].flatMap((round) => [
        { taskRole: "executor", provider: "claude", round },
        { taskRole: "reviewer", provider: "codex", round },
      ]),
    );
    assert.equal(usage.status, "reported");
    assert.deepEqual(
      usage.stages.map(({ role, round, outputTokens }) => ({
        role,
        round,
        outputTokens,
      })),
      [
        { role: "executor", round: 0, outputTokens: 24 },
        { role: "executor", round: 1, outputTokens: 25 },
      ],
    );
    assert.equal(
      fs.existsSync(path.join(fixture, ".crdd", "orchestrator")),
      false,
    );
  } finally {
    area.cleanup();
  }
});

/** @trace ERB-IT-021 */
test("Git状態照会は四区分を公開仕様どおりに返し作業を変えない", async () => {
  const fixture = createRepositoryTestDirectory("workbench-git-status-");
  const root = fixture.path;
  let safeToClean = true;
  try {
    git(root, "init", "--initial-branch=main", "--template=");
    git(root, "config", "--local", "user.name", "CRDD Test");
    git(root, "config", "--local", "user.email", "test@example.invalid");
    const source = path.join(root, "working.txt");
    const prepared = path.join(root, "prepared.txt");
    await writeFile(source, "original\n");
    await writeFile(prepared, "original\n");
    await copyFile(
      path.join(repositoryRoot, "PROJECT_CONTEXT.md"),
      path.join(root, "PROJECT_CONTEXT.md"),
    );
    await copyRecordFixtureManifest(root);
    await mkdir(path.join(root, ".git", "info"), { recursive: true });
    await writeFile(path.join(root, ".git", "info", "exclude"), ".crdd/\n", {
      flag: "a",
    });
    git(root, "add", "--", "working.txt", "prepared.txt", "PROJECT_CONTEXT.md");
    git(
      root,
      "-c",
      "core.hooksPath=.crdd-disabled-hooks",
      "commit",
      "-m",
      "base",
    );
    await writeFile(source, "edited\n");
    await writeFile(prepared, "edited\n");
    git(root, "add", "--", "prepared.txt");
    await writeFile(path.join(root, "unregistered.txt"), "new\n");
    const before = git(root, "status", "--porcelain=v1");
    safeToClean = false;
    const handle = await startWorkbench({
      workbenchAssets: testWorkbenchAssets,
      workingDirectory: root,
      apiDocumentation: true,
    });
    try {
      const session = await requestSingleSession(handle.baseUrl);
      const statusPath = `/api/repositories/${session.repositoryId}/workspaces/direct/status`;
      const status = await requestResource<{
        repositoryId: string;
        workspaceId: string;
        changeSet: Record<string, unknown>;
      }>(handle.baseUrl, statusPath);
      assert.equal(status.repositoryId, session.repositoryId);
      assert.equal(status.workspaceId, "direct");
      assert.deepEqual(status.changeSet, {
        revisionChanges: [],
        preparedChanges: ["prepared.txt"],
        workingChanges: ["working.txt"],
        unregisteredPaths: ["unregistered.txt"],
      });
      const openapi = await requestResource<RecordOpenApi>(
        handle.baseUrl,
        "/openapi.json",
      );
      const schema =
        openapi.paths[
          "/api/repositories/{repositoryId}/workspaces/{workspaceId}/status"
        ]?.get?.responses[200]?.content["application/json"].schema;
      assert.ok(schema);
      await assertRecordSchema(schema, status);
      const priorFormat = {
        ...status,
        changeSet: {
          ...status.changeSet,
          contract: "crdd-version-control/local-change-set/v1",
          contractRevision: 1,
        },
      };
      assert.notEqual(
        (await fromJsonSchema(schema)["~standard"].validate(priorFormat))
          .issues,
        undefined,
      );
      const head = await requestRaw(handle.baseUrl, statusPath, "HEAD");
      assert.equal(head.status, 200);
      assert.equal(head.body.length, 0);
      assert.equal(git(root, "status", "--porcelain=v1"), before);
    } finally {
      await handle.close();
      safeToClean = true;
    }
  } finally {
    if (safeToClean) fixture.cleanup();
  }
});

/**
 * Repository別AI設定と技術カタログを分離して表示することを検証する。
 *
 * @responsibility 同じRepository設定Ownerの現在Snapshotを利用し、技術対応を利用可能性へ昇格しない。
 * @trace RCM-IT-005
 * @precondition 自己生成Repositoryへ五役割の選択設定を保存する。
 * @stimulus 同じRepositoryからWorkbenchを開始しShellを取得する。
 * @observation 設定Identity・役割既定値と技術ModelをRead Modelで観測する。
 * @oracle 保存した設定を表示し、設定だけから認証済み・実行可能と表示しない。
 * @cleanup Workbench Handleと隔離Repositoryを削除する。
 * @boundary RCM-IT-005=Direct Boundary: workbench Test Source→対象契約
 */
test("WorkbenchはRepository別AI設定と技術対応を分離して表示する", async () => {
  const area = createRepositoryTestDirectory("workbench-ai-profile-");
  const fixture = area.path;
  let handle: Awaited<ReturnType<typeof startWorkbench>> | null = null;
  try {
    await mkdir(
      path.join(
        fixture,
        "04_UI",
        "Definitions",
        "UI-000024",
        "Assets",
        "Logos",
      ),
      {
        recursive: true,
      },
    );
    await copyFile(
      path.join(
        repositoryRoot,
        "04_UI",
        "Definitions",
        "UI-000024",
        "Assets",
        "Logos",
        "crdd.jpg",
      ),
      path.join(
        fixture,
        "04_UI",
        "Definitions",
        "UI-000024",
        "Assets",
        "Logos",
        "crdd.jpg",
      ),
    );
    await writeFile(
      path.join(fixture, "PROJECT_CONTEXT.md"),
      await readFile(path.join(repositoryRoot, "PROJECT_CONTEXT.md"), "utf8"),
      "utf8",
    );
    git(fixture, "init", "--initial-branch=main");

    const verified = getRepository(fixture);
    assert.equal(verified.status, "completed");
    if (verified.status !== "completed") throw Error("fixture_root_invalid");
    await mkdir(path.join(fixture, ".crdd", "config"), { recursive: true });
    const saved = saveRepositoryAiSelection(
      fixture,
      { expectedIdentity: null, config: selectionConfig() },
      () => true,
      getModelCatalog().catalog,
    );
    assert.equal(saved.status, "saved");
    handle = await startWorkbench({
      workbenchAssets: testWorkbenchAssets,
      workingDirectory: fixture,
      apiDocumentation: true,
    });
    const model = await requestSingleSession(handle.baseUrl);
    const policy = path.join(fixture, ".crdd", "config", "network-policy.json");
    await writeFile(
      policy,
      JSON.stringify({ allowedHosts: ["policy.example.invalid"] }),
    );
    const selectionPath = `/api/repositories/${model.repositoryId}/ai-selection`;
    const selection = await requestResource<AiSelectionResourceResponse>(
      handle.baseUrl,
      selectionPath,
    );
    assert.deepEqual(selection.catalog, getModelCatalog());
    assert.deepEqual(Object.keys(selection.catalog.catalog), ["models"]);
    const openapi = await requestResource<RecordOpenApi>(
      handle.baseUrl,
      "/openapi.json",
    );
    const schema =
      openapi.paths["/api/repositories/{repositoryId}/ai-selection"]?.get
        ?.responses[200]?.content["application/json"].schema;
    assert.ok(schema);
    await assertRecordSchema(schema, selection);
    const legacy = {
      ...selection,
      catalog: {
        ...selection.catalog,
        catalog: {
          contract: "crdd/ai-model-catalog",
          contractRevision: 1,
          ...selection.catalog.catalog,
        },
      },
    };
    assert.notEqual(
      (await fromJsonSchema(schema)["~standard"].validate(legacy)).issues,
      undefined,
    );
    assert.deepEqual(selection.additionalHosts, ["policy.example.invalid"]);
    assert.equal(selection.canSave, true);
    assert.equal(selection.selection.status, "available");
    const selectionFile = path.join(
      fixture,
      ".crdd",
      "config",
      "ai-selection.json",
    );
    const selectedBeforeHead = await readFile(selectionFile);
    const head = await requestRaw(handle.baseUrl, selectionPath, "HEAD");
    assert.equal(head.status, 200);
    assert.equal(head.body.length, 0);
    assert.deepEqual(await readFile(selectionFile), selectedBeforeHead);
    assert.equal(
      selection.selection.snapshot?.config.roleDefaults.executor.model,
      "gpt-5.5",
    );
    for (const config of [
      "{}",
      JSON.stringify({
        allowedHosts: [
          "policy.example.invalid",
          "https://fixture.invalid/path",
        ],
      }),
      JSON.stringify({ allowedHosts: ["fixture-private-text"] }),
      JSON.stringify({ allowedHosts: ["127.0.0.1"] }),
      JSON.stringify({ allowedHosts: ["0x7f.0x1"] }),
    ]) {
      await writeFile(policy, config);
      const unavailable: AiSelectionResourceResponse = await requestResource(
        handle.baseUrl,
        selectionPath,
      );
      assert.equal(unavailable.additionalHosts, null);
      assert.deepEqual(unavailable.selection, selection.selection);
    }
  } finally {
    await handle?.close();
    area.cleanup();
  }
});

/**
 * WorkbenchからRepository別AI設定をCAS保存する。
 *
 * @responsibility 閉設定・現在Identity・保存不明と応答故障を実HTTP境界で検証する。
 * @trace RCM-IT-005
 * @precondition AI選択設定未作成の自己生成RepositoryからWorkbenchを開始する。
 * @stimulus 初回保存・競合・旧入力・公開後故障・有界の大きな設定を送る。
 * @observation 現在表示、結果理由、内容Identity・読戻しと保存回数を観測する。
 * @oracle 期待Identity一致だけ保存し、競合・旧入力・過大設定は保存0。公開後不明はunknownを保持しfresh GETで現在設定を観測する。
 * @cleanup Workbench Handleと隔離Repositoryを削除する。
 * @boundary RCM-IT-005=Direct Boundary: workbench Test Source→対象契約
 */
test("WorkbenchはAI設定を本文だけで保存し、未確認の結果を再送しない", async (context) => {
  const area = createRepositoryTestDirectory("workbench-ai-admin-");
  const fixture = area.path;
  let handle: Awaited<ReturnType<typeof startWorkbench>> | null = null;
  try {
    await mkdir(
      path.join(
        fixture,
        "04_UI",
        "Definitions",
        "UI-000024",
        "Assets",
        "Logos",
      ),
      {
        recursive: true,
      },
    );
    await copyFile(
      path.join(
        repositoryRoot,
        "04_UI",
        "Definitions",
        "UI-000024",
        "Assets",
        "Logos",
        "crdd.jpg",
      ),
      path.join(
        fixture,
        "04_UI",
        "Definitions",
        "UI-000024",
        "Assets",
        "Logos",
        "crdd.jpg",
      ),
    );
    await writeFile(
      path.join(fixture, "PROJECT_CONTEXT.md"),
      await readFile(path.join(repositoryRoot, "PROJECT_CONTEXT.md"), "utf8"),
      "utf8",
    );
    git(fixture, "init", "--initial-branch=main");
    git(fixture, "config", "--local", "user.email", "fixture@example.invalid");
    handle = await startWorkbench({
      workbenchAssets: testWorkbenchAssets,
      workingDirectory: fixture,
    });

    const initial = await requestSingleSession(handle.baseUrl);
    const input = { config: selectionConfig() };
    const baseUrl = handle.baseUrl;
    /**
     * 自己生成設定のPUTを同Originへ送る。
     * @responsibility JSON入力と用途限定容量を実HTTPで検証する。
     * @trace RCM-IT-005
     * @precondition 本番Serverと閉じた合成入力。
     * @stimulus 一回だけHTTP PUTする。
     * @observation 終了値と構造化保存結果。
     * @oracle 不正・過大入力で保存しない。
     * @cleanup Server終了とexact Root清掃は親Caseが所有する。
     * @boundary 自己生成設定と本番HTTP。実AIなし。
     */
    const selectionPath = `/api/repositories/${initial.repositoryId}/ai-selection`;
    assert.equal(
      (
        await requestResource<AiSelectionResourceResponse>(
          baseUrl,
          selectionPath,
        )
      ).selection.status,
      "missing",
    );
    const put = (
      input: object | string,
      token = initial.actionToken,
      target = selectionPath,
    ) =>
      requestTransport(
        baseUrl,
        target,
        "PUT",
        typeof input === "string" ? input : JSON.stringify(input),
        {
          Origin: baseUrl,
          "Content-Type": "application/json",
          "X-CRDD-Action-Token": token,
        },
      );
    assert.equal((await put(input, "wrong")).status, 403);
    const foreign = await put(
      input,
      initial.actionToken,
      "/api/repositories/repository.foreign/ai-selection",
    );
    assert.equal(foreign.status, 404);
    assert.deepEqual(JSON.parse(foreign.body.toString("utf8")), {
      error: "resource_not_found",
    });
    assert.equal(
      (await requestRaw(baseUrl, `${selectionPath}?unknown=1`)).status,
      400,
    );
    assert.equal(
      (
        await requestTransport(baseUrl, selectionPath, "PUT", "{}", {
          Origin: baseUrl,
          "Content-Type": "text/plain",
          "X-CRDD-Action-Token": initial.actionToken,
        })
      ).status,
      415,
    );
    const selectionHead = await requestTransport(
      baseUrl,
      selectionPath,
      "HEAD",
    );
    assert.equal(selectionHead.status, 200);
    assert.equal(selectionHead.body.length, 0);
    assert.equal(
      (await put('{"config":{"revision":1,"revision":1}}')).status,
      400,
    );
    const info = path.join(fixture, ".git", "info");
    const exclude = path.join(info, "exclude");
    const configDir = path.join(fixture, ".crdd", "config");
    assert.equal(fs.existsSync(configDir), false);
    const excludeBefore = fs.readFileSync(exclude);
    assert.equal((await put({ ...input, expectedIdentity: null })).status, 400);
    assert.equal(fs.existsSync(configDir), false);
    assert.deepEqual(fs.readFileSync(exclude), excludeBefore);
    fs.renameSync(info, `${info}.fixture`);
    try {
      const badSettings = JSON.parse(
        (await put({ ...input, config: {} })).body.toString("utf8"),
      ).details;
      assert.equal(badSettings.status, "blocked");
      assert.equal("setupFailure" in badSettings, false);
      const rejected = await put(input);
      assert.equal(rejected.status, 503);
      const blocked = JSON.parse(rejected.body.toString("utf8")).details;
      assert.equal(blocked.status, "blocked");
      assert.equal(
        blocked.reason,
        "repository_runtime_data_ignore_registration_blocked",
      );
      assert.equal(blocked.setupFailure.effectIssued, false);
      assert.equal(blocked.setupFailure.effectStateUnknown, false);
      assert.equal(blocked.setupFailure.cleanupConfirmed, true);
      assert.equal(blocked.setupFailure.recoveryReference, null);
      assert.equal(fs.existsSync(configDir), false);
    } finally {
      fs.renameSync(`${info}.fixture`, info);
    }
    const publishIgnore = fs.renameSync;
    const readIgnore = fs.openSync;
    const recoveryReference = `repository-local-ignore.${createHash("sha256")
      .update(fs.realpathSync.native(fixture))
      .update("\0")
      .update(".crdd/\0.crdd-tmp/")
      .digest("hex")}`;
    const ignoreLock = path.join(info, ".crdd-runtime-exclude.lock");
    const unlinkIgnore = fs.unlinkSync;
    const failPublish = context.mock.method(
      fs,
      "renameSync",
      (...args: Parameters<typeof fs.renameSync>) => {
        if (args[1] === exclude)
          throw new Error("synthetic_ignore_publish_rejected");
        publishIgnore(...args);
      },
    );
    const failCleanup = context.mock.method(
      fs,
      "unlinkSync",
      (...args: Parameters<typeof fs.unlinkSync>) => {
        if (args[0] === ignoreLock)
          throw new Error("synthetic_ignore_cleanup_unconfirmed");
        unlinkIgnore(...args);
      },
    );
    try {
      const response = await put(input);
      assert.equal(response.status, 503);
      const outcome = JSON.parse(response.body.toString("utf8")).details;
      assert.equal(outcome.status, "unknown");
      assert.equal(outcome.publication, "not_published");
      assert.deepEqual(outcome.setupFailure, {
        status: "blocked",
        reason: "repository_runtime_data_ignore_registration_blocked",
        effectIssued: false,
        effectStateUnknown: false,
        effectConfirmation: "not_issued",
        cleanupConfirmed: false,
        retryAllowed: false,
        recoveryReference,
        repositoryPathReported: false,
      });
      assert.equal(fs.existsSync(configDir), false);
      assert.equal(fs.existsSync(ignoreLock), true);
      assert.deepEqual(fs.readFileSync(exclude), excludeBefore);
    } finally {
      failCleanup.mock.restore();
      failPublish.mock.restore();
      if (fs.existsSync(ignoreLock)) fs.unlinkSync(ignoreLock);
    }
    let excludePublished = false;
    let ignoreReadbackFailed = false;
    const publishProbe = context.mock.method(
      fs,
      "renameSync",
      (...args: Parameters<typeof fs.renameSync>) => {
        publishIgnore(...args);
        if (args[1] === exclude) excludePublished = true;
      },
    );
    const readProbe = context.mock.method(
      fs,
      "openSync",
      (...args: Parameters<typeof fs.openSync>) => {
        if (excludePublished && !ignoreReadbackFailed && args[0] === exclude) {
          // 読戻しの一回だけを失敗させ、応答前の現在認可は観測可能にする。
          ignoreReadbackFailed = true;
          throw Object.assign(
            new Error("synthetic_ignore_readback_unavailable"),
            { code: "EIO" },
          );
        }
        return readIgnore(...args);
      },
    );
    try {
      const response = await put(input);
      assert.equal(response.status, 503);
      const unknown = JSON.parse(response.body.toString("utf8")).details;
      assert.equal(ignoreReadbackFailed, true);
      assert.equal(unknown.status, "unknown");
      assert.equal(unknown.publication, "not_published");
      assert.deepEqual(unknown.setupFailure, {
        status: "blocked",
        reason: "repository_runtime_data_ignore_registration_blocked",
        effectIssued: true,
        effectStateUnknown: true,
        effectConfirmation: "unknown",
        cleanupConfirmed: true,
        retryAllowed: false,
        recoveryReference,
        repositoryPathReported: false,
      });
      assert.equal(fs.existsSync(configDir), false);
    } finally {
      readProbe.mock.restore();
      publishProbe.mock.restore();
    }
    const publishedExclude = fs.readFileSync(exclude, "utf8");
    assert.match(publishedExclude, /^\/\.crdd\/$/mu);
    assert.match(publishedExclude, /^\/\.crdd-tmp\/$/mu);
    const area = path.dirname(configDir);
    const sentinel = path.join(area, "existing.txt");
    fs.mkdirSync(area);
    fs.writeFileSync(sentinel, "preserved");
    const created = await put(input);
    assert.equal(created.status, 200);
    const first = JSON.parse(created.body.toString("utf8"));
    assert.equal(first.status, "saved");
    // 読戻し不明でも両行は同時に確定済み。再入場では除外Fileを書き直さない。
    const registered = fs.readFileSync(exclude, "utf8");
    assert.equal(registered, publishedExclude);
    assert.equal(registered.match(/^\/\.crdd\/$/gmu)?.length, 1);
    assert.equal(registered.match(/^\/\.crdd-tmp\/$/gmu)?.length, 1);
    assert.equal(fs.readFileSync(sentinel, "utf8"), "preserved");
    assert.deepEqual(fs.readdirSync(area).sort(), [
      "config",
      "existing.txt",
      "lock",
    ]);
    assert.deepEqual(fs.readdirSync(path.join(area, "lock")), []);
    const writtenAgain = await put(input);
    assert.equal(writtenAgain.status, 200);
    assert.equal(
      JSON.parse(writtenAgain.body.toString("utf8")).status,
      "saved",
    );
    const { selection: afterCreate } =
      await requestResource<AiSelectionResourceResponse>(
        baseUrl,
        selectionPath,
      );
    assert.equal(afterCreate.snapshot?.identity, first.snapshot.identity);
    assert.equal(
      (await put({ ...input, profileId: "PROFILE-300001" })).status,
      400,
    );
    assert.equal(
      (await put({ ...input, repositoryId: "repository.foreign" })).status,
      400,
    );
    const originalConfig = selectionConfig();
    const config = {
      ...originalConfig,
      roleDefaults: {
        ...originalConfig.roleDefaults,
        executor: { ...originalConfig.roleDefaults.executor, effort: "low" },
      },
    };
    const next = {
      config,
    };
    let publications = 0;
    const rename = fs.renameSync;
    const failure = context.mock.method(
      fs,
      "renameSync",
      (source: fs.PathLike, target: fs.PathLike) => {
        rename(source, target);
        if (
          String(target) ===
          path.join(fixture, ".crdd", "config", "ai-selection.json")
        ) {
          publications++;
          throw Error("synthetic_publication_unconfirmed");
        }
      },
    );
    syncBuiltinESMExports();
    try {
      const unknown = await put(next);
      assert.equal(unknown.status, 503);
      const error = JSON.parse(unknown.body.toString("utf8"));
      assert.equal(error.error, "ai_selection_outcome_unconfirmed");
      assert.equal(error.details.status, "unknown");
      assert.equal(publications, 1);
    } finally {
      failure.mock.restore();
      syncBuiltinESMExports();
    }
    const { selection: afterUnknown } =
      await requestResource<AiSelectionResourceResponse>(
        baseUrl,
        selectionPath,
      );
    assert.equal(
      afterUnknown.snapshot?.config.roleDefaults.executor.effort,
      "low",
    );
    const verified = getRepository(fixture);
    assert.equal(verified.status, "completed");
    if (verified.status !== "completed") throw Error("fixture_root_invalid");
    assert.equal(
      readRepositoryAiSelection(fixture, getModelCatalog().catalog).status,
      "available",
    );
    const observed = afterUnknown.snapshot;
    assert.ok(observed);
    let identity = observed.identity;
    for (const bytes of [24 * 1024, 1024 * 1024, 1024 * 1024 + 1]) {
      const large = structuredClone(selectionConfig());
      large.workTypes.coding = { label: "設定" };
      const baseline = Buffer.byteLength(`${JSON.stringify(large, null, 2)}\n`);
      large.workTypes.coding.label += "x".repeat(bytes - baseline);
      const reply = await put({ config: large });
      assert.equal(reply.status, 200);
      const value = JSON.parse(reply.body.toString("utf8"));
      assert.equal(value.status, "saved");
      identity = value.snapshot.identity;
      assert.equal(
        Buffer.byteLength(
          `${JSON.stringify(value.snapshot.config, null, 2)}\n`,
        ),
        bytes,
      );
    }
    const oversized = await requestTransport(
      baseUrl,
      selectionPath,
      "PUT",
      undefined,
      {
        Origin: baseUrl,
        "Content-Type": "application/json",
        "Content-Length": String(3 * 1024 * 1024 + 16 * 1024 + 1),
        "X-CRDD-Action-Token": initial.actionToken,
      },
    );
    assert.equal(oversized.status, 413);
    assert.equal(oversized.headers.connection, "close");
    assert.equal(
      readRepositoryAiSelection(fixture, getModelCatalog().catalog).snapshot
        ?.identity,
      identity,
    );
    const startupId = initial.repositoryId;
    const startupContext = await requestRepositoryContext(baseUrl, startupId);
    const changedId = "repository.changed";
    const contextPath = path.join(fixture, "PROJECT_CONTEXT.md");
    const contextText = await readFile(contextPath, "utf8");
    const changedContext = contextText.replace(
      `Repository ID: \`${startupId}\``,
      `Repository ID: \`${changedId}\``,
    );
    assert.notEqual(changedContext, contextText);
    await copyRecordFixtureManifest(fixture);
    await writeFile(contextPath, changedContext, "utf8");
    const refreshTrigger = await requestTransport(
      baseUrl,
      `/api/repositories/${startupId}/topics`,
      "POST",
      JSON.stringify({
        markdown: `# 試験用の表示更新\n\n成果物種別: Topic\nTopic ID: \`TOPIC-000099\`\nProject ID: \`${startupContext.projectId}\`\n状態: \`open\`\n改訂: \`1\`\n維持責任者: \`試験担当\`\n\n## 1. 現在の論点\n\n### 結論\n\n起動時の対象識別子を維持する。\n`,
      }),
      {
        Origin: baseUrl,
        "Content-Type": "application/json",
        "x-crdd-action-token": initial.actionToken,
      },
    );
    assert.equal(refreshTrigger.status, 201);
    assert.equal((await requestSingleSession(baseUrl)).repositoryId, startupId);
    assert.equal(
      (await requestRaw(baseUrl, `/api/repositories/${startupId}/context`))
        .status,
      503,
    );
    assert.equal(
      (await requestRaw(baseUrl, `/api/repositories/${changedId}/context`))
        .status,
      404,
    );
    const refused = await put(
      { config },
      initial.actionToken,
      `/api/repositories/${changedId}/ai-selection`,
    );
    assert.equal(refused.status, 404);
    assert.deepEqual(JSON.parse(refused.body.toString("utf8")), {
      error: "resource_not_found",
    });
    assert.equal((await requestRaw(baseUrl, selectionPath)).status, 200);
    assert.equal(
      readRepositoryAiSelection(fixture, getModelCatalog().catalog).snapshot
        ?.identity,
      identity,
    );
  } finally {
    await handle?.close();
    area.cleanup();
  }
});
