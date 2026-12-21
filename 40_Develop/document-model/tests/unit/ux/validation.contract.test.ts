/**
 * UX入口・投影・Journeyの解析を検証する。
 * @packageDocumentation
 * @responsibility 生本文と可視本文の違い、集合化とSection境界を確認する。
 * @trace RCM-UT-002
 * @level UT
 * @scope artifact、ux
 * @boundary RCM-UT-002=N/A: 合成本文の同期解析。
 */

import assert from "node:assert/strict";
import test from "node:test";
import {
  inspectEvaluatedChecklist,
  inspectTemplateChecklist,
} from "../../../src/artifact/checklist.ts";
import {
  inspectUxConsistency,
  parseUxAnalysis,
  parseUxDefinition,
  parseUxDomainUnderstanding,
  parseUxJourneyDefinition,
  parseUxJourneyMap,
  parseUxIndex,
  parseUxPersonas,
  parseUxQualityExpectations,
  parseUxServiceBlueprint,
} from "../../../src/index.ts";
import type { UxFormalInputObservation } from "../../../src/ux/types.ts";
import { uxChecklistItems } from "../../../src/ux/validation.ts";

/**
 * 新書式でも正式入力・条件・利用者成果と利用の流れを失わない。
 * @trace RCM-UT-002
 * @precondition 同一REQ、As-Is、場面、反映先を持つ合成文書。
 * @stimulus 正常文書、条件不足、混在する入力宣言、隠れた節を解析する。
 * @observation 正式入力・関係・条件番号のモデルと局所診断を取得する。
 * @oracle 分析の旧引き渡し表が不要でも、関係・条件の欠落と混在は通さない。
 * @cleanup N/A: 同期的な値処理。
 */
test("UX新書式は条件と利用者成果の対応を保持し、旧引き渡し表を要求しない", () => {
  const path = "02_UX/Analysis/REQ-000001/ux_analysis.md";
  const source = `# 計画を見直す

成果物種別: UX分析

- 分析対象: [REQ-000001 試験用](../../../01_Discovery/Definitions/REQ-000001/requirement.md)

## 誰が、どんな場面で利用するか

- ドメイン理解: [計画](../../../01_Discovery/02_Domain_Understanding.md#planning-and-work)

計画の担当者が、予定を決めるときと見通しを見直すとき。

## それぞれの場面で何が必要か

期限のない場合と未確認の場合は次の判断が違う。
- 要求の条件: K001

## どんな体験を選ぶか

手元で探す場合と、根拠と予定を一緒に確認する場合を比べ、後者を選ぶ。AIは期限を推測しない。
- 要求の条件: K002

## 利用者が得る成果と定義先

- 定義先: \`Same → UC-000001\` — 未確認の情報を根拠と分けて現在地を見る成果が同じ（K001・K002）

- 利用の流れの統合先: [UX-000001：計画を確認する](../../Definitions/UX-000001/ux_definition.md)

## 残っていること

担当者が材料不足を見分けられるか確かめる。

## Checklist

- [x] 対象とする利用者・場面と、含める理由を示した
- [x] 必要な判断・情報・次の行動と、場面に固有の失敗を示した
- [x] 成立条件・制約・反証を、その意味を扱う箇所へ結び付けた
- [x] 有力な案を比べ、選ぶ理由と人・提供側の役割を示した
- [x] 利用者成果ごとに、統合または分割する理由を示した
- [x] 未確認事項・影響・確かめ方を示し、他工程の結論を先取りしていない
`;
  const parsed = parseUxAnalysis({ path, content: source }, "REQ-000001");
  assert.deepEqual(parsed.issues, []);
  for (const declaration of ["* 状態: 採用", "- 状態：候補"]) {
    const body = source.replace(
      "成果物種別: UX分析",
      `成果物種別: UX分析\n${declaration}`,
    );
    assert.ok(
      parseUxAnalysis({ path, content: body }, "REQ-000001").issues.length > 0,
    );
  }
  for (const body of [
    source.replace(
      "../../../01_Discovery/02_Domain_Understanding.md",
      "../../06_Domain_Understanding.md",
    ),
    source.replace(
      "02_Domain_Understanding.md#planning-and-work",
      "02_Domain_Understanding.md",
    ),
  ])
    assert.ok(
      parseUxAnalysis({ path, content: body }, "REQ-000001").issues.some(
        ({ reason }) => reason === "analysis-contract-invalid",
      ),
    );
  assert.deepEqual(parsed.result.conditionIds, new Set(["K001", "K002"]));
  assert.deepEqual(
    parsed.result.requirementRelations,
    new Set(["REQ-000001|UC-000001"]),
  );
  assert.deepEqual(
    parsed.result.journeyRelations,
    new Set(["REQ-000001|UX-000001"]),
  );

  const observation: UxFormalInputObservation = {
    definitionHasContent: true,
    matchingDefinitionOnly: true,
    hasSourceAnalysis: false,
    hasInvalidDiscoveryTarget: false,
    hasInvalidEntity: false,
    hasUnsafeTarget: false,
    requirementConditionIds: new Set(["K001", "K002"]),
  };
  assert.deepEqual(
    inspectUxConsistency({
      kind: "ux_formal_input",
      analysis: parsed.result,
      observation,
    }),
    [],
  );
  for (const [bad, issue] of [
    [
      source.replace("条件: K002", "条件: K003"),
      "artifact.ux.analysis-condition-coverage-mismatch",
    ],
    [
      source
        .replace("- 要求の条件: K002", "<!-- - 要求の条件: K002 -->")
        .replace(
          "## Checklist",
          "## 補足分析\n\n- 要求の条件: K002\n\n## Checklist",
        ),
      "artifact.ux.analysis-condition-coverage-mismatch",
    ],
    [
      source.replace(
        /^- 分析対象: .+$/mu,
        (header) => `${header}\n${header.slice(2)}`,
      ),
      "artifact.ux.requirement-formal-input-invalid",
    ],
  ] as const)
    assert.deepEqual(
      inspectUxConsistency({
        kind: "ux_formal_input",
        analysis: parseUxAnalysis({ path, content: bad }, "REQ-000001").result,
        observation,
      }).map(({ kind }) => kind),
      [issue],
    );
  assert.ok(
    parseUxAnalysis(
      {
        path,
        content: source.replace(
          "## どんな体験を選ぶか",
          "<!--\n## どんな体験を選ぶか\n-->",
        ),
      },
      "REQ-000001",
    ).issues.some(
      ({ kind }) => kind === "artifact.ux.analysis-contract-invalid",
    ),
  );
  assert.ok(
    parseUxAnalysis(
      {
        path,
        content: source.replace("- 利用の流れの統合先:", "- 別名:"),
      },
      "REQ-000001",
    ).issues.some(
      ({ kind }) => kind === "artifact.ux.analysis-relation-invalid",
    ),
  );
  assert.ok(
    parseUxAnalysis(
      {
        path,
        content: source.replace("ux_definition.md)", "another.md)"),
      },
      "REQ-000001",
    ).issues.some(
      ({ kind }) => kind === "artifact.ux.analysis-relation-invalid",
    ),
  );
  const journeyLink =
    "[UX-000001：計画を確認する](../../Definitions/UX-000001/ux_definition.md)";
  for (const example of [`\\${journeyLink}`, `\`${journeyLink}\``]) {
    const result = parseUxAnalysis(
      { path, content: source.replace(journeyLink, example) },
      "REQ-000001",
    );
    assert.deepEqual([...result.result.journeyRelations], []);
    assert.ok(
      result.issues.some(
        ({ reason }) => reason === "analysis-relation-invalid",
      ),
    );
  }
  assert.deepEqual(
    [
      ...parseUxAnalysis(
        {
          path,
          content: source.replace(
            journeyLink,
            "[UX-000001：記録 (当日)、確認する](../../Definitions/UX-000001/ux_definition.md)",
          ),
        },
        "REQ-000001",
      ).result.journeyRelations,
    ],
    ["REQ-000001|UX-000001"],
  );
  for (const value of [
    journeyLink.replace("Definitions/UX-000001", "Definitions/UX-000002"),
    `${journeyLink}、${journeyLink}`,
    "[計画を確認する](../../03_Journey_Map.md#計画を確認する)",
  ]) {
    assert.ok(
      parseUxAnalysis(
        { path, content: source.replace(journeyLink, value) },
        "REQ-000001",
      ).issues.some((issue) => issue.reason === "analysis-relation-invalid"),
    );
  }
});

/**
 * 共通分析の完成文書と空のひな型を区別する。
 * @trace RCM-UT-002
 * @oracle 見出しと評価済みChecklistが揃っていても、不可視の説明だけでは受理しない。
 */
