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
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  type MutationCache,
  onlineManager,
  type QueryCache,
  QueryClient,
} from "@tanstack/react-query";
import { requestAiSelection } from "../../src/api/ai-selection.ts";
import { invalidateWorkbenchRequests } from "../../src/api/connection.ts";
import {
  requestAiRequestAction,
  requestAiSelectionSave,
  requestSessionManagementChange,
  requestWorkspace,
} from "../../src/api/mutations.ts";
import {
  clearWorkbenchQueries,
  readWorkbenchQuery,
} from "../../src/api/queries.ts";
import {
  readRepositoryFileSelection,
  readRepositoryFiles,
  readRepositoryOperationDisplay,
  readRepositorySubmission,
  repositoryFilesLocation,
} from "../../src/api/repository.ts";
import {
  composeWorkbenchRecordDisplay,
  createSelectedWorkbenchViewUrl,
  readCurrentAiRequest,
  readExecutionActivityPage,
  readProjectPage,
  readWorkbenchDisplayQuery,
} from "../../src/api/view.ts";

/** 実画面と同じClientが対象別GETだけを送る。 @trace ARCH-000015 */
test("進行照会は対象リポジトリの現在依頼だけをGETする", async (t) => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "location");
  Object.defineProperty(globalThis, "location", {
    configurable: true,
    value: { origin: "http://127.0.0.1:12345" },
  });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "location", previous);
    else Reflect.deleteProperty(globalThis, "location");
  });
  const snapshot = {
    requestId: "current",
    mode: "read_only_advice",
    executionSelection: null,
    status: "running",
    reason: null,
    resultAvailable: false,
    facts: [],
    sharedAnalysis: [],
    additionalInferences: [],
    nextOptions: [],
  };
  let credentials: RequestCredentials = "same-origin";
  const request = t.mock.method(
    globalThis,
    "fetch",
    async (url: RequestInfo | URL, init?: RequestInit) => {
      assert.equal(
        String(url),
        "http://127.0.0.1:12345/api/repositories/repository.fixture/ai-request",
      );
      assert.equal(init?.method ?? "GET", "GET");
      assert.equal(init?.body, undefined);
      assert.ok(init?.signal);
      assert.equal(init?.credentials, credentials);
      assert.equal(new Headers(init?.headers).has("Authorization"), false);
      return Response.json(snapshot);
    },
  );
  const controller = new AbortController();
  assert.deepEqual(
    await readCurrentAiRequest("repository.fixture", controller.signal, true),
    snapshot,
  );
  credentials = "omit";
  assert.deepEqual(
    await readCurrentAiRequest("repository.fixture", controller.signal),
    snapshot,
  );
  controller.abort();
  await assert.rejects(
    readCurrentAiRequest("repository.fixture", controller.signal),
  );
  assert.equal(request.mock.callCount(), 2);
});

