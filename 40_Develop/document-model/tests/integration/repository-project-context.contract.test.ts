/**
 * project-operation:test:repository-project-contextの検証範囲を定義する。
 *
 * @packageDocumentation
 * @responsibility 固定Project Context Markdownを同じ五場面のRead Modelへ変換できることを検証する。
 * @trace PPR-IT-019
 * @level IT
 * @scope project-operation、project-context、consumer-reader
 * @boundary PPR-IT-019=Direct Boundary: PROJECT_CONTEXT.md→Project Operation Reader→Consumer Read Model
 */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { parseRepositoryProjectContextMarkdown } from "../../src/project-context/parse.ts";
import { parseQualityCenter } from "../../src/quality/parse.ts";
import {
  parseRepositoryMilestonesMarkdown,
  parseRepositoryReleaseProjectionMarkdown,
} from "../../src/roadmap/parse.ts";

test("ロードマップの版ラベルは数値バージョンに限定せず予約値と区別する", () => {
  const rows = (labels: string[], declaration: string[] = []) =>
    [
      "## 2. 版ごとにできるようになること",
      "",
      ...declaration,
      "",
      "| 版 | 利用者ができるようになること | 成立させる基盤 | この版では行わないこと |",
      "| --- | --- | --- | --- |",
      ...labels.map((label) => `| ${label} | 目標 | 基盤 | 対象外 |`),
    ].join("\n");
  const expected = ["Phase1", "Stage1", "v0.22.0"];
  const parsed = parseRepositoryMilestonesMarkdown(
    rows([...expected, "将来版"], ["現在のマイルストーン: Stage1"]),
  );
  assert.equal(parsed.currentMilestoneId, "Stage1");
  assert.deepEqual(
    parsed.milestones.map(({ milestoneId }) => milestoneId),
    expected,
  );
  assert.equal(
    parseRepositoryMilestonesMarkdown(
      rows(expected, ["```text", "現在のマイルストーン: Phase1", "```"]),
    ).currentMilestoneId,
    null,
  );
  for (const states of [
    ["現在のマイルストーン: Missing"],
    ["現在のマイルストーン: Phase1", "現在のマイルストーン: Stage1"],
  ])
    assert.throws(
      () => parseRepositoryMilestonesMarkdown(rows(expected, states)),
      /current_milestone_invalid/u,
    );
  assert.throws(
    () =>
      parseRepositoryMilestonesMarkdown(
        `${rows(expected, ["現在のマイルストーン: Phase1"])}\n\n${rows(expected, ["現在のマイルストーン: Stage1"])}`,
      ),
    /milestone_section_ambiguous/u,
  );
  for (const label of ["current", "none"])
    assert.throws(
      () => parseRepositoryMilestonesMarkdown(rows([label])),
      /milestone_row_invalid/u,
    );
});

const repositoryRoot = path.resolve(import.meta.dirname, "../../../..");

test("配布ロードマップにマイルストーン節がなければ未設定として読む", async () => {
  const markdown = await readFile(
    path.join(repositoryRoot, "template/99_Roadmap/01_Roadmap.md"),
    "utf8",
  );
  assert.deepEqual(parseRepositoryMilestonesMarkdown(markdown), {
    milestones: [],
    currentMilestoneId: null,
  });
});

/**
 * 現行Project ContextからIdentityと五場面を同じ意味で取得できることを検証する。
 *
 * @responsibility 人間向けMarkdownとConsumer Readerの固定構造同値性を判定する。
 * @trace PPR-IT-019
 * @precondition Repository Rootに現行PROJECT_CONTEXT.mdが存在する。
 * @stimulus 現行MarkdownをReaderへ入力する。
 * @observation Identity、場面順、先行要約、列名および行を観測する。
 * @oracle 三Identityと五場面を取得し、Link URLや独自Identityを結果へ追加しない。
 * @cleanup N/A: 読取りだけであり資源を保持しない。
 * @boundary PPR-IT-019=Direct Boundary: project-operation Test Source→対象契約
 */
