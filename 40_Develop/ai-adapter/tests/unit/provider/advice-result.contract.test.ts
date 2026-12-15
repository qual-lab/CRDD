/**
 * 助言内容の閉形式と許可参照を確認する。
 * @packageDocumentation
 * @responsibility Provider Envelopeとは独立に内容Schemaを反証する。
 * @trace ERB-UT-023
 * @level UT
 * @scope 合成JSONのみ。外部AI・Docker・保存なし。
 */
import assert from "node:assert/strict";
import test from "node:test";
import { parseProviderResult, planExecution } from "../../../src/index.ts";
import {
  describeAdviceResultSchema,
  validateAdviceReferences,
  parseAdviceResult,
} from "../../../src/provider/advice-result.ts";
import {
  extractProviderResult,
  PROVIDER_ADVICE_OUTPUT_REASONS,
  parseExecutionContent,
} from "../../../src/provider/result.ts";

/**
 * 読取り助言の単一JSONを許可済み根拠参照へ拘束するを検証する。
 *
 * @responsibility 読取り助言の単一JSONを許可済み根拠参照へ拘束するを検証するの検証責務を所有する。
 * @trace ERB-UT-023
 * @precondition 対象契約を再現できる固定入力と依存を用意する。
 * @stimulus 読取り助言の単一JSONを許可済み根拠参照へ拘束するの対象操作を実行する。
 * @observation 返却値、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionがSummaryの期待条件を満たす。
 * @cleanup N/A: Process外資源を生成しない局所検証である。
 * @boundary ERB-UT-023=Direct Boundary: Executor Test Source→対象契約
 */
test("読取り助言の単一JSONを許可済み根拠参照へ拘束する", () => {
  const raw = JSON.stringify({
    status: "completed",
    facts: [{ text: "現在状態", references: ["PROJECT_CONTEXT.md#current"] }],
    sharedAnalysis: [],
    additionalInferences: [
      { text: "日程リスク", references: ["99_Roadmap/01_Roadmap.md#risk"] },
    ],
    nextOptions: [
      { text: "次の確認", references: ["PROJECT_CONTEXT.md#next"] },
    ],
  });
  const result = parseAdviceResult(raw, [
    "PROJECT_CONTEXT.md#current",
    "99_Roadmap/01_Roadmap.md#risk",
    "PROJECT_CONTEXT.md#next",
  ]);
  assert.equal(result.status, "confirmed");
  assert.deepEqual(result.normalizedResult?.facts, [
    { text: "現在状態", references: ["PROJECT_CONTEXT.md#current"] },
  ]);
  assert.equal(result.rawOutputReported, false);
});

/**
 * 大きい助言内容と許可参照を公開計画から同じ結果解析へ搬送する。
 * @responsibility 件数・本文量の独自拒否を撤去しexact参照と閉Schemaを維持する。
 * @trace ERB-UT-023
 * @precondition 外部Providerを呼ばず固定モデルと合成Envelopeを使う。
 * @stimulus 1025許可参照、65項目、17根拠、長文、4097JSONL通知を与える。
 * @observation 公開結果の全文と許可集合外参照の拒否。
 * @oracle 両Providerで同じ内容が受理され、未知参照と重複は拒否する。
 * @cleanup N/A: 同期値だけ。
 * @boundary 公開Plan→観測済み文字列→公開解析。
 */
