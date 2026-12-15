/**
 * Browser取得・明示操作のQuery接続を合成I/Oで検証する。
 * @packageDocumentation
 * @responsibility fresh取得・取消・再送なし・Cache非保持を実Queryで反証する。
 * @trace ERB-IT-021
 * @level IT
 * @scope TanStack Query→既存通信／合成読取り。
 * @boundary 実Browserの画面・実Server・実AIは別検証。
 */
import assert from "node:assert/strict";
import test from "node:test";
import * as timers from "node:timers/promises";
import { fileURLToPath } from "node:url";
import {
  type MutationCache,
  onlineManager,
  type QueryCache,
  QueryClient,
} from "@tanstack/react-query";
import { isValidElement, type ReactElement } from "react";
import { createServer, normalizePath } from "vite";
import { requestAiSelection } from "../../src/api/ai-selection.ts";
import { invalidateWorkbenchRequests } from "../../src/api/connection.ts";
import {
  requestAiSelectionSave,
  requestSessionManagementChange,
  requestWorkspaceAction,
} from "../../src/api/mutations.ts";
import {
  clearWorkbenchQueries,
  readWorkbenchQuery,
} from "../../src/api/queries.ts";
import {
  createWorkspaceCommitSubmission,
  createWorkspaceIndexSubmission,
  createWorkspacePushSubmission,
  readRepositoryOperationDisplay,
  readWorkspaceGitResult,
  readWorkspaceStagingDiff,
  readWorkspaceTree,
  workspaceGitRejectionMessage,
} from "../../src/api/repository.ts";
import {
  composeWorkbenchRecordDisplay,
  createRepositoryContextUrl,
  readAiHistoryPage,
  readProjectPage,
  readWorkbenchDisplayQuery,
  readWorkHistoryPage,
  readWorkTaskAttempt,
} from "../../src/api/view.ts";

test("作業領域のステージは固定の拒否と不明な結果を区別する", async () => {
  const submission = createWorkspaceIndexSubmission(
    "prepare",
    "repo.a",
    "direct",
    "file.txt",
    "fixture-token",
  );
  const refused = {
    status: "blocked",
    reason: "workspace_busy",
    effectIssued: false,
    revisionIdentity: null,
  };
  assert.deepEqual(
    await readWorkspaceGitResult(
      submission,
      Response.json(
        { error: "workspace_conflict", details: refused },
        { status: 409 },
      ),
    ),
    { status: "blocked", reason: "workspace_busy" },
  );
  assert.deepEqual(
    await readWorkspaceGitResult(
      submission,
      Response.json({ error: "repository_action_rejected" }, { status: 403 }),
    ),
    { status: "blocked", reason: "repository_action_rejected" },
  );
  await assert.rejects(
    readWorkspaceGitResult(
      submission,
      Response.json({ error: "workspace_unavailable" }, { status: 503 }),
    ),
  );
  await assert.rejects(
    readWorkspaceGitResult(
      submission,
      Response.json({ error: "unknown" }, { status: 403 }),
    ),
  );
});

/** コミットの完了だけが宣言から外れた子の処置を閉じた形で持つ（H8）。 @trace ERB-IT-021 */
test("コミットの結果は宣言から外れた子の処置を閉じた形だけで受け付ける", async () => {
  const commit = createWorkspaceCommitSubmission(
    "repo.a",
    "direct",
    "fixture",
    "fixture-token",
  );
  const completed = {
    status: "completed",
    reason: "revision_created",
    effectIssued: true,
    revisionIdentity: "a".repeat(40),
  };
  const retiredSubmodules = [
    { name: "deps/lib", path: "deps/lib", result: "removed" },
    { name: "deps/old", path: "deps/old", result: "kept_in_use" },
    { name: "deps/other", path: "deps/other", result: "kept_unauthorized" },
  ];
  const result = await readWorkspaceGitResult(
    commit,
    Response.json({ ...completed, retiredSubmodules }, { status: 201 }),
  );
  assert.deepEqual(result, {
    status: "completed",
    reason: "revision_created",
    retiredSubmodules,
  });
  assert.deepEqual(
    await readWorkspaceGitResult(
      commit,
      Response.json(completed, { status: 201 }),
    ),
    { status: "completed", reason: "revision_created" },
  );
  for (const invalid of [
    [],
    [{ name: "deps/lib", path: "deps/lib", result: "deleted" }],
    [{ name: "deps/lib", path: "deps/lib", result: "removed", extra: 1 }],
    [{ name: "", path: "deps/lib", result: "removed" }],
    null,
  ])
    await assert.rejects(
      readWorkspaceGitResult(
        commit,
        Response.json(
          { ...completed, retiredSubmodules: invalid },
          { status: 201 },
        ),
      ),
    );
  // ステージの結果には付かない。
  await assert.rejects(
    readWorkspaceGitResult(
      createWorkspaceIndexSubmission(
        "prepare",
        "repo.a",
        "direct",
        "file.txt",
        "fixture-token",
      ),
      Response.json(
        {
          ...completed,
          reason: "prepare_completed",
          revisionIdentity: null,
          retiredSubmodules,
        },
        { status: 200 },
      ),
    ),
  );
});

/** 名義の欠測は権限拒否やGitの未確認結果に畳まない。 @trace ERB-IT-021 */
test("共有コミットの名義欠測は処置前の拒否として案内する", async () => {
  const reason = "git_commit_identity_unavailable";
  const submission = createWorkspaceCommitSubmission(
    "repo.a",
    "direct",
    "fixture",
    "fixture-token",
  );
  const result = await readWorkspaceGitResult(
    submission,
    Response.json({ error: reason }, { status: 403 }),
  );
  assert.deepEqual(result, { status: "blocked", reason });
  assert.match(
    workspaceGitRejectionMessage(result.reason) ?? "",
    /コミット名義.*コミットしていません/u,
  );
  await assert.rejects(
    readWorkspaceGitResult(
      submission,
      Response.json({ error: reason }, { status: 503 }),
    ),
  );
});

