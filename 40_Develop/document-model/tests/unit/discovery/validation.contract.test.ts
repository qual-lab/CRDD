/**
 * Discovery要求定義の本文条件を検証する。
 * @packageDocumentation
 * @responsibility 生本文・最初の探索参照・旧見出し・Checklistと診断順を確認する。
 * @trace RCM-UT-002
 * @level UT
 * @scope artifact、discovery
 * @boundary RCM-UT-002=N/A: 合成本文の同期検査。
 */
import assert from "node:assert/strict";
import test from "node:test";
import {
  inspectEvaluatedChecklist,
  inspectTemplateChecklist,
} from "../../../src/artifact/checklist.ts";
import type { ArtifactSource } from "../../../src/artifact/types.ts";
import { inspectDiscoveryChecklist } from "../../../src/discovery/validation.ts";
import {
  inspectDiscoveryCoverage,
  parseDiscoveryAnalysis,
  parseDiscoveryDefinition,
  parseDiscoveryIndex,
} from "../../../src/index.ts";

/**
 * 台帳の要求と実在定義の集合差を完成比較へ接続する。
 * @responsibility 不足・余分・同数差替え・空集合と入力非変更を確認する。
 * @trace RCM-UT-002
 * @precondition 取得済み台帳と独立した観測集合を用意する。
 * @stimulus RootのDiscovery被覆比較を呼ぶ。
 * @observation Issue全fieldと入力集合を確認する。
 * @oracle 旧件数差と期待側包含で一件だけ返し、空集合一致は受理する。
 * @cleanup N/A: 同期値検査のみ。
 * @boundary RCM-UT-002=N/A: 外部I/Oなし。
 */
test("Discovery台帳の要求の被覆は不足・余分・同数差替えと空集合を区別する", () => {
  const base = parseDiscoveryIndex({
    path: "discovery.md",
    content: "",
  }).result;
  for (const [expected, actual, mismatch] of [
    [[], [], false],
    [["REQ-000001"], ["REQ-000001"], false],
    [["REQ-000001"], [], true],
    [[], ["REQ-000001"], true],
    [["REQ-000001"], ["REQ-000002"], true],
    [["REQ-000001"], ["REQ-000001", "REQ-000002"], true],
  ] as const) {
    const index = {
      ...base,
      entries: expected.map((identity) => ({
        identity,
        adopted: true,
        decisionState: "採用" as const,
        source: { text: identity, location: { path: "discovery.md", line: 1 } },
      })),
    };
    const observed = new Set<string>(actual);
    assert.deepEqual(
      inspectDiscoveryCoverage(index, observed),
      mismatch
        ? [
            {
              kind: "artifact.discovery.definition-coverage-mismatch",
              targetIdentity: "discovery.md",
              location: { path: "discovery.md" },
              reason: "definition-coverage-mismatch",
              details: {},
            },
          ]
        : [],
    );
    assert.deepEqual(
      index.entries.map((entry) => entry.identity),
      expected,
    );
    assert.deepEqual([...observed], actual);
  }
});

/**
 * 棄却の行も要求定義の被覆に数え、採用集合からは外す。
 * @responsibility 台帳の全行と要求定義の照合と、下流へ渡す採用集合を区別する。
 * @trace RCM-UT-002
 * @precondition 採用と棄却の行を持つ合成台帳を用意する。
 * @stimulus 台帳を解析し、要求定義の集合と照合する。
 * @observation 採用集合と被覆のIssueを取得する。
 * @oracle 棄却の要求定義があっても不一致にせず、採用集合は採用の行だけである。
 * @cleanup N/A: 同期値検査のみ。
 * @boundary RCM-UT-002=N/A: 外部I/Oなし。
 */
