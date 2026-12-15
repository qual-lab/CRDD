/**
 * Browser接続の要求・応答世代を有限のTransport fixtureで検証する。
 * @packageDocumentation
 * @responsibility 同Origin搬送、共有セッション、無効化後の遅延応答拒否と全文搬送を反証する。
 * @trace EST-IT-002
 * @level IT
 * @scope Browser connection module→合成fetch／stream→Caller。
 * @boundary 実Browser・実HTTP・現在Role認可の代替ではない。
 */
import assert from "node:assert/strict";
import test from "node:test";
import {
  changeBrowserSession,
  disconnectGitHost,
  isGitHostLinkAbsent,
  isGitHostRevocationUnconfirmed,
  registerAccess,
  requestGitHostConnections,
  requestManagementView,
} from "../../src/api/access.ts";
import {
  invalidateWorkbenchRequests,
  requestWorkbench,
} from "../../src/api/connection.ts";
import {
  readRepositoryActionToken,
  requestRecordMutation,
  requestWorkDefinitionChange,
  requestWorkExecutionAction,
  requestWorkspaceAction,
  requestWorkspaceGitOperation,
  requestWorkspaceSubmoduleExpand,
  type WorkspaceGitOperation,
  workspaceGitBlockedReasons,
} from "../../src/api/mutations.ts";
import { workbenchPath, workbenchRequest } from "../../src/api/path.ts";
import { readViewResponse } from "../../src/api/view.ts";

const fixtureActionToken = "a".repeat(43);

test("改名と本文編集は同じPATCHへそれぞれの項目だけを一度送る", async (t) => {
  const savedLocation = Object.getOwnPropertyDescriptor(globalThis, "location");
  Object.defineProperty(globalThis, "location", {
    configurable: true,
    value: { origin: "http://127.0.0.1:12345" },
  });
  t.after(() => {
    if (savedLocation)
      Object.defineProperty(globalThis, "location", savedLocation);
    else Reflect.deleteProperty(globalThis, "location");
  });
  const requests: unknown[] = [];
  t.mock.method(
    globalThis,
    "fetch",
    (input: string | URL, options: RequestInit) => {
      const route = new URL(input).pathname;
      requests.push([
        route,
        options.method,
        new Headers(options.headers).get("x-crdd-action-token"),
        JSON.parse(String(options.body)),
      ]);
      return Promise.resolve(Response.json({ id: route.split("/").at(-1) }));
    },
  );
  const signal = new AbortController().signal;
  assert.equal(
    await requestWorkDefinitionChange(
      "repo.a",
      "task",
      "task-a",
      { action: "rename", title: "表示名" },
      fixtureActionToken,
      signal,
      false,
    ),
    "saved",
  );
  assert.equal(
    await requestWorkDefinitionChange(
      "repo.a",
      "task",
      "task-a",
      { action: "update", definition: { instruction: "編集の指示" } },
      fixtureActionToken,
      signal,
      false,
    ),
    "saved",
  );
  assert.deepEqual(requests, [
    [
      "/api/repositories/repo.a/tasks/task-a",
      "PATCH",
      fixtureActionToken,
      { title: "表示名" },
    ],
    [
      "/api/repositories/repo.a/tasks/task-a",
      "PATCH",
      fixtureActionToken,
      { definition: { instruction: "編集の指示" } },
    ],
  ]);
});

function sharedSessionResponse(authenticated: boolean) {
  const entry = {
    mode: "shared",
    actionToken: "a".repeat(43),
    loginProviders: [{ id: "google", displayName: "Google" }],
  };
  return authenticated
    ? Response.json(entry)
    : Response.json(
        { error: "login_required", details: entry },
        { status: 401 },
      );
}

test("記録・作業領域の書込みは操作トークンだけをヘッダーへ渡し、欠けていれば送らない", async (t) => {
  withLocation(t);
  const signal = new AbortController().signal;
  const path = "/api/repositories/repo.a/topics/TOP-000001";
  const deletion = { path, method: "DELETE", success: 200 } as const;
  const requests: unknown[] = [];
  const sent = t.mock.method(
    globalThis,
    "fetch",
    (input: string | URL, options: RequestInit) => {
      const url = new URL(input);
      const headers = new Headers(options.headers);
      requests.push([
        url.pathname + url.search,
        options.method,
        headers.get("x-crdd-action-token"),
        headers.get("content-type"),
        options.body === undefined
          ? undefined
          : JSON.parse(String(options.body)),
      ]);
      return Promise.resolve(
        Response.json({ status: "completed", path: "deps/a" }),
      );
    },
  );
  assert.throws(() => requestRecordMutation(deletion, "", signal), {
    message: "workbench_action_token_unavailable",
  });
  assert.equal(
    await requestWorkspaceSubmoduleExpand(
      "repo.a",
      "direct",
      "deps/a",
      "invalid",
      signal,
      true,
    ),
    "rejected",
  );
  assert.deepEqual(
    await requestWorkspaceAction(
      "repo.a",
      { kind: "update", workspaceId: "direct", name: "新しい名前" },
      "",
      signal,
      true,
    ),
    { status: "rejected" },
  );
  assert.equal(
    await requestWorkExecutionAction(
      "repo.a",
      { kind: "startTask", taskId: "task-a", workspaceId: "direct" },
      "",
      signal,
      true,
    ),
    "rejected",
  );
  assert.equal(
    await requestWorkDefinitionChange(
      "repo.a",
      "task",
      "task-a",
      { action: "delete" },
      "",
      signal,
      true,
    ),
    "rejected",
  );
  assert.equal(sent.mock.callCount(), 0);

  await requestRecordMutation(deletion, fixtureActionToken, signal);
  await requestRecordMutation(
    { ...deletion, method: "PATCH", body: { markdown: "本文" } },
    fixtureActionToken,
    signal,
  );
  assert.equal(
    await requestWorkspaceSubmoduleExpand(
      "repo.a",
      "direct",
      "deps/a",
      fixtureActionToken,
      signal,
      true,
    ),
    "expanded",
  );
  assert.deepEqual(requests, [
    [path, "DELETE", fixtureActionToken, null, undefined],
    [
      path,
      "PATCH",
      fixtureActionToken,
      "application/json",
      { markdown: "本文" },
    ],
    [
      "/api/repositories/repo.a/workspaces/direct/submodules/expand",
      "POST",
      fixtureActionToken,
      "application/json",
      { path: "deps/a" },
    ],
  ]);
});

