/**
 * IA本文の抽出結果と関係の不変条件を検証する。
 * @packageDocumentation
 * @responsibility 不正本文からの抽出保持、順序付き関係、重複・不足・余剰を確認する。
 * @trace RCM-UT-002
 * @level UT
 * @scope artifact、ia、relations
 * @boundary RCM-UT-002=N/A: 取得済み合成本文の純粋な検査。
 */
import assert from "node:assert/strict";
import { projectUsage } from "../../../src/ia/usage.ts";
import test from "node:test";
import {
  inspectEvaluatedChecklist,
  inspectTemplateChecklist,
} from "../../../src/artifact/checklist.ts";
import { iaChecklistItems } from "../../../src/ia/validation.ts";
import {
  inspectIaConsistency,
  inspectIaRegister,
  parseIaAnalysis,
  parseUxJourneyDefinition,
  parseIaDefinition,
  parseIaIndex,
  parseIaObjectRelation,
  parseIaStateVisibility,
  parseIaStructureNavigation,
} from "../../../src/index.ts";
/**
 * 上位分類の名前や数を推定せず、02の冒頭の理由と確認項目を検査する。
 * @responsibility 分類根拠の構造検査と分類判断を分ける。
 * @trace RCM-UT-002
 * @precondition 製品独自の一つのモデルだけを持つ02を用意する。
 * @stimulus 節を削除・重複・移動し、本文を非表示にし、確認項目だけを除く。
 * @observation 02の導出・Checklistに対する診断。
 * @oracle 実体とひな型は正常例を受理し、欠落した場合のみ指摘する。
 * @cleanup N/A: メモリ内。
 * @boundary RCM-UT-002=N/A: 合成した本文のみ。
 */
test("情報モデルは製品ごとの導出理由を冒頭に示す", () => {
  const path = "02_Information_Model.md";
  const heading = "## 情報モデルの導出\n";
  const reason = heading + "発注と受領は同じ注文を起点にまとめる。\n";
  const item = "分類案を比較し、所属とモデル間の受け渡しを情報マップで確かめた";
  for (const template of [false, true]) {
    const mark = template ? "- [ ] " : "- [x] ";
    const tail = [
      "## Checklist",
      template
        ? "ひな型では`[ ]`を未評価として残す。完成時は、処置済みを`[x]`、未完了を`OPEN: 理由 — 項目`、不適合を`FAIL: 理由 — 項目`、非該当を`N/A: 理由 — 項目`として評価する。"
        : "",
      mark + item,
      mark + "情報型の分類と包含元を照合した",
      mark + "参照先と識別条件を個別定義からたどれる",
    ].join("\n");
    const check = (body: string, list = tail) =>
      inspectIaRegister(
        new Map([[path, "# 情報モデル\n" + body + list]]),
        template,
      ).issues.filter(
        (i) => i.file === path && /導出|Checklist/u.test(i.reason),
      );
    assert.deepEqual(check(reason + "## 注文\n"), []);
    for (const bad of [
      "",
      heading + "---\n",
      heading + "<!-- 非表示 -->\n",
      heading + "```text\n記入例\n```\n",
      reason + reason,
      "## 注文\n" + reason,
    ])
      assert.ok(check(bad).some((i) => i.reason.includes("導出")));
    assert.ok(check(reason, tail.replace(mark + item, "")).length > 0);
  }
});

/**
 * Journeyの開始・段階・復帰先は別々の集合に平坦化しない。
 * @responsibility 同じ段階の別場面、成果の取り違え、他の流れへの復帰を検出する。
 * @trace RCM-UT-002
 * @precondition 採用された流れ・成果と分析の合成例。
 * @stimulus 一つの対応だけを壊して検査する。
 * @observation IAの局所診断。
 * @oracle 正常例だけが一致し、未採用・不足・重複は一致しない。
 * @cleanup N/A: メモリ内。
 * @boundary RCM-UT-002=N/A: 取得済みモデル。
 */
