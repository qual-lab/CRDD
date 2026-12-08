/**
 * mcp:integration:topic-meetingの検証範囲を定義する。
 *
 * @packageDocumentation
 * @responsibility mcp:integration:topic-meetingが宣言する検証責務と終了後条件を所有する。
 * @trace CPR-IT-010
 * @trace CPR-IT-012
 * @trace RFD-IT-013
 * @level IT
 * @scope mcp、contract、node_process
 * @boundary CPR-IT-010=Direct Boundary: mcp Test Source→対象契約
 * @boundary CPR-IT-012=Direct Boundary: MCP Tool Call→Domain保存故障の公開応答
 */
import assert from "node:assert/strict";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  createMeetingOperations,
  createTopicOperations,
  readTopicMeetingList,
  type TopicMeetingAccess,
} from "@qual-lab/crdd-document-model";
import { resolveVerifiedRepositoryRootFromWorkingDirectory } from "@qual-lab/crdd-version-control";
import {
  readRecordWrite,
  topicMeetingToolNames,
  topicMeetingTools,
} from "../../src/transport/catalog.ts";
import {
  invokeMcpRequest,
  isMcpInvalidArguments,
  MCP_COORDINATOR_PROTOCOL_VERSION,
  mcpToolErrorText,
} from "../fixtures/sdk-request.ts";

const META = Object.freeze({
  "io.modelcontextprotocol/protocolVersion": MCP_COORDINATOR_PROTOCOL_VERSION,
  "io.modelcontextprotocol/clientCapabilities": Object.freeze({}),
});

/** 特有操作を、渡された本文ではなく受け付けた記録種別に結び付ける。 @trace CPR-IT-010 */
test("昇格と成果処置は、同じ入力でも別の記録種別では受け付けない", () => {
  const promotion = {
    topicId: "TOPIC-000042",
    changeId: "CHG-000001",
    reason: "採用",
    remainingResponsibility: "終了確認",
  };
  const treatment = {
    meetingId: "MTG-000042",
    outcomeId: "OUT-001",
    disposition: "completed",
    owner: "PM",
    reviewTrigger: "次回",
    targetKind: "topic",
    targetReference: "TOPIC-000042",
    treatment: "確認済み",
    completionCondition: "確認",
    result: "完了",
    closeMeeting: false,
  };
  assert.deepEqual(readRecordWrite("topic", "promote", promotion), {
    kind: "topic",
    command: { operation: "promote", input: promotion },
  });
  const { targetKind, targetReference, ...body } = treatment;
  assert.deepEqual(readRecordWrite("meeting", "treat-outcome", treatment), {
    kind: "meeting",
    command: {
      operation: "treat-outcome",
      input: {
        ...body,
        target: { kind: targetKind, reference: targetReference },
      },
    },
  });
  assert.equal(readRecordWrite("meeting", "promote", promotion), null);
  assert.equal(readRecordWrite("topic", "treat-outcome", treatment), null);
  assert.equal(
    readRecordWrite("meeting", "treat-outcome", {
      ...treatment,
      targetReference: treatment.meetingId,
    }),
    null,
  );
});

test("MCPは使わないログ水準と追加メタデータを無視する", async () => {
  for (const extra of [
    { "io.modelcontextprotocol/logLevel": "warning" },
    { "io.modelcontextprotocol/unknown": "unused" },
  ] as const) {
    const request = call("crdd.list_topics", { repositoryId: "repository.a" });
    let resolutions = 0;
    const response = await invokeMcpRequest(
      {
        ...request,
        params: { ...request.params, _meta: { ...META, ...extra } },
      },
      {
        topicMeetingRepositoryResolver: () => {
          resolutions++;
          return null;
        },
      },
    );
    assert.equal(mcpToolErrorText(response), "Invalid arguments");
    assert.equal(resolutions, 1);
  }
});

/**
 * 一覧の四状態とProtocolの非開示変換を固定する。
 * @responsibility 内部の入力拒否と対象未取得を区別し、公開では従来の非開示を維持する。
 * @trace CPR-IT-012
 * @trace RFD-IT-013
 * @precondition 実受付と実MCP変換、メモリ内の一覧代役。
 * @stimulus 両種別の正常・入力不正・取消・対象未取得を渡す。
 * @observation 内部状態、Protocol全体、対象解決と一覧回数。
 * @oracle 拒否・取消はread0、対象未取得の詳細は公開せず、正常だけPageを返す。
 * @cleanup N/A: 保存・Filesystem・Listenerを取得しない。
 * @boundary 完成受付からMCP結果への直接境界。認可そのものの成立は代役で証明しない。
 */