test("Discovery台帳の棄却の行は被覆に数え採用集合から外す", () => {
  const index = parseDiscoveryIndex({
    path: "discovery.md",
    content: [
      "## 要求台帳",
      "| 要求ID | タイトル | 状態 | 探索ID |",
      "|---|---|---|---|",
      "| [REQ-000001](Definitions/REQ-000001/requirement.md) | A | 採用 | EXP |",
      "| [REQ-000002](Definitions/REQ-000002/requirement.md) | B | 棄却 | EXP |",
    ].join("\n"),
  }).result;
  assert.deepEqual([...index.adoptedRequirementIds], ["REQ-000001"]);
  assert.deepEqual(
    inspectDiscoveryCoverage(index, new Set(["REQ-000001", "REQ-000002"])),
    [],
  );
  assert.deepEqual(
    inspectDiscoveryCoverage(index, new Set(["REQ-000001"])).map(
      (issue) => issue.reason,
    ),
    ["definition-coverage-mismatch"],
  );
});

/**
 * 三文書の完成Parseが通常・ひな型の局所診断と内容を分離する。
 * @responsibility ひな型へ通常条件を追加せず、欠測でも原文と採用集合を保持する。
 * @trace RCM-UT-002
 * @precondition 合成本文と旧Checklist期待列を使う。
 * @stimulus 三つの公開入口を両方式で呼ぶ。
 * @observation 状態・診断順・原文・raw節と入力独立を確認する。
 * @oracle 通常文書は構造後Checklist、ひな型はChecklistだけである。
 * @cleanup N/A: 外部資源なし。
 * @boundary RCM-UT-002=N/A: 同期Parse。
 */
test("Discovery完成Parseはひな型の範囲と通常文書の診断順を区別する", () => {
  for (const mode of ["unknown", null]) {
    const options = { mode } as never;
    const source = { path: "fixture.md", content: "" };
    assert.throws(
      () => parseDiscoveryIndex(source, options),
      /unknown_discovery_checklist_mode/u,
    );
    assert.throws(
      () => parseDiscoveryAnalysis(source, "EXP-000001", options),
      /unknown_discovery_checklist_mode/u,
    );
    assert.throws(
      () => parseDiscoveryDefinition(source, "REQ-000001", options),
      /unknown_discovery_checklist_mode/u,
    );
  }
  for (const kind of ["index", "analysis", "definition"] as const) {
    const expected = parseFixture(
      { path: "fixture.md", content: "" },
      { kind, mode: "template" },
    ).checklistContract.expectedItems;
    const content = `## Checklist\n[x] [ ] OPEN FAIL N/A 理由\n${expected.map((item) => `- [ ] ${item}`).join("\n")}`;
    const source = { path: "fixture.md", content };
    const parsed =
      kind === "index"
        ? parseDiscoveryIndex(source, { mode: "template" })
        : kind === "analysis"
          ? parseDiscoveryAnalysis(source, "EXP-XXXXXX", { mode: "template" })
          : parseDiscoveryDefinition(source, "REQ-XXXXXX", {
              mode: "template",
            });
    assert.equal(parsed.status, "complete");
    assert.deepEqual(parsed.issues, []);
    assert.equal(parsed.result.source.content, content);
    source.content = "changed";
    assert.equal(parsed.result.source.content, content);
    const invalid =
      kind === "index"
        ? parseDiscoveryIndex(source, { mode: "template" })
        : kind === "analysis"
          ? parseDiscoveryAnalysis(source, "EXP-XXXXXX", { mode: "template" })
          : parseDiscoveryDefinition(source, "REQ-XXXXXX", {
              mode: "template",
            });
    assert.equal(invalid.status, "partial");
    assert.deepEqual(
      invalid.issues.map((issue) => issue.reason),
      ["template-checklist-invalid"],
    );
  }
  const content =
    "<!--\n## Checklist\n-->\n## 要求台帳\n| 要求ID | タイトル | 状態 | 探索ID |\n|---|---|---|---|\n| `REQ-000001` | A | 採用 | EXP |\n| `REQ-000001` | A | 採用 | EXP |";
  const index = parseDiscoveryIndex({ path: "index.md", content });
  assert.equal(index.status, "partial");
  assert.deepEqual(
    index.issues.map((issue) => issue.reason),
    ["index-checklist-invalid"],
  );
  assert.deepEqual([...index.result.adoptedRequirementIds], []);
  assert.equal(index.result.entries.length, 2);
  assert.equal(index.result.entries[0]?.source.location.line, 7);
  const definition = parseDiscoveryDefinition(
    { path: "definition.md", content },
    "REQ-000001",
  );
  assert.equal(definition.result.checklist.length, 1);
  assert.equal(definition.result.checklist[0]?.heading.location.line, 2);
  assert.deepEqual(
    definition.issues.map((issue) => issue.reason),
    ["definition-contract-invalid", "definition-checklist-invalid"],
  );
});