test("UX別IA分析は開始場面と段階、成果、別の流れへの復帰を照合する", () => {
  const identity = "UX-000001";
  const base = parseUxJourneyDefinition(
    { path: "ux_definition.md", content: "" },
    identity,
  ).result;
  const journey = {
    ...base,
    decisionState: "採用" as const,
    starts: [
      { situation: "確認", stepId: "K002" },
      { situation: "再開", stepId: "K002" },
    ],
    steps: [
      { id: "K001", definitionIds: ["UC-000001", "UC-000002"] },
      { id: "K002", definitionIds: [] },
    ],
    destinations: [
      { from: "K001", journeyId: "UX-000002", stepId: "K001" },
      { from: "K002", journeyId: "UX-000002", stepId: "K001" },
    ],
  };
  const valid = `# IA分析: 進行の確認

成果物種別: IA分析
分析対象: [UX-000001](../../../02_UX/Definitions/UX-000001/ux_definition.md)

---

## 各段階での情報の利用と変化

| 利用場面 | 開始段階 | 開始時に確かめる情報 |
|---|---|---|
| 確認 | K002 | 依頼 |
| 再開 | K002 | 元の依頼 |

| 段階 | 必要な情報 | 情報型 | 発生元・変化 | UC-ID |
|---|---|---|---|---|
| K001 | 依頼 | [IA-000179](../../02_Information_Model.md#object-179) | 本人が指定 | UC-000001<br>UC-000002 |
| K002 | 受付 | [IA-000179](../../02_Information_Model.md#object-179) | 受付済み | — |

---

## 情報の引き継ぎと連続性

元の依頼を確認する。

---

## 分岐・中断・復帰時の情報

| 対象分岐 | 保持する情報 | 再確認する情報 | 欠落時の誤認 |
|---|---|---|---|
| K001→UX-000002/K001 | 依頼 | 受付 | 再依頼 |
| K002→UX-000002/K001 | 依頼 | 結果 | 誤帰属 |

---

## 情報設計への反映

| 分析対象 | 反映先 | 処置 | 理由・検証意図 |
|---|---|---|---|
| K001・K002 | [IA-000179](../../02_Information_Model.md#object-179) | 利用 | 同一性を確認 |
| 受付 | [LIF-000001/K001](../../03_Information_Lifecycle.md#lif-000001-k001) | 利用 | 受付済みか |
| 結果 | REL（未採番） | 新設案 | 依頼に戻れるか |

| 未解決事項 | 処置状況 | 判断者・戻り先 | 影響・再開条件 |
|---|---|---|---|
| 受付の追跡 | 検討中 | IA担当・関係図 | 対応を確かめるまで保留 |

---

## Checklist

- [x] 同じIDのUX定義と各段階が参照するUC定義を確認した
- [x] すべての利用場面と直接開始の前提を確認した
- [x] 全段階の情報型と成果の対応を確認した
- [x] 情報の発生元、更新主体、状態の変化を確認した
- [x] 担当・接点を替えても同じ対象と版を見分けられる
- [x] 分岐・合流・失敗・取消・中断と終了の条件を確認した
- [x] 別の流れへの引き継ぎと復帰先で必要な情報を照合した
- [x] 反映先・処置と関係図で確かめる問いを示した
- OPEN: 関係図の検討中 — 必要な設計への反映と未決事項の解消を確認した`;
  const lifecycle =
    '<a id="lif-000001"></a>\n\n### LIF-000001：受付\n\n<a id="lif-000001-k001"></a>\n\n#### K001：受付\n\n<a id="lif-000001-k002"></a>\n\n#### K002：結果';
  const check = (content: string, adopted = true, lif = lifecycle) =>
    inspectIaConsistency({
      kind: "ia_input_analysis",
      designSources: {
        IA: '<a id="object-179"></a>\n\n#### IA-000179：依頼',
        LIF: lif,
        REL: "",
      },
      identity,
      source: { content, path: "ia_analysis.md" },
      journey: adopted ? journey : base,
      outcomes: new Set(["UC-000001", "UC-000002"]),
      journeys: new Map([
        ["UX-000002", { ...journey, expectedIdentity: "UX-000002" }],
      ]),
    });
  assert.deepEqual(check(valid), []);
  assert.equal(check(valid, false).length, 1);
  const planOnly = valid.replace(
    /\| 未解決事項 \|[\s\S]*?\n\n/u,
    "未解決事項：なし\n\n",
  );
  assert.deepEqual(check(planOnly), []);
  assert.equal(
    check(planOnly.replace("OPEN: 関係図の検討中 — ", "[x] ")).length,
    1,
  );
  assert.equal(
    check(
      valid,
      true,
      lifecycle
        .replace("#### K001", "#### K003")
        .replace("#### K002", "#### K001")
        .replace("#### K003", "#### K002"),
    ).length,
    1,
  );
  for (const [before, after] of [
    ["再開 |", "確認 |"],
    ["K001 | 依頼 | [IA", "K002 | 依頼 | [IA"],
    ["<br>UC-000002", ""],
    ["K002→", "K003→"],
    ["K002→", "K001→"],
    ["K001・K002 | [IA-000179]", "K001・K002 | [IA-000178]"],
    ["K001・K002", "K001"],
    ["K001・K002", "K001・K002・K999"],
    ["| 利用 |", "| 未定 |"],
    ["| 利用 |", "| - |"],
    ["object-179", "object-178"],
    ["LIF-000001/K001", "LIF-000001/K002"],
    ["REL（未採番） | 新設案", "REL（不要） | 不要"],
    ["OPEN: 関係図の検討中 — ", "[x] "],
    ["IA担当・関係図", ""],
    ["UX-000002/K001", "UX-000002/K002"],
    ["UX-000001]", "UX-000002]"],
    ["- [x]", "- [ ]"],
  ] as const)
    assert.equal(check(valid.replace(before, after)).length, 1, before);
});