test("助言結果は旧容量を超えても公開Planから両Providerへ接続する", () => {
  const references = Array.from(
    { length: 1025 },
    (_, index) => `ref-${index}-${"x".repeat(513)}`,
  );
  const content = {
    status: "completed",
    facts: Array.from({ length: 65 }, (_, index) => ({
      text: `${index}:${"考察".repeat(8193)}`,
      references: references.slice(0, 17),
    })),
    sharedAnalysis: [],
    additionalInferences: [],
    nextOptions: [],
  };
  const json = JSON.stringify(content);
  assert.ok(Buffer.byteLength(json) > 262144);
  assert.equal(parseAdviceResult(json, references).status, "confirmed");
  for (const provider of ["codex", "claude"] as const) {
    const plan = planExecution({
      provider,
      purpose: "advice",
      modelSelection: {
        provider,
        modelIdentifier: provider === "claude" ? "opus" : "gpt-5.6-sol",
        identifierKind: provider === "claude" ? "alias" : "exact",
        reasoningEffort: "medium",
      },
      allowedReferences: references,
    });
    assert.equal(plan.status, "ready");
    if (plan.status !== "ready") throw Error("fixture_plan_blocked");
    assert.equal(
      /"max(?:Items|Length)"/u.test(JSON.stringify(plan.plan.resultContext)),
      false,
    );
    const stdout =
      provider === "claude"
        ? JSON.stringify({
            type: "result",
            subtype: "success",
            is_error: false,
            num_turns: 1,
            total_cost_usd: 0,
            structured_output: content,
          })
        : [
            ...Array.from({ length: 4097 }, () => ({
              type: "thread.started",
              thread_id: "synthetic",
            })),
            {
              type: "item.completed",
              item: { type: "agent_message", text: json },
            },
            { type: "turn.completed" },
          ]
            .map((event) => JSON.stringify(event))
            .join("\n");
    const parsed = parseProviderResult(plan, {
      exitCode: 0,
      stdout,
      stderr: "",
    });
    assert.equal(parsed.status, "confirmed", provider);
    assert.deepEqual(parsed.normalizedResult?.facts, content.facts);
  }
  for (const refs of [["unknown"], [references[0], references[0]], []])
    assert.equal(
      parseAdviceResult(
        JSON.stringify({
          ...content,
          facts: [{ text: "有効本文", references: refs }],
        }),
        references,
      ).status,
      "blocked",
    );
});

/**
 * 読取り投影外参照・根拠なし・曖昧JSONを拒否するを検証する。
 *
 * @responsibility 読取り投影外参照・根拠なし・曖昧JSONを拒否するを検証するの検証責務を所有する。
 * @trace ERB-UT-023
 * @precondition 対象契約を再現できる固定入力と依存を用意する。
 * @stimulus 読取り投影外参照・根拠なし・曖昧JSONを拒否するの対象操作を実行する。
 * @observation 返却値、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionがSummaryの期待条件を満たす。
 * @cleanup N/A: Process外資源を生成しない局所検証である。
 * @boundary ERB-UT-023=Direct Boundary: Executor Test Source→対象契約
 */
test("読取り投影外参照・根拠なし・曖昧JSONを拒否する", () => {
  const fixture = {
    status: "completed",
    facts: [{ text: "現在状態", references: ["PROJECT_CONTEXT.md#current"] }],
    sharedAnalysis: [],
    additionalInferences: [],
    nextOptions: [],
  };
  const allowedResults = ["PROJECT_CONTEXT.md#current"];
  for (const change of [
    { contract: "crdd-coordinator/workbench-ai-advice-result" },
    { contract: "unknown/advice-result" },
    { contractRevision: 2 },
    { contract: null },
  ]) {
    assert.equal(
      parseAdviceResult(
        JSON.stringify({ ...fixture, ...change }),
        allowedResults,
      ).status,
      "blocked",
    );
  }
  assert.equal(
    parseAdviceResult(
      JSON.stringify({
        ...fixture,
        facts: [{ text: "推測", references: ["SECRET.md#unknown"] }],
      }),
      allowedResults,
    ).status,
    "blocked",
  );
  assert.equal(
    parseAdviceResult(
      JSON.stringify({
        ...fixture,
        facts: [{ text: "根拠なし", references: [] }],
      }),
      allowedResults,
    ).status,
    "blocked",
  );
  assert.equal(
    parseAdviceResult(
      `${JSON.stringify(fixture)}${JSON.stringify(fixture)}`,
      allowedResults,
    ).status,
    "blocked",
  );
  assert.equal(
    parseAdviceResult(
      '{"contract":"crdd-executor/advice-result","contract":"duplicate"}',
      allowedResults,
    ).status,
    "blocked",
  );
});

/**
 * 許可参照の検査と不変コピーを準備・内容解析の共通条件として確認する。
 * @responsibility 独自のExecutor上限を復活させず、動的入力と変更混入を拒否する。
 * @trace ERB-UT-023
 * @precondition 合成の文字列と配列だけを使う。
 * @stimulus 件数・byte境界、空白・重複・hole・symbol・accessor・Proxy・元値変更。
 * @observation 凍結配列、解析の受理・拒否、getter／Proxy評価零。
 * @oracle 旧1024件を超えて受理し、不正形は拒否して元配列と分離する。
 * @cleanup N/A: 外部資源なし。
 */
