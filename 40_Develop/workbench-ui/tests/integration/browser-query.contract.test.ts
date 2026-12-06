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
  readRepositoryFileSelection,
  readRepositoryFiles,
  readRepositoryOperationDisplay,
  readRepositorySubmission,
  readWorkspaceGitResult,
  repositoryFilesLocation,
  workspaceGitRejectionMessage,
} from "../../src/api/repository.ts";
import {
  composeWorkbenchRecordDisplay,
  createRepositoryContextUrl,
  readExecutionActivityPage,
  readProjectPage,
  readWorkbenchDisplayQuery,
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
    reason: "coordinator_lease_unavailable",
    effectIssued: false,
    effectConfirmed: false,
    revisionIdentity: null,
    automaticRetryIssued: false,
    forcePublicationIssued: false,
  };
  assert.deepEqual(
    await readWorkspaceGitResult(
      submission,
      Response.json(
        { error: "workspace_conflict", details: refused },
        { status: 409 },
      ),
    ),
    { status: "blocked", reason: "coordinator_lease_unavailable" },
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
test("Repository画面は別対象を送信せず別Revisionを成功表示しない", () => {
  const revisionIdentity = "a".repeat(40);
  const form = new URLSearchParams({
    operation: "push_commit",
    actionToken: "fixture",
    repositoryId: "repo.a",
    destination: "origin",
    destinationIdentity: "a".repeat(64),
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
  assert.equal(
    commit.path,
    "/api/repositories/repo.a/workspaces/direct/commits",
  );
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
test("ビューのURLは文書とProjectの検索条件をリポジトリ文脈APIへ送らない", () => {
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
        sources: [{ repositoryId }],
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
  assert.equal((await read()).eventState, "observed");
  projectId = "project.other";
  await assert.rejects(read(), /workbench_activity_response_invalid/u);
  projectId = "project.example";
  repositoryId = "repo.other";
  await assert.rejects(read(), /workbench_activity_response_invalid/u);
  assert.equal(fetch.mock.callCount(), 3);
});

/**
 * 個別照会の詳細を現在選んだ同じ試行に結び付ける。 @trace ERB-IT-021
 */
test("レビュー詳細を開いた試行のIDが応答で一致するときだけ表示へ渡す", async (t) => {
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
    const source=stripTypeScriptTypes(original.slice(0,original.indexOf('  const edited = readSelectionDraft(draft);'))+'return {execute,setDraft,draft,busy,result,notice,linkRequired};}',{mode:'transform'});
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
    const {isGitHostLinkRequired}=await import('./src/api/response.ts');
    await module.link(specifier=>{
      const values=specifier==='react'?hooks:specifier.endsWith('mutations.ts')?{requestAiSelectionSave:(repository, token, input, signal, browserSession)=>{assert.equal(repository,'repository.fixture');assert.equal(token,'fixed');assert.equal(Object.hasOwn(input,'expectedIdentity'),false);assert.equal(input.configText,'{"draft":"unsaved"}');assert.equal(browserSession,true);return pending(repository,{signal});}}:specifier.endsWith('queries.ts')?{readWorkbenchQuery:(_purpose,signal,read)=>read(signal)}:specifier.endsWith('ai-selection.ts')?{inspectWorkbenchSelectionResult:(_config,value)=>value,requestAiSelection:async(repository,signal,browserSession)=>{assert.equal(repository,'repository.fixture');assert.equal(browserSession,true);const response=await pending(repository,{signal});return response.json();}}:{WorkbenchPanel:()=>null};
      if(specifier==='./connection.tsx')values.GitHostConnectionLink=()=>null;
      if(specifier.endsWith('/response.ts'))Object.assign(values,{readOperationResponse:async(response)=>response.json(),isGitHostLinkRequired});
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
    const rejected=panel.execute(true);finish(Response.json({error:'git_host_link_required'},{status:403}));await rejected;panel=render();assert.equal(panel.busy,false);assert.equal(panel.result,null);assert.equal(panel.linkRequired,true);assert.match(panel.notice,/設定を保存していません/u);assert.equal(calls,2);
    const reading=panel.execute(false);for(const effect of effects)effect.cleanup?.();assert.equal(signal.aborted,true);finish({ok:true,json:async()=>initialRead});await reading;assert.equal(calls,3);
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
          catalog: { contract: "crdd/ai-model-catalog", models: [] },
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
    assert.equal(init?.body, undefined);
    if (calls === 2) throw new Error("fixture-secret-never-output");
    return Response.json({ status: "discarded", workspaceId });
  };
  try {
    const request = { kind: "delete", workspaceId } as const;
    const signal = new AbortController().signal;
    const discard = (browserSession: boolean) =>
      requestWorkspaceAction("fixture", request, signal, browserSession);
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
