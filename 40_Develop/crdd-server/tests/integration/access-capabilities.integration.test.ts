/**
 * AMの現在認可から内容操作を実HTTPで搬送する。
 * @packageDocumentation
 * @responsibility 初回未完了・失効・空認可・本文不明と取消を非開示結果へ照合する。
 * @trace PPR-IT-002
 * @trace CPR-IT-010
 * @trace CPR-IT-012
 * @trace RFD-IT-013
 * @trace RFD-IT-019
 * @trace RFD-IT-021
 * @trace EST-IT-010
 * @trace RCM-IT-010
 * @trace EST-IT-002
 * @trace EST-IT-014
 * @trace PRL-IT-005
 * @trace CPR-IT-001
 * @trace CPR-IT-004
 * @trace CPR-IT-006
 * @level IT
 * @scope MCP専用Resolver、AM、Domain固定本文、HTTP。
 * @boundary 自己生成Store／Repositoryから既存HTTP Transportまで。公開Launcherの完成ではない。
 */
import { fixtureGitEnv } from "../support/fixture-git.ts";
import assert from "node:assert/strict";
import childProcess, {
  type SpawnSyncReturns,
  spawnSync,
} from "node:child_process";
import crypto, { generateKeyPairSync, randomUUID, sign } from "node:crypto";
import fs from "node:fs";
import * as http from "node:http";
import { registerHooks, syncBuiltinESMExports } from "node:module";
import { devNull } from "node:os";
import path from "node:path";
import test, { type TestContext } from "node:test";
import {
  linkAccountFromHost,
  readAccount,
  readCurrentAccess,
  readRegisteredWorkObservationTargets,
  registerRepository,
  unregisterRepository,
  updateGitHubAccountLink,
} from "@qual-lab/crdd-access-management";
import {
  createMeetingOperations,
  createTopicOperations,
} from "@qual-lab/crdd-document-model";
import {
  admitAuthorizedWorkAttempt,
  createAuthorizedWorkDefinition,
  prepareAuthorizedWorkHandoff,
  readExecutionStorageBinding,
  readWorkWriteRecovery,
} from "@qual-lab/crdd-execution-model";
import { getRepository } from "@qual-lab/crdd-version-control";
import * as oidc from "openid-client";
import { startCrddServer, startWorkbench } from "../../src/app.ts";
import {
  ConfiguredGitHosts,
  configureGitHosts,
} from "../../src/git-host/configuration.ts";
import {
  createGitHostRuntime,
  defineGitHostProvider,
  type GitHostProvider,
} from "../../src/git-host/host.ts";
import {
  createSharedExecutionScope,
  createWorkAttemptRuns,
  executeWorkAttemptOperation,
} from "../../src/service/attempt.ts";
import {
  executeWorkDecisionOperation,
  prepareWorkDecisionReply,
} from "../../src/service/decision.ts";
import {
  executeWorkDefinitionOperation,
  prepareWorkDefinitionReply,
} from "../../src/service/definition.ts";
import { prepareObjectiveDetailReply } from "../../src/service/objective.ts";
import { createWorkDispatcher } from "../../src/service/dispatch.ts";
import { executeWorkspaceGitOperation } from "../../src/service/git.ts";
import { waitForWorkHistory } from "../../src/service/history.ts";
import {
  createRepositoryScope,
  deriveWorkObservationBinding,
} from "../../src/service/scope.ts";
import {
  GitHostLinkRequired,
  openSharedExecutionAccess,
  registerSharedRepository,
  resolveSharedDevelopmentAccess,
  resolveSharedRepositories,
  resolveSharedWorkAccess,
} from "../../src/session/access.ts";
import { mcpScope } from "../../src/session/mcp-oauth.ts";
import {
  aiHistoryOperations,
  currentAccessOperation,
  executionHttpOperations,
  MCP_CURRENT_ACCESS_TOOL,
  projectContextOperations,
  topicMeetingToolNames,
  workspaceOperations,
} from "../../src/transport/catalog.ts";
import {
  createApiServer,
  createExecutionDefinitionHandler,
  createSharedBodyAdmission,
  handleAiSelection,
  type ReserveSharedBody,
} from "../../src/transport/http.ts";
import {
  createMcpServerFactory,
  type McpResponse,
} from "../../src/transport/mcp.ts";
import {
  createFixtureOAuthResolver,
  startMcpAuthenticatedStreamableHttp,
} from "../fixtures/mcp-http.ts";
import {
  invokeMcpRequest,
  invokeMcpSource,
  isMcpInvalidArguments,
  MCP_COORDINATOR_PROTOCOL_VERSION,
  mcpToolErrorText,
} from "../fixtures/sdk-request.ts";
import type { AccessManagementState } from "../support/access-state.ts";
import { prepareAccessStore } from "../support/access-store.ts";
import { selectionConfig } from "../support/ai-selection.ts";
import { holdWorkspaceDispatch } from "../support/dispatch-lock.ts";
import { storeFixtureAttempt } from "../support/execution-history.ts";
import { startManagementHttpFixture } from "../support/management-http.ts";
import {
  readyLocalWorkAccess,
  workspaceSecrets,
} from "../support/repository-environment.ts";
import {
  observeRegistrationDirectory,
  readRegistrationManifest,
} from "../support/repository-registration.ts";
import { createRepositoryTestDirectory } from "../support/repository-test-directory.ts";
import { startSharedFixture } from "../support/shared-sign-in.ts";
import { prepareFixtureWorkStorage } from "../support/work-storage.ts";
import {
  testWorkbenchAssetEnvironment,
  testWorkbenchAssets,
} from "../support/workbench-assets.ts";
import { requestTransport } from "../support/workbench-http.ts";

/** 利用者のGit設定・hookを使わず試験所有のRepositoryでGitを動かす。 */
function fixtureGit(root: string, args: string[]) {
  const empty = process.platform === "win32" ? "NUL" : devNull;
  return childProcess
    .execFileSync(
      "git",
      [
        "-C",
        root,
        "-c",
        `core.hooksPath=${empty}`,
        "-c",
        "commit.gpgSign=false",
        ...args,
      ],
      {
        encoding: "utf8",
        windowsHide: true,
        timeout: 10_000,
        env: fixtureGitEnv(root, args),
      },
    )
    .trim();
}

/** 合成の共有http.Serverが本文を待たず返す状態をHTTPで観測する。 @trace EST-IT-014 */
function readResponseBeforeRequestBody(
  url: URL,
  headers: Record<string, string>,
  advertisedBytes: number,
) {
  return new Promise<{
    status: number | undefined;
    body: string;
    headers: http.IncomingHttpHeaders;
  }>((resolve, reject) => {
    const outgoing = http.request(
      url,
      {
        agent: false,
        method: "POST",
        headers: {
          ...headers,
          connection: "keep-alive",
          "content-length": String(advertisedBytes),
        },
      },
      (incoming) => {
        incoming.on("error", reject);
        let body = "";
        incoming.setEncoding("utf8").on("data", (chunk: string) => {
          body += chunk;
        });
        incoming.once("end", () => {
          outgoing.destroy();
          if (incoming.headers.connection !== "close")
            return reject(new Error("unread_body_connection_reused"));
          resolve({
            status: incoming.statusCode,
            body,
            headers: incoming.headers,
          });
        });
      },
    );
    outgoing.once("error", reject);
    outgoing.setTimeout(10_000, () =>
      outgoing.destroy(new Error("body_not_rejected_from_headers")),
    );
    outgoing.flushHeaders();
  });
}

const [fixtureGitHost] = ConfiguredGitHosts.createHosts(
  new ConfiguredGitHosts([
    {
      host: "github.com",
      provider: "github",
      providerData: { clientId: "fixture", clientSecret: "fixture" },
    },
  ]),
);
const readFixtureGitHost = (host: string) =>
  host === fixtureGitHost?.host ? fixtureGitHost : undefined;

const definitionTools = ["crdd.delete_objective", "crdd.delete_task"];

test("共有登録と登録済み内容は運用者の許可ルートから出ない", async (t) => {
  const f = hostedFixture(t);
  const target = f.targets[0];
  assert.ok(target);
  const before = fs.readFileSync(f.current);
  const state = JSON.parse(before.toString("utf8")) as AccessManagementState;
  const actor = state.users[0];
  assert.ok(actor);
  actor.role = "administrator";
  fs.writeFileSync(f.current, JSON.stringify(state));
  const expectedBytes = fs.readFileSync(f.current);
  const approved = path.join(f.directory, "approved");
  const sibling = path.join(f.directory, "approved-other");
  fs.mkdirSync(approved);
  fs.mkdirSync(sibling);
  fixtureGit(sibling, ["init", "--quiet"]);
  fixtureGit(sibling, [
    "config",
    "--local",
    "remote.origin.url",
    "https://git.example.test/fixture/repository.out-of-scope.git",
  ]);
  const inside = path.join(approved, "checkout");
  fs.mkdirSync(inside);
  const alias = path.join(approved, "outside-link");
  fs.symlinkSync(
    sibling,
    alias,
    process.platform === "win32" ? "junction" : "dir",
  );
  const repositoryScope = createRepositoryScope([approved]);
  assert.throws(
    () => createRepositoryScope([]),
    /shared_repository_roots_invalid/u,
  );
  assert.throws(
    () => createRepositoryScope([path.parse(approved).root]),
    /shared_repository_roots_invalid/u,
  );
  assert.equal(repositoryScope(inside), true);
  if (process.platform === "win32") {
    const withoutDrive = (directory: string) =>
      path.sep + path.relative(path.parse(directory).root, directory);
    assert.throws(() => createRepositoryScope([withoutDrive(approved)]), {
      message: "shared_repository_roots_invalid",
    });
    assert.equal(repositoryScope(withoutDrive(inside)), false);
  }
  assert.equal(repositoryScope(approved), false);
  assert.equal(repositoryScope(sibling), false);
  assert.equal(repositoryScope(alias), false);
  const principal = {
    kind: "account" as const,
    userId: f.userId,
    accountBindingId: f.accountBindingId,
    expiresAt: Date.now() + 60_000,
  };
  const signal = new AbortController().signal;
  const readHostToken = (host: string) =>
    f.hostAccess.read(host, "fixture-reference", principal);
  const readSession = {
    principal,
    repositoryScope: f.repositoryScope,
    readGitHost: f.hostAccess.readGitHost,
    readHostToken,
  };
  const allowed = await resolveSharedRepositories(
    f.root,
    readSession,
    signal,
    target.id,
  );
  assert.deepEqual(
    allowed?.repositories.map((entry) => entry.repositoryId),
    [target.id],
  );
  assert.equal(
    await resolveSharedRepositories(
      f.root,
      { ...readSession, repositoryScope },
      signal,
      target.id,
    ),
    null,
  );
  const denied = await registerSharedRepository(
    f.root,
    principal,
    {
      repositoryId: "repository.out-of-scope",
      directory: sibling,
      operationId: randomUUID(),
    },
    () => assert.fail("許可外のGitホストを照会しない"),
    () => assert.fail("許可外の資格を読まない"),
    () => true,
    signal,
    repositoryScope,
  );
  assert.equal(denied?.status, "rejected");
  assert.deepEqual(fs.readFileSync(f.current), expectedBytes);
  fs.renameSync(approved, `${approved}-retired`);
  fs.mkdirSync(approved);
  fs.mkdirSync(inside);
  assert.equal(repositoryScope(inside), false);
});

test("Projectは旧Bearerを拒否し、単体HTTPと共有MCPで対象を限定する", async (t) => {
  const f = fixture(t);
  const hosted = hostedFixture(t);
  const mcpBase = await openFixtureMcp(hosted);
  const [first, second] = f.targets;
  assert.ok(first && second);
  const shared = await startSharedFixture({
    workbenchAssets: testWorkbenchAssets,
    workingDirectory: first.target,
    sharedAccessRoot: f.root,
  });
  const local = await startWorkbench({
    workbenchAssets: testWorkbenchAssets,
    workingDirectory: first.target,
  }).catch(async (error: unknown) => {
    await shared.close();
    throw error;
  });
  const projectId = "project.fixture";
  const detailPath = (repositoryId: string) =>
    `/api/repositories/${repositoryId}/context`;
  const headers = { authorization: `Bearer ${f.token}` };
  const payload = async (base: string, target: string) => {
    const response = await fetch(`${base}${target}`);
    assert.equal(response.status, 200);
    return response.json();
  };
  try {
    assert.equal((await fetch(`${shared.baseUrl}/api/projects`)).status, 401);
    const projectResource = `/api/projects/${projectId}`;
    assert.equal(
      (await fetch(`${shared.baseUrl}${projectResource}`)).status,
      401,
    );
    const callback = await fetch(
      `${shared.baseUrl}/api/session/login/google/callback`,
      { method: "HEAD" },
    );
    assert.equal(callback.status, 405);
    assert.equal(callback.headers.get("allow"), "GET");
    assert.equal(callback.headers.has("set-cookie"), false);
    const { request } = await import("node:http");
    const unread = await new Promise<number | undefined>((resolve, reject) => {
      const url = new URL(
        `/api/repositories/${first.id}/tasks`,
        shared.baseUrl,
      );
      const outgoing = request(
        url,
        {
          method: "POST",
          headers: {
            origin: shared.baseUrl,
            "content-type": "application/json",
            "content-length": "65536",
          },
        },
        (response) => {
          response.resume();
          response.once("end", () => {
            resolve(response.statusCode);
            outgoing.destroy();
          });
        },
      );
      // 本文を一バイトも送らず、認証拒否が本文待ちより先に返ることを確認する。
      outgoing.once("error", reject);
      outgoing.setTimeout(3_000, () =>
        outgoing.destroy(new Error("definition_auth_before_body_timeout")),
      );
      outgoing.flushHeaders();
    });
    assert.equal(unread, 401);
    assert.equal(
      (
        await readResponseBeforeRequestBody(
          new URL(`/api/repositories/${first.id}/tasks`, shared.baseUrl),
          {
            origin: shared.baseUrl,
            authorization: "Bearer synthetic-rejected-authorization",
            "content-type": "application/json",
          },
          65_536,
        )
      ).status,
      403,
    );
    const before = fs.readFileSync(f.current);
    for (const route of [
      "/api/projects",
      projectResource,
      detailPath(first.id),
      `/api/repositories/${first.id}/tasks`,
    ]) {
      const response = await fetch(`${shared.baseUrl}${route}`, { headers });
      assert.equal(response.status, 403);
      assert.doesNotMatch(await response.text(), /"projectId"|"repositoryId"/u);
    }
    assert.deepEqual(fs.readFileSync(f.current), before);
    const activityPath = `/api/repositories/${first.id}/ai-history`;
    const activity = await payload(local.baseUrl, `${activityPath}?limit=1`);
    assert.equal(activity.repositoryId, first.id);
    assert.deepEqual(activity.stages, []);
    const activityTool = await (
      await call(mcpBase, hosted.mcpToken, aiHistoryOperations.list.tool, {
        repositoryId: first.id,
        limit: 1,
      })
    ).json();
    assert.deepEqual(activity, activityTool.result.structuredContent);
    const defaultActivity = await payload(local.baseUrl, activityPath);
    const defaultMcpActivity = await (
      await call(mcpBase, hosted.mcpToken, aiHistoryOperations.list.tool, {
        repositoryId: first.id,
      })
    ).json();
    assert.deepEqual(
      defaultActivity,
      defaultMcpActivity.result.structuredContent,
    );
    assert.equal((await fetch(`${shared.baseUrl}${activityPath}`)).status, 401);
    assert.equal(
      (await fetch(`${shared.baseUrl}${activityPath}`, { headers })).status,
      403,
    );
    assert.equal(
      (await fetch(`${local.baseUrl}${activityPath}?limit=1&limit=2`)).status,
      400,
    );
    assert.equal(
      (await fetch(`${local.baseUrl}/api/repositories/${second.id}/ai-history`))
        .status,
      404,
    );
    const mcpList = await (
      await call(mcpBase, hosted.mcpToken, projectContextOperations.list.tool)
    ).json();
    const list = mcpList.result.structuredContent;
    const listedIds = (
      list.projects[0].sources as readonly { repositoryId: string }[]
    ).map(({ repositoryId }) => repositoryId);
    assert.deepEqual([...listedIds].sort(), [first.id, second.id].sort());
    for (const id of listedIds) {
      const mcpDetail = await (
        await call(
          mcpBase,
          hosted.mcpToken,
          projectContextOperations.read.tool,
          {
            projectId,
            repositoryId: id,
          },
        )
      ).json();
      const detail = mcpDetail.result.structuredContent.project;
      assert.deepEqual(
        detail.sources.map(
          ({ repositoryId }: { repositoryId: string }) => repositoryId,
        ),
        [id],
      );
    }
    const denied = await (
      await call(mcpBase, hosted.mcpToken, projectContextOperations.read.tool, {
        projectId,
        repositoryId: "repository.unknown",
      })
    ).json();
    assert.equal(
      denied.result.structuredContent.reason,
      "project_context_not_available",
    );
    const missingId = await (
      await call(mcpBase, hosted.mcpToken, projectContextOperations.read.tool, {
        projectId,
      })
    ).json();
    assert.ok(
      isMcpInvalidArguments(missingId, projectContextOperations.read.tool),
    );
    assert.equal(
      (await payload(local.baseUrl, "/api/projects")).projects[0].sources
        .length,
      1,
    );
    assert.equal(
      (await payload(local.baseUrl, detailPath(first.id))).sources[0]
        .repositoryId,
      first.id,
    );
    assert.deepEqual(
      await payload(local.baseUrl, projectResource),
      await payload(local.baseUrl, detailPath(first.id)),
    );
    assert.equal(
      (await fetch(`${local.baseUrl}${detailPath(second.id)}`)).status,
      404,
    );
    assert.equal(
      (
        await fetch(
          `${local.baseUrl}/api/repositories/${first.id}/projects/${projectId}/context`,
        )
      ).status,
      404,
    );
    hosted.permissions.delete(second.id);
    const listedAgain = await (
      await call(mcpBase, hosted.mcpToken, projectContextOperations.list.tool)
    ).json();
    assert.deepEqual(
      listedAgain.result.structuredContent.projects[0].sources.map(
        ({ repositoryId }: { repositoryId: string }) => repositoryId,
      ),
      [first.id],
    );

    const owned = fs.readFileSync(first.body, "utf8");
    fs.writeFileSync(
      first.body,
      owned.replace(
        `Repository ID: ${first.id}`,
        `Repository ID: ${second.id}`,
      ),
    );
    assert.equal(
      (await fetch(`${local.baseUrl}${detailPath(first.id)}`)).status,
      503,
    );
    assert.equal(
      (await fetch(`${local.baseUrl}${detailPath(second.id)}`)).status,
      404,
    );
    const foreign = path.join(second.target, "external-project-context.md");
    fs.writeFileSync(foreign, owned);
    fs.rmSync(first.body);
    fs.symlinkSync(foreign, first.body, "file");
    const linked = await fetch(`${local.baseUrl}${detailPath(first.id)}`);
    assert.equal(linked.status, 503);
    assert.deepEqual(await linked.json(), {
      error: "project_context_unavailable",
    });
  } finally {
    await Promise.all([local.close(), shared.close()]);
  }
});

test("共有の分割定義は読取り資格・セッション失効を拒み、書込み資格だけで保存する", async (t) => {
  const f = hostedFixture(t);
  const [target, other] = f.targets;
  assert.ok(target && other);
  const git = (cwd: string, ...args: string[]) => {
    const result = spawnSync(
      "git",
      ["-c", "core.hooksPath=NUL", "-c", "commit.gpgSign=false", ...args],
      {
        env: fixtureGitEnv(cwd, args),
        cwd,
        encoding: "utf8",
        windowsHide: true,
        timeout: 10000,
      },
    );
    assert.equal(result.status, 0, result.stderr);
    return result.stdout.trim();
  };
  const commit = (cwd: string, message: string, ...flags: string[]) =>
    git(
      cwd,
      "-c",
      "user.name=Fixture",
      "-c",
      "user.email=fixture@example.invalid",
      "commit",
      ...flags,
      "-m",
      message,
    );
  commit(target.target, "shared primary fixture", "--allow-empty");
  commit(other.target, "other primary fixture", "--allow-empty");
  const state = JSON.parse(
    fs.readFileSync(f.current, "utf8"),
  ) as AccessManagementState;
  const repository = state.registeredRepositories.find(
    ({ repositoryId }) => repositoryId === target.id,
  );
  assert.ok(repository);
  const work = path.join(repository.repositoryRoot, ".crdd", "works");
  const signal = new AbortController().signal;
  let current = true;
  // 取り込みのマージコミットに使う、連携した本人の名義（合成値）。
  let commitIdentity: { name: string; email: string } | null = null;
  const session: Parameters<typeof resolveSharedWorkAccess>[1] = {
    principal: {
      kind: "account",
      userId: f.userId,
      accountBindingId: f.accountBindingId,
      // この合成資格の失効は isCurrent で注入し、実Gitの所要時間とは分離する。
      expiresAt: Date.now() + 10 * 60_000,
    },
    isCurrent: () => current,
    repositoryScope: f.repositoryScope,
    readGitHost: (name) => {
      const host = f.hostAccess.readGitHost(name);
      return host && { ...host, observePermission: async () => "unavailable" };
    },
    readExecutionBindingId: () => "fixture-reference",
    readHostToken: (host) => {
      return f.hostAccess.read(host, "fixture-reference", {
        userId: f.userId,
        accountBindingId: f.accountBindingId,
      });
    },
    readHostCommitIdentity: () => commitIdentity,
  };
  f.permissions.set(target.id, "read");
  const read = await resolveSharedWorkAccess(
    f.root,
    session,
    target.id,
    false,
    signal,
  );
  assert.ok(read);
  assert.equal(read.canOfferWorkActions(), false);
  assert.equal(
    await resolveSharedWorkAccess(f.root, session, target.id, true, signal),
    null,
  );
  assert.deepEqual(
    await executeWorkDefinitionOperation(read, {
      kind: "create",
      definition: {
        kind: "objective",
        title: "作成を拒否するObjective",
        definition: {
          purpose: "権限を確認",
          acceptanceCriteria: ["保存しない"],
        },
      },
    }),
    {
      status: "blocked",
      reason: "not_authorized",
    },
  );
  assert.equal(fs.existsSync(work), false);
  f.permissions.set(target.id, "write");
  const actionView = await resolveSharedWorkAccess(
    f.root,
    session,
    target.id,
    false,
    signal,
  );
  assert.ok(actionView);
  const readsBeforeActionView = f.observeAccessCalls();
  assert.equal(actionView.canOfferWorkActions(), true);
  assert.equal(actionView.authorizeWorkWrite(), false);
  assert.equal(f.observeAccessCalls(), readsBeforeActionView);
  current = false;
  assert.equal(actionView.canOfferWorkActions(), false);
  current = true;
  const write = await resolveSharedWorkAccess(
    f.root,
    session,
    target.id,
    true,
    signal,
  );
  assert.ok(write);
  // 取得の資格は要求したときだけ受け入れ、連携済みホストの厳密なHTTPS URLへだけ本人のトークンを渡す（F2）。
  assert.equal(write.retrieval, undefined);
  let rotated = false;
  const retrievalSession = {
    ...session,
    readHostToken: (host: string) =>
      rotated ? "rotated-token" : session.readHostToken(host),
  };
  const retrieving = await resolveSharedWorkAccess(
    f.root,
    retrievalSession,
    target.id,
    true,
    signal,
    ["retrieval"],
  );
  assert.ok(retrieving?.retrieval && retrieving.retrieval.kind === "shared");
  const {
    address: retrievalAddress,
    acceptsAddress,
    readAccessToken,
  } = retrieving.retrieval;
  assert.equal(
    retrievalAddress,
    `https://git.example.test/fixture/${target.id}.git`,
  );
  assert.equal(acceptsAddress(retrievalAddress), true);
  assert.equal(typeof readAccessToken(retrievalAddress), "string");
  for (const rejected of [
    `https://other.example.test/fixture/${target.id}.git`,
    `https://git.example.test:8443/fixture/${target.id}.git`,
    `https://user@git.example.test/fixture/${target.id}.git`,
    `https://user:secret@git.example.test/fixture/${target.id}.git`,
    `${retrievalAddress}?ref=main`,
    `${retrievalAddress}#main`,
    `http://git.example.test/fixture/${target.id}.git`,
    `ssh://git.example.test/fixture/${target.id}.git`,
  ]) {
    assert.equal(acceptsAddress(rejected), false, rejected);
    assert.equal(readAccessToken(rejected), null, rejected);
  }
  // セッションの失効・連携の資格の入替え後は、受付済みの資格でもトークンを返さない。
  current = false;
  assert.equal(readAccessToken(retrievalAddress), null);
  current = true;
  rotated = true;
  assert.equal(readAccessToken(retrievalAddress), null);
  rotated = false;
  assert.equal(typeof readAccessToken(retrievalAddress), "string");
  // 書込み権限のない要求には取得の資格を作らない。
  f.permissions.set(target.id, "read");
  assert.equal(
    await resolveSharedWorkAccess(
      f.root,
      retrievalSession,
      target.id,
      true,
      signal,
      ["retrieval"],
    ),
    null,
  );
  f.permissions.set(target.id, "write");
  // 本人のホストの資格がなければ、取得の資格を作らない（github.comでの未連携は
  // git_host_link_requiredになることを「Gitホスト連携なしでは…」の試験で確認する）。
  assert.equal(
    await resolveSharedWorkAccess(
      f.root,
      { ...session, readHostToken: () => null },
      target.id,
      true,
      signal,
      ["retrieval"],
    ),
    null,
  );
  // 本人の取得資格がない要求は、作業領域を観測する前にretrieval_not_authorizedで止める。
  assert.deepEqual(
    executeWorkspaceGitOperation(
      workspaceSecrets,
      {
        root: write.root,
        principalId: write.principalId,
        authorizeWorkWrite: write.authorizeWorkWrite,
      },
      "direct",
      { kind: "fetch" },
      { kind: "shared", retrieval: null, identity: null },
    ),
    { status: "blocked", reason: "retrieval_not_authorized" },
  );
  const readsBeforeStorage = f.observeAccessCalls();
  const taskInput = {
    title: "共有のTask",
    objectiveId: null,
    definition: {
      instruction: "確認",
      acceptanceCriteria: ["結果を確認"],
      allowedPaths: ["src/index.ts"],
      readPaths: [],
    },
  };
  const saved = await executeWorkDefinitionOperation(write, {
    kind: "create",
    definition: { kind: "task", ...taskInput },
  });
  assert.equal(saved.status, "created");
  const task = { kind: "task", id: saved.id, ...taskInput };
  const admitted = await executeWorkAttemptOperation(write, {
    kind: "admit",
    input: { kind: "task", taskId: task.id, workspaceId: "direct" },
  });
  assert.equal(admitted.status, "queued");
  current = false;
  assert.deepEqual(
    await executeWorkDefinitionOperation(write, {
      kind: "create",
      definition: { kind: "task", ...taskInput, title: "失効後は作らないTask" },
    }),
    {
      status: "blocked",
      reason: "not_authorized",
    },
  );
  assert.equal(f.observeAccessCalls(), readsBeforeStorage);
  assert.deepEqual(fs.readdirSync(path.join(work, "tasks")), [
    `${task.id}.json`,
  ]);
  current = true;
  f.permissions.set(target.id, "read");
  const transport = createApiServer();
  const capability = getRepository(repository.repositoryRoot);
  assert.equal(capability.status, "completed");
  const server = transport.server;
  let origin: URL | null = null;
  const readSharedSession = (request: http.IncomingMessage) =>
    request.headers.cookie === "fixture=current" ? session : null;
  const reserveSharedBody = createSharedBodyAdmission();
  const definitions = createExecutionDefinitionHandler({
    getOrigin: () => origin,
    capability: capability.capability,
    accessRoot: f.root,
    actionToken: "fixture-action",
    readSharedSession,
    reserveSharedBody,
  });
  server.on(
    "request",
    transport.handleRequest(async (incoming, response, requestSignal) => {
      const requestUrl = new URL(incoming.url ?? "/", origin?.origin);
      if (requestUrl.pathname !== `/api/repositories/${target.id}/ai-selection`)
        return definitions(incoming, response, requestSignal);
      return handleAiSelection({
        incoming,
        response,
        requestSignal,
        requestUrl,
        origin: origin?.origin ?? null,
        actionToken: "fixture-action",
        capability: capability.capability,
        sharedAccessRoot: f.root,
        localRepositoryId: undefined,
        readSharedSession,
        readManagementSession: undefined,
      });
    }),
  );
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  origin = new URL(`http://127.0.0.1:${address.port}`);
  f.listeners.push(() => {
    server.closeAllConnections();
    return new Promise<void>((resolve) => server.close(() => resolve()));
  });
  const collection = new URL(`/api/repositories/${target.id}/tasks`, origin)
    .href;
  const detail = `${collection}/${task.id}`;
  const attemptUrl = `${detail}/attempts/${admitted.attemptId}`;
  const anonymous = await fetch(detail);
  assert.equal(anonymous.status, 401);
  await anonymous.text();
  const headers = {
    Cookie: "fixture=current",
    "x-crdd-action-token": "fixture-action",
  };
  await t.test(
    "共有RESTは本文受信枠が満杯なら本文・認可観測を待たず接続を閉じる",
    async (context) => {
      const { origin: requestOrigin } = new URL(collection);
      const rootUrl = `${requestOrigin}/api/repositories/${target.id}`;
      const requestHeaders = {
        ...headers,
        Origin: requestOrigin,
        "content-type": "application/json",
      };
      f.permissions.set(target.id, "write");
      context.after(() => f.permissions.set(target.id, "read"));
      const created = await fetch(`${rootUrl}/objectives`, {
        method: "POST",
        headers: requestHeaders,
        body: JSON.stringify({
          title: "受信枠の試験用Objective",
          definition: {
            purpose: "受付を確認する",
            acceptanceCriteria: ["合格"],
          },
        }),
      });
      assert.equal(created.status, 201);
      const { id: objectiveId } = await created.json();
      assert.equal(typeof objectiveId, "string");
      const objectiveUrl = `${rootUrl}/objectives/${objectiveId}`;
      try {
        const directories = [
          path.join(work, "tasks"),
          path.join(work, "objectives"),
        ];
        const listRecords = () =>
          directories.map((directory) => fs.readdirSync(directory).sort());
        const namesBefore = listRecords();
        const records = [
          path.join(work, "tasks", `${task.id}.json`),
          path.join(work, "objectives", `${objectiveId}.json`),
          path.join(
            repository.repositoryRoot,
            ".crdd",
            "workspaces",
            "direct",
            "queue.json",
          ),
        ];
        const before = records.map((file) => fs.readFileSync(file));
        const accessCalls = f.observeAccessCalls();
        const held = [
          reserveSharedBody(session.principal.userId),
          reserveSharedBody(session.principal.userId),
        ];
        try {
          assert.ok(held.every(Boolean));
          for (const url of [
            collection,
            `${detail}/attempts`,
            `${attemptUrl}/cancel`,
            ...["pause", "end", "resume"].map(
              (action) => `${objectiveUrl}/${action}`,
            ),
          ]) {
            const result = await readResponseBeforeRequestBody(
              new URL(url),
              requestHeaders,
              20,
            );
            assert.equal(result.status, 503, url);
            assert.equal(result.headers["retry-after"], undefined, url);
            assert.deepEqual(JSON.parse(result.body), {
              error: "request_body_capacity_unavailable",
            });
          }
          assert.equal(f.observeAccessCalls(), accessCalls);
          assert.deepEqual(
            records.map((file) => fs.readFileSync(file)),
            before,
          );
          assert.deepEqual(listRecords(), namesBefore);
        } finally {
          for (const release of held) release?.();
        }
      } finally {
        const deleted = await fetch(objectiveUrl, {
          method: "DELETE",
          headers: requestHeaders,
        });
        assert.equal(deleted.status, 200);
        await deleted.text();
      }
    },
  );
  await t.test(
    "共有のTask試行は本文受信より先に書込み権限を確認する",
    async () => {
      const queueFile = path.join(
        repository.repositoryRoot,
        ".crdd",
        "workspaces",
        "direct",
        "queue.json",
      );
      const taskFile = path.join(work, "tasks", `${task.id}.json`);
      const before = [taskFile, queueFile].map((file) => fs.readFileSync(file));
      const endpoint = new URL(`${detail}/attempts`);
      const requestHeaders = {
        ...headers,
        Origin: endpoint.origin,
        "content-type": "application/json",
      };
      const oversized = () =>
        readResponseBeforeRequestBody(
          endpoint,
          requestHeaders,
          4 * 1024 * 1024 + 1,
        );
      try {
        f.permissions.set(target.id, "read");
        const denied = await oversized();
        assert.equal(denied.status, 404);
        assert.deepEqual(JSON.parse(denied.body), {
          error: "resource_not_found",
        });
        f.permissions.set(target.id, "write");
        assert.equal((await oversized()).status, 413);
        const invalid = await fetch(endpoint, {
          method: "POST",
          headers: requestHeaders,
          body: JSON.stringify({ workspaceId: "invalid-workspace" }),
        });
        assert.equal(invalid.status, 400);
        await invalid.text();
        const mcp = await openFixtureMcp(f, f.listeners);
        const observedBefore = f.observeAccessCalls();
        const badTool = await call(mcp, f.mcpToken, "crdd.start_work_attempt", {
          repositoryId: target.id,
          taskId: task.id,
          workspaceId: "invalid-workspace",
        });
        assert.ok(
          isMcpInvalidArguments(
            await badTool.json(),
            "crdd.start_work_attempt",
          ),
        );
        assert.equal(f.observeAccessCalls(), observedBefore);
        f.permissions.set(target.id, "unavailable");
        const unavailable = await oversized();
        assert.equal(unavailable.status, 503);
        assert.deepEqual(JSON.parse(unavailable.body), {
          error: "execution_definition_unavailable",
        });
        const inaccessibleTool = await call(
          mcp,
          f.mcpToken,
          "crdd.start_work_attempt",
          {
            repositoryId: target.id,
            taskId: task.id,
            workspaceId: "direct",
          },
        );
        assert.equal(inaccessibleTool.status, 200);
        assert.equal((await inaccessibleTool.json()).result.isError, true);
        assert.deepEqual(
          [taskFile, queueFile].map((file) => fs.readFileSync(file)),
          before,
        );
      } finally {
        f.permissions.set(target.id, "read");
      }
    },
  );
  await t.test(
    "共有の定義削除は書込みを許可された対象だけをREST・MCPで消す",
    async () => {
      f.permissions.set(target.id, "write");
      const create = async (title: string) => {
        const result = await executeWorkDefinitionOperation(write, {
          kind: "create",
          definition: { kind: "task", ...taskInput, title },
        });
        assert.equal(result.status, "created");
        return result.id;
      };
      const ids = [
        await create("HTTPで削除"),
        await create("MCPで削除"),
      ] as const;
      const paths = ids.map((id) => path.join(work, "tasks", `${id}.json`));
      const original = paths.map((file) => fs.readFileSync(file));
      const mcp = await openFixtureMcp(f, f.listeners);
      const remove = (repositoryId: string, taskId: string) =>
        fetch(
          new URL(
            `/api/repositories/${repositoryId}/tasks/${taskId}`,
            collection,
          ),
          {
            method: "DELETE",
            headers: { ...headers, Origin: new URL(collection).origin },
          },
        );
      const invoke = async (repositoryId: string, taskId: string) =>
        (
          await (
            await call(mcp, f.mcpToken, "crdd.delete_task", {
              repositoryId,
              taskId,
            })
          ).json()
        ).result;
      try {
        f.permissions.set(target.id, "read");
        const denied = await remove(target.id, ids[0]);
        assert.equal(denied.status, 404);
        const deniedBody = await denied.json();
        assert.deepEqual(deniedBody, { error: "resource_not_found" });
        assert.equal((await invoke(target.id, ids[1])).isError, true);
        f.permissions.set(target.id, "write");
        const unknown = await remove("unknown-repository", ids[0]);
        assert.equal(unknown.status, denied.status);
        assert.deepEqual(await unknown.json(), deniedBody);
        assert.equal(
          (await invoke("unknown-repository", ids[1])).isError,
          true,
        );
        assert.deepEqual(
          paths.map((file) => fs.readFileSync(file)),
          original,
        );
        const rest = await remove(target.id, ids[0]);
        assert.equal(rest.status, 200);
        assert.deepEqual(await rest.json(), { id: ids[0] });
        assert.equal(fs.existsSync(paths[0] ?? ""), false);
        const tool = await invoke(target.id, ids[1]);
        assert.equal(tool.isError, false);
        assert.deepEqual(tool.structuredContent, { id: ids[1] });
        assert.ok(paths.every((file) => !fs.existsSync(file)));
        assert.ok(fs.existsSync(path.join(work, "tasks", `${task.id}.json`)));
      } finally {
        f.permissions.set(target.id, "read");
      }
    },
  );
  await t.test(
    "共有の削除中Objectiveは書込み可能な本人の一覧だけに出す",
    async (recovery) => {
      // 認可は一要求分なので、先行の試験や別の操作の観測期限を引き継がない。
      const writeDefinition = async (
        operation: Parameters<typeof executeWorkDefinitionOperation>[1],
      ) => {
        const writer = await resolveSharedWorkAccess(
          f.root,
          session,
          target.id,
          true,
          signal,
        );
        assert.ok(writer);
        return executeWorkDefinitionOperation(writer, operation);
      };
      const objective = {
        kind: "objective",
        title: "共有で削除するObjective",
        definition: {
          purpose: "削除を確認",
          acceptanceCriteria: ["所属を確認"],
        },
      };
      f.permissions.set(target.id, "write");
      recovery.after(() => {
        f.permissions.set(target.id, "read");
      });
      const savedObjective = await writeDefinition({
        kind: "create",
        definition: objective,
      });
      assert.equal(savedObjective.status, "created");
      const objectiveId = savedObjective.id;
      const savedMember = await writeDefinition({
        kind: "create",
        definition: { kind: "task", ...taskInput, objectiveId },
      });
      assert.equal(savedMember.status, "created");
      const objectiveFile = path.join(
        work,
        "objectives",
        `${objectiveId}.json`,
      );
      const memberFile = path.join(work, "tasks", `${savedMember.id}.json`);
      const unlink = fs.unlinkSync;
      const interrupted = recovery.mock.method(
        fs,
        "unlinkSync",
        (file: fs.PathLike) => {
          if (file === memberFile)
            throw Error("fixture_shared_deletion_interrupted");
          return unlink(file);
        },
      );
      try {
        const result = await writeDefinition({
          kind: "delete",
          resource: "objective",
          id: objectiveId,
        });
        assert.equal(result.status, "unconfirmed", JSON.stringify(result));
      } finally {
        interrupted.mock.restore();
      }
      const endpoint = new URL(
        `/api/repositories/${target.id}/objectives`,
        collection,
      );
      const mcp = await openFixtureMcp(f, f.listeners);
      const find = (page: { objectives: { objectiveId: string }[] }) =>
        page.objectives.find((row) => row.objectiveId === objectiveId);
      const listMcp = async () => {
        const response = await call(mcp, f.mcpToken, "crdd.list_objectives", {
          repositoryId: target.id,
        });
        const { result } = await response.json();
        assert.equal(result.isError, false);
        return find(result.structuredContent);
      };
      try {
        assert.deepEqual(
          find(await (await fetch(endpoint, { headers })).json()),
          { objectiveId, title: objective.title, deleting: true },
        );
        assert.deepEqual(await listMcp(), {
          objectiveId,
          title: objective.title,
          deleting: true,
        });
        f.permissions.set(target.id, "read");
        assert.equal(
          find(await (await fetch(endpoint, { headers })).json()),
          undefined,
        );
        assert.equal(await listMcp(), undefined);
        f.permissions.set(target.id, "write");
        const open = fs.openSync;
        const revoke = recovery.mock.method(
          fs,
          "openSync",
          (...args: Parameters<typeof open>) => {
            const descriptor = open(...args);
            if (args[0] === objectiveFile) current = false;
            return descriptor;
          },
        );
        try {
          const revoked = await fetch(endpoint, { headers });
          assert.equal(current, false);
          assert.equal(revoked.status, 503);
          assert.deepEqual(await revoked.json(), {
            error: "execution_definition_unavailable",
          });
        } finally {
          revoke.mock.restore();
          current = true;
        }
      } finally {
        current = true;
        f.permissions.set(target.id, "write");
        try {
          const resumed = await fetch(`${endpoint.href}/${objectiveId}`, {
            method: "DELETE",
            headers: { ...headers, Origin: endpoint.origin },
          });
          const result = await resumed.json();
          assert.equal(resumed.status, 200, JSON.stringify(result));
          assert.deepEqual(result, { id: objectiveId });
        } finally {
          f.permissions.set(target.id, "read");
        }
      }
    },
  );
  await t.test(
    "共有のAI選定は現行認可で確認した通信先だけを公開する",
    async (projection) => {
      const policy = path.join(
        target.target,
        ".crdd",
        "config",
        "network-policy.json",
      );
      const endpoint = new URL(
        `/api/repositories/${target.id}/ai-selection`,
        origin,
      );
      const fetchSelection = () => fetch(endpoint, { headers });
      const privateValue = "https://fixture.invalid/not-a-display-host";
      assert.equal(fs.existsSync(policy), false);
      const nonManager = await fetchSelection();
      assert.equal(nonManager.status, 403);
      assert.deepEqual(await nonManager.json(), {
        error: "ai_selection_request_rejected",
      });
      const beforeRole = fs.readFileSync(f.current);
      const selectionState = JSON.parse(
        beforeRole.toString("utf8"),
      ) as AccessManagementState;
      const actor = selectionState.users.find(
        ({ userId }) => userId === f.userId,
      );
      assert.ok(actor);
      actor.role = "manager";
      fs.writeFileSync(f.current, JSON.stringify(selectionState));
      try {
        fs.writeFileSync(
          policy,
          JSON.stringify({
            allowedHosts: ["policy.example.invalid"],
          }),
        );
        const ready = await fetchSelection();
        assert.equal(ready.status, 200);
        const selection = await ready.json();
        assert.equal(selection.selection.status, "missing");
        assert.equal(selection.canSave, false);
        assert.deepEqual(selection.additionalHosts, ["policy.example.invalid"]);
        fs.writeFileSync(
          policy,
          JSON.stringify({
            allowedHosts: ["policy.example.invalid", privateValue],
          }),
        );
        const response = await fetchSelection();
        assert.equal(response.status, 200);
        const body = await response.text();
        assert.equal(body.includes(privateValue), false);
        assert.deepEqual(JSON.parse(body), {
          ...selection,
          additionalHosts: null,
        });
        const anonymous = await fetch(endpoint);
        assert.equal(anonymous.status, 401);
        assert.deepEqual(await anonymous.json(), { error: "login_required" });
        fs.writeFileSync(
          policy,
          JSON.stringify({
            allowedHosts: ["policy.example.invalid"],
          }),
        );
        const open = fs.openSync;
        let observed = false;
        const revoke = projection.mock.method(
          fs,
          "openSync",
          (...args: Parameters<typeof open>) => {
            const descriptor = open(...args);
            if (args[0] === policy) {
              observed = true;
              current = false;
            }
            return descriptor;
          },
        );
        syncBuiltinESMExports();
        try {
          const revoked = await fetchSelection();
          assert.equal(observed, true);
          assert.equal(revoked.status, 403);
          assert.deepEqual(await revoked.json(), {
            error: "ai_selection_request_rejected",
          });
        } finally {
          current = true;
          revoke.mock.restore();
          syncBuiltinESMExports();
        }
      } finally {
        fs.writeFileSync(f.current, beforeRole);
        if (fs.existsSync(policy)) fs.unlinkSync(policy);
      }
    },
  );
  const allowed = await fetch(detail, { headers });
  assert.equal(allowed.status, 200);
  assert.deepEqual(await allowed.json(), { ...task, availableActions: [] });
  const tasks = {
    tasks: [{ taskId: task.id, title: task.title, objectiveId: null }],
    continuation: null,
  };
  const anonymousTaskList = await fetch(collection);
  assert.equal(anonymousTaskList.status, 401);
  assert.equal((await anonymousTaskList.text()).includes(task.id), false);
  const authorizedTaskList = await fetch(collection, { headers });
  assert.equal(authorizedTaskList.status, 200);
  assert.deepEqual(await authorizedTaskList.json(), tasks);
  const workspaceRegistrations = new URL(
    `/api/repositories/${target.id}/workspaces`,
    origin,
  );
  const anonymousRegistrations = await fetch(workspaceRegistrations);
  assert.equal(anonymousRegistrations.status, 401);
  await anonymousRegistrations.text();
  assert.deepEqual(
    await (await fetch(workspaceRegistrations, { headers })).json(),
    {
      workspaces: [{ workspaceId: "direct", name: "Direct" }],
      continuation: null,
    },
  );
  const beforeAttemptAccess = f.observeAccessCalls();
  const attempt = await fetch(attemptUrl, { headers });
  assert.equal(attempt.status, 200);
  assert.deepEqual(await attempt.json(), {
    taskId: task.id,
    attemptId: admitted.attemptId,
    workspaceId: "direct",
    availableActions: [],
    state: "accepted",
  });
  assert.equal(f.observeAccessCalls(), beforeAttemptAccess + 1);
  const taskFile = path.join(work, "tasks", `${task.id}.json`);
  const queueFile = path.join(
    repository.repositoryRoot,
    ".crdd",
    "workspaces",
    "direct",
    "queue.json",
  );
  const taskBefore = fs.readFileSync(taskFile);
  const queueBefore = fs.readFileSync(queueFile);
  f.permissions.set(target.id, "write");
  try {
    const missingManager = await fetch(`${detail}/attempts`, {
      headers: {
        ...headers,
        Origin: origin.origin,
        "Content-Type": "application/json",
      },
      method: "POST",
      body: JSON.stringify({ workspaceId: "direct" }),
    });
    assert.equal(missingManager.status, 503);
    assert.equal(missingManager.headers.has("Retry-After"), false);
    const refused = await missingManager.json();
    assert.deepEqual(refused, {
      error: "execution_definition_unavailable",
      details: { status: "blocked", reason: "attempt_dispatch_unavailable" },
    });
    const unmanagedSource = await fixtureOAuthResolver(f)(f.mcpToken);
    assert.ok(unmanagedSource);
    const unmanaged = await invokeMcpSource(
      unmanagedSource,
      packet("crdd.start_work_attempt", {
        repositoryId: target.id,
        taskId: task.id,
        workspaceId: "direct",
      }),
      signal,
    );
    const rejected = unmanaged.result as {
      isError: boolean;
      structuredContent: unknown;
    };
    assert.equal(rejected.isError, true);
    assert.deepEqual(rejected.structuredContent, refused.details);
    assert.deepEqual(fs.readFileSync(taskFile), taskBefore);
    assert.deepEqual(fs.readFileSync(queueFile), queueBefore);
  } finally {
    f.permissions.set(target.id, "read");
  }
  const workAttemptRuns = createWorkAttemptRuns();
  const workMcp = await startMcpAuthenticatedStreamableHttp(
    fixtureOAuthResolver(f, workAttemptRuns),
    { port: 0 },
  );
  const mcpBase = `http://${workMcp.host}:${workMcp.port}`;
  f.listeners.push(async () => {
    await workAttemptRuns.close();
    assert.equal((await workMcp.close()).cleanupConfirmed, true);
  });
  const attemptArgs = {
    repositoryId: target.id,
    taskId: task.id,
    attemptId: admitted.attemptId,
  };
  const throughMcp = await (
    await call(mcpBase, f.mcpToken, "crdd.get_work_attempt", attemptArgs)
  ).json();
  assert.equal(throughMcp.result.isError, false);
  assert.deepEqual(throughMcp.result.structuredContent, {
    taskId: task.id,
    attemptId: admitted.attemptId,
    workspaceId: "direct",
    availableActions: [],
    state: "accepted",
  });
  const deniedStart = await (
    await call(mcpBase, f.mcpToken, "crdd.start_work_attempt", {
      repositoryId: target.id,
      taskId: task.id,
      workspaceId: "direct",
    })
  ).json();
  assert.equal(deniedStart.result.isError, true);
  assert.equal(deniedStart.result.structuredContent.reason, "not_authorized");
  const registered = await (
    await call(mcpBase, f.mcpToken, "crdd.list_workspaces", {
      repositoryId: target.id,
    })
  ).json();
  assert.equal(registered.result.isError, false);
  assert.deepEqual(registered.result.structuredContent, {
    workspaces: [{ workspaceId: "direct", name: "Direct" }],
    continuation: null,
  });
  const taskListViaMcp = await (
    await call(mcpBase, f.mcpToken, "crdd.list_tasks", {
      repositoryId: target.id,
    })
  ).json();
  assert.equal(taskListViaMcp.result.isError, false);
  assert.deepEqual(taskListViaMcp.result.structuredContent, tasks);
  const taskViaMcp = await (
    await call(mcpBase, f.mcpToken, "crdd.get_task", {
      repositoryId: target.id,
      taskId: task.id,
    })
  ).json();
  assert.equal(taskViaMcp.result.isError, false);
  assert.deepEqual(taskViaMcp.result.structuredContent, {
    ...task,
    availableActions: [],
  });
  const candidate = {
    title: "作成を拒否するTask",
    objectiveId: null,
    definition: task.definition,
  };
  const deniedCreate = await fetch(collection, {
    method: "POST",
    headers: {
      ...headers,
      "Content-Type": "application/json",
      Origin: origin.origin,
    },
    body: JSON.stringify(candidate),
  });
  assert.equal(deniedCreate.status, 404);
  assert.deepEqual(await deniedCreate.json(), { error: "resource_not_found" });
  const deniedCreateViaMcp = await (
    await call(mcpBase, f.mcpToken, "crdd.create_task", {
      repositoryId: target.id,
      ...candidate,
    })
  ).json();
  assert.equal(deniedCreateViaMcp.result.isError, true);
  assert.deepEqual(deniedCreateViaMcp.result.structuredContent, {
    status: "blocked",
    reason: "not_authorized",
  });
  assert.deepEqual(await (await fetch(collection, { headers })).json(), tasks);
  const deniedDiscard = await (
    await call(mcpBase, f.mcpToken, "crdd.delete_workspace", {
      repositoryId: target.id,
      workspaceId: "12345678-0000-4000-8000-000000000020",
    })
  ).json();
  assert.equal(deniedDiscard.result.isError, true);
  assert.deepEqual(deniedDiscard.result.structuredContent, {
    status: "blocked",
    reason: "not_authorized",
  });
  await t.test(
    "新規Taskの照会は引渡し役・実行監視が未構成でも定義を返し、開始は案内しない",
    async () => {
      const freshInput = { ...taskInput, title: "試行未登録の共有Task" };
      const readMcp = async (taskId: string) => {
        const result = await (
          await call(mcpBase, f.mcpToken, "crdd.get_task", {
            repositoryId: target.id,
            taskId,
          })
        ).json();
        assert.equal(result.result.isError, false);
        return result.result.structuredContent;
      };
      f.permissions.set(target.id, "write");
      let createdId: string | undefined;
      try {
        const creation = await fetch(collection, {
          method: "POST",
          headers: {
            ...headers,
            Origin: origin?.origin ?? "",
            "Content-Type": "application/json",
          },
          body: JSON.stringify(freshInput),
        });
        assert.equal(creation.status, 201);
        const { id } = await creation.json();
        assert.equal(typeof id, "string");
        createdId = id;
        const fresh = { kind: "task", id, ...freshInput };
        const withoutDispatcher = await fetch(`${collection}/${fresh.id}`, {
          headers,
        });
        assert.equal(withoutDispatcher.status, 200);
        assert.deepEqual(await withoutDispatcher.json(), {
          ...fresh,
          availableActions: ["rename", "update", "delete"],
        });
        assert.deepEqual(await readMcp(id), {
          ...fresh,
          availableActions: ["rename", "update", "delete"],
        });
        const freshPath = path.join(work, "tasks", `${id}.json`);
        const freshBytes = fs.readFileSync(freshPath);
        const noMonitor = await (
          await call(mcpBase, f.mcpToken, "crdd.start_work_attempt", {
            repositoryId: target.id,
            taskId: id,
            workspaceId: "direct",
          })
        ).json();
        assert.equal(noMonitor.result.isError, true);
        assert.deepEqual(noMonitor.result.structuredContent, {
          status: "blocked",
          reason: "attempt_dispatch_unavailable",
        });
        assert.deepEqual(fs.readFileSync(freshPath), freshBytes);
        f.permissions.set(target.id, "read");
        assert.deepEqual(await readMcp(id), {
          ...fresh,
          availableActions: [],
        });
      } finally {
        if (createdId)
          fs.unlinkSync(path.join(work, "tasks", `${createdId}.json`));
        f.permissions.set(target.id, "read");
      }
    },
  );
  f.permissions.delete(target.id);
  const forbiddenTaskList = await fetch(collection, { headers });
  assert.equal(forbiddenTaskList.status, 403);
  assert.deepEqual(await forbiddenTaskList.json(), {
    error: "execution_definition_unavailable",
  });
  const forbiddenTaskListViaMcp = await (
    await call(mcpBase, f.mcpToken, "crdd.list_tasks", {
      repositoryId: target.id,
    })
  ).json();
  assert.equal(forbiddenTaskListViaMcp.result.isError, true);
  assert.deepEqual(forbiddenTaskListViaMcp.result.structuredContent, {
    status: "blocked",
    reason: "not_authorized",
  });
  const forbiddenRegistrations = await fetch(workspaceRegistrations, {
    headers,
  });
  assert.equal(forbiddenRegistrations.status, 403);
  await forbiddenRegistrations.text();
  const forbiddenDiff = await (
    await call(mcpBase, f.mcpToken, "crdd.get_workspace_diff", {
      repositoryId: target.id,
      workspaceId: "12345678-0000-4000-8000-000000000020",
      comparison: "committed",
      path: "hidden.txt",
    })
  ).json();
  assert.equal(forbiddenDiff.result.isError, true);
  assert.deepEqual(forbiddenDiff.result.structuredContent, {
    status: "blocked",
    reason: "not_authorized",
  });
  const forbiddenAttempt = await fetch(attemptUrl, { headers });
  assert.equal(forbiddenAttempt.status, 403);
  assert.deepEqual(await forbiddenAttempt.json(), {
    error: "execution_definition_unavailable",
  });
  const forbiddenMcpAttempt = await (
    await call(mcpBase, f.mcpToken, "crdd.get_work_attempt", attemptArgs)
  ).json();
  assert.equal(forbiddenMcpAttempt.result.isError, true);
  assert.deepEqual(forbiddenMcpAttempt.result.structuredContent, {
    status: "blocked",
    reason: "not_authorized",
  });
  f.permissions.set(target.id, "unavailable");
  const unknownDiscard = await (
    await call(mcpBase, f.mcpToken, "crdd.delete_workspace", {
      repositoryId: target.id,
      workspaceId: "12345678-0000-4000-8000-000000000020",
    })
  ).json();
  assert.equal(unknownDiscard.result.isError, true);
  assert.deepEqual(unknownDiscard.result.structuredContent, {
    status: "unconfirmed",
    reason: "workspace_unavailable",
  });
  const unknownAccess = await fetch(attemptUrl, { headers });
  assert.equal(unknownAccess.status, 503);
  assert.deepEqual(await unknownAccess.json(), {
    error: "execution_definition_unavailable",
  });
  const unknownMcpAttempt = await (
    await call(mcpBase, f.mcpToken, "crdd.get_work_attempt", attemptArgs)
  ).json();
  assert.equal(unknownMcpAttempt.result.isError, true);
  assert.deepEqual(unknownMcpAttempt.result.structuredContent, {
    status: "unconfirmed",
  });
  f.permissions.set(target.id, "read");
  const denied = await fetch(collection, {
    method: "POST",
    headers: {
      ...headers,
      "Content-Type": "application/json",
      Origin: origin.origin,
    },
    body: JSON.stringify({ ...taskInput, title: "HTTPで作成を拒否するTask" }),
  });
  assert.equal(denied.status, 404);
  assert.deepEqual(await denied.json(), { error: "resource_not_found" });
  const open = fs.openSync;
  const file = path.join(work, "tasks", `${task.id}.json`);
  const fault = t.mock.method(
    fs,
    "openSync",
    (...args: Parameters<typeof open>) => {
      if (args[0] === file && args[1] === "r") current = false;
      return open(...args);
    },
  );
  try {
    for (const url of [detail, attemptUrl, collection]) {
      current = true;
      const revoked = await fetch(url, { headers });
      assert.equal(revoked.status, 503);
      assert.deepEqual(await revoked.json(), {
        error: "execution_definition_unavailable",
      });
    }
  } finally {
    fault.mock.restore();
  }
  assert.equal(current, false);
  assert.deepEqual(fs.readdirSync(path.join(work, "tasks")), [
    `${task.id}.json`,
  ]);

  await t.test(
    "共有の初回定義作成は現在の書込み権限を使い、Originを一度だけ取得する",
    async (initialization) => {
      assert.ok(origin);
      current = true;
      const endpoint = new URL(`/api/repositories/${other.id}/tasks`, origin);
      const create = () =>
        fetch(endpoint, {
          method: "POST",
          headers: {
            ...headers,
            Origin: endpoint.origin,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            title: "最初の共有Task",
            objectiveId: null,
            definition: task.definition,
          }),
        });
      const createMcp = async () =>
        (
          await call(mcpBase, f.mcpToken, "crdd.create_task", {
            repositoryId: other.id,
            title: "次の共有Task",
            objectiveId: null,
            definition: task.definition,
          })
        ).json();
      const store = path.join(other.target, ".crdd", "works");
      f.permissions.set(other.id, "read");
      const denied = await create();
      assert.equal(denied.status, 404);
      assert.deepEqual(await denied.json(), { error: "resource_not_found" });
      const deniedMcp = await createMcp();
      assert.equal(deniedMcp.result.isError, true);
      assert.deepEqual(deniedMcp.result.structuredContent, {
        status: "blocked",
        reason: "not_authorized",
      });
      assert.equal(fs.existsSync(store), false);
      f.permissions.set(other.id, "write");
      let originReads = 0;
      const spawn = childProcess.spawnSync;
      const observe = initialization.mock.method(
        childProcess,
        "spawnSync",
        (...args: Parameters<typeof spawn>) => {
          const command = args[1];
          if (
            Array.isArray(command) &&
            command.includes("--get-all") &&
            command.includes("remote.origin.url")
          )
            originReads++;
          return spawn(...args);
        },
      );
      syncBuiltinESMExports();
      let created: Response;
      try {
        created = await create();
      } finally {
        observe.mock.restore();
        syncBuiltinESMExports();
      }
      assert.equal(created.status, 201);
      const first = await created.json();
      assert.match(first.id, /^[0-9a-f-]{36}$/u);
      assert.equal(
        created.headers.get("location"),
        `${endpoint.pathname}/${first.id}`,
      );
      assert.equal(originReads, 1);
      const next = await createMcp();
      assert.equal(next.result.isError, false);
      const nextId = next.result.structuredContent.id;
      assert.match(nextId, /^[0-9a-f-]{36}$/u);
      assert.notEqual(nextId, first.id);
      assert.deepEqual(
        fs.readdirSync(path.join(store, "tasks")).sort(),
        [`${first.id}.json`, `${nextId}.json`].sort(),
      );
    },
  );

  await t.test(
    "共有の分割定義は取消・認可の変化を保存と結果公開の境界で区別する",
    async (boundary) => {
      assert.ok(origin);
      current = true;
      f.permissions.set(target.id, "write");
      const manifestFile = path.join(
        target.target,
        ".crdd",
        "config",
        "repository-manifest.json",
      );
      const originalManifest = fs.readFileSync(manifestFile);
      const originalRemote = git(target.target, "remote", "get-url", "origin");
      const writeHeaders = {
        ...headers,
        Origin: origin.origin,
        "Content-Type": "application/json",
      };
      const creation = await fetch(collection, {
        method: "POST",
        headers: writeHeaders,
        body: JSON.stringify({
          title: "保存と公開の境界を確認するTask",
          objectiveId: null,
          definition: task.definition,
        }),
      });
      assert.equal(creation.status, 201);
      const { id: updateId } = await creation.json();
      assert.equal(typeof updateId, "string");
      const updateUrl = `${collection}/${updateId}`;
      const savedFile = path.join(work, "tasks", `${updateId}.json`);
      const initial = fs.readFileSync(savedFile);
      const cancelled = new AbortController();
      const source = await fixtureOAuthResolver(f)(f.mcpToken);
      assert.ok(source);
      const permission = f.permissions.get.bind(f.permissions);
      const interrupt = boundary.mock.method(
        f.permissions,
        "get",
        (id: string) => {
          const observed = permission(id);
          if (id === target.id) cancelled.abort();
          return observed;
        },
      );
      try {
        const count = f.observeAccessCalls();
        const response = await invokeMcpSource(
          source,
          packet("crdd.update_task", {
            repositoryId: target.id,
            taskId: updateId,
            definition: { instruction: "取消後に保存しない" },
          }),
          signal,
          cancelled.signal,
        );
        assert.equal(response, null);
        assert.equal(cancelled.signal.aborted, true);
        assert.equal(f.observeAccessCalls(), count + 1);
        assert.deepEqual(fs.readFileSync(savedFile), initial);
      } finally {
        interrupt.mock.restore();
      }

      for (const cause of ["manifest", "origin", "deadline"] as const) {
        const before = fs.readFileSync(savedFile);
        const definition = { instruction: `境界の確認: ${cause}` };
        for (const phase of ["before-save", "after-save"] as const) {
          let changed = false;
          let elapsed = 0;
          const now = performance.now.bind(performance);
          const clock =
            cause === "deadline"
              ? boundary.mock.method(performance, "now", () => now() + elapsed)
              : undefined;
          const change = () => {
            if (changed) return;
            changed = true;
            if (cause === "manifest")
              fs.writeFileSync(
                manifestFile,
                JSON.stringify({
                  ...JSON.parse(originalManifest.toString("utf8")),
                  repositoryRole: "changed-target",
                }),
              );
            else if (cause === "origin")
              git(
                target.target,
                "remote",
                "set-url",
                "origin",
                "https://fixture.invalid/different/repository.git",
              );
            else elapsed = 10_001;
          };
          const open = fs.openSync;
          const rename = fs.renameSync;
          const fault =
            phase === "before-save"
              ? boundary.mock.method(
                  fs,
                  "openSync",
                  (...args: Parameters<typeof open>) => {
                    const fd = open(...args);
                    if (args[0] === savedFile && args[1] === "r") change();
                    return fd;
                  },
                )
              : boundary.mock.method(
                  fs,
                  "renameSync",
                  (...args: Parameters<typeof rename>) => {
                    rename(...args);
                    if (args[1] === savedFile) change();
                  },
                );
          syncBuiltinESMExports();
          try {
            if (phase === "before-save") {
              const response = await fetch(updateUrl, {
                method: "PATCH",
                headers: writeHeaders,
                body: JSON.stringify({ definition }),
              });
              assert.equal(response.status, 503, `${cause}: ${phase}`);
              assert.deepEqual(await response.json(), {
                error: "execution_definition_unavailable",
              });
            } else {
              const response = await (
                await call(mcpBase, f.mcpToken, "crdd.update_task", {
                  repositoryId: target.id,
                  taskId: updateId,
                  definition,
                })
              ).json();
              assert.equal(response.result.isError, true, cause);
              assert.deepEqual(response.result.structuredContent, {
                status: "unconfirmed",
              });
            }
            assert.equal(changed, true, `${cause}: ${phase}`);
          } finally {
            fault.mock.restore();
            clock?.mock.restore();
            syncBuiltinESMExports();
            if (changed && cause === "manifest")
              fs.writeFileSync(manifestFile, originalManifest);
            if (changed && cause === "origin")
              git(target.target, "remote", "set-url", "origin", originalRemote);
          }
          const after = fs.readFileSync(savedFile);
          if (phase === "before-save") assert.deepEqual(after, before, cause);
          else assert.notDeepEqual(after, before, cause);
        }
        const observed = await fetch(updateUrl, { headers });
        assert.equal(observed.status, 200);
        assert.deepEqual((await observed.json()).definition, {
          ...task.definition,
          ...definition,
        });
      }
    },
  );

  await t.test(
    "共有の差分とマージは現在の認可・対象・機密検査をRESTとMCPでそろえる",
    async (registrationTest) => {
      assert.ok(origin);
      const httpOrigin = origin.origin;
      current = true;
      f.permissions.set(target.id, "write");
      const post = (url: string | URL, body: unknown) =>
        fetch(url, {
          method: "POST",
          headers: {
            ...headers,
            "Content-Type": "application/json",
            Origin: httpOrigin,
          },
          body: JSON.stringify(body),
        });
      const cancelled = await post(`${attemptUrl}/cancel`, {});
      assert.equal(cancelled.status, 200, await cancelled.text());
      const workspaceId = randomUUID();
      const baseCommit = git(target.target, "rev-parse", "HEAD");
      const otherHead = git(other.target, "rev-parse", "HEAD");
      const baseBranch = git(target.target, "symbolic-ref", "--short", "HEAD");
      const registration = {
        workspaceId,
        name: "調査用の作業領域",
        baseCommit,
        baseBranch,
      };
      const spawn = childProcess.spawnSync;
      let additions = 0;
      const observeAdd = registrationTest.mock.method(
        childProcess,
        "spawnSync",
        (...args: Parameters<typeof spawn>) => {
          const command = args[1];
          if (
            Array.isArray(command) &&
            /^git(?:\.exe)?$/iu.test(path.basename(args[0]))
          ) {
            const index = command.indexOf("worktree");
            if (index !== -1 && command[index + 1] === "add") additions++;
          }
          return spawn(...args);
        },
      );
      syncBuiltinESMExports();
      registrationTest.after(() => {
        observeAdd.mock.restore();
        syncBuiltinESMExports();
      });
      const registrationHeaders = {
        ...headers,
        "Content-Type": "application/json",
        Origin: httpOrigin,
      };
      const oversizedRegistration = () =>
        readResponseBeforeRequestBody(
          workspaceRegistrations,
          registrationHeaders,
          16 * 1024 + 1,
        );
      assert.equal((await oversizedRegistration()).status, 413);
      f.permissions.set(target.id, "read");
      assert.equal((await oversizedRegistration()).status, 404);
      const mcpRegister = (input: object) =>
        call(mcpBase, f.mcpToken, "crdd.create_workspace", {
          repositoryId: target.id,
          ...input,
        }).then((result) => result.json());
      const deniedRegistration = await mcpRegister(registration);
      assert.equal(deniedRegistration.result.isError, true);
      assert.deepEqual(deniedRegistration.result.structuredContent, {
        status: "blocked",
        reason: "not_authorized",
      });
      const registrationRoot = path.join(target.target, ".crdd", "workspaces");
      assert.equal(
        fs.existsSync(path.join(registrationRoot, workspaceId)),
        false,
      );
      f.permissions.set(target.id, "write");
      assert.ok(
        isMcpInvalidArguments(
          await mcpRegister({ ...registration, operation: "rename" }),
          "crdd.create_workspace",
        ),
      );
      const localOnly = path.join(target.target, "workspace-local-only.txt");
      fs.writeFileSync(localOnly, "keep in primary\n");
      const unconfirmed = await post(workspaceRegistrations, registration);
      assert.equal(unconfirmed.status, 409);
      assert.equal(
        (await unconfirmed.json()).details.reason,
        "workspace_creation_confirmation_required",
      );
      const confirmed = {
        ...registration,
        acceptUncommittedChangesExcluded: true,
      };
      const stale = await mcpRegister({ ...confirmed, baseCommit: otherHead });
      assert.deepEqual(stale.result.structuredContent, {
        status: "blocked",
        reason: "workspace_creation_branch_head_changed",
      });
      assert.equal(
        fs.existsSync(path.join(registrationRoot, workspaceId)),
        false,
      );
      const revokedId = randomUUID();
      const reservedDirectory = path.join(registrationRoot, revokedId);
      const mkdir = fs.mkdirSync;
      let reservationObserved = false;
      const interrupt = t.mock.method(
        fs,
        "mkdirSync",
        (...args: Parameters<typeof mkdir>) => {
          const result = Reflect.apply(mkdir, fs, args);
          if (args[0] === reservedDirectory) {
            reservationObserved = true;
            current = false;
          }
          return result;
        },
      );
      try {
        const revoked = await post(workspaceRegistrations, {
          ...confirmed,
          workspaceId: revokedId,
        });
        assert.equal(revoked.status, 503);
        assert.deepEqual(await revoked.json(), {
          error: "workspace_outcome_unconfirmed",
        });
      } finally {
        interrupt.mock.restore();
        current = true;
      }
      assert.equal(reservationObserved, true);
      assert.equal(additions, 0);
      assert.equal(
        fs.existsSync(path.join(reservedDirectory, "worktree")),
        false,
      );
      assert.equal(
        git(
          target.target,
          "for-each-ref",
          `refs/heads/crdd/workspace/${revokedId}`,
        ),
        "",
      );
      assert.deepEqual(
        await (await fetch(workspaceRegistrations, { headers })).json(),
        {
          workspaces: [{ workspaceId: "direct", name: "Direct" }],
          continuation: null,
        },
      );
      const created = await post(workspaceRegistrations, confirmed);
      assert.equal(created.status, 201, await created.text());
      assert.equal(additions, 1);
      const duplicate = await mcpRegister(confirmed);
      assert.deepEqual(duplicate.result.structuredContent, {
        status: "blocked",
        reason: "workspace_exists",
      });
      assert.equal(additions, 1);
      const tree = path.join(
        target.target,
        ".crdd",
        "workspaces",
        workspaceId,
        "worktree",
      );
      assert.equal(git(tree, "rev-parse", "HEAD"), baseCommit);
      assert.equal(
        fs.existsSync(path.join(tree, "workspace-local-only.txt")),
        false,
      );
      assert.equal(fs.readFileSync(localOnly, "utf8"), "keep in primary\n");
      fs.unlinkSync(localOnly);
      fs.writeFileSync(path.join(tree, "shared-merge.txt"), "selected\n");
      git(tree, "add", "--", "shared-merge.txt");
      commit(tree, "shared merge fixture");
      const sourceCommit = git(tree, "rev-parse", "HEAD");
      const diff = {
        repositoryId: target.id,
        workspaceId,
        path: "shared-merge.txt",
        comparison: "working",
      };
      const diffUrl = `${workspaceRegistrations.href}/${workspaceId}/diff?${new URLSearchParams({ path: diff.path, comparison: diff.comparison })}`;
      f.permissions.set(target.id, "read");
      const filePath = path.join(tree, diff.path);
      const tokenLike = ["sk", "-", "a".repeat(24)].join("");
      const secretValue = "synthetic_value_123456789";
      const namedSecret = `API_KEY=${secretValue}`;
      for (const [content, secret] of [
        [tokenLike, tokenLike],
        [namedSecret, secretValue],
        [`heading\n${namedSecret}\n`, secretValue],
      ] as const) {
        fs.writeFileSync(filePath, content);
        const rest = await fetch(diffUrl, { headers });
        assert.equal(rest.status, 503);
        const restValue = await rest.json();
        assert.deepEqual(restValue, {
          error: "workspace_unavailable",
          details: { status: "blocked", reason: "workspace_unavailable" },
        });
        const mcp = await (
          await call(mcpBase, f.mcpToken, "crdd.get_workspace_diff", diff)
        ).json();
        assert.equal(mcp.result.isError, true);
        assert.deepEqual(mcp.result.structuredContent, restValue.details);
        assert.equal(JSON.stringify([restValue, mcp]).includes(secret), false);
      }
      fs.writeFileSync(filePath, "public working change\n");
      const visible = await fetch(diffUrl, { headers });
      assert.equal(visible.status, 200, await visible.clone().text());
      const visibleValue = await visible.json();
      assert.match(visibleValue.patch, /public working change/u);
      const visibleMcp = await (
        await call(mcpBase, f.mcpToken, "crdd.get_workspace_diff", diff)
      ).json();
      assert.equal(visibleMcp.result.isError, false);
      assert.deepEqual(visibleMcp.result.structuredContent, visibleValue);
      // パスの作業領域（direct）が取り込み先、sourceWorkspaceIdが取り込み元。
      const mergeBody = { sourceWorkspaceId: workspaceId, sourceCommit };
      const mergeArgs = { workspaceId: "direct", ...mergeBody };
      const mergeUrl = (repositoryId: string) =>
        new URL(
          `/api/repositories/${repositoryId}/workspaces/direct/merge`,
          httpOrigin,
        );
      const mergeMcp = async (repositoryId: string) =>
        (
          await call(mcpBase, f.mcpToken, "crdd.merge_workspace", {
            repositoryId,
            ...mergeArgs,
          })
        ).json();
      f.permissions.set(target.id, "read");
      f.permissions.delete(other.id);
      for (const repositoryId of [target.id, other.id]) {
        const rest = await post(mergeUrl(repositoryId), mergeBody);
        assert.equal(rest.status, 404);
        assert.deepEqual(await rest.json(), { error: "resource_not_found" });
        const mcp = await mergeMcp(repositoryId);
        assert.equal(mcp.result.isError, true);
        assert.deepEqual(mcp.result.structuredContent, {
          status: "blocked",
          reason: "not_authorized",
        });
      }
      assert.equal(git(target.target, "rev-parse", "HEAD"), baseCommit);
      assert.equal(git(other.target, "rev-parse", "HEAD"), otherHead);
      f.permissions.set(target.id, "write");
      // 共有では連携した本人の名義を読めなければ取り込まない（ローカルのGit設定へ戻さない）。
      const anonymous = await post(mergeUrl(target.id), mergeBody);
      assert.equal(anonymous.status, 403);
      // コミットの名義不足と同じく、理由は error だけで返す。
      assert.deepEqual(await anonymous.json(), {
        error: "git_commit_identity_unavailable",
      });
      assert.equal(git(target.target, "rev-parse", "HEAD"), baseCommit);
      commitIdentity = { name: "Fixture User", email: "fixture@example.test" };
      // 共有MCPも、連携した本人の名義を同じ値で読む。
      const mcpHostAccess = f.hostAccess as typeof f.hostAccess & {
        readCommitIdentity?: () => typeof commitIdentity;
      };
      mcpHostAccess.readCommitIdentity = () => commitIdentity;
      registrationTest.after(() => {
        delete mcpHostAccess.readCommitIdentity;
      });
      const merged = await post(mergeUrl(target.id), mergeBody);
      assert.equal(merged.status, 200, await merged.clone().text());
      assert.deepEqual(await merged.json(), {
        status: "merged",
        head: sourceCommit,
        workspaceId: "direct",
        sourceWorkspaceId: workspaceId,
        sourceCommit,
      });
      const observed = await mergeMcp(target.id);
      assert.equal(
        observed.result.isError,
        false,
        JSON.stringify(observed.result.structuredContent),
      );
      assert.deepEqual(observed.result.structuredContent, {
        status: "already_integrated",
        head: sourceCommit,
        workspaceId: "direct",
        sourceWorkspaceId: workspaceId,
        sourceCommit,
      });
      assert.equal(git(target.target, "rev-parse", "HEAD"), sourceCommit);
      assert.equal(git(other.target, "rev-parse", "HEAD"), otherHead);
    },
  );
});

test("共有の実行監視が未設定なら受付・継続・再開の適用では何も保存しない", async (t) => {
  const f = hostedFixture(t);
  const target = f.targets[0];
  assert.ok(target);
  const git = spawnSync(
    "git",
    [
      "-c",
      "core.hooksPath=NUL",
      "-c",
      "commit.gpgSign=false",
      "-c",
      "user.name=Fixture",
      "-c",
      "user.email=fixture@example.invalid",
      "commit",
      "--allow-empty",
      "-m",
      "monitor configuration fixture",
    ],
    {
      env: fixtureGitEnv(target.target, "commit"),
      cwd: target.target,
      encoding: "utf8",
      windowsHide: true,
      timeout: 10_000,
    },
  );
  assert.equal(git.status, 0, git.stderr);
  const signal = new AbortController().signal;
  const principal = {
    kind: "account" as const,
    userId: f.userId,
    accountBindingId: f.accountBindingId,
    expiresAt: Date.now() + 120_000,
  };
  let appCalls = 0;
  const session = (
    monitorConfigured: boolean,
  ): Parameters<typeof resolveSharedWorkAccess>[1] => ({
    principal,
    repositoryScope: f.repositoryScope,
    readGitHost: (name) => {
      const host = f.hostAccess.readGitHost(name);
      return !host || !monitorConfigured
        ? host
        : {
            ...host,
            observePermission: async () => {
              appCalls++;
              return "unavailable";
            },
          };
    },
    readHostToken: (host) =>
      f.hostAccess.read(host, "fixture-reference", principal),
    readExecutionBindingId: () => "fixture-reference",
  });
  const readAccess = async (monitorConfigured: boolean, write: boolean) => {
    const access = await resolveSharedWorkAccess(
      f.root,
      session(monitorConfigured),
      target.id,
      write,
      signal,
    );
    assert.ok(access);
    return access;
  };
  const unavailable = await readAccess(false, true);
  assert.equal(unavailable.workDispatchUnavailable, true);
  assert.equal(unavailable.authorizeWorkWrite(), true);
  const attemptUnavailable = {
    status: "blocked",
    reason: "attempt_dispatch_unavailable",
  };
  const runs = createWorkAttemptRuns();
  f.listeners.push(() => runs.close());
  const http = createApiServer();
  const owner = getRepository(target.target);
  assert.equal(owner.status, "completed");
  let origin: URL | null = null;
  http.server.on(
    "request",
    http.handleRequest(
      createExecutionDefinitionHandler({
        getOrigin: () => origin,
        capability: owner.capability,
        accessRoot: f.root,
        actionToken: "fixture-action",
        readSharedSession: () => session(false),
        workAttemptRuns: runs,
      }),
    ),
  );
  await new Promise<void>((resolve, reject) => {
    http.server.once("error", reject);
    http.server.listen(0, "127.0.0.1", resolve);
  });
  f.listeners.push(() => {
    http.server.closeAllConnections();
    return new Promise<void>((resolve) => http.server.close(() => resolve()));
  });
  const address = http.server.address();
  assert.ok(address && typeof address !== "string");
  origin = new URL(`http://127.0.0.1:${address.port}`);
  const mcp = await startMcpAuthenticatedStreamableHttp(
    fixtureOAuthResolver(f, runs),
    { port: 0 },
  );
  f.listeners.push(async () => {
    assert.equal((await mcp.close()).cleanupConfirmed, true);
  });
  const baseUrl = origin.origin;
  const rest = (resource: string, body: object) =>
    fetch(`${baseUrl}/api/repositories/${target.id}/${resource}`, {
      method: "POST",
      headers: {
        origin: baseUrl,
        "x-crdd-action-token": "fixture-action",
        "content-type": "application/json",
      },
      body: JSON.stringify(body),
    });
  const mcpBase = `http://${mcp.host}:${mcp.port}`;
  const expectPublicRefusal = async (
    resource: string,
    tool: string,
    ids: Record<string, string>,
    body: object = {},
  ) => {
    const response = await rest(resource, body);
    assert.equal(response.status, 503, resource);
    assert.deepEqual(await response.json(), {
      error: "execution_definition_unavailable",
      details: attemptUnavailable,
    });
    const { result } = await (
      await call(mcpBase, f.mcpToken, tool, { repositoryId: target.id, ...ids })
    ).json();
    assert.equal(result.isError, true);
    assert.deepEqual(result.structuredContent, attemptUnavailable);
  };
  const create = async (definition: unknown) => {
    const saved = await executeWorkDefinitionOperation(
      await readAccess(false, true),
      {
        kind: "create",
        definition,
      },
    );
    assert.equal(saved.status, "created");
    return saved.id;
  };
  const createTask = (title: string, objectiveId: string | null) =>
    create({
      kind: "task",
      title,
      objectiveId,
      definition: {
        instruction: "確認する",
        acceptanceCriteria: ["結果を確認"],
        allowedPaths: ["README.md"],
        readPaths: [],
      },
    });
  const taskId = await createTask("監視未設定の単発Task", null);
  const objectiveId = await create({
    kind: "objective",
    title: "監視未設定のObjective",
    definition: { purpose: "確認する", acceptanceCriteria: ["結果を確認"] },
  });
  await createTask("所属Task", objectiveId);
  const objectiveActions = async (
    configured: boolean,
  ): Promise<readonly string[]> => {
    const access = await readAccess(configured, false);
    const detail = (
      await prepareObjectiveDetailReply(access, objectiveId, true, () => true)
    )();
    assert.equal(detail.status, "available");
    return detail.value.availableActions;
  };
  const taskActions = async (
    configured: boolean,
  ): Promise<readonly string[]> => {
    const access = await readAccess(configured, false);
    const detail = (
      await prepareWorkDefinitionReply(
        access,
        { kind: "read", resource: "task", id: taskId },
        target.id,
        { isListenerCurrent: () => true } as Parameters<
          typeof prepareWorkDefinitionReply
        >[3],
      )
    )();
    assert.equal(detail.status, "available");
    assert.ok("availableActions" in detail.value);
    return detail.value.availableActions ?? [];
  };
  assert.ok((await objectiveActions(false)).includes("rename"));
  assert.ok((await taskActions(true)).includes("start"));
  const noMonitorTaskActions = await taskActions(false);
  assert.ok(!noMonitorTaskActions.includes("start"));
  assert.ok(noMonitorTaskActions.includes("rename"));
  const area = path.join(target.target, ".crdd");
  const history = path.join(area, "history");
  const readHistory = async () => {
    await waitForWorkHistory();
    return fs
      .readdirSync(history)
      .sort()
      .map((name) => [name, fs.readFileSync(path.join(history, name), "utf8")]);
  };
  const snapshot = () =>
    ["works", "workspaces"]
      .flatMap((name) =>
        fs
          .readdirSync(path.join(area, name), {
            recursive: true,
            withFileTypes: true,
          })
          .filter((entry) => entry.isFile())
          .map((entry) => {
            const file = path.join(entry.parentPath, entry.name);
            return [file, fs.readFileSync(file).toString("base64")] as const;
          }),
      )
      .sort(([a], [b]) => a.localeCompare(b));
  const standalone = {
    kind: "admit",
    input: { kind: "task", taskId, workspaceId: "direct" },
  } as const;
  const start = {
    kind: "admit",
    input: { kind: "objective", objectiveId, workspaceId: "direct" },
  } as const;
  const initial = snapshot();
  assert.deepEqual(
    await executeWorkAttemptOperation(
      await readAccess(false, true),
      standalone,
    ),
    attemptUnavailable,
  );
  assert.deepEqual(
    await executeWorkAttemptOperation(await readAccess(false, true), start),
    attemptUnavailable,
  );
  const unknownTask = randomUUID();
  const unknownObjective = randomUUID();
  await expectPublicRefusal(
    `tasks/${unknownTask}/attempts`,
    "crdd.start_work_attempt",
    { taskId: unknownTask, workspaceId: "direct" },
    { workspaceId: "direct" },
  );
  await expectPublicRefusal(
    `objectives/${unknownObjective}/start`,
    "crdd.start_objective",
    { objectiveId: unknownObjective, workspaceId: "direct" },
    { workspaceId: "direct" },
  );
  f.permissions.set(target.id, "read");
  try {
    const noWrite = await rest(`tasks/${taskId}/attempts`, {
      workspaceId: "direct",
    });
    assert.equal(noWrite.status, 404);
    assert.deepEqual(await noWrite.json(), { error: "resource_not_found" });
  } finally {
    f.permissions.set(target.id, "write");
  }
  await waitForWorkHistory();
  assert.equal(fs.existsSync(history), false);
  assert.deepEqual(snapshot(), initial);
  const notOwner = await rest(`objectives/${objectiveId}/pause`, {});
  assert.equal(notOwner.status, 409);
  const { details } = await notOwner.json();
  assert.deepEqual(details, {
    status: "blocked",
    reason: "objective_not_owner",
  });
  const historyBefore = await readHistory();
  assert.equal(historyBefore.length, 1);
  const [, line] = historyBefore[0] ?? [];
  assert.ok(line);
  const ordinaryRejection = JSON.parse(line);
  assert.equal(ordinaryRejection.operation, "objective.pause");
  assert.equal(ordinaryRejection.outcome, "rejected");
  assert.equal(ordinaryRejection.target.objectiveId, objectiveId);

  const configured = await readAccess(true, true);
  const queued = await executeWorkAttemptOperation(configured, standalone);
  assert.equal(queued.status, "queued");
  const basis = { taskId, attemptId: queued.attemptId };
  const handoff = await prepareAuthorizedWorkHandoff(
    {
      root: configured.root,
      principalId: configured.principalId,
      revalidate: configured.authorizeWorkWrite,
      confirmWorkspace: () => true,
    },
    "direct",
    basis,
  );
  assert.equal(handoff.status, "prepared");
  assert.equal(
    handoff.settle({ cleanup: "confirmed", outcome: "paused" }).status,
    "settled",
  );
  const requested = await executeWorkDecisionOperation(
    await readAccess(false, true),
    {
      kind: "request",
      input: {
        kind: "continuation",
        target: { kind: "task", id: taskId },
        basis,
        question: "試行を続けるか",
      },
    },
  );
  assert.ok("decision" in requested, JSON.stringify(requested));
  const decisionId = requested.decision.id;
  const answer = await executeWorkDecisionOperation(
    await readAccess(false, true),
    {
      kind: "answer",
      id: decisionId,
      input: { selectedOption: "resume", comment: null },
    },
  );
  assert.ok("decision" in answer, JSON.stringify(answer));
  assert.equal(answer.decision.status, "answered");
  const answered = snapshot();
  const apply = { kind: "apply", id: decisionId } as const;
  assert.deepEqual(
    await executeWorkDecisionOperation(
      await readAccess(false, true),
      apply,
      () => assert.fail("queued without monitor"),
    ),
    attemptUnavailable,
  );
  await expectPublicRefusal(
    `decisions/${decisionId}/apply`,
    "crdd.apply_decision",
    {
      decisionId,
    },
  );
  const expectDecisionRevoked = async (
    access: Awaited<ReturnType<typeof readAccess>>,
    id: string,
    label: string,
  ) => {
    const publish = await prepareWorkDecisionReply(
      { kind: "shared", root: f.root, session: session(false) },
      runs,
      target.id,
      access,
      { kind: "apply", id },
    );
    assert.deepEqual(
      publish(),
      { status: "blocked", reason: "not_authorized" },
      label,
    );
    assert.deepEqual(await readHistory(), historyBefore, label);
  };
  const lockDirectory = path.join(area, "lock");
  const remove = fs.rmSync;
  for (const revokeAt of ["execution-model", "server"] as const) {
    const untilRelease = await readAccess(false, true);
    const permittedAfterRelease = revokeAt === "server" ? 1 : 0;
    let ownerReleased = false;
    let finalChecks = 0;
    const release = t.mock.method(
      fs,
      "rmSync",
      (...args: Parameters<typeof remove>) => {
        remove(...args);
        const file = args[0];
        if (
          typeof file === "string" &&
          path.dirname(file) === lockDirectory &&
          path.basename(file).startsWith("execution-model.task.")
        )
          ownerReleased = true;
      },
    );
    try {
      await expectDecisionRevoked(
        {
          ...untilRelease,
          // 解放後の1回目は実行モデルの開示、2回目はServerの戻り値の確認。
          authorizeWorkWrite: () =>
            (!ownerReleased || ++finalChecks <= permittedAfterRelease) &&
            untilRelease.authorizeWorkWrite(),
        },
        decisionId,
        revokeAt,
      );
      assert.equal(ownerReleased, true, revokeAt);
      assert.equal(finalChecks, 2, revokeAt);
    } finally {
      release.mock.restore();
    }
  }
  for (const kind of ["missing", "invalid_input"] as const) {
    const id = kind === "missing" ? randomUUID() : "invalid";
    assert.deepEqual(
      await executeWorkDecisionOperation(await readAccess(false, true), {
        kind: "apply",
        id,
      }),
      kind === "missing"
        ? { status: "missing" }
        : { status: "blocked", reason: "invalid_input" },
    );
    const access = await readAccess(false, true);
    let absentChecks = 0;
    let authorizationChecks = 0;
    const lstat = fs.lstatSync;
    const missingFile = path.join(area, "works", "decisions", `${id}.json`);
    const absences =
      kind === "missing"
        ? t.mock.method(
            fs,
            "lstatSync",
            (...args: Parameters<typeof lstat>) => {
              try {
                return lstat(...args);
              } catch (error) {
                if (args[0] === missingFile) {
                  assert.ok(error instanceof Error && "code" in error);
                  assert.equal(error.code, "ENOENT");
                  absentChecks++;
                }
                throw error;
              }
            },
          )
        : undefined;
    try {
      await expectDecisionRevoked(
        {
          ...access,
          authorizeWorkWrite: () =>
            (kind === "missing"
              ? // 2回目の不在確認後は実行モデルの開示だけを通す。
                absentChecks < 2 || ++authorizationChecks === 1
              : // 不正IDを拒否する前は、Serverの2回と実行モデルの入口だけ。
                ++authorizationChecks <= 3) && access.authorizeWorkWrite(),
        },
        id,
        kind,
      );
      assert.equal(absentChecks, kind === "missing" ? 2 : 0, kind);
      assert.equal(authorizationChecks, kind === "missing" ? 2 : 4, kind);
    } finally {
      absences?.mock.restore();
    }
  }
  assert.deepEqual(snapshot(), answered);
  const enabled = await readAccess(true, true);
  let notified = false;
  let checksAfterNotification = 0;
  const afterIssued = await executeWorkDecisionOperation(
    {
      ...enabled,
      // 保存済みの受付通知を受けた後は、実行モデルの開示だけを通す。
      authorizeWorkWrite: () =>
        (!notified || ++checksAfterNotification === 1) &&
        enabled.authorizeWorkWrite(),
    },
    apply,
    () => {
      assert.equal(notified, false);
      notified = true;
    },
  );
  assert.equal(notified, true);
  assert.equal(checksAfterNotification, 2);
  assert.deepEqual(afterIssued, { status: "unconfirmed" });
  const reapplied = await executeWorkDecisionOperation(
    await readAccess(true, true),
    apply,
    () => assert.fail("only the original application notifies"),
  );
  assert.equal(reapplied.status, "applied");
  assert.equal(
    (
      await executeWorkAttemptOperation(await readAccess(false, true), {
        kind: "cancel",
        ...basis,
      })
    ).status,
    "cancelled",
  );

  const first = await executeWorkAttemptOperation(
    await readAccess(true, true),
    start,
  );
  assert.equal(first.status, "queued");
  const firstAttempt = { taskId: first.taskId, attemptId: first.attemptId };
  const objectiveHandoff = await prepareAuthorizedWorkHandoff(
    {
      root: configured.root,
      principalId: configured.principalId,
      revalidate: (await readAccess(true, true)).authorizeWorkWrite,
      confirmWorkspace: () => true,
    },
    "direct",
    firstAttempt,
    { objectiveId, first: firstAttempt, firstLaunch: true },
  );
  assert.equal(objectiveHandoff.status, "prepared");
  assert.equal(
    (
      await executeWorkAttemptOperation(await readAccess(false, true), {
        kind: "pauseObjective",
        objectiveId,
      })
    ).status,
    "saved",
  );
  assert.equal(
    objectiveHandoff.settle({ cleanup: "confirmed", outcome: "failed" }).status,
    "settled",
  );
  assert.ok((await objectiveActions(true)).includes("resume"));
  assert.ok(!(await objectiveActions(false)).includes("resume"));
  const paused = snapshot();
  const resume = { kind: "resumeObjective", objectiveId } as const;
  assert.deepEqual(
    await executeWorkAttemptOperation(await readAccess(false, true), resume),
    attemptUnavailable,
  );
  await expectPublicRefusal(
    `objectives/${objectiveId}/resume`,
    "crdd.resume_objective",
    { objectiveId },
  );
  assert.deepEqual(snapshot(), paused);
  assert.deepEqual(await readHistory(), historyBefore);
  assert.equal(
    (await executeWorkAttemptOperation(await readAccess(true, true), resume))
      .status,
    "objective_continuation_saved",
  );
  assert.equal(appCalls, 0, "受付の構成判定ではAppを照会しない");
});

/**
 * 共有の受付・判断・取り出し役による終結を、公開入口から操作の履歴へ記録する。
 * @responsibility 試行の開始、判断の要求・回答・適用は共有の本人の名義、起動前の終結は取り出し役の名義で、分類値とIDだけを記録することを確認する。
 * @trace PRL-IT-017
 * @precondition 共有の合成リポジトリに単発Taskを一件作る。Server側の取り出し役は評価を代役にし、終結の段だけ実物の評価を使う。
 * @stimulus RESTで試行を受け付け、停止の引渡しの後にRESTで継続判断を要求・回答・適用する。開始者の書込み権限を外し、取り出し役を起こす。
 * @observation `.crdd/history` の各行の操作・結果・名義・対象。
 * @oracle attempt.start（completed、taskId・attemptId・workspaceId）、decision.request／answer／apply（decisionId）は共有の本人の名義、attempt.end（failed）は取り出し役の名義で記録される。
 * @cleanup Server・MCP・取り出し役を閉じ、合成リポジトリは親の終了hookが回収する。
 * @boundary 公開REST→試行・判断の操作→操作の履歴。取り出し役の評価→Coordinatorの評価→操作の履歴。実AI・Dockerは起動しない（許可の判定は代役で拒否側へ固定する）。
 */
test("共有の受付・判断と取り出し役の終結を、操作の履歴へ実際の経路で記録する", async (t) => {
  const f = hostedFixture(t, undefined, "github.com");
  const target = f.targets[0];
  assert.ok(target);
  const git = spawnSync(
    "git",
    [
      "-c",
      "core.hooksPath=NUL",
      "-c",
      "commit.gpgSign=false",
      "-c",
      "user.name=Fixture",
      "-c",
      "user.email=fixture@example.invalid",
      "commit",
      "--allow-empty",
      "-m",
      "work history fixture",
    ],
    {
      env: fixtureGitEnv(target.target, "commit"),
      cwd: target.target,
      encoding: "utf8",
      windowsHide: true,
      timeout: 10_000,
    },
  );
  assert.equal(git.status, 0, git.stderr);
  const signal = new AbortController().signal;
  const principal = {
    kind: "account" as const,
    userId: f.userId,
    accountBindingId: f.accountBindingId,
    expiresAt: Date.now() + 120_000,
  };
  const linked = updateGitHubAccountLink(
    f.root,
    principal,
    { kind: "link", accountId: "61", reserve: () => true },
    () => true,
  );
  assert.equal(linked.status, "completed");
  const environment = {
    repositoryScope: f.repositoryScope,
    readGitHost: (hostname: string) => {
      const host = f.hostAccess.readGitHost(hostname);
      if (!host) return undefined;
      return {
        ...host,
        observePermission: async ({
          reference,
        }: Parameters<NonNullable<typeof host.observePermission>>[0]) => {
          const permission = f.permissions.get(reference.repositoryId);
          return permission === "unavailable"
            ? ("unavailable" as const)
            : {
                permission: permission ?? ("none" as const),
                repositoryName: `fixture/${reference.repositoryId}`,
              };
        },
      };
    },
  };
  const session = (): Parameters<typeof resolveSharedWorkAccess>[1] => ({
    principal,
    repositoryScope: f.repositoryScope,
    readGitHost: environment.readGitHost,
    readHostToken: (host) =>
      f.hostAccess.read(host, "fixture-reference", principal),
    readExecutionBindingId: () => linked.gitHubBindingId,
  });
  const readAccess = async () => {
    const access = await resolveSharedWorkAccess(
      f.root,
      session(),
      target.id,
      true,
      signal,
    );
    assert.ok(access);
    return access;
  };
  const access = await readAccess();
  assert.notEqual(access.workDispatchUnavailable, true);
  // Serverの取り出し役は評価しない。起動は試験の終結の段だけで扱う。
  const runs = createWorkAttemptRuns({
    evaluate: async () => async () => ({ status: "empty" }),
  });
  f.listeners.push(() => runs.close());
  const http = createApiServer();
  const owner = getRepository(target.target);
  assert.equal(owner.status, "completed");
  let origin: URL | null = null;
  http.server.on(
    "request",
    http.handleRequest(
      createExecutionDefinitionHandler({
        getOrigin: () => origin,
        capability: owner.capability,
        accessRoot: f.root,
        actionToken: "fixture-action",
        readSharedSession: session,
        workAttemptRuns: runs,
      }),
    ),
  );
  await new Promise<void>((resolve, reject) => {
    http.server.once("error", reject);
    http.server.listen(0, "127.0.0.1", resolve);
  });
  f.listeners.push(() => {
    http.server.closeAllConnections();
    return new Promise<void>((resolve) => http.server.close(() => resolve()));
  });
  const address = http.server.address();
  assert.ok(address && typeof address !== "string");
  origin = new URL(`http://127.0.0.1:${address.port}`);
  const baseUrl = origin.origin;
  const rest = async (resource: string, body: object) => {
    const response = await fetch(
      `${baseUrl}/api/repositories/${target.id}/${resource}`,
      {
        method: "POST",
        headers: {
          origin: baseUrl,
          "x-crdd-action-token": "fixture-action",
          "content-type": "application/json",
        },
        body: JSON.stringify(body),
      },
    );
    return { status: response.status, body: await response.json() };
  };
  const created = await executeWorkDefinitionOperation(access, {
    kind: "create",
    definition: {
      kind: "task",
      title: "履歴の対象Task",
      objectiveId: null,
      definition: {
        instruction: "確認する",
        acceptanceCriteria: ["結果を確認"],
        allowedPaths: ["README.md"],
        readPaths: [],
      },
    },
  });
  assert.equal(created.status, "created");
  const taskId = created.id;
  const started = await rest(`tasks/${taskId}/attempts`, {
    workspaceId: "direct",
  });
  assert.equal(started.status, 202, JSON.stringify(started.body));
  const attemptId: unknown = started.body.attemptId;
  assert.equal(typeof attemptId, "string");
  if (typeof attemptId !== "string") return;
  const basis = { taskId, attemptId };
  const handoff = await prepareAuthorizedWorkHandoff(
    {
      root: access.root,
      principalId: access.principalId,
      revalidate: access.authorizeWorkWrite,
      confirmWorkspace: () => true,
    },
    "direct",
    basis,
  );
  assert.equal(handoff.status, "prepared");
  assert.equal(
    handoff.settle({ cleanup: "confirmed", outcome: "paused" }).status,
    "settled",
  );
  const requested = await rest("decisions", {
    kind: "continuation",
    target: { kind: "task", id: taskId },
    basis,
    question: "試行を続けるか",
  });
  assert.equal(requested.status, 201, JSON.stringify(requested.body));
  const decisionId: unknown = requested.body.id;
  assert.equal(typeof decisionId, "string");
  if (typeof decisionId !== "string") return;
  const answered = await rest(`decisions/${decisionId}/answers`, {
    selectedOption: "resume",
    comment: null,
  });
  assert.equal(answered.status, 200, JSON.stringify(answered.body));
  const applied = await rest(`decisions/${decisionId}/apply`, {});
  assert.equal(applied.status, 200, JSON.stringify(applied.body));

  // 開始者の書込み権限を外してから、実物の評価で取り出し役を起こす。
  f.permissions.set(target.id, "read");
  const judgments: string[] = [];
  const dispatcher = createWorkDispatcher({
    createExecutionScope: createSharedExecutionScope,
    evaluate: async () => {
      const { evaluateWorkspaceHead } = await import(
        "@qual-lab/crdd-coordinator"
      );
      return (reader, repository, workspaceId, evaluation, judge, options) =>
        evaluateWorkspaceHead(
          reader,
          repository,
          workspaceId,
          evaluation,
          async (...args) => {
            const judged = await judge(...args);
            judgments.push(judged.status);
            // 試験では実行へ引き渡さない。許可された場合は判定不能として据え置く。
            if (judged.status !== "allowed") return judged;
            await judged.release?.();
            return { status: "unknown" };
          },
          options,
        );
    },
  });
  f.listeners.push(() => dispatcher.close());
  dispatcher.bindListener(() => true, undefined, environment);
  const history = path.join(target.target, ".crdd", "history");
  const readHistory = async () => {
    await waitForWorkHistory();
    if (!fs.existsSync(history)) return [];
    return fs
      .readdirSync(history)
      .sort()
      .flatMap((name) =>
        fs
          .readFileSync(path.join(history, name), "utf8")
          .split("\n")
          .filter((line) => line.length > 0)
          .map(
            (line) =>
              JSON.parse(line) as Readonly<{
                principalId: string;
                operation: string;
                outcome: string;
                target: Readonly<Record<string, string>>;
              }>,
          ),
      );
  };
  const deadline = Date.now() + 30_000;
  let entries = await readHistory();
  while (
    !entries.some((entry) => entry.operation === "attempt.end") &&
    Date.now() < deadline
  ) {
    dispatcher.wake({
      repositoryId: target.id,
      directory: target.target,
      workspaceId: "direct",
      source: { kind: "shared", root: f.root },
    });
    await new Promise((resolve) => setTimeout(resolve, 100));
    entries = await readHistory();
  }
  await dispatcher.close();
  assert.ok(!judgments.includes("allowed"), judgments.join(","));
  assert.ok(judgments.includes("denied"), judgments.join(","));
  const shared = access.principalId;
  assert.notEqual(shared, "crdd-server-dispatcher");
  const summary = entries.map(
    ({ principalId, operation, outcome, target }) => ({
      principalId,
      operation,
      outcome,
      target,
    }),
  );
  assert.deepEqual(
    summary.filter(({ operation }) => operation !== "task.create"),
    [
      {
        principalId: shared,
        operation: "attempt.start",
        outcome: "completed",
        target: {
          repositoryId: target.id,
          taskId,
          attemptId,
          workspaceId: "direct",
        },
      },
      ...(["request", "answer", "apply"] as const).map((kind) => ({
        principalId: shared,
        operation: `decision.${kind}`,
        outcome: "completed",
        target: { repositoryId: target.id, decisionId },
      })),
      {
        principalId: "crdd-server-dispatcher",
        operation: "attempt.end",
        outcome: "failed",
        target: {
          repositoryId: target.id,
          taskId,
          attemptId,
          workspaceId: "direct",
        },
      },
    ],
  );
});

test("Gitホストでの実行監視は無関係な管理改訂・対象差・失効・観測不能を区別する", async (t) => {
  const f = hostedFixture(t, undefined, "github.com");
  const [target, other] = f.targets;
  assert.ok(target && other);
  const signal = new AbortController().signal;
  const principal = {
    kind: "account" as const,
    userId: f.userId,
    accountBindingId: f.accountBindingId,
    expiresAt: Date.now() + 120_000,
  };
  const link = (accountId: string) =>
    updateGitHubAccountLink(
      f.root,
      principal,
      { kind: "link", accountId, reserve: () => true },
      () => true,
    );
  const first = link("51");
  const second = link("52");
  assert.equal(first.status, "completed");
  assert.equal(second.status, "completed");
  assert.notEqual(first.gitHubBindingId, second.gitHubBindingId);
  assert.deepEqual(link("51"), first, "資格更新で連携IDを変えない");
  const unlink = () =>
    updateGitHubAccountLink(
      f.root,
      principal,
      { kind: "unlink", gitHubBindingId: first.gitHubBindingId },
      () => true,
    );
  const state = JSON.parse(
    fs.readFileSync(f.current, "utf8"),
  ) as AccessManagementState;
  const registration = state.registeredRepositories.find(
    (entry) => entry.repositoryId === target.id,
  );
  assert.ok(registration);
  const readRequester = async () => {
    const admitted = await resolveSharedWorkAccess(
      f.root,
      {
        principal,
        repositoryScope: f.repositoryScope,
        readGitHost: f.hostAccess.readGitHost,
        readHostToken: (host) =>
          f.hostAccess.read(host, "fixture-reference", principal),
        readExecutionBindingId: () => first.gitHubBindingId,
      },
      target.id,
      true,
      signal,
    );
    assert.equal(admitted?.requester?.kind, "shared");
    return admitted.requester;
  };
  const requester = await readRequester();
  assert.equal(
    requester.repositoryRegistrationId,
    registration.repositoryRegistrationId,
  );
  const kdf = t.mock.method(crypto, "scryptSync");
  const accounts: string[] = [];
  const environment = {
    repositoryScope: f.repositoryScope,
    readGitHost: (hostname: string) => {
      const host = f.hostAccess.readGitHost(hostname);
      if (!host) return undefined;
      return {
        ...host,
        observePermission: async ({
          reference,
          accountId,
        }: Parameters<NonNullable<typeof host.observePermission>>[0]) => {
          accounts.push(accountId);
          const permission = f.permissions.get(reference.repositoryId);
          return permission === "unavailable"
            ? ("unavailable" as const)
            : {
                permission: permission ?? ("none" as const),
                repositoryName: `fixture/${reference.repositoryId}`,
              };
        },
      };
    },
  };
  const open = () =>
    openSharedExecutionAccess(
      f.root,
      requester,
      { repositoryId: target.id, directory: target.target },
      environment,
    );
  const opened = open();
  assert.equal(opened.status, "current");
  let access = opened.access;
  assert.equal(await access.refresh(signal), "current");
  assert.deepEqual(accounts, ["51"], "ほかの連携を使わない");
  f.permissions.set(target.id, "read");
  assert.equal(await access.refresh(signal), "revoked");
  f.permissions.set(target.id, "unavailable");
  assert.equal(await access.refresh(signal), "unavailable");
  f.permissions.set(target.id, "write");
  await t.test(
    "同じID・Rootで再登録しても旧試行を別のGitHubリポジトリへ読み替えない",
    async () => {
      const prior = fs.readFileSync(f.current);
      const managementState = JSON.parse(
        prior.toString("utf8"),
      ) as AccessManagementState;
      const adminPrincipal = {
        kind: "account" as const,
        userId: randomUUID(),
        accountBindingId: randomUUID(),
        expiresAt: Date.now() + 60_000,
      };
      managementState.users.push({
        userId: adminPrincipal.userId,
        username: "再登録試験の管理者",
        role: "administrator",
        accountLinks: [
          {
            issuer: "https://fixture.example.test",
            subject: adminPrincipal.userId,
            accountBindingId: adminPrincipal.accountBindingId,
          },
        ],
      });
      const replacementId = "other-hosted-1239";
      const originalId = registration.hostedRepository.repositoryId;
      const setOrigin = (id: string) =>
        childProcess.execFileSync(
          "git",
          [
            "config",
            "--local",
            "remote.origin.url",
            `https://github.com/fixture/${id}.git`,
          ],
          {
            env: fixtureGitEnv(target.target, "config"),
            cwd: target.target,
            windowsHide: true,
          },
        );
      const reregister = (id: string) => {
        const removed = unregisterRepository(
          f.root,
          adminPrincipal,
          undefined,
          randomUUID(),
          target.id,
        );
        assert.equal(removed.status, "completed");
        const registered = registerRepository(
          f.root,
          adminPrincipal,
          removed.revision,
          randomUUID(),
          target.id,
          target.target,
          (directory) => {
            const observed = observeRegistrationDirectory(directory);
            return (
              observed && {
                ...observed,
                hostedRepository: {
                  ...registration.hostedRepository,
                  repositoryId: id,
                },
              }
            );
          },
          readRegistrationManifest,
        );
        assert.equal(registered.status, "completed");
        const current = JSON.parse(
          fs.readFileSync(f.current, "utf8"),
        ) as AccessManagementState;
        const registeredTarget = current.registeredRepositories.find(
          (entry) => entry.repositoryId === target.id,
        );
        assert.equal(registeredTarget?.repositoryRoot, target.target);
        assert.equal(
          registeredTarget.repositoryBindingId,
          requester.repositoryBindingId,
        );
        assert.notEqual(
          registeredTarget.repositoryRegistrationId,
          requester.repositoryRegistrationId,
        );
        return registeredTarget;
      };
      try {
        fs.writeFileSync(f.current, JSON.stringify(managementState));
        const same = reregister(originalId);
        const baseline = accounts.length;
        assert.equal(
          open().status,
          "revoked",
          "同じGitHubリポジトリでも解除した旧登録は失効する",
        );
        assert.equal(accounts.length, baseline);
        const sameRequester = await readRequester();
        assert.equal(
          sameRequester.repositoryRegistrationId,
          same.repositoryRegistrationId,
        );
        const sameOpened = openSharedExecutionAccess(
          f.root,
          sameRequester,
          { repositoryId: target.id, directory: target.target },
          environment,
        );
        assert.equal(sameOpened.status, "current");
        assert.equal(await sameOpened.access.refresh(signal), "current");

        f.permissions.set(replacementId, "write");
        setOrigin(replacementId);
        const replacement = reregister(replacementId);
        const before = accounts.length;
        assert.equal(
          open().status,
          "revoked",
          "新しい取り出し役でも旧試行を許可しない",
        );
        assert.equal(await sameOpened.access.refresh(signal), "target_changed");
        assert.equal(
          accounts.length,
          before,
          "置換後の対象をAppへ問い合わせない",
        );

        const admitted = await readRequester();
        assert.equal(
          admitted.repositoryRegistrationId,
          replacement.repositoryRegistrationId,
        );
        const next = openSharedExecutionAccess(
          f.root,
          admitted,
          { repositoryId: target.id, directory: target.target },
          environment,
        );
        assert.equal(next.status, "current");
        assert.equal(
          await next.access.refresh(signal),
          "current",
          "別の対象への新規受付は拒まない",
        );
      } finally {
        fs.writeFileSync(f.current, prior);
        setOrigin(originalId);
        f.permissions.delete(replacementId);
      }
    },
  );
  await t.test(
    "監視は捕捉したOriginを再利用し、設定が変わったときだけ同じOriginか再確認する",
    async (probe) => {
      const spawn = childProcess.spawnSync;
      let originReads = 0;
      const counter = probe.mock.method(
        childProcess,
        "spawnSync",
        (...args: Parameters<typeof spawn>) => {
          if (
            Array.isArray(args[1]) &&
            args[1].includes("--get-all") &&
            args[1].includes("remote.origin.url")
          )
            originReads++;
          return spawn(...args);
        },
      );
      syncBuiltinESMExports();
      const setting = "crdd.observation-origin-fixture";
      try {
        const captured = open();
        assert.equal(captured.status, "current");
        assert.equal(originReads, 1);
        assert.equal(captured.access.observe(), "current");
        assert.equal(await captured.access.refresh(signal), "current");
        assert.equal(originReads, 1);
        childProcess.execFileSync(
          "git",
          ["config", "--local", setting, "changed"],
          {
            env: fixtureGitEnv(target.target, "config"),
            cwd: target.target,
            windowsHide: true,
          },
        );
        try {
          assert.equal(captured.access.observe(), "unavailable");
          assert.equal(originReads, 1);
          assert.equal(await captured.access.refresh(signal), "current");
          assert.equal(captured.access.observe(), "current");
          assert.equal(originReads, 2);
          childProcess.execFileSync(
            "git",
            [
              "config",
              "--local",
              "remote.origin.url",
              "https://github.com/fixture/different.git",
            ],
            {
              env: fixtureGitEnv(target.target, "config"),
              cwd: target.target,
              windowsHide: true,
            },
          );
          const before = accounts.length;
          assert.equal(captured.access.observe(), "unavailable");
          assert.equal(await captured.access.refresh(signal), "target_changed");
          assert.equal(originReads, 3);
          assert.equal(
            accounts.length,
            before,
            "別のOriginはAppに問い合わせない",
          );
        } finally {
          childProcess.execFileSync(
            "git",
            [
              "config",
              "--local",
              "remote.origin.url",
              `https://github.com/fixture/${registration.hostedRepository.repositoryId}.git`,
            ],
            {
              env: fixtureGitEnv(target.target, "config"),
              cwd: target.target,
              windowsHide: true,
            },
          );
          childProcess.execFileSync(
            "git",
            ["config", "--local", "--unset", setting],
            {
              env: fixtureGitEnv(target.target, "config"),
              cwd: target.target,
              windowsHide: true,
            },
          );
        }
      } finally {
        counter.mock.restore();
        syncBuiltinESMExports();
      }
    },
  );
  await t.test(
    "取り出し役はGitホストの確定した拒否を失効、観測できない権限を判定不能として区別する",
    async () => {
      for (const [permission, expected] of [
        ["read", "denied"],
        ["unavailable", "unknown"],
      ] as const) {
        f.permissions.set(target.id, permission);
        let observed: string | undefined;
        let judged!: () => void;
        const done = new Promise<void>((resolve) => {
          judged = resolve;
        });
        const unit = { kind: "task", taskId: "fixture-task" } as const;
        const dispatcher = createWorkDispatcher({
          createExecutionScope: createSharedExecutionScope,
          evaluate:
            async () =>
            async (_reader, _environment, _workspaceId, signal, judge) => {
              try {
                const result = await judge(requester, signal, unit);
                observed = result.status;
                if (result.status === "allowed") await result.release?.();
              } finally {
                judged();
              }
              return { status: "empty" };
            },
        });
        try {
          dispatcher.bindListener(() => true, undefined, environment);
          assert.equal(
            dispatcher.wake({
              repositoryId: target.id,
              directory: target.target,
              workspaceId: "direct",
              source: { kind: "shared", root: f.root },
            }),
            true,
          );
          await done;
        } finally {
          await dispatcher.close();
          f.permissions.set(target.id, "write");
        }
        assert.equal(observed, expected, permission);
      }
    },
  );
  await t.test(
    "共有のTask試行は明示取消・失効・観測不能を区別して元の実行を処置する",
    async (attemptTest) => {
      const stateBefore = fs.readFileSync(f.current);
      const attempt = {
        taskId: "fixture-task",
        attemptId: randomUUID(),
        workspaceId: "direct",
      };
      for (const stop of [
        "cancel",
        "disconnect",
        "unregister",
        "origin_changed",
        "permission_lost",
        "permission_unavailable",
      ] as const) {
        type ObservedWorker = {
          signal: AbortSignal;
          current: () => boolean;
        };
        let notifyStarted!: (worker: ObservedWorker) => void;
        let settle!: (result: { status: "settled" }) => void;
        const pending = new Promise<ObservedWorker>((resolve) => {
          notifyStarted = resolve;
        });
        const completion = new Promise<{ status: "settled" }>((resolve) => {
          settle = resolve;
        });
        let observeAgain: (() => void) | undefined;
        const schedule = globalThis.setInterval;
        const timer = attemptTest.mock.method(
          globalThis,
          "setInterval",
          (...args: Parameters<typeof schedule>) => {
            if (args[1] === 15_000) observeAgain = () => args[0]();
            return schedule(...args);
          },
        );
        // 取り出し役は保存済みの開始者から権限を組み立て、起動した試行の取消先を持つ。
        let evaluations = 0;
        const dispatcher = createWorkDispatcher({
          createExecutionScope: createSharedExecutionScope,
          evaluate:
            async () =>
            async (_reader, _environment, workspaceId, signal, judge) => {
              evaluations++;
              if (evaluations > 1) return { status: "empty" };
              assert.equal(workspaceId, attempt.workspaceId);
              const judged = await judge(requester, signal, {
                kind: "task",
                taskId: attempt.taskId,
              });
              assert.equal(judged.status, "allowed");
              if (judged.status !== "allowed") throw Error("not_allowed");
              assert.equal(judged.access.principalId, f.userId);
              assert.equal(judged.access.root.directory, target.target);
              notifyStarted({
                signal: judged.signal
                  ? AbortSignal.any([signal, judged.signal])
                  : signal,
                current: judged.access.revalidate,
              });
              return {
                status: "started",
                isCancellable: () => true,
                completion: completion.finally(() => judged.release?.()),
                target: attempt,
                principalId: judged.access.principalId,
              };
            },
        });
        dispatcher.bindListener(() => true, undefined, environment);
        assert.equal(
          dispatcher.wake({
            repositoryId: target.id,
            directory: target.target,
            workspaceId: attempt.workspaceId,
            source: { kind: "shared", root: f.root },
          }),
          true,
        );
        const stopped = () => evaluations > 1;
        const running = dispatcher.close.bind(dispatcher);
        try {
          const worker: ObservedWorker = await pending;
          // 評価が起動済みを返した後に、取り出し役が取消先を登録する。
          while (!dispatcher.capture(target.id, attempt))
            await new Promise((resolve) => setImmediate(resolve));
          assert.equal(worker.current(), true);
          assert.equal(worker.signal.aborted, false);
          if (stop === "cancel")
            assert.equal(
              dispatcher
                .matchCancellation(
                  {
                    repositoryId: target.id,
                    directory: target.target,
                    taskId: attempt.taskId,
                    attemptId: attempt.attemptId,
                  },
                  () => true,
                )
                ?.cancel(),
              true,
            );
          else if (stop === "disconnect") {
            assert.equal(unlink().status, "completed");
            await Promise.resolve();
          } else if (stop === "unregister") {
            const managementState = JSON.parse(
              stateBefore.toString("utf8"),
            ) as AccessManagementState;
            const userId = randomUUID();
            const accountBindingId = randomUUID();
            managementState.users.push({
              userId,
              username: "登録解除を行う試験管理者",
              role: "administrator",
              accountLinks: [
                {
                  issuer: "https://accounts.google.com",
                  subject: userId,
                  accountBindingId,
                },
              ],
            });
            fs.writeFileSync(f.current, JSON.stringify(managementState));
            const removal = unregisterRepository(
              f.root,
              {
                kind: "account",
                userId,
                accountBindingId,
                expiresAt: Date.now() + 60_000,
              },
              undefined,
              randomUUID(),
              target.id,
            );
            assert.equal(removal.status, "completed", JSON.stringify(removal));
            // AMは保存Lockを解放してから、同じProcessの購読者へ通知する。
            await Promise.resolve();
          } else {
            const priorAppCalls = accounts.length;
            if (stop === "origin_changed")
              childProcess.execFileSync(
                "git",
                [
                  "config",
                  "--local",
                  "remote.origin.url",
                  "https://github.com/fixture/another-origin.git",
                ],
                {
                  env: fixtureGitEnv(target.target, "config"),
                  cwd: target.target,
                  windowsHide: true,
                },
              );
            else
              f.permissions.set(
                target.id,
                stop === "permission_lost" ? "read" : "unavailable",
              );
            assert.ok(observeAgain);
            observeAgain();
            // 定期照会と、その結果をWorkerへ反映する連鎖を待つ。
            await new Promise<void>((resolve) => setImmediate(resolve));
            if (stop === "origin_changed")
              assert.equal(accounts.length, priorAppCalls);
          }
          assert.equal(
            worker.signal.aborted,
            stop !== "permission_unavailable",
            stop,
          );
          assert.equal(worker.current(), stop === "cancel", stop);
          assert.equal(
            stopped(),
            false,
            "終了通知だけでは元の後始末が確定しない",
          );
        } finally {
          settle({ status: "settled" });
          while (!stopped())
            await new Promise((resolve) => setImmediate(resolve));
          await running();
          timer.mock.restore();
          f.permissions.set(target.id, "write");
          if (stop === "unregister" || stop === "disconnect")
            fs.writeFileSync(f.current, stateBefore);
          if (stop === "origin_changed")
            childProcess.execFileSync(
              "git",
              [
                "config",
                "--local",
                "remote.origin.url",
                `https://github.com/fixture/${registration.hostedRepository.repositoryId}.git`,
              ],
              {
                env: fixtureGitEnv(target.target, "config"),
                cwd: target.target,
                windowsHide: true,
              },
            );
        }
        assert.equal(stopped(), true);
      }
    },
  );
  await t.test(
    "共有の引渡しでTask保存直後のServer終了を連携失効と区別する",
    async (handoffTest) => {
      // 取り出し役は受付の待機を持たないため、受付期限切れの区別は対象外。
      for (const stop of ["shutdown", "revoke"] as const) {
        const repository: typeof target = target;
        const stateBefore = fs.readFileSync(f.current);
        const opened = open();
        assert.equal(opened.status, "current");
        const authority = {
          root: { directory: repository.target },
          principalId: f.userId,
          revalidate: () => opened.access.observe() === "current",
        };
        const workspaceId = "direct";
        const area = path.join(repository.target, ".crdd");
        const readQueue = () =>
          JSON.parse(
            fs.readFileSync(
              path.join(area, "workspaces", workspaceId, "queue.json"),
              "utf8",
            ),
          );
        try {
          const created = createAuthorizedWorkDefinition(
            authority,
            {
              kind: "task",
              title: `引渡し停止の試験 ${stop}`,
              objectiveId: null,
              definition: {
                instruction: "引渡しを検証",
                acceptanceCriteria: ["元の試行を終結"],
                allowedPaths: ["result.txt"],
                readPaths: [],
              },
            },
            () => true,
            () => true,
          );
          assert.equal(created.status, "created");
          const taskId = created.id;
          const taskFile = path.join(area, "works", "tasks", `${taskId}.json`);
          const admitted = admitAuthorizedWorkAttempt(
            authority,
            { requester, kind: "task", taskId, workspaceId },
            () => true,
          );
          assert.equal(admitted.status, "queued");
          const item = { taskId, attemptId: admitted.attemptId };
          const readAttempt = () =>
            JSON.parse(fs.readFileSync(taskFile, "utf8")).attempts[0];
          const rename = fs.renameSync;
          let dispatched = false;
          const observeDispatch = handoffTest.mock.method(
            fs,
            "renameSync",
            (...args: Parameters<typeof rename>) => {
              rename(...args);
              if (args[1] !== taskFile || dispatched) return;
              dispatched = true;
              if (stop === "shutdown") void dispatcher.close();
              else assert.equal(unlink().status, "completed");
            },
          );
          // 取り出し役は保存した開始者の現在の権限を使う。引渡しは実行モデルの実処理を使う。
          let evaluated!: () => void;
          const evaluation = new Promise<void>((resolve) => {
            evaluated = resolve;
          });
          let evaluations = 0;
          let failure: unknown;
          const dispatcher = createWorkDispatcher({
            createExecutionScope: createSharedExecutionScope,
            evaluate:
              async () =>
              async (_reader, _environment, received, evalSignal, judge) => {
                if (++evaluations > 1) return { status: "empty" };
                // 代役内の不一致は取り出し役に握りつぶされるため、試験本体へ持ち帰る。
                try {
                  assert.equal(received, workspaceId);
                  const judged = await judge(requester, evalSignal, {
                    kind: "task",
                    taskId: item.taskId,
                  });
                  assert.equal(judged.status, "allowed");
                  if (judged.status !== "allowed") throw Error("not_allowed");
                  const signal = judged.signal
                    ? AbortSignal.any([evalSignal, judged.signal])
                    : evalSignal;
                  try {
                    return await launch(judged.access, signal);
                  } finally {
                    await judged.release?.();
                  }
                } catch (error) {
                  failure = error;
                  throw error;
                } finally {
                  evaluated();
                }
              },
          });
          const launch = async (
            current: Omit<
              Parameters<typeof prepareAuthorizedWorkHandoff>[0],
              "confirmWorkspace"
            >,
            signal: AbortSignal,
          ): Promise<
            | { status: "unconfirmed" }
            | { status: "blocked"; reason: "execution_unavailable" }
          > => {
            {
              const handoff = await prepareAuthorizedWorkHandoff(
                { ...current, confirmWorkspace: () => true },
                workspaceId,
                item,
                "standalone",
                signal,
              );
              assert.equal(dispatched, true);
              assert.equal(signal.aborted, true);
              if (stop !== "shutdown") {
                assert.deepEqual(handoff, { status: "unconfirmed" });
                return { status: "unconfirmed" } as const;
              }
              assert.equal(handoff.status, "prepared");
              assert.deepEqual(handoff.item, item);
              assert.equal(
                readAttempt().launchGeneration,
                handoff.launch.reference.generation,
              );
              assert.deepEqual(readQueue(), []);
              const cleanup = handoff.bindCleanup(() => true);
              assert.ok(cleanup);
              assert.equal(
                cleanup.settleBeforeHost("cancelled").result.status,
                "settled",
              );
              return {
                status: "blocked",
                reason: "execution_unavailable",
              } as const;
            }
          };
          dispatcher.bindListener(() => true, undefined, environment);
          assert.equal(
            dispatcher.wake({
              repositoryId: repository.id,
              directory: repository.target,
              workspaceId,
              source: { kind: "shared", root: f.root },
            }),
            true,
          );
          await evaluation.finally(() => {
            observeDispatch.mock.restore();
          });
          await dispatcher.close();
          if (failure) throw failure;
          assert.equal(dispatched, true);
          assert.equal(readAttempt().id, item.attemptId);
          if (stop === "shutdown") {
            assert.equal(readAttempt().state, "terminal");
            assert.equal(readAttempt().outcome, "cancelled");
            assert.deepEqual(readQueue(), []);
            assert.deepEqual(fs.readdirSync(path.join(area, "lock")), []);
          } else {
            assert.equal(readAttempt().state, "dispatching");
            assert.deepEqual(readQueue(), [item]);
            const records = fs.readdirSync(path.join(area, "recovery"));
            assert.equal(records.length, 1);
            const name = records[0];
            const match =
              /^work-write\.t-([a-f0-9-]{36})\.([a-f0-9]{64})\.json$/u.exec(
                name ?? "",
              );
            assert.ok(match);
            assert.equal(match[1], taskId);
            const recoveryId = `work-write.${match[2]}`;
            const recovery = readWorkWriteRecovery(
              {
                purpose: "recovery",
                root: authority.root,
                revalidate: () => true,
              },
              recoveryId,
            );
            assert.equal(recovery.status, "recorded");
            assert.deepEqual(recovery.attempt, {
              kind: "attempt",
              ...item,
              workspaceId,
            });
          }
        } finally {
          if (stop === "revoke") fs.writeFileSync(f.current, stateBefore);
        }
      }
    },
  );
  const fresh = open();
  assert.equal(fresh.status, "current");
  access = fresh.access;
  const write = () => {
    state.operationId = randomUUID();
    state.revision++;
    fs.writeFileSync(f.current, JSON.stringify(state));
  };
  state.registeredRepositories = state.registeredRepositories.filter(
    ({ repositoryId }) => repositoryId !== other.id,
  );
  write();
  assert.equal(access.observe(), "current");
  assert.equal(await access.refresh(signal), "current");

  fs.writeFileSync(f.current, "{");
  assert.equal(access.observe(), "unavailable");
  write();
  const manifestPath = path.join(
    target.target,
    ".crdd",
    "config",
    "repository-manifest.json",
  );
  const manifest = fs.readFileSync(manifestPath, "utf8");
  fs.writeFileSync(
    manifestPath,
    JSON.stringify({
      ...JSON.parse(manifest),
      repositoryRole: "changed-setting",
    }),
  );
  assert.equal(await access.refresh(signal), "target_changed");
  fs.writeFileSync(manifestPath, manifest);
  f.permissions.set(target.id, "unavailable");
  assert.equal(await access.refresh(signal), "unavailable");
  f.permissions.set(target.id, "read");
  assert.equal(await access.refresh(signal), "revoked");
  state.registeredRepositories = [];
  write();
  assert.equal(access.observe(), "revoked");
  assert.equal(kdf.mock.callCount(), 0);
  state.registeredRepositories = [registration];
  write();
  assert.equal(unlink().status, "completed");
  assert.equal(open().status, "revoked");
  const relinked = link("51");
  assert.equal(relinked.status, "completed");
  assert.notEqual(relinked.gitHubBindingId, first.gitHubBindingId);
  assert.equal(
    open().status,
    "revoked",
    "再連携しても解除した古い試行は起動しない",
  );
});

test("共有OAuthの同じListenerで管理者が利用者を招待し、本人が一度だけ紐付ける", async (t) => {
  const f = fixture(t);
  const probe = http.createServer();
  await new Promise<void>((resolve, reject) => {
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", resolve);
  });
  const address = probe.address();
  await new Promise<void>((resolve, reject) =>
    probe.close((error) => (error ? reject(error) : resolve())),
  );
  assert.ok(address && typeof address !== "string");
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const googleKeys = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const store = JSON.parse(
    fs.readFileSync(f.current, "utf8"),
  ) as AccessManagementState;
  const administrator = store.users[0];
  assert.ok(administrator);
  administrator.role = "administrator";
  const unconfiguredTarget = f.targets[0];
  const localRegistration = store.registeredRepositories.find(
    ({ repositoryId }) => repositoryId === unconfiguredTarget?.id,
  );
  assert.ok(unconfiguredTarget && localRegistration);
  // 登録形式は有効だが、このhttp.Serverでは提供元ホストを有効にしていない。
  localRegistration.hostedRepository = {
    ...localRegistration.hostedRepository,
    host: "unconfigured.example.test",
  };
  fs.writeFileSync(f.current, JSON.stringify(store));
  const candidate = f.targets[1];
  assert.ok(candidate);
  for (const args of [
    ["add", "--", "PROJECT_CONTEXT.md"],
    [
      "-c",
      "user.name=CRDD Test",
      "-c",
      "user.email=crdd-test@example.invalid",
      "-c",
      "commit.gpgsign=false",
      "commit",
      "-qm",
      "fixture",
    ],
  ]) {
    const result: SpawnSyncReturns<string> = spawnSync(
      "git",
      ["-C", candidate.target, ...args],
      { env: fixtureGitEnv(candidate.target, args), encoding: "utf8" },
    );
    assert.equal(result.status, 0, result.stderr);
  }
  assert.equal(
    unregisterRepository(
      f.root,
      {
        kind: "account",
        userId: f.userId,
        accountBindingId: f.accountBindingId,
        expiresAt: Date.now() + 60_000,
      },
      store.revision,
      randomUUID(),
      candidate.id,
    ).status,
    "completed",
  );
  const correctRemote = "https://github.com/team/project.git";
  const setRemote = (url: string) => {
    const command = spawnSync(
      "git",
      ["-C", candidate.target, "config", "--local", "remote.origin.url", url],
      { env: fixtureGitEnv(candidate.target, "config"), encoding: "utf8" },
    );
    assert.equal(command.status, 0, command.stderr);
  };
  setRemote(correctRemote);
  const googleIssuer = "https://accounts.google.com";
  assert.equal(
    linkAccountFromHost(
      f.root,
      administrator.userId,
      { issuer: googleIssuer, subject: "google-admin" },
      store.revision + 1,
    ).status,
    "completed",
  );
  let nonce = "";
  let googleSubject = "google-admin";
  let googleEmail: string | undefined;
  let alterRemote = false;
  const hostedRepositoryName = "Team/Project";
  let hostReads = 0;
  let hostRevocations = 0;
  let hostTokenLifetime = 3_600;
  let mcpIntrospections = 0;
  let afterInstallationRead: (() => void) | undefined;
  let canReadGitHostConnected = true;
  let canWriteGitHostConnected = false;
  let appCanWriteGitHostConnected = false;
  let hostedResponseStatus: number | undefined;
  const fetch = globalThis.fetch;
  let googleDiscoveries = 0;
  t.mock.method(
    globalThis,
    "fetch",
    async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
      const url = new URL(
        typeof input === "string" || input instanceof URL ? input : input.url,
      );
      if (url.hostname === "127.0.0.1" && url.pathname === "/oauth/introspect")
        mcpIntrospections++;
      if (
        url.href ===
        "https://accounts.google.com/.well-known/openid-configuration"
      ) {
        googleDiscoveries++;
        return Response.json({
          issuer: "https://accounts.google.com",
          authorization_endpoint: "https://accounts.google.com/auth",
          token_endpoint: "https://accounts.google.com/token",
          jwks_uri: "https://accounts.google.com/jwks",
          code_challenge_methods_supported: ["S256"],
          id_token_signing_alg_values_supported: ["RS256"],
        });
      }
      if (url.href === `${googleIssuer}/jwks`)
        return Response.json({
          keys: [
            {
              ...googleKeys.publicKey.export({ format: "jwk" }),
              kid: "fixture",
              alg: "RS256",
            },
          ],
        });
      if (url.href === `${googleIssuer}/token`) {
        const encode = (value: object) =>
          Buffer.from(JSON.stringify(value)).toString("base64url");
        const iat = Math.floor(Date.now() / 1_000);
        const payload = `${encode({ alg: "RS256", kid: "fixture" })}.${encode({
          iss: googleIssuer,
          sub: googleSubject,
          aud: "synthetic-google",
          iat,
          exp: iat + 120,
          nonce,
          ...(googleEmail ? { email: googleEmail, email_verified: true } : {}),
        })}`;
        return Response.json({
          access_token: "synthetic-google",
          token_type: "Bearer",
          id_token: `${payload}.${sign("sha256", Buffer.from(payload), googleKeys.privateKey).toString("base64url")}`,
        });
      }
      if (url.href === "https://github.com/login/oauth/access_token")
        return Response.json({
          access_token: "ghu_fixture",
          token_type: "bearer",
          expires_in: hostTokenLifetime,
        });
      if (url.origin === "https://api.github.com") {
        if (url.pathname === "/applications/synthetic-app/token") {
          assert.equal(init?.method, "DELETE");
          assert.deepEqual(JSON.parse(String(init?.body)), {
            access_token: "ghu_fixture",
          });
          hostRevocations++;
          return new Response(null, { status: 204 });
        }
        if (url.pathname === "/app/installations/24/access_tokens") {
          assert.deepEqual(JSON.parse(String(init?.body)), {
            repository_ids: [92],
            permissions: { metadata: "read" },
          });
          return Response.json(
            {
              token: "ghs_fixture",
              permissions: { metadata: "read" },
              expires_at: new Date(Date.now() + 60 * 60_000).toISOString(),
            },
            { status: 201 },
          );
        }
        if (
          new Headers(init?.headers).get("Authorization") ===
          "Bearer ghs_fixture"
        ) {
          if (url.pathname === "/installation/repositories") {
            afterInstallationRead?.();
            return Response.json({
              total_count: 1,
              repositories: [{ id: 92, full_name: hostedRepositoryName }],
            });
          }
          if (url.pathname === "/user/73")
            return Response.json({ id: 73, login: "fixture-user" });
          assert.equal(
            url.pathname,
            `/repos/${hostedRepositoryName.toLowerCase()}/collaborators/fixture-user/permission`,
          );
          if (hostedResponseStatus === 503)
            return new Response(null, { status: 503 });
          return Response.json({
            permission:
              hostedResponseStatus === 401 || !canReadGitHostConnected
                ? "none"
                : canWriteGitHostConnected
                  ? "write"
                  : "read",
            user: { id: 73 },
          });
        }
        assert.equal(
          new Headers(init?.headers).get("Authorization"),
          "Bearer ghu_fixture",
        );
        if (url.pathname === "/user")
          return Response.json({ id: 73, login: "fixture-user" });
        hostReads++;
        if (url.pathname === "/user/installations") {
          afterInstallationRead?.();
          if (hostedResponseStatus !== undefined)
            return new Response(null, { status: hostedResponseStatus });
          return Response.json({
            total_count: 1,
            installations: [
              {
                id: 24,
                account: { login: "Team" },
                permissions: {
                  contents: appCanWriteGitHostConnected ? "write" : "read",
                },
              },
            ],
          });
        }
        assert.equal(url.pathname, "/user/installations/24/repositories");
        if (alterRemote) setRemote("https://github.com/team/other.git");
        return Response.json({
          total_count: 1,
          repositories: [
            {
              id: 92,
              full_name: "Team/Project",
              permissions: {
                pull: canReadGitHostConnected,
                push: canWriteGitHostConnected,
              },
            },
          ],
        });
      }
      assert.equal(
        url.hostname,
        "127.0.0.1",
        "合成応答以外の外部通信を許さない",
      );
      return fetch(input, init);
    },
  );
  const options = {
    port: address.port,
    workingDirectory: path.resolve(import.meta.dirname, "../../../.."),
    workbenchAssets: testWorkbenchAssets,
    sharedAccessRoot: f.root,
    mcpOAuth: {
      clients: [
        {
          id: "startup-fixture",
          redirects: ["http://127.0.0.1:17888/callback"],
        },
      ],
      verifier: {
        id: "fixture-verifier",
        secret: "synthetic-secret".repeat(3),
      },
      jwks: {
        keys: [
          {
            ...privateKey.export({ format: "jwk" }),
            alg: "RS256" as const,
            use: "sig" as const,
          },
        ],
      },
      cookieKeys: ["synthetic-cookie-key".repeat(3)],
    },
  };
  await assert.rejects(
    startCrddServer(options),
    /mcp_oauth_configuration_invalid/u,
  );
  await assert.rejects(
    startCrddServer({
      ...options,
      loginProviders: null,
    } as unknown as Parameters<typeof startCrddServer>[0]),
    /mcp_oauth_configuration_invalid/u,
  );
  const { mcpOAuth: _mcpOAuth, ...workbenchOnly } = options;
  await assert.rejects(
    startCrddServer({
      ...workbenchOnly,
      loginProviders: {
        google: {
          clientId: "synthetic-google",
          clientSecret: "synthetic-google-secret",
        },
      },
    }),
    /mcp_oauth_configuration_required/u,
  );
  await assert.rejects(
    startCrddServer(workbenchOnly),
    /mcp_oauth_configuration_required/u,
  );
  const sharedIdentity = {
    loginProviders: {
      google: {
        clientId: "synthetic-google",
        clientSecret: "synthetic-google-secret",
      },
    },
    sharedRepositoryRoots: [f.directory],
    gitHosts: new ConfiguredGitHosts([
      {
        host: "github.com",
        provider: "github",
        providerData: {
          clientId: "synthetic-app",
          clientSecret: "synthetic-app-secret",
          privateKey: privateKey
            .export({ format: "pem", type: "pkcs1" })
            .toString(),
        },
      },
    ]),
  };
  await assert.rejects(
    startCrddServer({
      ...options,
      ...sharedIdentity,
      sharedRepositoryRoots: [],
    }),
    /shared_repository_roots_invalid/u,
  );
  await assert.rejects(
    startCrddServer({
      ...workbenchOnly,
      ...sharedIdentity,
      mcpOAuth: null,
    } as unknown as Parameters<typeof startCrddServer>[0]),
    /mcp_oauth_configuration_invalid/u,
  );
  await assert.rejects(
    startCrddServer({
      ...options,
      ...sharedIdentity,
      sharedAccessRoot: null,
    } as unknown as Parameters<typeof startCrddServer>[0]),
    /workbench_shared_access_required/u,
  );
  for (const gitHosts of [undefined, new ConfiguredGitHosts([])]) {
    await assert.rejects(
      startCrddServer({
        ...options,
        loginProviders: {
          google: {
            clientId: "synthetic-google",
            clientSecret: "synthetic-google-secret",
          },
        },
        ...(gitHosts === undefined ? {} : { gitHosts }),
      }),
      /git_hosts_configuration_required/u,
    );
  }
  await assert.rejects(
    startCrddServer({
      ...options,
      ...sharedIdentity,
      gitHosts: {
        size: 1,
        createHosts: () => assert.fail("unconfigured host used"),
      } as unknown as ConfiguredGitHosts,
    }),
    /git_hosts_configuration_invalid/u,
  );
  assert.equal(googleDiscoveries, 0);
  const server = await startCrddServer({
    ...options,
    ...sharedIdentity,
  });
  try {
    assert.equal(googleDiscoveries, 1);
    const discovery = await fetch(
      `${server.baseUrl}/.well-known/oauth-protected-resource/mcp`,
    );
    assert.equal(discovery.status, 200);
    assert.deepEqual((await discovery.json()).authorization_servers, [
      `${server.baseUrl}/`,
    ]);
    const issuer = await fetch(
      `${server.baseUrl}/.well-known/oauth-authorization-server`,
    );
    assert.equal(issuer.status, 200);
    assert.equal(
      (await issuer.json()).introspection_endpoint,
      `${server.baseUrl}/oauth/introspect`,
    );
    const denied = await call(server.baseUrl, f.token);
    assert.equal(denied.status, 401);
    const challenge = denied.headers.get("www-authenticate") ?? "";
    assert.match(challenge, /error="invalid_token"/u);
    assert.ok(
      challenge.includes(
        `resource_metadata="${server.baseUrl}/.well-known/oauth-protected-resource/mcp"`,
      ),
    );
    assert.equal((await fetch(`${server.baseUrl}/api/session`)).status, 401);
    const web = (route: string, init: RequestInit = {}) =>
      fetch(new URL(route, server.baseUrl), { ...init, redirect: "manual" });
    const login = async (token?: string) => {
      const started = await web(
        token
          ? "/api/session/login/google/invitation"
          : "/api/session/login/google",
        {
          method: "POST",
          headers: { origin: server.baseUrl },
          ...(token
            ? { body: new URLSearchParams({ invitation: token }) }
            : {}),
        },
      );
      assert.equal(started.status, 303);
      const location = new URL(started.headers.get("location") ?? "");
      nonce = location.searchParams.get("nonce") ?? "";
      const state = location.searchParams.get("state");
      assert.ok(nonce && state);
      const proofCookie = started.headers.getSetCookie()[0]?.split(";")[0];
      assert.ok(proofCookie);
      return web(
        `/api/session/login/google/callback?${new URLSearchParams({ state, code: "synthetic" })}`,
        {
          headers: { cookie: proofCookie },
        },
      );
    };
    const sessionCookie = (response: Response) => {
      assert.equal(response.status, 303);
      const cookie = response.headers
        .getSetCookie()
        .find((header) => header.startsWith("crdd-client-session="))
        ?.split(";")[0];
      assert.ok(cookie);
      return cookie;
    };
    const adminCookie = sessionCookie(await login());
    assert.equal(
      (await web("/api/users", { headers: { cookie: adminCookie } })).status,
      401,
    );
    const management = async () => {
      const started = await web("/api/session/management", {
        method: "POST",
        headers: {
          origin: server.baseUrl,
          cookie: adminCookie,
        },
      });
      assert.equal(started.status, 204);
      const grant = started.headers.getSetCookie()[0]?.split(";")[0];
      assert.ok(grant);
      return `${adminCookie}; ${grant}`;
    };
    const oldCookie = await management();
    const oldForm = (await (
      await web("/api/users", { headers: { cookie: oldCookie } })
    ).json()) as { formToken: string };
    let adminSession = await management();
    const list = await web("/api/users", { headers: { cookie: adminSession } });
    assert.equal(list.status, 200);
    const { revision, formToken: initialFormToken } = (await list.json()) as {
      revision: number;
      formToken: string;
    };
    let formToken = initialFormToken;
    const body = {
      username: "招待利用者",
      role: "developer",
      email: "invite@example.test",
    };
    const invitationOperationId = randomUUID();
    const inviteUser = (headers: Record<string, string>, token = formToken) =>
      web("/api/users", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "X-CRDD-Form-Token": token,
          "X-CRDD-Operation-Id": invitationOperationId,
          ...headers,
        },
        body: JSON.stringify(body),
      });
    assert.equal(
      (
        await inviteUser({
          origin: server.baseUrl,
          authorization: `Bearer ${f.token}`,
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await inviteUser({
          origin: "https://other.example",
          cookie: adminSession,
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await inviteUser(
          { origin: server.baseUrl, cookie: adminSession },
          oldForm.formToken,
        )
      ).status,
      401,
    );
    for (const invalidType of ["text/plain", "application/json, text/plain"]) {
      const rejected = await inviteUser({
        origin: server.baseUrl,
        cookie: adminSession,
        "content-type": invalidType,
      });
      assert.equal(rejected.status, 415);
    }
    const duplicateTypeStatus = await new Promise<number | undefined>(
      (resolve, reject) => {
        const incoming = http.request(
          new URL("/api/users", server.baseUrl),
          {
            method: "POST",
            headers: [
              "Host",
              new URL(server.baseUrl).host,
              "Origin",
              server.baseUrl,
              "Cookie",
              adminSession,
              "X-CRDD-Form-Token",
              formToken,
              "X-CRDD-Operation-Id",
              invitationOperationId,
              "Content-Type",
              "application/json",
              "Content-Type",
              "application/json",
            ],
          },
          (reply) => {
            reply.resume();
            resolve(reply.statusCode);
          },
        );
        incoming.on("error", reject);
        incoming.end(JSON.stringify(body));
      },
    );
    assert.equal(duplicateTypeStatus, 415);
    const created = await inviteUser({
      origin: server.baseUrl,
      cookie: adminSession,
      "content-type": "application/json ; charset=utf-8",
    });
    assert.equal(created.status, 201);
    assert.match(created.headers.get("cache-control") ?? "", /no-store/u);
    const record = (await created.json()) as {
      result: { userId: string; revision: number };
      invitation: { url: string };
    };
    const inviteUrl = new URL(record.invitation.url);
    assert.equal(inviteUrl.origin, server.baseUrl);
    const invite = /^#invite=([A-Za-z0-9_-]{43})$/u.exec(inviteUrl.hash)?.[1];
    assert.ok(invite);
    assert.equal(fs.readFileSync(f.current, "utf8").includes(invite), false);
    const duplicate = await inviteUser({
      origin: server.baseUrl,
      cookie: adminSession,
    });
    assert.equal(duplicate.status, 403);
    assert.equal((await duplicate.text()).includes(invite), false);
    const beforeStaleInvitation = fs.readFileSync(f.current);
    const staleInvite = await web("/api/users", {
      method: "POST",
      headers: {
        cookie: adminSession,
        origin: server.baseUrl,
        "content-type": "application/json",
        "X-CRDD-Form-Token": formToken,
        "X-CRDD-Operation-Id": randomUUID(),
      },
      body: JSON.stringify({
        ...body,
        expectedRevision: revision,
      }),
    });
    assert.equal(staleInvite.status, 400);
    const renew = (expectedRevision?: number) =>
      web(`/api/users/${record.result.userId}/invitations`, {
        method: "POST",
        headers: {
          origin: server.baseUrl,
          cookie: adminSession,
          "content-type": "application/json",
          "X-CRDD-Form-Token": formToken,
          "X-CRDD-Operation-Id": randomUUID(),
        },
        body: JSON.stringify({
          email: "invite@example.test",
          ...(expectedRevision === undefined ? {} : { expectedRevision }),
        }),
      });
    const staleRenewal = await renew(revision);
    assert.equal(staleRenewal.status, 400);
    assert.deepEqual(fs.readFileSync(f.current), beforeStaleInvitation);
    const renewed = await renew();
    assert.equal(renewed.status, 201);
    const renewedRecord = (await renewed.json()) as typeof record;
    assert.equal(renewedRecord.result.userId, record.result.userId);
    const newInvite = /^#invite=([A-Za-z0-9_-]{43})$/u.exec(
      new URL(renewedRecord.invitation.url).hash,
    )?.[1];
    assert.ok(newInvite && newInvite !== invite);

    googleSubject = "google-invitee";
    googleEmail = "wrong@example.test";
    assert.equal((await login(newInvite)).status, 403);
    googleEmail = "invite@example.test";
    assert.equal((await login(invite)).status, 403);
    const invitedCookie = sessionCookie(await login(newInvite));
    assert.equal((await login(newInvite)).status, 403);
    const me = await web("/api/session", {
      headers: { cookie: invitedCookie },
    });
    assert.equal(me.status, 200);
    const { actionToken: invitedToken, ...identity } = await me.json();
    assert.match(invitedToken, /^[A-Za-z0-9_-]{43}$/u);
    // 本人の名前・権限は/api/access/meで取得し、セッションには含めない。
    assert.deepEqual(identity, {
      mode: "shared",
      loginProviders: [{ id: "google", displayName: "Google" }],
    });
    const currentUsers = await web("/api/users", {
      headers: { cookie: adminSession },
    });
    const { revision: afterLogin } = (await currentUsers.json()) as {
      revision: number;
    };
    assert.equal((await renew()).status, 403);
    const registration = (
      expectedRevision: number | undefined = undefined,
      operationId: string = randomUUID(),
    ) =>
      web("/api/repositories", {
        method: "POST",
        headers: {
          origin: server.baseUrl,
          cookie: adminSession,
          "content-type": "application/json",
          "X-CRDD-Form-Token": formToken,
          "X-CRDD-Operation-Id": operationId,
        },
        body: JSON.stringify({
          repositoryId: candidate.id,
          directory: candidate.target,
          ...(expectedRevision === undefined ? {} : { expectedRevision }),
        }),
      });
    const oldHeaders = { authorization: `Bearer ${f.token}` };
    const oldView = await web("/api/session", {
      headers: oldHeaders,
    });
    assert.equal(oldView.status, 403);
    assert.deepEqual(await oldView.json(), { error: "request_rejected" });
    const publicView = await web("/api/session");
    assert.equal(publicView.status, 401);
    const { error, details } = await publicView.json();
    assert.equal(error, "login_required");
    const { actionToken, mode, loginProviders } = details;
    assert.match(actionToken, /^[A-Za-z0-9_-]{43}$/u);
    assert.equal(mode, "shared");
    assert.deepEqual(loginProviders, [{ id: "google", displayName: "Google" }]);
    assert.equal(
      (await web("/api/projects", { headers: oldHeaders })).status,
      403,
    );
    assert.equal((await registration()).status, 403);
    assert.equal(hostReads, 0);
    const connect = await web("/api/session/git/github", {
      method: "POST",
      headers: {
        origin: server.baseUrl,
        cookie: adminSession,
      },
    });
    assert.equal(connect.status, 303);
    const hostState = new URL(
      connect.headers.get("location") ?? "",
    ).searchParams.get("state");
    assert.ok(hostState);
    const linked = await web(
      `/api/session/git/github/callback?${new URLSearchParams({ state: hostState, code: "synthetic" })}`,
      { headers: { cookie: adminSession } },
    );
    assert.equal(linked.status, 303);
    const beforeRegistration = fs.readFileSync(f.current);
    const readsBeforeUnconfigured = hostReads;
    const staleRegistration = await registration(afterLogin - 1);
    assert.equal(staleRegistration.status, 400);
    const sameOperation = (
      JSON.parse(beforeRegistration.toString("utf8")) as AccessManagementState
    ).operationId;
    for (const rejectedRegistration of [
      await registration(undefined, sameOperation),
    ]) {
      assert.equal(rejectedRegistration.status, 403);
      assert.deepEqual(await rejectedRegistration.json(), {
        error: "management_write_rejected",
        details: {
          status: "rejected",
          reason: "management_request_rejected",
        },
      });
    }
    assert.equal(hostReads, readsBeforeUnconfigured);
    assert.deepEqual(fs.readFileSync(f.current), beforeRegistration);
    setRemote("https://unconfigured.example.test/team/project.git");
    assert.equal((await registration()).status, 403);
    assert.equal(hostReads, readsBeforeUnconfigured);
    assert.deepEqual(fs.readFileSync(f.current), beforeRegistration);
    setRemote(correctRemote);
    alterRemote = true;
    assert.notEqual((await registration()).status, 201);
    assert.deepEqual(fs.readFileSync(f.current), beforeRegistration);
    alterRemote = false;
    setRemote(correctRemote);
    const priorRevision = (
      JSON.parse(fs.readFileSync(f.current, "utf8")) as AccessManagementState
    ).revision;
    afterInstallationRead = () => {
      afterInstallationRead = undefined;
      const concurrent = JSON.parse(
        fs.readFileSync(f.current, "utf8"),
      ) as AccessManagementState;
      concurrent.revision++;
      concurrent.operationId = randomUUID();
      fs.writeFileSync(f.current, JSON.stringify(concurrent));
    };
    const changedWhileRegistering = await registration();
    assert.equal(changedWhileRegistering.status, 409);
    const concurrent = JSON.parse(
      fs.readFileSync(f.current, "utf8"),
    ) as AccessManagementState;
    assert.equal(concurrent.revision, priorRevision + 1);
    assert.equal(
      concurrent.registeredRepositories.some(
        (entry) => entry.repositoryId === candidate.id,
      ),
      false,
    );
    // 実体のある登録前のIDも、登録後や存在しないIDと同じ応答になる。
    const unregisteredContext = await web(
      `/api/repositories/${candidate.id}/context`,
      { headers: { cookie: invitedCookie } },
    );
    assert.equal(unregisteredContext.status, 403);
    assert.deepEqual(await unregisteredContext.json(), {
      error: "git_host_link_required",
    });
    const attached = await registration();
    assert.equal(attached.status, 201);
    const attachedBody = await attached.text();
    assert.equal(attachedBody.includes("ghu_fixture"), false);
    assert.equal(attachedBody.includes("workObservationBinding"), false);
    await t.test(
      "GitHub未連携の共有403は登録の有無を一切区別しない",
      async () => {
        const before = hostReads;
        const headers = {
          cookie: invitedCookie,
          origin: server.baseUrl,
          "x-crdd-action-token": invitedToken,
          "content-type": "application/json",
        };
        for (const repositoryId of [
          candidate.id,
          "repository.unregistered",
          "repository.absent",
        ]) {
          const base = `/api/repositories/${repositoryId}`;
          for (const [method, suffix, data] of [
            ["GET", "/context", undefined],
            ["GET", "/ai-history", undefined],
            ["GET", "/artifacts", undefined],
            ["GET", "/milestones", undefined],
            ["GET", "/topics", undefined],
            ["GET", "/meetings", undefined],
            ["GET", "/ai-selection", undefined],
            ["PUT", "/ai-selection", { config: {} }],
            ["GET", "/workspaces/direct/status", undefined],
            ["POST", "/workspaces/direct/staging", { path: "source.txt" }],
            ["DELETE", "/workspaces/direct/staging?path=source.txt", undefined],
            ["POST", "/workspaces/direct/commits", { message: "fixture" }],
            [
              "POST",
              "/workspaces/direct/push",
              { revisionIdentity: "a".repeat(40) },
            ],
          ] as const) {
            const response = await web(base + suffix, {
              method,
              headers,
              ...(data && { body: JSON.stringify(data) }),
            });
            assert.equal(
              response.status,
              403,
              `${method} ${suffix}: ${await response.clone().text()}`,
            );
            assert.deepEqual(await response.json(), {
              error: "git_host_link_required",
            });
          }
        }
        const malformed = await web(
          `/api/repositories/${candidate.id}/workspaces/direct/status?invalid=1`,
          { headers },
        );
        assert.equal(malformed.status, 400);
        const invalidWriteHeaders = await web(
          `/api/repositories/${candidate.id}/ai-selection`,
          {
            method: "PUT",
            headers: { ...headers, "x-crdd-action-token": "invalid" },
            body: JSON.stringify({ config: {} }),
          },
        );
        assert.equal(invalidWriteHeaders.status, 403);
        assert.deepEqual(await invalidWriteHeaders.json(), {
          error: "ai_selection_request_rejected",
        });
        const loggedOut = await web(
          `/api/repositories/${candidate.id}/context`,
        );
        assert.equal(loggedOut.status, 401);
        assert.deepEqual(await loggedOut.json(), { error: "login_required" });
        const listed = await web("/api/projects", { headers });
        assert.equal(listed.status, 200);
        assert.deepEqual((await listed.json()).projects, []);
        const filtered = await web(
          `/api/projects?repositoryId=${candidate.id}`,
          { headers },
        );
        assert.equal(filtered.status, 200);
        assert.deepEqual((await filtered.json()).projects, []);
        assert.equal(hostReads, before);
      },
    );
    const binding = readExecutionStorageBinding(candidate.target);
    assert.ok(binding);
    assert.deepEqual(
      (() => {
        const read = readRegisteredWorkObservationTargets(f.root);
        return read.status === "completed" ? read.value : null;
      })()?.targets.find(({ repositoryId }) => repositoryId === candidate.id),
      {
        repositoryId: candidate.id,
        directory: candidate.target,
        workObservationBinding: deriveWorkObservationBinding(
          binding,
          correctRemote,
        ),
      },
    );
    const disclosed = await web("/api/repositories", {
      headers: { cookie: adminSession },
    });
    assert.equal(disclosed.status, 200);
    assert.equal(
      (await disclosed.text()).includes("workObservationBinding"),
      false,
    );
    const stateAfter = JSON.parse(
      fs.readFileSync(f.current, "utf8"),
    ) as AccessManagementState;
    assert.deepEqual(
      stateAfter.registeredRepositories.find(
        (entry) => entry.repositoryId === candidate.id,
      )?.hostedRepository,
      {
        provider: "github",
        host: "github.com",
        repositoryId: "92",
        providerData: { installationId: "24" },
      },
    );
    assert.equal(hostReads, 6);
    await t.test(
      "連携済みの未登録と外部書込み拒否は同じ404を返す",
      async () => {
        const previous = canWriteGitHostConnected;
        canWriteGitHostConnected = false;
        try {
          for (const id of [candidate.id, "repository.absent"]) {
            const denied = await web(
              `/api/repositories/${id}/workspaces/direct/staging`,
              {
                method: "POST",
                headers: {
                  origin: server.baseUrl,
                  cookie: adminSession,
                  "content-type": "application/json",
                  "x-crdd-action-token": actionToken,
                },
                body: JSON.stringify({ path: "source.txt" }),
              },
            );
            assert.equal(denied.status, 404);
            assert.deepEqual(await denied.json(), {
              error: "resource_not_found",
            });
          }
        } finally {
          canWriteGitHostConnected = previous;
        }
      },
    );
    const detail = `/api/repositories/${candidate.id}/context`;
    assert.equal((await web(detail)).status, 401);
    const unlinkedDetail = await web(detail, {
      headers: { cookie: invitedCookie },
    });
    assert.equal(unlinkedDetail.status, 403);
    assert.deepEqual(await unlinkedDetail.json(), {
      error: "git_host_link_required",
    });
    const projects = async () =>
      (
        await web("/api/projects", { headers: { cookie: adminSession } })
      ).json();
    assert.deepEqual((await projects()).projects, [
      {
        projectId: "project.fixture",
        state: "complete",
        sources: [{ repositoryId: candidate.id, state: "complete" }],
      },
    ]);
    const scopedList = `/api/projects?repositoryId=${candidate.id}&q=project&limit=1`;
    assert.equal((await web(scopedList)).status, 401);
    const scoped = await web(scopedList, { headers: { cookie: adminSession } });
    assert.equal(scoped.status, 200);
    const scopedPage = await scoped.json();
    assert.deepEqual(
      scopedPage.projects.map(
        (item: { sources: readonly { repositoryId: string }[] }) =>
          item.sources.map(({ repositoryId }) => repositoryId),
      ),
      [[candidate.id]],
    );
    assert.equal(scopedPage.cursorInvalid, false);
    const wrongScope = Buffer.from(
      JSON.stringify(["project", "", "repository.other", "project.fixture"]),
      "utf8",
    ).toString("base64url");
    const wrongPage = await web(`${scopedList}&cursor=${wrongScope}`, {
      headers: { cookie: adminSession },
    });
    assert.equal(wrongPage.status, 200);
    assert.deepEqual(await wrongPage.json(), {
      projects: [],
      nextCursor: null,
      cursorInvalid: true,
    });
    const deniedScope = await web(scopedList, {
      headers: { cookie: invitedCookie },
    });
    assert.equal(deniedScope.status, 200);
    assert.deepEqual((await deniedScope.json()).projects, []);
    const context = await web(detail, { headers: { cookie: adminSession } });
    assert.equal(context.status, 200);
    const project = await context.json();
    const aggregatePath = "/api/projects/project.fixture";
    const aggregate = await web(aggregatePath, {
      headers: { cookie: adminSession },
    });
    assert.equal(aggregate.status, 200);
    assert.deepEqual(await aggregate.json(), project);
    const unlinkedProject = await web(aggregatePath, {
      headers: { cookie: invitedCookie },
    });
    assert.equal(unlinkedProject.status, 403);
    assert.deepEqual(await unlinkedProject.json(), {
      error: "git_host_link_required",
    });
    const activityPath = `/api/repositories/${candidate.id}/ai-history?limit=1`;
    const httpActivity = await web(activityPath, {
      headers: { cookie: adminSession },
    });
    assert.equal(httpActivity.status, 200);
    const worktree = `/api/repositories/${candidate.id}/workspaces/direct/status`;
    const worktreeTree = `/api/repositories/${candidate.id}/workspaces/direct/tree`;
    const worktreeDiff = `/api/repositories/${candidate.id}/workspaces/direct/diff?comparison=staging&path=PROJECT_CONTEXT.md`;
    const status = await web(worktree, { headers: { cookie: adminSession } });
    assert.equal(status.status, 200);
    const worktreeStatus = await status.json();
    assert.equal(worktreeStatus.repositoryId, candidate.id);
    assert.equal(worktreeStatus.workspaceId, "direct");
    for (const route of [worktree, worktreeTree, worktreeDiff]) {
      const directTree = await web(route, {
        headers: { cookie: adminSession },
      });
      assert.equal(directTree.status, 200, await directTree.clone().text());
      assert.equal((await directTree.json()).workspaceId, "direct");
      assert.equal((await web(route)).status, 401);
      assert.equal(
        (await web(route, { headers: { cookie: invitedCookie } })).status,
        403,
      );
    }
    for (const route of [
      scopedList,
      activityPath,
      worktree,
      worktreeTree,
      worktreeDiff,
    ]) {
      const head = await web(route, {
        method: "HEAD",
        headers: { cookie: adminSession },
      });
      assert.equal(head.status, 200, route);
      assert.match(
        head.headers.get("content-type") ?? "",
        /^application\/json/u,
      );
      assert.equal(await head.text(), "");
    }
    const beforeMixedProject = hostReads;
    const workTasksPath = `/api/repositories/${candidate.id}/tasks`;
    assert.equal(
      (await web(workTasksPath, { headers: oldHeaders })).status,
      403,
    );
    for (const route of [
      "/api/projects",
      aggregatePath,
      detail,
      activityPath,
      worktreeTree,
      worktreeDiff,
      workTasksPath,
    ]) {
      assert.equal(
        (await web(route, { headers: { ...oldHeaders, cookie: adminSession } }))
          .status,
        403,
      );
    }
    assert.equal(hostReads, beforeMixedProject);
    assert.equal(project.sources[0]?.repositoryId, candidate.id);
    const workbenchView = (
      id: string | null,
      cookie: string = adminSession,
      init: RequestInit = {},
    ) =>
      web(
        id === null
          ? "/api/session"
          : `/api/repositories/${encodeURIComponent(id)}/context`,
        {
          ...init,
          headers: { ...init.headers, cookie },
        },
      );
    await t.test(
      "WorkbenchのGoogle画面は、選択した現在認可の作業領域を投影する",
      async () => {
        const beforeOverview = hostReads;
        const portfolioView = await workbenchView(null);
        assert.equal(portfolioView.status, 200);
        const portfolio = await portfolioView.json();
        assert.equal(portfolio.mode, "shared");
        // 本人の名前・権限はセッションに含めず、/api/access/meで取得する。
        assert.equal(Object.hasOwn(portfolio, "username"), false);
        assert.deepEqual(portfolio.loginProviders, [
          { id: "google", displayName: "Google" },
        ]);
        assert.equal(Object.hasOwn(portfolio, "credentials"), false);
        assert.equal(Object.hasOwn(portfolio, "portfolio"), false);
        assert.equal(hostReads, beforeOverview);
        const projects = await web("/api/projects?limit=20", {
          headers: { cookie: adminSession },
        });
        assert.equal(projects.status, 200);
        assert.ok(
          (await projects.json()).projects.some(
            (project: { sources: { repositoryId: string }[] }) =>
              project.sources.some(
                ({ repositoryId }) => repositoryId === candidate.id,
              ),
          ),
        );
        const initialHostReads = hostReads;
        const previousUserWrite = canWriteGitHostConnected;
        const previousAppWrite = appCanWriteGitHostConnected;
        const captureRaceSetting = "crdd.origin-capture-race-fixture";
        let changedDuringCapture = false;
        try {
          canWriteGitHostConnected = true;
          appCanWriteGitHostConnected = true;
          const spawn = childProcess.spawnSync;
          let originReads = 0;
          let changeDuringCapture = false;
          const originCounter = t.mock.method(
            childProcess,
            "spawnSync",
            (...args: Parameters<typeof spawn>) => {
              const command = args[1];
              if (
                Array.isArray(command) &&
                command.includes("--get-all") &&
                command.includes("remote.origin.url")
              ) {
                originReads++;
                if (changeDuringCapture) {
                  changeDuringCapture = false;
                  const read = spawn(...args);
                  childProcess.execFileSync(
                    "git",
                    ["config", "--local", captureRaceSetting, "test"],
                    {
                      env: fixtureGitEnv(candidate.target, "config"),
                      cwd: candidate.target,
                      windowsHide: true,
                    },
                  );
                  changedDuringCapture = true;
                  return read;
                }
              }
              return spawn(...args);
            },
          );
          syncBuiltinESMExports();
          let selected: Response;
          try {
            selected = await workbenchView(candidate.id);
            assert.equal(
              originReads,
              2,
              "通常は受付と公開直前の2回だけ origin を読む",
            );
            assert.equal(hostReads - initialHostReads, 2);
            originReads = 0;
            changeDuringCapture = true;
            const captureRace = await workbenchView(candidate.id);
            assert.equal(changedDuringCapture, true);
            assert.equal(captureRace.status, 200);
            assert.equal(
              originReads,
              2,
              "受付後に別設定が変わっても公開前の origin 照合を重ねない",
            );
          } finally {
            originCounter.mock.restore();
            syncBuiltinESMExports();
          }
          assert.equal(selected.status, 200);
          const value = await selected.json();
          assert.equal(value.sources[0]?.repositoryId, candidate.id);
          assert.equal(Object.hasOwn(value, "credentials"), false);
          assert.equal(
            selected.headers.get("x-crdd-workspace-access"),
            "write",
          );
          assert.equal(Object.hasOwn(value, "aiRequest"), false);
          appCanWriteGitHostConnected = false;
          const readOnly = await workbenchView(candidate.id);
          assert.equal(readOnly.status, 200);
          assert.equal(readOnly.headers.get("x-crdd-workspace-access"), "read");
          assert.equal(
            (await readOnly.json()).sources[0]?.repositoryId,
            candidate.id,
          );
        } finally {
          canWriteGitHostConnected = previousUserWrite;
          appCanWriteGitHostConnected = previousAppWrite;
          if (changedDuringCapture)
            childProcess.execFileSync(
              "git",
              ["config", "--local", "--unset", captureRaceSetting],
              {
                env: fixtureGitEnv(candidate.target, "config"),
                cwd: candidate.target,
                windowsHide: true,
              },
            );
        }
        const beforeRefusals = hostReads;
        const unlinked = await workbenchView(candidate.id, invitedCookie);
        assert.equal(unlinked.status, 403);
        assert.deepEqual(await unlinked.json(), {
          error: "git_host_link_required",
        });
        assert.equal(
          (
            await workbenchView(candidate.id, adminSession, {
              headers: oldHeaders,
            })
          ).status,
          403,
        );
        assert.equal((await workbenchView("repository.unknown")).status, 404);
        const noLink = await workbenchView(null, invitedCookie);
        assert.equal(noLink.status, 200);
        const noLinkView = await noLink.json();
        assert.equal(noLinkView.mode, "shared");
        assert.equal(Object.hasOwn(noLinkView, "username"), false);
        assert.equal(Object.hasOwn(noLinkView, "portfolio"), false);
        const noLinkProjects = await web("/api/projects?limit=20", {
          headers: { cookie: invitedCookie },
        });
        assert.equal(noLinkProjects.status, 200);
        assert.deepEqual((await noLinkProjects.json()).projects, []);
        assert.equal(hostReads, beforeRefusals);

        const projectListPath = "/api/projects?limit=20";
        assert.equal((await web(projectListPath)).status, 401);
        const stateBytes = fs.readFileSync(f.current);
        const withoutLink = JSON.parse(
          stateBytes.toString("utf8"),
        ) as AccessManagementState;
        const linked = withoutLink.users.find(
          ({ userId }) => userId === administrator.userId,
        );
        assert.ok(linked?.accountLinks?.length);
        // 初期管理者の記録を壊さず、現在のCookieに紐付いた旧Bindingだけを失効させる。
        linked.accountLinks = linked.accountLinks.map((link) => ({
          ...link,
          accountBindingId: randomUUID(),
        }));
        fs.writeFileSync(f.current, JSON.stringify(withoutLink));
        try {
          const unlinked = await web(projectListPath, {
            headers: { cookie: adminSession },
          });
          assert.equal(unlinked.status, 401);
          assert.deepEqual(await unlinked.json(), { error: "login_required" });
          assert.equal(hostReads, beforeRefusals);
        } finally {
          fs.writeFileSync(f.current, stateBytes);
        }
        let revokedDuringHostRead = false;
        afterInstallationRead = () => {
          afterInstallationRead = undefined;
          revokedDuringHostRead = true;
          fs.writeFileSync(f.current, JSON.stringify(withoutLink));
        };
        try {
          const interrupted = await web(projectListPath, {
            headers: { cookie: adminSession },
          });
          assert.equal(revokedDuringHostRead, true);
          assert.equal(interrupted.status, 401);
          assert.deepEqual(await interrupted.json(), {
            error: "login_required",
          });
          assert.equal(hostReads, beforeRefusals + 1);
        } finally {
          afterInstallationRead = undefined;
          fs.writeFileSync(f.current, stateBytes);
        }

        const previousRead = canReadGitHostConnected;
        try {
          canReadGitHostConnected = false;
          const denied = await workbenchView(null);
          assert.equal(denied.status, 200);
          const closed = await denied.json();
          assert.equal(closed.mode, "shared");
          assert.equal(Object.hasOwn(closed, "portfolio"), false);
          const deniedProjects = await web("/api/projects?limit=20", {
            headers: { cookie: adminSession },
          });
          assert.equal(deniedProjects.status, 200);
          assert.deepEqual((await deniedProjects.json()).projects, []);
          assert.equal(
            (await web("/api/session", { headers: { cookie: adminCookie } }))
              .status,
            200,
          );
        } finally {
          canReadGitHostConnected = previousRead;
        }
        const beforeLocalRefusals = hostReads;
        const localView = await workbenchView(
          unconfiguredTarget.id,
          invitedCookie,
        );
        assert.equal(localView.status, 403);
        assert.deepEqual(await localView.json(), {
          error: "git_host_link_required",
        });
        const localSelection = `/api/repositories/${unconfiguredTarget.id}/ai-selection`;
        const unlinkedSelection = await web(localSelection, {
          headers: { cookie: invitedCookie },
        });
        assert.equal(unlinkedSelection.status, 403);
        assert.deepEqual(await unlinkedSelection.json(), {
          error: "git_host_link_required",
        });
        assert.equal(
          (await web(localSelection, { headers: { cookie: adminCookie } }))
            .status,
          403,
        );
        assert.equal(hostReads, beforeLocalRefusals);
        const now = Date.now;
        let expired = false;
        const clock = t.mock.method(
          Date,
          "now",
          () => now() + (expired ? 24 * 60 * 60_000 : 0),
        );
        const openFile = fs.openSync;
        let manifestReads = 0;
        const boundary = t.mock.method(
          fs,
          "openSync",
          (...args: Parameters<typeof openFile>) => {
            const fd = openFile(...args);
            if (
              args[0] ===
                path.join(
                  candidate.target,
                  ".crdd/config/repository-manifest.json",
                ) &&
              ++manifestReads === 2
            )
              expired = true;
            return fd;
          },
        );
        try {
          const outdated = await workbenchView(candidate.id, adminCookie);
          assert.equal(manifestReads, 2);
          assert.equal(outdated.status, 401);
          assert.deepEqual(await outdated.json(), {
            error: "login_required",
          });
        } finally {
          boundary.mock.restore();
          clock.mock.restore();
        }
      },
    );
    setRemote("https://github.com/team/other.git");
    assert.equal(
      (await web(detail, { headers: { cookie: adminSession } })).status,
      503,
    );
    setRemote(correctRemote);

    // 同じディレクトリでも、本文読取り中にローカルの接続先が変われば応答しない。
    const openSync = fs.openSync;
    let changedWhileReading = false;
    let contextReads = 0;
    const contextRead = (file: unknown) => {
      if (file !== path.join(candidate.target, "PROJECT_CONTEXT.md")) return;
      contextReads++;
      if (!changedWhileReading) {
        changedWhileReading = true;
        setRemote("https://github.com/team/other.git");
      }
    };
    const replaceOrigin = t.mock.method(
      fs,
      "openSync",
      (
        file: Parameters<typeof openSync>[0],
        flags?: Parameters<typeof openSync>[1],
        mode?: Parameters<typeof openSync>[2],
      ) => {
        const fd = openSync(file, flags ?? "r", mode);
        contextRead(file);
        return fd;
      },
    );
    syncBuiltinESMExports();
    try {
      assert.equal(
        (await web(detail, { headers: { cookie: adminSession } })).status,
        503,
      );
      assert.equal(changedWhileReading, true);
      setRemote(correctRemote);
      changedWhileReading = false;
      contextReads = 0;
      const rejectedView = await workbenchView(candidate.id);
      assert.equal(rejectedView.status, 503);
      assert.deepEqual(await rejectedView.json(), {
        error: "project_context_unavailable",
      });
      assert.equal(changedWhileReading, true);
      assert.equal(contextReads, 1);
    } finally {
      replaceOrigin.mock.restore();
      syncBuiltinESMExports();
      setRemote(correctRemote);
    }

    let changedUnrelatedSetting = false;
    const changeUnrelatedSetting = t.mock.method(
      fs,
      "openSync",
      (...args: Parameters<typeof openSync>) => {
        const descriptor = openSync(...args);
        if (
          !changedUnrelatedSetting &&
          args[0] === path.join(candidate.target, "PROJECT_CONTEXT.md")
        ) {
          changedUnrelatedSetting = true;
          childProcess.execFileSync(
            "git",
            ["config", "--local", "crdd.origin-observation-fixture", "test"],
            {
              env: fixtureGitEnv(candidate.target, "config"),
              cwd: candidate.target,
              windowsHide: true,
            },
          );
        }
        return descriptor;
      },
    );
    syncBuiltinESMExports();
    try {
      const unchangedOrigin = await workbenchView(candidate.id);
      assert.equal(changedUnrelatedSetting, true);
      assert.equal(unchangedOrigin.status, 200);
      assert.equal(
        (await unchangedOrigin.json()).sources[0]?.repositoryId,
        candidate.id,
      );
    } finally {
      changeUnrelatedSetting.mock.restore();
      syncBuiltinESMExports();
      if (changedUnrelatedSetting)
        childProcess.execFileSync(
          "git",
          ["config", "--local", "--unset", "crdd.origin-observation-fixture"],
          {
            env: fixtureGitEnv(candidate.target, "config"),
            cwd: candidate.target,
            windowsHide: true,
          },
        );
    }

    const hostedRegistration = stateAfter.registeredRepositories.find(
      ({ repositoryId }) => repositoryId === candidate.id,
    );
    assert.ok(hostedRegistration);
    const readFixtureAccess = (): AccessManagementState =>
      JSON.parse(fs.readFileSync(f.current, "utf8"));
    const removeGitHostConnectedRegistration = () => {
      const login = readAccount(f.root, {
        issuer: googleIssuer,
        subject: "google-admin",
      });
      if (login.status !== "completed") assert.fail("fixture admin not linked");
      return unregisterRepository(
        f.root,
        {
          kind: "account",
          userId: login.account.userId,
          accountBindingId: login.account.accountBindingId,
          expiresAt: Date.now() + 60_000,
        },
        readFixtureAccess().revision,
        randomUUID(),
        candidate.id,
      );
    };
    const restoreGitHostConnectedRegistration = () => {
      const state = readFixtureAccess();
      assert.equal(
        state.registeredRepositories.some(
          ({ repositoryId }) => repositoryId === candidate.id,
        ),
        false,
      );
      state.registeredRepositories.push(hostedRegistration);
      state.revision++;
      state.operationId = randomUUID();
      fs.writeFileSync(f.current, JSON.stringify(state));
    };
    await t.test(
      "活動APIはReaderの準備中に登録または接続先が変わると読取りを開始しない",
      async () => {
        for (const mutation of ["registration", "origin"] as const) {
          let changed = false;
          let activityReads = 0;
          const key = `overview-activity-fixture-${randomUUID()}`;
          const fixture = `export const getAiHistory = globalThis[${JSON.stringify(key)}]; export const listAiHistory = getAiHistory;`;
          Reflect.set(globalThis, key, () => {
            activityReads++;
            throw new Error("unexpected_activity_reader");
          });
          const hook = registerHooks({
            resolve(specifier, context, next) {
              if (
                specifier === "@qual-lab/crdd-coordinator" &&
                context.parentURL?.endsWith("/src/service/activity.ts")
              ) {
                if (!changed) {
                  if (mutation === "registration")
                    assert.equal(
                      removeGitHostConnectedRegistration().status,
                      "completed",
                    );
                  else setRemote("https://github.com/team/overview-other.git");
                  changed = true;
                }
                return {
                  url: `data:text/javascript,${encodeURIComponent(fixture)}`,
                  shortCircuit: true,
                };
              }
              return next(specifier, context);
            },
          });
          try {
            const overview = await workbenchView(candidate.id);
            assert.equal(overview.status, 200);
            assert.equal(
              Object.hasOwn(await overview.json(), "executionActivity"),
              false,
            );
            assert.equal(
              changed,
              false,
              `${mutation}: overview must not open activity`,
            );
            const response = await web(
              `/api/repositories/${candidate.id}/ai-history`,
              { headers: { cookie: adminSession } },
            );
            assert.equal(changed, true, mutation);
            assert.equal(response.status, 503, mutation);
            assert.equal(activityReads, 0, mutation);
          } finally {
            hook.deregister();
            Reflect.deleteProperty(globalThis, key);
            if (changed) {
              if (mutation === "registration")
                restoreGitHostConnectedRegistration();
              else setRemote(correctRemote);
            }
          }
        }
      },
    );
    afterInstallationRead = () => {
      afterInstallationRead = undefined;
      assert.equal(removeGitHostConnectedRegistration().status, "completed");
    };
    const beforeInterruptedRead = hostReads;
    assert.equal(
      (await web(detail, { headers: { cookie: adminSession } })).status,
      503,
    );
    assert.equal(hostReads - beforeInterruptedRead, 1);
    restoreGitHostConnectedRegistration();

    let readsBeforeRevocation = 0;
    const revokeWhileProjectReads = t.mock.method(
      fs,
      "openSync",
      (...args: Parameters<typeof openSync>) => {
        const fd = openSync(...args);
        if (
          args[0] === path.join(candidate.target, "PROJECT_CONTEXT.md") &&
          ++readsBeforeRevocation === 1
        )
          assert.equal(
            removeGitHostConnectedRegistration().status,
            "completed",
          );
        return fd;
      },
    );
    try {
      const noLongerAllowed = await web(
        `/api/projects?repositoryId=${candidate.id}&limit=20`,
        { headers: { cookie: adminSession } },
      );
      assert.equal(noLongerAllowed.status, 503);
      assert.deepEqual(await noLongerAllowed.json(), {
        error: "project_context_unavailable",
      });
      assert.equal(readsBeforeRevocation, 1);
    } finally {
      revokeWhileProjectReads.mock.restore();
      if (readsBeforeRevocation > 0) restoreGitHostConnectedRegistration();
    }

    // 文脈本文を開いた後に登録を解除しても、本文を公開しない。
    const readFileAsync = fs.promises.readFile;
    const lstatAsync = fs.promises.lstat;
    const ownerDocument = path.join(
      candidate.target,
      "99_Roadmap",
      "01_Roadmap.md",
    );
    let revokedAfterAsyncRead = false;
    let ownerObservations = 0;
    const revokeAfterRead = t.mock.method(
      fs,
      "openSync",
      (...args: Parameters<typeof openSync>) => {
        const value = openSync(...args);
        if (
          args[0] === path.join(candidate.target, "PROJECT_CONTEXT.md") &&
          !revokedAfterAsyncRead
        ) {
          revokedAfterAsyncRead = true;
          assert.equal(
            removeGitHostConnectedRegistration().status,
            "completed",
          );
        }
        return value;
      },
    );
    const observeOwner = t.mock.method(
      fs.promises,
      "lstat",
      (...args: Parameters<typeof lstatAsync>) => {
        if (args[0] === ownerDocument) ownerObservations++;
        return lstatAsync(...args);
      },
    );
    syncBuiltinESMExports();
    try {
      const denied = await workbenchView(candidate.id);
      assert.equal(denied.status, 503);
      assert.deepEqual(await denied.json(), {
        error: "project_context_unavailable",
      });
      assert.equal(revokedAfterAsyncRead, true);
      assert.equal(ownerObservations, 0);
    } finally {
      revokeAfterRead.mock.restore();
      observeOwner.mock.restore();
      syncBuiltinESMExports();
      restoreGitHostConnectedRegistration();
    }

    await t.test(
      "文脈は記録を列挙せず、成果物の観測中に接続先が変わると公開しない",
      async () => {
        const topics = path.join(candidate.target, "22_Topics");
        const topic = path.join(topics, "TOPIC-000042", "topic.md");
        fs.mkdirSync(path.dirname(topic), { recursive: true });
        fs.writeFileSync(topic, topicMarkdown());
        const ownerFiles = [
          ownerDocument,
          path.join(candidate.target, "99_Roadmap", "03_Releases.md"),
          path.join(candidate.target, "07_Quality", "01_Quality_Center.md"),
        ];
        const ownerBaseline = ownerFiles.map((file) =>
          fs.existsSync(file) ? fs.readFileSync(file) : null,
        );
        for (const file of ownerFiles) {
          fs.mkdirSync(path.dirname(file), { recursive: true });
          fs.writeFileSync(file, "# 合成の成果物\n");
        }
        try {
          for (const stage of ["records", "owner"] as const) {
            const readDirectory = fs.promises.readdir;
            const stat = fs.promises.stat;
            const open = fs.promises.open;
            let changed = false;
            let topicReads = 0;
            let ownerReads = 0;
            const restore = [
              t.mock.method(
                fs.promises,
                "readdir",
                async (...args: Parameters<typeof readDirectory>) => {
                  const listing = await readDirectory(...args);
                  if (stage === "records" && args[0] === topics && !changed) {
                    assert.equal(
                      removeGitHostConnectedRegistration().status,
                      "completed",
                    );
                    changed = true;
                  }
                  return listing;
                },
              ),
              t.mock.method(
                fs.promises,
                "stat",
                async (...args: Parameters<typeof stat>) => {
                  const observed = await stat(...args);
                  if (
                    stage === "owner" &&
                    args[0] === ownerDocument &&
                    !changed
                  ) {
                    setRemote("https://github.com/team/overview-other.git");
                    changed = true;
                  }
                  return observed;
                },
              ),
              t.mock.method(
                fs.promises,
                "readFile",
                (...args: Parameters<typeof readFileAsync>) => {
                  if (args[0] === topic) topicReads++;
                  return readFileAsync(...args);
                },
              ),
              t.mock.method(
                fs.promises,
                "open",
                (...args: Parameters<typeof open>) => {
                  if (ownerFiles.some((file) => args[0] === file)) ownerReads++;
                  return open(...args);
                },
              ),
            ];
            syncBuiltinESMExports();
            try {
              const denied: Response =
                stage === "records"
                  ? await workbenchView(candidate.id)
                  : await web(
                      `/api/repositories/${candidate.id}/artifacts?${new URLSearchParams({ path: "99_Roadmap/01_Roadmap.md" })}`,
                      { headers: { cookie: adminSession } },
                    );
              if (stage === "records") {
                assert.equal(changed, false);
                assert.equal(denied.status, 200);
                assert.equal(topicReads, 0);
                await denied.json();
              } else {
                assert.equal(changed, true, stage);
                assert.equal(denied.status, 403, stage);
                assert.deepEqual(await denied.json(), {
                  error: "artifact_access_unavailable",
                });
                assert.ok(
                  ownerReads > 0,
                  "認可済みで始まった観測を正対照とする",
                );
              }
            } finally {
              for (const mock of restore) mock.mock.restore();
              syncBuiltinESMExports();
              if (changed) {
                if (stage === "records") restoreGitHostConnectedRegistration();
                else setRemote(correctRemote);
              }
            }
          }
        } finally {
          fs.unlinkSync(topic);
          ownerFiles.forEach((file, index) => {
            const previous = ownerBaseline[index];
            if (previous) fs.writeFileSync(file, previous);
            else fs.unlinkSync(file);
          });
        }
      },
    );

    const origin = new URL(server.baseUrl);
    const mcpConfig = await oidc.discovery(
      origin,
      "startup-fixture",
      undefined,
      oidc.None(),
      { execute: [oidc.allowInsecureRequests] },
    );
    const consentMcp = async (cookie: string, linked = true) => {
      const verifier = oidc.randomPKCECodeVerifier();
      const state = oidc.randomState();
      const resource = new URL("/mcp", origin).href;
      let next = oidc.buildAuthorizationUrl(mcpConfig, {
        redirect_uri: "http://127.0.0.1:17888/callback",
        scope: mcpScope,
        resource,
        state,
        code_challenge: await oidc.calculatePKCECodeChallenge(verifier),
        code_challenge_method: "S256",
      });
      const cookies = new Map([["crdd-client-session", cookie]]);
      let consented = false;
      for (let hop = 0; next.origin === origin.origin && hop < 12; hop++) {
        const headers = { cookie: [...cookies.values()].join("; ") };
        let response = await web(next.href, { headers });
        if (response.status === 200) {
          const page = await response.text();
          if (linked)
            assert.match(page, /閲覧・変更にGitホスト側の権限も必要/u);
          else assert.match(page, /MCP 接続の確認/u);
          const confirmation =
            /name="confirmation" value="([A-Za-z0-9_-]{43})"/u.exec(page)?.[1];
          assert.ok(confirmation);
          response = await web(next.href, {
            method: "POST",
            headers: { ...headers, origin: origin.origin },
            body: new URLSearchParams({ action: "allow", confirmation }),
          });
          consented = true;
        }
        for (const header of response.headers.getSetCookie()) {
          const pair = header.split(";")[0];
          if (pair) cookies.set(pair.split("=")[0] ?? "", pair);
        }
        const location = response.headers.get("location");
        assert.ok(location, String(response.status));
        next = new URL(location, origin);
      }
      assert.ok(consented);
      assert.equal(next.origin, "http://127.0.0.1:17888");
      const { access_token } = await oidc.authorizationCodeGrant(
        mcpConfig,
        next,
        { expectedState: state, pkceCodeVerifier: verifier },
        { resource },
      );
      return access_token;
    };
    const mcpToken = await consentMcp(adminCookie);
    await t.test(
      "未連携の共有MCPは対象によらず同じTool失敗を返す",
      async () => {
        const unlinked = await consentMcp(invitedCookie, false);
        const before = hostReads;
        for (const repositoryId of [
          candidate.id,
          "repository.unregistered",
          "repository.absent",
        ]) {
          for (const [tool, args] of [
            ["crdd.get_workspace", { workspaceId: "direct" }],
            [
              "crdd.stage_workspace_files",
              { workspaceId: "direct", path: "source.txt" },
            ],
            [
              "crdd.commit_workspace",
              { workspaceId: "direct", message: "fixture" },
            ],
            [
              "crdd.push_workspace",
              { workspaceId: "direct", revisionIdentity: "a".repeat(40) },
            ],
          ] as const) {
            const response = await call(server.baseUrl, unlinked, tool, {
              repositoryId,
              ...args,
            });
            assert.equal(response.status, 200);
            const payload = await response.json();
            assert.equal(payload.result?.isError, true);
            assert.deepEqual(payload.result?.structuredContent, {
              status: "blocked",
              reason: "git_host_link_required",
            });
          }
        }
        assert.equal(hostReads, before);
      },
    );
    const beforeMcpAdmission = mcpIntrospections;
    const currentMcpActor = await call(
      server.baseUrl,
      mcpToken,
      MCP_CURRENT_ACCESS_TOOL,
      {},
    );
    assert.equal(currentMcpActor.status, 200);
    assert.equal(
      (await currentMcpActor.json()).result.structuredContent.user.userId,
      administrator.userId,
    );
    assert.equal(mcpIntrospections, beforeMcpAdmission + 1);
    const mcpActivity = await call(
      server.baseUrl,
      mcpToken,
      aiHistoryOperations.list.tool,
      {
        repositoryId: candidate.id,
        limit: 1,
      },
    );
    assert.equal(mcpActivity.status, 200);
    assert.deepEqual(
      await httpActivity.json(),
      (await mcpActivity.json()).result.structuredContent,
    );
    await t.test(
      "共有の版一覧・個別取得はRESTとMCPで同じ読取り権限を使う",
      async () => {
        const previous = fs.existsSync(ownerDocument)
          ? fs.readFileSync(ownerDocument)
          : null;
        const releaseDocument = path.join(
          path.dirname(ownerDocument),
          "03_Releases.md",
        );
        const previousRelease = fs.existsSync(releaseDocument)
          ? fs.readFileSync(releaseDocument)
          : null;
        const roadmap = (current?: string) =>
          [
            "# 試験用ロードマップ",
            "",
            "## 2. 版ごとにできるようになること",
            "",
            ...(current ? [`現在のマイルストーン: ${current}`, ""] : []),
            "| 版 | 利用者ができるようになること | 成立させる基盤 | この版では行わないこと |",
            "| --- | --- | --- | --- |",
            "| v0.22.0 | 版を照会できる | 読取り | 保存 |",
            "| Phase1 | フェーズを照会できる | 読取り | 保存 |",
          ].join("\n");
        const find = (suffix: string) =>
          web(`/api/repositories/${candidate.id}/milestones${suffix}`, {
            headers: { cookie: adminSession },
          });
        const invoke = async (
          name: string,
          input: Record<string, unknown> = {},
        ) =>
          (
            await (
              await call(server.baseUrl, mcpToken, name, {
                repositoryId: candidate.id,
                ...input,
              })
            ).json()
          ).result;
        const readAllowed = canReadGitHostConnected;
        try {
          fs.mkdirSync(path.dirname(ownerDocument), { recursive: true });
          fs.writeFileSync(ownerDocument, roadmap("Phase1"));
          fs.copyFileSync(
            path.resolve(
              import.meta.dirname,
              "../../../../99_Roadmap/03_Releases.md",
            ),
            releaseDocument,
          );
          for (const [suffix, name, input] of [
            ["", "crdd.list_milestones", {}],
            ["/v0.22.0", "crdd.get_milestone", { milestoneId: "v0.22.0" }],
            ["/current", "crdd.get_milestone", { milestoneId: "current" }],
            ["/Phase1", "crdd.get_milestone", { milestoneId: "Phase1" }],
          ] as const) {
            const http = await find(suffix);
            assert.equal(http.status, 200);
            const result = await invoke(name, input);
            assert.equal(result.isError, false);
            const body = await http.json();
            assert.deepEqual(result.structuredContent, body);
            if (suffix === "/current" || suffix === "/Phase1") {
              assert.equal(body.milestone.milestoneId, "Phase1");
              // currentの指定では対象が常に現在の版のため、stateを返さない。
              assert.equal(
                body.state,
                suffix === "/current" ? undefined : "current",
              );
              assert.equal(body.releasePlan, null);
            } else if (suffix === "/v0.22.0") {
              assert.notEqual(body.state, "current");
            }
          }
          const withoutMilestones = fs.readFileSync(
            path.resolve(
              import.meta.dirname,
              "../../../../template/99_Roadmap/01_Roadmap.md",
            ),
            "utf8",
          );
          for (const [document, status, reason] of [
            [roadmap(), 404, "milestone_not_found"],
            [withoutMilestones, 404, "milestone_not_found"],
            [roadmap("Missing"), 503, "milestone_unavailable"],
            [
              `${roadmap("Phase1")}\n\n${roadmap("v0.22.0")}`,
              503,
              "milestone_unavailable",
            ],
          ] as const) {
            fs.writeFileSync(ownerDocument, document);
            const http = await find("/current");
            assert.equal(http.status, status);
            assert.deepEqual(await http.json(), {
              error: "milestone_unavailable",
            });
            const result = await invoke("crdd.get_milestone", {
              milestoneId: "current",
            });
            assert.equal(result.isError, true);
            assert.equal(result.structuredContent.reason, reason);
            if (document === withoutMilestones) {
              const list = await find("");
              const empty: { repositoryId: string; milestones: [] } = {
                repositoryId: candidate.id,
                milestones: [],
              };
              assert.equal(list.status, 200);
              assert.deepEqual(await list.json(), empty);
              assert.deepEqual(
                (await invoke("crdd.list_milestones")).structuredContent,
                empty,
              );
            }
          }
          fs.writeFileSync(ownerDocument, roadmap("Phase1"));
          canReadGitHostConnected = false;
          const denied = await find("");
          assert.equal(denied.status, 403);
          await denied.body?.cancel();
          const deniedTool = await invoke("crdd.list_milestones");
          assert.equal(deniedTool.isError, true);
          assert.deepEqual(deniedTool.structuredContent, {
            status: "blocked",
            reason: "not_authorized",
          });
        } finally {
          canReadGitHostConnected = readAllowed;
          if (previous === null) fs.rmSync(ownerDocument, { force: true });
          else fs.writeFileSync(ownerDocument, previous);
          if (previousRelease === null)
            fs.rmSync(releaseDocument, { force: true });
          else fs.writeFileSync(releaseDocument, previousRelease);
        }
      },
    );
    // 管理一覧はHTTPのまま。本人照会の非秘密部分だけをMCPと共用する。
    for (const [route, field] of [
      ["/api/access/me", "user"],
      ["/api/users", "users"],
      ["/api/repositories", "repositories"],
    ] as const) {
      const http = await web(route, { headers: { cookie: adminSession } });
      assert.equal(http.status, 200, route);
      const { formToken, management, ...expected } = await http.json();
      assert.match(formToken, /^[A-Za-z0-9_-]{43}$/u);
      assert.equal(expected.status, "completed");
      assert.ok(expected[field]);
      if (route === "/api/access/me") {
        assert.equal(management.openSession, true);
        assert.deepEqual(Object.keys(expected).sort(), [
          "revision",
          "status",
          "user",
        ]);
        const mcp = await call(
          server.baseUrl,
          mcpToken,
          MCP_CURRENT_ACCESS_TOOL,
          {},
        );
        assert.equal(mcp.status, 200);
        assert.deepEqual((await mcp.json()).result.structuredContent, expected);
      }
      if (route === "/api/users") {
        assert.ok(expected.users.length > 0);
        for (const user of expected.users) assert.ok(user.actions);
      }
      if (route === "/api/repositories")
        assert.ok(Array.isArray(expected.repositories));
    }
    const mcpProjects = async () =>
      (
        await (
          await call(
            server.baseUrl,
            mcpToken,
            projectContextOperations.list.tool,
            {},
          )
        ).json()
      ).result.structuredContent.projects;
    assert.deepEqual(await mcpProjects(), (await projects()).projects);
    const mcpDetail = async (args: Record<string, unknown>) =>
      (
        await call(
          server.baseUrl,
          mcpToken,
          projectContextOperations.read.tool,
          args,
        )
      ).json();
    const beforeInvalidDetail = hostReads;
    assert.ok(
      isMcpInvalidArguments(
        await mcpDetail({ projectId: "project.fixture" }),
        projectContextOperations.read.tool,
      ),
    );
    assert.equal(
      (
        await mcpDetail({
          repositoryId: "repository.unknown",
          projectId: "project.fixture",
        })
      ).result.structuredContent.reason,
      "project_context_not_available",
    );
    assert.equal(hostReads, beforeInvalidDetail);
    assert.deepEqual(
      (
        await mcpDetail({
          repositoryId: candidate.id,
          projectId: "project.fixture",
        })
      ).result.structuredContent.project,
      project,
    );
    assert.equal(
      (
        await web(
          detail.replace(/\/context$/u, "/projects/project.fixture/context"),
          {
            headers: { cookie: adminSession },
          },
        )
      ).status,
      404,
    );
    assert.equal(
      createTopicOperations(candidate.target, "project.fixture").create(
        topicMarkdown(),
      ).status,
      "completed",
    );
    assert.equal(
      createMeetingOperations(candidate.target, "project.fixture").create(
        meetingMarkdown(),
      ).status,
      "completed",
    );
    const listRecords = (resource: string, suffix = "") =>
      web(`/api/repositories/${candidate.id}/${resource}${suffix}`, {
        headers: { cookie: adminSession },
      });
    const mcpRecord = async (name: string, args: Record<string, unknown>) =>
      (
        await call(server.baseUrl, mcpToken, `crdd.${name}`, {
          repositoryId: candidate.id,
          ...args,
        })
      ).json();
    for (const [resource, kind, id] of [
      ["topics", "topic", "TOPIC-000042"],
      ["meetings", "meeting", "MTG-000042"],
    ] as const) {
      const recordBase: string = `/api/repositories/${candidate.id}/${resource}`;
      const beforeMixedRecords: number = hostReads;
      const recordRoutes: readonly string[] = [
        recordBase,
        `${recordBase}/${id}`,
      ];
      for (const route of recordRoutes) {
        assert.equal(
          (
            await web(route, {
              headers: { ...oldHeaders, cookie: adminSession },
            })
          ).status,
          403,
        );
      }
      assert.equal(hostReads, beforeMixedRecords);
      const page = await listRecords(resource, "?limit=10");
      assert.equal(page.status, 200);
      assert.deepEqual(
        await page.json(),
        (await mcpRecord(`list_${resource}`, { limit: 10 })).result
          .structuredContent,
      );
      const detail = await listRecords(resource, `/${id}`);
      assert.equal(detail.status, 200);
      const { repositoryId, writable, ...record } = await detail.json();
      assert.equal(repositoryId, candidate.id);
      assert.equal(writable, false);
      assert.equal(record.relationScope, "repository");
      assert.deepEqual(
        record,
        (await mcpRecord(`get_${kind}`, { id })).result.structuredContent,
      );
    }
    {
      const previousUser = canWriteGitHostConnected;
      const previousApp = appCanWriteGitHostConnected;
      try {
        canWriteGitHostConnected = true;
        appCanWriteGitHostConnected = true;
        const writableTopic = await listRecords("topics", "/TOPIC-000042");
        assert.equal(writableTopic.status, 200);
        assert.equal((await writableTopic.json()).writable, true);
      } finally {
        canWriteGitHostConnected = previousUser;
        appCanWriteGitHostConnected = previousApp;
      }
    }
    const local = f.targets[0];
    assert.ok(local);
    assert.equal(
      createTopicOperations(local.target, "project.fixture").create(
        topicMarkdown(),
      ).status,
      "completed",
    );
    const beforeLocalRead = hostReads;
    const localRead = await mcpRecord("get_topic", {
      repositoryId: local.id,
      id: "TOPIC-000042",
    });
    assert.ok(isMcpInvalidArguments(localRead, "crdd.get_topic"));
    assert.equal(hostReads, beforeLocalRead);
    {
      let nonGitHostConnectedReads = 0;
      const open = fs.openSync;
      const observe = t.mock.method(
        fs,
        "openSync",
        (...args: Parameters<typeof open>) => {
          if (
            args[0] ===
            path.join(local.target, ".crdd/config/repository-manifest.json")
          )
            nonGitHostConnectedReads++;
          return open(...args);
        },
      );
      try {
        const activityWithoutTarget = await (
          await call(
            server.baseUrl,
            mcpToken,
            aiHistoryOperations.list.tool,
            {},
          )
        ).json();
        assert.equal(activityWithoutTarget.result.isError, true);
        assert.equal(
          mcpToolErrorText(activityWithoutTarget),
          "Invalid arguments",
        );
        assert.equal(nonGitHostConnectedReads, 0);
      } finally {
        observe.mock.restore();
      }
    }
    assert.equal(hostReads, beforeLocalRead);

    const accountBinding = (
      JSON.parse(fs.readFileSync(f.current, "utf8")) as AccessManagementState
    ).users.find(({ userId }) => userId === administrator.userId)
      ?.accountLinks?.[0]?.accountBindingId;
    assert.ok(accountBinding);
    const outer = new AbortController();
    const sdkTool = new AbortController();
    const resolveTestOAuthSource = createFixtureOAuthResolver(
      f.root,
      async () => ({
        status: "completed",
        subject: `${administrator.userId}:${accountBinding}`,
        expiresAt: Date.now() + 10_000,
      }),
      {
        hasCurrentToken: () => true,
        readGitHost: readFixtureGitHost,
        repositoryScope: f.repositoryScope,
        readGrantHostReference: (_token, _subject, host) =>
          host === "github.com" ? "fixture-reference" : null,
        read: (host) => (host === "github.com" ? "ghu_fixture" : null),
      },
    );
    const oauthSource = await resolveTestOAuthSource(mcpToken, outer.signal);
    assert.ok(oauthSource);
    const beforeSdkCancel = hostReads;
    afterInstallationRead = () => {
      afterInstallationRead = undefined;
      sdkTool.abort();
    };
    const cancelled = await invokeMcpSource(
      oauthSource,
      packet("crdd.list_topics", { repositoryId: candidate.id }),
      outer.signal,
      sdkTool.signal,
    );
    assert.equal(outer.signal.aborted, false);
    assert.equal(sdkTool.signal.aborted, true);
    assert.equal(hostReads - beforeSdkCancel, 1);
    assert.equal(cancelled, null);

    const beforeInvalidRecord = hostReads;
    assert.equal(
      (await listRecords("meetings", "?occurredFrom=invalid")).status,
      400,
    );
    assert.ok(
      isMcpInvalidArguments(
        await mcpRecord("list_meetings", { occurredFrom: "invalid" }),
        "crdd.list_meetings",
      ),
    );
    assert.equal((await listRecords("topics", "/MTG-000042")).status, 400);
    assert.ok(
      isMcpInvalidArguments(
        await mcpRecord("get_topic", { id: "MTG-000042" }),
        "crdd.get_topic",
      ),
    );
    assert.equal(hostReads, beforeInvalidRecord);
    assert.ok(
      isMcpInvalidArguments(
        await mcpRecord("create_topic", { markdown: topicMarkdown() }),
        "crdd.create_topic",
      ),
    );
    const writeRecord = (
      method: string,
      resource: string,
      body?: Record<string, unknown>,
      requestOrigin = origin.origin,
    ) =>
      web(`/api/repositories/${candidate.id}/${resource}`, {
        method,
        headers: {
          cookie: adminSession,
          origin: requestOrigin,
          "x-crdd-action-token": actionToken,
          "content-type": "application/json",
        },
        body: JSON.stringify(body),
      });
    const newTopic = topicMarkdown().replaceAll("TOPIC-000042", "TOPIC-000043");
    const storedTopic = createTopicOperations(
      candidate.target,
      "project.fixture",
    );
    assert.equal(
      (await writeRecord("POST", "topics", { markdown: newTopic })).status,
      404,
    );
    appCanWriteGitHostConnected = true;
    assert.equal(
      (await writeRecord("POST", "topics", { markdown: newTopic })).status,
      404,
    );
    canWriteGitHostConnected = true;
    canWriteGitHostConnected = false;
    const beforeReadOnlyWrite = hostReads;
    assert.equal(
      (await writeRecord("POST", "topics", { markdown: newTopic })).status,
      404,
    );
    assert.ok(
      isMcpInvalidArguments(
        await mcpRecord("create_topic", { markdown: newTopic }),
        "crdd.create_topic",
      ),
    );
    assert.equal(hostReads - beforeReadOnlyWrite, 4);
    assert.equal(storedTopic.get("TOPIC-000043"), null);
    canWriteGitHostConnected = true;
    const beforeWrongOrigin = hostReads;
    assert.equal(
      (
        await writeRecord(
          "POST",
          "topics",
          { markdown: newTopic },
          "https://unrelated.example",
        )
      ).status,
      403,
    );
    assert.equal(hostReads, beforeWrongOrigin);
    assert.equal(
      (await writeRecord("POST", "topics", { markdown: newTopic })).status,
      201,
    );
    const update = {
      markdown: topicMarkdown(2, "project.fixture", "waiting").replaceAll(
        "TOPIC-000042",
        "TOPIC-000043",
      ),
    };
    const [httpUpdate, mcpUpdate] = await Promise.all([
      writeRecord("PATCH", "topics/TOPIC-000043", update),
      mcpRecord("update_topic", { id: "TOPIC-000043", ...update }),
    ]);
    assert.equal(httpUpdate.status, 200);
    assert.equal(
      Number(httpUpdate.status === 200) +
        Number(mcpUpdate.result.structuredContent.status === "completed"),
      2,
    );
    assert.equal(storedTopic.get("TOPIC-000043")?.revision, 3);
    const change = path.join(
      candidate.target,
      "99_Roadmap",
      "Changes",
      "CHG-000042",
    );
    fs.mkdirSync(change, { recursive: true });
    fs.writeFileSync(path.join(change, "change.md"), "# 試験用変更\n");
    const promoted = await writeRecord("POST", "topics/TOPIC-000043/promote", {
      changeId: "CHG-000042",
      reason: "確認済み",
      remainingResponsibility: "なし",
    });
    assert.equal(promoted.status, 200);
    assert.equal((await promoted.json()).reason, "topic_promoted");
    const newMeeting = meetingMarkdown().replaceAll("MTG-000042", "MTG-000043");
    assert.equal(
      (await mcpRecord("create_meeting", { markdown: newMeeting })).result
        .structuredContent.reason,
      "record_created",
    );
    const treated = await writeRecord(
      "POST",
      "meetings/MTG-000043/outcomes/OUT-001/treat",
      {
        disposition: "completed",
        owner: "PM",
        reviewTrigger: "確認済み",
        targetKind: "none",
        targetReference: "N/A: 移管なし",
        treatment: "対応済み",
        completionCondition: "完了",
        result: "確認済み",
        closeMeeting: true,
      },
    );
    assert.equal(treated.status, 200);
    assert.equal(
      (await writeRecord("DELETE", "meetings/MTG-000043", {})).status,
      400,
    );
    assert.equal(
      (await writeRecord("DELETE", "meetings/MTG-000043")).status,
      200,
    );

    // ローカル確定の前後で権限を外し、無保存と公開不能を分ける。
    const beforeFile = topicMarkdown().replaceAll(
      "TOPIC-000042",
      "TOPIC-000044",
    );
    const stagedFile = topicMarkdown().replaceAll(
      "TOPIC-000042",
      "TOPIC-000046",
    );
    const afterFile = topicMarkdown().replaceAll(
      "TOPIC-000042",
      "TOPIC-000045",
    );
    const originalRename = fs.renameSync;
    const recordManifest = path.join(
      candidate.target,
      ".crdd",
      "config",
      "repository-manifest.json",
    );
    const originalRecordManifest = fs.readFileSync(recordManifest, "utf8");
    for (const [id, markdown, stage, changed] of [
      ["TOPIC-000044", beforeFile, "before", "registration"],
      ["TOPIC-000046", stagedFile, "staged", "registration"],
      ["TOPIC-000045", afterFile, "after", "registration"],
      [
        "TOPIC-000047",
        topicMarkdown().replaceAll("TOPIC-000042", "TOPIC-000047"),
        "staged",
        "manifest",
      ],
      [
        "TOPIC-000048",
        topicMarkdown().replaceAll("TOPIC-000042", "TOPIC-000048"),
        "after",
        "manifest",
      ],
      [
        "TOPIC-000049",
        topicMarkdown().replaceAll("TOPIC-000042", "TOPIC-000049"),
        "after",
        "binding",
      ],
    ] as const) {
      const destination = path.join(
        candidate.target,
        "22_Topics",
        id,
        "topic.md",
      );
      // 確定前は一時ファイルのopen、確定後は正式ファイルのrenameを観測する。
      const originalOpen = fs.openSync;
      const originalWrite = fs.writeFileSync;
      const beforeBinding =
        changed === "binding" ? fs.readFileSync(f.current) : null;
      const changeTarget = () => {
        if (changed === "registration")
          assert.equal(
            removeGitHostConnectedRegistration().status,
            "completed",
          );
        else if (beforeBinding) {
          const state = JSON.parse(
            beforeBinding.toString("utf8"),
          ) as AccessManagementState;
          const user = state.users.find(
            ({ userId }) => userId === administrator.userId,
          );
          assert.ok(user?.accountLinks?.length);
          delete user.accountLinks;
          state.revision++;
          state.operationId = randomUUID();
          originalWrite(f.current, JSON.stringify(state));
        } else
          originalWrite(
            recordManifest,
            JSON.stringify({
              ...JSON.parse(originalRecordManifest),
              projectId: "project.changed",
            }),
          );
      };
      let temporaryDescriptor: number | undefined;
      let bodyWrites = 0;
      const openMock = t.mock.method(
        fs,
        "openSync",
        (...args: Parameters<typeof originalOpen>) => {
          const [file] = args;
          const fd = originalOpen(...args);
          if (
            typeof file === "string" &&
            path.dirname(file) === path.dirname(destination) &&
            file.endsWith(".tmp")
          ) {
            temporaryDescriptor = fd;
            if (stage === "before") changeTarget();
          }
          return fd;
        },
      );
      const writeMock = t.mock.method(
        fs,
        "writeFileSync",
        (...args: Parameters<typeof originalWrite>) => {
          originalWrite(...args);
          if (args[0] === temporaryDescriptor && args[1] === markdown) {
            bodyWrites++;
            if (stage === "staged") changeTarget();
          }
        },
      );
      const renameMock = t.mock.method(
        fs,
        "renameSync",
        (...args: Parameters<typeof originalRename>) => {
          const [, target] = args;
          originalRename(...args);
          if (stage === "after" && target === destination) changeTarget();
        },
      );
      syncBuiltinESMExports();
      try {
        const response = await writeRecord("POST", "topics", { markdown });
        assert.equal(response.status, 503);
        assert.equal(fs.existsSync(destination), stage === "after");
        assert.equal(bodyWrites, stage === "before" ? 0 : 1);
        assert.equal(
          fs
            .readdirSync(path.dirname(destination))
            .some((entry) => entry.endsWith(".tmp")),
          false,
        );
        assert.deepEqual(
          await response.json(),
          stage !== "after"
            ? { error: "record_unavailable" }
            : {
                error: "record_write_unconfirmed",
                details: {
                  status: "unavailable",
                  reason: "record_publication_unconfirmed",
                  effectState: "unknown",
                },
              },
        );
        if (changed === "binding") {
          assert.equal(fs.readFileSync(destination, "utf8"), markdown);
          const beforeRevokedRead: number = hostReads;
          const rejected = await listRecords("topics", `/${id}`);
          assert.equal(rejected.status, 404);
          assert.deepEqual(await rejected.json(), {
            error: "record_unavailable",
          });
          assert.equal(hostReads, beforeRevokedRead);
        }
      } finally {
        openMock.mock.restore();
        renameMock.mock.restore();
        writeMock.mock.restore();
        syncBuiltinESMExports();
        if (changed === "manifest")
          originalWrite(recordManifest, originalRecordManifest);
        if (beforeBinding) originalWrite(f.current, beforeBinding);
      }
      if (changed === "registration") restoreGitHostConnectedRegistration();
    }
    canReadGitHostConnected = false;
    assert.deepEqual((await projects()).projects, []);
    assert.deepEqual(await mcpProjects(), []);
    assert.equal((await listRecords("topics")).status, 404);
    assert.ok(
      isMcpInvalidArguments(
        await mcpRecord("list_topics", {}),
        "crdd.list_topics",
      ),
    );
    canReadGitHostConnected = true;
    fixtureGit(candidate.target, ["symbolic-ref", "HEAD", "refs/heads/main"]);
    fixtureGit(candidate.target, [
      "config",
      "--local",
      "user.name",
      "Workspace Fixture",
    ]);
    fixtureGit(candidate.target, [
      "config",
      "--local",
      "user.email",
      "fixture@example.invalid",
    ]);
    fs.mkdirSync(path.join(candidate.target, ".git", "info"), {
      recursive: true,
    });
    fs.writeFileSync(
      path.join(candidate.target, ".git", "info", "exclude"),
      "",
    );
    fs.writeFileSync(path.join(candidate.target, ".gitignore"), ".crdd/\n");
    fs.writeFileSync(path.join(candidate.target, "source.txt"), "seed\n");
    fixtureGit(candidate.target, ["add", "."]);
    fixtureGit(candidate.target, ["commit", "-m", "fixture"]);
    const workspaceBase = fixtureGit(candidate.target, ["rev-parse", "HEAD"]);
    await t.test(
      "共有Googleセッションのステージは本人とAppの書込み権限を要求する",
      async (stagingTest) => {
        fixtureGit(candidate.target, [
          "config",
          "--local",
          "protocol.https.allow",
          "never",
        ]);
        const staging = `/api/repositories/${candidate.id}/workspaces/direct/staging`;
        const draft = path.join(candidate.target, "oauth-stage.txt");
        const readIndex = () =>
          fixtureGit(candidate.target, ["diff", "--cached", "--name-only"]);
        const original = readIndex();
        const change = (method: "POST" | "DELETE", cookie?: string) =>
          web(
            method === "DELETE" ? `${staging}?path=oauth-stage.txt` : staging,
            {
              method,
              headers: {
                origin: origin.origin,
                "content-type": "application/json",
                "x-crdd-action-token": actionToken,
                ...(cookie ? { cookie } : {}),
              },
              ...(method === "POST"
                ? { body: JSON.stringify({ path: "oauth-stage.txt" }) }
                : {}),
            },
          );
        fs.writeFileSync(draft, "合成ステージ入力\n");
        try {
          canWriteGitHostConnected = true;
          appCanWriteGitHostConnected = true;
          assert.equal((await change("POST")).status, 401);
          assert.equal(readIndex(), original);
          canWriteGitHostConnected = false;
          assert.equal((await change("POST", adminSession)).status, 404);
          assert.equal(readIndex(), original);
          canWriteGitHostConnected = true;
          appCanWriteGitHostConnected = false;
          assert.equal((await change("POST", adminSession)).status, 404);
          assert.equal(readIndex(), original);
          appCanWriteGitHostConnected = true;
          hostedResponseStatus = 503;
          try {
            const unavailable = await web(staging, {
              method: "POST",
              headers: {
                cookie: adminSession,
                origin: origin.origin,
                "content-type": "application/json",
                "x-crdd-action-token": actionToken,
              },
              body: "{",
            });
            assert.equal(unavailable.status, 503);
            assert.deepEqual(await unavailable.json(), {
              error: "workspace_unavailable",
            });
            assert.equal(readIndex(), original);
          } finally {
            hostedResponseStatus = undefined;
          }
          assert.equal((await change("POST", adminSession)).status, 200);
          assert.equal(readIndex(), "oauth-stage.txt");
          assert.equal((await change("DELETE", adminSession)).status, 200);
          assert.equal(readIndex(), original);
          // Gitの実処置に成功しても、対象Git実体や主体を失った後には成功を公開しない。
          for (const loss of ["git", "account"] as const) {
            const git = path.join(candidate.target, ".git");
            const heldGit = path.join(candidate.target, ".git-fixture-held");
            let restore: (() => void) | undefined;
            let invocations = 0;
            const spawn = childProcess.spawnSync;
            const witness = stagingTest.mock.method(
              childProcess,
              "spawnSync",
              (
                command: string,
                args: readonly string[],
                options: childProcess.SpawnSyncOptions,
              ) => {
                const result = spawn(command, args, options);
                if (
                  typeof command !== "string" ||
                  !/^git(?:\.exe)?$/iu.test(path.basename(command)) ||
                  options.cwd !== candidate.target ||
                  !args.includes("add") ||
                  !args.includes("--pathspec-from-file=-") ||
                  !Buffer.isBuffer(options.input) ||
                  !options.input.equals(Buffer.from("oauth-stage.txt\0"))
                )
                  return result;
                invocations++;
                assert.equal(result.status, 0);
                if (loss === "git") {
                  fs.renameSync(git, heldGit);
                  restore = () => fs.renameSync(heldGit, git);
                } else {
                  const state = JSON.parse(
                    fs.readFileSync(f.current, "utf8"),
                  ) as AccessManagementState;
                  const actor = state.users.find(
                    ({ userId }) => userId === administrator.userId,
                  );
                  assert.ok(actor?.accountLinks?.length);
                  const links = actor.accountLinks;
                  actor.accountLinks = [];
                  state.revision++;
                  state.operationId = randomUUID();
                  fs.writeFileSync(f.current, JSON.stringify(state));
                  restore = () => {
                    actor.accountLinks = links;
                    state.revision++;
                    state.operationId = randomUUID();
                    fs.writeFileSync(f.current, JSON.stringify(state));
                  };
                }
                return result;
              },
            );
            syncBuiltinESMExports();
            try {
              const response = await change("POST", adminSession);
              assert.equal(response.status, 503, loss);
              assert.deepEqual(await response.json(), {
                error: "repository_action_outcome_unconfirmed",
              });
              assert.equal(invocations, 1, loss);
            } finally {
              witness.mock.restore();
              syncBuiltinESMExports();
              restore?.();
            }
            assert.equal(readIndex(), "oauth-stage.txt");
            assert.equal((await change("DELETE", adminSession)).status, 200);
            assert.equal(readIndex(), original);
          }
          assert.equal(
            fixtureGit(candidate.target, ["rev-parse", "HEAD"]),
            workspaceBase,
          );
        } finally {
          if (readIndex() === "oauth-stage.txt")
            fixtureGit(candidate.target, ["reset", "--", "oauth-stage.txt"]);
          fs.unlinkSync(draft);
        }
      },
    );
    await t.test(
      "共有AI選定は現在の管理セッションとGitホスト権限でだけ保存する",
      async (selectionTest) => {
        const route = `/api/repositories/${candidate.id}/ai-selection`;
        const configPath = path.join(
          candidate.target,
          ".crdd",
          "config",
          "ai-selection.json",
        );
        assert.equal(fs.existsSync(configPath), false);
        const read = (cookie: string) => web(route, { headers: { cookie } });
        const canSave = async (cookie: string) => {
          const response = await read(cookie);
          assert.equal(response.status, 200);
          return (await response.json()).canSave;
        };
        const session = await web("/api/session", {
          headers: { cookie: adminCookie },
        });
        assert.equal(session.status, 200);
        const { actionToken } = await session.json();
        const update = (cookie: string, label?: string, target = route) => {
          const config = selectionConfig();
          if (label !== undefined) config.workTypes.coding.label = label;
          return web(target, {
            method: "PUT",
            headers: {
              cookie,
              origin: server.baseUrl,
              "content-type": "application/json",
              "x-crdd-action-token": actionToken,
            },
            body: JSON.stringify({
              config,
            }),
          });
        };
        const previous = [
          canWriteGitHostConnected,
          appCanWriteGitHostConnected,
        ] as const;
        try {
          assert.equal((await read(invitedCookie)).status, 403);
          const before = await read(adminCookie);
          assert.equal(before.status, 200);
          const initial = await before.json();
          assert.equal(initial.selection.status, "missing");
          assert.equal(initial.canSave, false);
          assert.ok(initial.catalog.catalog.models.length);
          canWriteGitHostConnected = appCanWriteGitHostConnected = true;
          assert.equal(await canSave(adminCookie), false);
          assert.equal(await canSave(adminSession), true);
          assert.equal((await update(adminCookie)).status, 403);
          appCanWriteGitHostConnected = false;
          assert.equal(await canSave(adminSession), false);
          const deniedByApp = await update(adminSession);
          assert.equal(deniedByApp.status, 404);
          assert.deepEqual(await deniedByApp.json(), {
            error: "resource_not_found",
          });
          appCanWriteGitHostConnected = true;
          canWriteGitHostConnected = false;
          const deniedByHost = await update(adminSession);
          assert.equal(deniedByHost.status, deniedByApp.status);
          assert.deepEqual(await deniedByHost.json(), {
            error: "resource_not_found",
          });
          const unknownRepository = await update(
            adminSession,
            undefined,
            "/api/repositories/not-registered/ai-selection",
          );
          assert.equal(unknownRepository.status, deniedByHost.status);
          assert.deepEqual(await unknownRepository.json(), {
            error: "resource_not_found",
          });
          assert.equal(fs.existsSync(configPath), false);
          canWriteGitHostConnected = true;
          hostedResponseStatus = 503;
          try {
            const unobservable = await update(adminSession);
            assert.equal(unobservable.status, 503);
            assert.deepEqual(await unobservable.json(), {
              error: "workspace_unavailable",
            });
            assert.equal(fs.existsSync(configPath), false);
          } finally {
            hostedResponseStatus = undefined;
          }
          const published = await update(adminSession);
          assert.equal(published.status, 200);
          const result = await published.json();
          assert.equal(result.status, "saved", JSON.stringify(result));
          assert.deepEqual(
            (await (await read(adminCookie)).json()).selection.snapshot,
            result.snapshot,
          );
          assert.equal(await canSave(adminSession), true);
          const content = fs.readFileSync(configPath);
          const writtenAgain = await update(adminSession);
          assert.equal(writtenAgain.status, 200);
          assert.equal((await writtenAgain.json()).status, "saved");
          assert.deepEqual(fs.readFileSync(configPath), content);
          const mixedCredentials = await web(route, {
            headers: { cookie: adminCookie, authorization: "Bearer fixture" },
          });
          assert.equal(mixedCredentials.status, 403);

          for (const cause of ["role", "account"] as const) {
            let restore: (() => void) | undefined;
            const loseAccess = () => {
              assert.equal(restore, undefined);
              const state = JSON.parse(
                fs.readFileSync(f.current, "utf8"),
              ) as AccessManagementState;
              const owner = state.users.find(
                (user) => user.userId === administrator.userId,
              );
              assert.ok(owner?.accountLinks?.length);
              const { role, accountLinks } = owner;
              const save = () => {
                state.revision++;
                state.operationId = randomUUID();
                fs.writeFileSync(f.current, JSON.stringify(state));
              };
              if (cause === "role") owner.role = "developer";
              else owner.accountLinks = [];
              save();
              restore = () => {
                owner.role = role;
                owner.accountLinks = accountLinks;
                save();
              };
            };
            const restoreAccess = () => {
              restore?.();
              restore = undefined;
            };
            const open = fs.openSync;
            const close = fs.closeSync;
            let descriptor: number | null = null;
            let reads = 0;
            const opened = selectionTest.mock.method(
              fs,
              "openSync",
              (...args: Parameters<typeof open>) => {
                const fd = open(...args);
                if (String(args[0]) === configPath) descriptor = fd;
                return fd;
              },
            );
            const closed = selectionTest.mock.method(
              fs,
              "closeSync",
              (fd: number) => {
                close(fd);
                if (fd !== descriptor) return;
                descriptor = null;
                reads++;
                loseAccess();
              },
            );
            syncBuiltinESMExports();
            try {
              assert.equal((await read(adminCookie)).status, 403, cause);
              assert.equal(reads, 1, cause);
            } finally {
              opened.mock.restore();
              closed.mock.restore();
              syncBuiltinESMExports();
              restoreAccess();
            }

            const label = `保存後に認可喪失-${cause}`;
            const rename = fs.renameSync;
            let publications = 0;
            const renamed = selectionTest.mock.method(
              fs,
              "renameSync",
              (...args: Parameters<typeof rename>) => {
                rename(...args);
                if (String(args[1]) !== configPath) return;
                publications++;
                loseAccess();
              },
            );
            syncBuiltinESMExports();
            try {
              const response = await update(adminSession, label);
              assert.equal(response.status, 503, cause);
              assert.deepEqual(await response.json(), {
                error: "ai_selection_outcome_unconfirmed",
              });
              assert.equal(publications, 1, cause);
            } finally {
              renamed.mock.restore();
              syncBuiltinESMExports();
              restoreAccess();
            }
            const saved = await (await read(adminCookie)).json();
            assert.equal(
              saved.selection.snapshot.config.workTypes.coding.label,
              label,
            );
          }
          const stable = await (await read(adminCookie)).json();
          const validBody = JSON.stringify({
            config: selectionConfig(),
          });
          const writeHeaders = {
            cookie: adminSession,
            origin: server.baseUrl,
            "content-type": "application/json",
            "x-crdd-action-token": actionToken,
          };
          const duplicate = await web(route, {
            method: "PUT",
            headers: writeHeaders,
            body: `${validBody.slice(0, -1)},"config":{}}`,
          });
          assert.equal(duplicate.status, 400);
          assert.deepEqual(
            (await (await read(adminCookie)).json()).selection.snapshot,
            stable.selection.snapshot,
          );
          const open = fs.openSync;
          const unreadable = selectionTest.mock.method(
            fs,
            "openSync",
            (...args: Parameters<typeof open>) => {
              if (String(args[0]) === configPath)
                throw Object.assign(Error("fixture_read_unavailable"), {
                  code: "EACCES",
                });
              return open(...args);
            },
          );
          syncBuiltinESMExports();
          try {
            const result = await read(adminCookie);
            assert.equal(result.status, 503);
            assert.deepEqual(await result.json(), {
              error: "ai_selection_outcome_unconfirmed",
            });
          } finally {
            unreadable.mock.restore();
            syncBuiltinESMExports();
          }
          let client: ReturnType<typeof http.request> | undefined;
          let cutPublications = 0;
          const rename = fs.renameSync;
          let faultPublications = 0;
          const fault = selectionTest.mock.method(
            fs,
            "renameSync",
            (...args: Parameters<typeof rename>) => {
              rename(...args);
              if (String(args[1]) !== configPath) return;
              faultPublications++;
              throw Error("fixture_after_selection_publication");
            },
          );
          syncBuiltinESMExports();
          try {
            const unknown = await update(adminSession, "出版後に例外");
            assert.equal(unknown.status, 503);
            const body = await unknown.json();
            assert.equal(body.error, "ai_selection_outcome_unconfirmed");
            assert.equal(body.details.status, "unknown");
            assert.equal(faultPublications, 1);
          } finally {
            fault.mock.restore();
            syncBuiltinESMExports();
          }
          const recovered = await (await read(adminCookie)).json();
          assert.equal(
            recovered.selection.snapshot.config.workTypes.coding.label,
            "出版後に例外",
          );
          const cutBody = JSON.stringify({
            config: selectionConfig(),
          });
          const cut = selectionTest.mock.method(
            fs,
            "renameSync",
            (...args: Parameters<typeof rename>) => {
              rename(...args);
              if (String(args[1]) !== configPath) return;
              cutPublications++;
              client?.destroy();
            },
          );
          let successfulResponses = 0;
          const end = http.ServerResponse.prototype.end;
          const sent = selectionTest.mock.method(
            http.ServerResponse.prototype,
            "end",
            function (
              this: http.ServerResponse,
              ...args: Parameters<typeof end>
            ) {
              if (
                new URL(this.req.url ?? "/", server.baseUrl).pathname ===
                  route &&
                this.req.method === "PUT" &&
                this.statusCode === 400 &&
                args[0] !== undefined
              )
                successfulResponses++;
              return end.apply(this, args);
            },
          );
          syncBuiltinESMExports();
          try {
            const control = await web(route, {
              method: "PUT",
              headers: writeHeaders,
              body: "{}",
            });
            assert.equal(control.status, 400);
            const body = await control.json();
            assert.equal(body.error, "ai_selection_request_rejected");
            assert.equal(successfulResponses, 1);
            assert.equal(cutPublications, 0);
            successfulResponses = 0;
            let responseObserved = false;
            await new Promise<void>((resolve, reject) => {
              client = http.request(new URL(route, server.baseUrl), {
                method: "PUT",
                agent: false,
                headers: {
                  ...writeHeaders,
                  "content-length": String(Buffer.byteLength(cutBody)),
                },
              });
              client.on("error", () => {});
              client.once("response", (response) => {
                responseObserved = true;
                response.resume();
              });
              client.once("close", resolve);
              client.setTimeout(15_000, () => {
                client?.destroy();
                reject(Error("fixture_selection_cut_timeout"));
              });
              client.end(cutBody);
            });
            assert.equal(responseObserved, false);
            assert.deepEqual(
              (await (await read(adminCookie)).json()).selection.snapshot
                .config,
              selectionConfig(),
            );
            assert.equal(cutPublications, 1);
            assert.equal(successfulResponses, 0);
          } finally {
            client?.destroy();
            cut.mock.restore();
            sent.mock.restore();
            syncBuiltinESMExports();
          }
        } finally {
          [canWriteGitHostConnected, appCanWriteGitHostConnected] = previous;
          fs.rmSync(configPath, { force: true });
        }
      },
    );
    await t.test(
      "共有MCPは本文受信中にログアウトした本人の情報を返さない",
      { timeout: 30_000 },
      async (logoutTest) => {
        let runCookie: string;
        const previousSubject = googleSubject;
        try {
          googleSubject = "google-invitee";
          runCookie = sessionCookie(await login());
        } finally {
          googleSubject = previousSubject;
        }
        const connected = await web("/api/session/git/github", {
          method: "POST",
          headers: { cookie: runCookie, origin: origin.origin },
        });
        assert.equal(connected.status, 303);
        const linkState = new URL(
          connected.headers.get("location") ?? "",
        ).searchParams.get("state");
        assert.ok(linkState);
        const linked = await web(
          `/api/session/git/github/callback?${new URLSearchParams({ state: linkState, code: "synthetic" })}`,
          { headers: { cookie: runCookie } },
        );
        assert.equal(linked.status, 303);
        const runMcpToken = await consentMcp(runCookie);
        const durable = JSON.parse(
          fs.readFileSync(f.current, "utf8"),
        ) as AccessManagementState;
        const user = durable.users.find((entry) =>
          entry.accountLinks?.some((link) => link.subject === "google-invitee"),
        );
        const account = user?.accountLinks?.find(
          (link) => link.subject === "google-invitee",
        );
        const gitHub = account?.gitHubAccounts?.find(
          (link) => link.accountId === "73",
        );
        const registration = durable.registeredRepositories.find(
          (entry) => entry.repositoryId === candidate.id,
        );
        assert.ok(user && account && gitHub && registration);
        assert.doesNotMatch(
          fs.readFileSync(f.current, "utf8"),
          /ghu_fixture|ghs_fixture/u,
        );
        const beforeMonitor = hostReads;
        const beforeRevocation = hostRevocations;
        let onBodyRead!: () => void;
        const enteredBody = new Promise<void>((resolve) => {
          onBodyRead = resolve;
        });
        const prototype = http.IncomingMessage.prototype;
        const iterator = Symbol.asyncIterator;
        const original = Object.getOwnPropertyDescriptor(prototype, iterator);
        const iterate = prototype[Symbol.asyncIterator];
        const requestPacket = packet(MCP_CURRENT_ACCESS_TOOL, {});
        const body = JSON.stringify(requestPacket);
        let waiting: ReturnType<typeof http.request> | undefined;
        const reply = new Promise<string>((resolve, reject) => {
          waiting = http.request(
            new URL("/mcp", server.baseUrl),
            {
              method: "POST",
              agent: false,
              signal: logoutTest.signal,
              headers: {
                authorization: `Bearer ${runMcpToken}`,
                accept: "application/json, text/event-stream",
                "content-type": "application/json",
                "mcp-protocol-version": MCP_COORDINATOR_PROTOCOL_VERSION,
                "mcp-method": "tools/call",
                "mcp-name": MCP_CURRENT_ACCESS_TOOL,
              },
            },
            (response) => {
              let text = "";
              response.setEncoding("utf8");
              response.on("data", (part: string) => {
                text += part;
              });
              response.on("error", reject);
              response.on("end", () => resolve(text));
            },
          );
          waiting.on("error", reject);
          waiting.write(body.slice(0, 1));
        });
        try {
          Object.defineProperty(prototype, iterator, {
            configurable: true,
            value(this: http.IncomingMessage) {
              if (
                this.url === "/mcp" &&
                this.headers["mcp-name"] === MCP_CURRENT_ACCESS_TOOL &&
                this.headers.authorization === `Bearer ${runMcpToken}`
              )
                onBodyRead();
              return iterate.call(this);
            },
          });
          await Promise.race([
            enteredBody,
            reply.then(() => assert.fail("MCP did not wait for the body")),
          ]);
          assert.equal(
            (
              await web("/api/session", {
                method: "DELETE",
                headers: { cookie: runCookie, origin: origin.origin },
              })
            ).status,
            204,
          );
          assert.ok(waiting);
          waiting.end(body.slice(1));
          const withheld = JSON.parse(await reply);
          assert.equal(withheld.id, requestPacket.id);
          assert.deepEqual(withheld.error, {
            code: -32603,
            message: "Authentication unavailable",
          });
          assert.equal(withheld.result, undefined);
        } finally {
          if (original) Object.defineProperty(prototype, iterator, original);
          else Reflect.deleteProperty(prototype, iterator);
          waiting?.destroy();
        }
        assert.equal(hostRevocations, beforeRevocation + 1);
        assert.equal(
          (await call(server.baseUrl, runMcpToken, MCP_CURRENT_ACCESS_TOOL, {}))
            .status,
          401,
        );
        assert.equal(
          hostReads,
          beforeMonitor,
          "ログアウトの再照合にGit資格を使わない",
        );
        const [host] = ConfiguredGitHosts.createHosts(sharedIdentity.gitHosts);
        assert.ok(host);
        const previousPermissions = [
          canWriteGitHostConnected,
          appCanWriteGitHostConnected,
        ] as const;
        [canWriteGitHostConnected, appCanWriteGitHostConnected] = [true, true];
        const opened = openSharedExecutionAccess(
          f.root,
          {
            kind: "shared",
            principalId: user.userId,
            accountBindingId: account.accountBindingId,
            gitHubBindingId: gitHub.gitHubBindingId,
            repositoryBindingId: registration.repositoryBindingId,
            repositoryRegistrationId: registration.repositoryRegistrationId,
          },
          {
            repositoryId: candidate.id,
            directory: registration.repositoryRoot,
          },
          {
            readGitHost: (name) => (name === host.host ? host : undefined),
            repositoryScope: f.repositoryScope,
          },
        );
        try {
          assert.equal(opened.status, "current");
          assert.equal(
            await opened.access.refresh(logoutTest.signal),
            "current",
          );
          assert.equal(
            hostReads,
            beforeMonitor,
            "再起動後の構成から、対話資格を使わず監視する",
          );
        } finally {
          [canWriteGitHostConnected, appCanWriteGitHostConnected] =
            previousPermissions;
        }
      },
    );
    await t.test(
      "権限の観測不能の後でも登録解除を失効として判定する",
      async (bindingTest) => {
        let clientState:
          | "unavailable"
          | { permission: "write"; repositoryName: string } = {
          permission: "write",
          repositoryName: "team/project",
        };
        const link = updateGitHubAccountLink(
          f.root,
          {
            kind: "account",
            userId: administrator.userId,
            accountBindingId: accountBinding,
            expiresAt: Date.now() + 30_000,
          },
          { kind: "link", accountId: "73", reserve: () => true },
          () => true,
        );
        assert.equal(link.status, "completed");
        const current = JSON.parse(
          fs.readFileSync(f.current, "utf8"),
        ) as AccessManagementState;
        const registration = current.registeredRepositories.find(
          (entry) => entry.repositoryId === candidate.id,
        );
        assert.ok(registration);
        const bindingProbe = openSharedExecutionAccess(
          f.root,
          {
            kind: "shared",
            principalId: administrator.userId,
            accountBindingId: accountBinding,
            gitHubBindingId: link.gitHubBindingId,
            repositoryBindingId: registration.repositoryBindingId,
            repositoryRegistrationId: registration.repositoryRegistrationId,
          },
          {
            repositoryId: candidate.id,
            directory: registration.repositoryRoot,
          },
          {
            readGitHost: (name) => {
              const host = readFixtureGitHost(name);
              return (
                host && { ...host, observePermission: async () => clientState }
              );
            },
            repositoryScope: f.repositoryScope,
          },
        );
        assert.equal(bindingProbe.status, "current");
        clientState = "unavailable";
        assert.equal(
          await bindingProbe.access.refresh(bindingTest.signal),
          "unavailable",
        );
        assert.equal(removeGitHostConnectedRegistration().status, "completed");
        try {
          assert.equal(bindingProbe.access.observe(), "revoked");
        } finally {
          restoreGitHostConnectedRegistration();
        }
      },
    );
    const workspaceRepository = `/api/repositories/${candidate.id}`;
    const workspaces = `${workspaceRepository}/workspaces`;
    const listed = await fetch(`${server.baseUrl}/mcp`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${mcpToken}`,
        accept: "application/json, text/event-stream",
        "content-type": "application/json",
        "mcp-protocol-version": MCP_COORDINATOR_PROTOCOL_VERSION,
        "mcp-method": "tools/list",
      },
      body: JSON.stringify({
        ...packet(),
        method: "tools/list",
        params: { _meta: packet().params._meta },
      }),
    });
    assert.equal(listed.status, 200, await listed.clone().text());
    const { tools: workspaceTools } = (await listed.json()).result as {
      tools: {
        name: string;
        description: string;
        annotations?: { readOnlyHint?: boolean; openWorldHint?: boolean };
        inputSchema: { required: readonly string[] };
      }[];
    };
    assert.ok(
      workspaceTools.some(({ name }) => name === "crdd.commit_workspace"),
    );
    const pushTool = workspaceTools.find(
      ({ name }) => name === "crdd.push_workspace",
    );
    assert.ok(pushTool);
    assert.equal(pushTool.annotations?.readOnlyHint, false);
    assert.equal(pushTool.annotations?.openWorldHint, true);
    assert.match(pushTool.description, /本人のGitホスト認証/u);
    assert.deepEqual(pushTool.inputSchema.required, [
      "repositoryId",
      "workspaceId",
      "revisionIdentity",
    ]);
    const beforeWorkspaceCreation = await web(workspaces, {
      headers: { cookie: adminSession },
    });
    assert.equal(beforeWorkspaceCreation.status, 200);
    assert.deepEqual(await beforeWorkspaceCreation.json(), {
      // 保存先を準備する前も、Directだけは作業領域として存在する。
      workspaces: [{ workspaceId: "direct", name: "Direct" }],
      continuation: null,
    });
    const works = path.join(candidate.target, ".crdd", "works");
    assert.equal(fs.existsSync(works), false);
    const wsCall = async (name: string, args: Record<string, unknown>) =>
      (
        await call(server.baseUrl, mcpToken, name, {
          repositoryId: candidate.id,
          ...args,
        })
      ).json();
    const wsWrite = (
      method: string,
      suffix: string,
      args: Record<string, unknown>,
    ) =>
      web(workspaces + suffix, {
        method,
        headers: {
          cookie: adminSession,
          origin: origin.origin,
          "x-crdd-action-token": actionToken,
          "content-type": "application/json",
        },
        body: JSON.stringify(args),
      });
    const workspaceId = randomUUID();
    const createWorkspace = {
      workspaceId,
      baseBranch: fixtureGit(candidate.target, [
        "symbolic-ref",
        "--short",
        "HEAD",
      ]),
      baseCommit: workspaceBase,
      name: "初期名",
      acceptUncommittedChangesExcluded: true,
    };
    const createdWorkspace = await wsWrite("POST", "", createWorkspace);
    assert.equal(createdWorkspace.status, 201, await createdWorkspace.text());
    assert.deepEqual(fs.readdirSync(path.join(works, "objectives")), []);
    const getWorkspace = { workspaceId };
    const workspacePath = `${workspaces}/${workspaceId}`;
    assert.equal(removeGitHostConnectedRegistration().status, "completed");
    const beforeWorkspaceRejection = hostReads;
    const unregisteredWorkspace = await web(workspacePath, {
      headers: { cookie: adminSession },
    });
    assert.equal(unregisteredWorkspace.status, 403);
    assert.deepEqual(await unregisteredWorkspace.json(), {
      error: "execution_definition_unavailable",
    });
    const unavailableWorkspace = await wsCall(
      "crdd.get_workspace",
      getWorkspace,
    );
    assert.equal(unavailableWorkspace.result.isError, true);
    assert.deepEqual(unavailableWorkspace.result.structuredContent, {
      status: "blocked",
      reason: "not_authorized",
    });
    assert.equal(hostReads, beforeWorkspaceRejection);
    restoreGitHostConnectedRegistration();
    const beforeMixedCredentials = hostReads;
    const mixedCredentials = await web(workspacePath, {
      headers: { cookie: adminSession, authorization: `Bearer ${f.token}` },
    });
    assert.equal(mixedCredentials.status, 403);
    assert.deepEqual(await mixedCredentials.json(), {
      error: "request_rejected",
    });
    assert.equal(hostReads, beforeMixedCredentials);
    canWriteGitHostConnected = false;
    const workspaceReadOnly = await web(workspacePath, {
      headers: { cookie: adminSession },
    });
    assert.equal(
      workspaceReadOnly.status,
      200,
      await workspaceReadOnly.clone().text(),
    );
    assert.deepEqual(
      await workspaceReadOnly.json(),
      (await wsCall("crdd.get_workspace", getWorkspace)).result
        .structuredContent,
    );
    await t.test(
      "共有MCPのステージ・コミット・pushは書込み資格を要求し、登録済みIsolationだけに作用する",
      async () => {
        const file = "oauth-isolation-stage.txt";
        const tree = path.join(
          candidate.target,
          ".crdd",
          "workspaces",
          workspaceId,
          "worktree",
        );
        const issue = () =>
          wsCall("crdd.stage_workspace_files", { workspaceId, path: file });
        const commit = () =>
          wsCall("crdd.commit_workspace", {
            workspaceId,
            message: "共有の契約試験",
          });
        const readIndex = (directory: string) =>
          fixtureGit(directory, [
            "diff",
            "--cached",
            "--name-only",
            "--",
            file,
          ]);
        fs.writeFileSync(path.join(tree, file), "isolation\n");
        try {
          const denied = (await issue()).result;
          assert.equal(denied.isError, true);
          assert.equal(denied.structuredContent?.reason, "not_authorized");
          assert.equal(readIndex(tree), "");
          assert.equal(
            (await commit()).result.structuredContent?.reason,
            "not_authorized",
          );
          canWriteGitHostConnected = true;
          const allowed = (await issue()).result;
          assert.equal(allowed.isError, false, JSON.stringify(allowed));
          assert.equal(readIndex(tree), file);
          assert.equal(readIndex(candidate.target), "");
          const response = await web(`${workspacePath}/staging?path=${file}`, {
            method: "DELETE",
            headers: {
              cookie: adminSession,
              origin: origin.origin,
              "x-crdd-action-token": actionToken,
            },
          });
          assert.equal(response.status, 200, await response.text());
          assert.equal(readIndex(tree), "");
          assert.equal((await issue()).result.isError, false);
          const committed = (await commit()).result;
          assert.equal(committed.isError, false, JSON.stringify(committed));
          const head = fixtureGit(tree, ["rev-parse", "HEAD"]);
          assert.equal(committed.structuredContent?.revisionIdentity, head);
          assert.equal(
            fixtureGit(tree, ["log", "-1", "--format=%an <%ae>|%cn <%ce>"]),
            "fixture-user <73+fixture-user@users.noreply.github.com>|fixture-user <73+fixture-user@users.noreply.github.com>",
          );
          assert.equal(readIndex(tree), "");
          assert.equal(
            fixtureGit(tree, ["show", "--format=", "--name-only", "HEAD"]),
            file,
          );
          assert.equal(fs.existsSync(path.join(candidate.target, file)), false);
          const branch = fixtureGit(tree, ["branch", "--show-current"]);
          fixtureGit(tree, ["config", `branch.${branch}.remote`, "origin"]);
          fixtureGit(tree, [
            "config",
            `branch.${branch}.merge`,
            `refs/heads/${branch}`,
          ]);
          const commands: string[] = [];
          const original = childProcess.spawnSync;
          const remoteFixture = t.mock.method(childProcess, "spawnSync", ((
            ...args: Parameters<typeof original>
          ) => {
            const [, argv, options] = args;
            const operation = argv?.find(
              (argument) => argument === "push" || argument === "ls-remote",
            );
            if (!operation) return original(...args);
            commands.push(operation);
            const environment = options?.env;
            assert.equal(environment?.GIT_ALLOW_PROTOCOL, "https");
            assert.ok(
              Object.values(environment ?? {}).includes(
                `Authorization: Basic ${Buffer.from("x-access-token:ghu_fixture").toString("base64")}`,
              ),
            );
            assert.ok(
              argv?.every((argument) => !argument.includes("ghu_fixture")),
            );
            return {
              status: 0,
              signal: null,
              stdout: Buffer.from(
                operation === "ls-remote"
                  ? `${head}\trefs/heads/${branch}\n`
                  : "",
              ),
            };
          }) as typeof original);
          syncBuiltinESMExports();
          try {
            const httpPush = (revisionIdentity: string) =>
              web(`${workspacePath}/push`, {
                method: "POST",
                headers: {
                  cookie: adminSession,
                  origin: origin.origin,
                  "content-type": "application/json",
                  "x-crdd-action-token": actionToken,
                },
                body: JSON.stringify({ revisionIdentity }),
              });
            const wrong = "0".repeat(head.length);
            const rejectedPush = (
              await wsCall("crdd.push_workspace", {
                workspaceId,
                revisionIdentity: wrong,
              })
            ).result;
            assert.equal(rejectedPush.isError, true);
            assert.equal(
              rejectedPush.structuredContent?.reason,
              "publication_revision_changed",
            );
            const rejectedHttpPush = await httpPush(wrong);
            assert.equal(
              rejectedHttpPush.status,
              409,
              await rejectedHttpPush.clone().text(),
            );
            assert.deepEqual(
              (await rejectedHttpPush.json()).details,
              rejectedPush.structuredContent,
            );
            assert.deepEqual(commands, []);
            const pushed = (
              await wsCall("crdd.push_workspace", {
                workspaceId,
                revisionIdentity: head,
              })
            ).result;
            assert.equal(pushed.isError, false, JSON.stringify(pushed));
            assert.deepEqual(commands, ["push", "ls-remote"]);
            const sent = await httpPush(head);
            assert.equal(sent.status, 200, await sent.clone().text());
            assert.deepEqual(await sent.json(), pushed.structuredContent);
            assert.deepEqual(commands, [
              "push",
              "ls-remote",
              "push",
              "ls-remote",
            ]);
            assert.ok(!JSON.stringify(pushed).includes("ghu_fixture"));
          } finally {
            remoteFixture.mock.restore();
            syncBuiltinESMExports();
          }
        } finally {
          canWriteGitHostConnected = false;
          if (readIndex(tree))
            fixtureGit(tree, ["reset", "--quiet", "HEAD", "--", file]);
          fs.unlinkSync(path.join(tree, file));
        }
      },
    );
    canWriteGitHostConnected = true;
    const renamed = await wsWrite("PATCH", `/${workspaceId}`, {
      name: "別名",
    });
    assert.equal(renamed.status, 200);
    const renamedWorkspace = await renamed.json();
    assert.deepEqual(renamedWorkspace, {
      status: "renamed",
      workspace: { workspaceId, name: "別名" },
    });
    const workspaceResponse = await web(`${workspaces}/${workspaceId}`, {
      headers: { cookie: adminSession },
    });
    assert.equal(workspaceResponse.status, 200);
    assert.deepEqual(
      await workspaceResponse.json(),
      (await wsCall("crdd.get_workspace", getWorkspace)).result
        .structuredContent,
    );
    const missingWorkspace = await web(`${workspaces}/${randomUUID()}`, {
      headers: { cookie: adminSession },
    });
    assert.equal(missingWorkspace.status, 404);
    assert.deepEqual(await missingWorkspace.json(), {
      error: "resource_not_found",
    });
    const workspaceRoot = path.join(candidate.target, ".crdd", "workspaces");
    const metadata = path.join(workspaceRoot, workspaceId, "workspace.json");
    const renamedBytes = fs.readFileSync(metadata);
    const manifestFile = path.join(
      candidate.target,
      ".crdd",
      "config",
      "repository-manifest.json",
    );
    const originalManifest = fs.readFileSync(manifestFile, "utf8");
    let manifestChanged = false;
    const openOwnerState = fs.openSync;
    const replaceManifest = t.mock.method(
      fs,
      "openSync",
      (...args: Parameters<typeof openOwnerState>) => {
        const fd = openOwnerState(...args);
        if (!manifestChanged && args[0] === metadata) {
          manifestChanged = true;
          fs.writeFileSync(
            manifestFile,
            originalManifest.replace("project.fixture", "project.other"),
          );
        }
        return fd;
      },
    );
    syncBuiltinESMExports();
    try {
      const rejectedRename = await wsWrite("PATCH", `/${workspaceId}`, {
        name: "反映してはいけない",
      });
      assert.equal(rejectedRename.status, 503);
      assert.equal(manifestChanged, true);
    } finally {
      replaceManifest.mock.restore();
      syncBuiltinESMExports();
      fs.writeFileSync(manifestFile, originalManifest);
    }
    assert.deepEqual(fs.readFileSync(metadata), renamedBytes);
    const afterManifestChange = (
      await wsCall("crdd.get_workspace", getWorkspace)
    ).result.structuredContent;
    assert.deepEqual(afterManifestChange, { workspaceId, name: "別名" });

    const interruptedWorkspaceId = randomUUID();
    const reservation = path.join(workspaceRoot, interruptedWorkspaceId);
    let reservationObserved = false;
    const mkdir = fs.mkdirSync;
    const revokeAfterReservation = t.mock.method(
      fs,
      "mkdirSync",
      (...args: Parameters<typeof mkdir>) => {
        const result = Reflect.apply(mkdir, fs, args);
        if (args[0] === reservation) {
          reservationObserved = true;
          assert.equal(
            removeGitHostConnectedRegistration().status,
            "completed",
          );
        }
        return result;
      },
    );
    try {
      const interrupted = await wsWrite("POST", "", {
        ...createWorkspace,
        workspaceId: interruptedWorkspaceId,
      });
      assert.equal(interrupted.status, 503);
      assert.deepEqual(await interrupted.json(), {
        error: "workspace_outcome_unconfirmed",
      });
      assert.equal(reservationObserved, true);
      assert.equal(fs.existsSync(path.join(reservation, "worktree")), false);
      assert.equal(fs.existsSync(path.join(reservation, "queue.json")), false);
      assert.equal(
        fixtureGit(candidate.target, [
          "for-each-ref",
          `refs/heads/crdd/workspace/${interruptedWorkspaceId}`,
        ]),
        "",
      );
    } finally {
      revokeAfterReservation.mock.restore();
      if (reservationObserved) restoreGitHostConnectedRegistration();
    }
    const sessionBeforeInvalidDelete = await web("/api/session", {
      headers: { cookie: adminSession },
    });
    assert.equal(sessionBeforeInvalidDelete.status, 200);
    for (const endpoint of [
      "/api/session/git/github",
      "/api/session/management",
      "/api/session",
    ]) {
      const malformed = await web(endpoint, {
        method: "DELETE",
        headers: {
          origin: origin.origin,
          cookie: adminSession,
          "content-type": "application/json",
        },
        body: "{}",
      });
      assert.equal(malformed.status, 400, endpoint);
      assert.deepEqual(await malformed.json(), { error: "invalid_request" });
      assert.deepEqual(malformed.headers.getSetCookie(), []);
    }
    const stillLinked = await web("/api/session/git/github", {
      headers: { cookie: adminSession },
    });
    assert.equal(stillLinked.status, 200);
    assert.equal((await stillLinked.json()).connected, true);
    const stillManaging = await web("/api/access/me", {
      headers: { cookie: adminSession },
    });
    assert.equal(stillManaging.status, 200);
    assert.equal((await stillManaging.json()).formToken, formToken);
    assert.equal(
      (
        await web("/api/session/git/github", {
          method: "DELETE",
          headers: { origin: origin.origin, cookie: adminSession },
        })
      ).status,
      204,
    );
    assert.deepEqual(await mcpProjects(), []);
    await t.test(
      "共有の連携解除と期限切れを確認し、再連携後は元の取得が通る",
      async (linkTest) => {
        const headers = { cookie: adminSession, origin: origin.origin };
        const target = `/api/repositories/${candidate.id}/context`;
        const missingLink = async () => {
          const before = hostReads;
          const response = await web(target, { headers });
          assert.equal(response.status, 403);
          assert.deepEqual(await response.json(), {
            error: "git_host_link_required",
          });
          assert.equal(hostReads, before);
        };
        const reconnect = async () => {
          const connect = await web("/api/session/git/github", {
            method: "POST",
            headers,
          });
          assert.equal(connect.status, 303);
          const state = new URL(
            connect.headers.get("location") ?? "",
          ).searchParams.get("state");
          assert.ok(state);
          const callback = await web(
            `/api/session/git/github/callback?${new URLSearchParams({ state, code: "synthetic" })}`,
            { headers },
          );
          assert.equal(callback.status, 303);
          assert.equal((await web(target, { headers })).status, 200);
        };
        await missingLink();
        hostTokenLifetime = 60;
        try {
          await reconnect();
          const now = Date.now;
          const clock = linkTest.mock.method(Date, "now", () => now() + 61_000);
          try {
            await missingLink();
          } finally {
            clock.mock.restore();
          }
        } finally {
          hostTokenLifetime = 3_600;
        }
        await reconnect();
        assert.equal(
          (await web("/api/session/git/github", { method: "DELETE", headers }))
            .status,
          204,
        );
      },
    );
    // Git・Workspaceの検証とは別に、短命の管理セッションをこの操作群の直前に開始する。
    adminSession = await management();
    const managementAccess = await web("/api/access/me", {
      headers: { cookie: adminSession },
    });
    assert.equal(managementAccess.status, 200);
    const renewedManagement = (await managementAccess.json()) as {
      formToken?: unknown;
    };
    assert.ok(
      typeof renewedManagement.formToken === "string" &&
        /^[A-Za-z0-9_-]{43}$/u.test(renewedManagement.formToken) &&
        renewedManagement.formToken !== formToken,
      "short_lived_management_token_not_renewed",
    );
    formToken = renewedManagement.formToken;
    const readManagementView = async (url: string) => {
      const reply = await web(url, { headers: { cookie: adminSession } });
      assert.equal(reply.status, 200, url);
      const value = await reply.json();
      assert.ok(
        value.formToken === formToken,
        "management_view_token_mismatch",
      );
      return value;
    };
    const modifyManagement = (
      method: "POST" | "PATCH" | "PUT" | "DELETE",
      url: string,
      _revision: number,
      input: Record<string, unknown>,
      options?: {
        cookie?: string;
        origin?: string;
        formToken?: string;
        operationId?: string;
      },
    ) =>
      web(url, {
        method,
        headers: {
          cookie: options?.cookie ?? adminSession,
          origin: options?.origin ?? origin.origin,
          "content-type": "application/json",
          "X-CRDD-Form-Token": options?.formToken ?? formToken,
          "X-CRDD-Operation-Id": options?.operationId ?? randomUUID(),
        },
        body: method === "DELETE" ? null : JSON.stringify(input),
      });
    const currentAccess = await readManagementView("/api/access/me");
    assert.equal(currentAccess.user.userId, administrator.userId);
    assert.equal(
      (
        await web("/api/session/management", {
          method: "POST",
          headers: { origin: server.baseUrl, cookie: invitedCookie },
        })
      ).status,
      403,
    );
    const userUrl = `/api/users/${record.result.userId}`;
    const beforeUpdate = fs.readFileSync(f.current);
    const { revision: beforeName } = await readManagementView("/api/users");
    const normalSessionAccess = await web("/api/access/me", {
      headers: { cookie: adminCookie },
    });
    assert.equal(normalSessionAccess.status, 200);
    assert.equal(
      Object.hasOwn(await normalSessionAccess.json(), "formToken"),
      false,
    );
    const clock = Date.now;
    const expired = t.mock.method(Date, "now", () => clock() + 301_000);
    try {
      assert.equal(
        (
          await modifyManagement("PATCH", userUrl, beforeName, {
            username: "期限切れ",
          })
        ).status,
        401,
      );
    } finally {
      expired.mock.restore();
    }
    for (const [options, code] of [
      [{ cookie: adminCookie }, 401],
      [{ cookie: invitedCookie }, 401],
      [{ origin: "https://other.invalid" }, 403],
    ] as const)
      assert.equal(
        (
          await modifyManagement(
            "PATCH",
            userUrl,
            beforeName,
            { username: "書込み不可" },
            options,
          )
        ).status,
        code,
      );
    assert.equal(
      (
        await modifyManagement(
          "PATCH",
          userUrl,
          beforeName,
          { username: "書込み不可" },
          { formToken: "old" },
        )
      ).status,
      401,
    );
    assert.equal(
      (
        await modifyManagement("PATCH", userUrl, beforeName, {
          username: "書込み不可",
          userId: administrator.userId,
        })
      ).status,
      400,
    );
    assert.deepEqual(fs.readFileSync(f.current), beforeUpdate);
    const names = await Promise.all(
      ["表示名A", "表示名B"].map((username) =>
        modifyManagement("PATCH", userUrl, beforeName, { username }),
      ),
    );
    assert.deepEqual(names.map(({ status }) => status).sort(), [200, 200]);
    const updatedUsers = await readManagementView("/api/users");
    assert.equal(updatedUsers.revision, beforeName + 2);
    assert.ok(
      ["表示名A", "表示名B"].includes(
        updatedUsers.users.find(
          ({ userId }: { userId: string }) => userId === record.result.userId,
        )?.username,
      ),
    );
    const requestedRole = { currentRole: "developer", nextRole: "manager" };
    assert.equal(
      (
        await modifyManagement(
          "PUT",
          `${userUrl}/role`,
          updatedUsers.revision,
          requestedRole,
        )
      ).status,
      200,
    );
    const repositoryUrl = `/api/repositories/${candidate.id}`;
    const beforeManagementHostReads = hostReads;
    const registrations = await readManagementView("/api/repositories");
    assert.equal(
      (
        await modifyManagement(
          "DELETE",
          repositoryUrl,
          registrations.revision,
          {},
        )
      ).status,
      200,
    );
    assert.equal(hostReads, beforeManagementHostReads);
    const afterRemoval = await readManagementView("/api/repositories");
    assert.equal(
      afterRemoval.repositories.some(
        ({ repositoryId }: { repositoryId: string }) =>
          repositoryId === candidate.id,
      ),
      false,
    );
    assert.ok(fs.existsSync(candidate.body));
    const boundaryOperation = randomUUID();
    const managementLock = path.join(
      path.dirname(f.current),
      "access-management.state.lock",
    );
    const removeManagementLock = fs.rmSync;
    let removedBinding: AccessManagementState["users"][number]["accountLinks"];
    const replaceBinding = t.mock.method(
      fs,
      "rmSync",
      (...args: Parameters<typeof removeManagementLock>) => {
        removeManagementLock(...args);
        if (removedBinding || String(args[0]) !== managementLock) return;
        const state = JSON.parse(
          fs.readFileSync(f.current, "utf8"),
        ) as AccessManagementState;
        if (state.operationId !== boundaryOperation) return;
        const actor = state.users.find(
          ({ userId }) => userId === administrator.userId,
        );
        const link = actor?.accountLinks?.[0];
        assert.ok(actor && link);
        removedBinding = actor.accountLinks;
        actor.accountLinks = [{ ...link, accountBindingId: randomUUID() }];
        state.revision++;
        state.operationId = randomUUID();
        fs.writeFileSync(f.current, JSON.stringify(state));
      },
    );
    syncBuiltinESMExports();
    let afterBindingChange: AccessManagementState;
    try {
      const hidden = await modifyManagement(
        "PATCH",
        userUrl,
        afterRemoval.revision,
        { username: "保存済み・旧主体へ非公開" },
        { operationId: boundaryOperation },
      );
      assert.equal(hidden.status, 401);
      assert.deepEqual(await hidden.json(), {
        error: "management_result_unavailable",
      });
      assert.ok(removedBinding);
      afterBindingChange = JSON.parse(
        fs.readFileSync(f.current, "utf8"),
      ) as AccessManagementState;
      assert.equal(
        afterBindingChange.users.find(
          ({ userId }) => userId === record.result.userId,
        )?.username,
        "保存済み・旧主体へ非公開",
      );
      const actor = afterBindingChange.users.find(
        ({ userId }) => userId === administrator.userId,
      );
      assert.ok(actor);
      actor.accountLinks = removedBinding;
      afterBindingChange.revision++;
      afterBindingChange.operationId = randomUUID();
      fs.writeFileSync(f.current, JSON.stringify(afterBindingChange));
    } finally {
      replaceBinding.mock.restore();
      syncBuiltinESMExports();
    }
    assert.equal(
      (
        await modifyManagement(
          "PUT",
          `/api/users/${administrator.userId}/role`,
          afterBindingChange.revision,
          {
            currentRole: "administrator",
            nextRole: "developer",
          },
        )
      ).status,
      200,
    );
    assert.equal(
      (await web("/api/users", { headers: { cookie: adminSession } })).status,
      403,
    );
    assert.equal(
      (await call(server.baseUrl, mcpToken, MCP_CURRENT_ACCESS_TOOL, {}))
        .status,
      200,
    );
    assert.equal(
      (
        await web("/api/session", {
          method: "DELETE",
          headers: { origin: server.baseUrl, cookie: adminSession },
        })
      ).status,
      204,
    );
    assert.equal(
      (await web("/api/users", { headers: { cookie: adminSession } })).status,
      401,
    );
    assert.equal(
      (await call(server.baseUrl, mcpToken, MCP_CURRENT_ACCESS_TOOL, {}))
        .status,
      401,
    );
    await t.test(
      "CRDDのログイン期限切れはGitHub未連携より先に返る",
      async (expiryTest) => {
        const getContext = () =>
          web(`/api/repositories/${candidate.id}/context`, {
            headers: { cookie: invitedCookie },
          });
        const before = hostReads;
        const unlinked = await getContext();
        assert.equal(unlinked.status, 403);
        assert.deepEqual(await unlinked.json(), {
          error: "git_host_link_required",
        });
        const now = Date.now;
        const elapsed = expiryTest.mock.method(
          Date,
          "now",
          () => now() + 31 * 60_000,
        );
        try {
          const expired = await getContext();
          assert.equal(expired.status, 401);
          assert.deepEqual(await expired.json(), { error: "login_required" });
        } finally {
          elapsed.mock.restore();
        }
        assert.equal(hostReads, before);
      },
    );
  } finally {
    await server.close();
  }
});

test("OAuth MCPは本人のGitホスト権限で内容を判定し、現在の本人を返す", async (t) => {
  const f = fixture(t);
  const state = JSON.parse(
    fs.readFileSync(f.current, "utf8"),
  ) as AccessManagementState;
  const user = state.users[0];
  const retainedRepository = f.targets[0];
  assert.ok(user && retainedRepository);
  const accountBindingId = randomUUID();
  user.role = "manager";
  user.accountLinks = [
    {
      issuer: "https://accounts.google.com",
      subject: "synthetic-google",
      accountBindingId,
    },
  ];
  const writeState = () => fs.writeFileSync(f.current, JSON.stringify(state));
  writeState();
  const before = fs.readFileSync(f.current);
  const token = "s".repeat(43);
  let expiresAt = Date.now() + 30_000;
  const server = await startMcpAuthenticatedStreamableHttp(
    createFixtureOAuthResolver(
      f.root,
      async (candidate) => {
        if (candidate !== token) return { status: "rejected" };
        return {
          status: "completed",
          subject: `${user.userId}:${accountBindingId}`,
          expiresAt,
        };
      },
      {
        hasCurrentToken: (candidate) => candidate === token,
        readGitHost: readFixtureGitHost,
        repositoryScope: f.repositoryScope,
        readGrantHostReference: () => null,
        read: () => null,
      },
    ),
    { port: 0 },
  );
  try {
    const base = `http://${server.host}:${server.port}`;
    const allResponse = await call(
      base,
      token,
      projectContextOperations.list.tool,
    );
    assert.equal(allResponse.status, 200);
    const all = await allResponse.json();
    assert.equal(all.error, undefined);
    assert.ok(state.registeredRepositories.length > 0);
    assert.deepEqual(all.result.structuredContent.projects, []);
    const currentAccess = await (
      await call(base, token, MCP_CURRENT_ACCESS_TOOL, {})
    ).json();
    assert.equal(currentAccess.result.structuredContent.status, "completed");
    for (const name of [
      "crdd.register_user",
      "crdd.update_user_name",
      "crdd.update_user_role",
      "crdd.unregister_repository",
    ]) {
      const removed = await (await call(base, token, name, {})).json();
      assert.equal(removed.error.code, -32602, name);
    }
    assert.deepEqual(fs.readFileSync(f.current), before);
    assert.equal((await call(base, f.token)).status, 401);

    await t.test(
      "Gitホスト連携なしでは共有の開発対象を確定せず、Objectiveの開始・再開を拒否する",
      async () => {
        const session = {
          principal: {
            kind: "account" as const,
            userId: user.userId,
            accountBindingId,
            expiresAt,
          },
          readGitHost: readFixtureGitHost,
          repositoryScope: f.repositoryScope,
          readHostToken: () => null,
          isCurrent: () => true,
        };
        assert.equal(
          readCurrentAccess(f.root, session.principal).status,
          "completed",
        );
        await assert.rejects(
          resolveSharedDevelopmentAccess(
            f.root,
            session,
            retainedRepository.id,
            true,
            new AbortController().signal,
          ),
          GitHostLinkRequired,
        );

        const works = path.join(retainedRepository.target, ".crdd", "works");
        assert.equal(fs.existsSync(works), false);
        const objectiveId = randomUUID();
        for (const [tool, fields] of [
          ["crdd.start_objective", { workspaceId: "direct" }],
          ["crdd.resume_objective", {}],
        ] as const) {
          const response = await call(base, token, tool, {
            repositoryId: retainedRepository.id,
            objectiveId,
            ...fields,
          });
          assert.equal(response.status, 200, tool);
          const reply = await response.json();
          assert.equal(reply.result?.isError, true, tool);
          assert.deepEqual(reply.result.structuredContent, {
            status: "blocked",
            reason: "git_host_link_required",
          });
        }
        assert.equal(fs.existsSync(works), false);
        assert.deepEqual(fs.readFileSync(f.current), before);
      },
    );

    await t.test("未連携の判定は登録参照のホストを使わない", async () => {
      const synthetic = structuredClone(state);
      const target = synthetic.registeredRepositories.find(
        (entry) => entry.repositoryId === retainedRepository.id,
      );
      assert.ok(target);
      try {
        for (const host of ["git.example.test", "github.com"]) {
          target.hostedRepository = {
            provider: "github",
            host,
            repositoryId: "92",
            providerData: { installationId: "7" },
          };
          synthetic.revision++;
          synthetic.operationId = randomUUID();
          fs.writeFileSync(f.current, JSON.stringify(synthetic));
          const observed: string[] = [];
          await assert.rejects(
            resolveSharedDevelopmentAccess(
              f.root,
              {
                principal: {
                  kind: "account",
                  userId: user.userId,
                  accountBindingId,
                  expiresAt,
                },
                readGitHost: readFixtureGitHost,
                repositoryScope: f.repositoryScope,
                readHostToken(host) {
                  observed.push(host);
                  return null;
                },
              },
              retainedRepository.id,
              true,
              new AbortController().signal,
            ),
            GitHostLinkRequired,
          );
          assert.deepEqual(observed, ["github.com"]);
        }
      } finally {
        fs.writeFileSync(f.current, before);
      }
    });

    state.registeredRepositories = state.registeredRepositories.filter(
      (item) => item.repositoryId === retainedRepository.id,
    );
    state.revision++;
    state.operationId = randomUUID();
    writeState();
    const reduced = await (
      await call(base, token, projectContextOperations.list.tool)
    ).json();
    assert.deepEqual(reduced.result.structuredContent.projects, []);

    user.role = "developer";
    state.revision++;
    state.operationId = randomUUID();
    writeState();
    const downgraded = await (
      await call(base, token, MCP_CURRENT_ACCESS_TOOL, {})
    ).json();
    assert.equal(downgraded.result.structuredContent.user.role, "developer");
    expiresAt = Date.now() - 1;
    assert.equal((await call(base, token)).status, 401);
    expiresAt = Date.now() + 30_000;
    user.accountLinks = [
      {
        issuer: "https://accounts.google.com",
        subject: "synthetic-google",
        accountBindingId: randomUUID(),
      },
    ];
    state.revision++;
    state.operationId = randomUUID();
    writeState();
    assert.equal((await call(base, token)).status, 401);
  } finally {
    assert.equal((await server.close()).cleanupConfirmed, true);
  }
});

/**
 * 試行照会と操作を選択Repositoryの現在認可へ結び付ける。
 * @trace EST-IT-010
 * @level IT
 * @boundary 実HTTP／MCP、一時AM、二つのGit Repositoryと実保存。AIは起動しない。
 * @oracle 試行の正本を返し、別対象・権限不足・破損を書込みや空の成功に畳まない。
 */
test("ローカルHTTPと共有MCPは試行を対象Repositoryと現在認可へ結び付ける", async (t) => {
  const f = hostedFixture(t);
  const [selected, other] = f.targets;
  assert.ok(selected && other);
  const git = (directory: string, args: string[]) => {
    const result = spawnSync("git", args, {
      env: fixtureGitEnv(directory, args),
      cwd: directory,
      encoding: "utf8",
      windowsHide: true,
      timeout: 10_000,
    });
    assert.equal(result.status, 0, result.stderr);
  };
  for (const target of [selected, other]) {
    git(target.target, [
      "config",
      "--local",
      "user.email",
      "local@example.invalid",
    ]);
    git(target.target, [
      "-c",
      "core.hooksPath=NUL",
      "-c",
      "commit.gpgSign=false",
      "-c",
      "user.name=Fixture",
      "commit",
      "--allow-empty",
      "-m",
      target.id,
    ]);
    const repository = getRepository(target.target);
    assert.equal(repository.status, "completed");
    if (repository.status !== "completed") assert.fail("repository_not_ready");
    const access = readyLocalWorkAccess(repository.capability, target.id);
    assert.ok(access);
    assert.deepEqual(
      prepareFixtureWorkStorage(
        { root: access.root, revalidate: access.authorizeWorkWrite },
        access.prepareDirectory,
      ),
      {
        status: "ready",
      },
    );
  }
  const stored = getRepository(selected.target);
  assert.equal(stored.status, "completed");
  if (stored.status !== "completed") assert.fail("repository_not_ready");
  const access = readyLocalWorkAccess(stored.capability, selected.id);
  assert.ok(access);
  const saved = await executeWorkDefinitionOperation(access, {
    kind: "create",
    definition: {
      kind: "task",
      title: "リポジトリ境界を確認するTask",
      objectiveId: null,
      definition: {
        instruction: "確認する",
        acceptanceCriteria: ["対象を確認"],
        allowedPaths: ["README.md"],
        readPaths: [],
      },
    },
  });
  assert.equal(saved.status, "created");
  const taskId = saved.id;
  const admission = await executeWorkAttemptOperation(access, {
    kind: "admit",
    input: { kind: "task", taskId, workspaceId: "direct" },
  });
  assert.equal(admission.status, "queued");
  if (admission.status !== "queued") assert.fail("attempt_not_queued");
  const { attemptId } = admission;
  const taskFile = path.join(
    selected.target,
    ".crdd",
    "works",
    "tasks",
    `${taskId}.json`,
  );
  const queueFile = path.join(
    selected.target,
    ".crdd",
    "workspaces",
    "direct",
    "queue.json",
  );
  const savedTask = fs.readFileSync(taskFile);
  const savedQueue = fs.readFileSync(queueFile);
  const logo = "04_UI/Definitions/UI-000024/Assets/Logos/crdd.jpg";
  fs.mkdirSync(path.dirname(path.join(selected.target, logo)), {
    recursive: true,
  });
  fs.copyFileSync(
    path.resolve(import.meta.dirname, "../../../..", logo),
    path.join(selected.target, logo),
  );
  const mcpBase = await openFixtureMcp(f, f.listeners);
  // 起動時の見回りで取り出し役が試行を起動しないよう、照会の区間は実行枠を保持する。
  const heldDispatch = holdWorkspaceDispatch(selected.target);
  let dispatchHeld = true;
  const local = await startWorkbench({
    workbenchAssets: testWorkbenchAssets,
    workingDirectory: selected.target,
  });
  try {
    const attemptPath = (repositoryId: string, id = attemptId) =>
      `/api/repositories/${repositoryId}/tasks/${taskId}/attempts/${id}`;
    const localUrl = `${local.baseUrl}${attemptPath(selected.id)}`;
    const readTool = "crdd.get_work_attempt";
    const invoke = async (tool: string, fields: Record<string, unknown>) => {
      const response = await call(mcpBase, f.mcpToken, tool, fields);
      assert.equal(response.status, 200, tool);
      const payload = await response.text();
      for (const privateValue of [selected.target, other.target, f.mcpToken])
        assert.equal(payload.includes(privateValue), false, tool);
      return JSON.parse(payload);
    };
    const target = { repositoryId: selected.id, taskId, attemptId };
    f.permissions.set(selected.id, "read");
    const shared = await invoke(readTool, target);
    assert.equal(shared.result?.isError, false);
    const response = await fetch(localUrl);
    assert.equal(response.status, 200);
    const localAttempt = await response.json();
    assert.deepEqual(localAttempt, {
      taskId,
      attemptId,
      workspaceId: "direct",
      state: "accepted",
      waitingReason: "workspace_busy",
      availableActions: ["cancel"],
    });
    assert.deepEqual(shared.result.structuredContent, {
      ...localAttempt,
      availableActions: [],
    });
    const head = await fetch(localUrl, { method: "HEAD" });
    assert.equal(head.status, 200);
    assert.equal(await head.text(), "");
    const missing = await fetch(
      `${local.baseUrl}${attemptPath(selected.id, randomUUID())}`,
    );
    assert.equal(missing.status, 404);
    assert.deepEqual(await missing.json(), { error: "work_attempt_not_found" });
    assert.equal((await fetch(`${localUrl}?unexpected=value`)).status, 400);
    const refusedWrite = await fetch(`${localUrl}/cancel`, {
      method: "POST",
      headers: {
        origin: "https://other.example.invalid",
        "content-type": "application/json",
      },
      body: "{}",
    });
    assert.equal(refusedWrite.status, 403);
    const foreign = await fetch(`${local.baseUrl}${attemptPath(other.id)}`);
    assert.equal(foreign.status, 403);
    assert.ok(
      isMcpInvalidArguments(
        await invoke(readTool, { taskId, attemptId }),
        readTool,
      ),
    );
    assert.ok(
      isMcpInvalidArguments(
        await invoke(readTool, { ...target, unexpected: true }),
        readTool,
      ),
    );
    assert.deepEqual(
      (await invoke(readTool, { ...target, repositoryId: other.id })).result
        .structuredContent,
      {
        status: "missing",
      },
    );
    const snapshot = { status: "blocked", reason: "not_authorized" };
    assert.deepEqual(
      (await invoke("crdd.cancel_work_attempt", target)).result
        .structuredContent,
      snapshot,
    );
    f.permissions.delete(selected.id);
    assert.deepEqual(
      (await invoke(readTool, target)).result.structuredContent,
      snapshot,
    );
    assert.deepEqual(fs.readFileSync(taskFile), savedTask);
    assert.deepEqual(fs.readFileSync(queueFile), savedQueue);
    fs.writeFileSync(taskFile, "{");
    try {
      f.permissions.set(selected.id, "read");
      const unknown = await fetch(localUrl);
      assert.equal(unknown.status, 503);
      const details = { status: "blocked", reason: "storage_unavailable" };
      assert.deepEqual(await unknown.json(), {
        error: "execution_definition_unavailable",
        details,
      });
      const broken = await invoke(readTool, target);
      assert.equal(broken.result?.isError, true);
      assert.deepEqual(broken.result.structuredContent, details);
    } finally {
      fs.writeFileSync(taskFile, savedTask);
    }
    const basis = { taskId, attemptId };
    // 試験自身が引き渡すため、ここで実行枠を返す。
    assert.equal(heldDispatch.release(), true);
    dispatchHeld = false;
    const handoff = await prepareAuthorizedWorkHandoff(
      {
        root: access.root,
        principalId: access.principalId,
        revalidate: access.authorizeWorkWrite,
        confirmWorkspace: () => true,
      },
      "direct",
      basis,
    );
    assert.equal(handoff.status, "prepared");
    assert.equal(
      handoff.settle({ cleanup: "confirmed", outcome: "paused" }).status,
      "settled",
    );
    const decision = {
      repositoryId: selected.id,
      kind: "continuation",
      target: { kind: "task", id: taskId },
      basis,
      question: "この試行を取り消しますか",
    };
    const decisions = path.join(selected.target, ".crdd", "works", "decisions");
    assert.deepEqual(
      (await invoke("crdd.request_decision", decision)).result
        .structuredContent,
      snapshot,
    );
    assert.deepEqual(fs.readdirSync(decisions), []);
    f.permissions.set(selected.id, "write");
    const requested = (await invoke("crdd.request_decision", decision)).result;
    assert.equal(requested.isError, false);
    assert.equal(requested.structuredContent.status, "open");
    const decisionId = requested.structuredContent.id;
    const readDecision = { repositoryId: selected.id, decisionId };
    const decisionFile = path.join(decisions, `${decisionId}.json`);
    const pending = fs.readFileSync(decisionFile);
    assert.equal(
      JSON.parse(pending.toString()).respondentPrincipalId,
      f.userId,
    );
    assert.equal(
      Object.hasOwn(requested.structuredContent, "respondentPrincipalId"),
      false,
    );
    const answer = { ...readDecision, selectedOption: "cancel", comment: null };
    f.permissions.set(selected.id, "read");
    assert.deepEqual(
      (await invoke("crdd.answer_decision", answer)).result.structuredContent,
      snapshot,
    );
    assert.deepEqual(fs.readFileSync(decisionFile), pending);
    assert.deepEqual(
      (await invoke("crdd.get_decision", readDecision)).result
        .structuredContent,
      requested.structuredContent,
    );
    f.permissions.set(selected.id, "write");
    const answered = (await invoke("crdd.answer_decision", answer)).result;
    assert.equal(answered.isError, false);
    assert.equal(answered.structuredContent.status, "answered");
    const applied = (await invoke("crdd.apply_decision", readDecision)).result;
    assert.equal(applied.isError, false);
    assert.equal(applied.structuredContent.status, "applied");
    const final = fs.readFileSync(decisionFile);
    f.permissions.delete(selected.id);
    assert.deepEqual(
      (await invoke("crdd.close_decision", { ...readDecision, reason: "閉鎖" }))
        .result.structuredContent,
      snapshot,
    );
    assert.deepEqual(fs.readFileSync(decisionFile), final);
  } finally {
    await local.close();
    if (dispatchHeld) assert.equal(heldDispatch.release(), true);
  }
});

/**
 * 通常三Roleの本人を他Userから推定せず実HTTPで取得する。
 * @responsibility 本人readの最小閉結果と要求毎の現在性を検証する。
 * @trace RFD-IT-013
 * @trace EST-IT-002
 * @trace EST-IT-010
 * @precondition 完了した自己生成AM、本人と非公開別User、実HTTP。
 * @stimulus 三Role、時間だけの経過、入力不正、事前取消、初回未完了、資格失効を要求する。
 * @observation Tool一覧・閉結果・直接Owner結果・現在File保持を照合する。
 * @oracle 内部管理候補と他User、資格、Rootは0。拒否と不明を空本人にしない。
 * @cleanup HTTP close確認後fixtureが所有Rootを回収する。
 * @boundary AM本人Owner→通常MCP Resolver→実HTTP。公開Launcher完成ではない。
 */
test("MCP本人readは三Roleの現在本人だけを実HTTPへ返す", async (t) => {
  const f = fixture(t);
  const state = JSON.parse(
    fs.readFileSync(f.current, "utf8"),
  ) as AccessManagementState;
  const actor = state.users[0];
  assert.ok(actor);
  const otherId = randomUUID();
  state.users.push({
    userId: otherId,
    username: "非公開別ユーザー",
    role: "developer",
  });
  const resolver = fixtureOAuthResolver(f);
  assert.equal(await resolver(f.token), null);
  const handler = await resolver(f.mcpToken);
  assert.ok(handler);
  const server = await startMcpAuthenticatedStreamableHttp(resolver, {
    port: 0,
  });
  const base = `http://${server.host}:${server.port}`;
  try {
    for (const role of ["developer", "manager", "administrator"] as const) {
      actor.role = role;
      state.revision += 1;
      fs.writeFileSync(f.current, JSON.stringify(state));
      const listed: McpResponse = await invokeMcpSource(
        handler,
        {
          ...packet(),
          method: "tools/list",
          params: { _meta: packet().params._meta },
        },
        new AbortController().signal,
      );
      const tools = (
        listed.result as {
          tools: {
            name: string;
            title?: string;
            description?: string;
            annotations?: object;
            inputSchema: unknown;
          }[];
        }
      ).tools;
      const definition = tools.find(
        (tool) => tool.name === MCP_CURRENT_ACCESS_TOOL,
      );
      assert.ok(definition);
      const expected = currentAccessOperation.mcp;
      assert.equal(definition.title, expected.title);
      assert.equal(definition.description, expected.description);
      assert.deepEqual(definition.annotations, expected.annotations);
      assert.deepEqual(definition.inputSchema, expected.inputSchema);
      assert.deepEqual(definition.inputSchema, {
        type: "object",
        additionalProperties: false,
        required: [],
        properties: {},
      });
      for (const name of definitionTools)
        assert.ok(
          tools.some((tool) => tool.name === name),
          name,
        );
      assert.equal(
        tools.some((tool) => tool.name === "crdd.register_repository"),
        false,
      );
      const response = await (
        await call(base, f.mcpToken, MCP_CURRENT_ACCESS_TOOL, {})
      ).json();
      const result = response.result.structuredContent;
      assert.equal(result.status, "completed");
      assert.deepEqual(Object.keys(result).sort(), [
        "revision",
        "status",
        "user",
      ]);
      assert.deepEqual(result.user, {
        userId: actor.userId,
        username: actor.username,
        role,
      });
      assert.equal(result.revision, state.revision);
      assert.deepEqual(
        result,
        readCurrentAccess(f.root, {
          kind: "account",
          userId: f.userId,
          accountBindingId: f.accountBindingId,
          expiresAt: Date.now() + 60_000,
        }),
      );
      const unchangedState = fs.readFileSync(f.current);
      const later = Date.now() + 365 * 24 * 60 * 60 * 1000;
      const clock = t.mock.method(Date, "now", () => later);
      try {
        const laterResponse = await (
          await call(base, f.mcpToken, MCP_CURRENT_ACCESS_TOOL, {})
        ).json();
        assert.deepEqual(laterResponse.result.structuredContent, result);
        assert.deepEqual(fs.readFileSync(f.current), unchangedState);
      } finally {
        clock.mock.restore();
      }
      const wire = JSON.stringify(response);
      for (const hidden of [
        otherId,
        "非公開別ユーザー",
        f.mcpToken,
        f.root.root,
        "managementOperations",
        "accountBindingId",
        "credentialId",
        "verifier",
        "salt",
      ])
        assert.equal(wire.includes(hidden), false);
    }
    const before = fs.readFileSync(f.current);
    assert.ok(
      isMcpInvalidArguments(
        await invokeMcpSource(
          handler,
          packet(MCP_CURRENT_ACCESS_TOOL, { userId: otherId }),
          new AbortController().signal,
        ),
        MCP_CURRENT_ACCESS_TOOL,
      ),
    );
    const cancelled = new AbortController();
    cancelled.abort();
    assert.equal(
      (
        await invokeMcpSource(
          handler,
          packet(MCP_CURRENT_ACCESS_TOOL, {}),
          cancelled.signal,
        )
      ).error?.code,
      -32800,
    );
    assert.deepEqual(fs.readFileSync(f.current), before);
    revokeFixtureBinding(state);
    fs.writeFileSync(f.current, JSON.stringify(state));
    const denied = await invokeMcpSource(
      handler,
      packet(MCP_CURRENT_ACCESS_TOOL, {}),
      new AbortController().signal,
    );
    assert.deepEqual(
      (denied.result as { structuredContent: unknown }).structuredContent,
      {
        status: "unavailable",
        reason: "current_access_authentication_rejected",
      },
    );
    assert.equal(await resolver(f.mcpToken), null);
    const initial = fixture(t, false);
    assert.equal(await fixtureOAuthResolver(initial)(initial.mcpToken), null);
  } finally {
    const closed = await server.close();
    assert.equal(closed.cleanupConfirmed, true);
  }
});

/** 公開名の期待値。実行監督なしでは旧Objective取消のみ公開しない。 @trace RFD-IT-013 */
const expectedRepositoryAndAccountTools = [
  "crdd.start_objective",
  "crdd.get_objective_progress",
  "crdd.pause_objective",
  "crdd.resume_objective",
  "crdd.end_objective",
  "crdd.start_work_attempt",
  "crdd.get_work_attempt",
  "crdd.get_latest_work_attempt",
  "crdd.cancel_work_attempt",
  "crdd.list_objectives",
  "crdd.list_tasks",
  "crdd.list_history",
  "crdd.create_objective",
  "crdd.create_task",
  "crdd.get_objective",
  "crdd.get_task",
  "crdd.update_objective",
  "crdd.update_task",
  "crdd.list_workspaces",
  "crdd.get_workspace",
  "crdd.update_workspace",
  "crdd.list_workspace_changes",
  "crdd.get_workspace_tree",
  "crdd.get_workspace_file",
  "crdd.list_workspace_ignores",
  "crdd.add_workspace_ignore",
  "crdd.remove_workspace_ignore",
  "crdd.check_workspace_ignore",
  "crdd.list_workspace_submodules",
  "crdd.expand_workspace_submodule",
  "crdd.fetch_workspace",
  "crdd.pull_workspace",
  "crdd.add_workspace_submodule",
  "crdd.update_workspace_submodule",
  "crdd.delete_workspace_submodule",
  "crdd.fetch_workspace_submodule",
  "crdd.get_workspace_diff",
  "crdd.list_milestones",
  "crdd.get_milestone",
  "crdd.stage_workspace_files",
  "crdd.unstage_workspace_files",
  "crdd.commit_workspace",
  "crdd.push_workspace",
  "crdd.merge_workspace",
  "crdd.create_workspace",
  "crdd.delete_workspace",
  "crdd.answer_decision",
  "crdd.apply_decision",
  "crdd.close_decision",
  "crdd.get_decision",
  "crdd.list_decisions",
  "crdd.create_meeting",
  "crdd.create_topic",
  "crdd.delete_meeting",
  "crdd.delete_objective",
  "crdd.delete_task",
  "crdd.delete_topic",
  "crdd.get_current_access",
  "crdd.list_ai_history",
  "crdd.get_ai_history",
  "crdd.get_meeting",
  "crdd.get_project_context",
  "crdd.get_topic",
  "crdd.list_meetings",
  "crdd.list_projects",
  "crdd.list_topics",
  "crdd.promote_topic",
  "crdd.request_decision",
  "crdd.treat_meeting_outcome",
  "crdd.update_meeting",
  "crdd.update_topic",
] as const;
test("MCPはどのロールでも同じ公開Toolを返し、管理一覧は呼び出せない", async (t) => {
  const f = fixture(t);
  const resolver = fixtureOAuthResolver(f);
  const server = await startMcpAuthenticatedStreamableHttp(resolver, {
    port: 0,
  });
  const base = `http://${server.host}:${server.port}`;
  try {
    const state = JSON.parse(
      fs.readFileSync(f.current, "utf8"),
    ) as AccessManagementState;
    const actor = state.users[0];
    assert.ok(actor);
    const titled = new Set<string>(definitionTools);
    const listRequest = {
      ...packet(),
      method: "tools/list",
      params: { _meta: packet().params._meta },
    };
    for (const role of ["administrator", "manager", "developer"] as const) {
      actor.role = role;
      fs.writeFileSync(f.current, JSON.stringify(state));
      const before = fs.readFileSync(f.current);
      const list = await fetch(`${base}/mcp`, {
        method: "POST",
        headers: {
          authorization: `Bearer ${f.mcpToken}`,
          accept: "application/json, text/event-stream",
          "content-type": "application/json",
          "mcp-protocol-version": MCP_COORDINATOR_PROTOCOL_VERSION,
          "mcp-method": "tools/list",
        },
        body: JSON.stringify(listRequest),
      });
      assert.equal(list.status, 200);
      const result = await list.json();
      const tools = result.result.tools as {
        name: string;
        title?: string;
        annotations?: { readOnlyHint?: boolean };
      }[];
      assert.deepEqual(
        tools.map(({ name }) => name).sort(),
        [...expectedRepositoryAndAccountTools].sort(),
        role,
      );
      for (const { name, title, annotations } of tools) {
        assert.equal(
          annotations?.readOnlyHint,
          /^crdd\.(?:get|list|inspect|check)_/u.test(name),
          name,
        );
        if (titled.has(name)) assert.ok(title && title !== name, name);
      }
      for (const name of [
        "crdd.list_access_users",
        "crdd.list_registered_repositories",
      ]) {
        const response = await (await call(base, f.mcpToken, name, {})).json();
        assert.equal(response.result, undefined, `${role}: ${name}`);
        assert.deepEqual(response.error, {
          code: -32602,
          message: "Tool unavailable",
        });
      }
      const self = await (
        await call(base, f.mcpToken, MCP_CURRENT_ACCESS_TOOL, {})
      ).json();
      assert.deepEqual(Object.keys(self.result.structuredContent).sort(), [
        "revision",
        "status",
        "user",
      ]);
      assert.equal(self.result.structuredContent.user.role, role);
      assert.deepEqual(fs.readFileSync(f.current), before);
    }
  } finally {
    assert.equal((await server.close()).cleanupConfirmed, true);
  }
});

/** 本物のアクセス管理と確認済みの試験セッションを現行RESTへ結び付ける。 */
async function managementFixture(
  f: ReturnType<typeof fixture>,
  userId: string,
  reserveSharedBody?: ReserveSharedBody,
) {
  const binding = { userId, accountBindingId: f.accountBindingId };
  const server = await startManagementHttpFixture(
    f.root,
    { kind: "account", ...binding, expiresAt: Date.now() + 60_000 },
    () =>
      readAccount(
        f.root,
        { issuer: "https://accounts.google.com", subject: userId },
        binding,
      ),
    reserveSharedBody,
  );
  f.listeners.push(server.close);
  return server;
}

/** 管理書込みのヘッダーと共有本文受付枠を、実HTTPと実保存で確認する。 @trace EST-IT-010 */
test("管理書込みは専用ヘッダーを要求し、共有本文受付枠を解放する", {
  timeout: 15_000,
}, async (t) => {
  const f = fixture(t);
  const state = JSON.parse(
    fs.readFileSync(f.current, "utf8"),
  ) as AccessManagementState;
  const actor = state.users[0];
  assert.ok(actor);
  actor.role = "manager";
  fs.writeFileSync(f.current, JSON.stringify(state));
  const before = fs.readFileSync(f.current);
  const reserve = createSharedBodyAdmission();
  let noteAdmission!: () => void;
  let noteRelease!: () => void;
  const requested = new Promise<void>((resolve) => {
    noteAdmission = resolve;
  });
  const released = new Promise<void>((resolve) => {
    noteRelease = resolve;
  });
  const otherOperation = reserve(actor.userId);
  assert.ok(otherOperation);
  let admitted = 0;
  let attempts = 0;
  const server = await managementFixture(f, actor.userId, (userId) => {
    assert.equal(userId, actor.userId);
    attempts++;
    const release = reserve(userId);
    if (!release) return undefined;
    admitted++;
    noteAdmission();
    return () => {
      release();
      admitted--;
      noteRelease();
    };
  });
  const target = new URL(`/api/users/${actor.userId}`, server.baseUrl);
  const headers = () => ({
    cookie: server.cookie,
    origin: server.baseUrl,
    "content-type": "application/json",
    "X-CRDD-Form-Token": server.formToken,
    "X-CRDD-Operation-Id": randomUUID(),
  });
  const body = JSON.stringify({ username: "受付枠を確認した名前" });
  let pending: http.ClientRequest | undefined;
  try {
    for (const name of ["X-CRDD-Form-Token", "X-CRDD-Operation-Id"] as const) {
      for (const kind of ["duplicate", "missing"] as const) {
        const fields: http.OutgoingHttpHeaders = headers();
        const expected = fields[name];
        assert.equal(typeof expected, "string");
        if (kind === "duplicate")
          fields[name] = [String(expected), String(expected)];
        else {
          delete fields[name];
          fields["X-CRDD-Action-Token"] = server.formToken;
        }
        const reply = await new Promise<{
          code: number | undefined;
          text: string;
        }>((resolve, reject) => {
          const request = http.request(
            target,
            { method: "PATCH", headers: fields },
            (incoming) => {
              incoming.setEncoding("utf8");
              let text = "";
              incoming.on("data", (chunk) => {
                text += chunk;
              });
              incoming.once("end", () =>
                resolve({ code: incoming.statusCode, text }),
              );
            },
          );
          request.once("error", reject);
          request.end(body);
        });
        assert.equal(reply.code, 400);
        assert.deepEqual(JSON.parse(reply.text), { error: "invalid_request" });
      }
    }
    assert.equal(attempts, 0);

    const invalidToken = await new Promise<{
      code: number | undefined;
      connection: string | undefined;
    }>((resolve, reject) => {
      const request = http.request(
        target,
        {
          method: "PATCH",
          headers: {
            ...headers(),
            "X-CRDD-Form-Token": "invalid-form-token",
            "content-length": "1024",
          },
        },
        (reply) => {
          reply.resume();
          reply.once("end", () => {
            request.destroy();
            resolve({
              code: reply.statusCode,
              connection: reply.headers.connection,
            });
          });
        },
      );
      pending = request;
      request.once("error", reject);
      request.write('{"username":');
    });
    assert.deepEqual(invalidToken, { code: 401, connection: "close" });
    assert.equal(attempts, 0);
    assert.deepEqual(fs.readFileSync(f.current), before);

    pending = http.request(target, {
      method: "PATCH",
      headers: { ...headers(), "content-length": "1024" },
    });
    pending.on("error", () => {});
    pending.write('{"username":');
    await requested;
    assert.equal(admitted, 1);
    const overloaded = await fetch(target, {
      method: "PATCH",
      headers: headers(),
      body,
    });
    assert.equal(overloaded.status, 503);
    assert.equal(overloaded.headers.get("connection"), "close");
    assert.deepEqual(await overloaded.json(), {
      error: "request_body_capacity_unavailable",
    });

    const bodyless = await fetch(
      `${server.baseUrl}/api/repositories/not.registered`,
      {
        method: "DELETE",
        headers: headers(),
      },
    );
    assert.equal(bodyless.status, 403);
    assert.deepEqual(await bodyless.json(), {
      error: "management_write_rejected",
      details: { status: "rejected", reason: "management_request_rejected" },
    });
    const unexpectedBody = await fetch(
      `${server.baseUrl}/api/repositories/not.registered`,
      { method: "DELETE", headers: headers(), body: "{}" },
    );
    assert.equal(unexpectedBody.status, 400);
    assert.deepEqual(await unexpectedBody.json(), { error: "invalid_request" });
    assert.equal(attempts, 2);
    assert.deepEqual(fs.readFileSync(f.current), before);
    pending.destroy();
    await released;
    assert.equal(admitted, 0);

    const malformed = await fetch(target, {
      method: "PATCH",
      headers: headers(),
      body: "{",
    });
    assert.equal(malformed.status, 400);
    await malformed.arrayBuffer();
    const oldInput = await fetch(target, {
      method: "PATCH",
      headers: headers(),
      body: JSON.stringify({
        username: "旧形式では変わらない",
        formToken: server.formToken,
        operationId: randomUUID(),
      }),
    });
    assert.equal(oldInput.status, 400);
    assert.deepEqual(await oldInput.json(), { error: "invalid_request" });
    assert.equal(admitted, 0);
    assert.deepEqual(fs.readFileSync(f.current), before);
    const acceptedHeaders = headers();
    const changed = await fetch(target, {
      method: "PATCH",
      headers: acceptedHeaders,
      body,
    });
    assert.equal(changed.status, 200);
    await changed.arrayBuffer();
    assert.equal(admitted, 0);
    const saved = JSON.parse(
      fs.readFileSync(f.current, "utf8"),
    ) as AccessManagementState;
    assert.equal(saved.operationId, acceptedHeaders["X-CRDD-Operation-Id"]);
    assert.equal(saved.users[0]?.username, "受付枠を確認した名前");
  } finally {
    pending?.destroy();
    otherOperation();
    await server.close();
  }
});

test("改訂指定なしの管理操作でも認可と現在の対象を守る", async (t) => {
  const f = fixture(t);
  const state = JSON.parse(
    fs.readFileSync(f.current, "utf8"),
  ) as AccessManagementState;
  const actor = state.users[0];
  assert.ok(actor && state.revision > 1);
  const administratorId = randomUUID();
  state.users.push({
    userId: administratorId,
    username: "別の管理者",
    role: "administrator",
  });
  const server = await managementFixture(f, actor.userId);
  try {
    for (const { role, method, route, fields, status } of [
      {
        role: "developer",
        method: "PATCH",
        route: actor.userId,
        fields: { username: "拒否" },
        status: 403,
      },
      {
        role: "manager",
        method: "PUT",
        route: `${actor.userId}/role`,
        fields: { currentRole: "manager", nextRole: "administrator" },
        status: 403,
      },
      {
        role: "manager",
        method: "PATCH",
        route: administratorId,
        fields: { username: "管理者名は変更不可" },
        status: 403,
      },
      {
        role: "manager",
        method: "PATCH",
        route: randomUUID(),
        fields: { username: "不存在" },
        status: 403,
      },
    ] as const) {
      actor.role = role;
      fs.writeFileSync(f.current, JSON.stringify(state));
      const before = fs.readFileSync(f.current);
      const response = await fetch(`${server.baseUrl}/api/users/${route}`, {
        method,
        headers: {
          cookie: server.cookie,
          origin: server.baseUrl,
          "content-type": "application/json",
          "X-CRDD-Form-Token": server.formToken,
          "X-CRDD-Operation-Id": randomUUID(),
        },
        body: JSON.stringify(fields),
      });
      assert.equal(response.status, status);
      assert.deepEqual(await response.json(), {
        error: "management_write_rejected",
        details: { status: "rejected", reason: "management_request_rejected" },
      });
      assert.deepEqual(fs.readFileSync(f.current), before);
    }
    const operationId = randomUUID();
    const rename = () =>
      fetch(`${server.baseUrl}/api/users/${actor.userId}`, {
        method: "PATCH",
        headers: {
          cookie: server.cookie,
          origin: server.baseUrl,
          "content-type": "application/json",
          "X-CRDD-Form-Token": server.formToken,
          "X-CRDD-Operation-Id": operationId,
        },
        body: JSON.stringify({
          username: "再送しない変更",
        }),
      });
    assert.equal((await rename()).status, 200);
    const committed = fs.readFileSync(f.current);
    assert.equal((await rename()).status, 403);
    assert.deepEqual(fs.readFileSync(f.current), committed);
  } finally {
    await server.close();
  }
});

/**
 * 通常管理RESTの出版・清掃・解放故障と実保存を照合する。
 * @responsibility 状態が観測不能なときの非公開と自動再送0を確認する。
 * @trace RFD-IT-021
 * @trace EST-IT-010
 * @precondition 自己生成のmanager Storeと通常HTTP接続。
 * @stimulus 対象Rootのrename、pending清掃、保存後Lock清掃へ個別故障を注入する。
 * @observation 呼出し回数、HTTP閉結果、実現在Fileの改訂と名前。
 * @oracle 503の固定応答、三故障の実現と実保存の成否を別々に確認する。
 * @cleanup 全差替えを復元しServerをjoinしてfixture所有Rootを回収する。
 * @boundary 実Filesystem→AM結果→Workbench HTTP。
 */
test("管理RESTは保存故障を再送せず、確かめられない結果を公開しない", async (t) => {
  for (const stage of ["publication", "cleanup", "release"] as const) {
    await t.test(stage, async (child) => {
      const f = fixture(child);
      const state = JSON.parse(
        fs.readFileSync(f.current, "utf8"),
      ) as AccessManagementState;
      const actor = state.users[0];
      assert.ok(actor);
      actor.role = "manager";
      fs.writeFileSync(f.current, JSON.stringify(state));
      const server = await managementFixture(f, actor.userId);
      const rename = fs.renameSync,
        remove = fs.rmSync;
      const parent = path.dirname(f.current);
      let injected = 0,
        publications = 0;
      try {
        fs.renameSync = ((from, to) => {
          if (String(to) === f.current) {
            publications++;
            if (stage === "publication") {
              injected++;
              throw new Error("fixture_publication_failure");
            }
          }
          return rename(from, to);
        }) as typeof fs.renameSync;
        fs.rmSync = ((target, options) => {
          const file = String(target);
          if (
            stage === "cleanup" &&
            file === path.join(parent, "access-management.pending.json")
          ) {
            injected++;
            throw new Error("fixture_cleanup_failure");
          }
          if (
            stage === "release" &&
            file === path.join(parent, "access-management.state.lock") &&
            (
              JSON.parse(
                fs.readFileSync(f.current, "utf8"),
              ) as AccessManagementState
            ).revision ===
              state.revision + 1
          ) {
            injected++;
            throw new Error("fixture_release_failure");
          }
          return remove(target, options);
        }) as typeof fs.rmSync;
        const operationId = randomUUID();
        const response = await fetch(
          `${server.baseUrl}/api/users/${actor.userId}`,
          {
            method: "PATCH",
            headers: {
              cookie: server.cookie,
              origin: server.baseUrl,
              "content-type": "application/json",
              "X-CRDD-Form-Token": server.formToken,
              "X-CRDD-Operation-Id": operationId,
            },
            body: JSON.stringify({
              username: "故障確認後の名前",
            }),
          },
        );
        assert.equal(response.status, 503);
        const result = await response.json();
        assert.deepEqual(result, { error: "management_result_unavailable" });
        assert.equal(publications, 1);
        assert.equal(injected, 1);
        const observed = JSON.parse(
          fs.readFileSync(f.current, "utf8"),
        ) as AccessManagementState;
        assert.equal(
          observed.revision,
          state.revision + (stage === "publication" ? 0 : 1),
        );
        assert.equal(
          observed.users[0]?.username,
          stage === "publication" ? actor.username : "故障確認後の名前",
        );
        for (const forbidden of [
          f.token,
          f.current,
          "lockRecoveryId",
          "state_store_",
          "fixture_",
        ])
          assert.equal(JSON.stringify(result).includes(forbidden), false);
      } finally {
        fs.renameSync = rename;
        fs.rmSync = remove;
        await server.close();
      }
    });
  }
});

/**
 * 実Client切断を保存後のTransport取消へ接続する。
 * @responsibility 同期保存の既知出版と成功応答の抑止を別に観測する。
 * @trace RFD-IT-021
 * @trace EST-IT-010
 * @precondition 自己生成manager、実HTTP、対象出版だけのrename hook。
 * @stimulus 出版直後にClientを切断する場合と、Serverが切断を観測済みの場合を分ける。
 * @observation Client本文、観測済みの成功応答発行、保存改訂、次要求の現在投影。
 * @oracle Client本文0、観測済みなら成功応答発行0。保存を戻さず自動再送しない。
 * @cleanup 各ClientとServerを閉じ、試験の所有領域を回収する。
 * @boundary 実Client／Socket→Transport signal→同期AM保存後の公開。
 */
test("Workbench HTTPは管理保存直後の切断でも保存済み結果を失わない", {
  timeout: 15000,
}, async (t) => {
  for (const mode of ["client", "observed"] as const) {
    await t.test(mode, async (child) => {
      const f = fixture(child);
      const state = JSON.parse(
        fs.readFileSync(f.current, "utf8"),
      ) as AccessManagementState;
      const actor = state.users[0];
      assert.ok(actor);
      actor.role = "manager";
      fs.writeFileSync(f.current, JSON.stringify(state));
      const server = await managementFixture(f, actor.userId);
      try {
        const operationId = randomUUID();
        const requestPath = `/api/users/${actor.userId}`;
        const body = JSON.stringify({
          username: "取消後の保存済み名前",
        });
        let receivedBytes = 0;
        const client = http.request(
          new URL(requestPath, server.baseUrl),
          {
            method: "PATCH",
            headers: {
              cookie: server.cookie,
              origin: server.baseUrl,
              "content-type": "application/json",
              "content-length": Buffer.byteLength(body),
              "X-CRDD-Form-Token": server.formToken,
              "X-CRDD-Operation-Id": operationId,
            },
          },
          (response) => {
            response.on("data", (chunk: Buffer) => {
              receivedBytes += chunk.length;
            });
          },
        );
        client.on("error", () => {});
        const closed = new Promise<void>((resolve) =>
          client.once("close", resolve),
        );
        const rename = fs.renameSync;
        let publications = 0;
        let ownerResponse: http.ServerResponse | undefined;
        let successBodies = 0;
        let observed = false;
        const originalEmit = http.Server.prototype.emit;
        const originalEnd = http.ServerResponse.prototype.end;
        const capture = child.mock.method(
          http.Server.prototype,
          "emit",
          function (
            this: http.Server,
            event: string | symbol,
            ...args: unknown[]
          ) {
            if (event === "request") {
              const [request, response] = args as [
                http.IncomingMessage,
                http.ServerResponse,
              ];
              if (
                request.url === requestPath &&
                request.method === "PATCH" &&
                request.headers.host === new URL(server.baseUrl).host
              )
                ownerResponse = response;
            }
            return Reflect.apply(originalEmit, this, [event, ...args]);
          },
        );
        const emitted = child.mock.method(
          http.ServerResponse.prototype,
          "end",
          function (
            this: http.ServerResponse,
            ...args: Parameters<http.ServerResponse["end"]>
          ) {
            if (
              this === ownerResponse &&
              this.statusCode === 200 &&
              args[0] !== undefined
            )
              successBodies++;
            return originalEnd.apply(this, args);
          },
        );
        try {
          fs.renameSync = (from, to) => {
            rename(from, to);
            if (String(to) === f.current) {
              publications++;
              if (mode === "observed") {
                assert.ok(ownerResponse);
                ownerResponse.destroy();
                observed = ownerResponse.destroyed;
              } else {
                client.destroy();
              }
            }
          };
          client.end(body);
          await closed;
          assert.equal(publications, 1);
          if (mode === "observed") {
            assert.ok(ownerResponse, "管理PATCHの応答を観測");
            assert.equal(observed, true);
            assert.equal(successBodies, 0);
          }
          assert.equal(receivedBytes, 0);
        } finally {
          capture.mock.restore();
          emitted.mock.restore();
          fs.renameSync = rename;
          client.destroy();
          await closed;
        }
        const current = JSON.parse(
          fs.readFileSync(f.current, "utf8"),
        ) as AccessManagementState;
        assert.equal(current.revision, state.revision + 1);
        assert.equal(current.operationId, operationId);
        assert.equal(current.users[0]?.username, "取消後の保存済み名前");
        const response = await fetch(`${server.baseUrl}/api/users`, {
          headers: { cookie: server.cookie },
        });
        const projected = await response.json();
        assert.equal(projected.revision, current.revision);
        assert.equal(projected.users[0].username, "取消後の保存済み名前");
      } finally {
        await server.close();
      }
    });
  }
});

/**
 * 全ロールで現行の本人照会と未登録操作の扱いを確認する。
 * @responsibility MCPの一覧と呼出しで、登録された操作と未登録操作を区別する。
 * @trace RFD-IT-013
 * @trace RCM-IT-010
 * @precondition 自己生成AM領域と既存HTTP Transportを使う。
 * @stimulus developer／manager／administratorで一覧と未登録の操作を要求する。
 * @observation 公開一覧、未知Tool拒否、管理状態改訂。
 * @oracle 現行の本人照会は一覧に含まれ、未登録の操作は一覧にもなく、呼出しは保存なしで拒否する。
 * @cleanup Server closeと所有fixtureの清掃・不存在を確認する。
 * @boundary 現在AM認証→実HTTP→SDKの固定登録。
 */
test("全ロールで現行の本人照会を公開し未登録の操作は状態変更なしで拒否する", async (t) => {
  const f = fixture(t);
  const resolver = fixtureOAuthResolver(f);
  const server = await startMcpAuthenticatedStreamableHttp(resolver, {
    port: 0,
  });
  const base = `http://${server.host}:${server.port}`;
  const state = JSON.parse(
    fs.readFileSync(f.current, "utf8"),
  ) as AccessManagementState;
  const user = state.users[0];
  assert.ok(user);
  const unknown = "crdd.unregistered_operation_fixture";
  try {
    for (const role of ["developer", "manager", "administrator"] as const) {
      user.role = role;
      fs.writeFileSync(f.current, JSON.stringify(state));
      const before = fs.readFileSync(f.current);
      const handler = await resolver(f.mcpToken);
      assert.ok(handler);
      const list = await invokeMcpSource(
        handler,
        {
          ...packet(),
          method: "tools/list",
          params: { _meta: packet().params._meta },
        },
        new AbortController().signal,
      );
      assert.ok("result" in list);
      const names = (list.result as { tools: { name: string }[] }).tools.map(
        ({ name }) => name,
      );
      assert.ok(names.includes("crdd.get_current_access"));
      assert.equal(names.includes(unknown), false);
      const response = await call(base, f.mcpToken, unknown, {});
      assert.equal(response.status, 200);
      assert.equal((await response.json()).error.code, -32602);
      assert.deepEqual(fs.readFileSync(f.current), before);
    }
  } finally {
    assert.equal((await server.close()).cleanupConfirmed, true);
  }
});

/**
 * 活動Ownerへの現在認可接続を実HTTPと自己生成保存領域で確認する。
 * @responsibility 別Projectと空公開範囲を非開示にし、毎Callの許可変更を反映する。
 * @trace RFD-IT-013
 * @trace RFD-IT-019
 * @trace EST-IT-002
 * @precondition 初回完了済み資格と同Projectの二Repository。
 * @stimulus 不存在取得、対象ごとの状態／履歴保存、異Project、登録結合の切断、Gitホスト権限喪失、紐付け失効を送る。
 * @observation 実HTTP応答、全Sourceと実Git改訂、現在Owner、状態・履歴の値と非秘密結果。
 * @oracle 明示Repositoryの状態または履歴だけを搬送し、対象結合喪失時は公開せず、紐付け失効は新規要求を401とする。
 * @cleanup Listener終了後にFixture所有Rootを回収する。
 * @boundary 実HTTP→現在AM認可→実Coordinator保存Reader。
 */
test("共有MCPの実行活動は明示Repositoryと現在のGitホスト権限に従う", async (t) => {
  const f = hostedFixture(t);
  for (const { target } of f.targets) {
    const committed = spawnSync(
      "git",
      [
        "-C",
        target,
        "-c",
        "user.name=Activity Fixture",
        "-c",
        "user.email=activity@example.invalid",
        "commit",
        "--allow-empty",
        "--quiet",
        "-m",
        "fixture",
      ],
      {
        env: fixtureGitEnv(target, "commit"),
        encoding: "utf8",
        windowsHide: true,
      },
    );
    assert.equal(committed.status, 0, committed.stderr);
  }
  const server = await startMcpAuthenticatedStreamableHttp(
    fixtureOAuthResolver(f),
    { port: 0 },
  );
  const base = `http://${server.host}:${server.port}`;
  try {
    const [a, b] = f.targets;
    assert.ok(a && b);
    const response = await call(
      base,
      f.mcpToken,
      aiHistoryOperations.list.tool,
      {
        repositoryId: a.id,
      },
    );
    assert.equal(response.status, 200);
    const text = await response.text();
    const observed = JSON.parse(text).result.structuredContent;
    assert.deepEqual(observed, {
      repositoryId: a.id,
      stages: [],
      nextCursor: null,
    });
    assert.equal(text.includes(f.mcpToken), false);
    for (const target of f.targets)
      assert.equal(text.includes(target.target), false);
    const foreign = await call(
      base,
      f.mcpToken,
      aiHistoryOperations.list.tool,
      {
        projectId: "project.other",
        repositoryId: a.id,
      },
    );
    assert.equal(mcpToolErrorText(await foreign.json()), "Invalid arguments");
    const repository = getRepository(a.target);
    assert.equal(repository.status, "completed");
    if (repository.status !== "completed")
      throw Error("fixture_repository_invalid");
    const history = {
      attemptId: "attempt.history",
      taskId: "task.history",
      objectiveId: "objective.fixture",
      startedAt: "2026-10-12T00:00:00.000Z",
      end: { endedAt: "2026-10-12T00:00:02.000Z", status: "completed" },
      stages: [
        {
          role: "executor",
          round: 0,
          provider: "codex",
          model: "fixture-model",
          reasoningEffort: "medium",
          startedAt: "2026-10-12T00:00:00.000Z",
          end: {
            endedAt: "2026-10-12T00:00:01.000Z",
            elapsedMs: 1000,
            status: "completed",
          },
        },
      ],
    } satisfies Parameters<typeof storeFixtureAttempt>[1];
    const stageId = "attempt.history.executor.0";
    const ei = getRepository(b.target);
    assert.equal(ei.status, "completed");
    if (ei.status !== "completed") throw new Error("fixture_ei_root_invalid");
    assert.equal(
      storeFixtureAttempt(ei.capability, history).status,
      "completed",
    );
    assert.equal(
      storeFixtureAttempt(repository.capability, history).status,
      "completed",
    );
    const presentResponse = await call(
      base,
      f.mcpToken,
      aiHistoryOperations.list.tool,
      {
        repositoryId: a.id,
      },
    );
    const presentText = await presentResponse.text();
    const present = JSON.parse(presentText).result.structuredContent;
    assert.equal(present.repositoryId, a.id);
    assert.equal(present.stages[0]?.stageId, stageId);
    const historyResult = await call(
      base,
      f.mcpToken,
      aiHistoryOperations.list.tool,
      {
        repositoryId: b.id,
      },
    );
    const historyEvents = (await historyResult.json()).result.structuredContent
      .stages;
    assert.deepEqual(historyEvents, [
      {
        stageId,
        attemptId: "attempt.history",
        taskId: "task.history",
        objectiveId: "objective.fixture",
        role: "executor",
        round: 0,
        provider: "codex",
        model: "fixture-model",
        reasoningEffort: "medium",
        startedAt: "2026-10-12T00:00:00.000Z",
        endedAt: "2026-10-12T00:00:01.000Z",
        elapsedMs: 1000,
        status: "completed",
        failureCategory: null,
        inputTokens: null,
        outputTokens: null,
        cacheReadTokens: null,
        cacheWriteTokens: null,
        providerDurationMs: null,
        cost: null,
      },
    ]);
    const historyDirectory = path.join(
      b.target,
      ".crdd",
      "execution-intelligence",
    );
    const [historyName] = fs
      .readdirSync(historyDirectory)
      .filter((name) => name.endsWith(".jsonl"));
    assert.ok(historyName);
    const historyFile = path.join(historyDirectory, historyName);
    const initialHistory = fs.readFileSync(historyFile);
    assert.equal(
      storeFixtureAttempt(ei.capability, {
        ...history,
        attemptId: "attempt.history.second",
        startedAt: "2026-10-12T00:01:00.000Z",
        end: { endedAt: "2026-10-12T00:01:02.000Z", status: "completed" },
        stages: history.stages.map((stage) => ({
          ...stage,
          startedAt: "2026-10-12T00:01:00.000Z",
          end: { ...stage.end, endedAt: "2026-10-12T00:01:01.000Z" },
        })),
      }).status,
      "completed",
    );
    try {
      const logo = "04_UI/Definitions/UI-000024/Assets/Logos/crdd.jpg";
      fs.mkdirSync(path.dirname(path.join(b.target, logo)), {
        recursive: true,
      });
      fs.copyFileSync(
        path.resolve(import.meta.dirname, "../../../..", logo),
        path.join(b.target, logo),
      );
      const local = await startWorkbench({
        workbenchAssets: testWorkbenchAssets,
        workingDirectory: b.target,
      });
      try {
        const activityPath = `/api/repositories/${b.id}/ai-history`;
        const readHttp = async (cursor?: string) => {
          const reply = await fetch(
            `${local.baseUrl}${activityPath}?${new URLSearchParams({ limit: "1", ...(cursor ? { cursor } : {}) })}`,
          );
          assert.equal(reply.status, 200);
          return reply.json();
        };
        const readMcp = async (cursor?: string) =>
          (
            await (
              await call(base, f.mcpToken, aiHistoryOperations.list.tool, {
                repositoryId: b.id,
                limit: 1,
                ...(cursor ? { cursor } : {}),
              })
            ).json()
          ).result.structuredContent;
        const [httpFirst, mcpFirst] = await Promise.all([
          readHttp(),
          readMcp(),
        ]);
        assert.deepEqual(httpFirst, mcpFirst);
        assert.equal(httpFirst.stages.length, 1);
        assert.ok(httpFirst.nextCursor);
        assert.ok(mcpFirst.nextCursor);
        const [httpNext, mcpNext] = await Promise.all([
          readHttp(mcpFirst.nextCursor),
          readMcp(httpFirst.nextCursor),
        ]);
        assert.deepEqual(httpNext, mcpNext);
        assert.equal(httpNext.stages.length, 1);
        assert.equal(httpNext.stages[0].stageId, stageId);
        assert.notEqual(
          httpNext.stages[0].stageId,
          httpFirst.stages[0].stageId,
        );
        assert.equal(httpNext.nextCursor, null);
        const detail = await (
          await fetch(`${local.baseUrl}${activityPath}/attempt.history`)
        ).json();
        assert.deepEqual(
          detail,
          (
            await (
              await call(base, f.mcpToken, aiHistoryOperations.read.tool, {
                repositoryId: b.id,
                attemptId: "attempt.history",
              })
            ).json()
          ).result.structuredContent,
        );
        assert.equal(detail.status, "completed");
        assert.deepEqual(detail.stages, historyEvents);
        assert.equal(
          (await fetch(`${local.baseUrl}${activityPath}/attempt.absent`))
            .status,
          404,
        );
        const readLocalMcp = (args: Record<string, unknown>) =>
          invokeMcpRequest(
            {
              jsonrpc: "2.0",
              id: 1,
              method: "tools/call",
              params: {
                name: aiHistoryOperations.list.tool,
                arguments: args,
                _meta: {
                  "io.modelcontextprotocol/protocolVersion":
                    MCP_COORDINATOR_PROTOCOL_VERSION,
                  "io.modelcontextprotocol/clientCapabilities": {},
                },
              },
            },
            {
              aiHistory: {
                repository: { scope: "local", repositoryRoot: b.target },
              },
            },
            new AbortController().signal,
          );
        for (const limit of [undefined, 50]) {
          const http = await fetch(
            `${local.baseUrl}${activityPath}${limit === undefined ? "" : `?limit=${limit}`}`,
          );
          assert.equal(http.status, 200);
          const mcp = await readLocalMcp(limit === undefined ? {} : { limit });
          assert.ok("result" in mcp);
          assert.deepEqual(
            (mcp.result as { structuredContent: unknown }).structuredContent,
            await http.json(),
          );
        }
        for (const limit of [0, 1.5, 51]) {
          const http = await fetch(
            `${local.baseUrl}${activityPath}?limit=${limit}`,
          );
          assert.equal(http.status, 400);
          await http.json();
          assert.equal(
            mcpToolErrorText(await readLocalMcp({ limit })),
            "Invalid arguments",
          );
        }
        const invalid = await fetch(
          `${local.baseUrl}${activityPath}?cursor=invalid`,
        );
        assert.equal(invalid.status, 400);
        assert.deepEqual(await invalid.json(), { error: "invalid_request" });
        assert.equal(
          mcpToolErrorText(await readLocalMcp({ cursor: "invalid" })),
          "Invalid arguments",
        );
      } finally {
        await local.close();
      }
    } finally {
      fs.writeFileSync(historyFile, initialHistory);
    }
    assert.equal(presentText.includes(f.mcpToken), false);
    for (const target of f.targets)
      assert.equal(presentText.includes(target.target), false);
    const state = JSON.parse(
      fs.readFileSync(f.current, "utf8"),
    ) as AccessManagementState;
    const registration = state.registeredRepositories.find(
      ({ repositoryId }) => repositoryId === a.id,
    );
    assert.ok(registration);
    state.registeredRepositories = state.registeredRepositories.filter(
      (entry) => entry !== registration,
    );
    state.revision++;
    state.operationId = randomUUID();
    const authorizedHistoryFile = path.join(
      a.target,
      ".crdd",
      "execution-intelligence",
      historyName,
    );
    const open = fs.openSync;
    let revokedDuringObservation = false;
    const revoke = t.mock.method(
      fs,
      "openSync",
      (...args: Parameters<typeof open>) => {
        const descriptor = open(...args);
        if (
          args[0] === authorizedHistoryFile &&
          args[1] === "r" &&
          !revokedDuringObservation
        ) {
          fs.writeFileSync(f.current, JSON.stringify(state));
          revokedDuringObservation = true;
        }
        return descriptor;
      },
    );
    let withheldText: string;
    try {
      const withheld = await call(
        base,
        f.mcpToken,
        aiHistoryOperations.list.tool,
        {
          repositoryId: a.id,
        },
      );
      assert.equal(withheld.status, 200);
      withheldText = await withheld.text();
    } finally {
      revoke.mock.restore();
    }
    assert.ok(revokedDuringObservation);
    const withheld = JSON.parse(withheldText);
    assert.equal(mcpToolErrorText(withheld), "Tool execution failed");
    assert.equal(withheld.result.structuredContent, undefined);
    for (const nonPublic of [a.id, b.id, "objective.fixture", stageId])
      assert.equal(withheldText.includes(nonPublic), false);
    const partial = await call(
      base,
      f.mcpToken,
      aiHistoryOperations.list.tool,
      {
        repositoryId: b.id,
      },
    );
    const partialText = await partial.text();
    const remaining = JSON.parse(partialText).result.structuredContent;
    assert.equal(remaining.repositoryId, b.id);
    assert.deepEqual(
      remaining.stages.filter(
        (entry: { attemptId: string }) => entry.attemptId === "attempt.history",
      ),
      historyEvents,
    );
    assert.equal(partialText.includes(a.id), false);
    assert.equal(partialText.includes("milestone.fixture"), false);
    f.permissions.clear();
    const denied = await call(base, f.mcpToken, aiHistoryOperations.list.tool, {
      repositoryId: b.id,
    });
    const deniedBody = await denied.text();
    assert.equal(JSON.parse(deniedBody).result.isError, true);
    for (const target of f.targets)
      assert.equal(deniedBody.includes(target.id), false);
    revokeFixtureBinding(state);
    fs.writeFileSync(f.current, JSON.stringify(state));
    assert.equal(
      (
        await call(base, f.mcpToken, aiHistoryOperations.list.tool, {
          repositoryId: b.id,
        })
      ).status,
      401,
    );
  } finally {
    assert.equal((await server.close()).cleanupConfirmed, true);
  }
});

/** Workspaceの公開入力を公式SDKで拒否し、対象の認可・操作を開始しない。 @trace EST-IT-002 */
test("Workspace登録Toolは不正なID・Gitオブジェクトを処理開始前に拒否する", async () => {
  let toolStarts = 0;
  const factory = createMcpServerFactory({
    workAttempts: {
      repository: { kind: "local", directory: process.cwd() },
    },
  });
  const observedFactory: typeof factory = {
    ...factory,
    createServer: (request, signal, observe, authorization) =>
      factory.createServer(
        request,
        signal,
        (effect, sdkSignal) => {
          toolStarts++;
          observe?.(effect, sdkSignal);
        },
        authorization,
      ),
  };
  const target = {
    repositoryId: "repository.a",
    workspaceId: "00000000-0000-4000-8000-000000000001",
  };
  const invoke = (name: string, fields: Record<string, unknown>) =>
    invokeMcpSource(
      observedFactory,
      {
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: {
          _meta: {
            "io.modelcontextprotocol/protocolVersion":
              MCP_COORDINATOR_PROTOCOL_VERSION,
            "io.modelcontextprotocol/clientCapabilities": {},
          },
          name,
          arguments: {
            repositoryId: target.repositoryId,
            workspaceId: target.workspaceId,
            ...fields,
          },
        },
      },
      new AbortController().signal,
    );
  for (const [name, fields] of [
    ["crdd.list_workspace_changes", { repositoryId: "invalid/repository" }],
    ["crdd.list_workspace_changes", { workspaceId: "invalid-id" }],
    [
      "crdd.merge_workspace",
      { sourceWorkspaceId: "direct", sourceCommit: "not-a-commit" },
    ],
  ] as const) {
    assert.ok(isMcpInvalidArguments(await invoke(name, fields), name));
  }
  assert.equal(toolStarts, 0);
  await invoke("crdd.list_workspace_changes", {});
  assert.equal(toolStarts, 1);
});

/**
 * 両公開入口を同じ実Git／Writer／現在認可へ接続する。
 * @responsibility Transportの違いで業務処理と認可を複製しないことを反証する。
 * @trace CPR-IT-001
 * @trace CPR-IT-004
 * @trace CPR-IT-006
 * @trace EST-IT-002
 * @precondition 自己生成AM、二Repositoryと二受付。
 * @stimulus 三Role、management限定、余分なfield、作成・差分・破棄。
 * @observation 実HTTP、実Gitの作業領域、認可拒否と他Root無変更。
 * @oracle development許可時だけ同一Ownerへ処置する。
 * @cleanup 両Listener終了後fixtureのexact Rootを回収する。
 * @boundary loopback HTTP、実Git、Snapshot。外部AI／Dockerなし。
 */
test("WorkspaceはWorkbenchとMCPから同じ現在認可・実Gitへ接続する", async (t) => {
  const f = fixture(t);
  const hosted = hostedFixture(t, f.targets);
  const [target, other] = f.targets;
  assert.ok(target && other);
  const assertOtherStorageUntouched = () => {
    assert.equal(
      fs.existsSync(path.join(other.target, ".crdd", "workspaces")),
      false,
    );
  };
  assertOtherStorageUntouched();
  /**
   * 公開Workspace試験の対象Repositoryへ固定Git要求を出す。
   * @responsibility 公開Workspace試験の対象Repositoryへ固定Git要求を出す。
   * @trace CPR-IT-001
   * @trace CPR-IT-004
   * @trace CPR-IT-006
   * @precondition 自己生成targetと固定argv。
   * @stimulus hooksと署名を無効化してGitを同期実行する。
   * @observation 終了statusとtrim済みstdout。
   * @oracle status0だけを正常なGit観測として返す。
   * @cleanup Server終了後にfixtureが所有Rootを回収する。
   * @boundary 合成Repositoryのlocal Git。外部AIなし。
   */
  const run = (args: string[]) => {
    const result = spawnSync(
      "git",
      [
        "-C",
        target.target,
        "-c",
        "core.hooksPath=NUL",
        "-c",
        "commit.gpgSign=false",
        ...args,
      ],
      {
        env: fixtureGitEnv(target.target, args),
        encoding: "utf8",
        windowsHide: true,
        timeout: 10000,
      },
    );
    assert.equal(result.status, 0, result.stderr);
    return result.stdout.trim();
  };
  run(["symbolic-ref", "HEAD", "refs/heads/main"]);
  run(["config", "user.name", "Surface Test"]);
  run(["config", "user.email", "test@example.invalid"]);
  fs.mkdirSync(path.join(target.target, ".git", "info"), { recursive: true });
  fs.writeFileSync(path.join(target.target, ".git", "info", "exclude"), "");
  fs.writeFileSync(path.join(target.target, ".gitignore"), ".crdd/\n");
  fs.writeFileSync(path.join(target.target, "source.txt"), "base\n");
  const namedSecret = "API_KEY=synthetic_value_123456789";
  fs.writeFileSync(
    path.join(target.target, "secret.txt"),
    `heading\n${namedSecret}\n`,
  );
  run(["add", "."]);
  run(["commit", "-m", "base"]);
  const base = run(["rev-parse", "HEAD"]);
  const mcpBase = await openFixtureMcp(hosted, f.listeners);
  const wb = await startWorkbench({
    workbenchAssets: testWorkbenchAssets,
    workingDirectory: target.target,
  });
  let closing: Promise<void> | undefined;
  const closeWorkbench = () => (closing ??= wb.close());
  f.listeners.push(closeWorkbench);
  try {
    const state = JSON.parse(
      fs.readFileSync(hosted.current, "utf8"),
    ) as AccessManagementState;
    const actor = state.users[0];
    assert.ok(actor);
    const workspaceId = randomUUID();
    const common = { workspaceId };
    const api = `${wb.baseUrl}/api/repositories/${target.id}`;
    const sessionResponse = await fetch(`${wb.baseUrl}/api/session`);
    assert.equal(sessionResponse.status, 200);
    const { actionToken } = await sessionResponse.json();
    assert.match(actionToken, /^[\w-]{43}$/u);
    const headers = {
      origin: wb.baseUrl,
      "x-crdd-action-token": actionToken,
      "content-type": "application/json",
    };
    /**
     * 現在資格とRepository IDでWorkspace MCP要求を送る。
     * @responsibility 現在資格とRepository IDでWorkspace MCP要求を送る。
     * @trace CPR-IT-001
     * @trace CPR-IT-004
     * @trace CPR-IT-006
     * @trace EST-IT-002
     * @precondition 起動済み認証HTTPと固定token・target ID。
     * @stimulus 読取り操作と管理操作に対応するToolへcommandを渡す。
     * @observation HTTPとMCPの公開JSON結果。
     * @oracle 選択Repositoryだけに配送し不正・失効結果を補完しない。
     * @cleanup 呼出し元がServerをcloseし所有fixtureを回収する。
     * @boundary 実HTTP→認可→Workspace Owner。Providerは呼ばない。
     */
    type WorkspaceRequest = Record<string, unknown> & {
      operation: "get" | "update";
    };
    const sendMcp = async ({ operation, ...args }: WorkspaceRequest) =>
      (
        await call(
          mcpBase,
          hosted.mcpToken,
          workspaceOperations[operation].tool,
          {
            repositoryId: target.id,
            ...args,
          },
        )
      ).json();
    const sendWb = async (
      { operation, ...args }: WorkspaceRequest,
      extra: Record<string, string> = {},
    ) => {
      const route = executionHttpOperations.find(
        (item) =>
          item.operation ===
          (operation === "update" ? "updateWorkspace" : "workspaceDetails"),
      );
      assert.ok(route);
      let resource = route.path.replace(":repositoryId", target.id);
      if (resource.includes(":workspaceId")) {
        assert.equal(typeof args.workspaceId, "string");
        resource = resource.replace(":workspaceId", String(args.workspaceId));
        delete args.workspaceId;
      }
      const input = { ...args, ...extra };
      if (route.method === "get") {
        const query = new URLSearchParams();
        for (const [key, value] of Object.entries(input))
          if (value !== null) query.set(key, String(value));
        return fetch(`${wb.baseUrl}${resource}?${query}`);
      }
      return fetch(`${wb.baseUrl}${resource}`, {
        method: route.method.toUpperCase(),
        headers,
        body: JSON.stringify(input),
      });
    };
    assert.ok(
      isMcpInvalidArguments(
        await sendMcp({
          ...common,
          operation: "get",
          ownerRoot: target.target,
        }),
        "crdd.get_workspace",
      ),
    );
    assert.equal(
      (
        await sendWb(
          { ...common, operation: "get" },
          { referencesReleased: "true" },
        )
      ).status,
      400,
    );
    run(["update-ref", "refs/heads/selected", base]);
    fs.writeFileSync(path.join(target.target, "untracked.txt"), "untracked\n");
    const index = fs.readFileSync(path.join(target.target, ".git", "index"));
    const creation = {
      ...common,
      baseBranch: "selected",
      baseCommit: base,
      name: "共有作業",
    };
    const created = await fetch(`${api}/workspaces`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        ...creation,
        acceptUncommittedChangesExcluded: true,
      }),
    });
    assert.equal(created.status, 201, await created.text());
    const tree = path.join(
      target.target,
      ".crdd",
      "workspaces",
      workspaceId,
      "worktree",
    );
    assert.equal(run(["-C", tree, "rev-parse", "HEAD"]), base);
    assert.equal(run(["rev-parse", "HEAD"]), base);
    assert.deepEqual(
      fs.readFileSync(path.join(target.target, ".git", "index")),
      index,
    );
    assert.equal(
      fs.readFileSync(path.join(tree, "source.txt"), "utf8").trim(),
      "base",
    );
    assert.equal(fs.existsSync(path.join(tree, "untracked.txt")), false);
    fs.unlinkSync(path.join(target.target, "untracked.txt"));
    const restRead = await sendWb({
      workspaceId,
      operation: "get",
    });
    assert.equal(restRead.status, 200, await restRead.clone().text());
    const restRename = await sendWb({
      workspaceId,
      operation: "update",
      name: "改名した共有作業",
    });
    assert.equal(restRename.status, 200, await restRename.clone().text());
    const view = (await restRename.json()).workspace;
    assert.deepEqual(view, { workspaceId, name: "改名した共有作業" });
    const mcpUpdate = await sendMcp({
      workspaceId,
      operation: "update",
      name: "MCPから改名した共有作業",
    });
    const updatedView = { workspaceId, name: "MCPから改名した共有作業" };
    assert.deepEqual(mcpUpdate.result?.structuredContent, {
      status: "renamed",
      workspace: updatedView,
    });
    fs.writeFileSync(path.join(tree, "secret.txt"), "not staged\n");
    fs.writeFileSync(path.join(tree, "source.txt"), "selected\n");
    const unchanged = (
      await sendMcp({
        workspaceId,
        operation: "get",
      })
    ).result.structuredContent;
    assert.deepEqual(unchanged, updatedView);
    assert.equal(run(["rev-parse", "HEAD"]), base);
    const readCommand = {
      operation: "get" as const,
      workspaceId,
    };
    for (const role of ["developer", "manager", "administrator"] as const) {
      actor.role = role;
      state.revision++;
      state.operationId = randomUUID();
      fs.writeFileSync(hosted.current, JSON.stringify(state));
      const mcpRead = await sendMcp(readCommand);
      assert.ok(mcpRead.result?.structuredContent, JSON.stringify(mcpRead));
      const httpRead = await sendWb(readCommand);
      assert.equal(httpRead.status, 200);
      assert.deepEqual(await httpRead.json(), mcpRead.result.structuredContent);
    }
    hosted.permissions.delete(target.id);
    const deniedWorkspace = await sendMcp(readCommand);
    assert.equal(deniedWorkspace.result.isError, true);
    assert.deepEqual(deniedWorkspace.result.structuredContent, {
      status: "blocked",
      reason: "not_authorized",
    });
    hosted.permissions.set(target.id, "write");
    const entry = path.resolve(
      import.meta.dirname,
      "../../../../template/tools/crdd-server.ts",
    );
    const localMcp = spawnSync(process.execPath, [entry, "--mcp-stdio"], {
      cwd: target.target,
      env: { ...process.env, ...testWorkbenchAssetEnvironment },
      input: `${JSON.stringify(packet("crdd.get_workspace", { repositoryId: target.id, workspaceId }))}\n`,
      encoding: "utf8",
      windowsHide: true,
      timeout: 10000,
    });
    assert.equal(localMcp.status, 0, localMcp.stderr);
    const localResult = JSON.parse(localMcp.stdout);
    assert.ok(
      localResult.result?.structuredContent,
      JSON.stringify(localResult),
    );
    const logo = "04_UI/Definitions/UI-000024/Assets/Logos/crdd.jpg";
    fs.mkdirSync(path.dirname(path.join(target.target, logo)), {
      recursive: true,
    });
    fs.copyFileSync(
      path.resolve(import.meta.dirname, "../../../..", logo),
      path.join(target.target, logo),
    );
    {
      const workspacePath = `/api/repositories/${target.id}/workspaces/${workspaceId}`;
      const localRead = await requestTransport(wb.baseUrl, workspacePath);
      assert.equal(localRead.status, 200);
      assert.deepEqual(
        JSON.parse(localRead.body.toString()),
        localResult.result.structuredContent,
      );
      const rejectedHost = await requestTransport(
        wb.baseUrl,
        workspacePath,
        "GET",
        undefined,
        {
          Host: "not-the-startup-host.example",
        },
      );
      assert.equal(rejectedHost.status, 403);
      const rejectedOrigin = await requestTransport(
        wb.baseUrl,
        workspacePath,
        "GET",
        undefined,
        {
          Origin: "https://unrelated.example",
        },
      );
      assert.equal(rejectedOrigin.status, 403);
    }
    assert.doesNotMatch(
      JSON.stringify(unchanged),
      /candidate-index|repositoryBindingId|ownerRepositoryRoot/u,
    );
    assertOtherStorageUntouched();
    const hostedState = JSON.parse(
      fs.readFileSync(hosted.current, "utf8"),
    ) as AccessManagementState;
    revokeFixtureBinding(hostedState);
    hostedState.revision++;
    hostedState.operationId = randomUUID();
    fs.writeFileSync(hosted.current, JSON.stringify(hostedState));
    assert.equal(
      (
        await call(mcpBase, hosted.mcpToken, workspaceOperations.get.tool, {
          repositoryId: target.id,
          workspaceId,
        })
      ).status,
      401,
    );
  } finally {
    await closeWorkbench();
  }
});

/**
 * 認証済み二Repositoryの実保存fixtureを用意する。
 * @responsibility 認証済み二Repositoryの実保存fixtureを用意する。
 * @trace EST-IT-002
 * @trace CPR-IT-010
 * @trace CPR-IT-012
 * @trace RFD-IT-013
 * @trace RFD-IT-021
 * @precondition Repository直下tests領域が非linkの通常Directory。
 * @stimulus AM初期化、固定資格、合成Git RootとProject Contextを作る。
 * @observation 検証済みStore Root、tokenと二つの対象。
 * @oracle 指定した初期化段階・Role・公開範囲を実Readerが読める。
 * @cleanup t.afterでexact所有Directoryだけを削除し不存在を確認する。
 * @boundary 実AM・Filesystem・local Git。tokenを公開本文やログへ出さない。
 */
type AccessTarget = {
  id: string;
  target: string;
  body: string;
  context: string;
};

function fixture(
  t: TestContext,
  completed = true,
  sharedTargets?: readonly AccessTarget[],
) {
  const repository = path.resolve(import.meta.dirname, "../../../..");
  assert.ok(fs.statSync(path.join(repository, ".git")).isDirectory());
  const area = createRepositoryTestDirectory("mcp-access-context-");
  const directory = area.path;
  const listeners: Array<() => Promise<void>> = [];
  t.after(async () => {
    const closed = await Promise.allSettled(
      listeners.map(async (close) => close()),
    );
    const errors = closed.flatMap((result) =>
      result.status === "rejected" ? [result.reason] : [],
    );
    if (errors.length)
      throw new AggregateError(errors, "access_fixture_close_unconfirmed");
    area.cleanup();
  });
  const { root, directory: store } = prepareAccessStore(directory);
  const attempt = randomUUID();
  const userId = randomUUID();
  const token = "synthetic-invalid-bearer";
  const accountBindingId = randomUUID();
  const current = path.join(store, "access-management.json");
  const initial: AccessManagementState = {
    contract: "crdd-access-management/state",
    revision: 3,
    operationId: randomUUID(),
    users: [
      {
        userId,
        username: "試験管理者",
        role: "administrator",
        accountLinks: [
          {
            issuer: "https://accounts.google.com",
            subject: userId,
            accountBindingId,
          },
        ],
      },
    ],
    registeredRepositories: [],
    initialization: {
      stage: "completed",
      attemptId: attempt,
      initialUserId: userId,
      connection: "account_confirmed",
    },
  };
  fs.writeFileSync(
    current,
    JSON.stringify(completed ? initial : { ...initial, revision: 0 }),
  );
  const targets =
    sharedTargets ??
    ["repository.a", "repository.b"].map((id) => {
      const target = path.join(directory, id);
      fs.mkdirSync(target);
      const git = spawnSync("git", ["init", "--quiet", target], {
        env: fixtureGitEnv(target, "init"),
        encoding: "utf8",
      });
      assert.equal(git.status, 0, git.stderr);
      fs.mkdirSync(path.join(target, ".crdd", "config"), { recursive: true });
      fs.writeFileSync(
        path.join(target, ".crdd", "config", "repository-manifest.json"),
        JSON.stringify({
          projectId: "project.fixture",
          repositoryId: id,
          repositoryRole: "development",
        }),
      );
      const context =
        `# Project Context\n\nProject ID: project.fixture\nRepository ID: ${id}\nRepository Role: development\n` +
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
          .join("");
      const body = path.join(target, "PROJECT_CONTEXT.md");
      fs.writeFileSync(body, context);
      return { id, target, body, context };
    });
  if (completed) {
    const state = JSON.parse(
      fs.readFileSync(current, "utf8"),
    ) as AccessManagementState;
    const user = state.users[0];
    assert.ok(user);
    let revision = state.revision;
    for (const target of targets) {
      assert.equal(
        registerRepository(
          root,
          {
            kind: "account",
            userId: user.userId,
            accountBindingId,
            expiresAt: Date.now() + 60_000,
          },
          revision++,
          randomUUID(),
          target.id,
          target.target,
          (directory) => {
            const observed = observeRegistrationDirectory(directory);
            return (
              observed && {
                ...observed,
                hostedRepository: {
                  provider: "github",
                  host: "github.com",
                  repositoryId: String(revision),
                  providerData: { installationId: "24" },
                },
              }
            );
          },
          readRegistrationManifest,
        ).status,
        "completed",
      );
    }
    const ready = JSON.parse(
      fs.readFileSync(current, "utf8"),
    ) as AccessManagementState;
    const actor = ready.users[0];
    assert.ok(actor);
    actor.role = "developer";
    // 登録は常にホストと結合する。本人の連携有無はResolverの設定で区別する。
    fs.writeFileSync(current, JSON.stringify(ready));
  }
  return {
    root,
    token,
    mcpToken: randomUUID(),
    directory,
    repositoryScope: createRepositoryScope([
      ...new Set(targets.map(({ target }) => path.dirname(target))),
    ]),
    userId,
    accountBindingId,
    current,
    targets,
    listeners,
  };
}

/** 実通信をせず、本人の実効権限を返す。 */
function hostedFixture(
  t: TestContext,
  sharedTargets?: readonly AccessTarget[],
  host = "git.example.test",
) {
  const input = fixture(t, true, sharedTargets);
  const providerId = host === "github.com" ? "github" : "fixture";
  const hostToken = randomUUID();
  const permissions = new Map<string, "read" | "write" | "unavailable">();
  let observedAccess = 0;
  const state = JSON.parse(
    fs.readFileSync(input.current, "utf8"),
  ) as AccessManagementState;
  for (const entry of state.registeredRepositories) {
    const id = entry.repositoryId;
    const remote = `https://${host}/fixture/${id}.git`;
    const git = spawnSync(
      "git",
      [
        "-C",
        entry.repositoryRoot,
        "config",
        "--local",
        "remote.origin.url",
        remote,
      ],
      { env: fixtureGitEnv(entry.repositoryRoot, "config"), encoding: "utf8" },
    );
    assert.equal(git.status, 0, git.stderr);
    entry.hostedRepository = {
      provider: providerId,
      host,
      repositoryId: id,
      providerData: {},
    };
    permissions.set(id, "write");
  }
  fs.writeFileSync(input.current, JSON.stringify(state));
  const provider: GitHostProvider<null> = {
    id: providerId,
    displayName: "Fixture",
    acceptsHost: (value) => value === host,
    parseConfiguration: () => null,
    bind: () => ({
      createLinkFlow: () => {
        throw new Error("fixture_not_interactive");
      },
      readRepositoryName: (remote) => new URL(remote).pathname.slice(1, -4),
      observeBinding: async () => null,
      observeAccess: async ({ reference, userAccessToken }) => {
        observedAccess++;
        if (userAccessToken !== hostToken) return { status: "denied" };
        const permission = permissions.get(reference.repositoryId);
        if (!permission) return { status: "denied" };
        if (permission === "unavailable") return { status: "unavailable" };
        return {
          status: "allowed",
          read: true,
          write: permission === "write",
          name: `fixture/${reference.repositoryId}`,
        };
      },
    }),
  };
  const [bound] = configureGitHosts(
    [{ host, provider: provider.id, providerData: {} }],
    new Map([[provider.id, defineGitHostProvider(provider)]]),
  ).map(createGitHostRuntime);
  assert.ok(bound);
  const hostAccess: NonNullable<
    Parameters<typeof createFixtureOAuthResolver>[2]
  > = {
    hasCurrentToken: (token) => token === input.mcpToken,
    readGitHost: (hostname) => (hostname === host ? bound : undefined),
    repositoryScope: input.repositoryScope,
    readGrantHostReference: (token, _subject, hostname) =>
      token === input.mcpToken && hostname === host
        ? "fixture-reference"
        : null,
    read: (hostname, reference, binding) =>
      hostname === host &&
      reference === "fixture-reference" &&
      binding.userId === input.userId &&
      binding.accountBindingId === input.accountBindingId
        ? hostToken
        : null,
  };
  return {
    ...input,
    permissions,
    hostAccess,
    observeAccessCalls: () => observedAccess,
  };
}

/** 合成の照会結果だけを返す。認証経路は現行のMCP OAuthを通す。 */
function fixtureOAuthResolver(
  input: ReturnType<typeof fixture> & {
    hostAccess?: Parameters<typeof createFixtureOAuthResolver>[2];
  },
  workAttemptRuns?: Parameters<typeof createFixtureOAuthResolver>[3],
) {
  const resolver = createFixtureOAuthResolver(
    input.root,
    async (candidate) =>
      candidate === input.mcpToken
        ? {
            status: "completed",
            subject: `${input.userId}:${input.accountBindingId}`,
            expiresAt: Date.now() + 60_000,
          }
        : { status: "rejected" },
    input.hostAccess,
    workAttemptRuns,
  );
  return (token: string, signal = new AbortController().signal) =>
    resolver(token, signal);
}

/** 合成OAuthのMCP Listenerを、内部HTTP比較のListenerとは別に所有する。 */
async function openFixtureMcp(
  input: ReturnType<typeof fixture>,
  listeners = input.listeners,
) {
  const server = await startMcpAuthenticatedStreamableHttp(
    fixtureOAuthResolver(input),
    { port: 0 },
  );
  listeners.push(async () => {
    assert.equal((await server.close()).cleanupConfirmed, true);
  });
  return `http://${server.host}:${server.port}`;
}

/** 旧HTTP側の資格とは独立して、同じ利用者の外部アカウントの結合を失効させる。 */
function revokeFixtureBinding(state: AccessManagementState) {
  const actor = state.users[0];
  assert.ok(actor);
  delete actor.accountLinks;
}

/**
 * 内容・非鍵管理ToolのJSON-RPC要求を作る。
 * @responsibility 実HTTPと直接Handlerで同じwire入力を使用する。
 * @trace RFD-IT-021
 * @trace EST-IT-010
 * @trace PPR-IT-002
 * @trace CPR-IT-010
 * @trace CPR-IT-012
 * @precondition 宣言済みToolと対応引数を指定する。
 * @stimulus 閉じたEnvelopeとProtocol metadataを構築する。
 * @observation JSON-RPC結果へ同じidが戻る。
 * @oracle Token・RootはTool引数へ含めない。
 * @cleanup N/A: メモリ値だけ。
 * @boundary MCP入力Schema。
 */
function packet(
  tool = projectContextOperations.read.tool as string,
  args?: Record<string, unknown>,
) {
  return {
    jsonrpc: "2.0",
    id: 1,
    method: "tools/call",
    params: {
      name: tool,
      arguments:
        args ??
        (tool === projectContextOperations.list.tool
          ? {}
          : { projectId: "project.fixture" }),
      _meta: {
        "io.modelcontextprotocol/protocolVersion":
          MCP_COORDINATOR_PROTOCOL_VERSION,
        "io.modelcontextprotocol/clientCapabilities": {},
      },
    },
  };
}

/**
 * 認証済みHTTPで内容Toolを呼ぶ。
 * @responsibility 既存TransportのHeader・本文検査を迂回しない。
 * @trace RFD-IT-021
 * @trace EST-IT-010
 * @trace PPR-IT-002
 * @trace CPR-IT-010
 * @trace CPR-IT-012
 * @trace EST-IT-002
 * @precondition 起動済みloopback Listener。
 * @stimulus Bearerと固定metadataをPOSTする。
 * @observation HTTP statusとMCP body。
 * @oracle 秘密は認証Headerだけへ渡す。
 * @cleanup 呼出側がServerをcloseしてjoinする。
 * @boundary 実HTTP→MCP Adapter。
 */
function call(
  base: string,
  token: string,
  tool = projectContextOperations.read.tool as string,
  args?: Record<string, unknown>,
) {
  return fetch(`${base}/mcp`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      accept: "application/json, text/event-stream",
      "content-type": "application/json",
      "mcp-protocol-version": MCP_COORDINATOR_PROTOCOL_VERSION,
      "mcp-method": "tools/call",
      "mcp-name": tool,
    },
    body: JSON.stringify(packet(tool, args)),
  });
}

/**
 * Project拘束を検証するTopic本文を作る。
 * @responsibility 改訂・状態と明示Projectを持つ固定入力を提供する。
 * @trace CPR-IT-010
 * @trace CPR-IT-012
 * @precondition 自己生成Repositoryのみで使用する。
 * @stimulus 指定改訂とProjectの本文を構成する。
 * @observation Parserと実保存結果。
 * @oracle Project以外の必須Meaningを欠落させない。
 * @cleanup N/A: メモリ文字列のみ。
 * @boundary 同Projectの固定Markdown入力生成だけ。保存・公開は呼出し元が検証する。
 */
function topicMarkdown(
  revision = 1,
  project = "project.fixture",
  state = "open",
) {
  return `# Topic\n\n成果物種別: Topic\nTopic ID: \`TOPIC-000042\`\nProject ID: \`${project}\`\n状態: \`${state}\`\n改訂: \`${revision}\`\n維持責任者: \`PM\`\n\n## 1. 現在の論点\n\n### 結論\n\nHTTP接続を確認する。\n\n## 3. 関係\n\n| 関係種別 | 対象ID／参照 | このTopicとの関係 |\n|---|---|---|\n| related | \`MTG-000042\` | 同ProjectのMeeting |\n\n## 5. 終了・昇格\n\n| 項目 | 内容 |\n|---|---|\n| 処置 | \`N/A: 未処置\` |\n| 昇格先 | \`N/A: 未昇格\` |\n| 終了理由 | \`N/A: 未終了\` |\n| 残る影響 | \`N/A: 未終了\` |\n`;
}

/**
 * Outcomeを持つMeeting本文を作る。
 * @responsibility 明示Projectと改訂を持つ固定入力を提供する。
 * @trace CPR-IT-010
 * @trace CPR-IT-012
 * @precondition 自己生成Repositoryのみで使用する。
 * @stimulus 未処置Outcomeを含む本文を構成する。
 * @observation Parserと実保存結果。
 * @oracle Outcome処置と通常更新を区別できる。
 * @cleanup N/A: メモリ文字列のみ。
 * @boundary 同Projectの固定Markdown入力生成だけ。保存・公開は呼出し元が検証する。
 */
function meetingMarkdown(revision = 1, project = "project.fixture") {
  return `# Meeting\n\n成果物種別: Meeting\nMeeting ID: \`MTG-000042\`\nProject ID: \`${project}\`\n状態: \`recorded\`\n開催日時: \`2026-10-12 10:00 JST\`\n改訂: \`${revision}\`\n維持責任者: \`PM\`\n\n## 1. 目的と要約\n\n### 結論\n\nHTTP接続を確認する。\n\n## 4. Outcome\n\n| Local ID | 種別 | 内容 | 状態 | Owner | 期限／再評価契機 | 追跡先 |\n|---|---|---|---|---|---|---|\n| \`OUT-001\` | Action | 確認する | \`pending\` | PM | 次回 | \`N/A: 未移管\` |\n\n## 5. Actionと移管\n\n| Outcome | 処置 | 追跡先 | 完了条件 | 結果 |\n|---|---|---|---|---|\n| \`OUT-001\` | | | | |\n\n## 6. Close・訂正\n\n| 項目 | 内容 |\n|---|---|\n| Close判定 | \`OPEN: 未処置\` |\n| 未処置Outcome | \`OUT-001\` |\n| 訂正元／訂正先 | \`N/A: 訂正なし\` |\n| 残る影響 | |\n`;
}

/**
 * 全12操作を実HTTP・現在AM認可・実Domain保存へ接続する。
 * @responsibility Tool登録だけを操作成立とせず保存内容と結果を照合する。
 * @trace CPR-IT-010
 * @trace RFD-IT-013
 * @precondition 初回完了済み自己生成Store、二つの同Project Repository。
 * @stimulus 両種別のCRUD、Topic昇格、Meeting Outcomeを順に実行する。
 * @observation wire結果、実Record、Relation Ownerと不存在。
 * @oracle 公開12Toolすべて成功し、指定Repositoryだけを変更する。
 * @cleanup Server終了確認後に所有Fixtureを回収する。
 * @boundary 実認証HTTP→内容MCP→Domain保存。AIと外部通信はない。
 */
test("Topic・Meetingは旧Bearerを拒否し、単体HTTPと共有MCPで対象を明示する", async (t) => {
  const f = fixture(t);
  const hosted = hostedFixture(t);
  const mcpBase = await openFixtureMcp(hosted);
  const [a, b] = f.targets;
  assert.ok(a && b);
  for (const target of [a.target, b.target])
    fixtureGit(target, [
      "config",
      "--local",
      "user.email",
      "fixture@example.invalid",
    ]);
  const callerFetch = t.mock.method(globalThis, "fetch", async () =>
    assert.fail("shared fixture startup must not delegate fetch"),
  );
  const shared = await startSharedFixture({
    workbenchAssets: testWorkbenchAssets,
    workingDirectory: a.target,
    sharedAccessRoot: f.root,
  });
  f.listeners.push(() => shared.close());
  assert.equal(callerFetch.mock.callCount(), 0);
  assert.equal(globalThis.fetch, callerFetch);
  callerFetch.mock.restore();
  const primary = await startWorkbench({
    workbenchAssets: testWorkbenchAssets,
    workingDirectory: a.target,
  });
  f.listeners.push(() => primary.close());
  const local = await startWorkbench({
    workbenchAssets: testWorkbenchAssets,
    workingDirectory: b.target,
  });
  f.listeners.push(() => local.close());
  const topics = `/api/repositories/${a.id}/topics`;
  const meetings = `/api/repositories/${a.id}/meetings`;
  const auth = { authorization: `Bearer ${f.token}` };
  const actionTokens = new Map<string, string>();
  for (const base of [primary.baseUrl, local.baseUrl]) {
    const sessionResponse = await fetch(`${base}/api/session`);
    assert.equal(sessionResponse.status, 200);
    const { actionToken } = await sessionResponse.json();
    assert.match(actionToken, /^[\w-]{43}$/u);
    actionTokens.set(base, actionToken);
  }
  const write = (
    base: string,
    target: string,
    method: string,
    body?: object,
    headers: Record<string, string> = {},
  ) => {
    const actionToken = actionTokens.get(base);
    return fetch(`${base}${target}`, {
      method,
      headers: {
        ...headers,
        origin: base,
        "content-type": "application/json",
        ...(actionToken === undefined
          ? {}
          : { "x-crdd-action-token": actionToken }),
      },
      body: JSON.stringify(body),
    });
  };
  assert.equal((await fetch(`${shared.baseUrl}${topics}`)).status, 401);
  const before = fs.readFileSync(f.current);
  for (const [resource, markdown] of [
    [topics, topicMarkdown()],
    [meetings, meetingMarkdown()],
  ] as const) {
    assert.equal(
      (await fetch(`${shared.baseUrl}${resource}`, { headers: auth })).status,
      403,
    );
    assert.equal(
      (await write(shared.baseUrl, resource, "POST", { markdown }, auth))
        .status,
      403,
    );
  }
  assert.deepEqual(fs.readFileSync(f.current), before);
  const created = await write(primary.baseUrl, topics, "POST", {
    markdown: topicMarkdown(),
  });
  assert.equal(created.status, 201, await created.text());
  const mcpCreated = await (
    await call(mcpBase, hosted.mcpToken, "crdd.create_topic", {
      repositoryId: a.id,
      markdown: topicMarkdown(),
    })
  ).json();
  assert.equal(mcpCreated.result.isError, false);
  const record = `${topics}/TOPIC-000042`;
  const viewed = await fetch(`${primary.baseUrl}${record}`);
  assert.equal(viewed.status, 200);
  const detail = await (
    await call(mcpBase, hosted.mcpToken, "crdd.get_topic", {
      repositoryId: a.id,
      id: "TOPIC-000042",
    })
  ).json();
  const {
    relationScope,
    relations: hostedRelations,
    ...hostedDetail
  } = detail.result.structuredContent;
  assert.equal(relationScope, "repository");
  const { relations, repositoryId, writable, ...httpDetail } =
    await viewed.json();
  assert.equal(repositoryId, a.id);
  assert.equal(writable, true);
  assert.deepEqual(httpDetail, hostedDetail);
  assert.deepEqual(relations, [
    { id: "MTG-000042", kind: "meeting", state: "not_found" },
  ]);
  assert.deepEqual(hostedRelations, [
    { id: "MTG-000042", kind: "meeting", state: "unavailable" },
  ]);
  const page = await fetch(`${primary.baseUrl}${topics}?limit=10`);
  const mcpPage = await (
    await call(mcpBase, hosted.mcpToken, "crdd.list_topics", {
      repositoryId: a.id,
      limit: 10,
    })
  ).json();
  assert.deepEqual(await page.json(), mcpPage.result.structuredContent);

  assert.equal(
    (
      await write(primary.baseUrl, record, "PATCH", {
        expectedRevision: 6,
        markdown: topicMarkdown(2),
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await write(primary.baseUrl, record, "PATCH", {
        markdown: topicMarkdown(2),
      })
    ).status,
    200,
  );
  assert.equal(
    (
      await write(primary.baseUrl, meetings, "POST", {
        markdown: meetingMarkdown(),
      })
    ).status,
    201,
  );
  const meeting = `${meetings}/MTG-000042`;
  assert.equal((await fetch(`${primary.baseUrl}${meeting}`)).status, 200);
  assert.equal(
    (
      await write(primary.baseUrl, meeting, "PATCH", {
        markdown: meetingMarkdown(2),
      })
    ).status,
    200,
  );
  assert.equal((await write(primary.baseUrl, record, "DELETE")).status, 200);

  const forbidden = await write(
    local.baseUrl,
    topics,
    "POST",
    { markdown: topicMarkdown() },
    {},
  );
  assert.equal(forbidden.status, 404);
  assert.equal((await fetch(`${primary.baseUrl}${record}`)).status, 404);
  const localTopics = `/api/repositories/${b.id}/topics`;
  const localViewUrl = `${local.baseUrl}/api/repositories/${b.id}/context`;
  const beforeFirstLocalWrite = await fetch(localViewUrl);
  assert.equal(beforeFirstLocalWrite.status, 200);
  assert.equal(
    Object.hasOwn(
      (await beforeFirstLocalWrite.json()).sources[0].context,
      "topics",
    ),
    false,
  );
  const beforeTopics = await fetch(`${local.baseUrl}${localTopics}`);
  assert.equal(beforeTopics.status, 200);
  assert.equal((await beforeTopics.json()).status, "not_configured");
  assert.equal(
    (
      await write(
        local.baseUrl,
        localTopics,
        "POST",
        { markdown: topicMarkdown() },
        {},
      )
    ).status,
    201,
  );
  assert.equal(
    (await fetch(`${local.baseUrl}${localTopics}/TOPIC-000042`)).status,
    200,
  );
  const afterFirstLocalWrite = await fetch(localViewUrl);
  assert.equal(afterFirstLocalWrite.status, 200);
  const localView = await afterFirstLocalWrite.json();
  assert.equal(localView.sources[0]?.repositoryId, b.id);
  const listed = await fetch(`${local.baseUrl}${localTopics}`);
  assert.equal(listed.status, 200);
  assert.equal((await listed.json()).records[0]?.topicId, "TOPIC-000042");

  const legacyView = await fetch(
    `${shared.baseUrl}/api/repositories/${a.id}/meetings`,
    { headers: auth },
  );
  assert.equal(legacyView.status, 403);
  assert.doesNotMatch(await legacyView.text(), /MTG-000042/u);
  const stored = createMeetingOperations(a.target, "project.fixture");
  const recordBefore = stored.getDocument("MTG-000042");
  assert.ok(recordBefore);
  const edit = { markdown: meetingMarkdown(3) };
  assert.equal(
    (await write(shared.baseUrl, meeting, "PATCH", edit, auth)).status,
    403,
  );
  const hostedRoot = hosted.targets.find(({ id }) => id === a.id)?.target;
  assert.ok(hostedRoot);
  const hostedMeeting = createMeetingOperations(hostedRoot, "project.fixture");
  assert.equal(hostedMeeting.create(meetingMarkdown()).status, "completed");
  const hostedBefore = hostedMeeting.getDocument("MTG-000042");
  assert.ok(hostedBefore);
  hosted.permissions.set(a.id, "read");
  const rejected = await (
    await call(mcpBase, hosted.mcpToken, "crdd.update_meeting", {
      ...edit,
      repositoryId: a.id,
      id: "MTG-000042",
    })
  ).json();
  assert.ok(isMcpInvalidArguments(rejected, "crdd.get_meeting"));
  assert.deepEqual(stored.getDocument("MTG-000042"), recordBefore);
  assert.deepEqual(hostedMeeting.getDocument("MTG-000042"), hostedBefore);
});

test("AM内容MCPの全12操作は指定Repositoryの実保存へ到達する", async (t) => {
  const f = hostedFixture(t),
    a = f.targets[0],
    b = f.targets[1];
  assert.ok(a && b);
  const topic = createTopicOperations(a.target, "project.fixture");
  const meeting = createMeetingOperations(a.target, "project.fixture");
  const change = path.join(a.target, "99_Roadmap", "Changes", "CHG-000010");
  fs.mkdirSync(change, { recursive: true });
  fs.writeFileSync(path.join(change, "change.md"), "# Change\n");
  const server = await startMcpAuthenticatedStreamableHttp(
    fixtureOAuthResolver(f),
    { port: 0 },
  );
  const base = `http://${server.host}:${server.port}`;
  const commands: [string, Record<string, unknown>][] = [
    ["crdd.create_topic", { markdown: topicMarkdown() }],
    ["crdd.create_meeting", { markdown: meetingMarkdown() }],
    ["crdd.list_topics", {}],
    ["crdd.list_meetings", {}],
    ["crdd.get_topic", { id: "TOPIC-000042" }],
    ["crdd.get_meeting", { id: "MTG-000042" }],
    [
      "crdd.update_topic",
      {
        id: "TOPIC-000042",
        markdown: topicMarkdown(2, "project.fixture", "waiting"),
      },
    ],
    ["crdd.update_meeting", { id: "MTG-000042", markdown: meetingMarkdown(2) }],
    [
      "crdd.promote_topic",
      {
        topicId: "TOPIC-000042",
        changeId: "CHG-000010",
        reason: "採用",
        remainingResponsibility: "終了確認",
      },
    ],
    [
      "crdd.treat_meeting_outcome",
      {
        meetingId: "MTG-000042",
        outcomeId: "OUT-001",
        disposition: "completed",
        owner: "PM",
        reviewTrigger: "次回",
        targetKind: "none",
        targetReference: "N/A: 完了",
        treatment: "確認済み",
        completionCondition: "確認",
        result: "完了",
        closeMeeting: true,
      },
    ],
    [
      "crdd.delete_topic",
      {
        id: "TOPIC-000042",
      },
    ],
    [
      "crdd.delete_meeting",
      {
        id: "MTG-000042",
      },
    ],
  ];
  assert.deepEqual(
    commands.map(([name]) => name).sort(),
    [...topicMeetingToolNames].sort(),
  );
  try {
    const discovery = await fetch(`${base}/mcp`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${f.mcpToken}`,
        accept: "application/json, text/event-stream",
        "content-type": "application/json",
        "mcp-protocol-version": MCP_COORDINATOR_PROTOCOL_VERSION,
        "mcp-method": "tools/list",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 2,
        method: "tools/list",
        params: { _meta: packet().params._meta },
      }),
    });
    assert.equal(discovery.status, 200);
    const tools = (await discovery.json()).result.tools as {
      name: string;
      inputSchema: {
        properties: Record<string, unknown>;
        required?: string[];
        additionalProperties: boolean;
      };
    }[];
    assert.deepEqual(
      tools.map(({ name }) => name).sort(),
      [...expectedRepositoryAndAccountTools].sort(),
    );
    for (const tool of tools) {
      const requiresRepositoryId =
        tool.name !== projectContextOperations.list.tool &&
        tool.name !== MCP_CURRENT_ACCESS_TOOL;
      assert.equal(
        Object.hasOwn(tool.inputSchema.properties, "repositoryId"),
        requiresRepositoryId,
        tool.name,
      );
      assert.equal(
        tool.inputSchema.required?.includes("repositoryId") ?? false,
        requiresRepositoryId,
        tool.name,
      );
      assert.equal(tool.inputSchema.additionalProperties, false, tool.name);
    }
    for (const [name, args] of commands) {
      const response = await call(base, f.mcpToken, name, {
        ...args,
        repositoryId: a.id,
      });
      assert.equal(response.status, 200);
      const text = await response.text(),
        result = JSON.parse(text);
      assert.equal(result.result?.isError, false, `${name}: ${text}`);
      assert.equal(text.includes(f.mcpToken), false);
      assert.equal(text.includes(a.target), false);
      if (name === "crdd.get_topic")
        assert.deepEqual(result.result.structuredContent.relations, [
          {
            id: "MTG-000042",
            kind: "meeting",
            state: "available",
            ownerRepositoryId: a.id,
          },
        ]);
      if (name === "crdd.update_topic")
        assert.equal(topic.get("TOPIC-000042")?.revision, 2);
      if (name === "crdd.update_meeting")
        assert.equal(meeting.get("MTG-000042")?.revision, 2);
      if (name === "crdd.promote_topic")
        assert.equal(topic.get("TOPIC-000042")?.state, "promoted");
      if (name === "crdd.treat_meeting_outcome")
        assert.equal(meeting.get("MTG-000042")?.state, "closed");
    }
    assert.equal(topic.get("TOPIC-000042"), null);
    assert.equal(meeting.get("MTG-000042"), null);
    assert.equal(
      createTopicOperations(b.target, "project.fixture").get("TOPIC-000042"),
      null,
    );
    assert.equal(
      createMeetingOperations(b.target, "project.fixture").get("MTG-000042"),
      null,
    );
  } finally {
    assert.equal((await server.close()).cleanupConfirmed, true);
  }
});

/**
 * 初回未完了を通常Handlerへ昇格せず、開始前取消で本文を読まない。
 * @responsibility 認証と取消の負境界を直接確認する。
 * @trace RFD-IT-013
 * @trace EST-IT-014
 * @precondition 保存スキーマが不適合な保存先と、現行形式の保存先を用意する。
 * @stimulus 合成トークンを各保存先で解決し、現行形式側の受付へ取消済みSignalを渡す。
 * @observation null、固定取消結果、target open数。
 * @oracle 不適合な保存状態では受付を返さず、取消済み要求ではリポジトリと本文を観測しない。
 * @cleanup fs hookを復元しFixtureの所有Rootを回収する。
 * @boundary 通常認証→要求Handler→同期読取り直前。
 */
test("不適合な保存状態では受付なし、開始前取消では対象読取りなし", async (t) => {
  const initial = fixture(t, false),
    f = fixture(t);
  const open = fs.openSync;
  let reads = 0;
  fs.openSync = (file, flags, mode) => {
    if (
      [...initial.targets, ...f.targets].some(({ target }) =>
        String(file).startsWith(target),
      )
    )
      reads++;
    return open(file, flags, mode);
  };
  try {
    assert.equal(await fixtureOAuthResolver(initial)(initial.mcpToken), null);
    const handler = await fixtureOAuthResolver(f)(f.mcpToken);
    assert.ok(handler);
    const discovery = await invokeMcpSource(
      handler,
      {
        jsonrpc: "2.0",
        id: 2,
        method: "tools/list",
        params: { _meta: packet().params._meta },
      },
      new AbortController().signal,
    );
    assert.ok("result" in discovery);
    const discovered = discovery.result as { tools: { name: string }[] };
    assert.deepEqual(
      discovered.tools.map((tool) => tool.name).sort(),
      [...expectedRepositoryAndAccountTools].sort(),
    );
    const controller = new AbortController();
    controller.abort();
    const result = await invokeMcpSource(handler, packet(), controller.signal);
    assert.deepEqual(result, {
      jsonrpc: "2.0",
      id: 1,
      error: { code: -32800, message: "Request cancelled" },
    });
    assert.equal(reads, 0);
  } finally {
    fs.openSync = open;
  }
});

/**
 * 現在認可とProject拘束の拒否を実HTTPで確認する。
 * @responsibility 非許可・foreign本文・Root不明を保存成功へ畳まない。
 * @trace CPR-IT-012
 * @trace RFD-IT-013
 * @precondition 自己生成Storeと二Repository。
 * @stimulus 不明ID、公開解除、Role変更、資格失効、foreign登録／更新、Root欠測を入力する。
 * @observation 固定Protocol拒否、実本文の改訂と対象open数。
 * @oracle 認可拒否とforeign書込みは実データ不変。集合不明は部分成功なし。
 * @cleanup hook復元とServer終了後に所有Fixtureを回収する。
 * @boundary 実HTTPの現在認可とProject境界。拒否時の対象本文保全を実観測する。
 */
test("AM内容MCPは現在認可とforeign Projectと集合欠測で停止する", async (t) => {
  const f = hostedFixture(t),
    a = f.targets[0],
    b = f.targets[1];
  assert.ok(a && b);
  const original = fs.readFileSync(f.current);
  const topic = createTopicOperations(a.target, "project.fixture");
  const meeting = createMeetingOperations(a.target, "project.fixture");
  topic.create(topicMarkdown());
  meeting.create(meetingMarkdown());
  const topicBefore = topic.getDocument("TOPIC-000042")?.markdown;
  const meetingBefore = meeting.getDocument("MTG-000042")?.markdown;
  const server = await startMcpAuthenticatedStreamableHttp(
    fixtureOAuthResolver(f),
    { port: 0 },
  );
  const base = `http://${server.host}:${server.port}`;
  const open = fs.openSync;
  let targetReads = 0;
  fs.openSync = (file, flags, mode) => {
    if (f.targets.some(({ target }) => String(file).startsWith(target)))
      targetReads++;
    return open(file, flags, mode);
  };
  try {
    for (const mode of ["unknown", "denied", "read-only-admin"] as const) {
      const state = JSON.parse(original.toString()) as AccessManagementState;
      if (mode === "denied") f.permissions.delete(a.id);
      if (mode === "read-only-admin") {
        assert.ok(state.users[0]);
        state.users[0].role = "administrator";
        f.permissions.set(a.id, "read");
      }
      fs.writeFileSync(f.current, JSON.stringify(state));
      targetReads = 0;
      const denied = await call(base, f.mcpToken, "crdd.create_topic", {
        repositoryId: mode === "unknown" ? "repository.unknown" : a.id,
        markdown: topicMarkdown(),
      });
      assert.ok(
        isMcpInvalidArguments(await denied.json(), "crdd.create_topic"),
      );
      if (mode !== "unknown") assert.equal(targetReads, 0);
    }
    fs.writeFileSync(f.current, original);
    f.permissions.set(a.id, "write");
    for (const [name, args] of [
      [
        "crdd.create_topic",
        {
          markdown: topicMarkdown(1, "project.foreign").replaceAll(
            "TOPIC-000042",
            "TOPIC-000043",
          ),
        },
      ],
      [
        "crdd.update_topic",
        {
          id: "TOPIC-000042",
          markdown: topicMarkdown(2, "project.foreign"),
        },
      ],
      [
        "crdd.create_meeting",
        {
          markdown: meetingMarkdown(1, "project.foreign").replaceAll(
            "MTG-000042",
            "MTG-000043",
          ),
        },
      ],
      [
        "crdd.update_meeting",
        {
          id: "MTG-000042",
          markdown: meetingMarkdown(2, "project.foreign"),
        },
      ],
    ] as [string, Record<string, unknown>][]) {
      const result = await call(base, f.mcpToken, name, {
        ...args,
        repositoryId: a.id,
      });
      assert.equal(
        mcpToolErrorText(await result.json()),
        "Tool execution failed",
      );
      assert.equal(topic.getDocument("TOPIC-000042")?.markdown, topicBefore);
      assert.equal(meeting.getDocument("MTG-000042")?.markdown, meetingBefore);
      assert.equal(topic.get("TOPIC-000043"), null);
      assert.equal(meeting.get("MTG-000043"), null);
    }
    const topicRequest = {
      repositoryId: a.id,
      id: "TOPIC-000042",
    };
    const baseline = await (
      await call(base, f.mcpToken, "crdd.get_topic", topicRequest)
    ).json();
    assert.equal(baseline.result.isError, false);
    const git = path.join(b.target, ".git");
    const heldGit = path.join(b.target, ".git-unavailable");
    fs.renameSync(git, heldGit);
    try {
      const result = await call(
        base,
        f.mcpToken,
        "crdd.get_topic",
        topicRequest,
      );
      assert.deepEqual(await result.json(), baseline);
    } finally {
      fs.renameSync(heldGit, git);
    }
    const manifest = path.join(
      a.target,
      ".crdd",
      "config",
      "repository-manifest.json",
    );
    const heldManifest = path.join(
      path.dirname(manifest),
      "manifest-held.json",
    );
    fs.renameSync(manifest, heldManifest);
    try {
      const missing = await call(
        base,
        f.mcpToken,
        "crdd.get_topic",
        topicRequest,
      );
      assert.equal(
        mcpToolErrorText(await missing.json()),
        "Tool execution failed",
      );
    } finally {
      fs.renameSync(heldManifest, manifest);
    }
    const state = JSON.parse(original.toString()) as AccessManagementState;
    revokeFixtureBinding(state);
    fs.writeFileSync(f.current, JSON.stringify(state));
    targetReads = 0;
    assert.equal(
      (
        await call(base, f.mcpToken, "crdd.get_topic", {
          repositoryId: a.id,
          id: "TOPIC-000042",
        })
      ).status,
      401,
    );
    assert.equal(targetReads, 0);
  } finally {
    fs.openSync = open;
    assert.equal((await server.close()).cleanupConfirmed, true);
  }
});

/**
 * 現在許可集合内だけでRelation Ownerの0／1／複数を判定する。
 * @responsibility 別Projectの同じIDを探索対象へ混ぜない。
 * @trace CPR-IT-010
 * @trace RFD-IT-013
 * @precondition 同Project二Repositoryと関連Topic。
 * @stimulus Meeting不在、一意、重複、第二Repositoryの異Project変更を順に入力する。
 * @observation 実HTTPのRelation状態とOwner ID。
 * @oracle 不在／競合ではOwnerなし、一意だけOwnerを返し異Project本文を探索しない。
 * @cleanup Server終了後に所有Fixtureを回収する。
 * @boundary 現在許可されたRepository集合の実Relation探索。集合不明を空集合にしない。
 */
test("共有MCPのRelationは明示Repository内に限定する", async (t) => {
  const f = hostedFixture(t),
    a = f.targets[0],
    b = f.targets[1];
  assert.ok(a && b);
  createTopicOperations(a.target, "project.fixture").create(topicMarkdown());
  const server = await startMcpAuthenticatedStreamableHttp(
    fixtureOAuthResolver(f),
    { port: 0 },
  );
  const base = `http://${server.host}:${server.port}`;
  try {
    for (const stage of [0, 1, 2, 3]) {
      if (stage === 1)
        createMeetingOperations(b.target, "project.fixture").create(
          meetingMarkdown(),
        );
      if (stage === 2)
        createMeetingOperations(a.target, "project.fixture").create(
          meetingMarkdown(),
        );
      if (stage === 3) {
        const manifest = path.join(
          b.target,
          ".crdd",
          "config",
          "repository-manifest.json",
        );
        const data = JSON.parse(fs.readFileSync(manifest, "utf8"));
        data.projectId = "project.other";
        fs.writeFileSync(manifest, JSON.stringify(data));
      }
      const response = await call(base, f.mcpToken, "crdd.get_topic", {
        repositoryId: a.id,
        id: "TOPIC-000042",
      });
      const result = await response.json();
      assert.equal(result.result.isError, false);
      assert.equal(result.result.structuredContent.relationScope, "repository");
      assert.deepEqual(result.result.structuredContent.relations, [
        {
          id: "MTG-000042",
          kind: "meeting",
          state: stage < 2 ? "unavailable" : "available",
          ...(stage >= 2 ? { ownerRepositoryId: a.id } : {}),
        },
      ]);
    }
  } finally {
    assert.equal((await server.close()).cleanupConfirmed, true);
  }
});

/**
 * 不正入力と開始前取消では内容認可も保存も開始しない。
 * @responsibility 構成拡張後も既存Adapterの検査順序を保持する。
 * @trace CPR-IT-012
 * @trace RFD-IT-013
 * @precondition 通常認証だけ完了した要求Handler。
 * @stimulus 全12Toolへ不正引数、正規登録へ取消済みSignalを渡す。
 * @observation 管理Storeと対象Repositoryのopen数、Protocol code。
 * @oracle 不正入力は-32602、事前取消は-32800、いずれも観測0。
 * @cleanup hook復元後に自己生成Fixtureを回収する。
 * @boundary MCP入力検証と取消済みSignal。対象open前の拒否を計数する。
 */
test("AM内容MCPの入力拒否と開始前取消は再認可前で閉じる", async (t) => {
  const f = fixture(t),
    a = f.targets[0];
  assert.ok(a);
  const handler = await fixtureOAuthResolver(f)(f.mcpToken);
  assert.ok(handler);
  const open = fs.openSync;
  let observations = 0;
  fs.openSync = (file, flags, mode) => {
    if (
      String(file).startsWith(path.dirname(f.current)) ||
      f.targets.some(({ target }) => String(file).startsWith(target))
    )
      observations++;
    return open(file, flags, mode);
  };
  try {
    for (const tool of topicMeetingToolNames) {
      const rejected: McpResponse = await invokeMcpSource(
        handler,
        packet(tool, { repositoryId: a.id, extra: true }),
        new AbortController().signal,
      );
      assert.ok(isMcpInvalidArguments(rejected, tool));
    }
    const abort = new AbortController();
    abort.abort();
    const cancelled = await invokeMcpSource(
      handler,
      packet("crdd.create_topic", {
        repositoryId: a.id,
        markdown: topicMarkdown(),
      }),
      abort.signal,
    );
    assert.ok("error" in cancelled);
    assert.equal(cancelled.error.code, -32800);
    assert.equal(observations, 0);
  } finally {
    fs.openSync = open;
  }
});

/**
 * 実HTTPの許可集合と本文版を再評価し、文書不完全性と全体停止を分ける。
 * @responsibility 空認可・欠測・部分成功と通常成功を区別する。
 * @trace PPR-IT-002
 * @trace RFD-IT-019
 * @trace EST-IT-002
 * @trace RFD-IT-013
 * @precondition 二RepositoryのProject Contextと現在developer資格。
 * @stimulus 反復取得と時刻だけ一年進めた同じ内容要求、administrator空認可、本文欠測・Identity競合・Root不成立、第一本文close後の管理改訂変更、失効資格を送る。
 * @observation Reader回数、完全／空／部分／競合Portfolio、公開前集合差の固定MCPエラーとresult不存在、非秘密body、close後接続拒否。
 * @oracle 毎要求で本文二回、空認可本文0、本文未確認・競合は明示した部分結果。実体不成立または読取り中の管理改訂差は全体エラー、失効は401。
 * @cleanup fs hook復元とServer close／join後にFixtureを回収する。
 * @boundary 実HTTP→AM→Domain固定本文→MCP応答。
 */
test("実HTTPは文書未確認・競合を部分表示し実体不明を全体停止する", async (t) => {
  const f = hostedFixture(t),
    resolver = fixtureOAuthResolver(f);
  const server = await startMcpAuthenticatedStreamableHttp(resolver, {
    port: 0,
  });
  const base = `http://${server.host}:${server.port}`;
  const open = fs.openSync;
  let reads = 0;
  const readTargets: string[] = [];
  let baseline: unknown;
  const [first, second] = f.targets;
  assert.ok(first && second);
  const detail = (repositoryId: string) =>
    call(base, f.mcpToken, projectContextOperations.read.tool, {
      projectId: "project.fixture",
      repositoryId,
    });
  const list = () => call(base, f.mcpToken, projectContextOperations.list.tool);
  fs.openSync = (file, flags, mode) => {
    if (f.targets.some(({ body }) => String(file) === body)) {
      reads++;
      readTargets.push(String(file));
    }
    return open(file, flags, mode);
  };
  try {
    for (let i = 0; i < 2; i++) {
      reads = 0;
      const response = await detail(first.id);
      assert.equal(response.status, 200);
      const text = await response.text(),
        result = JSON.parse(text);
      baseline = result;
      assert.equal(result.result.structuredContent.project.state, "complete");
      assert.equal(result.result.structuredContent.project.sources.length, 1);
      assert.equal(
        result.result.structuredContent.project.sources[0].repositoryId,
        first.id,
      );
      assert.equal(reads, 1);
      for (const target of f.targets)
        assert.equal(text.includes(target.target), false);
      assert.equal(text.includes(f.mcpToken), false);
      assert.equal(text.includes("managementRevision"), false);
      assert.equal(text.includes("accountBindingId"), false);
    }
    const beforeTimeOnly = fs.readFileSync(f.current);
    readTargets.length = 0;
    reads = 0;
    const later = Date.now() + 365 * 24 * 60 * 60 * 1000;
    const clock = t.mock.method(Date, "now", () => later);
    try {
      const response = await detail(first.id);
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), baseline);
      assert.equal(reads, 1);
      assert.deepEqual(readTargets.sort(), [first.body]);
      assert.deepEqual(fs.readFileSync(f.current), beforeTimeOnly);
    } finally {
      clock.mock.restore();
    }
    const state = JSON.parse(
      fs.readFileSync(f.current, "utf8"),
    ) as AccessManagementState;
    const user = state.users[0];
    assert.ok(user);
    user.role = "administrator";
    fs.writeFileSync(f.current, JSON.stringify(state));
    f.permissions.clear();
    reads = 0;
    const empty = await call(
      base,
      f.mcpToken,
      projectContextOperations.list.tool,
    );
    assert.deepEqual(
      (await empty.json()).result.structuredContent.projects,
      [],
    );
    assert.equal(reads, 0);
    for (const { id } of f.targets) f.permissions.set(id, "write");
    user.role = "developer";
    fs.writeFileSync(f.current, JSON.stringify(state));
    const close = fs.closeSync;
    let firstDescriptor: number | undefined;
    let currentChanged = false;
    fs.openSync = (file, flags, mode) => {
      const fd = open(file, flags, mode);
      if (f.targets.some(({ body }) => String(file) === body)) reads++;
      if (!currentChanged && String(file) === f.targets[0]?.body)
        firstDescriptor = fd;
      return fd;
    };
    fs.closeSync = (fd) => {
      close(fd);
      if (fd === firstDescriptor) {
        firstDescriptor = undefined;
        currentChanged = true;
        fs.writeFileSync(
          f.current,
          JSON.stringify({ ...state, revision: state.revision + 1 }),
        );
      }
    };
    try {
      reads = 0;
      const changed = await list();
      assert.equal(
        mcpToolErrorText(await changed.json()),
        "Tool execution failed",
      );
      assert.equal(currentChanged, true);
      assert.equal(reads, 2);
    } finally {
      fs.closeSync = close;
      fs.openSync = (file, flags, mode) => {
        if (f.targets.some(({ body }) => String(file) === body)) {
          reads++;
          readTargets.push(String(file));
        }
        return open(file, flags, mode);
      };
      fs.writeFileSync(f.current, JSON.stringify(state));
    }
    const originalContext = fs.readFileSync(second.body, "utf8");
    fs.rmSync(second.body);
    const failed = await detail(second.id);
    const partial = (await failed.json()).result.structuredContent.project;
    assert.equal(partial.state, "partial");
    assert.equal(partial.sources.length, 1);
    assert.deepEqual(partial.sources[0], {
      repositoryId: second.id,
      state: "unavailable",
      revision: null,
      repositoryRole: null,
      context: null,
    });
    for (const field of ["Project ID", "Repository ID", "Repository Role"]) {
      fs.writeFileSync(
        second.body,
        originalContext.replace(
          new RegExp(`${field}: [^\\r\\n]+`, "u"),
          `${field}: foreign-source`,
        ),
      );
      const response = await detail(second.id);
      const text = await response.text();
      const conflict = JSON.parse(text).result.structuredContent.project;
      assert.equal(conflict.state, "conflicting", field);
      assert.deepEqual(
        conflict.sources[0],
        {
          repositoryId: second.id,
          state: "conflicting",
          revision: null,
          repositoryRole: null,
          context: null,
        },
        field,
      );
      assert.equal(text.includes("foreign-source"), false, field);
    }
    fs.writeFileSync(second.body, originalContext);
    const listed = await (await list()).json();
    assert.equal(listed.result.structuredContent.projects[0].sources.length, 2);
    const git = path.join(second.target, ".git"),
      heldGit = path.join(second.target, ".git-held");
    fs.renameSync(git, heldGit);
    try {
      reads = 0;
      const blocked = await list();
      assert.equal(blocked.status, 200);
      assert.equal(
        mcpToolErrorText(await blocked.json()),
        "Tool execution failed",
      );
      assert.equal(reads, 0);
    } finally {
      fs.renameSync(heldGit, git);
    }
    const manifest = path.join(
      second.target,
      ".crdd",
      "config",
      "repository-manifest.json",
    );
    const heldManifest = path.join(
      path.dirname(manifest),
      "repository-manifest-held.json",
    );
    fs.renameSync(manifest, heldManifest);
    try {
      reads = 0;
      const blocked = await list();
      assert.equal(
        mcpToolErrorText(await blocked.json()),
        "Tool execution failed",
      );
      assert.equal(reads, 0);
    } finally {
      fs.renameSync(heldManifest, manifest);
    }
    revokeFixtureBinding(state);
    fs.writeFileSync(f.current, JSON.stringify(state));
    assert.equal((await call(base, f.mcpToken)).status, 401);
  } finally {
    fs.openSync = open;
    assert.equal((await server.close()).cleanupConfirmed, true);
  }
  await assert.rejects(fetch(`${base}/mcp`));
});

/**
 * 同期本文Reader開始後の取消を固定非公開エラーへ閉じる。
 * @responsibility 開始済みReaderの終了と後続読取り停止を直接観測する。
 * @trace RFD-IT-019
 * @trace EST-IT-002
 * @precondition 通常認証済みの要求Handlerと二Repository。
 * @stimulus 第一本体のopen後に同要求Signalをabortする。
 * @observation 当該descriptorのclose、各本文open数、固定エラーとresult不存在。
 * @oracle 第一本体open1／close1、第二本文0、暗黙再実行0。開始後取消は既存-32603分類。
 * @cleanup open／close hookを復元して自己生成Fixtureを回収する。
 * @boundary 同期Domain読取り→Resolver Signal検出→MCP固定拒否。
 */
test("同期読取り開始後の取消はclose後に固定拒否し後続を読まない", async (t) => {
  const f = hostedFixture(t);
  const handler = await fixtureOAuthResolver(f)(f.mcpToken);
  assert.ok(handler);
  const controller = new AbortController();
  const open = fs.openSync,
    close = fs.closeSync;
  let descriptor: number | undefined,
    closed = 0;
  const openDescriptors = new Set<number>();
  const reads = [0, 0];
  fs.openSync = (file, flags, mode) => {
    const fd = open(file, flags, mode);
    openDescriptors.add(fd);
    const index = f.targets.findIndex(({ body }) => String(file) === body);
    if (index >= 0) reads[index] = (reads[index] ?? 0) + 1;
    if (index === 0) {
      descriptor = fd;
      controller.abort();
    }
    return fd;
  };
  fs.closeSync = (fd) => {
    close(fd);
    openDescriptors.delete(fd);
    if (fd === descriptor) {
      closed++;
      descriptor = undefined;
    }
  };
  try {
    const result = await invokeMcpSource(
      handler,
      packet(projectContextOperations.list.tool),
      controller.signal,
    );
    assert.equal(mcpToolErrorText(result), "Request cancelled");
    assert.deepEqual(reads, [1, 0]);
    assert.equal(closed, 1);
    assert.equal(openDescriptors.size, 0);
  } finally {
    fs.openSync = open;
    fs.closeSync = close;
  }
});

/**
 * ヘッダー受付後の同意失効を現在のMCP受付へ反映する。
 * @responsibility ヘッダーが通っても、本文受信後の本人／管理読取りに同意が必要なことを確認する。
 * @trace RFD-IT-013
 * @trace RFD-IT-019
 * @trace EST-IT-002
 * @stimulus 正常な本文を入場後に完結し、同意の現行／失効を比較する。
 * @observation 実HTTPの一覧・本人・管理Toolの結果。
 * @oracle 現行の同意だけが構造化結果を返す。失効では非開示の固定エラーを返す。
 * @boundary 合成の同意状態と本番SDK／AM読取りの接続。
 */
test("共有MCPは受付後に失効した同意で本人・Tool一覧を返さない", {
  timeout: 15000,
}, async (t) => {
  const f = hostedFixture(t);
  const state = JSON.parse(
    fs.readFileSync(f.current, "utf8"),
  ) as AccessManagementState;
  const actor = state.users.find(({ userId }) => userId === f.userId);
  assert.ok(actor);
  actor.role = "administrator";
  fs.writeFileSync(f.current, JSON.stringify(state));
  let current = true;
  const resolve = fixtureOAuthResolver({
    ...f,
    hostAccess: { ...f.hostAccess, hasCurrentToken: () => current },
  });
  let admitted: (() => void) | undefined;
  const server = await startMcpAuthenticatedStreamableHttp(
    async (token) => {
      const source = await resolve(token);
      if (source) admitted?.();
      return source;
    },
    { port: 0 },
  );
  t.after(() => server.close());
  const url = `http://${server.host}:${server.port}/mcp`;
  for (const name of [null, MCP_CURRENT_ACCESS_TOOL] as const) {
    for (const revoked of [false, true]) {
      current = true;
      const headerReady = new Promise<void>((ready) => {
        admitted = ready;
      });
      const call = packet(name ?? MCP_CURRENT_ACCESS_TOOL, {});
      const payload =
        name === null
          ? {
              ...call,
              method: "tools/list",
              params: { _meta: call.params._meta },
            }
          : call;
      const body = JSON.stringify(payload);
      let request: ReturnType<typeof http.request> | undefined;
      const response = new Promise<string>((done, fail) => {
        request = http.request(
          url,
          {
            method: "POST",
            agent: false,
            headers: {
              authorization: `Bearer ${f.mcpToken}`,
              accept: "application/json, text/event-stream",
              "content-type": "application/json",
              "mcp-protocol-version": MCP_COORDINATOR_PROTOCOL_VERSION,
              "mcp-method": name === null ? "tools/list" : "tools/call",
              ...(name === null ? {} : { "mcp-name": name }),
            },
          },
          (incoming) => {
            let text = "";
            incoming.setEncoding("utf8");
            incoming.on("data", (chunk: string) => {
              text += chunk;
            });
            incoming.on("error", fail);
            incoming.on("end", () => done(text));
          },
        );
        request.on("error", fail);
        request.write(body.slice(0, 1));
      });
      try {
        await Promise.race([
          headerReady,
          response.then(() => assert.fail("body ended before admission")),
        ]);
        current = !revoked;
        assert.ok(request);
        request.end(body.slice(1));
        const result = JSON.parse(await response);
        if (revoked) {
          assert.equal(result.error?.code, -32603);
          assert.equal(result.result, undefined);
        } else {
          assert.equal(result.error, undefined, name ?? "tools/list");
          if (name === null) {
            assert.ok(Array.isArray(result.result?.tools));
            assert.ok(
              result.result.tools.some(
                (tool: { name: string }) =>
                  tool.name === MCP_CURRENT_ACCESS_TOOL,
              ),
            );
          } else {
            assert.notEqual(result.result?.isError, true);
            assert.equal(result.result?.structuredContent?.status, "completed");
          }
        }
      } finally {
        admitted = undefined;
        request?.destroy();
      }
    }
  }
});

/** 本文待機中の実効権限・紐付け変更を内容操作に反映する。 @trace RFD-IT-019 */
test("本文待機中のGitホスト権限喪失と紐付け失効は内容Callへ反映", {
  timeout: 15000,
}, async (t) => {
  const f = hostedFixture(t),
    resolver = fixtureOAuthResolver(f);
  let authenticated: (() => void) | undefined;
  const server = await startMcpAuthenticatedStreamableHttp(
    async (token) => {
      const handler = await resolver(token);
      authenticated?.();
      return handler;
    },
    { port: 0 },
  );
  const base = `http://${server.host}:${server.port}`;
  const original = fs.readFileSync(f.current);
  const open = fs.openSync;
  let reads = 0;
  fs.openSync = (file, flags, mode) => {
    if (f.targets.some(({ body }) => String(file) === body)) reads++;
    return open(file, flags, mode);
  };
  try {
    for (const [tool, change] of [
      [projectContextOperations.list.tool, "permission"],
      [projectContextOperations.list.tool, "unknown"],
      [projectContextOperations.list.tool, "revoked"],
      ["crdd.create_topic", "permission"],
      ["crdd.create_topic", "unknown"],
      ["crdd.create_topic", "revoked"],
    ] as const) {
      fs.writeFileSync(f.current, original);
      for (const { id } of f.targets) f.permissions.set(id, "write");
      const headerReady = new Promise<void>((resolve) => {
        authenticated = resolve;
      });
      const body = JSON.stringify(
        packet(
          tool,
          tool === "crdd.create_topic"
            ? { repositoryId: "repository.a", markdown: topicMarkdown() }
            : undefined,
        ),
      );
      let finish: (() => void) | undefined;
      const response = new Promise<string>((resolve, reject) => {
        const request = http.request(
          `${base}/mcp`,
          {
            method: "POST",
            agent: false,
            headers: {
              authorization: `Bearer ${f.mcpToken}`,
              accept: "application/json, text/event-stream",
              "content-type": "application/json",
              "mcp-protocol-version": MCP_COORDINATOR_PROTOCOL_VERSION,
              "mcp-method": "tools/call",
              "mcp-name": tool,
            },
          },
          (incoming) => {
            let text = "";
            incoming.setEncoding("utf8");
            incoming.on("data", (chunk: string) => {
              text += chunk;
            });
            incoming.on("error", reject);
            incoming.on("end", () => resolve(text));
          },
        );
        request.on("error", reject);
        finish = () => request.end(body.slice(1));
        request.write(body.slice(0, 1));
      });
      await headerReady;
      const state = JSON.parse(original.toString()) as AccessManagementState;
      if (change === "permission") f.permissions.clear();
      else if (change === "unknown")
        f.permissions.set("repository.a", "unavailable");
      else {
        revokeFixtureBinding(state);
      }
      fs.writeFileSync(f.current, JSON.stringify(state));
      reads = 0;
      assert.ok(finish);
      finish();
      const result = JSON.parse(await response);
      if (tool === "crdd.create_topic")
        assert.equal(
          mcpToolErrorText(result),
          change === "unknown" ? "Tool execution failed" : "Invalid arguments",
        );
      else if (change === "unknown")
        assert.equal(mcpToolErrorText(result), "Tool execution failed");
      else assert.deepEqual(result.result.structuredContent.projects, []);
      assert.equal(reads, 0);
      if (change === "revoked")
        assert.equal((await call(base, f.mcpToken, tool)).status, 401);
      if (tool === "crdd.create_topic") {
        const target = f.targets[0];
        assert.ok(target);
        assert.equal(
          createTopicOperations(target.target, "project.fixture").get(
            "TOPIC-000042",
          ),
          null,
        );
      }
    }
  } finally {
    authenticated = undefined;
    fs.openSync = open;
    assert.equal((await server.close()).cleanupConfirmed, true);
  }
});