test("助言の許可参照は一つの内容規則で検査され元配列から分離される", () => {
  const raw = JSON.stringify({
    status: "completed",
    facts: [{ text: "synthetic", references: ["ref-0"] }],
    sharedAnalysis: [],
    additionalInferences: [],
    nextOptions: [],
  });
  for (const count of [256, 257, 1024, 1025]) {
    const references = Array.from(
      { length: count },
      (_, index) => `ref-${index}`,
    );
    assert.equal(
      validateAdviceReferences(references).status === "confirmed",
      true,
    );
    assert.equal(parseAdviceResult(raw, references).status, "confirmed");
  }
  assert.equal(validateAdviceReferences(["é".repeat(256)]).status, "confirmed");
  assert.equal(validateAdviceReferences(["x".repeat(513)]).status, "confirmed");
  const longReference = "x".repeat(513);
  const longReferences = validateAdviceReferences([longReference]);
  assert.equal(longReferences.status, "confirmed");
  assert.deepEqual(longReferences.references, [longReference]);
  assert.equal(
    validateAdviceReferences(new Array(257).fill("x")).status,
    "blocked",
  );
  let calls = 0;
  const dynamic = Object.defineProperty(["ref-0"], "0", {
    enumerable: true,
    get() {
      calls++;
      throw Error("must_not_evaluate");
    },
  });
  for (const value of [
    null,
    [],
    new Array(1),
    [""],
    [" ref-0"],
    ["ref-0 "],
    ["x\0"],
    ["ref-0", "ref-0"],
    dynamic,
    Object.assign(["ref-0"], { extra: true }),
    Object.assign(["ref-0"], { [Symbol("extra")]: true }),
    new Proxy(["ref-0"], {
      getPrototypeOf() {
        calls++;
        throw Error("must_not_evaluate");
      },
      ownKeys() {
        calls++;
        throw Error("must_not_evaluate");
      },
    }),
  ]) {
    assert.equal(validateAdviceReferences(value).status, "blocked");
  }
  assert.equal(calls, 0);
  const original = ["ref-0"];
  const result = validateAdviceReferences(original);
  assert.equal(result.status, "confirmed");
  const parsed = result.references;
  assert.deepEqual(parsed, original);
  assert.notStrictEqual(parsed, original);
  assert.ok(Object.isFrozen(parsed));
  original[0] = "changed";
  assert.deepEqual(parsed, ["ref-0"]);
});

// 以下は旧executor:unit:advice-resultから移管した、助言Envelopeの変換・拒否の試験。
const parseAdviceContent = (
  provider: "codex" | "claude",
  raw: string,
  allowedReferences: readonly string[],
) =>
  parseExecutionContent({
    provider,
    purpose: "advice",
    raw,
    allowedReferences,
  });

/**
 * 両ProviderのEnvelope変換と拒否を同じ内部契約へ拘束する。
 * @responsibility 生Envelopeを結果へ残さず、失敗理由を維持する。
 * @trace ERB-UT-023
 * @precondition 合成の助言JSONとProvider別Envelopeを用意する。
 * @stimulus 正常・不正出力を変換する。
 * @observation 内部契約、本文、拒否理由、余剰fieldの不存在を確認する。
 * @oracle 正常時は助言JSONだけ、拒否時は本文なしを返す。
 * @cleanup N/A: 外部資源を作成しない。
 * @boundary ERB-UT-023=Direct Boundary: Envelopeから内部結果。
 */
test("両Providerの助言Envelopeを本文だけへ変換し不正出力を拒否する", () => {
  const advice = JSON.stringify({
    status: "completed",
    facts: [{ text: "Synthetic fact.", references: ["synthetic-context"] }],
    sharedAnalysis: [],
    additionalInferences: [],
    nextOptions: [],
  });
  const cases = [
    [
      "codex",
      [
        { type: "thread.started", thread_id: "synthetic-session" },
        {
          type: "item.completed",
          item: { type: "agent_message", text: advice },
        },
        { type: "turn.completed" },
      ]
        .map((event) => JSON.stringify(event))
        .join("\n"),
    ],
    [
      "claude",
      JSON.stringify({
        type: "result",
        subtype: "success",
        is_error: false,
        num_turns: 2,
        total_cost_usd: 0,
        structured_output: JSON.parse(advice),
      }),
    ],
  ] as const;
  for (const [provider, raw] of cases) {
    const result = parseAdviceContent(provider, raw, ["synthetic-context"]);
    assert.equal(result.status, "confirmed", provider);
    assert.equal(result.normalizedResult?.status, "completed");
    assert.equal("thread_id" in result, false);
    assert.equal("raw" in result, false);
    const rejected = parseAdviceContent(provider, "not-json", [
      "synthetic-context",
    ]);
    assert.equal(rejected.status, "blocked");
    assert.equal(rejected.normalizedResult, null);
    assert.ok(typeof rejected.reason === "string");
  }
});

