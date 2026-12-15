/**
 * Codexの構造化出力から試行結果を取り出す契約を確認する。
 *
 * @packageDocumentation
 * @responsibility 出力の形式、完了の観測、有効な結果と拒否の分類を照合する。
 * @trace ERB-UT-032
 * @level UT
 * @scope codex、structured、result
 * @boundary ERB-UT-032=N/A: Provider結果の純粋解析・変換であり外部実行境界を持たない。
 */
import { inspectCodexExecutionObservation } from "../../support/ai-adapter-test.ts";
import {
  extractProviderResult,
  parseExecutionContent,
} from "../../../src/provider/result.ts";
import assert from "node:assert/strict";
import test from "node:test";
import { spawnSync } from "node:child_process";

/**
 * 内部観測検査の不成立を内容成功へ丸めない。
 * @responsibility 公開Parserが未検査観測へfallbackしないことを反証する。
 * @trace ERB-UT-032
 * @precondition 新品子Processで内部検査だけをnull返却へ差し替える。
 * @stimulus 合成JSONLを公開Parserへ入力する。
 * @observation 既存固定理由のblockedと観測非公開。
 * @oracle 検査呼出し一回で成功しない。
 * @cleanup 子Processの同期終了を確認する。File・認証・AI・Dockerは使わない。
 */
test("Codex観測の内部検査失敗は観測なしの成功へfallbackしない", () => {
  const root = new URL("../../../src/provider/result.ts", import.meta.url).href;
  const script = [
    "import {registerHooks} from 'node:module';",
    "let inspections=0;",
    "registerHooks({load(url,ctx,next){if(url.endsWith('/codex/observation.ts')) return {format:'module',shortCircuit:true,source:'export function inspectCodexExecutionObservation(){globalThis.__inspections=(globalThis.__inspections??0)+1;return null;}'};return next(url,ctx);}});",
    "const {parseExecutionContent:parseProviderResult}=await import(" +
      JSON.stringify(root) +
      ");",
    "const raw=[{type:'item.completed',item:{type:'agent_message',text:JSON.stringify({status:'completed',summary:'synthetic',changedPaths:[],verification:[]})}},{type:'turn.completed'}].map(JSON.stringify).join('\\n');",
    "const result=parseProviderResult({provider:'codex',purpose:'task',taskRole:'executor',selectedEffort:'medium',raw});",
    "console.log(JSON.stringify({status:result.status,reason:result.reason,observation:result.providerExecutionObservation??null,count:globalThis.__inspections}));",
  ].join("\n");
  const child = spawnSync(
    process.execPath,
    ["--input-type=module", "-e", script],
    { encoding: "utf8", timeout: 15000, windowsHide: true },
  );
  assert.equal(child.status, 0, child.stderr);
  assert.deepEqual(JSON.parse(child.stdout), {
    status: "blocked",
    reason: "provider_task_result_json_invalid",
    observation: null,
    count: 1,
  });
});

/**
 * Codex観測の現行・旧診断と不正な動的入力を検査する。
 * @responsibility 旧field欠測を補完せず、未知値や生本文を観測へ昇格しない。
 * @trace ERB-IT-021
 * @precondition 公開Parserが生成した合成JSONL観測。
 * @stimulus 四世代の形、余分field、欠測、Proxy、getter、特殊prototype、数値境界。
 * @observation 凍結された観測又はnull、getter呼出し零。
 * @oracle 現行と既存旧形だけを受理し、部分追加と不正数値を拒否する。
 * @cleanup N/A: メモリ内の値のみ。
 */