/**
 * IA文書の内容と六種類のChecklist受付を検証する。
 * @responsibility 種別・方式・出典・部分本文と旧構文の失敗理由を保持する。
 * @trace RCM-UT-002
 * @precondition 六種類・両方式と正常／異常の合成本文。
 * @stimulus 原文と明示した条件を文書受付へ渡す。
 * @observation 原文・表・Checklist節・期待列・失敗理由を取得する。
 * @oracle 旧構文検査と一致し、期待列と原文を別受付と共有しない。
 * @cleanup N/A: 同期的な局所値のみ。
 * @boundary 原文からIA内容モデルとChecklist条件。
 */
test("IA六種類のChecklistは内容・出典と検査結果を保持する", () => {
  for (const kind of [
    "index",
    "object_relation",
    "structure_navigation",
    "state_visibility",
    "analysis",
    "definition",
  ] as const) {
    for (const mode of ["template", "evaluated"] as const) {
      const request = { kind, mode };
      const first = parseDocumentFixture(
        { path: "ia.md", content: "" },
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
        const parsed = parseDocumentFixture(
          { path: "ia.md", content },
          request,
        );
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
      const source = { path: "ia.md", content: body };
      const valid = parseDocumentFixture(source, request);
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
        parseDocumentFixture(
          { path: "ia.md", content: body },
          request,
        ).checklistContract.expectedItems.includes("only-first"),
        false,
      );
    }
  }
  assert.throws(
    () => iaChecklistItems("unknown" as never),
    /unknown_ia_checklist_kind/u,
  );
  assert.throws(
    () =>
      parseDocumentFixture({ path: "ia.md", content: "" }, {
        kind: "index",
        mode: "unknown",
      } as never),
    /unknown_ia_checklist_mode/u,
  );
});

/**
 * IA入口の重複を列に保持して、関係閉包で拒否する。
 * @responsibility 入口の登録集合だけで重複が消えたと扱わないことを確認する。
 * @trace RCM-UT-002
 * @precondition 同じ関係を二行持つ合成入口を使う。
 * @stimulus 入口解析と関係照合を呼ぶ。
 * @observation ID集合、関係列と中立Issueを取得する。
 * @oracle 登録集合は一IDでも関係列は二件を保持し、重複関係を拒否する。
 * @cleanup N/A: 局所モデルだけを使う。
 * @boundary RCM-UT-002=N/A: 同期的なモデル検査。
 */