test("UXの共通分析の空節を完成文書として受理しない", () => {
  const path = "01_Discovery/02_Domain_Understanding.md";
  const expected = parseUxDomainUnderstanding({ path, content: "" }).result
    .checklistContract.expectedItems;
  const headings = [
    "対象となる世界",
    "ドメイン全体像",
    "関係者と役割",
    "領域ごとの概念と関係",
    "根拠と未確認事項",
  ];
  const document = (body: string) =>
    "# ドメイン理解\n\n承認者: テスト\n工程規則: [Discovery](../21_Discovery.md#domain-understanding)\n\n" +
    headings.map((heading) => `## ${heading}\n\n${body}\n`).join("\n") +
    "\n## Checklist\n\n" +
    expected.map((item) => `- [x] ${item}`).join("\n");
  for (const body of [
    "利用者が扱う仕事の事実を記す。",
    "\x60\x60\x60text\n作業 → 確認\n\x60\x60\x60",
  ])
    assert.deepEqual(
      parseUxDomainUnderstanding({ path, content: document(body) }).issues,
      [],
    );
  for (const body of ["<!-- 説明用 -->", "### 小見出しだけ"])
    assert.deepEqual(
      parseUxDomainUnderstanding({
        path,
        content: document(body),
      }).issues.map(({ kind }) => kind),
      ["artifact.ux.domain-understanding-contract-invalid"],
    );
});

/**
 * UXの分析と定義の被覆をそれぞれの期待集合から確認する。
 * @responsibility 採用REQとUC台帳IDを混同せず、旧集合条件と非変更を維持する。
 * @trace RCM-UT-002
 * @precondition 不足・余分・同数差替え・空の観測集合を用意する。
 * @stimulus 既存UX比較入口の二つの被覆を呼ぶ。
 * @observation Issueの理由・位置と元集合を確認する。
 * @oracle 観測集合を解析成功数で補完せず、一件の不一致または空列を返す。
 * @cleanup N/A: 同期値比較のみ。
 * @boundary RCM-UT-002=N/A: 外部I/Oなし。
 */
test("UX分析と定義の被覆は期待集合のOwnerと空集合条件を維持する", () => {
  const base = parseUxIndex({ path: "ux.md", content: "" }).result;
  for (const [expected, actual, mismatch] of [
    [[], [], false],
    [["1"], ["1"], false],
    [["1"], [], true],
    [[], ["1"], true],
    [["1"], ["2"], true],
    [["1"], ["1", "2"], true],
  ] as const) {
    const expectedIds = new Set<string>(expected);
    const actualIds = new Set<string>(actual);
    const analysisIssues = inspectUxConsistency({
      kind: "ux_analysis_coverage",
      index: { ...base, ids: new Set(["not-the-expected-requirements"]) },
      expectedRequirementIds: expectedIds,
      actualRequirementIds: actualIds,
    });
    const definitionIssues = inspectUxConsistency({
      kind: "ux_definition_coverage",
      index: { ...base, ids: expectedIds },
      actualIds,
    });
    for (const [issues, reason] of [
      [analysisIssues, "analysis-coverage-mismatch"],
      [definitionIssues, "definition-coverage-mismatch"],
    ] as const)
      assert.deepEqual(
        issues,
        mismatch
          ? [
              {
                kind: `artifact.ux.${reason}`,
                targetIdentity: "ux.md",
                location: { path: "ux.md" },
                reason,
                details: {},
              },
            ]
          : [],
      );
    assert.deepEqual([...expectedIds], expected);
    assert.deepEqual([...actualIds], actual);
  }
});

/**
 * UX文書の内容と成果物別のChecklist受付を検証する。
 * @responsibility 種別・方式・出典・部分本文と旧構文の失敗理由を保持する。
 * @trace RCM-UT-002
 * @precondition 九種類・両方式と正常／異常の合成本文。
 * @stimulus 原文と明示した条件を文書受付へ渡す。
 * @observation 原文・表・Checklist節・期待列・失敗理由を取得する。
 * @oracle 旧構文検査と一致し、期待列と原文を別受付と共有しない。
 * @cleanup N/A: 同期的な局所値のみ。
 * @boundary 原文からUX内容モデルとChecklist条件。
 */
test("UC成果物のChecklistは内容・出典と検査結果を保持する", () => {
  for (const kind of [
    "index",
    "personas",
    "journey_map",
    "journey_definition",
    "service_blueprint",
    "quality_expectations",
    "domain_understanding",
    "analysis",
    "definition",
  ] as const) {
    for (const mode of ["template", "evaluated"] as const) {
      const request = { kind, mode };
      const first = parseDocumentFixture(
        { path: "ux.md", content: "" },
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
          { path: "ux.md", content },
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
      const source = { path: "ux.md", content: body };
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
          { path: "ux.md", content: body },
          request,
        ).checklistContract.expectedItems.includes("only-first"),
        false,
      );
    }
  }
  assert.throws(
    () => uxChecklistItems("unknown" as never),
    /unknown_ux_checklist_kind/u,
  );
  assert.throws(
    () =>
      parseDocumentFixture({ path: "ux.md", content: "" }, {
        kind: "index",
        mode: "unknown",
      } as never),
    /unknown_ux_checklist_mode/u,
  );
});

/**
 * 生入口のIDとREQ関係を集合化する。
 * @responsibility コメントの非除去と同じ関係のSet化を確認する。
 * @trace RCM-UT-002
 * @precondition 重複するUX行をコメント内に置く。
 * @stimulus UX入口を解析する。
 * @observation ID集合と要求関係集合を取得する。
 * @oracle 生本文のIDを保持し、同じ関係は一件となる。
 * @cleanup N/A: 局所文字列だけを使う。
 * @boundary RCM-UT-002=N/A: 同期解析。
 */
test("UX入口は生本文の二集合を維持する", () => {
  const row =
    "| [UC-000001](Definitions/UC-000001/uc_definition.md) | REQ-000001 REQ-000002 |";
  const model = parseUxIndex({
    path: "ux.md",
    content: `<!--\n${row}\n${row}\n-->`,
  }).result;
  assert.deepEqual([...model.ids], ["UC-000001"]);
  assert.equal(model.entries.length, 2);
  assert.equal(model.entries[0]?.source.location.line, 2);
  assert.equal(model.source.path, "ux.md");
  assert.deepEqual(
    [...model.requirementRelations],
    ["REQ-000001|UC-000001", "REQ-000002|UC-000001"],
  );
});

/**
 * 四列のUC台帳では要求ID列だけを対応に使う。
 * @responsibility 台帳の外と可視でない行を除き、リンク付きUC IDを新規定義へ変えない。
 * @trace RCM-UT-002
 * @precondition タイトルにも別の要求IDがある台帳と、台帳外の行を用意する。
 * @stimulus 正常な台帳と列名を壊した台帳を解析する。
 * @observation UC ID、要求との対応、定義出現、行位置を取得する。
 * @oracle 正常な台帳は第4列の2要求だけを取り出し、不正な台帳は別書式として読まない。
 * @cleanup N/A: 局所文字列だけを使う。
 * @boundary RCM-UT-002=N/A: 同期解析。
 */
test("UC台帳は可視の四列表の要求ID列だけを読む", () => {
  const content = [
    "## UC台帳",
    "",
    "<!--",
    "| UC ID | タイトル | 状態 | 要求ID |",
    "| --- | --- | --- | --- |",
    "| [UC-000004](four.md) | 隠れた行 | 採用 | REQ-000004 |",
    "-->",
    "",
    "| UC ID | タイトル | 状態 | 要求ID |",
    "| --- | --- | --- | --- |",
    "| [UC-000001](one.md) | REQ-000009を含む体験 | 採用 | [REQ-000001](req-one.md)、[REQ-000002](req-two.md) |",
    "",
    "## 別の表",
    "",
    "| [UC-000003](three.md) | REQ-000003 |",
  ].join("\n");
  const path = "02_UX/01_User_Experience.md";
  const model = parseUxIndex({ path, content }).result;
  assert.deepEqual([...model.ids], ["UC-000001"]);
  assert.deepEqual(
    [...model.requirementRelations],
    ["REQ-000001|UC-000001", "REQ-000002|UC-000001"],
  );
  assert.equal(model.identityDefinitions.size, 0);
  assert.equal(model.entries[0]?.source.location.line, 11);
  const longer = parseUxIndex({
    path,
    content: content.replace("UC-000001", "UC-0000010"),
  }).result;
  assert.equal(longer.ids.size, 0);
  for (const invalid of [
    content.replace("(one.md)", "(one.md)・[UC-000002](two.md)"),
    content.replace("## UC台帳", "## UC台帳\n  ## 例示"),
  ]) {
    assert.equal(parseUxIndex({ path, content: invalid }).result.ids.size, 0);
  }

  const malformed = parseUxIndex({
    path,
    content: content.replaceAll("| 要求ID |", "| 注記 |"),
  }).result;
  assert.equal(malformed.ids.size, 0);
  assert.equal(malformed.requirementRelations.size, 0);
});

/**
 * 正式入力の六観測事実と本文条件を個別に確認する。
 * @responsibility Header・期待リンク・生本文禁止と各観測拒否を維持する。
 * @trace RCM-UT-002
 * @precondition 正常Headerと六つの正常観測事実を用意する。
 * @stimulus 各事実または本文条件を一つずつ壊して検査する。
 * @observation 正式入力Issue列を取得する。
 * @oracle 正常だけを受理し、各単独不正と併存不正を同じ一Issueへする。
 * @cleanup N/A: 局所値だけを使う。
 * @boundary RCM-UT-002=N/A: 同期本文検査。
 */