test("現行Project Contextを五場面のRead Modelへ変換する", async () => {
  const markdown = await readFile(
    path.join(repositoryRoot, "PROJECT_CONTEXT.md"),
    "utf8",
  );
  const contextIntake = parseRepositoryProjectContextMarkdown(markdown);
  const context = contextIntake.result;
  assert.ok(context);

  assert.deepEqual(
    {
      projectId: context.projectId,
      repositoryId: context.repositoryId,
      repositoryRole: context.repositoryRole,
    },
    {
      projectId: "qual-lab.crdd",
      repositoryId: "qual-lab.crdd-standard",
      repositoryRole: "crdd-standard",
    },
  );
  assert.deepEqual(
    context.scenes.map((scene) => scene.key),
    ["current", "risk", "decision", "reason", "next"],
  );
  assert.ok(context.scenes.every((scene) => scene.table.rows.length > 0));
  const currentSection = markdown.split("## 1. 今どうなっているか")[1];
  const currentSummary = currentSection
    ?.split("### 結論")[1]
    ?.trimStart()
    .split(/\r?\n\r?\n/u)[0];
  assert.ok(currentSummary, "現行場面の先行要約が存在する");
  assert.equal(
    context.scenes[0]?.summary,
    currentSummary
      .replace(/\[([^\]]+)\]\([^)]*\)/gu, "$1")
      .replace(/`([^`]+)`/gu, "$1"),
  );
  assert.doesNotMatch(JSON.stringify(context), /\.\.\//u);
});

/**
 * 不完全なProject Contextを推測補完せず拒否することを検証する。
 *
 * @responsibility Identity、場面または表の欠落を部分成功へ畳まない判定を所有する。
 * @trace PPR-IT-019
 * @precondition 固定契約の一部だけを持つMarkdownを用意する。
 * @stimulus Readerへ必須場面が欠けた本文を入力する。
 * @observation Error reasonを観測する。
 * @oracle 五場面を推測生成せずproject_context_scene_invalidで拒否する。
 * @cleanup N/A: 読取りだけであり資源を保持しない。
 * @boundary PPR-IT-019=Direct Boundary: project-operation Test Source→対象契約
 */
test("五場面が欠けたProject Contextを推測補完しない", () => {
  const result = parseRepositoryProjectContextMarkdown(`# Project Context

Project ID: \`project\`
Repository ID: \`repository\`
Repository Role: \`development\`

## 1. 今どうなっているか

| 項目 | 状態 |
|---|---|
| Current | complete |
`);
  assert.equal(result.status, "invalid");
  assert.equal(result.result, null);
  assert.ok(
    result.issues.some(
      (issue) => issue.reason === "project_context_scene_invalid",
    ),
  );
});

/**
 * 現行Release Projectionを、その文書の値のまま読めることを検証する。
 *
 * @responsibility Release ProjectionとConsumer Readerの構造同値性を判定する。
 * @trace PPR-IT-019
 * @precondition Repository Rootに現行99_Roadmap/03_Releases.mdが存在する。
 * @stimulus 現行MarkdownをRelease Projection Readerへ入力する。
 * @observation Baseline、対象Version、期限、Risk、Scope、依存および判断を観測する。
 * @oracle 版、日程、段階、依存を現在の記載どおり取得し、正本URLや推測値を追加しない。
 * @cleanup N/A: 読取りだけであり資源を保持しない。
 * @boundary PPR-IT-019=Direct Boundary: project-operation Test Source→対象契約
 */