test("IA入口は重複関係を保持し、現在の段階で閉包を判定する", () => {
  const row =
    "| [IA-000001](Definitions/IA-000001/ia_definition.md) | Project | UC-000001 |";
  const index = parseIaIndex({
    path: "ia.md",
    content: `${row}\n${row}`,
  }).result;
  assert.deepEqual([...index.ids], ["IA-000001"]);
  assert.deepEqual(index.pairs, ["UC-000001|IA-000001", "UC-000001|IA-000001"]);
  assert.deepEqual(
    inspectIaConsistency({
      kind: "ia_index_coverage",
      index: index,
      actualIds: new Set(["IA-000001"]),
      sourcePath: "ia.md",
    }),
    [],
  );
  const issues = inspectIaConsistency({
    kind: "ia_relations",
    index: index,
    analyses: [
      {
        ...parseIaAnalysis({ path: "analysis.md", content: "" }, "UC-000001")
          .result,
        objects: new Set(),
        objectIdentities: new Map(),
        pairs: ["UC-000001|IA-000001"],
        mappingKeys: [],
      },
    ],
    definitions: [
      {
        ...parseIaDefinition(
          { path: "definition.md", content: "" },
          "IA-000001",
        ).result,
        pairs: ["UC-000001|IA-000001"],
        mappingKeys: [],
      },
    ],
    sourcePath: "ia.md",
  });
  assert.deepEqual(
    issues.map((issue) => issue.kind),
    ["artifact.ia.analysis-definition-closure-mismatch"],
  );
  assert.equal(
    inspectIaConsistency({
      kind: "ia_index_coverage",
      index: index,
      actualIds: new Set(),
      sourcePath: "ia.md",
    }).length,
    1,
  );
  assert.equal(
    inspectIaConsistency({
      kind: "ia_analysis_coverage",
      expectedIds: new Set(["UC-000001"]),
      actualIds: new Set(),
      sourcePath: "ia.md",
    }).length,
    1,
  );
});

/**
 * 不正なIA本文でも抽出できたObjectと対応関係を後続へ渡す。
 * @responsibility 不正をnullへ畳まず、現在の解析・定義対応列を保持する。
 * @trace RCM-UT-002
 * @precondition 必須節が不足するが、Object・対応表・情報源を持つ本文を使う。
 * @stimulus 分析検査、定義検査、関係照合を順に呼ぶ。
 * @observation 各本文のIssueとObject・Identity・対応列を取得する。
 * @oracle 本文不正のIssueを返す一方で、取得可能な対応関係は維持する。
 * @cleanup N/A: 局所モデルだけを使う。
 * @boundary RCM-UT-002=N/A: 同期的なモデル検査。
 */
test("IA本文不正でもObjectとIdentity／Relationを後続へ保持する", () => {
  const analysis = parseIaAnalysis(
    {
      path: "analysis.md",
      content: `
| 情報Object | 利用者にとっての意味 | 同一性と関係の基準 |
| --- | --- | --- |
| Project | 対象 | Project ID |
| 接続先 | 分析Object | Canonical Object | 処置 | 判断理由 |
| --- | --- | --- | --- | --- |
| IA-000001 | Project | Project | Same | 同じ対象 |
## 5. IA処置
[IA-000001](../../Definitions/IA-000001/ia_definition.md)
`,
    },
    "UC-000001",
  );
  assert.equal(analysis.issues.length, 1);
  assert.equal(analysis.status, "partial");
  assert.equal(analysis.result.expectedIdentity, "UC-000001");
  assert.equal(analysis.result.disposition.length, 1);
  assert.equal(Object.hasOwn(analysis.result, "issues"), false);
  assert.deepEqual([...analysis.result.objects], ["Project"]);
  assert.equal(analysis.result.objectIdentities.get("Project"), "Project ID");
  assert.deepEqual(analysis.result.pairs, ["UC-000001|IA-000001"]);
  const definition = parseIaDefinition(
    {
      path: "definition.md",
      content: `
| 対象 | 利用者にとっての意味 | 識別・関係 |
| --- | --- | --- |
| Project（補足） | 対象 | Project ID |
| Source Analysis Object | Canonical Object | 処置 | 判断理由 |
| --- | --- | --- | --- |
| UC-000001: Project | Project | Same | 同じ対象 |
## 情報源
[UC-000001のIA分析](../../Analysis/UC-000001/ia_analysis.md)
`,
    },
    "IA-000001",
  );
  assert.equal(definition.issues.length, 1);
  assert.equal(definition.result.expectedIdentity, "IA-000001");
  assert.equal(definition.result.inputs.length, 1);
  assert.equal(Object.hasOwn(definition.result, "issues"), false);
  assert.deepEqual(definition.result.pairs, analysis.result.pairs);
  assert.deepEqual(definition.result.mappingKeys, analysis.result.mappingKeys);
  const index = parseIaIndex({
    path: "ia.md",
    content:
      "| [IA-000001](Definitions/IA-000001/ia_definition.md) | Project | UC-000001 |",
  }).result;
  assert.deepEqual(
    inspectIaConsistency({
      kind: "ia_relations",
      index: index,
      analyses: [analysis.result],
      definitions: [definition.result],
      sourcePath: "ia.md",
    }),
    [],
  );
  assert.deepEqual(
    inspectIaConsistency({
      kind: "ia_relations",
      index: index,
      analyses: [
        {
          ...analysis.result,
          mappingKeys: [
            ...analysis.result.mappingKeys,
            ...analysis.result.mappingKeys,
          ],
        },
      ],
      definitions: [definition.result],
      sourcePath: "ia.md",
    }).map((issue) => issue.kind),
    ["artifact.ia.object-mapping-closure-mismatch"],
  );
});