test("UX正式入力は六観測事実と本文条件を維持する", () => {
  const content =
    "- 分析対象: [REQ-000001 要求](../../../01_Discovery/Definitions/REQ-000001/requirement.md)";
  const observation: UxFormalInputObservation = {
    definitionHasContent: true,
    matchingDefinitionOnly: true,
    hasSourceAnalysis: false,
    hasInvalidDiscoveryTarget: false,
    hasInvalidEntity: false,
    hasUnsafeTarget: false,
  };
  assert.deepEqual(
    inspectUxConsistency({
      kind: "ux_formal_input",
      analysis: parseUxAnalysis({ path: "analysis.md", content }, "REQ-000001")
        .result,
      observation: observation,
    }),
    [],
  );
  for (const key of Object.keys(
    observation,
  ) as (keyof UxFormalInputObservation)[]) {
    const issues = inspectUxConsistency({
      kind: "ux_formal_input",
      analysis: parseUxAnalysis({ path: "analysis.md", content }, "REQ-000001")
        .result,
      observation: { ...observation, [key]: !observation[key] },
    });
    assert.deepEqual(
      issues.map((issue) => issue.kind),
      ["artifact.ux.requirement-formal-input-invalid"],
    );
  }
  for (const body of [
    "",
    `${content}\n${content}`,
    content.replace("REQ-000001", "REQ-000002"),
    `<!--\n${content}\n-->`,
    `\u0060\u0060\u0060text\n${content}\n\u0060\u0060\u0060`,
    `${content}\n判断根拠: forbidden`,
    `${content}\n\u0060\u0060\u0060text\n探索元: forbidden\n\u0060\u0060\u0060`,
  ])
    assert.deepEqual(
      inspectUxConsistency({
        kind: "ux_formal_input",
        analysis: parseUxAnalysis(
          { path: "analysis.md", content: body },
          "REQ-000001",
        ).result,
        observation: observation,
      }).map((issue) => issue.kind),
      ["artifact.ux.requirement-formal-input-invalid"],
    );
});

/**
 * UXとJourneyで異なる非空条件を維持する。
 * @responsibility UXはID、Journeyは関係集合に対する非空判定と診断順を確認する。
 * @trace RCM-UT-002
 * @precondition 同一関係と空関係の入力を用意する。
 * @stimulus 関係閉包を検査する。
 * @observation Issue分類と位置を取得する。
 * @oracle 定義・マップがないとき、二違反はUX→Journeyの順で元Pathへ返す。
 * @cleanup N/A: 外部資源を作らない。
 * @boundary RCM-UT-002=N/A: 同期集合検査。
 */
test("UX閉包は用途ごとの非空条件とIssue順を維持する", () => {
  const request = {
    uxIndexPath: "ux.md",
    journeyMapPath: "journey.md",
    index: {
      ...parseUxIndex({ path: "ux.md", content: "" }).result,
      ids: new Set(["UC-000001"]),
      requirementRelations: new Set<string>(),
    },
    analyses: [relationAnalysisFixture([], ["REQ-000001|UX-000001"])],
    outcomes: [],
    journeys: [],
    journeyMap: null,
  };
  const issues = inspectUxConsistency({
    kind: "ux_relations",
    ...{
      ...request,
      index: { ...request.index, ids: new Set<string>() },
      journeyMap: null,
      analyses: [],
    },
  });
  assert.deepEqual(
    issues.map((issue) => [issue.kind, issue.location.path]),
    [
      ["artifact.ux.outcome-relation-closure-mismatch", "ux.md"],
      ["artifact.ux.journey-relation-closure-mismatch", "journey.md"],
    ],
  );
  for (const relations of [
    new Set(["REQ-000001|UC-000001"]),
    new Set(["REQ-000002|UC-000001"]),
  ]) {
    assert.equal(
      inspectUxConsistency({
        kind: "ux_relations",
        ...{
          ...request,
          index: { ...request.index, requirementRelations: relations },
        },
      })[0]?.kind,
      "artifact.ux.outcome-relation-closure-mismatch",
    );
    assert.equal(
      inspectUxConsistency({
        kind: "ux_relations",
        ...{
          ...request,
          analyses: [
            relationAnalysisFixture([...relations], ["REQ-000001|UX-000001"]),
          ],
        },
      })[0]?.kind,
      "artifact.ux.outcome-relation-closure-mismatch",
    );
  }
  assert.equal(
    inspectUxConsistency({
      kind: "ux_relations",
      ...{
        ...request,
        analyses: [relationAnalysisFixture([], ["REQ-000002|UX-000001"])],
      },
    })[0]?.kind,
    "artifact.ux.journey-relation-closure-mismatch",
  );
});

/**
 * New関係を持つ正常なUX分析本文を合成する。
 * @responsibility 六段階の本文・責任表・引渡しと末尾Checklistを用意する。
 * @trace RCM-UT-002
 * @input N/A: 固定合成値を使う。
 * @stimulus 固定行列を結合して正常なUX分析本文を生成する。
 * @observation 呼出し元の検査試験が生成本文をDomainへ渡す。
 * @oracle 四章・New関係・末尾Checklistを満たす本文となる。
 * @cleanup N/A: 局所文字列だけを生成する。
 * @returns 現行条件を満たす合成分析本文。
 * @precondition N/A: 外部入力を使わない。
 * @postcondition 本番文書やFilesystemを参照しない。
 * @effect N/A: 局所文字列を構築する。
 * @failure 通常の文字列構築例外を伝播する。
 * @invariant Checklistは末尾に置く。
 * @boundary RCM-UT-002=N/A: 合成値だけを使う同期処理。
 * @security 実Repository・認証情報を使わない。
 * @concurrency N/A: 共有状態を持たない。
 */
function analysisFixture(): string {
  return "# 計画を見直す\n\n成果物種別: UX分析\n\n- 分析対象: [REQ-000001 試験用](../../../01_Discovery/Definitions/REQ-000001/requirement.md)\n\n## 誰が、どんな場面で利用するか\n\n- ドメイン理解: [計画](../../../01_Discovery/02_Domain_Understanding.md#planning-and-work)\n\n計画の担当者が、予定を決めるときと見通しを見直すとき。\n\n## それぞれの場面で何が必要か\n\n期限のない場合と未確認の場合は次の判断が違う。\n- 要求の条件: K001\n\n## どんな体験を選ぶか\n\n手元で探す場合と、根拠と予定を一緒に確認する場合を比べ、後者を選ぶ。AIは期限を推測しない。\n- 要求の条件: K002\n\n## 利用者が得る成果と定義先\n\n- 定義先: `New → UC-000001` — 未確認の情報を根拠と分けて現在地を見る成果が同じ（K001・K002）\n\n- 利用の流れの統合先: [UX-000001：Start](../../Definitions/UX-000001/ux_definition.md)\n\n## 残っていること\n\n担当者が材料不足を見分けられるか確かめる。\n\n## Checklist\n\n- [x] 対象とする利用者・場面と、含める理由を示した\n- [x] 必要な判断・情報・次の行動と、場面に固有の失敗を示した\n- [x] 成立条件・制約・反証を、その意味を扱う箇所へ結び付けた\n- [x] 有力な案を比べ、選ぶ理由と人・提供側の役割を示した\n- [x] 利用者成果ごとに、統合または分割する理由を示した\n- [x] 未確認事項・影響・確かめ方を示し、他工程の結論を先取りしていない\n";
}

/**
 * 分析の正常処置と入口リンク数を確認する。
 * @responsibility New／Same／保留／Not Applicableと台帳0／1／2件を確認する。
 * @trace RCM-UT-002
 * @precondition 正常な合成分析本文を用意する。
 * @stimulus 処置と台帳リンク数を変えて検査する。
 * @observation 関係集合とIssue列を取得する。
 * @oracle 各正常処置を受理しリンク数不一致だけを構造Issueとする。
 * @cleanup N/A: 外部資源を作成しない。
 * @boundary RCM-UT-002=N/A: 同期的な本文検査。
 */
test("UX分析は処置と台帳リンクの受理条件を維持する", () => {
  const content = analysisFixture();
  const model = parseAnalysisFixture(
    { path: "analysis.md", content },
    "REQ-000001",
    1,
  );
  assert.equal(model.result.source.content, content);
  assert.equal(model.result.expectedIdentity, "REQ-000001");
  assert.equal(model.result.usersAndSituations.length, 1);
  assert.equal(Object.hasOwn(model.result, "issues"), false);
  assert.deepEqual(model.issues, []);
  assert.deepEqual(
    [...model.result.requirementRelations],
    ["REQ-000001|UC-000001"],
  );
  assert.deepEqual(
    [...model.result.journeyRelations],
    ["REQ-000001|UX-000001"],
  );
  for (const count of [0, 2])
    assert.deepEqual(
      parseAnalysisFixture(
        { path: "analysis.md", content },
        "REQ-000001",
        count,
      ).issues.map((issue) => issue.kind),
      ["artifact.ux.analysis-contract-invalid"],
    );
  for (const disposition of ["Same → UC-000001", "保留", "Not Applicable"]) {
    assert.deepEqual(
      parseAnalysisFixture(
        {
          path: "analysis.md",
          content: content.replace("New → UC-000001", disposition),
        },
        "REQ-000001",
        1,
      ).issues,
      [],
    );
  }
});

/**
 * 四章の関係宣言と本文を、図や表の有無から独立して確認する。
 * @trace RCM-UT-002
 */