test("一覧の四状態は既存MCPの非開示と取消区分を維持する", async () => {
  for (const kind of ["topic", "meeting"] as const) {
    for (const state of [
      "complete",
      "invalid",
      "cancelled",
      "unavailable",
    ] as const) {
      let resolutions = 0;
      let reads = 0;
      const page = {
        status: "available" as const,
        records: [],
        nextCursor: null,
      };
      const access = {
        [kind]: {
          list: () => {
            reads++;
            return page;
          },
        },
      } as unknown as TopicMeetingAccess;
      const resolve = () => {
        resolutions++;
        return state === "unavailable" ? null : access;
      };
      const controller = new AbortController();
      if (state === "cancelled") controller.abort();
      const conditions = state === "invalid" ? { limit: 0 } : {};
      const intake = readTopicMeetingList(
        { kind, ...conditions },
        resolve,
        controller.signal,
      );
      assert.equal(intake.status, state);
      assert.equal(
        resolutions,
        state === "complete" || state === "unavailable" ? 1 : 0,
      );
      assert.equal(reads, state === "complete" ? 1 : 0);
      if (intake.status === "complete") assert.equal(intake.page, page);
      else assert.equal(intake.page, null);
      resolutions = 0;
      reads = 0;
      const response = await invokeMcpRequest(
        call(kind === "topic" ? "crdd.list_topics" : "crdd.list_meetings", {
          repositoryId: "repository.a",
          ...conditions,
        }),
        { topicMeetingRepositoryResolver: resolve },
        controller.signal,
      );
      if (state === "complete") {
        assert.ok(response && "result" in response);
        assert.deepEqual(response.result, {
          resultType: "complete",
          content: [{ type: "text", text: "0件を取得しました。" }],
          structuredContent: page,
          isError: false,
          _meta: {
            "io.modelcontextprotocol/serverInfo": {
              name: "crdd-mcp",
              version: "0.22.0-development",
            },
          },
        });
      } else if (state === "cancelled") {
        assert.deepEqual(response, {
          jsonrpc: "2.0",
          id: 1,
          error: { code: -32800, message: "Request cancelled" },
        });
      } else {
        assert.equal(mcpToolErrorText(response), "Invalid arguments");
      }
      assert.equal(
        resolutions,
        state === "complete" || state === "unavailable" ? 1 : 0,
      );
      assert.equal(reads, state === "complete" ? 1 : 0);
    }
  }
});

test("非同期一覧は対象解決待ちの取消を反映し、検査済みの条件で読む", async () => {
  const states = ["open"];
  const abort = new AbortController();
  const page = { status: "available" as const, records: [], nextCursor: null };
  let reads = 0;
  const access = {
    topic: {
      list(input: { query?: { states?: string[] } }) {
        reads++;
        assert.deepEqual(input.query?.states, ["open"]);
        return page;
      },
    },
  } as unknown as TopicMeetingAccess;
  const input = { kind: "topic" as const, query: { states } };
  const observed = readTopicMeetingList(input, {
    resolve: async () => access,
  });
  states[0] = "waiting";
  assert.deepEqual(await observed, { status: "complete", page });
  const cancelled = readTopicMeetingList(
    input,
    { resolve: async () => access },
    abort.signal,
  );
  abort.abort();
  assert.deepEqual(await cancelled, { status: "cancelled", page: null });
  assert.equal(reads, 1);
});

/**
 * 全12 Toolの入力・取消を現在Repository解決より前に閉じる。
 * @responsibility 不正入力からRoot観測や保存を開始しない順序を確認する。
 * @trace CPR-IT-012
 * @trace RFD-IT-013
 * @precondition 公開Tool集合と固定Markdown、Filesystemを使わないResolver。
 * @stimulus 全Toolの不正／正規Schema、開始前取消、解決内取消、nullと例外を渡す。
 * @observation Resolver呼出し数、固定Protocol codeと本文。
 * @oracle 不正／開始前取消0回、正規1回、解決内取消後の操作0、例外非開示。
 * @cleanup N/A: メモリ内の入力とcallbackのみ。
 * @boundary 完全Schema→取消→Repository解決→操作直前取消。
 */