/**
 * 三つの完成Parseを同じ反証母集団へ接続する。
 * @responsibility 共通Checklist反証だけを共有し、状態は受付ごとに作る。
 * @trace RCM-UT-002
 * @precondition 合成原文と既知の文書種別・方式。
 * @stimulus 各公開Parserへ渡す。
 * @observation 各完成モデルを返す。
 * @oracle 本番の部分受付や共有可変状態を作らない。
 * @cleanup N/A: 同期値処理。
 * @boundary RCM-UT-002=N/A: 同一Process内のParse。
 */
function parseFixture(
  source: ArtifactSource,
  request: Readonly<{
    kind: "index" | "analysis" | "definition";
    mode: "template" | "evaluated";
  }>,
) {
  return request.kind === "index"
    ? parseDiscoveryIndex(source, { mode: request.mode }).result
    : request.kind === "analysis"
      ? parseDiscoveryAnalysis(source, "EXP-000001", { mode: request.mode })
          .result
      : parseDiscoveryDefinition(source, "REQ-000001", { mode: request.mode })
          .result;
}

/**
 * 有効なDiscovery要求定義の合成本文を作る。
 * @responsibility 必須節・最初の探索参照・評価済みChecklistを用意する。
 * @trace RCM-UT-002
 * @input N/A: 固定合成値を使う。
 * @stimulus 必須節・探索参照・Checklistを結合する。
 * @observation 呼出し元が生成本文を要求定義検査へ渡す。
 * @oracle 正常な要求定義として受理できる固定本文を返す。
 * @cleanup N/A: 局所文字列だけを生成する。
 * @returns 正常条件を満たす本文。
 * @precondition N/A: 外部入力なし。
 * @postcondition 本番文書・Filesystemを参照しない。
 * @effect N/A: 局所文字列だけを構築する。
 * @failure 通常の文字列構築例外を伝播する。
 * @invariant Checklistを末尾に置く。
 * @boundary RCM-UT-002=N/A: 同期的な合成値。
 * @security 実Repositoryや認証情報を使わない。
 * @concurrency N/A: 共有状態を持たない。
 */
function definitionFixture(): string {
  return [
    "要求ID: `REQ-000001`",
    "成果物種別: Discovery定義",
    "- 状態: 採用",
    "## 要求",
    "## 対象と利用状況",
    "## 解く問題と望ましい変化",
    "## 判断理由",
    "## 成立条件",
    "## 制約",
    "## 検証意図",
    "## 下流への引き渡し",
    "| UX | 引き継ぐ意味 | 下流で答える問い |",
    "## 関係",
    "- 元の探索記録: [EXP-000001](../../Analysis/EXP-000001/exploration.md)",
    "## Checklist",
    ...parseFixture(
      { path: "fixture.md", content: "## Checklist" },
      { kind: "definition", mode: "evaluated" },
    ).checklistContract.expectedItems.map((item) => `- [x] ${item}`),
  ].join("\n");
}

/**
 * Discovery文書の内容と三種類のChecklist受付を検証する。
 * @responsibility 種別・方式・出典・部分本文と旧構文の失敗理由を保持する。
 * @trace RCM-UT-002
 * @precondition 三種類・両方式と正常／異常の合成本文。
 * @stimulus 原文と明示した条件を文書受付へ渡す。
 * @observation 原文・表・Checklist節・期待列・失敗理由を取得する。
 * @oracle 旧構文検査と一致し、期待列と原文を別受付と共有しない。
 * @cleanup N/A: 同期的な局所値のみ。
 * @boundary 原文からDiscovery内容モデルとChecklist条件。
 */