test("記録の送信前にセッションを確認し、未ログイン・別の単体リポジトリにはトークンを渡さない", async (t) => {
  withLocation(t);
  const signal = new AbortController().signal;
  const responses = [
    sharedSessionResponse(true),
    sharedSessionResponse(false),
    Response.json({
      mode: "single",
      repositoryId: "repo.b",
      actionToken: fixtureActionToken,
      recordActionsConfigured: true,
      repositoryActions: [],
    }),
  ];
  const requested = t.mock.method(
    globalThis,
    "fetch",
    (input: string | URL, options: RequestInit) => {
      assert.equal(new URL(input).pathname, "/api/session");
      assert.equal(options.method, undefined);
      assert.equal(
        new Headers(options.headers).has("x-crdd-action-token"),
        false,
      );
      assert.equal(options.credentials, "same-origin");
      const response = responses.shift();
      assert.ok(response);
      return Promise.resolve(response);
    },
  );
  assert.equal(
    await readRepositoryActionToken("repo.a", signal),
    fixtureActionToken,
  );
  assert.equal(await readRepositoryActionToken("repo.a", signal), null);
  assert.equal(await readRepositoryActionToken("repo.a", signal), null);
  assert.equal(
    await readRepositoryActionToken("repo.a", AbortSignal.abort()),
    null,
  );
  assert.equal(requested.mock.callCount(), 3);
});

// 実行せず型検査だけで、契約にない組合せを反証する。
const invalidRouteExamples = () => {
  // @ts-expect-error ログイン開始はPOSTのみ。
  workbenchPath(["GET", "/api/session/login/:provider"], {
    provider: "google",
  });
  // @ts-expect-error 既知のHTTPメソッドでも未登録の経路は指定できない。
  workbenchPath(["GET", "/api/workbench/not-registered"]);
  // @ts-expect-error 外部ログインの戻り先はWorkbenchから呼ばない。
  workbenchPath(["GET", "/api/session/login/:provider/callback"], {
    provider: "google",
  });
  // @ts-expect-error Git連携の戻り先はWorkbenchから呼ばない。
  workbenchPath(["GET", "/api/session/git/:hostConnectionId/callback"], {
    hostConnectionId: "github",
  });
  // @ts-expect-error 必須のパス引数は省略できない。
  workbenchPath(["POST", "/api/session/login/:provider"]);
};
void invalidRouteExamples;

/** 詳細画面はTopicとMeetingのREST応答を表示と操作可否に変換する。 @trace EST-IT-002 */
test("Topic・Meetingの詳細は指定リポジトリのRESTだけを読み、操作可否と対象を守る", async () => {
  const originalFetch = globalThis.fetch;
  const location = Object.getOwnPropertyDescriptor(globalThis, "location");
  const origin = "http://127.0.0.1:12345";
  Object.defineProperty(globalThis, "location", {
    configurable: true,
    value: { origin },
  });
  try {
    for (const kind of ["topic", "meeting"] as const) {
      const id = kind === "topic" ? "TOPIC-000001" : "MTG-000001";
      const baseRecord = {
        projectId: "project.test",
        revision: 1,
        owner: "Owner",
        title: "Title",
        summary: "Summary",
      };
      const record =
        kind === "topic"
          ? { ...baseRecord, topicId: id, state: "open" }
          : {
              ...baseRecord,
              meetingId: id,
              state: "recorded",
              occurredAt: "2026-11-27",
              pendingOutcomeCount: 0,
            };
      const paths: string[] = [];
      let responseId = "selected";
      globalThis.fetch = async (value) => {
        const path = new URL(String(value)).pathname;
        paths.push(path);
        if (path === "/api/session")
          return Response.json({
            mode: "single",
            repositoryId: "selected",
            actionToken: "a".repeat(43),
            recordActionsConfigured: true,
            repositoryActions: [],
          });
        return Response.json({
          status: "completed",
          repositoryId: responseId,
          writable: false,
          relationScope: "repository",
          record,
          markdown: "summary",
          relations: [],
        });
      };
      const url = new URL(`/${kind}?id=${id}&repositoryId=selected`, origin);
      const signal = new AbortController().signal;
      const model = await readViewResponse(url, signal);
      assert.equal(model.view, "record-detail");
      assert.equal(model.recordActionsConfigured, false);
      assert.equal(model.record.kind, kind);
      assert.equal(model.record.id, id);
      assert.deepEqual(paths, [`/api/repositories/selected/${kind}s/${id}`]);
      url.searchParams.delete("repositoryId");
      await readViewResponse(url, signal);
      assert.deepEqual(paths.slice(1), [
        "/api/session",
        `/api/repositories/selected/${kind}s/${id}`,
      ]);
      responseId = "different";
      await assert.rejects(readViewResponse(url, signal));
    }
  } finally {
    globalThis.fetch = originalFetch;
    if (location) Object.defineProperty(globalThis, "location", location);
    else Reflect.deleteProperty(globalThis, "location");
  }
});