test("UX分析は定義先の重複・理由の欠落と、四章の空欄を拒否する", () => {
  const content = analysisFixture();
  const relation =
    content.split("\n").find((line) => line.startsWith("- 定義先:")) ?? "";
  const variants = [
    ...["（K001）", "（K001・K003）", ""].map((keys) => [
      content.replace("（K001・K002）", keys),
      "analysis-relation-invalid",
    ]),
    [
      content.replace(relation, `${relation}\n${relation}`),
      "analysis-relation-invalid",
    ],
    [
      content.replace(relation, relation.split(" — ")[0] ?? ""),
      "analysis-relation-invalid",
    ],
    [
      content.replace(relation, `<!-- ${relation} -->`),
      "analysis-relation-invalid",
    ],
    [
      content.replace(
        "期限のない場合と未確認の場合は次の判断が違う。",
        "### 空の小見出し",
      ),
      "analysis-contract-invalid",
    ],
    [
      content.replace(
        "## " + "それぞれの場面で何が必要か",
        "## 1. 要求の一次分析",
      ),
      "analysis-contract-invalid",
    ],
  ];
  for (const [body, suffix] of variants)
    assert.ok(
      parseUxAnalysis(
        { path: "analysis.md", content: body ?? "" },
        "REQ-000001",
      ).issues.some((issue) => issue.reason === suffix),
      suffix,
    );
  const withDiagram = content.replace(
    "期限のない場合と未確認の場合は次の判断が違う。",
    "\x60\x60\x60text\n調整 → 根拠を確認 → 日程を判断\n\x60\x60\x60",
  );
  assert.deepEqual(
    parseUxAnalysis({ path: "analysis.md", content: withDiagram }, "REQ-000001")
      .issues,
    [],
  );
});

/**
 * どの条件がどの成果を支えるかを経路比較から推定しない。
 * @trace RCM-UT-002
 * @oracle 同じ条件を複数の成果に使えても、他の成果にだけ属する条件は混ぜられない。
 */
test("利用経路の比較では同じ要求の指定した定義先に属する条件だけを使える", () => {
  const row =
    "| REQ-000001/K002 | 担当者 | 調整 | 対話 | 待ち時間 | 相談 | [UC-000002](../../Definitions/UC-000002/uc_definition.md) |";
  const content = analysisFixture()
    .replace("## どんな体験を選ぶか", `## どんな体験を選ぶか\n\n${row}`)
    .replace(
      "- 定義先:",
      "- 定義先: `Same → UC-000002` — 担当者が相談できる（K002）\n- 定義先:",
    );
  const inspect = (candidate: string) =>
    parseUxAnalysis(
      { path: "analysis.md", content: content.replace(row, candidate) },
      "REQ-000001",
    );
  const partial = row.replaceAll("UC-000002", "UC-000001");
  assert.deepEqual(inspect(row).issues, []);
  assert.deepEqual(inspect(partial).issues, []);
  assert.deepEqual(inspect(partial.replace("K002", "K001・K002")).issues, []);
  assert.deepEqual(inspect("").issues, []);
  const comparison = [
    "| REQ-ID／条件 | 利用者・場面 | 達成すること | 候補経路・方式 | 外した場合の影響・代替案 | 製品の責任と判断理由 | 反映先UC／未決事項 |",
    "|---|---|---|---|---|---|---|",
    row,
  ].join("\n");
  assert.deepEqual(
    inspect(`${comparison}\n\n| REQ-000001 | 別の判断の補足 |`).issues,
    [],
  );
  for (const pending of ["未決：判断者に戻す", "保留", "対象外のため非該当"])
    assert.deepEqual(inspect(row.replace(/\[UC-.*\)/u, pending)).issues, []);
  for (const changed of [
    comparison.replace("REQ-000001/K002", ""),
    comparison.replace("REQ-000001/K002", "REQ-000001/K001"),
    ...["", "—", "相談"].map((value) => row.replace(/\[UC-.*\)/u, value)),
    row.replace("K002", "K001・K002"),
    row.replace("K002", "K002・K002"),
    row.replace("REQ-000001", "REQ-000002"),
    row.replaceAll("UC-000002", "UC-000003"),
    row.replace("UC-000002", "UC-000001"),
  ]) {
    const outcome = inspect(changed);
    assert.deepEqual(
      outcome.issues.map((issue) => issue.reason),
      ["analysis-relation-invalid"],
      changed,
    );
    assert.deepEqual(
      outcome.result.requirementRelations,
      new Set(["REQ-000001|UC-000001", "REQ-000001|UC-000002"]),
    );
  }
});

/**
 * UC定義の正常な生本文を合成する。
 * @responsibility 必須構造・引渡し表・評価済みChecklistを試験内で組み立てる。
 * @trace RCM-UT-002
 * @input N/A: 固定された合成値を使う。
 * @stimulus 必須Section・引渡し表・Checklistを結合する。
 * @observation 呼出し元の検査試験が合成本文を取得する。
 * @oracle UC定義の正常条件を満たす固定本文を返す。
 * @cleanup N/A: 局所文字列だけを生成する。
 * @returns 正常条件を満たす合成本文。
 * @precondition N/A: 外部入力を使わない。
 * @postcondition 本番データを読まず本文を返す。
 * @effect N/A: 文字列だけを構築する。
 * @failure 通常の文字列構築例外を伝播する。
 * @invariant Checklistは最後のSectionに置く。
 * @boundary RCM-UT-002=N/A: 同期的な合成値。
 * @security 認証情報・実Repositoryを使わない。
 * @concurrency N/A: 共有状態を変更しない。
 */
function definitionFixture(): string {
  const sections = [
    "成果物種別: UC定義",
    "- UC ID: `UC-000001`",
    "- 状態: 採用",
    "- 元の要求分析: [REQ-000001](../../Analysis/REQ-000001/ux_analysis.md)",
    "## 誰が、どんな結果を得るか",
    "担当者は終わった仕事と残りの仕事を区別できる。",
    "## どう進み、何ができれば成立か",
    "不明な場合は次に確かめる先を選べる。",
    "## 何を見分け、誰が決めるか",
    "確認済みの内容と不明な内容を区別して担当者が判断する。",
    "## どう確かめ、何を下流へ渡すか",
    "### 検証意図",
    "情報が欠けた場合も作業済みと誤認しない。",
    "### 未確認事項と戻り条件",
    "- 現在判定: 後続で確認する",
    "- 確認事項: 判断できる情報の範囲",
    "- 判断者: 担当者",
    "- 未確認時の影響: 情報の表示方式を決めない",
    "- UX分析へ戻す条件: 担当する人や得る成果が変わるとき",
    "### 下流への引き渡し",
    "| 接続先 | 保持する意味 |",
    "|---|---|",
    "| IA（直後工程への正式な引き渡し） | input |",
    "| Quality Analysis / UX（伴走） | input |",
    "| UI（後続Contract Relation） | input |",
    "| SPEC（後続Contract Relation） | input |",
    "## Checklist",
    ...parseUxDefinition(
      { path: "fixture.md", content: "## Checklist" },
      "UC-XXXXXX",
      { mode: "evaluated" },
    ).result.checklistContract.expectedItems.map((item) => `- [x] ${item}`),
  ];
  return sections.join("\n");
}

/**
 * UC定義の状態と生本文の受理条件を確認する。
 * @responsibility 定義の四状態、状態重複、期待IDと不可視構造の違いを確認する。
 * @trace RCM-UT-002
 * @precondition 正常な合成本文を用意する。
 * @stimulus 状態・ID・本文の可視性を変えて検査する。
 * @observation 順序付きIssue列を取得する。
 * @oracle 箇条書きの状態を区別して受理し、重複・ID不一致と不可視の問いを拒否する。
 * @cleanup N/A: 外部資源を作成しない。
 * @boundary RCM-UT-002=N/A: 同期本文検査。
 */