// 以下はcoordinator:unit:provider-advice-outputから移管した、AI Adapter自身の助言出力抽出の試験。

const ADVICE = Object.freeze({
  status: "completed",
  facts: Object.freeze([
    Object.freeze({ text: "現在値", references: ["PROJECT_CONTEXT.md"] }),
  ]),
  sharedAnalysis: Object.freeze([]),
  additionalInferences: Object.freeze([]),
  nextOptions: Object.freeze([]),
});

/**
 * 助言抽出の拒否理由は宣言集合と一致し本文を返さない。
 * @responsibility Coordinator試験から移管した、抽出器の理由集合と宣言集合の一致・本文非公開を確認する。
 * @trace ERB-UT-023
 * @precondition 不正入力、JSONL、Tool EventおよびClaude Envelopeの固定反例を用意する。
 * @stimulus 各反例を抽出器へ渡して拒否理由を取得する。
 * @observation 状態、理由、結果本文と生出力報告の不存在。
 * @oracle 観測した10理由が宣言集合とexactに一致する。
 * @cleanup N/A: 文字列だけを扱い外部資源を作らない。
 * @boundary ERB-UT-023=Direct Boundary: Provider出力抽出→固定診断語彙
 */
test("助言抽出の拒否理由は宣言集合と一致し本文を返さない", () => {
  const cases = [
    ["codex", ""],
    ["codex", "not-json"],
    ["codex", JSON.stringify({ type: "turn.failed" })],
    [
      "codex",
      [
        { type: "item.completed", item: { type: "unknown_item" } },
        { type: "turn.completed" },
      ]
        .map((event) => JSON.stringify(event))
        .join("\n"),
    ],
    ["codex", JSON.stringify({ type: "turn.completed" })],
    ["claude", "null"],
    ["claude", "{}"],
    ["claude", '{"type":"result","subtype":"success","is_error":false}'],
    [
      "claude",
      '{"type":"result","subtype":"success","is_error":false,"num_turns":1}',
    ],
    [
      "claude",
      '{"type":"result","subtype":"success","is_error":false,"num_turns":1,"total_cost_usd":0}',
    ],
  ] as const;
  const observed = new Set<string>();
  for (const [provider, raw] of cases) {
    const result = extractProviderResult({
      provider: provider,
      purpose: "advice",
      raw: raw,
    });
    assert.equal(result.status, "blocked");
    assert.equal(result.value, null);
    assert.equal(result.rawOutputReported, false);
    assert.ok(typeof result.error?.reason === "string");
    observed.add(result.error?.reason);
  }
  assert.equal(observed.size, 10);
  assert.deepEqual(
    [...observed].sort(),
    [...PROVIDER_ADVICE_OUTPUT_REASONS].sort(),
  );
});

/**
 * Codex JSONLからToolなしの唯一の最終本文を抽出するを検証する。
 *
 * @responsibility Codex JSONLからToolなしの唯一の最終本文を抽出するを検証するの検証責務を所有する。
 * @trace ERB-UT-023
 * @precondition 対象契約を再現できる固定入力と依存を用意する。
 * @stimulus Codex JSONLからToolなしの唯一の最終本文を抽出するの対象操作を実行する。
 * @observation 返却値、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionがSummaryの期待条件を満たす。
 * @cleanup N/A: Process外資源を生成しない局所検証である。
 * @boundary ERB-UT-023=Direct Boundary: coordinator Test Source→対象契約
 */