test("Discovery三種類のChecklistは内容・出典と検査結果を保持する", () => {
  for (const kind of ["index", "analysis", "definition"] as const) {
    for (const mode of ["template", "evaluated"] as const) {
      const request = { kind, mode };
      const first = parseFixture(
        { path: "discovery.md", content: "" },
        request,
      );
      const expected = first.checklistContract.expectedItems;
      const inspect =
        mode === "template"
          ? inspectTemplateChecklist
          : inspectEvaluatedChecklist;
      const body = `前文\n| A | B |\n## Checklist\n${mode === "template" ? "[x] [ ] OPEN FAIL N/A 理由\n" : ""}${expected.map((item) => `- [${mode === "template" ? " " : "x"}] ${item}`).join("\n")}`;
      for (const content of [
        "",
        body,
        `<!--\n${body}\n-->`,
        `\x60\x60\x60\n${body}\n\x60\x60\x60`,
        `${body}\n本文`,
        body.replace(expected[0] ?? "", "別項目"),
      ]) {
        const parsed = parseFixture({ path: "discovery.md", content }, request);
        assert.equal(
          parsed.checklistContract.failure,
          inspect(content, expected),
        );
        assert.deepEqual(parsed.checklistContract.expectedItems, expected);
        assert.equal(parsed.source.content, content);
        assert.equal(parsed.checklistContract.kind, kind);
        assert.equal(parsed.checklistContract.mode, mode);
        assert.equal(Object.hasOwn(parsed, "issues"), false);
      }
      const source = { path: "discovery.md", content: body };
      const valid = parseFixture(source, request);
      source.content = "changed";
      assert.equal(valid.source.content, body);
      assert.equal(valid.tableRows[0]?.location.line, 2);
      assert.equal(valid.checklist[0]?.heading.location.line, 3);
      assert.equal(valid.checklistContract.failure, null);
      (first.checklistContract.expectedItems as string[]).push("only-first");
      assert.notDeepEqual(
        first.checklistContract.expectedItems,
        valid.checklistContract.expectedItems,
      );
      assert.equal(
        parseFixture(
          { path: "discovery.md", content: body },
          request,
        ).checklistContract.expectedItems.includes("only-first"),
        false,
      );
    }
  }
  assert.throws(
    () =>
      inspectDiscoveryChecklist("", {
        kind: "unknown",
        mode: "template",
      } as never),
    /unknown_discovery_checklist_kind/u,
  );
  assert.throws(
    () =>
      parseFixture({ path: "discovery.md", content: "" }, {
        kind: "index",
        mode: "unknown",
      } as never),
    /unknown_discovery_checklist_mode/u,
  );
});

/**
 * 現行で許可する見出しと生本文条件を確認する。
 * @responsibility 見出し代替・コメント／Fence・未検査の状態と参照実在を強化しない。
 * @trace RCM-UT-002
 * @precondition 正常な合成本文を使う。
 * @stimulus 見出しや不可視の必須記載を変えて検査する。
 * @observation Issue列を取得する。
 * @oracle 各既存表現を受理し、新しい状態・実在検査を追加しない。
 * @cleanup N/A: 外部資源を作らない。
 * @boundary RCM-UT-002=N/A: 同期的な本文検査。
 */