test("Topic／Meetingの読取りは入力の形をSDKで拒否し対象に触れない", async () => {
  let observations = 0;
  const observed = () => {
    observations++;
    throw new Error("unexpected record observation");
  };
  const application = {
    topic: { list: observed, getDocumentWithRelations: observed },
    meeting: { list: observed, getDocumentWithRelations: observed },
  } as unknown as TopicMeetingAccess;
  for (const shared of [false, true]) {
    const target = shared ? { repositoryId: "repository.a" } : {};
    const dependencies = shared
      ? { topicMeetingRepositoryResolver: observed }
      : { topicMeeting: application };
    for (const suffix of ["topic", "meeting"]) {
      const list = `crdd.list_${suffix}s`;
      const get = `crdd.get_${suffix}`;
      const invalidCases = [
        [list, { limit: 0 }],
        [list, { limit: 101 }],
        [list, { limit: 1.5 }],
        [list, { cursor: 3 }],
        [list, { query: true }],
        [list, { states: ["open", "open", "open", "open", "open"] }],
        [list, { states: [3] }],
        [list, { pendingOnly: "false" }],
        [get, {}],
        [get, { id: suffix === "topic" ? "MTG-000042" : "TOPIC-000042" }],
      ] as const;
      for (const [name, input] of invalidCases) {
        const result = await invokeMcpRequest(
          call(name, { ...target, ...input }),
          dependencies,
        );
        assert.equal(mcpToolErrorText(result), "Invalid arguments", name);
      }
      assert.equal(observations, 0);
    }
  }
});