test("Codex観測の検査Ownerは現行・旧形と動的入力の拒否を維持する", () => {
  const raw = [
    {
      type: "item.completed",
      item: {
        type: "agent_message",
        text: JSON.stringify({
          status: "completed",
          summary: "synthetic",
          changedPaths: [],
          verification: [],
        }),
      },
    },
    { type: "turn.completed" },
  ]
    .map((value) => JSON.stringify(value))
    .join("\n");
  const parsed = parseExecutionContent({
    provider: "codex",
    purpose: "task",
    taskRole: "executor",
    selectedEffort: "medium",
    raw,
  });
  assert.equal(parsed.status, "confirmed");
  const base = parsed.providerExecutionObservation;
  assert.ok(base);
  const previousMentions = Object.fromEntries(
    Object.entries(base).filter(
      ([key]) => key !== "itemErrorKnownWarningTextCount",
    ),
  );
  const previous = Object.fromEntries(
    Object.entries(previousMentions).filter(
      ([key]) =>
        !key.endsWith("MentionCount") && key !== "itemErrorUnclassifiedCount",
    ),
  );
  const old = Object.fromEntries(
    Object.entries(previous).filter(
      ([key]) => key !== "itemErrorCount" && key !== "itemErrorCodeModeCount",
    ),
  );
  old.transport = "fixed_cli_jsonl_v0_149_1";
  for (const shape of [base, previousMentions, previous, old]) {
    const result = inspectCodexExecutionObservation(shape);
    assert.deepEqual(result, shape);
    assert.equal(Object.isFrozen(result), true);
  }
  let calls = 0;
  const getter = { ...base };
  Object.defineProperty(getter, "transport", {
    enumerable: true,
    get() {
      calls++;
      return base.transport;
    },
  });
  for (const shape of [
    null,
    [],
    new Proxy(base, {}),
    getter,
    Object.assign(Object.create({}), base),
    { ...base, unexpected: "private" },
    { ...base, itemErrorCount: -1 },
    { ...base, itemErrorCount: 4097 },
    { ...base, itemErrorCount: 0.5 },
    { ...base, itemErrorCodeModeCount: 1 },
    { ...base, commandExecutionStartedCount: Number.NaN },
    { ...base, providerTextReported: true },
  ]) {
    assert.equal(inspectCodexExecutionObservation(shape), null);
  }
  for (const key of Object.keys(base)) {
    const partial: Record<string, unknown> = { ...base };
    delete partial[key];
    if (key !== "itemErrorKnownWarningTextCount")
      assert.equal(inspectCodexExecutionObservation(partial), null);
  }
  assert.equal(calls, 0);
});

/** 内部エラー、ツール未使用、コマンド失敗を件数だけで区別し、採否は変えない。
 * @trace ERB-UT-032
 * @boundary N/A: メモリ内の合成JSONLだけを解析する。
 */
test("Task内部エラーはツール未使用と区別し本文を返さない", () => {
  for (const kind of ["none", "code_mode", "other", "command"] as const) {
    const events =
      kind === "none"
        ? []
        : kind === "command"
          ? [
              {
                type: "item.completed",
                item: {
                  type: "command_execution",
                  status: "failed",
                  exit_code: 1,
                  aggregated_output: "Permission denied",
                },
              },
            ]
          : [
              {
                type: "item.completed",
                item: {
                  type: "error",
                  message:
                    kind === "code_mode"
                      ? "Synthetic code mode unavailable"
                      : "Synthetic failure",
                },
              },
            ];
    const raw = [
      ...events,
      {
        type: "item.completed",
        item: {
          type: "agent_message",
          text: JSON.stringify({
            status: "completed",
            summary: "synthetic",
            changedPaths: [],
            verification: [],
          }),
        },
      },
      { type: "turn.completed" },
    ]
      .map((e) => JSON.stringify(e))
      .join("\n");
    const result = extractProviderResult({
      provider: "codex",
      purpose: "task",
      taskRole: "executor",
      raw,
    });
    assert.equal(result.status, "confirmed");
    assert.equal(
      result.codexExecutionObservation?.itemErrorCount,
      kind === "code_mode" || kind === "other" ? 1 : 0,
    );
    assert.equal(
      result.codexExecutionObservation?.itemErrorCodeModeCount,
      kind === "code_mode" ? 1 : 0,
    );
    assert.equal(
      result.codexExecutionObservation?.commandExecutionFailedCount,
      kind === "command" ? 1 : 0,
    );
    assert.equal(
      JSON.stringify(result.codexExecutionObservation).includes("Synthetic"),
      false,
    );
    assert.equal(result.rawOutputReported, false);
  }
});

/** 語句観測を区別し、本文・Path・秘密値を診断へ搬送しない。
 * @trace ERB-UT-032
 * @boundary N/A: 合成JSONLの純粋解析だけで外部Effectなし。
 */