/**
 * Git操作の送信先・応答の表示を、同じ画面の明示操作に限定する。
 * @trace ERB-IT-021
 * @boundary ブラウザーの要求・応答。処置の意味検査はServerの試験で確認する。
 */
test("作業領域のGit操作は選択した作業領域へ送り、別Revisionを成功表示しない", () => {
  const revisionIdentity = "a".repeat(40);
  const target = {
    destination: "origin",
    destinationIdentity: "a".repeat(64),
    branch: "main",
    revisionIdentity,
  };
  assert.throws(() =>
    createWorkspacePushSubmission(
      "repo.a",
      "direct",
      { ...target, revisionIdentity: "unexpected" },
      "fixture",
    ),
  );
  const isolation = createWorkspacePushSubmission(
    "repo.a",
    "11111111-1111-4111-8111-111111111111",
    target,
    "fixture",
    true,
  );
  assert.equal(
    isolation.request.path,
    "/api/repositories/repo.a/workspaces/11111111-1111-4111-8111-111111111111/push",
  );
  assert.deepEqual(JSON.parse(isolation.request.body ?? ""), {
    revisionIdentity,
  });
  const submission = createWorkspacePushSubmission(
    "repo.a",
    "direct",
    target,
    "fixture",
  );
  assert.equal(
    submission.request.path,
    "/api/repositories/repo.a/workspaces/direct/push",
  );
  assert.equal(submission.request.method, "POST");
  assert.ok(submission.request.body);
  assert.deepEqual(JSON.parse(submission.request.body), {
    destination: "origin",
    destinationIdentity: "a".repeat(64),
    branch: "main",
    revisionIdentity,
    humanConfirmed: true,
  });
  const commit = createWorkspaceCommitSubmission(
    "repo.a",
    "direct",
    "fixture",
    "fixture",
  ).request;
  assert.equal(
    commit.path,
    "/api/repositories/repo.a/workspaces/direct/commits",
  );
  assert.equal(commit.method, "POST");
  assert.ok(commit.body);
  assert.deepEqual(JSON.parse(commit.body), { message: "fixture" });
  const unstage = createWorkspaceIndexSubmission(
    "unprepare",
    "repo.a",
    "direct",
    "a.txt",
    "fixture",
  ).request;
  assert.equal(
    unstage.path,
    "/api/repositories/repo.a/workspaces/direct/staging?path=a.txt",
  );
  assert.equal(unstage.method, "DELETE");
  assert.equal(unstage.body, undefined);
  const response = {
    status: "completed",
    reason: "publication_confirmed",
    effectIssued: true,
    revisionIdentity,
  };
  assert.deepEqual(readRepositoryOperationDisplay(submission, response), {
    status: "completed",
    reason: "publication_confirmed",
  });
  assert.equal(
    readRepositoryOperationDisplay(submission, response, 200).status,
    "completed",
  );
  assert.throws(() =>
    readRepositoryOperationDisplay(submission, response, 409),
  );
  const blocked = {
    ...response,
    status: "blocked",
    reason: "publication_revision_changed",
    effectIssued: false,
    revisionIdentity: null,
  };
  const unknown = {
    ...response,
    status: "unknown",
    reason: "publication_result_unknown",
  };
  for (const [value, status] of [
    [blocked, 409],
    [unknown, 503],
  ] as const) {
    assert.equal(
      readRepositoryOperationDisplay(submission, value, status).status,
      value.status,
    );
    assert.throws(() => readRepositoryOperationDisplay(submission, value, 200));
  }
  const prepare = createWorkspaceIndexSubmission(
    "prepare",
    "repo.a",
    "direct",
    "a.txt",
    "fixture",
  );
  const unavailableFilter = {
    ...blocked,
    reason: "prepare_external_filter_unavailable",
  };
  assert.deepEqual(
    readRepositoryOperationDisplay(prepare, unavailableFilter, 503),
    { status: "blocked", reason: "prepare_external_filter_unavailable" },
  );
  assert.throws(() =>
    readRepositoryOperationDisplay(submission, unavailableFilter, 503),
  );
  for (const mismatch of [
    { reason: "unknown_reason" },
    { effectIssued: true },
    { revisionIdentity },
  ])
    assert.throws(() =>
      readRepositoryOperationDisplay(
        prepare,
        { ...unavailableFilter, ...mismatch },
        503,
      ),
    );
  for (const invalid of [
    { ...response, revisionIdentity: "b".repeat(40) },
    { ...response, effectIssued: false },
    { ...response, reason: "publication_result_unknown" },
    { ...response, reason: "revision_created" },
    { ...response, reason: "unexpected free text" },
    { ...response, extra: "unknown" },
  ])
    assert.throws(() => readRepositoryOperationDisplay(submission, invalid));
});

/**
 * 記録の構成状態と検索済みページをBrowserで対応付ける。
 * @trace ERB-IT-021
 * @boundary 同じビュー応答と記録一覧。未構成と観測不能は合成しない。
 */