test("全Topic／Meeting Toolは完全入力検査後だけRepositoryを解決する", async () => {
  const commands: Readonly<Record<string, Readonly<Record<string, unknown>>>> =
    {
      "crdd.list_topics": {},
      "crdd.list_meetings": {},
      "crdd.get_topic": { id: "TOPIC-000042" },
      "crdd.get_meeting": { id: "MTG-000042" },
      "crdd.create_topic": { markdown: topic(1) },
      "crdd.create_meeting": { markdown: meeting() },
      "crdd.update_topic": {
        id: "TOPIC-000042",

        markdown: topic(2),
      },
      "crdd.update_meeting": {
        id: "MTG-000042",

        markdown: meeting(),
      },
      "crdd.delete_topic": {
        id: "TOPIC-000042",
      },
      "crdd.delete_meeting": {
        id: "MTG-000042",
      },
      "crdd.promote_topic": {
        topicId: "TOPIC-000042",

        changeId: "CHG-000001",
        reason: "採用",
        remainingResponsibility: "終了確認",
      },
      "crdd.treat_meeting_outcome": {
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
        closeMeeting: false,
      },
    };
  assert.deepEqual(
    Object.keys(commands).sort(),
    [...topicMeetingToolNames].sort(),
  );
  let openedRecords = 0;
  const schemaOnlyDependencies = {
    projectContext: {
      readPortfolio: async () => ({
        projects: [],
        retainedAsSourceOfTruth: false as const,
      }),
    },
    recordOperations: () => {
      openedRecords++;
      throw new Error("Record operations must not open for invalid arguments");
    },
  };
  for (const [name, overrides] of [
    ["crdd.update_topic", { clientNote: "unexpected argument" }],
    ["crdd.treat_meeting_outcome", { outcomeId: "OUT-01" }],
    ["crdd.list_topics", { states: ["corrected"] }],
    ["crdd.list_topics", { sort: "occurred_desc" }],
    ["crdd.list_topics", { relation: "unknown" }],
    ["crdd.list_meetings", { states: ["promoted"] }],
    ["crdd.list_meetings", { sort: "date" }],
    ["crdd.list_meetings", { occurredFrom: "2026/11/28" }],
    ["crdd.list_meetings", { occurredTo: "11-28-2026" }],
    [
      "crdd.treat_meeting_outcome",
      { targetKind: "topic", targetReference: "bad" },
    ],
    [
      "crdd.treat_meeting_outcome",
      { targetKind: "change", targetReference: "bad" },
    ],
  ] as const) {
    const response = await invokeMcpRequest(
      call(name, {
        ...commands[name],
        ...overrides,
        repositoryId: "repository.a",
      }),
      schemaOnlyDependencies,
    );
    assert.ok(isMcpInvalidArguments(response, name));
    assert.equal(openedRecords, 0);
  }
  const reservedArgument = {
    repositoryId: "repository.a",
    ["__proto__"]: null,
  };
  const rejected = await invokeMcpRequest(
    call("crdd.list_topics", reservedArgument),
    schemaOnlyDependencies,
  );
  assert.deepEqual(rejected.error, { code: -32602, message: "Invalid params" });
  assert.equal(openedRecords, 0);
  const validRelation = await invokeMcpRequest(
    call("crdd.list_topics", {
      repositoryId: "repository.a",
      relation: " \tREQ-000001 ",
    }),
    schemaOnlyDependencies,
  );
  assert.equal(mcpToolErrorText(validRelation), "Tool execution failed");
  assert.equal(openedRecords, 1, "正しい関連IDの前後空白はSDKで拒否しない");
  for (const name of topicMeetingToolNames) {
    const args = commands[name];
    assert.ok(args);
    let resolutions = 0;
    const dependencies = {
      projectContext: {
        readPortfolio: async () => ({
          projects: [],
          retainedAsSourceOfTruth: false as const,
        }),
      },
      topicMeetingRepositoryResolver: () => {
        resolutions++;
        return null;
      },
    };
    const invalid = await invokeMcpRequest(
      call(name, { ...args, repositoryId: "repository.a", extra: true }),
      dependencies,
    );
    assert.ok(isMcpInvalidArguments(invalid, name));
    assert.equal(resolutions, 0);
    const cancelled = new AbortController();
    cancelled.abort();
    const stopped = await invokeMcpRequest(
      call(name, { ...args, repositoryId: "repository.a" }),
      dependencies,
      cancelled.signal,
    );
    assert.ok("error" in stopped);
    assert.equal(stopped.error.code, -32800);
    assert.equal(resolutions, 0);
    const denied = await invokeMcpRequest(
      call(name, { ...args, repositoryId: "repository.a" }),
      dependencies,
    );
    assert.ok(isMcpInvalidArguments(denied, name));
    assert.equal(resolutions, 1);
    const abort = new AbortController();
    const resolving = await invokeMcpRequest(
      call(name, { ...args, repositoryId: "repository.a" }),
      {
        ...dependencies,
        topicMeetingRepositoryResolver: () => {
          resolutions++;
          abort.abort();
          return Object.freeze({}) as TopicMeetingAccess;
        },
      },
      abort.signal,
    );
    assert.equal(mcpToolErrorText(resolving), "Request cancelled");
    assert.equal(resolutions, 2);
    const failed = await invokeMcpRequest(
      call(name, { ...args, repositoryId: "repository.a" }),
      {
        ...dependencies,
        topicMeetingRepositoryResolver: () => {
          throw new Error("secret-token C:/private/root");
        },
      },
    );
    assert.equal(mcpToolErrorText(failed), "Tool execution failed");
    if (name === "crdd.list_topics" || name === "crdd.list_meetings") {
      for (const reason of [
        "project_operation_list_limit_invalid",
        "project_operation_list_query_invalid",
        "project_operation_list_cursor_invalid",
      ] as const) {
        const resolverFailure = await invokeMcpRequest(
          call(name, { repositoryId: "repository.a" }),
          {
            ...dependencies,
            topicMeetingRepositoryResolver: () => {
              throw new Error(reason);
            },
          },
        );
        assert.equal(
          mcpToolErrorText(resolverFailure),
          "Tool execution failed",
        );
        /**
         * Domain列挙の固定失敗をAdapterへ返す。
         * @responsibility Domain列挙の固定失敗をAdapterへ返す。
         * @trace CPR-IT-012
         * @trace RFD-IT-013
         * @precondition 有限のDomain reasonを一つ選ぶ。
         * @stimulus listでその固定Errorを投げる。
         * @observation Protocol codeと非秘密の固定message。
         * @oracle 内部Error本文を漏らさず既存失敗分類へ対応する。
         * @cleanup N/A: 局所代役で資源を取得しない。
         * @boundary Topic/Meeting Adapterの入力失敗経路。実保存なし。
         */
        const list = () => {
          throw new Error(reason);
        };
        const fromOwner = await invokeMcpRequest(call(name, {}), {
          topicMeeting: {
            topic: { list },
            meeting: { list },
          } as unknown as TopicMeetingAccess,
        });
        assert.equal(mcpToolErrorText(fromOwner), "Tool execution failed");
      }
      // 実際のDocument Modelの一覧入力拒否は、同じ文言の内部例外と区別する。
      const fixture = createRecordFixture("mcp-record-list-owner-");
      try {
        const kind = name === "crdd.list_topics" ? "topic" : "meeting";
        const owner =
          kind === "topic"
            ? createTopicOperations(fixture)
            : createMeetingOperations(fixture);
        const access = { [kind]: { list: () => owner.list({ limit: 0 }) } };
        const result = await invokeMcpRequest(call(name, {}), {
          topicMeeting: access as unknown as TopicMeetingAccess,
        });
        assert.equal(mcpToolErrorText(result), "Invalid arguments");
      } finally {
        rmSync(fixture, { recursive: true, force: true });
      }
      // 旧容量境界は入力不正ではない。認可済み対象の解決まで進む。
      const beforeLongQuery = resolutions;
      const longQuery = await invokeMcpRequest(
        call(name, { query: "x".repeat(129), repositoryId: "repository.a" }),
        dependencies,
      );
      assert.ok(isMcpInvalidArguments(longQuery, name));
      assert.equal(resolutions, beforeLongQuery + 1);
      const invalidQueries = [
        { states: ["unknown"] },
        { sort: "unknown" },
        { relation: "not-an-id" },
        { occurredFrom: "not-a-date" },
        { cursor: "malformed" },
        {
          cursor: Buffer.from(
            JSON.stringify(["id_asc", "", "", "wrong-query"]),
          ).toString("base64url"),
        },
        ...(name === "crdd.list_topics"
          ? [{ pendingOnly: true }, { occurredFrom: "2026-10-12" }]
          : []),
      ];
      for (const invalidQuery of invalidQueries) {
        const before: number = resolutions;
        const invalidList = await invokeMcpRequest(
          call(name, { ...invalidQuery, repositoryId: "repository.a" }),
          dependencies,
        );
        assert.ok(isMcpInvalidArguments(invalidList, name));
        assert.equal(resolutions, before);
      }
    }
  }
});