/**
 * 横断投影は専用節内のIA関係だけを数える。
 * @responsibility 重複節・重複行・節外の関係を成立根拠にしないことを確認する。
 * @trace RCM-UT-002
 * @precondition 一ID集合と正負の投影本文を用意する。
 * @stimulus 横断投影検査を呼ぶ。
 * @observation 中立Issueの数と位置を取得する。
 * @oracle 正しい専用節の一回投影だけを受理する。
 * @cleanup N/A: 文字列だけを使う。
 * @boundary RCM-UT-002=N/A: 同期的な本文検査。
 */
test("IA横断投影は専用節・順序・重複の既存条件を保つ", () => {
  const link = "[IA-000001](Definitions/IA-000001/ia_definition.md)";
  const ids = new Set(["IA-000001"]);
  assert.deepEqual(
    inspectIaConsistency({
      kind: "ia_projection",
      projection: parseIaObjectRelation({
        path: "cross.md",
        content: `## 4. IA定義への適用\n${link}`,
      }).result.projection,
      actualIds: ids,
    }),
    [],
  );
  for (const content of [
    link,
    `## 4. IA定義への適用\n${link}\n${link}`,
    `## 4. IA定義への適用\n${link}\n## 4. IA定義への適用\n${link}`,
  ]) {
    const issues = inspectIaConsistency({
      kind: "ia_projection",
      projection: parseIaObjectRelation({ path: "cross.md", content }).result
        .projection,
      actualIds: ids,
    });
    assert.equal(issues.length, 1);
    assert.equal(issues[0]?.location.path, "cross.md");
  }
});

/**
 * IA定義の局所成立と外部Object・Identity照合を分離する。
 * @responsibility 併存不備を一件に統合し、Map後勝ちと対応列の閉包を維持する。
 * @trace RCM-UT-002
 * @precondition 完全な合成定義とObjectを保持する合成分析を使う。
 * @stimulus Parse後に実分析MapとのSemantic比較を行う。
 * @observation 局所状態・Issue件数・details・後勝ちと閉包を確認する。
 * @oracle 未取得Object・異なるIdentityを成立へ数えず局所診断と重複しない。
 * @cleanup N/A: 外部資源なし。
 * @boundary RCM-UT-002=N/A: 同期モデル比較。
 */