test("TopicとMeetingの表示は同種の構成状態・ページ・検索条件を結ぶ", () => {
  const data = {
    projectData: {
      topics: { state: "not_configured", items: [], reason: null },
      meetings: { state: "unknown", items: [], reason: "observation_failed" },
    },
    topicPage: { status: "not_configured", records: [], nextCursor: null },
    topicQuery: { query: "Topic" },
    meetingPage: { status: "available", records: [], nextCursor: "next" },
    meetingQuery: { pendingOnly: true },
  } as const;
  assert.deepEqual(composeWorkbenchRecordDisplay(data, "topic"), {
    collection: data.projectData.topics,
    page: data.topicPage,
    query: data.topicQuery,
  });
  assert.deepEqual(composeWorkbenchRecordDisplay(data, "meeting"), {
    collection: data.projectData.meetings,
    page: data.meetingPage,
    query: data.meetingQuery,
  });
});

/**
 * 画面専用の検索状態とServerの取得条件を分ける。
 * @trace ERB-IT-021
 * @boundary Browser URLとビューData要求。ServerのCursorの意味は変更しない。
 */
test("ビューのURLは文書とProjectの検索条件をリポジトリ文脈APIへ送らない", () => {
  const url = new URL(
    "http://workbench.invalid/?repositoryId=repo.a&documentQuery=Roadmap&activityCursor=activity-next&workHistoryCursor=2026-12-14.40&portfolioQuery=CRDD&portfolioState=partial&portfolioCursor=next&treeDirectory=src&treeCursor=more&diffPath=src%2Ftest.ts",
  );
  assert.deepEqual(readWorkbenchDisplayQuery(url.search), {
    document: "Roadmap",
    activityCursor: "activity-next",
    workHistoryCursor: "2026-12-14.40",
    portfolio: { query: "CRDD", state: "partial", cursor: "next" },
  });
  assert.deepEqual(readWorkbenchDisplayQuery(""), {
    document: "",
    activityCursor: "",
    workHistoryCursor: "",
    portfolio: { query: "", state: "", cursor: "" },
  });
  const request = new URL(
    createRepositoryContextUrl(url, "repo.a", "repo.a"),
    url.origin,
  );
  assert.equal(request.searchParams.has("documentQuery"), false);
  assert.equal(request.pathname, "/api/repositories/repo.a/context");
  assert.equal(request.searchParams.get("repositoryId"), null);
  assert.equal(request.searchParams.has("portfolioQuery"), false);
  assert.equal(request.searchParams.has("portfolioState"), false);
  assert.equal(request.searchParams.has("portfolioCursor"), false);
  assert.equal(request.searchParams.has("activityCursor"), false);
  assert.equal(request.searchParams.has("workHistoryCursor"), false);
  for (const name of ["treeDirectory", "treeCursor", "diffPath"])
    assert.equal(request.searchParams.has(name), false);
});

/** @trace ERB-IT-021 */
test("ファイル一覧と差分は専用APIのリポジトリとパスに一致する場合だけ受理する", async (t) => {
  const location = Object.getOwnPropertyDescriptor(globalThis, "location");
  Object.defineProperty(globalThis, "location", {
    configurable: true,
    value: { origin: "http://workbench.invalid" },
  });
  t.after(() => {
    if (location) Object.defineProperty(globalThis, "location", location);
    else Reflect.deleteProperty(globalThis, "location");
  });
  const entry = {
    path: "src/a.ts",
    name: "a.ts",
    kind: "file",
    prepared: false,
    working: true,
    unregistered: false,
  };
  const tree = {
    workspaceId: "direct",
    kind: "tree",
    tree: { directory: "src", entries: [entry], nextCursor: null },
  };
  const diff = {
    workspaceId: "direct",
    repositoryId: "repo.a",
    kind: "diff",
    comparison: "staging",
    head: "a".repeat(40),
    path: "src/a.ts",
    stagedPatch: "",
    unstagedPatch: "+new",
    untracked: false,
  };
  let treeWire: unknown = tree;
  let diffWire: unknown = diff;
  const fetch = t.mock.method(
    globalThis,
    "fetch",
    async (value: URL | string, init?: RequestInit) => {
      const url = new URL(value);
      assert.equal(init?.credentials, "same-origin");
      if (url.pathname === "/api/repositories/repo.a/workspaces/direct/tree") {
        assert.deepEqual(Object.fromEntries(url.searchParams), {
          directory: "src",
          cursor: "next",
        });
        return Response.json(treeWire);
      }
      assert.equal(
        url.pathname,
        "/api/repositories/repo.a/workspaces/direct/diff",
      );
      assert.deepEqual(Object.fromEntries(url.searchParams), {
        path: "src/a.ts",
        comparison: "staging",
      });
      return Response.json(diffWire);
    },
  );
  const signal = new AbortController().signal;
  const readTree = () =>
    readWorkspaceTree("repo.a", "direct", "src", "next", signal, true);
  const readDiff = () =>
    readWorkspaceStagingDiff("repo.a", "direct", "src/a.ts", signal, true);
  assert.deepEqual(await readTree(), tree);
  assert.deepEqual(await readDiff(), diff);
  treeWire = {
    ...tree,
    tree: { ...tree.tree, entries: [{ ...entry, path: "other/a.ts" }] },
  };
  await assert.rejects(readTree, /repository_files_response_invalid/u);
  treeWire = { ...tree, workspaceId: "different-workspace" };
  await assert.rejects(readTree, /repository_files_response_invalid/u);
  diffWire = { ...diff, repositoryId: "repo.b" };
  await assert.rejects(readDiff, /repository_files_response_invalid/u);
  diffWire = { ...diff, path: "src/b.ts" };
  await assert.rejects(readDiff, /repository_files_response_invalid/u);
  assert.equal(fetch.mock.callCount(), 6);
});