/** 検証済みRepository内に現在の試験だけが所有する記録領域を作る。 @trace CPR-IT-012 */
function createRecordFixture(prefix: string): string {
  const repositoryRoot = resolveVerifiedRepositoryRootFromWorkingDirectory(
    import.meta.dirname,
  );
  const testArea = path.join(repositoryRoot, ".crdd", "tests");
  for (const directory of [path.join(repositoryRoot, ".crdd"), testArea]) {
    if (existsSync(directory)) {
      const entry = lstatSync(directory);
      assert.equal(entry.isSymbolicLink(), false);
      assert.equal(entry.isDirectory(), true);
    } else mkdirSync(directory);
  }
  return mkdtempSync(path.join(testArea, prefix));
}

/**
 * MCPの入力拒否と保存中故障の返却を分離する。
 *
 * @responsibility 公開Schema、一覧の意味拒否、内部故障を別々に観測する。
 * @trace CPR-IT-012
 * @precondition 検証済みRepositoryの自己生成試験領域にTopic操作を構成する。
 * @stimulus 不正入力、一覧条件、保存前および保存後の例外をTool Callへ渡す。
 * @observation Protocol code、固定本文、呼出し件数、保存後Revisionを確認する。
 * @oracle 入力拒否は-32602、未知例外は-32603で秘密を公開せず、保存後変更をEffect 0へ丸めない。
 * @cleanup 自己生成Rootだけをfinallyで回収する。
 * @boundary MCP Tool Call→Domain操作→Repository保存のDirect Boundary。
 */