test("IA定義は外部不成立と局所診断を一件へ統合する", () => {
  const expected = parseIaDefinition(
    { path: "definition.md", content: "" },
    "IA-000001",
    { mode: "template" },
  ).result.checklistContract.expectedItems;
  const content = [
    "成果物種別: IA定義",
    "## 意味と利用者成果",
    "## 対象・識別・関係",
    "### 分析ObjectからCanonical Objectへの対応",
    "### Identity／Relationの変換",
    "## 状態・可視性・時間的な意味",
    "## 情報の優先度・まとまり・見つけ方・責任",
    "### 責任と判断権限",
    "| 入力UC | 情報を作成・更新・提供する責任 | 意味・状態・次の行動を決める権限 |",
    "ここで示す主体は、情報契約上必要な機能責任を表し、特定の人物・組織・Componentへの割当を確定しない。",
    "## 失敗・制約・未確認事項",
    "## 検証意図",
    "| 入力UC | 重要場面 | 避ける失敗 | 品質期待 |",
    "| 入力UC | UXから継承する確認事項 | 判断者 | 現在判定 | 未確認時の影響 |",
    "## 補足分析",
    "IA ID: `IA-000001`",
    "| 対象 | 利用者にとっての意味 | 識別・関係 |",
    "| --- | --- | --- |",
    "| Project | 対象 | Project ID |",
    "| Source Analysis Object | Canonical Object | 処置 | 判断理由 |",
    "| --- | --- | --- | --- |",
    "| UC-000001: Project | Project | Same | 同じ対象 |",
    "| Source Analysis Object | AnalysisのIdentity／Relation | Canonical Object | CanonicalのIdentity／Relation | 処置と理由 |",
    "| --- | --- | --- | --- | --- |",
    "| UC-000001: Project | Project ID | Project | Project ID | 同じ意味 |",
    "[O: Project]",
    "## 情報源",
    "[UC-000001のIA分析](../../Analysis/UC-000001/ia_analysis.md)",
    "## 後続工程との関係",
    "| UI（UX＋IAの正式入力） | 仕様 |",
    "| SPEC（UX＋IAの正式入力） | 仕様 |",
    "| Quality Analysis / IA（伴走） | 仕様 |",
    "## Checklist",
    ...expected.map((item) => `- [x] ${item}`),
  ].join("\n");
  const parsed = parseIaDefinition(
    { path: "definition.md", content },
    "IA-000001",
  );
  assert.equal(parsed.status, "complete");
  const body =
    "| 情報Object | 利用者にとっての意味 | 同一性と関係の基準 |\n| --- | --- | --- |\n| Project | 対象 | Project ID |";
  const analysis = parseIaAnalysis(
    { path: "analysis.md", content: body },
    "UC-000001",
  ).result;
  const altered = parseIaAnalysis(
    { path: "analysis.md", content: body.replace("Project ID", "別Identity") },
    "UC-000001",
  ).result;
  const good = new Map([["UC-000001", analysis]]);
  assert.deepEqual(
    inspectIaConsistency({
      kind: "ia_definition",
      definition: parsed,
      analyses: good,
    }),
    [],
  );
  for (const analyses of [
    new Map<string, typeof analysis>(),
    new Map([["UC-000001", altered]]),
    new Map([
      ["UC-000001", analysis],
      ["UC-000001", altered],
    ]),
  ]) {
    const issues = inspectIaConsistency({
      kind: "ia_definition",
      definition: parsed,
      analyses,
    });
    assert.equal(issues.length, 1);
    assert.equal(issues[0]?.reason, "definition-contract-invalid");
    assert.deepEqual(issues[0]?.details, { checklistFailure: null });
    const local = parseIaDefinition(
      { path: "definition.md", content: content.replace("- [x]", "- [ ]") },
      "IA-000001",
    );
    assert.equal(local.issues.length, 1);
    assert.deepEqual(
      inspectIaConsistency({
        kind: "ia_definition",
        definition: local,
        analyses,
      }),
      local.issues,
    );
  }
  assert.deepEqual(
    inspectIaConsistency({
      kind: "ia_definition",
      definition: parsed,
      analyses: new Map([
        ["UC-000001", altered],
        ["UC-000001", analysis],
      ]),
    }),
    [],
  );
  assert.equal(parsed.result.mappingEvidence.length, 1);
  const index = parseIaIndex({
    path: "ia.md",
    content:
      "| [IA-000001](Definitions/IA-000001/ia_definition.md) | Project | UC-000001 |",
  }).result;
  const paired = {
    ...analysis,
    pairs: ["UC-000001|IA-000001"],
    mappingKeys: [parsed.result.mappingKeys[0] as string],
  };
  assert.deepEqual(
    inspectIaConsistency({
      kind: "ia_relations",
      index,
      analyses: [paired],
      definitions: [parsed.result],
      sourcePath: "ia.md",
    }),
    [],
  );
  assert.deepEqual(
    inspectIaConsistency({
      kind: "ia_relations",
      index,
      analyses: [{ ...paired, objects: new Set<string>() }],
      definitions: [parsed.result],
      sourcePath: "ia.md",
    }).map((i) => i.reason),
    ["object-mapping-closure-mismatch"],
  );
});

/**
 * 文書別Parseを共通Checklist反証へ接続する。
 * @responsibility 不変の観点だけを共有し、各呼出しの内容・期待列・状態を独立させる。
 * @trace RCM-UT-002
 * @precondition 固定種別・方式と合成本文。
 * @stimulus 対応する公開Parserを一回呼ぶ。
 * @observation その受付の完成モデルを返す。
 * @oracle 本番に部分受付を復活させず、七／六種類の旧反証を保持する。
 * @cleanup N/A: 同期値処理。
 * @boundary RCM-UT-002=N/A: 同一Process内のParse。
 */