/** UIの送信を操作・対象・依頼IDへ固定し、不要な搬送項目を除く。 @trace ARCH-000015 */
test("AI依頼の開始・取消・選択はそれぞれ対応するJSON要求だけを送る", async (t) => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "location");
  Object.defineProperty(globalThis, "location", {
    configurable: true,
    value: { origin: "http://127.0.0.1:12345" },
  });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "location", previous);
    else Reflect.deleteProperty(globalThis, "location");
  });
  const calls: unknown[] = [];
  let replacementResponse: Response | undefined;
  t.mock.method(
    globalThis,
    "fetch",
    async (url: RequestInfo | URL, init?: RequestInit) => {
      calls.push({
        path: new URL(String(url)).pathname,
        method: init?.method,
        credentials: init?.credentials,
        token: new Headers(init?.headers).get("x-crdd-action-token"),
        authorization: new Headers(init?.headers).get("authorization"),
        body: JSON.parse(String(init?.body)),
      });
      if (replacementResponse) return replacementResponse;
      if (new URL(String(url)).pathname.endsWith("/ai-requests"))
        return Response.json(
          { status: "accepted", reason: null, requestId: "current" },
          { status: 202 },
        );
      return Response.json(
        {
          requestId: "current",
          mode: "read_only_advice",
          executionSelection: null,
          status: "running",
          reason: null,
          resultAvailable: false,
          facts: [],
          sharedAnalysis: [],
          additionalInferences: [],
          nextOptions: [],
        },
        {
          status: new URL(String(url)).pathname.endsWith("/cancel") ? 202 : 200,
        },
      );
    },
  );
  const newForm = (operation: string) => {
    const form = new FormData();
    form.set("actionToken", "synthetic");
    form.set("operation", operation);
    form.set("requestId", "current");
    return form;
  };
  const start = newForm("start");
  start.set("mode", "read_only_advice");
  start.set("prompt", "fixture");
  const signal = new AbortController().signal;
  for (const form of [start, newForm("cancel"), newForm("observe")])
    assert.equal(
      await requestAiRequestAction("repository.fixture", form, signal, true),
      "confirmed",
    );
  const base = "/api/repositories/repository.fixture";
  assert.deepEqual(calls, [
    {
      path: `${base}/ai-requests`,
      method: "POST",
      credentials: "same-origin",
      token: "synthetic",
      authorization: null,
      body: {
        requestId: "current",
        mode: "read_only_advice",
        prompt: "fixture",
      },
    },
    {
      path: `${base}/ai-requests/current/cancel`,
      method: "POST",
      credentials: "same-origin",
      token: "synthetic",
      authorization: null,
      body: {},
    },
    {
      path: `${base}/ai-request`,
      method: "PUT",
      credentials: "same-origin",
      token: "synthetic",
      authorization: null,
      body: { requestId: "current" },
    },
  ]);
  const duplicate = newForm("observe");
  duplicate.append("requestId", "foreign");
  await assert.rejects(
    requestAiRequestAction("repository.fixture", duplicate, signal),
  );
  assert.equal(calls.length, 3);
  replacementResponse = new Response("{", { status: 409 });
  await assert.rejects(
    requestAiRequestAction("repository.fixture", start, signal),
  );
  replacementResponse = Response.json(
    { status: "accepted", reason: null, requestId: "foreign" },
    { status: 202 },
  );
  await assert.rejects(
    requestAiRequestAction("repository.fixture", start, signal),
  );
  replacementResponse = Response.json(
    {
      error: "ai_request_rejected",
      details: {
        status: "blocked",
        reason: "already_running",
        requestId: null,
      },
    },
    { status: 409 },
  );
  assert.equal(
    await requestAiRequestAction("repository.fixture", start, signal),
    "blocked",
  );
  assert.equal(calls.length, 6);
});

/**
 * Git操作の送信先・応答の表示を、同じ画面の明示操作に限定する。
 * @trace ERB-IT-021
 * @boundary ブラウザーの要求・応答。処置の意味検査はServerの試験で確認する。
 */