/** Projectの画面はREST資源を読み、取得対象と応答を照合する。 @trace EST-IT-002 */
test("Project詳細は表示切替でなくProject資源を読み、別対象を描画しない", async () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "location");
  const originalFetch = globalThis.fetch;
  const origin = "http://127.0.0.1:12345";
  const paths: string[] = [];
  const project = {
    projectId: "project.example",
    state: "partial",
    sources: [
      {
        repositoryId: "visible",
        revision: null,
        state: "missing",
        repositoryRole: null,
        context: null,
      },
    ],
  };
  Object.defineProperty(globalThis, "location", {
    configurable: true,
    value: { origin },
  });
  globalThis.fetch = async (input) => {
    paths.push(new URL(String(input)).pathname);
    return Response.json(project);
  };
  try {
    const signal = new AbortController().signal;
    const page = new URL("/project?id=project.example", origin);
    const model = await readViewResponse(page, signal);
    assert.equal(model.view, "project-detail");
    assert.deepEqual(paths, ["/api/projects/project.example"]);
    page.searchParams.set("repositoryId", "visible");
    assert.equal((await readViewResponse(page, signal)).view, "project-detail");
    assert.equal(paths.at(-1), "/api/repositories/visible/context");
    page.searchParams.set("id", "project.other");
    await assert.rejects(readViewResponse(page, signal), {
      message: "workbench_query_unavailable",
    });
    assert.equal(paths.at(-1), "/api/repositories/visible/context");
    page.searchParams.set("id", "project.example");
    page.searchParams.set("repositoryId", "wrong");
    await assert.rejects(readViewResponse(page, signal), {
      message: "workbench_query_unavailable",
    });
    assert.equal(paths.at(-1), "/api/repositories/wrong/context");
    page.searchParams.delete("repositoryId");
    const pending = new AbortController();
    let cancel = false;
    let authenticated = false;
    globalThis.fetch = async (input) => {
      const path = new URL(String(input)).pathname;
      paths.push(path);
      if (path === "/api/projects/project.example")
        return Response.json({ error: "login_required" }, { status: 401 });
      assert.equal(path, "/api/session");
      if (cancel) pending.abort();
      return sharedSessionResponse(authenticated);
    };
    const login = await readViewResponse(page, signal);
    assert.equal(login.view, "access");
    assert.deepEqual(paths.slice(-2), [
      "/api/projects/project.example",
      "/api/session",
    ]);
    authenticated = true;
    await assert.rejects(readViewResponse(page, signal));
    cancel = true;
    await assert.rejects(readViewResponse(page, pending.signal));
  } finally {
    globalThis.fetch = originalFetch;
    if (previous) Object.defineProperty(globalThis, "location", previous);
    else Reflect.deleteProperty(globalThis, "location");
  }
});

/** 共有の未選択画面は認証状態によらずセッションだけを読む。 @trace EST-IT-002 */
test("共有の未選択画面は概要なしでログインと接続状態を表示する", async () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "location");
  const originalFetch = globalThis.fetch;
  const origin = "http://127.0.0.1:12345";
  Object.defineProperty(globalThis, "location", {
    configurable: true,
    value: { origin },
  });
  const paths: string[] = [];
  let authenticated = false;
  let contextStatus = 403;
  globalThis.fetch = async (input) => {
    const path = new URL(String(input)).pathname;
    paths.push(path);
    if (path === "/api/repositories/private.fixture/context")
      return Response.json(
        { error: "project_context_unavailable" },
        { status: contextStatus },
      );
    assert.equal(path, "/api/session");
    return sharedSessionResponse(authenticated);
  };
  try {
    for (const signedIn of [false, true]) {
      authenticated = signedIn;
      for (const route of ["/", "/?repositoryId=", "/topic?id=TOPIC-000001"]) {
        const model = await readViewResponse(
          new URL(route, origin),
          new AbortController().signal,
        );
        assert.equal(model.view, "access");
        assert.equal(model.authenticated, signedIn);
      }
    }
    assert.deepEqual(paths, Array(6).fill("/api/session"));
    const selected = new URL("/?repositoryId=private.fixture", origin);
    for (const status of [401, 403]) {
      contextStatus = status;
      authenticated = false;
      const model = await readViewResponse(
        selected,
        new AbortController().signal,
      );
      assert.equal(model.view, "access");
      assert.equal(model.authenticated, false);
      authenticated = true;
      await assert.rejects(
        readViewResponse(selected, new AbortController().signal),
      );
      assert.deepEqual(paths.slice(status === 401 ? -4 : -3), [
        "/api/session",
        "/api/session",
        "/api/repositories/private.fixture/context",
        ...(status === 401 ? ["/api/session"] : []),
      ]);
    }
  } finally {
    globalThis.fetch = originalFetch;
    if (previous) Object.defineProperty(globalThis, "location", previous);
    else Reflect.deleteProperty(globalThis, "location");
  }
});

/** 画面から分離したアクセス操作のHTTP契約。 @trace EST-IT-002 */
test("接続・管理操作は一度だけ正しいパスとJSONを送る", async () => {
  const original = globalThis.fetch;
  const signal = new AbortController().signal;
  const calls: unknown[] = [];
  const operation = {
    operationId: "op",
    formToken: "token",
  };
  globalThis.fetch = async (path, init) => {
    assert.equal(init?.signal, signal);
    const body = typeof init?.body === "string" ? JSON.parse(init.body) : null;
    if (body) {
      assert.equal(
        new Headers(init?.headers).get("content-type"),
        "application/json",
      );
      assert.equal(init?.cache, "no-store");
      const headers = new Headers(init?.headers);
      assert.equal(headers.get("X-CRDD-Form-Token"), operation.formToken);
      assert.equal(headers.get("X-CRDD-Operation-Id"), operation.operationId);
      assert.equal(headers.has("X-CRDD-Action-Token"), false);
    }
    calls.push([path, init?.method ?? "GET", body]);
    return new Response(null, { status: 204 });
  };
  try {
    await requestGitHostConnections(signal);
    await disconnectGitHost("git.example+1", signal);
    await changeBrowserSession("start_management", signal);
    await changeBrowserSession("sign_out", signal);
    for (const view of ["current", "users", "repositories"] as const)
      await requestManagementView(view, signal);
    await registerAccess(
      { kind: "repository", repositoryId: "repo", directory: "sample" },
      operation,
      signal,
    );
    await registerAccess(
      { kind: "invitation", userId: "user-1", email: "member@example.invalid" },
      operation,
      signal,
    );
    await registerAccess(
      {
        kind: "user",
        username: "member",
        email: "member@example.invalid",
        role: "developer",
      },
      operation,
      signal,
    );
    assert.deepEqual(calls, [
      ["/api/session/git", "GET", null],
      ["/api/session/git/git.example%2B1", "DELETE", null],
      ["/api/session/management", "POST", null],
      ["/api/session", "DELETE", null],
      ["/api/access/me", "GET", null],
      ["/api/users", "GET", null],
      ["/api/repositories", "GET", null],
      [
        "/api/repositories",
        "POST",
        { repositoryId: "repo", directory: "sample" },
      ],
      [
        "/api/users/user-1/invitations",
        "POST",
        { email: "member@example.invalid" },
      ],
      [
        "/api/users",
        "POST",
        {
          username: "member",
          email: "member@example.invalid",
          role: "developer",
        },
      ],
    ]);
  } finally {
    globalThis.fetch = original;
  }
});