/** @trace ERB-IT-021 */
test("Project一覧は専用APIに選択と検索を渡し、別Repositoryの応答を採用しない", async (t) => {
  const location = Object.getOwnPropertyDescriptor(globalThis, "location");
  Object.defineProperty(globalThis, "location", {
    configurable: true,
    value: { origin: "http://workbench.invalid" },
  });
  t.after(() => {
    if (location) Object.defineProperty(globalThis, "location", location);
    else Reflect.deleteProperty(globalThis, "location");
  });
  let source: string | null = "repo.a";
  let state: unknown = "partial";
  let sourceState: unknown = "missing";
  const call = t.mock.method(
    globalThis,
    "fetch",
    async (url: URL | string, init?: RequestInit) => {
      const requested = new URL(url);
      assert.equal(requested.pathname, "/api/projects");
      assert.deepEqual(Object.fromEntries(requested.searchParams), {
        limit: "20",
        repositoryId: "repo.a",
        q: "CRDD",
        state: "partial",
        cursor: "next",
      });
      assert.equal(init?.credentials, "same-origin");
      return Response.json({
        nextCursor: null,
        cursorInvalid: false,
        projects: [
          {
            projectId: "project.example",
            state,
            sources:
              source === null
                ? []
                : [{ repositoryId: source, state: sourceState }],
          },
        ],
      });
    },
  );
  const query = { query: "CRDD", state: "partial", cursor: "next" };
  const signal = new AbortController().signal;
  assert.equal(
    (await readProjectPage("repo.a", query, signal)).projects[0]?.sources[0]
      ?.state,
    "missing",
  );
  source = "repo.other";
  await assert.rejects(
    readProjectPage("repo.a", query, signal),
    /workbench_project_page_invalid/u,
  );
  source = null;
  await assert.rejects(
    readProjectPage("repo.a", query, signal),
    /workbench_project_page_invalid/u,
  );
  source = "repo.a";
  state = "complete";
  await assert.rejects(
    readProjectPage("repo.a", query, signal),
    /workbench_project_page_invalid/u,
  );
  state = "partial";
  sourceState = ["conflicting"];
  await assert.rejects(
    readProjectPage("repo.a", query, signal),
    /workbench_project_page_invalid/u,
  );
  sourceState = "missing";
  state = ["partial"];
  await assert.rejects(
    readProjectPage("repo.a", query, signal),
    /workbench_project_page_invalid/u,
  );
  assert.equal(call.mock.callCount(), 6);
});

/** @trace ERB-IT-021 */
test("活動APIの読取りは対象と継続位置を送り、別対象の結果を拒否する", async (t) => {
  const location = Object.getOwnPropertyDescriptor(globalThis, "location");
  Object.defineProperty(globalThis, "location", {
    configurable: true,
    value: { origin: "http://workbench.invalid" },
  });
  t.after(() => {
    if (location) Object.defineProperty(globalThis, "location", location);
    else Reflect.deleteProperty(globalThis, "location");
  });
  let repositoryId = "repo.a";
  const fetch = t.mock.method(
    globalThis,
    "fetch",
    async (target: URL | string, options?: RequestInit) => {
      assert.equal(
        String(target),
        "http://workbench.invalid/api/repositories/repo.a/ai-history?cursor=next",
      );
      assert.equal(options?.credentials, "same-origin");
      return Response.json({ repositoryId, stages: [], nextCursor: null });
    },
  );
  const read = () =>
    readAiHistoryPage("repo.a", "next", new AbortController().signal, true);
  assert.deepEqual((await read()).stages, []);
  repositoryId = "repo.other";
  await assert.rejects(read(), /workbench_activity_response_invalid/u);
  assert.equal(fetch.mock.callCount(), 2);
});

/** 操作の履歴は別の経路・継続位置を使い、対象外と未観測を空にしない。 @trace ERB-IT-021 */
test("操作の履歴は専用APIから読み、別対象・余剰項目・取得不能を拒否する", async (t) => {
  const location = Object.getOwnPropertyDescriptor(globalThis, "location");
  Object.defineProperty(globalThis, "location", {
    configurable: true,
    value: { origin: "http://workbench.invalid" },
  });
  t.after(() => {
    if (location) Object.defineProperty(globalThis, "location", location);
    else Reflect.deleteProperty(globalThis, "location");
  });
  const cursor = "2026-12-14.40";
  const entry = {
    entryId: "2dd6f239-c725-4dc4-aa45-98975e0bfb27",
    occurredAt: "2026-12-14T03:30:00.000Z",
    principalId: "local.email.fixture@example.invalid",
    operation: "git.pull",
    outcome: "conflicted",
    target: { repositoryId: "repo.a", workspaceId: "direct" },
  };
  let status = 200;
  let entries: unknown[] = [entry];
  let continuation: string | null = null;
  const fetch = t.mock.method(
    globalThis,
    "fetch",
    async (target: URL | string, options?: RequestInit) => {
      assert.equal(
        String(target),
        `http://workbench.invalid/api/repositories/repo.a/history?cursor=${cursor}`,
      );
      assert.equal(options?.credentials, "same-origin");
      return Response.json({ entries, continuation }, { status });
    },
  );
  const read = () =>
    readWorkHistoryPage("repo.a", cursor, new AbortController().signal, true);
  assert.deepEqual((await read()).entries, [entry]);
  // 操作と結果の組合せは実行モデルが所有するため、値ごとの閉じた集合だけを検査する。
  const otherCombinations = [
    { ...entry, outcome: "cancelled" },
    { ...entry, operation: "task.rename" },
  ];
  entries = otherCombinations;
  assert.deepEqual((await read()).entries, otherCombinations);
  for (const malformed of [
    { ...entry, target: { ...entry.target, repositoryId: "repo.other" } },
    { ...entry, target: { ...entry.target, path: "unpublished.txt" } },
    { ...entry, operation: "toString" },
    { ...entry, operation: "git.rebase" },
    { ...entry, outcome: "succeeded" },
  ]) {
    entries = [malformed];
    await assert.rejects(read(), /workbench_work_history_response_invalid/u);
  }
  entries = [];
  assert.deepEqual((await read()).entries, []);
  continuation = cursor;
  await assert.rejects(read(), /workbench_work_history_response_invalid/u);
  status = 503;
  await assert.rejects(read(), /workbench_work_history_response_unavailable/u);
  assert.equal(fetch.mock.callCount(), 10);
});