test("Discovery定義は新旧の引き渡し見出しと生本文の受理条件を扱う", () => {
  const content = definitionFixture();
  const source = {
    path: "requirement.md",
    content: `${content}\n## 要求\n別の出現`,
  };
  const model = parseDiscoveryDefinition(source, "REQ-000001");
  assert.equal(model.result.checklistContract.kind, "definition");
  assert.equal(model.result.checklistContract.mode, "evaluated");
  source.content = "changed";
  assert.notEqual(model.result.source.content, source.content);
  assert.equal(model.result.requirement.length, 2);
  for (const heading of ["下流への引き渡し", "UXへの引き渡し", "工程引渡し"]) {
    const parsed = parseDiscoveryDefinition(
      {
        path: "requirement.md",
        content: content.replace("## 下流への引き渡し", `## ${heading}`),
      },
      "REQ-000001",
    );
    assert.deepEqual(parsed.issues, []);
    assert.equal(parsed.result.handoff.length, 1);
    assert.equal(parsed.result.handoff[0]?.heading.text, `## ${heading}`);
    assert.deepEqual(parsed.result.handoff[0]?.tableRows[0]?.cells, [
      "UX",
      "引き継ぐ意味",
      "下流で答える問い",
    ]);
  }
  for (const heading of ["別の節", "下流への引き渡し方のメモ"]) {
    const missingHandoff = parseDiscoveryDefinition(
      {
        path: "requirement.md",
        content: content.replace("## 下流への引き渡し", `## ${heading}`),
      },
      "REQ-000001",
    );
    assert.deepEqual(missingHandoff.result.handoff, []);
    assert.deepEqual(
      missingHandoff.issues.map((issue) => issue.kind),
      ["artifact.discovery.definition-contract-invalid"],
    );
  }
  assert.equal(model.result.expectedIdentity, "REQ-000001");
  assert.equal(model.result.originReferences[0]?.identity, "EXP-000001");
  assert.equal(model.result.originReferences[0]?.pathIdentity, "EXP-000001");
  assert.equal(Object.hasOwn(model.result, "issues"), false);
  for (const body of [
    content,
    content.replace("## 制約", "## 失敗・リスク・制約"),
    content.replace("## 対象と利用状況", "<!-- ## 対象と利用状況 -->"),
    content.replace("## 対象と利用状況", "```text\n## 対象と利用状況\n```"),
    ...["候補", "保留", "棄却"].map((value) =>
      content.replace("状態: 採用", `状態: ${value}`),
    ),
    content.replaceAll("EXP-000001", "EXP-999999"),
  ]) {
    assert.deepEqual(
      parseDiscoveryDefinition(
        { path: "requirement.md", content: body },
        "REQ-000001",
      ).issues,
      [],
    );
  }
  for (const value of [
    "",
    "状態: 採用",
    "- 状態: 不明",
    "- 状態: 採用\n- 状態: 保留",
    "- 状態: 採用\n* 状態: 保留",
    "### 注記\n- 状態: 採用",
    "<!-- - 状態: 採用 -->",
  ]) {
    const parsed = parseDiscoveryDefinition(
      {
        path: "requirement.md",
        content: content.replace("- 状態: 採用", value),
      },
      "REQ-000001",
    );
    assert.equal(parsed.result.decisionState, null);
    assert.ok(parsed.issues.length > 0);
  }
});

/**
 * 探索分析の構造とChecklistの四組を確認する。
 * @responsibility 生本文の種別／ID判定と可視Checklistを区別し違反順を維持する。
 * @trace RCM-UT-002
 * @precondition 正常な合成分析と構造／Checklist不足本文を用意する。
 * @stimulus 分析本文を検査する。
 * @observation Issue分類・順序・理由を取得する。
 * @oracle 正常・各単独違反・二違反の四組を区別し、不可視構造を一律除去しない。
 * @cleanup N/A: 局所文字列だけを使う。
 * @boundary RCM-UT-002=N/A: 同期的な本文検査。
 */
test("Discovery分析は構造とChecklistを独立に検査する", () => {
  const checklist = [
    "## Checklist",
    ...parseFixture(
      { path: "fixture.md", content: "## Checklist" },
      { kind: "analysis", mode: "evaluated" },
    ).checklistContract.expectedItems.map((item) => `- [x] ${item}`),
  ].join("\n");
  const structure =
    "成果物種別: Discovery分析\n探索ID: `EXP-000001`\n- 状態: 完了";
  for (const prefix of [
    structure,
    `<!--\n${structure}\n-->`,
    `\u0060\u0060\u0060text\n${structure}\n\u0060\u0060\u0060`,
  ])
    assert.deepEqual(
      parseDiscoveryAnalysis(
        { path: "exploration.md", content: `${prefix}\n${checklist}` },
        "EXP-000001",
      ).issues.map((issue) => issue.kind),
      prefix === structure
        ? []
        : ["artifact.discovery.analysis-contract-invalid"],
    );
  assert.deepEqual(
    parseDiscoveryAnalysis(
      { path: "exploration.md", content: checklist },
      "EXP-000001",
    ).issues.map((issue) => issue.kind),
    ["artifact.discovery.analysis-contract-invalid"],
  );
  assert.deepEqual(
    parseDiscoveryAnalysis(
      { path: "exploration.md", content: structure },
      "EXP-000001",
    ).issues.map((issue) => issue.kind),
    ["artifact.discovery.analysis-checklist-invalid"],
  );
  const issues = parseDiscoveryAnalysis(
    { path: "exploration.md", content: "" },
    "EXP-000001",
  ).issues;
  const partial = parseDiscoveryAnalysis(
    { path: "exploration.md", content: "## きっかけ\n観測\n## きっかけ\n追加" },
    "EXP-000001",
  );
  assert.equal(partial.status, "partial");
  assert.equal(partial.result.trigger.length, 2);
  assert.equal(partial.result.trigger[0]?.heading.location.line, 1);
  assert.equal(Object.hasOwn(partial.result, "issues"), false);
  assert.deepEqual(
    issues.map((issue) => issue.kind),
    [
      "artifact.discovery.analysis-contract-invalid",
      "artifact.discovery.analysis-checklist-invalid",
    ],
  );
  assert.equal(issues[1]?.details.checklistFailure, "missing_or_duplicate");
});