test("Codex JSONLからToolなしの唯一の最終本文を抽出する", () => {
  const raw = [
    JSON.stringify({ type: "thread.started", thread_id: "secret" }),
    JSON.stringify({ type: "turn.started" }),
    JSON.stringify({
      type: "item.completed",
      item: { type: "agent_message", text: JSON.stringify(ADVICE) },
    }),
    JSON.stringify({ type: "turn.completed" }),
  ].join("\n");
  const result = extractProviderResult({
    provider: "codex",
    purpose: "advice",
    raw: raw,
  });
  assert.equal(result.status, "confirmed");
  assert.equal(result.value, JSON.stringify(ADVICE));
  assert.equal("thread_id" in result, false);
  assert.equal(result.rawOutputReported, false);
});

/**
 * Codexの未知・不正Itemを拒否する。
 *
 * @responsibility 公式Schema外のItemとErrorを最終回答へ混入させない。
 * @trace ERB-UT-023
 * @precondition 対象契約を再現できる固定入力と依存を用意する。
 * @stimulus CodexのCommand／File Change Eventを拒否するの対象操作を実行する。
 * @observation 返却値、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionがSummaryの期待条件を満たす。
 * @cleanup N/A: Process外資源を生成しない局所検証である。
 * @boundary ERB-UT-023=Direct Boundary: coordinator Test Source→対象契約
 */
test("Codexの未知・不正Itemを拒否する", () => {
  for (const itemType of ["unknown_item", "error", "warning"]) {
    for (const eventType of [
      "item.started",
      "item.updated",
      "item.completed",
    ]) {
      const raw = [
        JSON.stringify({ type: "turn.started" }),
        JSON.stringify({
          type: eventType,
          item: { type: itemType, status: "completed" },
        }),
        JSON.stringify({
          type: "item.completed",
          item: { type: "agent_message", text: JSON.stringify(ADVICE) },
        }),
        JSON.stringify({ type: "turn.completed" }),
      ].join("\n");
      const result = extractProviderResult({
        provider: "codex",
        purpose: "advice",
        raw: raw,
      });
      assert.equal(result.status, "blocked");
      assert.equal(
        result.error?.reason,
        "ai_adapter_advice_codex_tool_event_forbidden",
      );
      assert.equal(result.value, null);
    }
  }
});

/**
 * 公式CLIの既知通知を非公開のまま最終助言と分離する。
 *
 * @responsibility 内部通知だけを理由に正常な助言を拒否せず、通知本文を公開しない。
 * @trace ERB-UT-023
 * @precondition 公式0.159.2の既知Item種別と一つの最終回答を用意する。
 * @stimulus 各Itemの開始・更新・完了通知を抽出器へ渡す。
 * @observation 受理結果と最終助言JSONだけの返却を観測する。
 * @oracle 既知通知があっても唯一の最終本文だけを返し、通知だけでは成功しない。
 * @cleanup N/A: 局所文字列処理だけで外部資源を作らない。
 * @boundary ERB-UT-023=Direct Boundary: 公式JSONL→助言抽出
 */
test("公式CLIの既知通知を最終助言と分離する", () => {
  for (const type of [
    "command_execution",
    "file_change",
    "mcp_tool_call",
    "collab_tool_call",
    "web_search",
    "todo_list",
  ]) {
    for (const eventType of [
      "item.started",
      "item.updated",
      "item.completed",
    ]) {
      const events = [
        {
          type: eventType,
          item: { type, status: "completed", text: "private-marker" },
        },
        { type: "turn.completed" },
      ];
      const missing = extractProviderResult({
        provider: "codex",
        purpose: "advice",
        raw: events.map((event) => JSON.stringify(event)).join("\n"),
      });
      assert.equal(missing.status, "blocked");
      events.unshift({
        type: "item.completed",
        item: {
          type: "agent_message",
          status: "completed",
          text: JSON.stringify(ADVICE),
        },
      });
      const result = extractProviderResult({
        provider: "codex",
        purpose: "advice",
        raw: events.map((event) => JSON.stringify(event)).join("\n"),
      });
      assert.equal(result.status, "confirmed");
      assert.equal(result.value, JSON.stringify(ADVICE));
      assert.equal(JSON.stringify(result).includes("private-marker"), false);
    }
  }
});

/**
 * 正常な思考通知を最終助言と分離する。
 *
 * @responsibility 思考通知をTool操作へ誤分類せず、思考本文を返却しないことを確認する。
 * @trace ERB-UT-023
 * @precondition 思考本文に助言JSONと非公開markerを含む固定通知を用意する。
 * @stimulus 開始、更新、完了の思考通知と一つの最終回答を抽出器へ渡す。
 * @observation 受理結果、助言JSONと非公開markerの不存在を観測する。
 * @oracle 最終回答だけを返し、思考通知だけでは成功しない。
 * @cleanup N/A: 局所文字列処理だけで外部資源を作らない。
 * @boundary ERB-UT-023=Direct Boundary: Codex JSONL→助言抽出
 */