/**
 * 個別照会の詳細を現在選んだ同じ試行に結び付ける。 @trace ERB-IT-021
 */
test("結果の詳細を開いた試行のIDが応答で一致するときだけ表示へ渡す", async (t) => {
  const location = Object.getOwnPropertyDescriptor(globalThis, "location");
  Object.defineProperty(globalThis, "location", {
    configurable: true,
    value: { origin: "http://workbench.invalid" },
  });
  t.after(() => {
    if (location) Object.defineProperty(globalThis, "location", location);
    else Reflect.deleteProperty(globalThis, "location");
  });
  let attemptId = "selected";
  let missing = false;
  const details = { summary: "選択した試行の詳細", findings: [] };
  const fetch = t.mock.method(
    globalThis,
    "fetch",
    async (target: URL | string, options?: RequestInit) => {
      assert.equal(
        String(target),
        "http://workbench.invalid/api/repositories/repo.a/tasks/task-one/attempts/selected",
      );
      assert.equal(options?.credentials, "same-origin");
      return missing
        ? Response.json({ error: "work_attempt_not_found" }, { status: 404 })
        : Response.json({
            attemptId,
            taskId: "task-one",
            workspaceId: "direct",
            state: "terminal",
            outcome: "completed",
            availableActions: [],
            review: { decision: "approved", findingCount: 0, roundCount: 1 },
            reviewDetails: details,
          });
    },
  );
  const read = () =>
    readWorkTaskAttempt(
      "repo.a",
      "task-one",
      "selected",
      new AbortController().signal,
      true,
    );
  assert.deepEqual((await read())?.reviewDetails, details);
  attemptId = "old";
  await assert.rejects(read(), /workbench_task_attempt_invalid/u);
  missing = true;
  assert.equal(await read(), null);
  assert.equal(fetch.mock.callCount(), 3);
});

/**
 * 同じ設定パネルの再描画・保存・破棄を確認する。
 * @responsibility 実Componentと通信関数を通し、入力保持、再送の抑止、取消を観測する。
 * @trace ERB-IT-021
 * @boundary 状態と効果は局所代役、通信は合成応答。実Browser・Server・AIは使わない。
 */