/**
 * 台帳の状態が「採用」の要求行だけからID集合を得る。
 * @responsibility 台帳の状態列と可視で一意な要求IDを照合する。
 * @trace RCM-UT-002
 * @precondition 正常行と字下げ・空白違い・棄却・旧値・非表示行を用意する。
 * @stimulus 採用要求のIDを解析する。
 * @observation ID集合と空集合を取得する。
 * @oracle 重複、非表示、不正な行と別の列にある採用を除く。
 * @cleanup N/A: 外部資源を作らない。
 * @boundary RCM-UT-002=N/A: 同期解析。
 */
test("Discoveryは一意な可視行の状態列だけで採用要求を選ぶ", () => {
  const row = "| `REQ-000002` | REQ-000099 | 採用 | EXP |";
  const content = [
    "## 要求台帳",
    "| 要求ID | タイトル | 状態 | 探索ID |",
    "|---|---|---|---|",
    row,
    `  ${row.replace("採用", "候補")}`,
    "| `REQ-000009` | A | 採用 | EXP |",
    "| `REQ-000010` | 採用 | 保留 | EXP |",
    "<!--",
    "| [REQ-000001](./requirement.md) | A | 採用 | EXP |",
    "-->",
    "```text",
    "| `REQ-000003` | A | 採用 | EXP |",
    "```",
    " | `REQ-000004` | 採用 |",
    "| `REQ-000005` |採用|",
    "| `REQ-000006` | 棄却 |",
    "REQ-000007 | 採用 |",
    "| `REQ-000008` | 要求採用 |",
  ].join("\n");
  assert.deepEqual(
    [
      ...parseDiscoveryIndex({ path: "discovery.md", content }).result
        .adoptedRequirementIds,
    ],
    ["REQ-000009"],
  );
  const model = parseDiscoveryIndex({ path: "discovery.md", content }).result;
  assert.equal(model.entries[0]?.identity, "REQ-000002");
  assert.equal(model.entries[0]?.source.location.line, 4);
  for (const variant of [
    content.replace("要求台帳", "例示"),
    content.replace("タイトル | 状態", "状態 | タイトル"),
    content.replace("|---|---|---|---|", ""),
    `${content}\n## 要求台帳`,
    content.replace("要求台帳", "要求台帳\n  ## 例示"),
    content.replace("要求台帳", "要求台帳\n # 例示"),
    content.replace("`REQ-000009`", "[REQ-000009](a.md)<br>[REQ-000011](b.md)"),
  ]) {
    assert.equal(
      parseDiscoveryIndex({ path: "index.md", content: variant }).result
        .adoptedRequirementIds.size,
      0,
    );
  }
  const exp =
    "## 探索台帳\n| 探索ID | タイトル | 状態 |\n|---|---|---|\n| [EXP-000001](example.md) | A | 完了 |";
  assert.deepEqual(
    parseDiscoveryIndex({
      path: "index.md",
      content: `${exp}\n${exp.replace("探索台帳", "例示")}`,
    }).result.explorations,
    [{ identity: "EXP-000001", decisionState: "完了" }],
  );
  assert.deepEqual(
    parseDiscoveryIndex({
      path: "index.md",
      content: exp.replace("(example.md)", "(a.md)[EXP-000002](b.md)"),
    }).result.explorations,
    [],
  );
  assert.equal(model.source.content, content);
  assert.deepEqual(
    [
      ...parseDiscoveryIndex({
        path: "discovery.md",
        content: "no adopted rows",
      }).result.adoptedRequirementIds,
    ],
    [],
  );
});