test("正常な思考通知を非公開のまま最終助言と分離する", () => {
  const reasoningEvents = [
    "item.started",
    "item.updated",
    "item.completed",
  ].map((type) => ({
    type,
    item: {
      type: "reasoning",
      text: `private-marker ${JSON.stringify(ADVICE)}`,
    },
  }));
  const raw = [
    ...reasoningEvents,
    {
      type: "item.completed",
      item: { type: "agent_message", text: JSON.stringify(ADVICE) },
    },
    { type: "turn.completed" },
  ]
    .map((event) => JSON.stringify(event))
    .join("\n");
  const result = extractProviderResult({
    provider: "codex",
    purpose: "advice",
    raw: raw,
  });
  assert.equal(result.status, "confirmed");
  assert.equal(result.value, JSON.stringify(ADVICE));
  assert.equal(JSON.stringify(result).includes("private-marker"), false);
  assert.equal(result.rawOutputReported, false);
  const reasoningOnly = [...reasoningEvents, { type: "turn.completed" }]
    .map((event) => JSON.stringify(event))
    .join("\n");
  assert.equal(
    extractProviderResult({
      provider: "codex",
      purpose: "advice",
      raw: reasoningOnly,
    }).status,
    "blocked",
  );
});

/**
 * 正常回答があっても不正通知を無視しない。
 *
 * @responsibility 不正Itemと不正本文を正常回答によって隠せないことを確認する。
 * @trace ERB-UT-023
 * @precondition 欠落、null、配列、本文欠落と未知Item通知の反例を用意する。
 * @stimulus 各反例を正常な最終回答と同じJSONLへ入れる。
 * @observation 状態、拒否理由と助言本文の不存在を観測する。
 * @oracle 全反例がblockedで、正常回答を部分公開しない。
 * @cleanup N/A: 局所文字列処理だけで外部資源を作らない。
 * @boundary ERB-UT-023=Direct Boundary: Codex JSONL→助言抽出
 */
test("正常回答があっても不正Itemと不正本文を無視しない", () => {
  const invalidEvents = [
    { type: "item.started" },
    { type: "item.updated", item: null },
    { type: "item.completed", item: [] },
    { type: "item.completed", item: { type: "agent_message" } },
    { type: "item.completed", item: { type: "agent_message", text: 42 } },
    { type: "item.future", item: { type: "reasoning", text: "text" } },
  ];
  for (const invalid of invalidEvents) {
    const raw = [
      invalid,
      {
        type: "item.completed",
        item: { type: "agent_message", text: JSON.stringify(ADVICE) },
      },
      { type: "turn.completed" },
    ]
      .map((event) => JSON.stringify(event))
      .join("\n");
    const result = extractProviderResult({
      provider: "codex",
      purpose: "advice",
      raw: raw,
    });
    assert.equal(result.status, "blocked");
    assert.equal(result.value, null);
    assert.equal(result.rawOutputReported, false);
  }
});

/**
 * Codexの失敗Turnと複数最終本文を拒否するを検証する。
 *
 * @responsibility Codexの失敗Turnと複数最終本文を拒否するを検証するの検証責務を所有する。
 * @trace ERB-UT-023
 * @precondition 対象契約を再現できる固定入力と依存を用意する。
 * @stimulus Codexの失敗Turnと複数最終本文を拒否するの対象操作を実行する。
 * @observation 返却値、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionがSummaryの期待条件を満たす。
 * @cleanup N/A: Process外資源を生成しない局所検証である。
 * @boundary ERB-UT-023=Direct Boundary: coordinator Test Source→対象契約
 */
test("Codexの失敗Turnと複数最終本文を拒否する", () => {
  for (const raw of [
    [
      JSON.stringify({ type: "turn.started" }),
      JSON.stringify({ type: "turn.failed" }),
    ].join("\n"),
    [
      JSON.stringify({
        type: "item.completed",
        item: { type: "agent_message", text: JSON.stringify(ADVICE) },
      }),
      JSON.stringify({
        type: "item.completed",
        item: { type: "agent_message", text: JSON.stringify(ADVICE) },
      }),
      JSON.stringify({ type: "turn.completed" }),
    ].join("\n"),
  ]) {
    assert.equal(
      extractProviderResult({ provider: "codex", purpose: "advice", raw: raw })
        .status,
      "blocked",
    );
  }
});