test("設定Panelは同じ対象の再取得でdraftと保留PUTを失わない", {
  timeout: 15_000,
}, async (t) => {
  const componentPath = "/src/components/ai-selection-management-panel.tsx";
  const hooksPath = "/tests/support/selection-panel-hooks.ts";
  const root = new URL("../../", import.meta.url);
  const componentId = normalizePath(
    fileURLToPath(new URL(`.${componentPath}`, root)),
  );
  const vite = await createServer({
    root: fileURLToPath(root),
    configFile: false,
    oxc: { jsx: { runtime: "automatic" } },
    optimizeDeps: { noDiscovery: true, include: [] },
    ssr: { optimizeDeps: { noDiscovery: true, include: [] } },
    server: { middlewareMode: true, ws: false, watch: null },
    appType: "custom",
    plugins: [
      {
        name: "selection-panel-hook-fixture",
        enforce: "pre",
        transform(source, id) {
          if (normalizePath(id) !== componentId) return null;
          // パネル全体を通常のJSX変換へ渡し、状態と効果の読込みだけを置き換える。
          const reactImport = /\bfrom\s+(?:"react"|'react')/gu;
          assert.equal(Array.from(source.matchAll(reactImport)).length, 1);
          return source.replace(reactImport, `from "${hooksPath}"`);
        },
      },
    ],
  });
  t.after(() => vite.close());
  const hooks = (await vite.ssrLoadModule(
    hooksPath,
  )) as typeof import("../support/selection-panel-hooks.ts");
  const { AiSelectionManagementPanel } = (await vite.ssrLoadModule(
    componentPath,
  )) as typeof import("../../src/components/ai-selection-management-panel.tsx");
  const { GitHostConnectionLink } = (await vite.ssrLoadModule(
    "/src/components/connection.tsx",
  )) as typeof import("../../src/components/connection.tsx");
  const host = "http://workbench.invalid";
  const location = Object.getOwnPropertyDescriptor(globalThis, "location");
  Object.defineProperty(globalThis, "location", {
    configurable: true,
    value: { origin: host },
  });
  t.after(() => {
    if (location) Object.defineProperty(globalThis, "location", location);
    else Reflect.deleteProperty(globalThis, "location");
  });

  const choice = {
    provider: "codex",
    model: "fixture",
    effort: "medium",
  } as const;
  const config = {
    roleDefaults: {
      executor: choice,
      independent_reviewer: choice,
    },
    workTypes: {},
    overrides: {},
  };
  const draft = JSON.stringify({
    ...config,
    workTypes: { edit: { label: "未保存" } },
  });
  const snapshot = { config, identity: "a".repeat(64) };
  const initialRead = { status: "available", reason: null, snapshot } as const;
  const requests: RequestInit[] = [];
  let respond: ((response: Response) => void) | undefined;
  const fetchMock = t.mock.method(
    globalThis,
    "fetch",
    (url: URL, init: RequestInit) => {
      assert.equal(
        String(url),
        `${host}/api/repositories/repository.fixture/ai-selection`,
      );
      assert.equal(init.credentials, "same-origin");
      assert.ok(init.signal);
      assert.equal(respond, undefined);
      requests.push(init);
      return new Promise<Response>((resolve) => {
        respond = resolve;
      });
    },
  );
  const assertRequestCount = (count: number) => {
    assert.equal(fetchMock.mock.callCount(), count);
    assert.equal(requests.length, count);
  };
  const release = (response: Response) => {
    assert.ok(respond);
    const finish = respond;
    respond = undefined;
    finish(response);
  };

  const render = () =>
    hooks.renderSelectionPanel(() =>
      AiSelectionManagementPanel({
        allowed: true,
        actionToken: "fixed",
        repositoryId: "repository.fixture",
        browserSession: true,
        initialRead: structuredClone(initialRead),
      }),
    );

  function* elements(
    value: unknown,
  ): Generator<ReactElement<Record<string, unknown>>> {
    if (Array.isArray(value)) {
      for (const item of value) yield* elements(item);
    } else if (isValidElement<Record<string, unknown>>(value)) {
      yield value;
      yield* elements(value.props.children);
    }
  }

  const observe = () => {
    const views = Array.from(elements(render()));
    const textarea = views.find((view) => view.type === "textarea");
    const form = views.find((view) => view.type === "form");
    const save = views.find((view) => view.props.name === "saveSelection");
    const reload = views.find(
      (view) =>
        view.type === "button" && view.props.children === "現在の設定を再取得",
    );
    const notice = views.find((view) => view.props.role === "status");
    const savedResult = views.find(
      (view) =>
        view.type === "p" &&
        Array.isArray(view.props.children) &&
        view.props.children[0] === "saved",
    );
    assert.ok(textarea && form && save && reload && notice);
    return { textarea, form, save, reload, notice, savedResult };
  };
  const change = (
    element: ReactElement<Record<string, unknown>>,
    value: string,
  ) => {
    const { onChange } = element.props;
    assert.ok(typeof onChange === "function");
    onChange({ currentTarget: { value } });
  };
  const activate = (
    element: ReactElement<Record<string, unknown>>,
    name: "onSubmit" | "onClick",
  ) => {
    const handler = element.props[name];
    assert.ok(typeof handler === "function");
    handler({ preventDefault() {} });
  };
  try {
    change(observe().textarea, draft);
    assert.equal(observe().textarea.props.value, draft);
    activate(observe().form, "onSubmit");
    await timers.setImmediate();
    const saving = observe();
    assert.equal(saving.textarea.props.value, draft);
    assert.equal(saving.save.props.disabled, true);
    activate(saving.form, "onSubmit");
    await timers.setImmediate();
    assertRequestCount(1);
    assert.equal(requests[0]?.method, "PUT");
    assert.equal(
      new Headers(requests[0]?.headers).get("x-crdd-action-token"),
      "fixed",
    );
    assert.equal(requests[0]?.body, `{"config":${draft}}`);
    assert.equal(requests[0]?.signal?.aborted, false);

    release(
      Response.json({
        status: "saved",
        reason: null,
        snapshot: { ...snapshot, config: JSON.parse(draft) },
      }),
    );
    await timers.setImmediate();
    const saved = observe();
    assert.equal(saved.save.props.disabled, false);
    assert.ok(Array.isArray(saved.notice.props.children));
    assert.equal(saved.notice.props.children[0], "保存を確認しました。");
    assert.ok(saved.savedResult);
    assertRequestCount(1);

    activate(saved.form, "onSubmit");
    await timers.setImmediate();
    release(
      Response.json({ error: "git_host_link_required" }, { status: 403 }),
    );
    await timers.setImmediate();
    const rejected = observe();
    assert.ok(Array.isArray(rejected.notice.props.children));
    assert.match(
      String(rejected.notice.props.children[0]),
      /設定を保存していません/u,
    );
    assert.ok(
      Array.from(elements(rejected.notice)).some(
        (view) => view.type === GitHostConnectionLink,
      ),
    );
    assert.equal(rejected.reload.props.disabled, false);
    assert.equal(rejected.savedResult, undefined);
    assertRequestCount(2);

    activate(rejected.reload, "onClick");
    await timers.setImmediate();
    assertRequestCount(3);
    assert.equal(requests[2]?.method ?? "GET", "GET");
    assert.equal(requests[2]?.signal?.aborted, false);
    hooks.unmountSelectionPanel();
    assert.equal(requests[2]?.signal?.aborted, true);
    release(
      Response.json({
        selection: initialRead,
        catalog: { identity: "fixture", catalog: { models: [] } },
        additionalHosts: null,
        canSave: true,
      }),
    );
    await timers.setImmediate();
    assertRequestCount(3);
    assert.equal(hooks.observeSelectionPanelUpdatesAfterUnmount(), 0);
  } finally {
    hooks.unmountSelectionPanel();
    if (respond) release(Response.json({}, { status: 503 }));
    await timers.setImmediate();
  }
});

/**
 * 同一用途でも毎回読取り、失敗・offlineから自動再送しない。
 * @responsibility 成功値と失敗本文をCacheへ残さない。
 * @trace ERB-IT-021
 * @precondition 実QueryClientと合成読取りだけ。
 * @stimulus 同一用途二回、offline一回、秘密風例外一回。
 * @observation 呼出し回数・固定例外・Query Cache空。
 * @oracle 前回値再利用0、失敗再送0、自由本文出力0。
 * @cleanup Online設定とprototypeを復元しQueryを破棄する。
 * @boundary 実Queryと合成読取りの結合。実Browser・Server・外部AIは使用しない。
 */