test("Repository画面は別対象を送信せず別Revisionを成功表示しない", () => {
  const revisionIdentity = "a".repeat(40);
  const form = new URLSearchParams({
    operation: "push_commit",
    actionToken: "fixture",
    repositoryId: "repo.a",
    destination: "origin",
    branch: "main",
    revisionIdentity,
    humanConfirmed: "true",
  });
  assert.throws(() => readRepositorySubmission(form, "repo.b", "fixture"));
  assert.throws(() => readRepositorySubmission(form, "repo.a", "other"));
  const duplicate = new URLSearchParams(form);
  duplicate.append("repositoryId", "repo.a");
  assert.throws(() => readRepositorySubmission(duplicate, "repo.a", "fixture"));
  const unrelated = new URLSearchParams(form);
  unrelated.append("credential", "unexpected");
  assert.throws(() => readRepositorySubmission(unrelated, "repo.a", "fixture"));
  const submission = readRepositorySubmission(form, "repo.a", "fixture");
  assert.equal(
    submission.request.path,
    `/api/repositories/repo.a/commits/${revisionIdentity}/push`,
  );
  assert.equal(submission.request.method, "POST");
  assert.ok(submission.request.body);
  assert.deepEqual(JSON.parse(submission.request.body), {
    destination: "origin",
    branch: "main",
    humanConfirmed: true,
  });
  const commit = readRepositorySubmission(
    new URLSearchParams({
      repositoryId: "repo.a",
      actionToken: "fixture",
      operation: "create_commit",
      message: "fixture",
    }),
    "repo.a",
    "fixture",
  ).request;
  assert.equal(commit.path, "/api/repositories/repo.a/commits");
  assert.equal(commit.method, "POST");
  assert.ok(commit.body);
  assert.deepEqual(JSON.parse(commit.body), { message: "fixture" });
  const unstage = readRepositorySubmission(
    new URLSearchParams({
      repositoryId: "repo.a",
      actionToken: "fixture",
      operation: "unprepare",
      path: "a.txt",
    }),
    "repo.a",
    "fixture",
  ).request;
  assert.equal(unstage.path, "/api/repositories/repo.a/staging?path=a.txt");
  assert.equal(unstage.method, "DELETE");
  assert.equal(unstage.body, undefined);
  const response = {
    status: "completed",
    reason: "publication_confirmed",
    effectIssued: true,
    effectConfirmed: true,
    revisionIdentity,
    automaticRetryIssued: false,
    forcePublicationIssued: false,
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
    effectConfirmed: false,
    revisionIdentity: null,
  };
  const unknown = {
    ...response,
    status: "unknown",
    reason: "publication_result_unknown",
    effectConfirmed: false,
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
  const prepare = readRepositorySubmission(
    new URLSearchParams({
      repositoryId: "repo.a",
      actionToken: "fixture",
      operation: "prepare",
      path: "a.txt",
    }),
    "repo.a",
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
    { effectConfirmed: true },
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
    { ...response, effectConfirmed: false },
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
test("ビューのURLは文書とProjectの検索条件を概要APIへ送らない", () => {
  const url = new URL(
    "http://workbench.invalid/?repositoryId=repo.a&documentQuery=Roadmap&activityCursor=activity-next&portfolioQuery=CRDD&portfolioState=partial&portfolioCursor=next&treeDirectory=src&treeCursor=more&diffPath=src%2Ftest.ts",
  );
  assert.deepEqual(readWorkbenchDisplayQuery(url.search), {
    document: "Roadmap",
    activityCursor: "activity-next",
    portfolio: { query: "CRDD", state: "partial", cursor: "next" },
  });
  assert.deepEqual(readWorkbenchDisplayQuery(""), {
    document: "",
    activityCursor: "",
    portfolio: { query: "", state: "", cursor: "" },
  });
  const request = new URL(
    createSelectedWorkbenchViewUrl(url, "repo.a"),
    url.origin,
  );
  assert.equal(request.searchParams.has("documentQuery"), false);
  assert.equal(request.searchParams.get("repositoryId"), "repo.a");
  assert.equal(request.searchParams.has("portfolioQuery"), false);
  assert.equal(request.searchParams.has("portfolioState"), false);
  assert.equal(request.searchParams.has("portfolioCursor"), false);
  assert.equal(request.searchParams.has("activityCursor"), false);
  for (const name of ["treeDirectory", "treeCursor", "diffPath"])
    assert.equal(request.searchParams.has(name), false);
  assert.deepEqual(readRepositoryFileSelection(url.search), {
    directory: "src",
    cursor: "more",
    diff: "src/test.ts",
  });
  const parent = new URL(repositoryFilesLocation(url.search, ""), url);
  assert.equal(parent.searchParams.get("repositoryId"), "repo.a");
  assert.equal(parent.searchParams.get("portfolioQuery"), "CRDD");
  assert.equal(parent.searchParams.has("diffPath"), false);
  assert.equal(parent.hash, "#repository");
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
    repositoryId: "repo.a",
    kind: "tree",
    tree: { directory: "src", entries: [entry], nextCursor: null },
  };
  const diff = {
    repositoryId: "repo.a",
    kind: "diff",
    diff: {
      path: "src/a.ts",
      preparedPatch: "",
      workingPatch: "+new",
      unregistered: false,
    },
  };
  let treeWire: unknown = tree;
  let diffWire: unknown = diff;
  const fetch = t.mock.method(
    globalThis,
    "fetch",
    async (value: URL | string, init?: RequestInit) => {
      const url = new URL(value);
      assert.equal(init?.credentials, "same-origin");
      if (url.pathname === "/api/repositories/repo.a/worktree/tree") {
        assert.deepEqual(Object.fromEntries(url.searchParams), {
          directory: "src",
          cursor: "next",
        });
        return Response.json(treeWire);
      }
      assert.equal(url.pathname, "/api/repositories/repo.a/worktree/diff");
      assert.deepEqual(Object.fromEntries(url.searchParams), {
        path: "src/a.ts",
      });
      return Response.json(diffWire);
    },
  );
  const signal = new AbortController().signal;
  const readTree = () =>
    readRepositoryFiles("tree", "repo.a", "src", "next", signal, true);
  const readDiff = () =>
    readRepositoryFiles("diff", "repo.a", "src/a.ts", "", signal, true);
  assert.deepEqual(await readTree(), tree);
  assert.deepEqual(await readDiff(), diff);
  treeWire = {
    ...tree,
    tree: { ...tree.tree, entries: [{ ...entry, path: "other/a.ts" }] },
  };
  await assert.rejects(readTree, /repository_files_response_invalid/u);
  diffWire = { ...diff, repositoryId: "repo.b" };
  await assert.rejects(readDiff, /repository_files_response_invalid/u);
  diffWire = { ...diff, diff: { ...diff.diff, path: "src/b.ts" } };
  await assert.rejects(readDiff, /repository_files_response_invalid/u);
  assert.equal(fetch.mock.callCount(), 5);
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
        retainedAsSourceOfTruth: false,
        nextCursor: null,
        cursorInvalid: false,
        projects: [
          {
            projectId: "project.example",
            state,
            sourceCount: source === null ? 0 : 1,
            repositoryIds: source === null ? [] : [source],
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
  let projectId = "project.example";
  let repositoryId = "repo.a";
  const fetch = t.mock.method(
    globalThis,
    "fetch",
    async (target: URL | string, options?: RequestInit) => {
      assert.equal(
        String(target),
        "http://workbench.invalid/api/repositories/repo.a/activity?cursor=next",
      );
      assert.equal(options?.credentials, "same-origin");
      return Response.json({
        projectId,
        state: "absent",
        reason: "runtime_activity_state_absent",
        projection: null,
        currentSourceRepositoryId: null,
        sources: [{ repositoryId, revision: null }],
        eventState: "observed",
        eventReason: "runtime_activity_events_observed",
        events: [],
        eventContinuation: null,
      });
    },
  );
  const read = () =>
    readExecutionActivityPage(
      "repo.a",
      "project.example",
      "next",
      new AbortController().signal,
      true,
    );
  assert.equal((await read()).state, "absent");
  projectId = "project.other";
  await assert.rejects(read(), /workbench_activity_response_invalid/u);
  projectId = "project.example";
  repositoryId = "repo.other";
  await assert.rejects(read(), /workbench_activity_response_invalid/u);
  assert.equal(fetch.mock.callCount(), 3);
});

/**
 * 通信条件は参考表示とし、要求へ表示時Hashを含めない構成を確認する。
 * @responsibility 選択の変更と参考表示の更新を観測する。
 * @trace ERB-IT-021
 * @precondition 実React createElementと局所useState代役。Browser DOM自体は別確認。
 * @stimulus Provider変更、同ProviderでHash変更、元条件の再描画。
 * @observation checkboxのkey、通信先表示とhidden Hashの不存在。
 * @oracle 選択変更は確認をリセットし、参考通信条件の更新では依頼入力を再生成しない。
 * @cleanup 同期子Process終了でModule代役を破棄。File・Network作成なし。
 * @boundary 実Componentの要素構築。Browserの操作成立へ拡張しない。
 */
test("通信設定は参考表示とし表示時Hashを要求へ搬送しない", () => {
  const component = path.resolve(
    import.meta.dirname,
    "../../src/components/ai-request-panel.tsx",
  );
  const script = `
    import assert from 'node:assert/strict';
    import fs from 'node:fs';
    import {stripTypeScriptTypes} from 'node:module';
    import vm from 'node:vm';
    import {createElement} from 'react';
    let selected=''; let workType=''; let hook=0;let identityState;
    const source=stripTypeScriptTypes(fs.readFileSync(${JSON.stringify(component)},'utf8'),{mode:'transform'});
    const module=new vm.SourceTextModule(source);
    await module.link(specifier=>{
      const values=specifier==='react'?{createElement,useState:(initial)=>{if(typeof initial==='function'){identityState??=initial();return[identityState,value=>{identityState=value;}];}const n=hook++;return[n===2?selected:n===1?workType:initial,()=>{}];}}:{ActionTokenInput:()=>null,EmptyState:()=>null,WorkbenchPanel:()=>null};
      return new vm.SyntheticModule(Object.keys(values),function(){for(const [key,value]of Object.entries(values))this.setExport(key,value);});
    });
    await module.evaluate();
    const profiles={selection:{status:'available',snapshot:{config:{roleDefaults:{advice:{provider:'codex',model:'m1',effort:'medium'}},workTypes:{},overrides:{}}}},catalog:{catalog:{models:[{provider:'codex',modelIdentifier:'m1',supportedPurposes:['advice'],supportedEfforts:['medium']},{provider:'claude',modelIdentifier:'m2',supportedPurposes:['advice'],supportedEfforts:['medium']}]}}};
    const policies=['first.example.com'];
    /**
     * React要素木から対象を探す。
     * @responsibility 固定試験の要素Propertyを再帰観測する。
     * @trace ERB-IT-021
     * @precondition 局所React要素だけを受け取る。
     * @stimulus 固定predicateで深さ優先検索する。
     * @observation 最初の一致要素またはnull。
     * @oracle 無関係な要素の値を補完しない。
     * @cleanup N/A: 局所値のみ。
     * @boundary VM内の要素構成。実DOMではない。
     */
    function find(element,predicate){if(!element||typeof element!=='object')return null;if(predicate(element))return element;for(const child of [element.props?.children].flat(Infinity)){const found=find(child,predicate);if(found)return found;}return null;}
    const tree=module.namespace.renderWorkbenchAiRequest('token',profiles,true,null,null,policies);
    const identity=find(tree,e=>typeof e.type==='function'&&e.type.name==='AiRequestIdentity');assert.ok(identity);
    const identityValue=()=>identity.type(identity.props);
    const originalId=find(identityValue(),e=>e.props?.name==='requestId').props.value;
    assert.match(originalId,/^request-/);assert.equal(find(identityValue(),e=>e.props?.name==='requestId').props.value,originalId);
    find(identityValue(),e=>e.type==='button').props.onClick();assert.notEqual(find(identityValue(),e=>e.props?.name==='requestId').props.value,originalId);
    identityState=undefined;assert.equal(find(identity.type({...identity.props,initialRequestId:'saved-request'}),e=>e.props?.name==='requestId').props.value,'saved-request');
    const profile=find(tree,e=>typeof e.type==='function'&&e.type.name==='AiRequestSelection');
    assert.ok(profile);assert.equal(profile.key,null);
    /**
     * 現在選択の確認identityと通信先の参考表示を読む。
     * @responsibility 実Componentを通して同じ描画の二値を観測する。
     * @trace ERB-IT-021
     * @precondition Profile部品を一つ特定済み。
     * @stimulus 固定propsと局所選択値で部品を構築する。
     * @observation checkbox key、通信先表示とhidden Hashの不存在。
     * @oracle 別描画の値を混在させない。
     * @cleanup N/A: 局所値のみ。
     * @boundary VM内の実Component、実DOMではない。
     */
    function observe(){hook=0;const value=profile.type(profile.props);assert.equal(find(value,e=>e.props?.name==='expectedNetworkPolicyHash'),null);assert.equal(find(value,e=>e.props?.name==='externalSendConfirmed'),null);return {policy:find(value,e=>e.type==='p'&&typeof e.props.children==='string'&&e.props.children.startsWith('Repository追加通信先')).props.children};}
    const first=observe();assert.ok(first.policy.includes('first.example.com'));
    profiles.selection.snapshot.config.workTypes.constructor={label:'constructor'};workType='constructor';assert.ok(observe().policy.includes('first.example.com'));
    profiles.selection.snapshot.config.overrides.advice={constructor:{provider:'claude',model:'m2',effort:'medium'}};assert.ok(observe().policy.includes('first.example.com'));workType='';
    selected=JSON.stringify({provider:'claude',model:'m2',effort:'medium'});const second=observe();assert.ok(second.policy.includes('first.example.com'));
    policies.push('new.example.com');const third=observe();assert.ok(third.policy.includes('new.example.com'));assert.deepEqual(observe(),third);
  `;
  const result = spawnSync(
    process.execPath,
    ["--experimental-vm-modules", "--input-type=module", "-e", script],
    {
      cwd: path.resolve(import.meta.dirname, "../.."),
      encoding: "utf8",
      windowsHide: true,
      timeout: 15000,
    },
  );
  assert.equal(result.error, undefined);
  assert.equal(result.status, 0, result.stderr);
  const overview = fs.readFileSync(
    path.resolve(import.meta.dirname, "../../src/pages/overview.tsx"),
    "utf8",
  );
  assert.match(
    overview,
    /key=\{`ai-request:\$\{model.selectedRepositoryId\}:\$\{model.actionToken\}`\}/u,
  );
});

/**
 * 同一対象の再描画で設定編集と保留要求を初期化しない。
 * @responsibility 実PanelのHook寿命と取消処理を局所代役で反証する。
 * @trace ERB-IT-021
 * @precondition JSX描画直前までの実Componentと合成Hook・HTTP。
 * @stimulus draft編集、PUT保留中の新しい初期値、完了とunmount。
 * @observation draft、要求数、取消Signal、busyと保存結果。
 * @oracle 同一対象更新でdraft維持・不要abort0、完了後busy false、unmount取消。
 * @cleanup 子Process・保留Promise・局所Hookをすべて終了する。
 * @boundary DOM描画・実Browser・実HTTPの代替ではない。
 */
test("設定Panelは同じ対象の再取得でdraftと保留PUTを失わない", () => {
  const component = path.resolve(
    import.meta.dirname,
    "../../src/components/ai-selection-management-panel.tsx",
  );
  const script = `
    import assert from 'node:assert/strict';
    import fs from 'node:fs';
    import vm from 'node:vm';
    import {stripTypeScriptTypes} from 'node:module';
    const original=fs.readFileSync(${JSON.stringify(component)},'utf8');
    const source=stripTypeScriptTypes(original.slice(0,original.indexOf('  const edited = readSelectionDraft(draft);'))+'return {execute,setDraft,draft,busy,result};}',{mode:'transform'});
    const states=[], refs=[], effects=[];let stateIndex=0,refIndex=0,effectIndex=0,calls=0,signal,finish;
    const hooks={useState(initial){const index=stateIndex++;if(!(index in states))states[index]=initial;return[states[index],value=>{states[index]=typeof value==='function'?value(states[index]):value;}];},useRef(initial){const index=refIndex++;return refs[index]??=( {current:initial});},useEffect(effect,deps){const index=effectIndex++;const old=effects[index];if(!old||deps.some((v,i)=>v!==old.deps[i])){old?.cleanup?.();effects[index]={deps,cleanup:effect()};}}};
    /**
     * 保留するHTTP代役を一要求へ結合する。
     * @responsibility 要求数と取消Signalを捕捉して外部通信を行わない。
     * @trace ERB-IT-021
     * @precondition 合成PathとSignal。
     * @stimulus 要求を保留し明示解放する。
     * @observation 呼出し件数とSignal。
     * @oracle 再描画で不要取消・再送なし。
     * @cleanup 親Caseが全Promiseを解放する。
     * @boundary 自己生成試験内の局所代役／専用Browser。実AIなし。
     */
    const pending=async(_path,options)=>{calls++;signal=options.signal;return new Promise(resolve=>{finish=resolve;});};
    const module=new vm.SourceTextModule(source);
    await module.link(specifier=>{
      const values=specifier==='react'?hooks:specifier.endsWith('mutations.ts')?{requestAiSelectionSave:(repository, token, input, signal, browserSession)=>{assert.equal(repository,'repository.fixture');assert.equal(token,'fixed');assert.equal(Object.hasOwn(input,'expectedIdentity'),false);assert.equal(input.configText,'{"draft":"unsaved"}');assert.equal(browserSession,true);return pending(repository,{signal});}}:specifier.endsWith('queries.ts')?{readWorkbenchQuery:(_purpose,signal,read)=>read(signal)}:specifier.endsWith('ai-selection.ts')?{inspectWorkbenchSelectionResult:(_config,value)=>value,requestAiSelection:async(repository,signal,browserSession)=>{assert.equal(repository,'repository.fixture');assert.equal(browserSession,true);const response=await pending(repository,{signal});return response.json();}}:{WorkbenchPanel:()=>null};
      if (specifier.endsWith('/response.ts')) values.readOperationResponse = async (response) => response.json();
      return new vm.SyntheticModule(Object.keys(values),function(){for(const[key,value]of Object.entries(values))this.setExport(key,value);});
    });
    await module.evaluate();
    const initialRead={status:'available',reason:null,snapshot:{identity:'a'.repeat(64),config:{}}};
    const props={actionToken:'fixed',repositoryId:'repository.fixture',browserSession:true,allowed:true,initialRead};
    /**
     * 同一対象の次描画を再構成する。
     * @responsibility 実Componentに新しい初期Objectを渡してHook寿命を反証する。
     * @trace ERB-IT-021
     * @precondition 局所Hookの配列。
     * @stimulus Indexを戻して同じComponentを呼ぶ。
     * @observation draft・busy・操作関数。
     * @oracle 同じ対象でmount効果を再初期化しない。
     * @cleanup Case末尾で全効果を終了する。
     * @boundary 自己生成試験内の局所代役／専用Browser。実AIなし。
     */
    const render=()=>{stateIndex=refIndex=effectIndex=0;return module.namespace.AiSelectionManagementPanel({...props,initialRead:structuredClone(initialRead)});};
    let panel=render();panel.setDraft('{"draft":"unsaved"}');panel=render();assert.equal(panel.draft,'{"draft":"unsaved"}');
    const saving=panel.execute(true);panel=render();assert.equal(panel.busy,true);assert.equal(panel.draft,'{"draft":"unsaved"}');assert.equal(signal.aborted,false);assert.equal(calls,1);
    finish({ok:true,json:async()=>({status:'saved',reason:null,snapshot:initialRead.snapshot})});await saving;panel=render();assert.equal(panel.busy,false);assert.equal(panel.result.status,'saved');assert.equal(calls,1);
    const reading=panel.execute(false);for(const effect of effects)effect.cleanup?.();assert.equal(signal.aborted,true);finish({ok:true,json:async()=>initialRead});await reading;assert.equal(calls,2);
  `;
  const result = spawnSync(
    process.execPath,
    ["--experimental-vm-modules", "--input-type=module", "-e", script],
    {
      cwd: path.resolve(import.meta.dirname, "../.."),
      encoding: "utf8",
      windowsHide: true,
      timeout: 15000,
    },
  );
  assert.equal(result.error, undefined);
  assert.equal(result.status, 0, result.stderr);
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
        status: "missing",
        reason: "ai_selection_not_configured",
        snapshot: null,
      });
    }
    assert.match(
      String(url),
      /\/api\/repositories\/fixture\/workspaces\/[0-9a-f-]+$/u,
    );
    assert.equal(init?.method, "PATCH");
    assert.equal(init?.credentials, calls === 3 ? "same-origin" : "omit");
    assert.deepEqual(JSON.parse(String(init?.body)), {
      queueId: "queue",
      name: "改名",
    });
    if (calls === 2) throw new Error("fixture-secret-never-output");
    return new Response("{}");
  };
  try {
    const request = {
      operation: "rename" as const,
      projectId: "project",
      queueId: "queue",
      workspaceId: "00000000-0000-4000-8000-000000000001",
      name: "改名",
    };
    const response = await requestWorkspace("fixture", request);
    assert.equal(await response.text(), "{}");
    assert.equal(cache?.getAll().length, 0);
    await assert.rejects(requestWorkspace("fixture", request), {
      message: "workbench_mutation_unavailable",
    });
    const google = await requestWorkspace("fixture", request, undefined, true);
    assert.equal(await google.text(), "{}");
    const signal = new AbortController().signal;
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
      (await requestAiSelection("fixture", signal, true)).status,
      "missing",
    );
    assert.equal(
      (await requestAiSelection("fixture", signal, false)).status,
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
      if (method === "DELETE") {
        assert.equal(init.body, undefined);
        assert.equal(headers.get("X-CRDD-Operation-Id"), "operation");
        assert.equal(headers.get("X-CRDD-Action-Token"), "form-token");
        throw new Error("応答喪失");
      }
      assert.deepEqual(JSON.parse(String(init.body)), {
        ...body,
        operationId: "operation",
        formToken: "form-token",
      });
      return new Response(null, { status: 200 });
    },
  );
  const signal = new AbortController().signal;
  try {
    for (const [operation, fields] of cases) {
      const form = new URLSearchParams({
        operation,
        ...fields,
        operationId: "operation",
        actionToken: "form-token",
      });
      if (operation === "unregisterRepository")
        await assert.rejects(
          requestSessionManagementChange(form, signal),
          /応答喪失/u,
        );
      else
        assert.equal(
          (await requestSessionManagementChange(form, signal)).status,
          200,
        );
    }
    assert.throws(
      () =>
        requestSessionManagementChange(
          new URLSearchParams({ operation: "unknownOperation" }),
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