test("MCPは入力拒否と保存中の内部故障を区別する", async () => {
  const root = createRecordFixture("mcp-record-failure-");
  try {
    const topics = createTopicOperations(root);
    const meetings = createMeetingOperations(root);
    let calls = 0;
    const dependencies = {
      projectContext: {
        readPortfolio: async () =>
          Object.freeze({
            projects: Object.freeze([]),
            retainedAsSourceOfTruth: false,
          }),
      },
      topicMeeting: {
        topic: {
          ...topics,
          list: (input: Parameters<typeof topics.list>[0]) => {
            calls++;
            return topics.list(input);
          },
          getDocumentWithRelations: (id: string) => {
            calls++;
            return topics.getDocumentWithRelations(id);
          },
          create: (_markdown: string) => {
            calls++;
            throw new Error("secret-token C:/private/failure");
          },
          update: (input: Parameters<typeof topics.update>[0]) => {
            calls++;
            assert.equal(topics.update(input).status, "completed");
            throw new Error("project_operation_list_query_invalid");
          },
          promoteTopic: (input: Parameters<typeof topics.promoteTopic>[0]) => {
            calls++;
            return topics.promoteTopic(input);
          },
        },
        meeting: {
          ...meetings,
          create: (markdown: string) => {
            calls++;
            return meetings.create(markdown);
          },
          update: (input: Parameters<typeof meetings.update>[0]) => {
            calls++;
            return meetings.update(input);
          },
          treatMeetingOutcome: (
            input: Parameters<typeof meetings.treatMeetingOutcome>[0],
          ) => {
            calls++;
            return meetings.treatMeetingOutcome(input);
          },
        },
      },
    };
    for (const [name, args] of [
      ["crdd.get_topic", { id: "bad-id" }],
      ["crdd.get_topic", { id: "MTG-000042" }],
      ["crdd.list_topics", { limit: 0 }],
      ["crdd.list_topics", { limit: 1.5 }],
      ["crdd.list_topics", { limit: 101 }],
      [
        "crdd.list_topics",
        { states: ["open", "open", "open", "open", "open"] },
      ],
      [
        "crdd.update_topic",
        { id: "TOPIC-000042", clientNote: "unexpected", markdown: topic(2) },
      ],
      ["crdd.create_topic", { markdown: 42 }],
      ["crdd.create_topic", { markdown: "invalid" }],
      ["crdd.create_meeting", { markdown: "invalid" }],
      ["crdd.update_topic", { id: "TOPIC-000042", markdown: "invalid" }],
      ["crdd.update_meeting", { id: "MTG-000042", markdown: "invalid" }],
      [
        "crdd.promote_topic",
        {
          topicId: "TOPIC-000042",

          changeId: "bad",
          reason: "promote",
          remainingResponsibility: "close",
        },
      ],
      ...(["topic", "change"] as const).map(
        (targetKind) =>
          [
            "crdd.treat_meeting_outcome",
            {
              meetingId: "MTG-000042",

              outcomeId: "OUT-001",
              disposition: targetKind === "topic" ? "transferred" : "promoted",
              owner: "PM",
              reviewTrigger: "next",
              targetKind,
              targetReference: "bad",
              treatment: "transfer",
              completionCondition: "complete",
              result: "pending",
              closeMeeting: false,
            },
          ] as const,
      ),
    ] as const) {
      const response = await invokeMcpRequest(call(name, args), dependencies);
      assert.ok(isMcpInvalidArguments(response, name));
      assert.equal(calls, 0);
    }
    for (const args of [
      { sort: "bad-sort" },
      { cursor: "broken" },
      { relation: "bad-relation" },
    ]) {
      const previous = calls;
      const response = await invokeMcpRequest(
        call("crdd.list_topics", args),
        dependencies,
      );
      assert.ok(isMcpInvalidArguments(response, "crdd.list_topics"));
      assert.equal(calls, previous);
    }
    const previous = calls;
    const failed = await invokeMcpRequest(
      call("crdd.create_topic", { markdown: topic(1) }),
      dependencies,
    );
    assert.equal(mcpToolErrorText(failed), "Tool execution failed");
    assert.equal(calls, previous + 1);
    assert.equal(topics.get("TOPIC-000042"), null);
    assert.equal(topics.create(topic(1)).status, "completed");
    assert.equal(meetings.create(meeting()).status, "completed");
    for (const [name, args] of [
      [
        "crdd.promote_topic",
        {
          topicId: "TOPIC-000042",

          changeId: "bad",
          reason: "promote",
          remainingResponsibility: "close",
        },
      ],
      ...(["topic", "change"] as const).map(
        (targetKind) =>
          [
            "crdd.treat_meeting_outcome",
            {
              meetingId: "MTG-000042",

              outcomeId: "OUT-001",
              disposition: targetKind === "topic" ? "transferred" : "promoted",
              owner: "PM",
              reviewTrigger: "next",
              targetKind,
              targetReference: "bad",
              treatment: "transfer",
              completionCondition: "complete",
              result: "pending",
              closeMeeting: false,
            },
          ] as const,
      ),
    ] as const) {
      const response = await invokeMcpRequest(call(name, args), dependencies);
      assert.ok(isMcpInvalidArguments(response, name));
      assert.equal(calls, previous + 1);
    }
    const updated = await invokeMcpRequest(
      call("crdd.update_topic", {
        id: "TOPIC-000042",

        markdown: topic(2),
      }),
      dependencies,
    );
    assert.equal(mcpToolErrorText(updated), "Tool execution failed");
    assert.equal(calls, previous + 2);
    assert.equal(topics.get("TOPIC-000042")?.revision, 2);
    const listFailure = await invokeMcpRequest(call("crdd.list_topics", {}), {
      ...dependencies,
      topicMeeting: {
        ...dependencies.topicMeeting,
        topic: {
          ...topics,
          list: () => {
            throw new Error("secret-list C:/private/list");
          },
        },
      },
    });
    assert.equal(mcpToolErrorText(listFailure), "Tool execution failed");
    for (const definition of topicMeetingTools("implicit")) {
      const properties = definition.inputSchema.properties;
      if ("id" in properties) {
        const schema = properties.id as { pattern: string };
        assert.equal(
          new RegExp(schema.pattern, "u").test(
            definition.name.includes("meeting") ? "MTG-000042" : "TOPIC-000042",
          ),
          true,
        );
        assert.equal(new RegExp(schema.pattern, "u").test("bad-id"), false);
      }
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

/**
 * call用の試験入力または観測処理を提供する。
 *
 * @responsibility call用の試験入力または観測処理を提供するの検証責務を所有する。
 * @trace CPR-IT-010
 * @trace CPR-IT-012
 * @precondition 対象契約を再現できる固定入力と依存を用意する。
 * @stimulus callの対象操作を実行する。
 * @observation 返却値、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionがSummaryの期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成した一時資源、ListenerまたはProcessを清掃する。
 * @boundary CPR-IT-010=Direct Boundary: mcp Test Source→対象契約
 * @boundary CPR-IT-012=Direct Boundary: MCP Tool Call→Domain保存故障の公開応答
 */
function call(name: string, args: Readonly<Record<string, unknown>>) {
  return Object.freeze({
    jsonrpc: "2.0",
    id: 1,
    method: "tools/call",
    params: Object.freeze({ _meta: META, name, arguments: args }),
  });
}

/**
 * result用の試験入力または観測処理を提供する。
 *
 * @responsibility result用の試験入力または観測処理を提供するの検証責務を所有する。
 * @trace CPR-IT-010
 * @precondition 対象契約を再現できる固定入力と依存を用意する。
 * @stimulus resultの対象操作を実行する。
 * @observation 返却値、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionがSummaryの期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成した一時資源、ListenerまたはProcessを清掃する。
 * @boundary CPR-IT-010=Direct Boundary: mcp Test Source→対象契約
 */
function result(response: unknown) {
  return response as Readonly<{
    result: Readonly<{
      isError: boolean;
      structuredContent: Readonly<{
        records?: readonly unknown[];
        markdown?: unknown;
      }>;
    }>;
  }>;
}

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
 * @boundary CPR-IT-010=Direct Boundary: mcp Test Source→対象契約
 * @boundary CPR-IT-012=Direct Boundary: MCP Tool Call→Domain保存故障の公開応答
 */
function topic(revision: number, state = "open") {
  return `# Topic MCP\n\n成果物種別: Topic\nTopic ID: \`TOPIC-000042\`\nProject ID: \`PRJ-001\`\n状態: \`${state}\`\n改訂: \`${revision}\`\n維持責任者: \`Project Operator\`\n\n## 1. 現在の論点\n\n### 結論\n\nMCP接続を検証する。\n\n## 3. 関係\n\n| 関係種別 | 対象ID／参照 | このTopicとの関係 |\n|---|---|---|\n| related | \`N/A: 関係なし\` | fixture |\n\n## 5. 終了・昇格\n\n| 項目 | 内容 |\n|---|---|\n| 処置 | \`N/A: open／waitingでは未処置\` |\n| 昇格先 | \`N/A: 未昇格\` |\n| 終了理由 | \`N/A: 未終了\` |\n| 残る影響 | \`N/A: 未終了\` |\n`;
}

/**
 * meeting用の試験入力または観測処理を提供する。
 *
 * @responsibility meeting用の試験入力または観測処理を提供するの検証責務を所有する。
 * @trace CPR-IT-010
 * @trace CPR-IT-012
 * @precondition 対象契約を再現できる固定入力と依存を用意する。
 * @stimulus meetingの対象操作を実行する。
 * @observation 返却値、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionがSummaryの期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成した一時資源、ListenerまたはProcessを清掃する。
 * @boundary CPR-IT-010=Direct Boundary: mcp Test Source→対象契約
 * @boundary CPR-IT-012=Direct Boundary: MCP Tool Call→Domain保存故障の公開応答
 */
function meeting() {
  return `# MCP Meeting\n\n成果物種別: Meeting\nMeeting ID: \`MTG-000042\`\nProject ID: \`PRJ-001\`\n状態: \`recorded\`\n開催日時: \`2026-09-27 10:00 JST\`\n改訂: \`1\`\n維持責任者: \`PM\`\n\n## 1. 目的と要約\n\n### 結論\n\nMCP Outcome処置を確認する。\n\n## 4. Outcome\n\n| Local ID | 種別 | 内容 | 状態 | Owner | 期限／再評価契機 | 追跡先 |\n|---|---|---|---|---|---|---|\n| \`OUT-001\` | Action | 確認する | \`pending\` | PM | 次回 | \`N/A: 未移管\` |\n\n## 5. Actionと移管\n\n| Outcome | 処置 | 追跡先 | 完了条件 | 結果 |\n|---|---|---|---|---|\n| \`OUT-001\` | | | | |\n\n## 6. Close・訂正\n\n| 項目 | 内容 |\n|---|---|\n| Close判定 | \`OPEN: Outcome処置後に評価する\` |\n| 未処置Outcome | \`OUT-001\` |\n| 訂正元／訂正先 | \`N/A: 訂正ではない\` |\n| 残る影響 | |\n`;
}

/**
 * MCPからTopicを登録・一覧・取得・更新するを検証する。
 *
 * @responsibility MCPからTopicを登録・一覧・取得・更新するを検証するの検証責務を所有する。
 * @trace CPR-IT-010
 * @precondition 対象契約を再現できる固定入力と依存を用意する。
 * @stimulus MCPからTopicを登録・一覧・取得・更新するの対象操作を実行する。
 * @observation 返却値、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionがSummaryの期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成した一時資源、ListenerまたはProcessを清掃する。
 * @boundary CPR-IT-010=Direct Boundary: mcp Test Source→対象契約
 */
test("MCPからTopicを登録・一覧・取得・更新する", async () => {
  const root = createRecordFixture("crdd-mcp-topic-");
  try {
    const topicMeeting = Object.freeze({
      topic: createTopicOperations(root),
      meeting: createMeetingOperations(root),
    });
    const dependencies = {
      projectContext: {
        readPortfolio: async () =>
          Object.freeze({
            projects: Object.freeze([]),
            retainedAsSourceOfTruth: false,
          }),
      },
      topicMeeting,
    };
    const created = await invokeMcpRequest(
      call("crdd.create_topic", { markdown: topic(1) }),
      dependencies,
    );
    assert.equal(result(created).result.isError, false);
    const listed = await invokeMcpRequest(
      call("crdd.list_topics", { limit: 20 }),
      dependencies,
    );
    assert.equal(result(listed).result.structuredContent.records?.length, 1);
    const fetched = await invokeMcpRequest(
      call("crdd.get_topic", { id: "TOPIC-000042" }),
      dependencies,
    );
    assert.match(
      String(result(fetched).result.structuredContent.markdown),
      /MCP接続を検証/u,
    );
    const updated = await invokeMcpRequest(
      call("crdd.update_topic", {
        id: "TOPIC-000042",

        markdown: topic(2, "waiting"),
      }),
      dependencies,
    );
    assert.equal(result(updated).result.isError, false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

/**
 * MCPからMeeting Outcomeを処置してCloseするを検証する。
 *
 * @responsibility MCPからMeeting Outcomeを処置してCloseするを検証するの検証責務を所有する。
 * @trace CPR-IT-010
 * @precondition 対象契約を再現できる固定入力と依存を用意する。
 * @stimulus MCPからMeeting Outcomeを処置してCloseするの対象操作を実行する。
 * @observation 返却値、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionがSummaryの期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成した一時資源、ListenerまたはProcessを清掃する。
 * @boundary CPR-IT-010=Direct Boundary: mcp Test Source→対象契約
 */
test("MCPからMeeting Outcomeを処置してCloseする", async () => {
  const root = createRecordFixture("crdd-mcp-meeting-outcome-");
  try {
    const topicMeeting = Object.freeze({
      topic: createTopicOperations(root),
      meeting: createMeetingOperations(root),
    });
    topicMeeting.meeting.create(meeting());
    const response = await invokeMcpRequest(
      call("crdd.treat_meeting_outcome", {
        meetingId: "MTG-000042",

        outcomeId: "OUT-001",
        disposition: "completed",
        owner: "PM",
        reviewTrigger: "処置済み",
        targetKind: "none",
        targetReference: "N/A: 完了",
        treatment: "完了",
        completionCondition: "確認済み",
        result: "完了",
        closeMeeting: true,
      }),
      {
        projectContext: {
          readPortfolio: async () =>
            Object.freeze({
              projects: Object.freeze([]),
              retainedAsSourceOfTruth: false,
            }),
        },
        topicMeeting,
      },
    );
    assert.equal(result(response).result.isError, false);
    assert.equal(topicMeeting.meeting.get("MTG-000042")?.state, "closed");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

/**
 * MCPからTopicを実在CHGへ昇格接続するを検証する。
 *
 * @responsibility MCPからTopicを実在CHGへ昇格接続するを検証するの検証責務を所有する。
 * @trace CPR-IT-010
 * @precondition 対象契約を再現できる固定入力と依存を用意する。
 * @stimulus MCPからTopicを実在CHGへ昇格接続するの対象操作を実行する。
 * @observation 返却値、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionがSummaryの期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成した一時資源、ListenerまたはProcessを清掃する。
 * @boundary CPR-IT-010=Direct Boundary: mcp Test Source→対象契約
 */
test("MCPからTopicを実在CHGへ昇格接続する", async () => {
  const root = createRecordFixture("crdd-mcp-topic-promote-");
  try {
    const topicMeeting = Object.freeze({
      topic: createTopicOperations(root),
      meeting: createMeetingOperations(root),
    });
    topicMeeting.topic.create(topic(1));
    const changeDirectory = path.join(
      root,
      "99_Roadmap",
      "Changes",
      "CHG-000010",
    );
    mkdirSync(changeDirectory, { recursive: true });
    writeFileSync(
      path.join(changeDirectory, "change.md"),
      "# Change\n",
      "utf8",
    );
    const response = await invokeMcpRequest(
      call("crdd.promote_topic", {
        topicId: "TOPIC-000042",

        changeId: "CHG-000010",
        reason: "変更を採用した",
        remainingResponsibility: "CHG完了後にCloseを判断する",
      }),
      {
        projectContext: {
          readPortfolio: async () =>
            Object.freeze({
              projects: Object.freeze([]),
              retainedAsSourceOfTruth: false,
            }),
        },
        topicMeeting,
      },
    );
    assert.equal(result(response).result.isError, false);
    assert.equal(topicMeeting.topic.get("TOPIC-000042")?.state, "promoted");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