/**
 * 構造違反とChecklist違反の独立性・順序を確認する。
 * @responsibility 不足・Placeholder・ID不一致でも後続検査を継続する。
 * @trace RCM-UT-002
 * @precondition 空本文と不正化した合成本文を用意する。
 * @stimulus 定義を検査する。
 * @observation Issueの分類・順序・Checklist理由を取得する。
 * @oracle 空本文は構造→Checklistを返し、不正本文を定義不存在にしない。
 * @cleanup N/A: 局所値だけを使う。
 * @boundary RCM-UT-002=N/A: 同期的な本文検査。
 */
test("Discovery定義は構造とChecklistの違反を順に保持する", () => {
  const issues = parseDiscoveryDefinition(
    { path: "requirement.md", content: "" },
    "REQ-000001",
  ).issues;
  assert.deepEqual(
    issues.map((issue) => issue.kind),
    [
      "artifact.discovery.definition-contract-invalid",
      "artifact.discovery.definition-checklist-invalid",
    ],
  );
  assert.equal(issues[1]?.details.checklistFailure, "missing_or_duplicate");
  const content = definitionFixture();
  for (const body of [
    content.replace("## 対象と利用状況", "missing"),
    content.replace("REQ-000001", "REQ-000002"),
    content.replace("## 要求", "<!-- TODO -->\n## 要求"),
    content.replace("## 要求", "```text\nTBD\n```\n## 要求"),
  ]) {
    assert.deepEqual(
      parseDiscoveryDefinition(
        { path: "requirement.md", content: body },
        "REQ-000001",
      ).issues.map((issue) => issue.kind),
      ["artifact.discovery.definition-contract-invalid"],
    );
  }
  const hidden = content.replace("## Checklist", "<!--\n## Checklist");
  assert.deepEqual(
    parseDiscoveryDefinition(
      { path: "requirement.md", content: `${hidden}\n-->` },
      "REQ-000001",
    ).issues.map((issue) => issue.kind),
    ["artifact.discovery.definition-checklist-invalid"],
  );
});

/**
 * 探索参照の最初の一致だけを評価する。
 * @responsibility 二ID一致を確認し、重複参照の新しい拒否を追加しない。
 * @trace RCM-UT-002
 * @precondition ID一致と不一致の参照を用意する。
 * @stimulus 最初と二番目の参照を入れ替えて検査する。
 * @observation 構造Issueの有無を取得する。
 * @oracle 最初の正規一致に従い、後続参照で補完しない。
 * @cleanup N/A: 局所文字列だけを使う。
 * @boundary RCM-UT-002=N/A: 同期参照検査。
 */
test("Discovery定義は最初のEXP参照の二ID一致だけを検査する", () => {
  const content = definitionFixture();
  const valid =
    "元の探索記録: [EXP-000001](../../Analysis/EXP-000001/exploration.md)";
  const invalid =
    "元の探索記録: [EXP-000001](../../Analysis/EXP-000002/exploration.md)";
  assert.deepEqual(
    parseDiscoveryDefinition(
      {
        path: "requirement.md",
        content: content.replace(valid, `${valid}\n${invalid}`),
      },
      "REQ-000001",
    ).issues,
    [],
  );
  for (const body of [
    content.replace(valid, `${invalid}\n${valid}`),
    content.replace(valid, "missing"),
  ])
    assert.deepEqual(
      parseDiscoveryDefinition(
        { path: "requirement.md", content: body },
        "REQ-000001",
      ).issues.map((issue) => issue.kind),
      ["artifact.discovery.definition-contract-invalid"],
    );
});