test("内部エラーの語句観測は重複・未分類・欠測を区別する", () => {
  const cases: readonly [unknown, readonly string[]][] = [
    [
      "Code Mode host spawn failed: permission denied /secret/DO_NOT_RETAIN",
      ["Host", "Spawn", "Permission"],
    ],
    ["Code Mode handshake protocol mismatch", ["Protocol"]],
    ["Code Mode delegated tool unavailable", ["Tool"]],
    ["Code Mode connection closed: broken pipe EOF", ["Connection"]],
    [
      "Code Mode executable not found: no such file or directory",
      ["MissingPath"],
    ],
    ["Code Mode timed out: deadline exceeded", ["Timeout"]],
    ["Code Mode unavailable", []],
    [null, []],
  ];
  const signatures = new Set<string>();
  for (const [message, mentions] of cases) {
    const raw = [
      { type: "item.completed", item: { type: "error", message } },
      {
        type: "item.completed",
        item: {
          type: "agent_message",
          text: JSON.stringify({
            status: "completed",
            summary: "synthetic",
            changedPaths: [],
            verification: [],
          }),
        },
      },
      { type: "turn.completed" },
    ]
      .map((event) => JSON.stringify(event))
      .join("\n");
    const result = extractProviderResult({
      provider: "codex",
      purpose: "task",
      taskRole: "executor",
      raw,
    });
    assert.equal(result.status, "confirmed");
    const observed = result.codexExecutionObservation;
    assert.ok(observed);
    for (const name of [
      "Host",
      "Spawn",
      "Protocol",
      "Connection",
      "Tool",
      "Permission",
      "MissingPath",
      "Timeout",
    ])
      assert.equal(
        observed[`itemError${name}MentionCount`],
        mentions.includes(name) ? 1 : 0,
      );
    assert.equal(
      observed.itemErrorUnclassifiedCount,
      mentions.length === 0 ? 1 : 0,
    );
    assert.equal(observed.itemErrorCount, 1);
    assert.equal(JSON.stringify(observed).includes("DO_NOT_RETAIN"), false);
    assert.equal(JSON.stringify(observed).includes("/secret"), false);
    signatures.add(JSON.stringify(observed));
  }
  assert.equal(signatures.size, cases.length);
});

/** 既知警告文面との一致は元通知種別・非故障を表さず、総数も減算しない。
 * @trace ERB-UT-032
 * @boundary N/A: 同版の公開定型を合成JSONLへ投影する純粋試験。
 */
test("既知Warning文面は補助一致だけを返し未知のerrorを警告へ丸めない", () => {
  const unstable =
    "Under-development features enabled: code_mode, code_mode_only. Under-development features are incomplete and may behave unpredictably. To suppress this warning, set `suppress_unstable_features_warning = true` in /DO_NOT_RETAIN/config.toml.";
  const unsupported =
    "Code Mode is enabled in configuration, but model `synthetic-model` does not advertise Code Mode support. This may degrade model performance. Disable `features.code_mode` and `features.code_mode_only`, or select a model whose metadata enables Code Mode.";
  for (const [message, expected] of [
    [unstable, 1],
    [unsupported, 1],
    [`prefix ${unstable}`, 0],
    [`${unstable} extra`, 0],
    [`${unstable}\n`, 0],
    [unstable.replace("features enabled", "Features enabled"), 0],
    ["Code Mode unavailable", 0],
    [null, 0],
    [unstable.replace("/DO_NOT_RETAIN", `/${"x".repeat(4096)}`), 0],
  ] as const) {
    const observations: string[] = [];
    // CLIのWarning投影と同文の通常ErrorItemはJSONLでは区別できない。
    for (const _origin of ["warning_projection", "ordinary_error_item"]) {
      const raw = [
        { type: "item.completed", item: { type: "error", message } },
        {
          type: "item.completed",
          item: {
            type: "agent_message",
            text: JSON.stringify({
              status: "completed",
              summary: "synthetic",
              changedPaths: [],
              verification: [],
            }),
          },
        },
        { type: "turn.completed" },
      ]
        .map((event) => JSON.stringify(event))
        .join("\n");
      const result = extractProviderResult({
        provider: "codex",
        purpose: "task",
        taskRole: "executor",
        raw,
      });
      assert.equal(result.status, "confirmed");
      const value = result.codexExecutionObservation;
      assert.ok(value);
      assert.equal(value.itemErrorKnownWarningTextCount, expected);
      assert.equal(value.itemErrorCount, 1);
      assert.equal(value.itemErrorUnclassifiedCount, 1);
      assert.equal(JSON.stringify(value).includes("DO_NOT_RETAIN"), false);
      observations.push(JSON.stringify(value));
    }
    assert.equal(observations[0], observations[1]);
  }
});