test("Queryは毎回freshでoffline保留・自動再送・結果保持をしない", async () => {
  const original = QueryClient.prototype.getQueryCache;
  const online = onlineManager.isOnline();
  let cache: QueryCache | undefined;
  QueryClient.prototype.getQueryCache = function () {
    cache = original.call(this);
    return cache;
  };
  let calls = 0;
  try {
    for (const expected of [1, 2]) {
      assert.equal(
        await readWorkbenchQuery(
          "view",
          new AbortController().signal,
          async () => ++calls,
        ),
        expected,
      );
      assert.equal(cache?.getAll().length, 0);
    }
    onlineManager.setOnline(false);
    assert.equal(
      await readWorkbenchQuery(
        "view",
        new AbortController().signal,
        async () => ++calls,
      ),
      3,
    );
    await assert.rejects(
      readWorkbenchQuery("view", new AbortController().signal, async () => {
        calls++;
        throw new Error("fixture-secret-never-output");
      }),
      { message: "workbench_query_unavailable" },
    );
    assert.equal(calls, 4);
    assert.equal(cache?.getAll().length, 0);
  } finally {
    clearWorkbenchQueries();
    onlineManager.setOnline(online);
    QueryClient.prototype.getQueryCache = original;
  }
});

/**
 * 同一URL相当の次要求と接続終了で旧Promiseを再利用しない。
 * @responsibility Caller取消とQuery取消の両方を読取りへ渡す。
 * @trace ERB-IT-021
 * @precondition 外部資源を持たない遅延Promise。
 * @stimulus 旧要求中に同用途の次要求、Caller取消、全Query破棄を行う。
 * @observation 旧Signal取消・次結果・固定失敗と遅延値非採用。
 * @oracle 旧finallyが新要求を取消せず、終了後の値を返さない。
 * @cleanup 全遅延PromiseをsettleしQueryを破棄する。
 * @boundary 実Queryと合成取消・遅延応答の結合。実通信は行わない。
 */
test("Queryは取消済み旧要求を次要求や次接続へ共有しない", async () => {
  let finishOld: ((value: number) => void) | undefined;
  let oldSignal: AbortSignal | undefined;
  const firstOwner = new AbortController();
  const old = readWorkbenchQuery("view", firstOwner.signal, async (signal) => {
    oldSignal = signal;
    return new Promise<number>((resolve) => {
      finishOld = resolve;
    });
  });
  const rejected = assert.rejects(old, {
    message: "workbench_query_unavailable",
  });
  let finishNext: ((value: number) => void) | undefined;
  let nextSignal: AbortSignal | undefined;
  const next = readWorkbenchQuery(
    "view",
    new AbortController().signal,
    async (signal) => {
      nextSignal = signal;
      return new Promise<number>((resolve) => {
        finishNext = resolve;
      });
    },
  );
  assert.equal(oldSignal?.aborted, false);
  assert.equal(nextSignal?.aborted, false);
  firstOwner.abort();
  assert.equal(oldSignal?.aborted, true);
  finishOld?.(1);
  await rejected;
  assert.equal(nextSignal?.aborted, false);
  finishNext?.(2);
  assert.equal(await next, 2);
  const owner = new AbortController();
  let callerSignal: AbortSignal | undefined;
  let finishCaller: (() => void) | undefined;
  const cancelled = readWorkbenchQuery(
    "ai-selection",
    owner.signal,
    async (signal) => {
      callerSignal = signal;
      await new Promise<void>((resolve) => {
        finishCaller = resolve;
      });
      return 1;
    },
  );
  const cancellation = assert.rejects(cancelled, {
    message: "workbench_query_unavailable",
  });
  owner.abort();
  assert.equal(callerSignal?.aborted, true);
  finishCaller?.();
  await cancellation;
  let closingSignal: AbortSignal | undefined;
  let finishClosing: (() => void) | undefined;
  const closing = readWorkbenchQuery(
    "view",
    new AbortController().signal,
    async (signal) => {
      closingSignal = signal;
      await new Promise<void>((resolve) => {
        finishClosing = resolve;
      });
      return 3;
    },
  );
  const closed = assert.rejects(closing);
  clearWorkbenchQueries();
  assert.equal(closingSignal?.aborted, true);
  finishClosing?.();
  await closed;
});

/**
 * 非鍵POSTを一回送り、Form・応答をMutation記録へ保持しない。
 * @responsibility 失敗を再送せず、鍵専用操作をMutationへ入れない。
 * @trace ERB-IT-021
 * @precondition 合成fetch／locationと実Mutation Cache。
 * @stimulus Workspace更新、AI設定の保存と再取得、通信故障、鍵専用Pathを与える。
 * @observation 送信回数、返却応答、Cache空、固定拒否。
 * @oracle 各許可操作一回・共有読書きだけCookie搬送・失敗後Cache0。
 * @cleanup fetch・location・prototypeと資格参照を復元する。
 * @boundary 実Mutationと合成fetchの結合。鍵操作・実Server・外部AIは使用しない。
 */