function parseDocumentFixture(
  source: import("../../../src/index.ts").ArtifactSource,
  request: import("../../../src/ia/types.ts").IaChecklistRequest,
) {
  switch (request.kind) {
    case "index":
      return parseIaIndex(source, { mode: request.mode }).result;
    case "object_relation":
      return parseIaObjectRelation(source, { mode: request.mode }).result;
    case "structure_navigation":
      return parseIaStructureNavigation(source, { mode: request.mode }).result;
    case "state_visibility":
      return parseIaStateVisibility(source, { mode: request.mode }).result;
    case "analysis":
      return parseIaAnalysis(source, "UC-XXXXXX", { mode: request.mode })
        .result;
    case "definition":
      return parseIaDefinition(source, "IA-XXXXXX", { mode: request.mode })
        .result;
  }
}

/**
 * 未対応のIA整合種別を正常へ読み替えない。
 * @trace RCM-UT-002
 * @precondition 未定義のkindを用意する。
 * @stimulus 完成した整合比較へ渡す。
 * @observation 拒否理由を確認する。
 * @oracle 固有の例外で拒否する。
 * @cleanup N/A: 同期的な値検査。
 */
test("未対応のIA整合種別は拒否する", () => {
  assert.throws(
    () => inspectIaConsistency({ kind: "unknown" } as never),
    /ia_consistency_kind_invalid/u,
  );
});

/**
 * @responsibility 組・方式・項目・採用範囲・逆引きの混同を拒否する。
 * @trace RCM-UT-002
 * @precondition 同じ組の二方式を採用し、片方のみが関連情報を要求する。
 * @stimulus 主体と方式の交換、未登録項目、重複、索引改変、条件行欠落を試す。
 * @observation 個別定義と台帳の指摘。
 * @oracle 正しい組だけが成立し、別型の同一操作と親の不使用は両立する。
 * @cleanup N/A: メモリ内。
 * @boundary RCM-UT-002=N/A: 合成本文。
 */