test("プロキシの502をCRDD内の連携解除済みと見なさない", async () => {
  const crdd = {
    status: 502,
    headers: { "content-type": "application/json; charset=utf-8" },
  };
  assert.equal(
    await isGitHostRevocationUnconfirmed(
      new Response('{"error":"git_host_revocation_unconfirmed"}', crdd),
    ),
    true,
  );
  assert.equal(
    await isGitHostRevocationUnconfirmed(new Response("Bad gateway", crdd)),
    false,
  );
  assert.equal(
    await isGitHostRevocationUnconfirmed(
      new Response(
        '{"error":"git_host_revocation_unconfirmed","other":true}',
        crdd,
      ),
    ),
    false,
  );
  const absent = new Response("git_host_link_absent\n", {
    status: 200,
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
  assert.equal(await isGitHostRevocationUnconfirmed(absent), false);
  assert.equal(await isGitHostLinkAbsent(absent), true);
});

test("Workbenchの経路型はメソッドと対象を保ち、値を別のパスやクエリにしない", () => {
  for (const provider of ["", ".", ".."])
    assert.throws(
      () =>
        workbenchPath(["POST", "/api/session/login/:provider"], { provider }),
      /workbench_route_input_invalid/u,
    );
  assert.deepEqual(
    workbenchRequest(["POST", "/api/session/login/:provider/invitation"], {
      provider: "synthetic/?#",
    }),
    {
      method: "POST",
      path: "/api/session/login/synthetic%2F%3F%23/invitation",
    },
  );
  assert.equal(
    workbenchPath(
      [
        "POST",
        "/api/repositories/:repositoryId/meetings/:meetingId/outcomes/:outcomeId/treat",
      ],
      { repositoryId: "repo.a", meetingId: "MTG-000001", outcomeId: "OUT-001" },
    ),
    "/api/repositories/repo.a/meetings/MTG-000001/outcomes/OUT-001/treat",
  );
});

test("中断したObjectiveの削除は明示操作で同じ本文なしDELETEを送る", async (t) => {
  const savedLocation = Object.getOwnPropertyDescriptor(globalThis, "location");
  Object.defineProperty(globalThis, "location", {
    configurable: true,
    value: { origin: "http://127.0.0.1:12345" },
  });
  t.after(() => {
    if (savedLocation)
      Object.defineProperty(globalThis, "location", savedLocation);
    else Reflect.deleteProperty(globalThis, "location");
  });
  const requests: unknown[] = [];
  t.mock.method(
    globalThis,
    "fetch",
    (url: string | URL, options: RequestInit) => {
      requests.push([
        new URL(url).pathname,
        options.method,
        new Headers(options.headers).get("x-crdd-action-token"),
        options.body,
      ]);
      return Promise.resolve(
        requests.length === 1
          ? Response.json(
              {
                error: "execution_definition_unavailable",
                details: { status: "unconfirmed" },
              },
              { status: 503 },
            )
          : Response.json({ id: "objective-a" }),
      );
    },
  );
  const signal = new AbortController().signal;
  assert.equal(
    await requestWorkExecutionAction(
      "repo.a",
      { kind: "deleteObjective", objectiveId: "objective-a" },
      fixtureActionToken,
      signal,
      false,
    ),
    "unknown",
  );
  assert.equal(requests.length, 1);
  assert.equal(
    await requestWorkExecutionAction(
      "repo.a",
      {
        kind: "deleteObjective",
        objectiveId: "objective-a",
      },
      fixtureActionToken,
      signal,
      false,
    ),
    "deleted",
  );
  assert.deepEqual(requests, [
    [
      "/api/repositories/repo.a/objectives/objective-a",
      "DELETE",
      fixtureActionToken,
      undefined,
    ],
    [
      "/api/repositories/repo.a/objectives/objective-a",
      "DELETE",
      fixtureActionToken,
      undefined,
    ],
  ]);
  t.mock.restoreAll();
  const contention = {
    error: "lock_contended",
    details: { status: "blocked", reason: "lock_contended" },
  };
  const responses = [
    Response.json(contention, { status: 503, headers: { "Retry-After": "1" } }),
    Response.json(contention, { status: 503 }),
    Response.json(contention, { status: 503, headers: { "Retry-After": "1" } }),
  ];
  const fetchBusy = t.mock.method(globalThis, "fetch", () => {
    const response = responses.shift();
    assert.ok(response);
    return Promise.resolve(response);
  });
  for (const [index, expected] of ["busy", "unknown"].entries()) {
    assert.equal(
      await requestWorkExecutionAction(
        "repo.a",
        { kind: "deleteObjective", objectiveId: "objective-a" },
        fixtureActionToken,
        signal,
        false,
      ),
      expected,
    );
    assert.equal(fetchBusy.mock.callCount(), index + 1);
  }
  assert.deepEqual(
    await requestWorkspaceAction(
      "repo.a",
      { kind: "delete", workspaceId: "00000000-0000-4000-8000-000000000001" },
      fixtureActionToken,
      signal,
      false,
    ),
    { status: "busy" },
  );
  t.mock.restoreAll();
  // 子の状態による409は理由ごとの案内へ、それ以外の409は従来の拒否へ分ける。
  const notReady = [
    "workspace_submodule_fetch_required",
    "workspace_submodule_unexpanded",
    "workspace_submodule_uncommitted",
    // 廃止した理由は既知の案内にせず、従来の拒否として扱う。
    "workspace_submodule_head_missing",
    "workspace_unavailable",
  ];
  let notReadyCall = 0;
  t.mock.method(globalThis, "fetch", () =>
    Promise.resolve(
      Response.json(
        {
          error: "work_attempt_not_ready",
          details: {
            status: "blocked",
            reason: notReady[notReadyCall++],
          },
        },
        { status: 409 },
      ),
    ),
  );
  for (const reason of notReady)
    assert.equal(
      await requestWorkExecutionAction(
        "repo.a",
        {
          kind: "startTask",
          taskId: "task-a",
          workspaceId: "direct",
        },
        fixtureActionToken,
        signal,
        false,
      ),
      reason === "workspace_unavailable" ||
        reason === "workspace_submodule_head_missing"
        ? "rejected"
        : reason,
    );
  assert.equal(fetchBusy.mock.callCount(), 3);
});

function withLocation(t: { after: (fn: () => void) => void }) {
  const savedLocation = Object.getOwnPropertyDescriptor(globalThis, "location");
  Object.defineProperty(globalThis, "location", {
    configurable: true,
    value: { origin: "http://127.0.0.1:12345" },
  });
  t.after(() => {
    if (savedLocation)
      Object.defineProperty(globalThis, "location", savedLocation);
    else Reflect.deleteProperty(globalThis, "location");
  });
}

test("作業領域どうしの取り込みは取り込み先のパスへ送り、別対象・欠測・余剰の完了応答を採用しない", async (t) => {
  withLocation(t);
  const workspaceId = "00000000-0000-4000-8000-000000000001";
  const sourceCommit = "a".repeat(40);
  const complete = {
    status: "merged",
    workspaceId: "direct",
    head: "b".repeat(40),
    sourceWorkspaceId: workspaceId,
    sourceCommit,
  };
  const responses = [
    { ...complete, head: undefined },
    { ...complete, head: "failed" },
    { ...complete, sourceCommit: "c".repeat(40) },
    { ...complete, sourceWorkspaceId: "direct" },
    { ...complete, workspaceId },
    { ...complete, extra: true },
    { ...complete, sourceWorkspaceId: undefined },
    // 未更新の子の一覧は、マージ完了時に空でない文字列配列としてだけ受ける。
    { ...complete, staleSubmodules: [] },
    { ...complete, staleSubmodules: [1] },
    {
      ...complete,
      status: "already_integrated",
      staleSubmodules: ["deps/lib"],
    },
    // 宣言から外れた子の処置は、マージ完了時に閉じた形の1件以上の配列としてだけ受ける。
    { ...complete, retiredSubmodules: [] },
    {
      ...complete,
      retiredSubmodules: [
        { name: "deps/old", path: "deps/old", result: "deleted" },
      ],
    },
    {
      ...complete,
      retiredSubmodules: [
        { name: "deps/old", path: "deps/old", result: "removed", extra: 1 },
      ],
    },
    {
      ...complete,
      status: "already_integrated",
      retiredSubmodules: [
        { name: "deps/old", path: "deps/old", result: "removed" },
      ],
    },
    { ...complete, staleSubmodules: ["deps/lib"] },
    { ...complete, status: "already_integrated" },
    complete,
    {
      ...complete,
      retiredSubmodules: [
        { name: "deps/old", path: "deps/old", result: "removed" },
      ],
    },
  ];
  const requests: unknown[] = [];
  t.mock.method(
    globalThis,
    "fetch",
    (input: string | URL, options: RequestInit) => {
      requests.push([
        String(input),
        options.method,
        new Headers(options.headers).get("x-crdd-action-token"),
        JSON.parse(String(options.body)),
      ]);
      return Promise.resolve(Response.json(responses.shift()));
    },
  );
  const head = "b".repeat(40);
  const unknown = { status: "unknown" };
  for (const expected of [
    unknown,
    unknown,
    unknown,
    unknown,
    unknown,
    unknown,
    unknown,
    unknown,
    unknown,
    unknown,
    unknown,
    unknown,
    unknown,
    unknown,
    {
      status: "merged",
      head,
      staleSubmodules: ["deps/lib"],
      retiredSubmodules: [],
    },
    { status: "already_integrated", head },
    { status: "merged", head, staleSubmodules: [], retiredSubmodules: [] },
    {
      status: "merged",
      head,
      staleSubmodules: [],
      retiredSubmodules: [
        { name: "deps/old", path: "deps/old", result: "removed" },
      ],
    },
  ]) {
    assert.deepEqual(
      await requestWorkspaceGitOperation(
        "repo.a",
        {
          kind: "merge",
          workspaceId: "direct",
          sourceWorkspaceId: workspaceId,
          sourceCommit,
        },
        "token-a",
        new AbortController().signal,
        false,
      ),
      expected,
    );
  }
  assert.deepEqual(
    requests,
    Array.from({ length: 18 }, () => [
      "http://127.0.0.1:12345/api/repositories/repo.a/workspaces/direct/merge",
      "POST",
      "token-a",
      { sourceWorkspaceId: workspaceId, sourceCommit },
    ]),
  );
  // 同じ作業領域・不正なコミットは送らない。
  for (const operation of [
    {
      kind: "merge",
      workspaceId,
      sourceWorkspaceId: workspaceId,
      sourceCommit,
    },
    {
      kind: "merge",
      workspaceId: "direct",
      sourceWorkspaceId: workspaceId,
      sourceCommit: "HEAD",
    },
    { kind: "pull", workspaceId: "direct", revisionIdentity: "main" },
  ] as const)
    assert.deepEqual(
      await requestWorkspaceGitOperation(
        "repo.a",
        operation,
        "token-a",
        new AbortController().signal,
        false,
      ),
      { status: "rejected" },
    );
  assert.equal(requests.length, 18);
});

test("取得・プル・子の操作は公開経路と本文を一度だけ送り、操作ごとの完了形だけを受ける", async (t) => {
  withLocation(t);
  const workspaceId = "00000000-0000-4000-8000-000000000002";
  const base = `http://127.0.0.1:12345/api/repositories/repo.a/workspaces/${workspaceId}`;
  const head = "d".repeat(40);
  const cases: readonly (readonly [
    WorkspaceGitOperation,
    string,
    string,
    unknown,
    readonly unknown[],
    unknown,
  ])[] = [
    [
      { kind: "fetch", workspaceId },
      "POST",
      `${base}/fetch`,
      {},
      [
        { status: "fetched", workspaceId, branch: "main" },
        { status: "fetched", workspaceId, branch: "", revision: head },
        {
          status: "fetched",
          workspaceId: "direct",
          branch: "main",
          revision: head,
        },
      ],
      { status: "fetched", workspaceId, branch: "main", revision: head },
    ],
    [
      { kind: "pull", workspaceId, revisionIdentity: head },
      "POST",
      `${base}/pull`,
      { revisionIdentity: head },
      [
        // プルの応答に取り込み元は付かない。
        {
          status: "merged",
          workspaceId,
          head,
          sourceWorkspaceId: "direct",
          sourceCommit: head,
        },
        { status: "fetched", workspaceId, branch: "main", revision: head },
      ],
      { status: "merged", workspaceId, head, staleSubmodules: ["deps/a"] },
    ],
    [
      {
        kind: "addSubmodule",
        workspaceId,
        path: "deps/a",
        url: "../a.git",
        revision: "main",
        name: "a",
      },
      "POST",
      `${base}/submodules`,
      { path: "deps/a", url: "../a.git", revision: "main", name: "a" },
      [
        { status: "completed", workspaceId, path: "deps/b", head },
        { status: "completed", workspaceId, path: "deps/a", head: null },
      ],
      { status: "completed", workspaceId, path: "deps/a", head },
    ],
    [
      {
        kind: "addSubmodule",
        workspaceId,
        path: "deps/a",
        url: "../a.git",
        revision: head,
      },
      "POST",
      `${base}/submodules`,
      { path: "deps/a", url: "../a.git", revision: head },
      [],
      { status: "completed", workspaceId, path: "deps/a", head },
    ],
    [
      {
        kind: "updateSubmodule",
        workspaceId,
        path: "deps/a",
        revision: "main",
      },
      "PATCH",
      `${base}/submodules?path=deps%2Fa`,
      { revision: "main" },
      [{ status: "completed", workspaceId, path: "deps/a", head, extra: 1 }],
      { status: "completed", workspaceId, path: "deps/a", head },
    ],
    [
      { kind: "removeSubmodule", workspaceId, path: "deps/a" },
      "DELETE",
      `${base}/submodules?path=deps%2Fa`,
      undefined,
      [{ status: "completed", workspaceId, name: "deps/a" }],
      { status: "completed", workspaceId, path: "deps/a", head: null },
    ],
    [
      { kind: "fetchSubmodule", workspaceId, path: "deps/a" },
      "POST",
      `${base}/submodules/fetch`,
      { path: "deps/a" },
      [{ status: "completed", workspaceId, path: "deps/a", head: null }],
      { status: "completed", workspaceId, path: "deps/a", head },
    ],
  ];
  for (const [operation, method, url, body, invalid, valid] of cases) {
    const requests: unknown[] = [];
    const responses = [...invalid, valid];
    t.mock.method(
      globalThis,
      "fetch",
      (input: string | URL, options: RequestInit) => {
        const headers = new Headers(options.headers);
        requests.push([
          String(input),
          options.method,
          headers.get("x-crdd-action-token"),
          headers.get("content-type"),
          options.body === undefined
            ? undefined
            : JSON.parse(String(options.body)),
        ]);
        return Promise.resolve(Response.json(responses.shift()));
      },
    );
    for (const _ of invalid)
      assert.deepEqual(
        await requestWorkspaceGitOperation(
          "repo.a",
          operation,
          "token-a",
          new AbortController().signal,
          true,
        ),
        { status: "unknown" },
      );
    const result = await requestWorkspaceGitOperation(
      "repo.a",
      operation,
      "token-a",
      new AbortController().signal,
      true,
    );
    assert.notEqual(result.status, "unknown", operation.kind);
    assert.deepEqual(
      requests,
      Array.from({ length: invalid.length + 1 }, () => [
        url,
        method,
        "token-a",
        body === undefined ? null : "application/json",
        body,
      ]),
    );
    t.mock.restoreAll();
  }
});

/**
 * Serverが理由を返す拒否のうち、Workbenchの理由表に載せない行（状態・エラーコード・理由の有無）。
 * Serverの明示表との全キー一致はServer側の依存閉包試験が画面Sourceを読んで照合する。
 */
const untabledWorkspaceGitReasons: Readonly<
  Record<
    string,
    Readonly<{
      status: number;
      error: string;
      details: boolean;
      expected: Readonly<Record<string, string>>;
    }>
  >
> = {
  invalid_input: {
    status: 400,
    error: "invalid_request",
    details: false,
    expected: { status: "rejected" },
  },
  not_authorized: {
    status: 404,
    error: "resource_not_found",
    details: false,
    expected: { status: "missing" },
  },
  workspace_missing: {
    status: 404,
    error: "resource_not_found",
    details: false,
    expected: { status: "missing" },
  },
  workspace_busy: {
    status: 409,
    error: "workspace_conflict",
    details: true,
    expected: { status: "busy" },
  },
  workspace_unavailable: {
    status: 503,
    error: "workspace_unavailable",
    details: true,
    expected: { status: "unavailable" },
  },
  retrieval_target_unavailable: {
    status: 503,
    error: "workspace_unavailable",
    details: true,
    expected: { status: "unavailable" },
  },
  git_commit_identity_unavailable: {
    status: 403,
    error: "git_commit_identity_unavailable",
    details: false,
    expected: { status: "blocked", reason: "git_commit_identity_unavailable" },
  },
};

test("作業領域のGit操作の理由表の各行をServerの拒否本文の形で分類する", async (t) => {
  withLocation(t);
  // Serverの各理由を、Serverが返す本文のまま受け、Workbenchの分類を確かめる（F7）。
  // ServerはGit理由表を公開入口で出さないため、表の照合は行わない。Server側の表はServerの試験、画面の分類はこの試験が所有する。
  const rows = [
    ...Object.entries(workspaceGitBlockedReasons).map(
      ([reason, [status, error]]) => ({
        reason,
        status,
        error,
        details: true,
        expected: { status: "blocked", reason } as Readonly<
          Record<string, string>
        >,
      }),
    ),
    ...Object.entries(untabledWorkspaceGitReasons).map(([reason, row]) => ({
      reason,
      ...row,
    })),
  ];
  for (const reason of Object.keys(untabledWorkspaceGitReasons))
    assert.equal(
      Object.hasOwn(workspaceGitBlockedReasons, reason),
      false,
      reason,
    );
  for (const failure of rows) {
    const { reason } = failure;
    const body = failure.details
      ? { error: failure.error, details: { status: "blocked", reason } }
      : { error: failure.error };
    t.mock.method(globalThis, "fetch", () =>
      Promise.resolve(Response.json(body, { status: failure.status })),
    );
    const result = await requestWorkspaceGitOperation(
      "repo.a",
      { kind: "fetch", workspaceId: "direct" },
      "token-a",
      new AbortController().signal,
      false,
    );
    t.mock.restoreAll();
    assert.deepEqual(result, failure.expected, reason);
  }
});

test("作業領域のGit操作の拒否は状態・エラーコード・理由の組が表にある場合だけ理由として返す", async (t) => {
  withLocation(t);
  const blocked = (reason: string) => ({ status: "blocked", reason });
  const rows: readonly (readonly [
    number,
    unknown,
    unknown,
    Record<string, string>?,
  ])[] = [
    [
      422,
      {
        error: "remote_host_unverified",
        details: blocked("remote_host_unverified"),
      },
      blocked("remote_host_unverified"),
    ],
    [
      422,
      {
        error: "remote_authentication_failed",
        details: blocked("remote_authentication_failed"),
      },
      blocked("remote_authentication_failed"),
    ],
    [
      409,
      {
        error: "workspace_conflict",
        details: blocked("commit_merge_worktree_changes"),
      },
      blocked("commit_merge_worktree_changes"),
    ],
    [
      409,
      {
        error: "workspace_conflict",
        details: blocked("commit_merge_conflict"),
      },
      blocked("commit_merge_conflict"),
    ],
    [
      409,
      {
        error: "workspace_conflict",
        details: blocked("retrieval_upstream_not_configured"),
      },
      blocked("retrieval_upstream_not_configured"),
    ],
    [
      409,
      {
        error: "workspace_conflict",
        details: blocked("workspace_submodule_changed"),
      },
      blocked("workspace_submodule_changed"),
    ],
    [
      409,
      {
        error: "workspace_conflict",
        details: {
          ...blocked("workspace_submodule_conflict"),
          details: { name: "deps/lib", path: null },
        },
      },
      {
        ...blocked("workspace_submodule_conflict"),
        conflict: { name: "deps/lib", path: null },
      },
    ],
    [
      409,
      {
        error: "workspace_conflict",
        details: {
          ...blocked("workspace_submodule_conflict"),
          details: { name: "deps/lib", path: "deps/lib", extra: 1 },
        },
      },
      { status: "rejected" },
    ],
    [
      409,
      {
        error: "workspace_conflict",
        details: {
          ...blocked("workspace_submodule_changed"),
          details: { name: "deps/lib", path: null },
        },
      },
      { status: "rejected" },
    ],
    [
      422,
      {
        error: "repository_action_rejected",
        details: blocked("retrieval_url_unsupported"),
      },
      blocked("retrieval_url_unsupported"),
    ],
    [
      503,
      {
        error: "workspace_submodule_unconfirmed",
        details: blocked("workspace_submodule_unconfirmed"),
      },
      blocked("workspace_submodule_unconfirmed"),
    ],
    [
      404,
      {
        error: "resource_not_found",
        details: blocked("workspace_submodule_not_found"),
      },
      blocked("workspace_submodule_not_found"),
    ],
    [
      403,
      { error: "git_commit_identity_unavailable" },
      blocked("git_commit_identity_unavailable"),
    ],
    [
      403,
      { error: "git_host_link_required" },
      { status: "git_host_link_required" },
    ],
    [
      409,
      { error: "workspace_conflict", details: blocked("workspace_busy") },
      { status: "busy" },
    ],
    [
      503,
      { error: "lock_contended", details: blocked("lock_contended") },
      { status: "busy" },
      { "Retry-After": "1" },
    ],
    [404, { error: "resource_not_found" }, { status: "missing" }],
    [503, { error: "workspace_unavailable" }, { status: "unavailable" }],
    [
      503,
      { error: "workspace_unavailable", extra: true },
      { status: "unknown" },
    ],
    [
      503,
      {
        error: "workspace_unavailable",
        details: blocked("retrieval_target_unavailable"),
      },
      { status: "unavailable" },
    ],
    [
      503,
      {
        error: "workspace_outcome_unconfirmed",
        details: { status: "unconfirmed", reason: "retrieval_outcome_unknown" },
      },
      { status: "unknown" },
    ],
    // 状態とエラーコードが表と違う組、表にない理由、余分な項目は既知の理由にしない。
    [
      409,
      {
        error: "repository_action_rejected",
        details: blocked("remote_host_unverified"),
      },
      { status: "rejected" },
    ],
    [
      422,
      {
        error: "workspace_conflict",
        details: blocked("commit_merge_conflict"),
      },
      { status: "rejected" },
    ],
    [
      409,
      { error: "workspace_conflict", details: blocked("commit_merge_unknown") },
      { status: "rejected" },
    ],
    [
      409,
      {
        error: "workspace_conflict",
        details: { ...blocked("commit_merge_conflict"), path: "x" },
      },
      { status: "rejected" },
    ],
    [
      503,
      {
        error: "workspace_conflict",
        details: blocked("commit_merge_conflict"),
      },
      { status: "unknown" },
    ],
    [400, { error: "invalid_request" }, { status: "rejected" }],
  ];
  let index = 0;
  t.mock.method(globalThis, "fetch", () => {
    const row = rows[index++];
    assert.ok(row);
    const [status, body, , headers] = row;
    return Promise.resolve(
      Response.json(body, { status, ...(headers && { headers }) }),
    );
  });
  for (const [, , expected] of rows)
    assert.deepEqual(
      await requestWorkspaceGitOperation(
        "repo.a",
        { kind: "fetch", workspaceId: "direct" },
        "token-a",
        new AbortController().signal,
        false,
      ),
      expected,
    );
});

/**
 * Cookie送信の境界と無効化前後の応答の非混同を検証する。
 * @responsibility Browser storageを使わず、合成streamと要求Headerで反証する。
 * @trace EST-IT-002
 * @precondition Node内の自己所有fetch／location fixtureだけを使用する。
 * @stimulus 単体・共有・画面終了・不正Origin／Header・過大本文を与える。
 * @observation 送信回数、Header、redirect構成、Reader取消／解放、固定失敗。
 * @oracle 別Origin送信0、再送0、旧応答0。旧容量境界を超える本文も搬送しReaderを解放する。
 * @cleanup 元fetchとlocation descriptorを復元し、要求世代を無効化する。
 * @boundary 合成Transportの局所確認。Browser DOM／実API成立は別検証。
 */
test("Browser要求は単体と共有のCookie送信を区別し、古い応答を採用しない", async () => {
  const originalFetch = globalThis.fetch;
  const location = Object.getOwnPropertyDescriptor(globalThis, "location");
  Object.defineProperty(globalThis, "location", {
    configurable: true,
    value: { origin: "http://127.0.0.1:12345" },
  });
  let calls = 0;
  let observed: RequestInit | undefined;
  globalThis.fetch = async (_, options) => {
    calls += 1;
    observed = options;
    return new Response('{"status":"completed"}', {
      headers: { "content-type": "application/json" },
    });
  };
  try {
    invalidateWorkbenchRequests();
    const without = await requestWorkbench("/api/session");
    assert.equal(new Headers(observed?.headers).has("authorization"), false);
    assert.equal(observed?.credentials, "omit");
    assert.equal((await without.json()).status, "completed");
    const shared = await requestWorkbench("/api/session", {}, true);
    assert.equal(new Headers(observed?.headers).has("authorization"), false);
    assert.equal(observed?.redirect, "manual");
    assert.equal(observed?.credentials, "same-origin");
    assert.equal(observed?.mode, "same-origin");
    assert.equal(observed?.cache, "no-store");
    assert.equal((await shared.json()).status, "completed");
    const beforeRejected = calls;
    await assert.rejects(
      requestWorkbench("https://example.invalid/api/session"),
      { message: "workbench_request_rejected" },
    );
    await assert.rejects(
      requestWorkbench("/api/session", {
        headers: { authorization: "Bearer other" },
      }),
      { message: "workbench_request_rejected" },
    );
    const cancelled = new AbortController();
    cancelled.abort();
    await assert.rejects(
      requestWorkbench("/api/session", { signal: cancelled.signal }),
      { message: "workbench_request_rejected" },
    );
    assert.equal(calls, beforeRejected);
    let release: ((value: Response) => void) | undefined;
    globalThis.fetch = async () =>
      new Promise<Response>((resolve) => {
        release = resolve;
      });
    const late = requestWorkbench("/api/session");
    assert.ok(release);
    invalidateWorkbenchRequests();
    release(new Response("old user result"));
    await assert.rejects(late, { message: "workbench_response_unavailable" });
    let cancelledReader = false;
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array(16777217));
        controller.close();
      },
      cancel() {
        cancelledReader = true;
      },
    });
    globalThis.fetch = async () => new Response(stream);
    const large = await requestWorkbench("/api/session");
    assert.equal((await large.arrayBuffer()).byteLength, 16777217);
    assert.equal(cancelledReader, false);
    assert.equal(stream.locked, false);
    invalidateWorkbenchRequests();
    globalThis.fetch = async (_, options) => {
      observed = options;
      return new Response(null, { status: 204 });
    };
    assert.equal((await requestWorkbench("/api/session")).status, 204);
    assert.equal(new Headers(observed?.headers).has("authorization"), false);
  } finally {
    invalidateWorkbenchRequests();
    globalThis.fetch = originalFetch;
    if (location) Object.defineProperty(globalThis, "location", location);
    else Reflect.deleteProperty(globalThis, "location");
  }
});