test("UC定義は正式状態・IDと可視の問いを確認する", () => {
  const content = definitionFixture();
  const source = { path: "ux.md", content };
  const model = parseUxDefinition(source, "UC-000001");
  source.content = "changed";
  assert.notEqual(model.result.source.content, source.content);
  assert.equal(model.result.stateDeclarations.length, 1);
  assert.deepEqual(model.result.sourceRequirementIds, ["REQ-000001"]);
  assert.equal(model.result.outcome.length, 1);
  assert.equal(model.result.expectedIdentity, "UC-000001");
  assert.equal(Object.hasOwn(model.result, "issues"), false);
  /**
   * 合成したUC定義を指定IDで検査する。
   * @responsibility 同じPathで本文と期待IDの差を検査する。
   * @trace RCM-UT-002
   * @precondition 合成本文と期待IDを与える。
   * @stimulus parseUxDefinitionへ入力を渡す。
   * @observation 順序付きIssue列を返す。
   * @oracle 本番検査の結果を変更せず返す。
   * @cleanup N/A: 局所値だけを使う。
   * @boundary RCM-UT-002=N/A: 同期本文検査。
   */
  const inspect = (body: string, id = "UC-000001") =>
    parseUxDefinition({ path: "ux.md", content: body }, id).issues;
  assert.deepEqual(inspect(content), []);
  const link = "[REQ-000001](../../Analysis/REQ-000001/ux_analysis.md)";
  const declaration = `- 元の要求分析: ${link}`;
  const identity = "- UC ID: `UC-000001`";
  const second = link.replaceAll("REQ-000001", "REQ-000002");
  assert.deepEqual(inspect(content.replace(link, `${link}、${second}`)), []);
  for (const body of [
    content.replace(declaration, ""),
    content
      .replace(`${identity}\n`, "")
      .replace(declaration, `${declaration}\n${identity}`),
    content.replace(
      `成果物種別: UC定義\n${identity}`,
      `${identity}\n成果物種別: UC定義`,
    ),
    content.replace(declaration, `<!-- ${declaration} -->`),
    content.replace(declaration, `~~~\n${declaration}\n~~~`),
    content.replace(link, `${link}、${link}`),
    content.replace(link, link.replace("REQ-000001", "REQ-000002")),
    content.replace(link, `!${link}`),
    content.replace(declaration, `${declaration}\n* 元の要求分析： ${second}`),
    content.replace(declaration, `別の項目\n${declaration}`),
    content.replace("## Checklist", "### 関係\n\n## Checklist"),
    content.replace("## Checklist", `${declaration}\n## Checklist`),
    content
      .replace(declaration, "")
      .replace("## Checklist", `### 関係\n${declaration}\n## Checklist`),
  ]) {
    assert.deepEqual(
      inspect(body).map((issue) => issue.kind),
      ["artifact.ux.definition-contract-invalid"],
    );
  }
  for (const state of ["保留", "棄却"])
    assert.deepEqual(
      inspect(content.replace("状態: 採用", `状態: ${state}`)),
      [],
    );
  for (const state of ["Canonical", "Superseded", "新規候補（未承認）"])
    assert.ok(
      inspect(content.replace("状態: 採用", `状態: ${state}`)).length > 0,
    );
  assert.deepEqual(
    inspect(`${content}\n状態: 採用`).map((issue) => issue.kind),
    [
      "artifact.ux.definition-contract-invalid",
      "artifact.ux.definition-checklist-invalid",
    ],
  );
  assert.deepEqual(
    inspect(content, "UC-000002").map((issue) => issue.kind),
    ["artifact.ux.definition-contract-invalid"],
  );
  assert.deepEqual(
    inspect(
      content.replace(
        "## 誰が、どんな結果を得るか",
        "<!-- ## 誰が、どんな結果を得るか -->",
      ),
    ).map((issue) => issue.kind),
    ["artifact.ux.definition-contract-invalid"],
  );
  assert.deepEqual(
    inspect(
      content.replace(
        "## 誰が、どんな結果を得るか",
        "```text\n## 誰が、どんな結果を得るか\n```",
      ),
    ).map((issue) => issue.kind),
    ["artifact.ux.definition-contract-invalid"],
  );
  for (const bad of ["- 状態: 採用\n* 状態: 保留", "### 注記\n- 状態: 採用"]) {
    assert.ok(inspect(content.replace("- 状態: 採用", bad)).length > 0);
  }
  const pending = content.replace("状態: 採用", "状態: 候補");
  assert.deepEqual(inspect(pending), []);
  assert.equal(
    parseUxDefinition({ path: "ux.md", content: pending }, "UC-000001").result
      .stateDeclarations[0]?.text,
    "状態: 候補",
  );
  assert.deepEqual(
    inspect(content.replace("- UC ID:", "UC ID:")).map(({ kind }) => kind),
    ["artifact.ux.definition-contract-invalid"],
  );
  assert.deepEqual(
    inspect(content.replace("- 状態:", "状態:")).map(({ kind }) => kind),
    ["artifact.ux.definition-contract-invalid"],
  );
  assert.deepEqual(
    inspect(content.replace("状態: 採用", "状態: 承認済み")).map(
      ({ kind }) => kind,
    ),
    ["artifact.ux.definition-contract-invalid"],
  );
});

/**
 * 入口の工程図は直接・伴走・後続の引き渡しを区別する。
 * @trace RCM-UT-002
 * @oracle 先頭の正しい図だけを受理し、隠した図、未承認の移行、余分な矢印を拒否する。
 */
test("UX入口は冒頭の工程図で正式な引き渡しを区別する", () => {
  const diagram = [
    "```text",
    "要求定義（REQ-*）",
    "  ↓ 解く範囲と、どの案でも守る条件を受け取る",
    "利用者像 ⇄ 要求別UX分析 ← Discoveryのドメイン理解を参照",
    "  ↓ 提供する体験と成立条件を定める",
    "UC定義（UC-*） ⇄ UX定義（UX-*） ⇄ 体験マップ",
    "  ├─→ IA                     承認された体験条件と利用の流れを渡す",
    "  ├─→ Quality Analysis / UX  UX工程に伴走する検証義務分析",
    "  └─→ UI / SPEC              IA完了後、UC定義とIA定義を入力とし、UX定義で流れを参照する",
    "```",
  ].join("\n");
  for (const [body, valid] of [
    [diagram, true],
    [`~~~markdown\n${diagram}\n~~~`, false],
    [`<!--\n${diagram}\n-->`, false],
    [`## 成果物一覧\n\n${diagram}`, false],
    [diagram.replace("承認された", "未承認の"), false],
    [diagram.replace("\n```", "\n  → 検証へ直接渡す\n```"), false],
    [
      diagram.replace(
        "提供する体験と成立条件を定める",
        "UC定義をUIへ正式に渡す",
      ),
      false,
    ],
    [diagram.replace("UC定義（UC-*）", "Architecture"), false],
    [diagram.replace(/^.*Quality Analysis.*$/mu, ""), false],
  ] as const) {
    assert.equal(
      parseUxIndex({ path: "ux.md", content: `# UX\n\n${body}` }).result
        .handoffContract.valid,
      valid,
    );
  }
});

/**
 * 台帳と実在する段階、利用者像、採用UX、分析の直接参照を照合する。
 * @trace RCM-UT-002
 * @oracle 分析・チャネル各行とも、他の流れへの分岐や別の行での対応を直接の対応に数えない。
 */