/**
 * Claude成功Envelopeからstructured_outputだけを抽出するを検証する。
 *
 * @responsibility Claude成功Envelopeからstructured_outputだけを抽出するを検証するの検証責務を所有する。
 * @trace ERB-UT-023
 * @precondition 対象契約を再現できる固定入力と依存を用意する。
 * @stimulus Claude成功Envelopeからstructured_outputだけを抽出するの対象操作を実行する。
 * @observation 返却値、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionがSummaryの期待条件を満たす。
 * @cleanup N/A: Process外資源を生成しない局所検証である。
 * @boundary ERB-UT-023=Direct Boundary: coordinator Test Source→対象契約
 */
test("Claude成功Envelopeからstructured_outputだけを抽出する", () => {
  for (const numberOfTurns of [1, 2]) {
    const result = extractProviderResult({
      provider: "claude",
      purpose: "advice",
      raw: JSON.stringify({
        type: "result",
        subtype: "success",
        is_error: false,
        num_turns: numberOfTurns,
        total_cost_usd: 0.01,
        session_id: "secret-session",
        usage: { input_tokens: 1, output_tokens: 2 },
        structured_output: ADVICE,
      }),
    });
    assert.equal(result.status, "confirmed");
    assert.equal(result.value, JSON.stringify(ADVICE));
    assert.equal("session_id" in result, false);
    assert.equal("total_cost_usd" in result, false);
    assert.equal(result.rawOutputReported, false);
  }
});

/**
 * ClaudeのError、不正Turn数、Cost不正および出力欠落を拒否する。
 *
 * @responsibility 正の安全整数でないTurn数とEnvelope不正の拒否を確認する。
 * @trace ERB-UT-023
 * @precondition 対象契約を再現できる固定入力と依存を用意する。
 * @stimulus Error、不正Turn数、Cost不正および出力欠落を入力する。
 * @observation 返却値、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionがSummaryの期待条件を満たす。
 * @cleanup N/A: Process外資源を生成しない局所検証である。
 * @boundary ERB-UT-023=Direct Boundary: coordinator Test Source→対象契約
 */
test("ClaudeのError、不正Turn数、Cost不正および出力欠落を拒否する", () => {
  for (const overrides of [
    { is_error: true },
    { num_turns: 0 },
    { num_turns: Number.MAX_SAFE_INTEGER + 1 },
    { num_turns: -1 },
    { num_turns: 1.5 },
    { num_turns: "2" },
    { num_turns: null },
    { num_turns: undefined },
    { num_turns: Number.NaN },
    { num_turns: Number.POSITIVE_INFINITY },
    { total_cost_usd: -1 },
    { structured_output: undefined },
  ]) {
    const result = extractProviderResult({
      provider: "claude",
      purpose: "advice",
      raw: JSON.stringify({
        type: "result",
        subtype: "success",
        is_error: false,
        num_turns: 1,
        total_cost_usd: 0,
        structured_output: ADVICE,
        ...overrides,
      }),
    });
    assert.equal(result.status, "blocked");
    assert.equal(result.value, null);
  }
});

/**
 * Claude拒否層の優先順と現行の受理条件を確認する。
 *
 * @responsibility 正の安全整数の受理、先頭拒否理由と秘密情報非公開を検証する。
 * @trace ERB-UT-023
 * @precondition 成功Envelopeと各層の単独・複合反例を用意する。
 * @stimulus 反例および成功条件の組合せを実抽出器へ渡す。
 * @observation 拒否理由、助言本文不存在、metadata非公開と成功集合を観測する。
 * @oracle 最初の不成立層だけを返し、現行Envelope条件と受理結果が一致する。
 * @cleanup N/A: 局所のJSON解析だけで外部資源を作らない。
 * @boundary ERB-UT-023=Direct Boundary: Claude Envelope→固定理由→公開理由集合
 */