test("現行Release ProjectionをProject Plan Read Modelへ変換する", async () => {
  const markdown = await readFile(
    path.join(repositoryRoot, "99_Roadmap", "03_Releases.md"),
    "utf8",
  );
  const projection = parseRepositoryReleaseProjectionMarkdown(markdown);
  const rows = (heading: string) => {
    const section = markdown
      .replace(/\r\n/gu, "\n")
      .split(/^## /mu)
      .find((part) => part.startsWith(`${heading}\n`));
    assert.ok(section, heading);
    return section
      .split("\n")
      .filter((line) => line.trimStart().startsWith("|"))
      .slice(2)
      .map((line) =>
        line
          .split("|")
          .slice(1, 3)
          .map((cell) =>
            cell
              .trim()
              .replace(/\[([^\]]+)\]\([^)]*\)/gu, "$1")
              .replace(/`([^`]+)`/gu, "$1"),
          ),
      );
  };
  const currentRows = rows("1. 現在状態");
  for (const [label, value] of [
    ["公開済みBaseline", projection.publishedBaseline],
    ["次の対象", projection.targetVersion],
    ["目標リリース日", projection.targetReleaseDate ?? "未設定"],
    ["現在の作業状態", projection.workState],
    ["リリース判断", projection.releaseDecision],
    ["日程リスク", projection.scheduleRisk],
  ]) {
    assert.equal(
      currentRows.find(([item]) => item === label)?.[1],
      value,
      label,
    );
  }
  assert.deepEqual(
    projection.scope.map((item) => item.stage),
    rows("2. 現在Scope").map(([stage]) => stage),
  );
  assert.deepEqual(
    projection.dependencies.map((item) => item.item),
    rows("3. 依存と判断").map(([item]) => item),
  );
  assert.doesNotMatch(JSON.stringify(projection), /\.\.\//u);
});

/** Release Projectionの正常・欠落例が同じ構造を使うための固定入力。 @trace PPR-IT-019 */
function releaseProjectionFixture(targetDate: string): string {
  return `# CRDD Releases

## 1. 現在状態

| 項目 | 現在値 | 正本 |
|---|---|---|
| 公開済みBaseline | \`v1.0.0\` | [正本](../baseline) |
| 次の対象 | \`v1.1.0\` | [正本](../roadmap) |
| 目標リリース日 | ${targetDate} | [正本](../schedule) |
| 現在の作業状態 | In Progress | owner |
| リリース判断 | 未実施 | owner |
| 日程リスク | 注意 | owner |

## 2. 現在Scope

| 段階 | 範囲 | 現在状態 | 正本 |
|---|---|---|---|
| 検証 | 対象機能 | In Progress | [検証](../evidence) |
| 公開準備 | 配布物 | Planned | [手順](../release) |

## 3. 依存と判断

| 項目 | 現在状態 | 次の処置／判断 |
|---|---|---|
| 工程依存 | 検証の完了を待つ | 完了後に公開準備 |
| 現在人間判断 | なし | 変更なし |
`;
}

/** 日程の有無と自由な段階名を、時点に依存しない契約値で照合する。 @trace PPR-IT-019 */
test("Release Projectionは日程の有無と段階・依存の記載を保持する", () => {
  for (const [input, date] of [
    ["`2030-01-15`", "2030-01-15"],
    ["未設定", null],
  ] as const) {
    assert.deepEqual(
      parseRepositoryReleaseProjectionMarkdown(releaseProjectionFixture(input)),
      {
        publishedBaseline: "v1.0.0",
        targetVersion: "v1.1.0",
        targetReleaseDate: date,
        workState: "In Progress",
        releaseDecision: "未実施",
        scheduleRisk: "注意",
        scope: [
          {
            stage: "検証",
            scope: "対象機能",
            state: "In Progress",
            owner: "検証",
          },
          {
            stage: "公開準備",
            scope: "配布物",
            state: "Planned",
            owner: "手順",
          },
        ],
        dependencies: [
          {
            item: "工程依存",
            state: "検証の完了を待つ",
            next: "完了後に公開準備",
          },
          { item: "現在人間判断", state: "なし", next: "変更なし" },
        ],
      },
    );
  }
});

/**
 * Release Projectionの必須項目欠落を推測補完せず拒否することを検証する。
 *
 * @responsibility 期限またはRisk欠落を暗黙の未設定へ畳まない判定を所有する。
 * @trace PPR-IT-019
 * @precondition 固定三表を持つが日程リスク行が欠けたMarkdownを用意する。
 * @stimulus Release Projection Readerへ不完全な本文を入力する。
 * @observation Error reasonを観測する。
 * @oracle Riskを推測せずrelease_projection_value_missingで拒否する。
 * @cleanup N/A: 読取りだけであり資源を保持しない。
 * @boundary PPR-IT-019=Direct Boundary: project-operation Test Source→対象契約
 */
test("必須項目が欠けたRelease Projectionを推測補完しない", () => {
  assert.throws(
    () =>
      parseRepositoryReleaseProjectionMarkdown(
        releaseProjectionFixture("未設定").replace(
          "| 日程リスク | 注意 | owner |\n",
          "",
        ),
      ),
    /release_projection_value_missing/u,
  );
});

/**
 * 現行Quality CenterをCurrent Quality Read Modelへ変換するを検証する。
 *
 * @responsibility 現行Quality CenterをCurrent Quality Read Modelへ変換するを検証するの検証責務を所有する。
 * @trace PPR-IT-019
 * @precondition 対象契約を再現できる固定入力と依存を用意する。
 * @stimulus 現行Quality CenterをCurrent Quality Read Modelへ変換するの対象操作を実行する。
 * @observation 返却値、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionがSummaryの期待条件を満たす。
 * @cleanup N/A: Process外資源を生成しない局所検証である。
 * @boundary PPR-IT-019=Direct Boundary: project-operation Test Source→対象契約
 */
test("現行Quality CenterをCurrent Quality Read Modelへ変換する", async () => {
  const markdown = await readFile(
    path.join(repositoryRoot, "07_Quality", "01_Quality_Center.md"),
    "utf8",
  );
  const { currentProjection } = parseQualityCenter({
    path: "07_Quality/01_Quality_Center.md",
    content: markdown,
  }).result;
  assert.equal(currentProjection.status, "complete");
  const projection = currentProjection.result;

  for (const [label, value] of [
    ["全体状態", projection.overallState],
    ["現在対象", projection.target],
    ["観測済み", projection.observed],
    ["未観測", projection.unobserved],
    ["既知Gap", projection.knownGap],
    ["次Gate", projection.nextGate],
    ["現在人間判断", projection.humanDecision],
  ]) {
    assert.ok(value && value.length > 0);
    assert.ok(markdown.includes(`| ${label} | ${value} |`));
  }
  const pathName = "07_Quality/01_Quality_Center.md";
  const current = parseQualityCenter({ path: pathName, content: markdown });
  const withoutProjection = parseQualityCenter({
    path: pathName,
    content: markdown.replace("## Current Quality Projection", "## 表示対象外"),
  });
  assert.equal(
    withoutProjection.result.currentProjection.status,
    "unavailable",
  );
  assert.equal(
    withoutProjection.result.normalizedQualityState,
    current.result.normalizedQualityState,
  );
  assert.equal(withoutProjection.status, current.status);
  assert.deepEqual(withoutProjection.issues, current.issues);
});

/**
 * 固定品質Projectionの全fieldと欠測拒否を検証する。
 *
 * @responsibility 現在文書の可変な状態文に依存せず、固定Schemaの意味と欠測拒否を検証する。
 * @trace PPR-IT-019
 * @precondition 七項目を持つ固定Markdownと、一項目だけ欠いた反証を用意する。
 * @stimulus 固定Markdownと欠測MarkdownをReaderへ渡す。
 * @observation Read Modelの全fieldと欠測Errorを取得する。
 * @oracle 全fieldが固定値と一致し、欠測は推測せず拒否される。
 * @cleanup N/A: 文字列だけを扱い、外部資源を作成しない。
 * @boundary PPR-IT-019=Direct Boundary: 固定Quality Projection→Consumer Read Model。
 */
test("品質Projectionの固定Schemaを読み取り欠測を拒否する", () => {
  const markdown = `## Current Quality Projection

| 項目 | 現在値 | 根拠・次の処置 |
|---|---|---|
| 全体状態 | 検証中 | 固定根拠 |
| 現在対象 | v0.22.0 | 固定根拠 |
| 観測済み | 2 / 3 | 固定根拠 |
| 未観測 | 1 / 3 | 固定根拠 |
| 既知Gap | 人間評価待ち | 固定根拠 |
| 次Gate | 評価結果を確認 | 固定根拠 |
| 現在人間判断 | 残る一件の評価 | 固定根拠 |
`;
  const source = (content: string) => ({
    path: "07_Quality/01_Quality_Center.md",
    content,
  });
  const parsed = parseQualityCenter(source(markdown));
  assert.equal(
    parsed.status,
    "partial",
    "正常な表示表だけで文書全体を合格にしない",
  );
  const { currentProjection } = parsed.result;
  assert.equal(currentProjection.status, "complete");
  const projection = currentProjection.result;
  assert.deepEqual(
    [
      projection.overallState,
      projection.target,
      projection.observed,
      projection.unobserved,
      projection.knownGap,
      projection.nextGate,
      projection.humanDecision,
    ],
    [
      "検証中",
      "v0.22.0",
      "2 / 3",
      "1 / 3",
      "人間評価待ち",
      "評価結果を確認",
      "残る一件の評価",
    ],
  );
  assert.equal(
    Object.values(projection.rationale).every((value) => value === "固定根拠"),
    true,
  );
  for (const [content, reason] of [
    [
      markdown.replace("## Current Quality Projection", "## 別の見出し"),
      "quality_projection_section_missing",
    ],
    [
      markdown.replace("|---|---|---|", "|---| 不正 |---|"),
      "quality_projection_table_invalid",
    ],
    [
      markdown.replace(
        "| 既知Gap | 人間評価待ち | 固定根拠 |",
        "| 既知Gap | 人間評価待ち | |",
      ),
      "quality_projection_row_invalid",
    ],
    [
      markdown.replace("| 既知Gap | 人間評価待ち | 固定根拠 |\n", ""),
      "quality_projection_value_missing",
    ],
  ] as const) {
    const failed = parseQualityCenter(source(content));
    assert.deepEqual(failed.result.currentProjection, {
      status: "unavailable",
      reason,
    });
    assert.equal(failed.status, parsed.status);
    assert.deepEqual(failed.issues, parsed.issues);
  }
});