test("体験マップから個別定義を介して成果を照合する", () => {
  const personas = parseUxPersonas({
    path: "02_Personas.md",
    content:
      '## 製品全体の想定利用者\n| 利用者像（立場・役職） | 説明 |\n|---|---|\n| <a id="persona-owner"></a>担当 | 根拠 |',
  }).result;
  const entry =
    "| [UX-000001](Definitions/UX-000001/ux_definition.md) | Start | 候補 |";
  const register = [
    "## UC台帳",
    "| UC ID | タイトル | 状態 | 要求ID |",
    "|---|---|---|---|",
    "| [UC-000001](a.md) | A | 採用 | REQ-000001 |",
    "| [UC-000002](b.md) | B | 候補 | REQ-000001 |",
    "## UX台帳",
    "| UX ID | タイトル | 状態 |",
    "|---|---|---|",
    entry,
    entry.replaceAll("000001", "000002"),
  ].join("\n");
  const index = parseUxIndex({ path: "index.md", content: register }).result;
  const link = "[UX-000001：Start](Definitions/UX-000001/ux_definition.md)";
  const main = journeyFixture().replace(
    "限定なし",
    "画面（登録）。照会方法は限定なし",
  );
  const second = journeyFixture().replaceAll("000001", "000002");
  const journeys = [
    parseUxJourneyDefinition({ path: "1.md", content: main }, "UX-000001")
      .result,
    parseUxJourneyDefinition({ path: "2.md", content: second }, "UX-000002")
      .result,
  ];
  const outcome = "[UC-000001：A](Definitions/UC-000001/uc_definition.md)";
  const other = link.replaceAll("000001", "000002");
  const otherOutcome = outcome.replaceAll("000001", "000002");
  const parseMap = (...rows: string[]) =>
    parseUxJourneyMap({
      path: "map.md",
      content: [
        "## 製品全体の体験構造",
        "```text",
        "UX-000001 → UX-000002",
        "```",
        "## 利用者像ごとの主な体験",
        "| 利用者像 | 目的別の流れ |",
        "|---|---|",
        "| [担当](02_Personas.md#persona-owner) | " +
          link +
          "<br>" +
          link.replaceAll("000001", "000002") +
          " |",
        "## 利用チャネルの全体像",
        "| 利用チャネル | 主な用途 | 該当Journey | 根拠となるUC定義 |",
        "|---|---|---|---|",
        ...rows,
        "## 共通して守る体験品質",
        "| 品質 | 利用者にとっての目安 | 反例 |",
        "|---|---|---|",
        "| 正確さ | 条件を区別できる | 期限が曖昧 |",
        "## 体験品質が両立しない場合の優先判断",
        "| 迷う場面 | 何を優先するか |",
        "|---|---|",
        "| 期限不明 | 確認 |",
        "## Checklist",
      ].join("\n"),
    });
  const mapWithChannels = (...rows: string[]) => parseMap(...rows).result;
  const firstRow = `| 画面 | 登録 | ${link} | ${outcome} |`;
  const secondRow = `| AI | 照会 | ${other} | ${otherOutcome} |`;
  const journeyMap = mapWithChannels(firstRow, secondRow);
  const analyses = [
    relationAnalysisFixture(
      [...index.requirementRelations],
      ["REQ-000001|UX-000001", "REQ-000001|UX-000002"],
    ),
  ];
  const base = {
    kind: "ux_relations" as const,
    outcomes: ["UC-000001", "UC-000002"].map(
      (id) =>
        parseUxDefinition(
          {
            path: `${id}.md`,
            content: definitionFixture().replace("UC-000001", id),
          },
          id,
        ).result,
    ),
    uxIndexPath: "index.md",
    journeyMapPath: "map.md",
    index,
    analyses,
    journeys,
    journeyMap,
    personas,
  };
  const check = (changes: Partial<typeof base>) =>
    inspectUxConsistency({ ...base, ...changes }).map((issue) => issue.reason);
  assert.deepEqual(check({}), []);
  for (const sourceRequirementIds of [
    [],
    ["REQ-000002"],
    ["REQ-000001", "REQ-000002"],
  ])
    assert.deepEqual(
      check({
        outcomes: base.outcomes.map((model) =>
          model.expectedIdentity === "UC-000002"
            ? { ...model, sourceRequirementIds }
            : model,
        ),
      }),
      ["outcome-relation-closure-mismatch"],
    );
  assert.deepEqual(
    check({
      analyses: [
        relationAnalysisFixture(
          [...index.requirementRelations],
          ["REQ-000001|UX-000001"],
        ),
      ],
    }),
    ["journey-relation-closure-mismatch"],
  );
  assert.deepEqual(
    check({
      journeys: journeys.map((journey) => ({
        ...journey,
        destinations: [
          { from: "K001", journeyId: "UX-000002", stepId: "K999" },
        ],
      })),
    }),
    ["journey-relation-closure-mismatch"],
  );
  assert.deepEqual(check({ journeyMap: { ...journeyMap, personaIndex: [] } }), [
    "persona-scene-coverage-mismatch",
  ]);
  assert.deepEqual(
    check({ journeyMap: { ...journeyMap, diagramJourneyIds: ["UX-000001"] } }),
    ["journey-relation-closure-mismatch"],
  );
  assert.deepEqual(journeyMap.channelIndex, [
    { journeyIds: ["UX-000001"], outcomeIds: ["UC-000001"] },
    { journeyIds: ["UX-000002"], outcomeIds: ["UC-000002"] },
  ]);
  assert.deepEqual(check({ journeyMap: mapWithChannels(firstRow) }), []);
  const pending = parseUxJourneyDefinition(
    {
      path: "2.md",
      content: second.replace(
        "限定なし",
        "[未決：確認方法](../UC-000002/uc_definition.md#未確認事項と戻り条件)",
      ),
    },
    "UX-000002",
  ).result;
  assert.equal(pending.mainChannel, "undecided");
  const unspecified = parseUxJourneyDefinition(
    { path: "1.md", content: journeyFixture() },
    "UX-000001",
  ).result;
  const none =
    "| 該当なし | 手段を問わない。利用条件が変わったら再検討する。 | — | — |";
  const invalidMap = (...rows: string[]) =>
    parseMap(...rows).issues.some(
      ({ reason }) => reason === "quality-expectations-structure-invalid",
    );
  assert.equal(invalidMap(none), false);
  assert.equal(invalidMap(none, firstRow), true);
  assert.equal(invalidMap(none.replace("—", link)), true);
  assert.deepEqual(
    check({
      journeys: [unspecified, pending],
      journeyMap: mapWithChannels(none),
    }),
    [],
  );
  assert.deepEqual(
    check({
      journeyMap: mapWithChannels(
        `| 画面 | 登録と照会 | ${link}<br>${other} | ${otherOutcome}<br>${outcome} |`,
      ),
    }),
    [],
  );
  for (const rows of [
    [none],
    [secondRow],
    [firstRow, secondRow.replaceAll("UX-000002", "UX-000099")],
    [
      firstRow.replace(outcome, otherOutcome),
      secondRow.replace(otherOutcome, outcome),
    ],
    [firstRow.replace(link, `${link}<br>${other}`), secondRow],
    [firstRow.replace(outcome, `${outcome}<br>${otherOutcome}`), secondRow],
  ]) {
    assert.deepEqual(
      check({ journeyMap: mapWithChannels(...rows) }),
      ["journey-relation-closure-mismatch"],
      rows.join("\n"),
    );
  }
  for (const content of [
    register.replace("Start", "不一致"),
    register.replace("Start | 候補", "Start | 採用"),
    `${register}\n${entry}`,
    register.replace("Definitions/UX-000001", "Definitions/UX-000002"),
  ]) {
    assert.deepEqual(
      check({ index: parseUxIndex({ path: "index.md", content }).result }),
      ["journey-register-mismatch"],
    );
  }
  const absent = journeys.map((journey) => ({
    ...journey,
    steps: [{ id: "K001", definitionIds: ["UC-000001"] }],
  }));
  assert.deepEqual(
    check({
      journeys: absent,
      outcomes: base.outcomes.filter(
        (model) => model.expectedIdentity === "UC-000001",
      ),
      analyses: [
        relationAnalysisFixture(
          ["REQ-000001|UC-000001"],
          ["REQ-000001|UX-000001"],
        ),
      ],
      index: {
        ...index,
        requirementRelations: new Set(["REQ-000001|UC-000001"]),
      },
    }),
    ["journey-relation-closure-mismatch"],
  );
  assert.deepEqual(check({ journeys: absent }), [
    "journey-relation-closure-mismatch",
  ]);
  assert.ok(
    check({
      journeys: absent,
      index: parseUxIndex({
        path: "index.md",
        content: register.replace("B | 候補", "B | 採用"),
      }).result,
    }).includes("cross-projection-incomplete"),
  );
});

/**
 * 第四問の子節と同じ階層に見える例や別の問いの表を混同しない。
 * @trace RCM-UT-002
 * @oracle 正常ひな型を受理し、子節の移動・欠落・空の引渡し・隠した状態を拒否する。
 */