test("Mutationは操作を一回だけ送りCacheを回収する", async () => {
  const workspaceId = "00000000-0000-4000-8000-000000000001";
  const originalFetch = globalThis.fetch;
  const location = Object.getOwnPropertyDescriptor(globalThis, "location");
  const original = QueryClient.prototype.getMutationCache;
  let cache: MutationCache | undefined;
  QueryClient.prototype.getMutationCache = function () {
    cache = original.call(this);
    return cache;
  };
  Object.defineProperty(globalThis, "location", {
    configurable: true,
    value: { origin: "http://127.0.0.1:12345" },
  });
  let calls = 0;
  globalThis.fetch = async (url, init) => {
    calls++;
    if (calls >= 4) {
      assert.equal(
        String(url),
        "http://127.0.0.1:12345/api/repositories/fixture/ai-selection",
      );
      assert.equal(
        init?.credentials,
        calls === 4 || calls === 5 ? "same-origin" : "omit",
      );
      assert.equal(new Headers(init?.headers).has("Authorization"), false);
      if (calls === 4) {
        assert.equal(init?.method, "PUT");
        assert.equal(
          new Headers(init.headers).get("x-crdd-action-token"),
          "action",
        );
        assert.deepEqual(JSON.parse(String(init.body)), {
          config: {},
        });
        return new Response("{}");
      }
      assert.equal(init?.method ?? "GET", "GET");
      return Response.json({
        selection: {
          status: "missing",
          reason: "ai_selection_not_configured",
          snapshot: null,
        },
        catalog: {
          identity: "fixture",
          catalog: { models: [] },
        },
        additionalHosts: null,
        canSave: true,
      });
    }
    assert.match(
      String(url),
      /\/api\/repositories\/fixture\/workspaces\/[0-9a-f-]+$/u,
    );
    assert.equal(init?.method, "DELETE");
    assert.equal(init?.credentials, calls === 3 ? "same-origin" : "omit");
    assert.equal(
      new Headers(init?.headers).get("x-crdd-action-token"),
      "a".repeat(43),
    );
    assert.equal(init?.body, undefined);
    if (calls === 2) throw new Error("fixture-secret-never-output");
    return Response.json({ status: "discarded", workspaceId });
  };
  try {
    const request = { kind: "delete", workspaceId } as const;
    const signal = new AbortController().signal;
    const discard = (browserSession: boolean) =>
      requestWorkspaceAction(
        "fixture",
        request,
        "a".repeat(43),
        signal,
        browserSession,
      );
    assert.deepEqual(await discard(false), { status: "discarded" });
    assert.equal(cache?.getAll().length, 0);
    assert.deepEqual(await discard(false), { status: "unknown" });
    assert.deepEqual(await discard(true), { status: "discarded" });
    assert.equal(
      (
        await requestAiSelectionSave(
          "fixture",
          "action",
          { configText: "{}" },
          signal,
          true,
        )
      ).status,
      200,
    );
    assert.equal(
      (await requestAiSelection("fixture", signal, true)).selection.status,
      "missing",
    );
    assert.equal(
      (await requestAiSelection("fixture", signal, false)).selection.status,
      "missing",
    );
    assert.equal(calls, 6);
    assert.equal(cache?.getAll().length, 0);
  } finally {
    globalThis.fetch = originalFetch;
    QueryClient.prototype.getMutationCache = original;
    invalidateWorkbenchRequests();
    if (location) Object.defineProperty(globalThis, "location", location);
    else Reflect.deleteProperty(globalThis, "location");
  }
});

test("管理セッションの変更は対応するREST操作を一回だけ送る", async (t) => {
  const cases = [
    [
      "updateUserName",
      { userId: "user", username: "改名" },
      "PATCH",
      "/api/users/user",
      { username: "改名" },
    ],
    [
      "updateUserRole",
      { userId: "user", currentRole: "developer", nextRole: "manager" },
      "PUT",
      "/api/users/user/role",
      { currentRole: "developer", nextRole: "manager" },
    ],
    [
      "unregisterRepository",
      { repositoryId: "repo" },
      "DELETE",
      "/api/repositories/repo",
      {},
    ],
  ] as const;
  let sent = 0;
  const fetch = t.mock.method(
    globalThis,
    "fetch",
    async (url: string, init: RequestInit) => {
      const response = cases[sent++];
      assert.ok(response);
      const [, , method, path, body] = response;
      assert.equal(url, path);
      assert.equal(init.method, method);
      assert.equal(init.credentials, "same-origin");
      assert.equal(init.redirect, "error");
      const headers = new Headers(init.headers);
      assert.equal(headers.has("Authorization"), false);
      assert.equal(headers.get("X-CRDD-Operation-Id"), "operation");
      assert.equal(headers.get("X-CRDD-Form-Token"), "form-token");
      assert.equal(headers.has("X-CRDD-Action-Token"), false);
      if (method === "DELETE") {
        assert.equal(init.body, undefined);
        throw new Error("応答喪失");
      }
      assert.deepEqual(JSON.parse(String(init.body)), body);
      return new Response(null, { status: 200 });
    },
  );
  const signal = new AbortController().signal;
  const envelope = { operationId: "operation", formToken: "form-token" };
  try {
    for (const [operation, fields] of cases) {
      const form = new URLSearchParams({
        operation,
        ...fields,
      });
      if (operation === "unregisterRepository")
        await assert.rejects(
          requestSessionManagementChange(form, envelope, signal),
          /応答喪失/u,
        );
      else
        assert.equal(
          (await requestSessionManagementChange(form, envelope, signal)).status,
          200,
        );
    }
    assert.throws(
      () =>
        requestSessionManagementChange(
          new URLSearchParams({ operation: "unknownOperation" }),
          envelope,
          signal,
        ),
      /management_unavailable/u,
    );
    assert.equal(sent, cases.length);
  } finally {
    fetch.mock.restore();
    invalidateWorkbenchRequests();
  }
});