test("Claude拒否層は先頭不成立だけを返し正の安全整数を受理する", () => {
  const baseline = {
    type: "result",
    subtype: "success",
    is_error: false,
    num_turns: 1,
    total_cost_usd: 0,
    structured_output: ADVICE,
    session_id: "private-marker",
  };
  const cases: readonly (readonly [Record<string, unknown>, string])[] = [
    [{ type: "private-marker" }, "completion_invalid"],
    [{ subtype: "private-marker" }, "completion_invalid"],
    [{ is_error: true }, "completion_invalid"],
    [{ num_turns: 0 }, "turn_count_invalid"],
    [{ num_turns: "private-marker" }, "turn_count_invalid"],
    [{ total_cost_usd: -1 }, "metadata_invalid"],
    [{ total_cost_usd: "private-marker" }, "metadata_invalid"],
    [{ structured_output: undefined }, "structured_output_invalid"],
    [{ structured_output: [] }, "structured_output_invalid"],
    [{ structured_output: "private-marker" }, "structured_output_invalid"],
    [
      {
        is_error: true,
        num_turns: 3,
        total_cost_usd: -1,
        structured_output: null,
      },
      "completion_invalid",
    ],
    [
      { num_turns: 0, total_cost_usd: -1, structured_output: null },
      "turn_count_invalid",
    ],
    [{ total_cost_usd: -1, structured_output: null }, "metadata_invalid"],
  ];
  for (const [overrides, suffix] of cases) {
    const result = extractProviderResult({
      provider: "claude",
      purpose: "advice",
      raw: JSON.stringify({ ...baseline, ...overrides }),
    });
    assert.equal(result.status, "blocked");
    assert.equal(result.error?.reason, `ai_adapter_advice_claude_${suffix}`);
    assert.equal(result.value, null);
    assert.equal(JSON.stringify(result).includes("private-marker"), false);
  }
  for (const raw of ["null", "[]", "not-json"])
    assert.equal(
      extractProviderResult({ provider: "claude", purpose: "advice", raw: raw })
        .error?.reason,
      "ai_adapter_advice_claude_envelope_invalid",
    );
  for (const type of ["result", "other"])
    for (const subtype of ["success", "error"])
      for (const isError of [false, true])
        for (const turnCount of [
          1,
          2,
          3,
          Number.MAX_SAFE_INTEGER,
          0,
          -1,
          1.5,
          Number.MAX_SAFE_INTEGER + 1,
          "2",
          null,
        ])
          for (const totalCostUsd of [0, -1, "0", null])
            for (const structuredOutput of [ADVICE, null, []]) {
              const result = extractProviderResult({
                provider: "claude",
                purpose: "advice",
                raw: JSON.stringify({
                  type,
                  subtype,
                  is_error: isError,
                  num_turns: turnCount,
                  total_cost_usd: totalCostUsd,
                  structured_output: structuredOutput,
                }),
              });
              const isAcceptedByCurrentContract =
                type === "result" &&
                subtype === "success" &&
                isError === false &&
                typeof turnCount === "number" &&
                Number.isSafeInteger(turnCount) &&
                turnCount >= 1 &&
                typeof totalCostUsd === "number" &&
                Number.isFinite(totalCostUsd) &&
                totalCostUsd >= 0 &&
                structuredOutput === ADVICE;
              assert.equal(
                result.status === "confirmed",
                isAcceptedByCurrentContract,
              );
            }
});

/**
 * Claude助言計画は助言結果Schemaだけを渡す。
 * @responsibility Coordinator試験から移管した、Claude助言の--json-schemaと助言結果Schemaのexact一致を確認する。
 * @trace ERB-UT-023
 * @precondition 合成の選定と許可参照だけを使う。
 * @stimulus Claude助言を計画する。
 * @observation --json-schemaの値。
 * @oracle 助言結果Schemaとexactに一致する。
 * @cleanup N/A: 外部資源を作らない。
 * @boundary 公開計画の引数構成。
 */
test("Claude助言計画は助言結果Schemaだけを渡す", () => {
  const plan =
    planExecution({
      provider: "claude",
      purpose: "advice",
      modelSelection: {
        provider: "claude",
        modelIdentifier: "opus",
        reasoningEffort: "high",
        identifierKind: "alias",
      },
      allowedReferences: ["synthetic-reference"],
    }).plan ?? assert.fail("provider_execution_plan_not_ready");
  assert.deepEqual(
    JSON.parse(plan.argv[plan.argv.indexOf("--json-schema") + 1] ?? "null"),
    describeAdviceResultSchema(),
  );
});