/**
 * 現行観測は新件数を必須とし、旧診断の欠測を零補完しない。
 * @responsibility 内部エラー観測は版・欠測・部分集合相関を検査する
 * @trace ERB-IT-021
 * @precondition 合成JSONLと合成観測だけを使う。外部AIと実Dockerは使用しない。
 * @stimulus 件数の組合せ、欠測、旧形、不正値を観測の検査へ渡す。
 * @observation 検査の返却値。
 * @oracle 版ごとの必須件数・部分集合の相関を満たす観測だけを受理する。
 * @cleanup 合成値だけで解放する資源はない。
 * @boundary ERB-UT-032=N/A: Provider観測の純粋検査であり外部実行境界を持たない。
 */
test("内部エラー観測は版・欠測・部分集合相関を検査する", () => {
  const parsed = extractProviderResult({
    provider: "codex",
    purpose: "task",
    taskRole: "executor",
    raw: [
      {
        type: "item.completed",
        item: {
          type: "agent_message",
          text: JSON.stringify({
            status: "completed",
            summary: "Synthetic fixture.",
            changedPaths: [],
            verification: [],
          }),
        },
      },
      { type: "turn.completed" },
    ]
      .map((item) => JSON.stringify(item))
      .join("\n"),
  });
  assert.equal(parsed.status, "confirmed");
  assert.ok(parsed.codexExecutionObservation);
  const base: Record<string, unknown> = { ...parsed.codexExecutionObservation };

  for (const [total, code, valid] of [
    [0, 1, false],
    [1, 1, true],
    [2, 1, true],
  ] as const)
    assert.equal(
      inspectCodexExecutionObservation({
        ...base,
        itemErrorCount: total,
        itemErrorCodeModeCount: code,
        itemErrorUnclassifiedCount: total,
      }) !== null,
      valid,
    );
  const {
    itemErrorCount: _total,
    itemErrorCodeModeCount: _code,
    ...missing
  } = base;
  assert.equal(inspectCodexExecutionObservation(missing), null);
  const old: Record<string, unknown> = {
    ...missing,
    transport: "fixed_cli_jsonl_v0_149_1",
  };
  for (const key of Object.keys(old))
    if (
      key.endsWith("MentionCount") ||
      key === "itemErrorUnclassifiedCount" ||
      key === "itemErrorKnownWarningTextCount"
    )
      delete old[key];
  assert.deepEqual(inspectCodexExecutionObservation(old), old);
  assert.equal(
    inspectCodexExecutionObservation({ ...old, itemErrorCount: 1 }),
    null,
  );
  assert.equal(
    inspectCodexExecutionObservation({ ...base, itemErrorCount: "private" }),
    null,
  );
  for (const key of Object.keys(base).filter(
    (name) =>
      name.endsWith("MentionCount") || name === "itemErrorUnclassifiedCount",
  )) {
    for (const value of [
      -1,
      2,
      0.5,
      "DO_NOT_RETAIN",
      Number.NaN,
      Number.POSITIVE_INFINITY,
    ])
      assert.equal(
        inspectCodexExecutionObservation({
          ...base,
          itemErrorCount: 1,
          [key]: value,
        }),
        null,
      );
    const partial = { ...base };
    delete partial[key];
    assert.equal(inspectCodexExecutionObservation(partial), null);
  }
  const previous = Object.fromEntries(
    Object.entries(base).filter(
      ([key]) =>
        !key.endsWith("MentionCount") &&
        key !== "itemErrorUnclassifiedCount" &&
        key !== "itemErrorKnownWarningTextCount",
    ),
  );
  const inspected = inspectCodexExecutionObservation(previous);
  assert.deepEqual(inspected, previous);
  assert.equal(
    Object.hasOwn(inspected ?? {}, "itemErrorHostMentionCount"),
    false,
  );
  const { itemErrorKnownWarningTextCount: _warning, ...previousMentions } =
    base;
  assert.deepEqual(
    inspectCodexExecutionObservation(previousMentions),
    previousMentions,
  );
  for (const value of [
    -1,
    2,
    0.5,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    "private",
  ])
    assert.equal(
      inspectCodexExecutionObservation({
        ...base,
        itemErrorCount: 1,
        itemErrorUnclassifiedCount: 1,
        itemErrorKnownWarningTextCount: value,
      }),
      null,
    );
  for (const invalid of [
    { ...base, itemErrorCount: 1 },
    {
      ...base,
      itemErrorCount: 1,
      itemErrorUnclassifiedCount: 1,
      itemErrorHostMentionCount: 1,
    },
  ])
    assert.equal(inspectCodexExecutionObservation(invalid), null);
});