test("情報利用索引は方式・主体・状態軸と関連性を同じ場面に保つ", () => {
  const ux = "../02_UX/Definitions/";
  const file = "Definitions/IA-800001/ia_definition.md";
  const reg = "01_Information_Architecture.md";
  const rel = "Definitions/REL-800001/rel_definition.md";
  const head =
    "| CH-ID | UC-ID | 組 | UX-ID・段階 | 操作主体 | 方式 | 対象操作 |";
  const prefix = "| CH-800001 | UC-800001 | A | UX-800001/K001 | ";
  const row =
    prefix + "担当者 | 甲 | 比べる | K001 | 直接利用 | 参照 | 公開分 |";
  const second = row.replace("担当者 | 甲", "運用者 | 乙");
  const full =
    "# IA-800001：記録\n| K001 | 状態 | LIF-800001/K001 | 1 |\n\n## 利用範囲\n\n" +
    head +
    " 項目 | 用途 | 操作種別 | 利用条件 |\n" +
    row +
    "\n" +
    second;
  const ch = ux + "CH-800001/channel_definition.md";
  const base = new Map([
    [ch, "# CH-800001 テスト\n- 状態: 採用"],
    [
      ux + "UC-800001/uc_definition.md",
      "- 状態: 採用\n| 比べる | 提供義務 | A | すべて | CH-800001 | 担当者 | 甲 | 確認 |\n| 比べる | 提供義務 | A | すべて | CH-800001 | 運用者 | 乙 | 確認 |",
    ],
    [
      ux + "UX-800001/ux_definition.md",
      '- 状態: 採用\n<a id="k001"></a>\n| K001 | UC-800001 | CH-800001 | 引継ぎ | 復帰 |',
    ],
    [file, full],
    [
      "Definitions/IA-800002/ia_definition.md",
      full.replace("IA-800001", "IA-800002"),
    ],
    [
      "Definitions/IA-800003/ia_definition.md",
      "# 親\n## 利用範囲\n対象外：集計にのみ使用",
    ],
    [
      "Definitions/LIF-800001/lif_definition.md",
      '<a id="lif-800001-k001"></a>',
    ],
    [
      rel,
      "# 関連性\nUX-800001/K001：UC-800001\nIA-800001\n## 適用する利用経路\n" +
        head +
        " 適用条件 |\n" +
        prefix +
        "担当者 | 甲 | 比べる | 開示範囲内 |",
    ],
    [
      "Definitions/MAP-800001/map_definition.md",
      "IA-800002、LIF-800001、REL-800001",
    ],
  ]);
  const failures: string[] = [];
  const check = (files: Map<string, string>) =>
    projectUsage(files, false, (_, msg) => failures.push(msg));
  const body = check(base);
  assert.equal(failures.length, 1);
  base.set(reg, "# 台帳\n## 情報利用索引\n" + body);
  failures.length = 0;
  assert.equal(check(base), body);
  assert.deepEqual(failures, []);
  assert.match(body, /LIF-800001\/K001/u);
  assert.equal(body.match(/関連性：/gu)?.length, 1);
  assert.match(body, /MAP-800001/u);
  for (const [path, broken] of new Map([
    [reg, ""],
    [ch, "- 状態: 候補"],
    [rel, "# なし"],
  ])) {
    failures.length = 0;
    check(new Map(base).set(path, broken));
    assert.ok(failures.length);
  }
  for (const bad of [
    full.replace("担当者", "運用者"),
    full.replace("甲", "乙"),
    full.replace("K001 | 直接", "K009 | 直接"),
    full + "\n" + row,
    full.replace(row, ""),
    full.replace("直接利用", "許可"),
    "<!-- " + full + " -->",
  ]) {
    failures.length = 0;
    check(new Map(base).set(file, bad));
    assert.ok(failures.length);
  }
  const split = new Map(base);
  split.delete(rel);
  split.delete("Definitions/IA-800002/ia_definition.md");
  const ucPath = ux + "UC-800001/uc_definition.md";
  const uxPath = ux + "UX-800001/ux_definition.md";
  split.set(
    ucPath,
    (base.get(ucPath) ?? "").replace(
      "| 比べる | 提供義務 | A | すべて | CH-800001 | 運用者",
      "| 消す | 提供義務 | A | すべて | CH-800001 | 運用者",
    ),
  );
  split.set(
    uxPath,
    (base.get(uxPath) ?? "").replace("UC-800001 |", "UC-800001 比べる |") +
      '\n<a id="k002"></a>\n| K002 | UC-800001 消す | CH-800001 | 引継ぎ | 復帰 |',
  );
  const qualified = new Map(base);
  const route = "CH-800001/K001";
  qualified.set(
    ch,
    base.get(ch) +
      '\n## 利用区分\n| <a id="ch-800001-k001"></a>K001 | 第一 | 提出 | 本人 | 外部 | 甲 |',
  );
  qualified.set(
    uxPath,
    (base.get(uxPath) ?? "").replace("CH-800001", route + "・CH-800001"),
  );
  for (const path of [
    ucPath,
    file,
    rel,
    "Definitions/IA-800002/ia_definition.md",
  ]) {
    qualified.set(path, (base.get(path) ?? "").replace("CH-800001", route));
  }
  const projected = check(qualified);
  qualified.set(reg, "# 台帳\n## 情報利用索引\n" + projected);
  failures.length = 0;
  check(qualified);
  assert.deepEqual(failures, []);
  assert.equal(projected.match(/<summary>CH-/gu)?.length, 1);
  assert.match(projected, /CH-800001\/K001 ／ UC-800001/u);
  for (const path of [file, rel, ucPath, uxPath, ch]) {
    failures.length = 0;
    check(
      new Map(qualified).set(
        path,
        (qualified.get(path) ?? "").replace(/\/K001|ch-800001-k001/u, ""),
      ),
    );
    assert.ok(failures.length, path);
  }
  const deletion = second
    .replace("K001", "K002")
    .replace("比べる", "消す")
    .replace("参照", "削除");
  const ordered = full.replace(second, deletion);
  split.set(file, ordered);
  split.set(reg, "# 台帳\n## 情報利用索引\n" + check(split));
  failures.length = 0;
  check(split);
  assert.deepEqual(failures, []);
  check(split.set(file, ordered + "\n" + deletion.replace("K002", "K001")));
  assert.match(failures.join("\n"), /未登録の利用場面/u);
});