/**
 * 送信開始後の取消を同じSignalとReader終端まで確認する。
 * @responsibility native相当のAbortErrorを固定取消結果へ写し、再送とReader残存を拒否する。
 * @trace EST-IT-002
 * @precondition 自己所有のfetchと応答streamだけを差し替える。
 * @stimulus fetch待機中または本文read待機中にSignalをabortする。
 * @observation 同一Signal、要求数、固定失敗、Reader lockと元fixture復元。
 * @oracle 開始後取消は固定失敗、fetchは各一回、Readerは解放、非取消失敗は保存する。
 * @cleanup fetch／locationを復元し、資格memoryを解放する。
 * @boundary 合成Transportの取消だけ。外部Effect rollbackを主張しない。
 */
test("Browser要求の開始後取消は再送せず応答Readerを解放する", async () => {
  const originalFetch = globalThis.fetch;
  const location = Object.getOwnPropertyDescriptor(globalThis, "location");
  Object.defineProperty(globalThis, "location", {
    configurable: true,
    value: { origin: "http://127.0.0.1:12345" },
  });
  try {
    invalidateWorkbenchRequests();
    const cancellation = new AbortController();
    let calls = 0;
    let observedSignal: AbortSignal | null | undefined;
    let readStarted: (() => void) | undefined;
    const started = new Promise<void>((resolve) => {
      readStarted = resolve;
    });
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        cancellation.signal.addEventListener(
          "abort",
          () => {
            controller.error(new DOMException("fixture abort", "AbortError"));
          },
          { once: true },
        );
      },
      pull() {
        readStarted?.();
      },
    });
    globalThis.fetch = async (_, options) => {
      calls += 1;
      observedSignal = options?.signal;
      return new Response(stream);
    };
    const reading = requestWorkbench("/api/session", {
      signal: cancellation.signal,
    });
    await started;
    assert.equal(observedSignal, cancellation.signal);
    cancellation.abort();
    await assert.rejects(reading, {
      message: "workbench_response_unavailable",
    });
    assert.equal(calls, 1);
    assert.equal(stream.locked, false);

    const waitingCancellation = new AbortController();
    globalThis.fetch = (_, options) => {
      calls += 1;
      assert.equal(options?.signal, waitingCancellation.signal);
      return new Promise<Response>((_, reject) => {
        waitingCancellation.signal.addEventListener(
          "abort",
          () => {
            reject(new DOMException("fixture abort", "AbortError"));
          },
          { once: true },
        );
      });
    };
    const waiting = requestWorkbench("/api/session", {
      signal: waitingCancellation.signal,
    });
    waitingCancellation.abort();
    await assert.rejects(waiting, {
      message: "workbench_response_unavailable",
    });
    assert.equal(calls, 2);

    const networkFailure = new Error("fixture network failure");
    globalThis.fetch = async () => {
      calls += 1;
      throw networkFailure;
    };
    await assert.rejects(
      requestWorkbench("/api/session"),
      (error) => error === networkFailure,
    );
    assert.equal(calls, 3);
  } finally {
    invalidateWorkbenchRequests();
    globalThis.fetch = originalFetch;
    if (location) Object.defineProperty(globalThis, "location", location);
    else Reflect.deleteProperty(globalThis, "location");
  }
});