test("UC定義は四問と第四問の引き渡しをひな型にも求める", () => {
  const content = definitionFixture()
    .replace("UC-000001", "UC-XXXXXX")
    .replaceAll("REQ-000001", "REQ-XXXXXX")
    .replace("状態: 採用", "状態: （候補／採用／保留／棄却）")
    .replaceAll("- [x]", "- [ ]")
    .replace("## Checklist", "## Checklist\n\n[ ] [x] OPEN: FAIL: N/A:");
  /** @responsibility 同じ期待IDのひな型として本文を評価する。 @trace RCM-UT-002 */
  const inspect = (body: string) =>
    parseUxDefinition({ path: "template.md", content: body }, "UC-XXXXXX", {
      mode: "template",
    }).issues.map((issue) => issue.kind);
  assert.deepEqual(inspect(content), []);
  assert.deepEqual(
    inspect(
      content.replace(
        "## Checklist",
        "### 補足定義\n個別の参考情報。\n\n## Checklist",
      ),
    ),
    [],
  );
  assert.deepEqual(
    inspect(
      content.replace(
        "### 検証意図\n情報が欠けた場合も作業済みと誤認しない。",
        "<!-- ### 検証意図 -->\n情報が欠けた場合も作業済みと誤認しない。",
      ),
    ),
    ["artifact.ux.definition-contract-invalid"],
  );
  assert.deepEqual(
    inspect(
      content.replace(
        "| SPEC（後続Contract Relation） | input |",
        "| SPEC（後続Contract Relation） | |",
      ),
    ),
    ["artifact.ux.definition-handoff-invalid"],
  );
  assert.deepEqual(
    inspect(
      content.replace(
        /(^## どう確かめ、何を下流へ渡すか\n)([\s\S]*?)(^### 下流への引き渡し\n[\s\S]*?)(?=^## Checklist)/mu,
        "$3$1$2",
      ),
    ),
    ["artifact.ux.definition-handoff-invalid"],
  );
  assert.deepEqual(
    inspect(
      content.replace(
        "状態: （候補／採用／保留／棄却）",
        "<!-- 状態: （候補／採用／保留／棄却） -->",
      ),
    ),
    ["artifact.ux.definition-contract-invalid"],
  );
  assert.deepEqual(
    inspect(
      content.replace("- 判断者: 担当者", "- 判断者: 担当者\n- 判断者: 未定"),
    ),
    ["artifact.ux.definition-contract-invalid"],
  );
  assert.deepEqual(
    inspect(
      content.replace(
        "- UX分析へ戻す条件: 担当する人や得る成果が変わるとき",
        "",
      ),
    ),
    ["artifact.ux.definition-contract-invalid"],
  );
  assert.deepEqual(
    inspect(
      content.replace(
        "- 元の要求分析: [REQ-XXXXXX](../../Analysis/REQ-XXXXXX/ux_analysis.md)",
        "- 元の要求分析: REQ-XXXXXX",
      ),
    ),
    ["artifact.ux.definition-contract-invalid"],
  );
  assert.deepEqual(
    inspect(
      content.replace(
        "| SPEC（後続Contract Relation） | input |",
        "| SPEC（後続Contract Relation） | |\n\n    | SPEC（後続Contract Relation） | インデントコード |",
      ),
    ),
    ["artifact.ux.definition-handoff-invalid"],
  );
  assert.deepEqual(inspect(content.replace("|---|---|", "")), [
    "artifact.ux.definition-handoff-invalid",
  ]);
  for (const source of [
    "`[REQ-XXXXXX](../../Analysis/REQ-XXXXXX/ux_analysis.md)`",
    "![REQ-XXXXXX](../../Analysis/REQ-XXXXXX/ux_analysis.md)",
    "\\[REQ-XXXXXX](../../Analysis/REQ-XXXXXX/ux_analysis.md)",
  ]) {
    assert.deepEqual(
      inspect(
        content.replace(
          "- 元の要求分析: [REQ-XXXXXX](../../Analysis/REQ-XXXXXX/ux_analysis.md)",
          `- 元の要求分析: ${source}`,
        ),
      ),
      ["artifact.ux.definition-contract-invalid"],
    );
  }
  for (const heading of [
    " ## 別の問い",
    "##\t別の問い",
    "\n別の問い\n---",
    "\n#注記\n---",
  ]) {
    assert.deepEqual(
      inspect(
        content.replace(
          "## どう確かめ、何を下流へ渡すか",
          `## どう確かめ、何を下流へ渡すか\n${heading}`,
        ),
      ),
      [
        "artifact.ux.definition-contract-invalid",
        "artifact.ux.definition-handoff-invalid",
      ],
    );
  }
});

/**
 * 本文不正でも引渡しとChecklistの違反を順に保持する。
 * @responsibility 三違反の併存とChecklist理由の非補完を確認する。
 * @trace RCM-UT-002
 * @precondition 空本文と不可視Checklistを用意する。
 * @stimulus 定義検査を実行する。
 * @observation Issue順と理由を取得する。
 * @oracle 本文→引渡し→Checklistの順で三件を返し、非可視Checklistを欠落とする。
 * @cleanup N/A: 局所値だけを使う。
 * @boundary RCM-UT-002=N/A: 同期本文検査。
 */
test("UC定義は三違反の順序とChecklist理由を保持する", () => {
  const issues = parseUxDefinition(
    { path: "ux.md", content: "" },
    "UC-000001",
  ).issues;
  assert.deepEqual(
    issues.map((issue) => issue.kind),
    [
      "artifact.ux.definition-contract-invalid",
      "artifact.ux.definition-handoff-invalid",
      "artifact.ux.definition-checklist-invalid",
    ],
  );
  assert.equal(issues[2]?.details.checklistFailure, "missing_or_duplicate");
  const content = `${definitionFixture().replace("## Checklist", "<!--\n## Checklist")}\n-->`;
  assert.deepEqual(
    parseUxDefinition({ path: "ux.md", content }, "UC-000001").issues.map(
      (issue) => issue.kind,
    ),
    ["artifact.ux.definition-checklist-invalid"],
  );
});

/**
 * 投影だけを可視本文化し、重複とSection境界を検査する。
 * @responsibility 非可視リンクを数えず、次の第二階層見出しで停止する。
 * @trace RCM-UT-002
 * @precondition 可視・非可視・重複リンクを含む本文を使う。
 * @stimulus 指定Sectionの投影不足を検査する。
 * @observation 内容モデルとOutcomeの状態を取得する。
 * @oracle 一回の可視リンクだけを受理し、欠落・重複を拒否する。
 * @cleanup N/A: 局所文字列だけを使う。
 * @boundary RCM-UT-002=N/A: 同期検査。
 */
test("UX投影は可視SectionのIDを一回ずつ要求する", () => {
  const heading = "## 3. UC成果との対応",
    row = "| [UC-000001](./target.md) |";
  const ids = new Set(["UC-000001"]);
  const projection = compareProjectionFixture(
    { path: "projection.md", content: `prefix ${heading}\n${row}` },
    ids,
  );
  assert.equal(projection.status, "complete");
  assert.equal(projection.result.projectedKeys.length, 1);
  assert.ok(projection.result.selectedSection?.text.includes("UC-000001"));
  assert.equal(Object.hasOwn(projection.result, "issues"), false);
  assert.equal(
    compareProjectionFixture(
      {
        path: "projection.md",
        content: `${heading}\n${row}\n## Other\n${row}`,
      },
      ids,
    ).status,
    "complete",
  );
  assert.equal(
    compareProjectionFixture(
      { path: "projection.md", content: `${heading}\n${row}\n${row}` },
      ids,
    ).status,
    "partial",
  );
  assert.equal(
    compareProjectionFixture(
      { path: "projection.md", content: `${heading}\n<!--\n${row}\n-->` },
      ids,
    ).status,
    "partial",
  );
  assert.equal(
    compareProjectionFixture({ path: "projection.md", content: row }, ids)
      .status,
    "partial",
  );
});

/**
 * 段階表・分岐先・固有品質を含む一つの定義を作る。
 * @trace RCM-UT-002
 */
function journeyFixture() {
  return [
    "# UX-000001 Start",
    "成果物種別: UX定義",
    "- UX ID: `UX-000001`",
    "- 状態: 候補",
    "## 誰が、何のために利用するか",
    "主な利用者：[担当](../../02_Personas.md#persona-owner)",
    "主な利用チャネル：限定なし",
    "| 利用場面 | 開始段階 |",
    "|---|---|",
    "| 依頼が届いたとき | K001 |",
    "終了条件：確認時",
    "## どのように進むか",
    "```text",
    "K001 確認する",
    "K002 終える",
    "```",
    "| 段階 | 利用者成果 |",
    "|---|---|",
    '| <a id="k001"></a>K001 | — |',
    '| <a id="k002"></a>K002 | [UC-000001：A](../UC-000001/uc_definition.md) |',
    "## どこで分岐・中断・復帰するか",
    "- K001 から [UX-000002/K002](../UX-000002/ux_definition.md#k002) に進む。",
    "## この体験で特に守ること",
    "- 誤送信しない",
    "## Checklist",
  ].join("\n");
}

/**
 * @trace RCM-UT-002
 * @oracle 同じ段階から複数の場面を始めてよい。開始段階の欠落・不一致、図の二重番号、偽の分岐リンクは拒否する。
 */
test("Journeyの段階は図と一対一で利用者成果は段階ごとに0件以上", () => {
  const source = journeyFixture();
  const invalid = (content: string) =>
    parseUxJourneyDefinition(
      { path: "journey.md", content: content.replaceAll("\n", "\r\n") },
      "UX-000001",
    ).issues.some(({ reason }) => reason === "journey-definition-invalid");
  assert.equal(invalid(source), false);
  for (const prefix of ["- K001 ", "- K001："]) {
    const content = source.replace("- K001 から", prefix + "判断後");
    assert.equal(invalid(content), false);
    assert.deepEqual(
      parseUxJourneyDefinition({ path: "journey.md", content }, "UX-000001")
        .result.destinations,
      [{ from: "K001", journeyId: "UX-000002", stepId: "K002" }],
    );
  }
  for (const prefix of ["- ", "- K999 ", "- K0010 "])
    assert.equal(
      invalid(source.replace("- K001 から", prefix + "判断後")),
      true,
    );
  const row = "| 依頼が届いたとき | K001 |";
  const multiple = source.replace(
    row,
    `${row}\n| 依頼が再送されたとき | K001 |\n| 結果が届いたとき | K002 |`,
  );
  assert.equal(invalid(multiple), false);
  assert.deepEqual(
    parseUxJourneyDefinition(
      { path: "journey.md", content: multiple },
      "UX-000001",
    ).result.starts,
    [
      { situation: "依頼が届いたとき", stepId: "K001" },
      { situation: "依頼が再送されたとき", stepId: "K001" },
      { situation: "結果が届いたとき", stepId: "K002" },
    ],
  );
  const destination = "[UX-000002/K002](../UX-000002/ux_definition.md#k002)";
  for (const example of [
    `!${destination}`,
    `\\${destination}`,
    `\`${destination}\``,
    `\`\`例：\n${destination}\`\``,
  ]) {
    const content = source.replace(destination, example);
    assert.equal(invalid(content), true, content);
    assert.deepEqual(
      parseUxJourneyDefinition({ path: "journey.md", content }, "UX-000001")
        .result.destinations,
      [],
    );
  }
  assert.equal(
    invalid(
      source.replace(
        " | — |",
        " | [UC-000001：A](../UC-000001/uc_definition.md)<br>[UC-000002：B](../UC-000002/uc_definition.md) |",
      ),
    ),
    false,
  );
  for (const content of [
    source.replace(row, ""),
    source.replace(row, "| | K001 |"),
    source.replace(row, "| 依頼 | K999 |"),
    source.replace(row, "| 依頼 | `K001` |"),
    source.replace(row, "| 依頼 | K001 K002 |"),
    source.replace("利用場面 | 開始段階", "開始段階 | 利用場面"),
    source.replace("終了条件：確認時", "開始条件：依頼時"),
    source.replace("終了条件：確認時", "開始条件：依頼時\n終了条件：確認時"),
    source.replace("K001 確認する", "K001 K999 確認する"),
    source.replace("K001 確認する", "K001 確認する K002"),
    source.replace("K002 終える", "K001 終える"),
    source.replace('id="k002"', 'id="k001"'),
    source.replace("#k002", "#k003"),
    source.replace("../UC-000001", "../UC-000002"),
    source.replace("[UC-000001：A](../UC-000001/uc_definition.md)", "—"),
    source.replace("- 誤送信しない", "<!-- - 誤送信しない -->"),
    source.replace("- K001 から", "- K999 から"),
    source.replace(" | — |", " | |"),
    source.replace("候補", "不明"),
    source.replace("K001 確認する", "確認する K001"),
    source.replace("成果物種別: UX定義", "- 状態: 採用"),
  ])
    assert.equal(invalid(content), true, content);
});

/**
 * 文書Parseと外部登録比較を同じ試験観点へ接続する。
 * @responsibility 取得済み内容・出典と局所条件を所有し、外部観測を行わない。
 * @trace RCM-UT-002
 */
function parseAnalysisFixture(
  source: import("../../../src/index.ts").ArtifactSource,
  identity: string,
  registryLinkCount: number,
) {
  const parsed = parseUxAnalysis(source, identity);
  return {
    ...parsed,
    issues: inspectUxConsistency({
      kind: "ux_analysis_registration",
      analysis: parsed,
      index: registrationIndexFixture(identity, registryLinkCount),
    }),
  };
}
/**
 * UX投影モデルと外部ID集合の比較を検証する。
 * @responsibility 取得済み内容・出典と局所条件を所有し、外部観測を行わない。
 * @trace RCM-UT-002
 */
function compareProjectionFixture(
  source: import("../../../src/index.ts").ArtifactSource,
  canonicalIds: ReadonlySet<string>,
) {
  const result = parseUxPersonas(source).result.projection;
  const issues = inspectUxConsistency({
    kind: "ux_projection",
    projection: result,
    canonicalIds,
  });
  return { status: issues.length ? "partial" : "complete", result, issues };
}

/**
 * UXの文書内検査と台帳の登録数比較を分離する。
 * @responsibility 登録数0・複数と局所不備が併存しても診断を重複しない。
 * @trace RCM-UT-002
 * @precondition 通常の合成分析と空分析を実Parserで構築する。
 * @stimulus 同じParse結果を異なる登録数で比較する。
 * @observation 単体の状態・比較診断の件数と順序を確認する。
 * @oracle 文書単体の内容を外部登録数で変更せず、旧先頭診断へ一件統合する。
 * @cleanup N/A: 外部資源なし。
 * @boundary RCM-UT-002=N/A: 同期モデル比較。
 */
test("UX登録数の不一致は局所構造診断と重複しない", () => {
  const parsed = parseUxAnalysis(
    { path: "analysis.md", content: analysisFixture() },
    "REQ-000001",
  );
  assert.equal(parsed.status, "complete");
  // raw本文の一致であり、コメント内の記載をリンクParserで除外しない。
  assert.deepEqual(
    inspectUxConsistency({
      kind: "ux_analysis_registration",
      analysis: parsed,
      index: parseUxIndex({
        path: "ux.md",
        content: "<!-- Analysis/REQ-000001/ux_analysis.md -->",
      }).result,
    }),
    [],
  );
  assert.equal(
    inspectUxConsistency({
      kind: "ux_analysis_registration",
      analysis: parsed,
      index: registrationIndexFixture("REQ-000002", 1),
    })[0]?.reason,
    "analysis-contract-invalid",
  );
  for (const registryLinkCount of [0, 2]) {
    const issues = inspectUxConsistency({
      kind: "ux_analysis_registration",
      analysis: parsed,
      index: registrationIndexFixture("REQ-000001", registryLinkCount),
    });
    assert.deepEqual(
      issues.map((issue) => issue.reason),
      ["analysis-contract-invalid"],
    );
    const invalid = parseUxAnalysis(
      { path: "analysis.md", content: "" },
      "REQ-000001",
    );
    assert.deepEqual(
      inspectUxConsistency({
        kind: "ux_analysis_registration",
        analysis: invalid,
        index: registrationIndexFixture("REQ-000001", registryLinkCount),
      }),
      invalid.issues,
    );
  }
  assert.deepEqual(
    inspectUxConsistency({
      kind: "ux_analysis_registration",
      analysis: parsed,
      index: registrationIndexFixture("REQ-000001", 1),
    }),
    [],
  );
});

/**
 * 引渡し禁止記載の局所観測を完成モデルから取得する。
 * @responsibility 正本・ひな型の異なる旧対象語彙と可視化条件を維持する。
 * @trace RCM-UT-002
 * @precondition 固定の禁止記載とコメント・Fenceを合成する。
 * @stimulus 台帳と品質期待の公開Parseへ渡す。
 * @observation forbiddenDownstreamを取得する。
 * @oracle 旧substring条件だけを使い、ひな型の対象を勝手に広げない。
 * @cleanup N/A: 外部資源なし。
 * @boundary RCM-UT-002=N/A: 同期内容捕捉。
 */
test("UX引渡し禁止記載は正本とひな型の旧範囲を保持する", () => {
  for (const content of [
    "IA／UI／SPEC／Verification",
    "UIへは",
    "SPECへは",
    "本文",
  ]) {
    assert.equal(
      parseUxIndex({ path: "ux.md", content }).result.forbiddenDownstream,
      content !== "本文",
    );
    assert.equal(
      parseUxIndex({ path: "ux.md", content }, { mode: "template" }).result
        .forbiddenDownstream,
      content === "IA／UI／SPEC／Verification",
    );
  }
  for (const content of ["- Architectureは", "- Verificationは", "本文"]) {
    assert.equal(
      parseUxQualityExpectations({ path: "quality.md", content }).result
        .forbiddenDownstream,
      content !== "本文",
    );
    assert.equal(
      parseUxQualityExpectations({
        path: "quality.md",
        content: `<!--\n${content}\n-->`,
      }).result.forbiddenDownstream,
      false,
    );
    assert.equal(
      parseUxQualityExpectations({
        path: "quality.md",
        content: `\x60\x60\x60text\n${content}\n\x60\x60\x60`,
      }).result.forbiddenDownstream,
      false,
    );
  }
});

/**
 * 新しい品質期待と旧書式の節の取得境界を検証する。
 * @trace RCM-UT-002
 * @precondition CRLFの旧節とコード例の中だけにある新節を持つ合成文書。
 * @stimulus 品質期待の公開Parserへ渡す。
 * @observation 節の見出しと本文を取り出す。
 * @oracle 新節は見えている節だけを捕捉し、旧節は元の本文を保持する。
 * @cleanup N/A: 同期的な値処理。
 */
test("UXの品質期待は新しい見出しだけを可視化し旧節の本文を保持する", () => {
  const legacyBody = "記録\r\n<!-- 検討経緯 -->\r\n";
  const { sections } = parseUxQualityExpectations({
    path: "quality.md",
    content:
      "## 品質期待の全体像\r\n\r\n" +
      legacyBody +
      "## 共通して守る品質\r\n\r\n品質条件\r\n\r\n```text\r\n## 両立が難しい点と優先順位\r\n例\r\n```\r\n",
  }).result;
  assert.deepEqual(
    sections.map(({ heading }) => heading.text),
    ["## 共通して守る品質", "## 品質期待の全体像"],
  );
  assert.equal(sections[1]?.body.text.trimStart(), legacyBody);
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
  request: import("../../../src/ux/types.ts").UxChecklistRequest,
) {
  switch (request.kind) {
    case "index":
      return parseUxIndex(source, { mode: request.mode }).result;
    case "personas":
      return parseUxPersonas(source, { mode: request.mode }).result;
    case "journey_definition":
      return parseUxJourneyDefinition(source, "UX-XXXXXX", {
        mode: request.mode,
      }).result;
    case "journey_map":
      return parseUxJourneyMap(source, { mode: request.mode }).result;
    case "service_blueprint":
      return parseUxServiceBlueprint(source, { mode: request.mode }).result;
    case "quality_expectations":
      return parseUxQualityExpectations(source, { mode: request.mode }).result;
    case "domain_understanding":
      return parseUxDomainUnderstanding(source, { mode: request.mode }).result;
    case "analysis":
      return parseUxAnalysis(source, "REQ-XXXXXX", { mode: request.mode })
        .result;
    case "definition":
      return parseUxDefinition(source, "UC-XXXXXX", { mode: request.mode })
        .result;
  }
}

/**
 * 未対応のUX整合種別を正常へ読み替えない。
 * @trace RCM-UT-002
 * @precondition 未定義のkindを用意する。
 * @stimulus 完成した整合比較へ渡す。
 * @observation 拒否理由を確認する。
 * @oracle 固有の例外で拒否する。
 * @cleanup N/A: 同期的な値検査。
 */
test("未対応のUX整合種別は拒否する", () => {
  assert.throws(
    () => inspectUxConsistency({ kind: "unknown" } as never),
    /ux_consistency_kind_invalid/u,
  );
});

/**
 * 登録照合用の台帳本文を用意する。
 * @responsibility 旧raw文字列の一致回数をモデルとして渡す。
 * @trace RCM-UT-002
 */
function registrationIndexFixture(identity: string, count: number) {
  return parseUxIndex({
    path: "ux.md",
    content: Array(count)
      .fill(`Analysis/${identity}/ux_analysis.md`)
      .join("\n"),
  }).result;
}
/**
 * 比較観点だけを変えた独立分析モデルを用意する。
 * @responsibility 元のSet差分試験をモデル入力へ接続する。
 * @trace RCM-UT-002
 */
function relationAnalysisFixture(
  requirements: readonly string[],
  journeys: readonly string[],
) {
  return {
    ...parseUxAnalysis({ path: "analysis.md", content: "" }, "REQ-000001")
      .result,
    requirementRelations: new Set(requirements),
    journeyRelations: new Set(journeys),
  };
}
